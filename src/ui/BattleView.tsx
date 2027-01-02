// 战斗画面：上半是场景，中间是刷卡轨道，下半是搭档配色的机身（手牌、进化、敌人牌与结束）。
// 同一件事只在一个地方说：敌人的攻击看轨道，血量看场景。文字平时不出现，点了什么才在手牌上方写一行。
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  BOND_CAP,
  canEvolve,
  currentForm,
  evolveCost,
  HAND_SIZE,
  hasEvolution,
  keepLimit,
  patternAt,
  sealsFrom,
} from '../game/battle';
import { cardDef, FORM_NAMES, lootOf } from '../game/content';
import type { Action, Battle, BattleStats, Seal } from '../game/types';
import { Card, Head } from './Card';
import { mainCue, pitchOf } from './cues';
import { GoalPop } from './Goals';
import { Hand } from './Hand';
import { Icon } from './icons';
import { Note } from './Note';
import { actionAmount, actionIcon, Rail } from './Rail';
import type { Trail } from './Rail';
import { calm, useReplay } from './replay';
import type { Replay } from './replay';
import { Scene } from './Scene';
import { playSound, playFrame } from './sound';
import { Figure } from './Sprite';
import { TopBar } from './TopBar';
import type { Aim } from './useDrag';
import {
  actionDamage,
  attackResults,
  cardHint,
  coach,
  defaultTick,
  describeEnemyAction,
  describeSelection,
  keptCards,
  previewAction,
  sealTiming,
  toAction,
} from './view';
import type { Selection } from './view';
import { t } from '../lang';

const KIND_ICON = { attack: 'sword', guard: 'shield', skill: 'spark' } as const;

/** 从手里飞向目标的牌。 */
interface Flight {
  key: number;
  id: string;
  evolved: boolean;
  style: CSSProperties;
}

