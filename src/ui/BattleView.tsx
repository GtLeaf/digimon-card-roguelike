// 战斗画面：上半是场景，中间是刷卡轨道，下半是搭档配色的机身（说明屏、手牌、进化、敌人牌与结束）。
// 文字从简：平时只有图标和数字，说明屏只写眼下最要紧的一件事。
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  BOND_CAP,
  canEvolve,
  currentForm,
  isLoot,
  KEEP_LIMIT,
  patternAt,
  preciseAt,
  RULES,
  sealsFrom,
} from '../game/battle';
import { cardDef, evolvedForm, FORM_NAMES, GAUNTLET, lootOf } from '../game/content';
import { growth } from '../game/session';
import type { Action, Battle, BattleStats, RouteId } from '../game/types';
import { Card, Head, Pips } from './Card';
import { mainCue, pitchOf } from './cues';
import { Goals, GoalText } from './Goals';
import { Hand, LootSlot } from './Hand';
import { Icon } from './icons';
import { Rail } from './Rail';
import type { Trail } from './Rail';
import { calm, useReplay } from './replay';
import type { Replay } from './replay';
import { Scene } from './Scene';
import { playSound } from './sound';
import { Sprite } from './Sprite';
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
  nextThreat,
  ownHand,
  previewAction,
  toAction,
} from './view';
import type { Selection } from './view';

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
  records,
  replay,
  learning,
  onAction,
  onOpen,
  onFinish,
}: {
  battle: Battle;
  stageIndex: number;
  /** 之前打完的几场，用来数进化条件。 */
  records: BattleStats[];
  /** 上一个行动的经过，用来逐条播放。 */
  replay: Replay | null;
  /** 第一次玩：给出下一步该点哪里。 */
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
  /** 点开的进化条件。 */
  const [goal, setGoal] = useState<RouteId | null>(null);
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
    setGoal(null);
    setPins([]);
    setKeeping(false);
  }, [b.round]);
  const cast = replay?.cast && seen > replay.cast.step && !over ? replay.cast : null;
  // 声音跟着回放走：正在播哪一件事，就响哪一声；跳过以后不再补。
  const pitch = frame ? pitchOf(replay!.frames, step) : 1;
  useEffect(() => {
    if (frame) playSound(frame.cue, pitch);
  }, [frame, pitch]);
  useEffect(() => {
    if (cast) playSound(cast.cue);
  }, [cast]);
  // 不逐条播放时，一次行动只响最要紧的一声。
  useEffect(() => {
    const cue = replay && calm() && (mainCue(replay.frames) ?? replay.cast?.cue);
    if (!cue) return;
    const timer = setTimeout(() => playSound(cue), 120);
    return () => clearTimeout(timer);
  }, [replay]);
  useEffect(() => {
    if (playing || over || dealt.current === b.round) return;
    dealt.current = b.round;
    playSound('deal');
  }, [playing, over, b.round]);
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

  const kept = keptCards(b, pins);
  const end: Action = { type: 'end', keep: kept };
  const endPreview = over ? null : previewAction(b, end);

  const picked = selection?.kind === 'card' ? b.hand.find((c) => c.uid === selection.uid) : null;
  const pickedIcon = picked ? KIND_ICON[cardDef(picked.id).kind] : 'spark';
  const guards = !!choice?.effect && !!(choice.effect.shield || choice.effect.burnShield);
  const precise = !!choice && guards && choice.time > 0 && preciseAt(b, choice.landing);
  // 选中进化时，手牌先翻给玩家看。
  const showEvolved = b.evolved || selection?.kind === 'evolve';
  const view = shown ?? b;
  const form = currentForm(view);
  const living = b.enemies.filter((e) => e.hp > 0).length;
  // 刚倒下的敌人在时间轴上的一行等播完再收起，免得画面在打击的瞬间跳动。
  const rows = ((playing || over) && replay ? replay.before : b).enemies.map((e) => e.hp > 0);
  const hints = useMemo(() => {
    const found = new Map<number, string>();
    if (b.outcome === 'ongoing')
      for (const card of b.hand) {
        const hint = cardHint(b, card.uid, target);
        if (hint) found.set(card.uid, hint);
      }
    return found;
  }, [b, target]);
  const tip = learning && !playing && !selection && !keeping && !over ? coach(b) : null;

  const clear = () => {
    setSelection(null);
    setInspect(null);
    setGoal(null);
    setTick(null);
    setKeeping(false);
  };
  /** 打出或进化。牌从当前位置飞向目标，落点记进轨道。 */
  const commit = (what: Selection, aim: Aim = { target, tick }) => {
    const plan = resolve(what, aim);
    if (!plan.action) return;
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
    clear();
    if (!same) setSelection(next);
  };
  const tapFoe = (index: number) => {
    if (selection && choice?.targets?.includes(index)) {
      if (index === foe) commit(selection);
      else setTarget(index);
      return;
    }
    const again = inspect?.enemy === index && inspect.action === undefined;
    clear();
    if (!again) setInspect({ enemy: index });
  };
  const tapCard = (uid: number) => {
    if (!keeping) return select({ kind: 'card', uid });
    setPins([...pins.filter(([pinned]) => pinned !== uid), [uid, !kept.includes(uid)]]);
  };
  const drag = {
    onDrag: (uid: number, aim: Aim) => {
      if (selection?.kind !== 'card' || selection.uid !== uid) {
        clear();
        setSelection({ kind: 'card', uid });
        playSound('pick');
      }
      if (aim.target !== null) setTarget(aim.target);
      if (aim.tick !== null) setTick(aim.tick);
    },
    onDrop: (uid: number, aim: Aim, play: boolean) => {
      if (play)
        commit({ kind: 'card', uid }, { target: aim.target ?? target, tick: aim.tick ?? tick });
    },
  };
  const endTurn = () => {
    // 手牌多于能留的张数时，先让玩家看清留下哪几张；连点两次就按默认的留。
    if (!keeping && ownHand(b).length > KEEP_LIMIT) {
      clear();
      setKeeping(true);
      return;
    }
    clear();
    onAction(end);
  };

  const own = ownHand(b);
  const hand = ending ? own.filter((c) => replay!.before.hand.some((h) => h.uid === c.uid)) : own;
  // 敌人牌用掉以后仍留在原位变暗，下一场再亮起来。
  const loot = [...b.hand, ...b.exhausted].find(isLoot);
  const looked = inspect ? b.enemies[inspect.enemy] : null;
  const lookedAction =
    looked && inspect?.action !== undefined ? looked.actions[inspect.action] : null;
  const threat = nextThreat(b);
  const drops = looked?.broken ? lootOf(looked.def.id) : undefined;
  const nextForm = evolvedForm(b.partner, b.route, b.tier);
  // 这一场起能进化成新的形态，开场说一声。
  const unlocked = !replay && b.round === 1 && b.tier > (GAUNTLET[stageIndex - 1]?.tier ?? 0);

  let screen;
  if (frame) screen = <p className={`is-${frame.event.tone}`}>{frame.event.text}</p>;
  else if (over || playing) screen = null;
  else if (keeping) screen = <p>点选要留下的 {KEEP_LIMIT} 张</p>;
  else if (choice)
    screen = (
      <>
        <p>
          <strong>
            {choice.title}
            {precise && <b className="tl-chip">精准</b>}
          </strong>
          <span className={choice.playable ? '' : 'is-bad'}>
            {choice.playable ? choice.text : choice.blocked}
          </span>
        </p>
        <button
          type="button"
          className="tl-go"
          disabled={!action}
          onClick={() => selection && commit(selection)}
        >
          {selection?.kind === 'evolve' ? '进化' : '打出'}
          {living > 1 && foe !== undefined && <Head id={b.enemies[foe].def.id} size={20} />}
        </button>
      </>
    );
  else if (looked)
    screen = (
      <p>
        <strong>{looked.def.name}</strong>
        {lookedAction ? (
          <span>{describeEnemyAction(looked, lookedAction)}</span>
        ) : drops ? (
          <span>现在击败，掉落「{cardDef(drops).name}」</span>
        ) : (
          <span>
            {looked.def.trait ??
              `下回合：${patternAt(looked, b.round + 1)
                .map((item) => `${item.name}${item.damage ? ` ${actionDamage(looked, item)}` : ''}`)
                .join('、')}`}
          </span>
        )}
      </p>
    );
  else if (goal) screen = <GoalText id={goal} done={growth(records, goal, view.stats)} />;
  else if (tip) screen = <p className="is-tip">{tip.text}</p>;
  else if (threat)
    screen = (
      <p className="tl-threat">
        <Pips time={threat.action.at - b.cursor} label={`${threat.action.at - b.cursor} 格`} />
        <span>后</span>
        <Head id={b.enemies[threat.enemy].def.id} size={22} />
        <span>{threat.action.name}</span>
        <b>
          <Icon name="sword" />
          {actionDamage(b.enemies[threat.enemy], threat.action)}
        </b>
      </p>
    );
  else screen = <p className="is-good">本回合没有攻击了</p>;

  return (
    <div
      className={`tl-battle${view.evolved ? ' is-evolved' : ''}${frame ? ` fx-${frame.event.kind}` : ''}${frame?.event.player ? ' is-hurt' : ''}`}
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
        form={form}
        frame={frame}
        frames={replay ? replay.frames.slice(0, seen) : []}
        cast={cast}
        batch={replay?.id ?? 0}
        foeState={(index) =>
          choice?.targets?.includes(index) ? (index === foe ? 'target' : 'option') : 'idle'
        }
        onFoe={tapFoe}
        onEmpty={clear}
        goals={
          !b.route && (
            <Goals
              partner={b.partner}
              records={records}
              now={view.stats}
              active={goal}
              onTap={(id) => {
                clear();
                if (id !== goal) setGoal(id);
              }}
            />
          )
        }
      >
        <TopBar index={stageIndex} onOpen={onOpen}>
          <span className="tl-round">回合 {view.round}</span>
        </TopBar>
        {frame?.event.kind === 'evolve' && (
          <div className="tl-evolution">
            <Sprite id={form} size={180} zoom={2} flip />
            <strong>{FORM_NAMES[form]}</strong>
          </div>
        )}
        {unlocked && (
          <strong className="tl-banner is-form">
            <Head id={nextForm} size={32} />
            可进化为{FORM_NAMES[nextForm]}
          </strong>
        )}
        {replay?.action.type === 'end' && !playing && !over && (
          <strong key={b.round} className="tl-banner">
            第 {b.round} 回合
          </strong>
        )}
        {over && !playing && (
          <strong className={`tl-outcome is-${b.outcome}`}>
            {b.outcome === 'won' ? '胜利' : '败北'}
          </strong>
        )}
      </Scene>

      <Rail
        battle={view}
        rows={rows}
        form={form}
        choice={playing ? null : choice}
        choiceIcon={pickedIcon}
        after={playing ? null : (preview?.battle ?? null)}
        results={attackResults(playing ? null : keeping ? endPreview : preview)}
        planned={planned}
        pickedTick={at}
        trail={trail.filter((play) => play.round === view.round)}
        active={inspect}
        onInspect={(enemy, actionIndex) => {
          clear();
          setInspect({ enemy, action: actionIndex });
        }}
        onPickTick={(next) => (next === at && selection ? commit(selection) : setTick(next))}
      />

      <section className="tl-body">
        <div className="tl-lcd" aria-live="polite">
          {screen}
        </div>
        <Hand
          battle={b}
          cards={hand}
          evolved={showEvolved}
          selected={selection?.kind === 'card' ? selection.uid : null}
          kept={keeping ? kept : null}
          hints={hints}
          tip={tip?.uid}
          onTap={tapCard}
          {...drag}
        />
        <footer className="tl-bottom">
          <button
            type="button"
            className={`tl-evolve${canEvolve(b) ? ' is-ready' : ''}${b.evolved ? ' is-on' : ''}${selection?.kind === 'evolve' ? ' is-selected' : ''}`}
            disabled={b.evolved || over}
            onClick={() => select({ kind: 'evolve' })}
          >
            <strong>
              {b.evolved ? '进化中' : '进化'}
              <Head id={nextForm} size={20} />
            </strong>
            <span
              className="tl-bond"
              role="img"
              aria-label={`羁绊 ${view.bond}，进化需要 ${RULES.evolveCost}`}
            >
              {Array.from({ length: BOND_CAP }, (_, i) => (
                <i key={i} className={i < view.bond ? 'is-full' : ''} />
              ))}
            </span>
          </button>
          {loot && (
            <LootSlot
              battle={b}
              card={loot}
              evolved={showEvolved}
              selected={selection?.kind === 'card' && selection.uid === loot.uid}
              disabled={keeping || over || !b.hand.includes(loot)}
              hint={hints.get(loot.uid)}
              onTap={(uid) => select({ kind: 'card', uid })}
              {...drag}
            />
          )}
          <button
            type="button"
            className={`tl-end${tip?.at === 'end' ? ' is-tip' : ''}`}
            disabled={ending || over}
            onClick={endTurn}
          >
            <strong>{keeping ? '确认结束' : '结束回合'}</strong>
            {endPreview?.battle.outcome === 'lost' ? (
              <small>会被击败</small>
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