export function BattleView({
  battle: b,
  stageIndex,
  boss,
  rescue,
  records,
  replay,
  learning,
  onAction,
  onOpen,
  onFinish,
}: {
  battle: Battle;
  stageIndex: number;
  /** 首领战：血条横在最上面，显出分量；别的战斗血条跟着敌人。 */
  boss: boolean;
  /** 正赶着救谁，要在几回合之内打赢。 */
  rescue: { id: string; rounds: number } | null;
  /** 之前打完的几场，用来数进化条件。 */
  records: BattleStats[];
  /** 上一个行动的经过，用来逐条播放。 */
  replay: Replay | null;
  /** 第一次玩：第一回合给出下一步该点哪里。 */
  learning: boolean;
  onAction: (action: Action) => void;
  onOpen: (sheet: 'menu' | 'deck') => void;
  /** 胜负已分，且经过已经播完。 */
  onFinish: () => void;
}) {
  const [selection, setSelection] = useState<Selection | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const [tick, setTick] = useState<number | null>(null);
  const [inspect, setInspect] = useState<{ enemy: number; action?: number } | null>(null);
  /** 点开来看的那一格符印。 */
  const [spot, setSpot] = useState<{ round: number; at: number } | null>(null);
  const [pins, setPins] = useState<[uid: number, keep: boolean][]>([]);
  const [keeping, setKeeping] = useState(false);
  const [trail, setTrail] = useState<(Trail & { round: number })[]>([]);
  const [flight, setFlight] = useState<Flight | null>(null);
  const swallow = useRef(false);
  /** 已经听过发牌声的回合。 */
  const dealt = useRef(0);
  const { step, playing, seen, frame, shown, skip } = useReplay(replay);
  const ending = playing && replay!.action.type === 'end';
  const over = b.outcome !== 'ongoing';

  // 进入新回合后清掉上一回合的选择。
  useEffect(() => {
    setSelection(null);
    setInspect(null);
    setPins([]);
    setKeeping(false);
  }, [b.round]);
  const cast = replay?.cast && seen > replay.cast.step && !over ? replay.cast : null;
  // 声音跟着回放走：正在播哪一件事，就响哪一声；跳过以后不再补。
  const pitch = frame ? pitchOf(replay!.frames, step) : 1;
  useEffect(() => {
    if (frame) playFrame(frame, pitch);
  }, [frame, pitch]);
  useEffect(() => {
    if (cast) playSound(cast.cue);
  }, [cast]);
  // 不逐条播放时，一次行动只响最要紧的一声。
  useEffect(() => {
    const cue = replay && calm() && (mainCue(replay.frames) ?? replay.cast?.cue);
    if (!cue) return;
    const main = replay.frames.find((item) => item.cue === cue);
    const timer = setTimeout(() => (main ? playFrame(main) : playSound(cue)), 120);
    return () => clearTimeout(timer);
  }, [replay]);
  useEffect(() => {
    if (playing || over || dealt.current === b.round) return;
    dealt.current = b.round;
    if (b.round === 1) playSound('battleStart');
    else playSound('round');
    const shuffled = replay?.action.type === 'end' && replay.before.draw.length < HAND_SIZE;
    if (shuffled) playSound('shuffle');
    playSound('deal', 1, shuffled ? 155 : 65);
  }, [playing, over, b.round, replay]);
  useEffect(() => {
    if (!over || playing) return;
    playSound(b.outcome === 'won' ? 'won' : 'lost');
    const timer = setTimeout(onFinish, calm() ? 500 : 1500);
    return () => clearTimeout(timer);
  }, [over, playing, b.outcome, onFinish]);

  /** 把选中的牌、目标与时刻合成一个可以执行的行动；没指定的用默认值。 */
  const resolve = (picked: Selection | null, aim: Aim) => {
    const choice = picked ? describeSelection(b, picked) : null;
    const foe = choice?.targets?.length
      ? aim.target !== null && choice.targets.includes(aim.target)
        ? aim.target
        : choice.targets[0]
      : undefined;
    const at =
      choice?.needsTick && choice.playable
        ? (aim.tick ?? defaultTick(b, choice.effect!, choice.landing))
        : undefined;
    return {
      choice,
      foe,
      at,
      action: picked && choice?.playable ? toAction(picked, foe, at) : null,
    };
  };
  const { choice, foe, at, action } = resolve(selection, { target, tick });
  const planned = choice && at ? sealsFrom(b, choice.effect!, at, choice.landing) : [];
  const preview = action ? previewAction(b, action) : null;
  // 打全体的牌不用挑目标：每个敌人都标上，点哪个都算打出。
  const sweeps = !!action && !choice!.targets && !!choice!.effect?.all;

  const kept = keptCards(b, pins);
  const end: Action = { type: 'end', keep: kept };
  const endPreview = over ? null : previewAction(b, end);
  /** 走完选中的这一步，时间会经过哪些已经放下的符印。 */
  const coming = playing ? null : keeping ? endPreview : preview;
  const firing = (seal: Seal) =>
    !!coming &&
    !coming.battle.seals.some((s) =>
      seal.uid ? s.uid === seal.uid : s.round === seal.round && s.at === seal.at,
    );

  const picked = selection?.kind === 'card' ? b.hand.find((c) => c.uid === selection.uid) : null;
  const pickedIcon = picked ? KIND_ICON[cardDef(picked.id).kind] : 'spark';
  // 选中进化时，手牌先翻给玩家看。
  const showEvolved = b.evolved || selection?.kind === 'evolve';
  const view = shown ?? b;
  const previous = useRef(view);
  useEffect(() => {
    const last = previous.current;
    previous.current = view;
    if (view.outcome !== 'ongoing') return;
    if (last.hp > view.maxHp * 0.2 && view.hp <= view.maxHp * 0.2) playSound('danger', 1, 110);
    if (!canEvolve(last) && canEvolve(view)) playSound('ready', 1, 82);
    else if (view.bond > last.bond && view.round === last.round)
      playSound('bond', 0.88 + view.bond * 0.04, 68);
    if (last.evolved && !view.evolved) playSound('revert');
  }, [view]);
  const form = currentForm(view);
  // 刚倒下的敌人在时间轴上的一行等播完再收起，免得画面在打击的瞬间跳动。
  const rows = ((playing || over) && replay ? replay.before : b).enemies.map((e) => e.hp > 0);
  const hint = picked && !over ? cardHint(b, picked.uid, target) : null;
  // 只带第一回合，学会点哪里就放手。
  const tip =
    learning && b.round === 1 && !playing && !selection && !keeping && !over ? coach(b) : null;

  const clear = () => {
    setSelection(null);
    setInspect(null);
    setSpot(null);
    setTick(null);
    setKeeping(false);
  };
  /** 打出或进化。牌从当前位置飞向目标，落点记进轨道。 */
  const commit = (what: Selection, aim: Aim = { target, tick }) => {
    const plan = resolve(what, aim);
    if (!plan.action) return playSound('denied');
    const card = what.kind === 'card' ? b.hand.find((c) => c.uid === what.uid) : null;
    if (card) playSound('swipe');
    if (card && plan.choice) {
      const kind = cardDef(card.id).kind;
      if (plan.choice.time > 0)
        setTrail([
          ...trail.filter((play) => play.round === b.round),
          { round: b.round, from: b.cursor + 1, to: plan.choice.landing, icon: KIND_ICON[kind] },
        ]);
      // 攻击飞向敌人，符印飞向那一格，其余飞向搭档自己。
      const spot =
        plan.at !== undefined
          ? `[data-tick="${plan.at}"]`
          : plan.foe !== undefined
            ? `[data-foe="${plan.foe}"] .tl-figure`
            : '.tl-ally .tl-figure';
      const from = document.querySelector(`[data-uid="${card.uid}"]`)?.getBoundingClientRect();
      const to = document.querySelector(spot)?.getBoundingClientRect();
      if (from && to && !calm())
        setFlight({
          key: card.uid,
          id: card.id,
          evolved: b.evolved,
          style: {
            left: from.left,
            top: from.top,
            '--dx': `${to.left + to.width / 2 - from.left - from.width / 2}px`,
            '--dy': `${to.top + to.height / 2 - from.top - from.height / 2}px`,
          } as CSSProperties,
        });
    }
    onAction(plan.action);
    clear();
  };
  const select = (next: Selection) => {
    const same =
      selection?.kind === next.kind &&
      (next.kind !== 'card' || (selection.kind === 'card' && selection.uid === next.uid));
    // 第二次点同一张牌直接打出，省一次确认。
    if (same && action) return commit(next);
    if (same) playSound('returnCard');
    else if (!describeSelection(b, next)?.playable) playSound('denied');
    else if (next.kind === 'card') playSound('pick');
    clear();
    if (!same) setSelection(next);
  };
  const tapFoe = (index: number) => {
    if (selection && (sweeps || choice?.targets?.includes(index))) {
      if (sweeps || index === foe) commit(selection);
      else {
        setTarget(index);
        playSound('target');
      }
      return;
    }
    const again = inspect?.enemy === index && inspect.action === undefined;
    clear();
    if (!again) setInspect({ enemy: index });
  };
  const tapCard = (uid: number) => {
    if (!keeping) return select({ kind: 'card', uid });
    playSound(kept.includes(uid) ? 'unkeep' : 'keep');
    setPins([...pins.filter(([pinned]) => pinned !== uid), [uid, !kept.includes(uid)]]);
  };
  const drag = {
    onDrag: (uid: number, aim: Aim) => {
      if (selection?.kind !== 'card' || selection.uid !== uid) {
        clear();
        setSelection({ kind: 'card', uid });
        playSound('pick');
      }
      if (aim.target !== null && aim.target !== foe && choice?.targets?.includes(aim.target))
        playSound('target');
      if (aim.target !== null) setTarget(aim.target);
      if (aim.tick !== null) setTick(aim.tick);
    },
    onDrop: (uid: number, aim: Aim, play: boolean) => {
      if (play)
        commit({ kind: 'card', uid }, { target: aim.target ?? target, tick: aim.tick ?? tick });
      else playSound('returnCard');
    },
  };
  const endTurn = () => {
    // 手牌多于能留的张数时，先让玩家看清留下哪几张；连点两次就按默认的留。
    if (!keeping && b.hand.length > keepLimit(b)) {
      clear();
      setKeeping(true);
      return;
    }
    clear();
    playSound('endTurn');
    if (b.hand.length > kept.length) playSound('discard');
    onAction(end);
  };

  const hand = ending
    ? b.hand.filter((c) => replay!.before.hand.some((h) => h.uid === c.uid))
    : b.hand;
  const looked = inspect ? b.enemies[inspect.enemy] : null;
  const lookedSeals = spot
    ? b.seals.filter((seal) => seal.round === spot.round && seal.at === spot.at)
    : [];
  const lookedAction =
    looked && inspect?.action !== undefined ? looked.actions[inspect.action] : null;
  const drops = looked?.broken ? lootOf(looked.def.id) : undefined;
  // 还没有能进化的形态时，槽画到满为止。
  const cost = hasEvolution(b) ? evolveCost(b) : BOND_CAP;

  const evolving = selection?.kind === 'evolve';

  const rule = b.enemies.find((e) => e.def.rule && e.hp > 0);

  // 手牌上方的一行字。出牌的经过由飘字、动作和音效表现，不再写一遍。
  let note;
  if (playing || over) note = <Note />;
  else if (keeping)
    note = <Note tone="tip">{t(`留下 ${keepLimit(b)} 张`, `Keep ${keepLimit(b)}`)}</Note>;
  else if (choice && !choice.playable) note = <Note tone="bad">{choice.blocked}</Note>;
  else if (choice)
    note = (
      <Note>
        {evolving && <strong>{choice.title}</strong>}
        {/* 放符印的牌改说何时触发；别的数字牌面上已经有了。 */}
        {planned.length ? sealTiming(b, planned) : choice.text}
      </Note>
    );
  else if (lookedSeals.length) note = <Note>{sealTiming(b, lookedSeals)}</Note>;
  else if (looked && lookedAction) note = <Note>{describeEnemyAction(looked, lookedAction)}</Note>;
  else if (looked && drops)
    note = (
      <Note>
        {t(`现在击败，掉落「${cardDef(drops).name}」`, `Beat it now to get ${cardDef(drops).name}`)}
      </Note>
    );
  else if (looked?.def.trait) note = <Note>{looked.def.trait}</Note>;
  else if (looked)
    note = (
      <Note>
        {t('下回合', 'Next turn')}
        {patternAt(looked, b.round + 1).map((item, i) => (
          <span key={i}>
            <Icon name={actionIcon(item)} label={item.name} />
            {actionDamage(looked, item) || actionAmount(item)}
          </span>
        ))}
      </Note>
    );
  // 精英的规矩在第一回合说一遍，之后点开它再看。
  else note = <Note tone="tip">{tip?.text ?? (b.round === 1 && rule?.def.trait)}</Note>;

  return (
    <div
      className={`tl-battle${boss ? '' : ' is-field'}${view.evolved ? ' is-evolved' : ''}${frame ? ` fx-${frame.event.kind}` : ''}${frame?.event.player ? ' is-hurt' : ''}`}
      // 播放经过时点任何地方都会直接跳到结果；回合交替时这一下只用来跳过，免得误点。
      onPointerDownCapture={() => {
        swallow.current = playing && (ending || over);
        if (playing) skip();
      }}
      onClickCapture={(event) => {
        if (!swallow.current) return;
        swallow.current = false;
        event.stopPropagation();
        event.preventDefault();
      }}
    >
      <Scene
        battle={view}
        after={playing ? null : (preview?.battle ?? null)}
        stage={stageIndex}
        boss={boss}
        form={form}
        frame={frame}
        frames={replay ? replay.frames.slice(0, seen) : []}
        cast={cast}
        batch={replay?.id ?? 0}
        foeState={(index) =>
          sweeps && b.enemies[index].hp > 0
            ? 'target'
            : choice?.targets?.includes(index)
              ? index === foe
                ? 'target'
                : 'option'
              : 'idle'
        }
        onFoe={tapFoe}
        onEmpty={clear}
        goals={
          <GoalPop
            partner={b.partner}
            route={b.route}
            records={records}
            now={view.stats}
            open={evolving}
          />
        }
      >
        <TopBar onOpen={onOpen}>
          {rescue && (
            <span className={`tl-rescue${view.round > rescue.rounds ? ' is-lost' : ''}`}>
              <Head id={rescue.id} />
              {view.round > rescue.rounds
                ? t('被带走了', 'Taken away')
                : t(
                    `还有 ${rescue.rounds - view.round + 1} 回合`,
                    `${rescue.rounds - view.round + 1} turns left`,
                  )}
            </span>
          )}
        </TopBar>
        {frame?.event.kind === 'evolve' && (
          <div className="tl-evolution">
            <Figure id={form} flip />
            <strong>{FORM_NAMES[form]}</strong>
          </div>
        )}
        {replay?.action.type === 'end' && !playing && !over && (
          <strong key={b.round} className="tl-banner">
            {t(`第 ${b.round} 回合`, `Turn ${b.round}`)}
          </strong>
        )}
        {over && !playing && (
          <strong className={`tl-outcome is-${b.outcome}`}>
            {b.outcome === 'won' ? t('胜利', 'Victory') : t('败北', 'Defeat')}
          </strong>
        )}
      </Scene>

      <Rail
        battle={view}
        rows={rows}
        slim={!boss}
        choice={playing ? null : choice}
        choiceIcon={pickedIcon}
        after={playing ? null : (preview?.battle ?? null)}
        results={attackResults(coming)}
        planned={planned}
        firing={firing}
        pickedTick={at}
        trail={trail.filter((play) => play.round === view.round)}
        active={inspect}
        onInspect={(enemy, actionIndex) => {
          clear();
          setInspect({ enemy, action: actionIndex });
        }}
        onSeal={(round, tick) => {
          const again = spot?.round === round && spot.at === tick;
          clear();
          if (!again) setSpot({ round, at: tick });
        }}
        onPickTick={(next) => (next === at && selection ? commit(selection) : setTick(next))}
      />

      <section className="tl-body">
        {note}
        <p className="tl-unseen" aria-live="polite">
          {frame?.event.text}
        </p>
        <Hand
          battle={b}
          cards={hand}
          evolved={showEvolved}
          selected={selection?.kind === 'card' ? selection.uid : null}
          ready={!!action}
          kept={keeping ? kept : null}
          hint={hint ?? undefined}
          tip={tip?.uid}
          onTap={tapCard}
          {...drag}
        />
        <footer className="tl-bottom">
          <button
            type="button"
            className={`tl-evolve${canEvolve(b) ? ' is-ready' : ''}${b.evolved ? ' is-on' : ''}${evolving ? ' is-selected' : ''}`}
            disabled={b.evolved || over}
            onClick={() => select({ kind: 'evolve' })}
          >
            <strong>
              {b.evolved
                ? t('进化中', 'Evolved')
                : evolving && action
                  ? t('确认进化', 'Evolve?')
                  : t('进化', 'Evolve')}
            </strong>
            <span
              className="tl-bond"
              role="img"
              aria-label={t(`羁绊 ${view.bond}/${cost}`, `Bond ${view.bond}/${cost}`)}
            >
              {/* 够进化的几格一直画着，富余的攒到了才画。 */}
              {Array.from({ length: Math.max(cost, view.bond) }, (_, i) => (
                <i
                  key={i}
                  className={`${i < view.bond ? 'is-full' : ''}${i < cost ? '' : ' is-extra'}`}
                />
              ))}
            </span>
          </button>
          <button
            type="button"
            className={`tl-end${tip?.at === 'end' ? ' is-tip' : ''}`}
            disabled={ending || over}
            onClick={endTurn}
          >
            <strong>{keeping ? t('确认结束', 'Really end?') : t('结束回合', 'End Turn')}</strong>
            {endPreview?.battle.outcome === 'lost' ? (
              <small>{t('会被击败', "You'll fall")}</small>
            ) : endPreview?.hpLost ? (
              <small>
                <Icon name="heart" />－{endPreview.hpLost}
              </small>
            ) : null}
          </button>
        </footer>
      </section>

      {flight && (
        <div
          key={flight.key}
          className="tl-flight"
          style={flight.style}
          onAnimationEnd={(event) => event.target === event.currentTarget && setFlight(null)}
        >
          <Card id={flight.id} evolved={flight.evolved} tabIndex={-1} />
        </div>
      )}
    </div>
  );
}
