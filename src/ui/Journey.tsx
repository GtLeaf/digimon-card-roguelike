// 地图与事件。地图一屏摆一章：从下往上走，首领站在最上面，没见过的只有影子。
import { useState } from 'react';
import type { ReactNode } from 'react';
import { cardDef, evolvedForm, FORM_NAMES, movable, upgradable } from '../game/content';
import { eventOf } from '../game/events';
import type { EventOption } from '../game/events';
import { CHAPTER_STOPS, chapterAt, CHAPTERS } from '../game/journey';
import type { Stop, StopKind } from '../game/journey';
import { canChoose, eventHeal, rushRounds, stopOf, waysOn } from '../game/session';
import type { Session } from '../game/session';
import { CardText, Head } from './Card';
import { Emblem } from './Emblem';
import type { EmblemName } from './Emblem';
import { Icon } from './icons';
import type { IconName } from './icons';
import { Note } from './Note';
import { PickSheet } from './PickSheet';
import { Ally, backdrop, Foes, Vitals } from './Scene';
import { Figure } from './Sprite';
import { hasThing, Thing } from './Thing';
import { TopBar } from './TopBar';
import { t } from '../lang';

const STOPS: Record<StopKind, [icon: IconName, name: string, emblem: EmblemName]> = {
  fight: ['sword', t('战斗', 'Fight'), 'sword'],
  elite: ['horns', t('精英', 'Elite'), 'horns'],
  event: ['help', t('事件', 'Event'), 'help'],
  camp: ['tent', t('营地', 'Camp'), 'tent'],
  chest: ['chest', t('宝箱', 'Chest'), 'chest'],
  boss: ['skull', t('首领', 'Boss'), 'horns'],
};

export function MapPage({
  session: s,
  bosses,
  onTravel,
  onOpen,
}: {
  session: Session;
  /** 见过的首领。 */
  bosses: string[];
  onTravel: (col: number) => void;
  onOpen: (sheet: 'menu' | 'deck') => void;
}) {
  const next = s.index + 1;
  const ways = waysOn(s);
  const [picked, setPicked] = useState(ways.length > 1 ? null : ways[0]);
  const first = chapterAt(next) * CHAPTER_STOPS;
  const rows = s.map.slice(first, first + CHAPTER_STOPS - 1);
  const boss = s.map[first + CHAPTER_STOPS - 1][0];
  const form = evolvedForm(s.partner, s.route, 0);
  const x = (row: Stop[], col: number) => (row.length === 1 ? 50 : 24 + col * 26);
  const y = (row: number) => ((rows.length - row - 0.5) / rows.length) * 100;
  const target = picked === null ? null : s.map[next][picked];
  /** 一站的样子：走过的、站着的、能去的、还远的。 */
  const stop = ({ kind }: Stop, row: number, col: number, body?: ReactNode) => {
    const index = first + row;
    const [, name, emblem] = STOPS[kind];
    const here = index === s.index && col === s.col;
    const ready = index === next && ways.includes(col);
    const tone = here
      ? 'is-here'
      : ready
        ? `is-ready${picked === col ? ' is-selected' : ''}`
        : index < next
          ? 'is-past'
          : '';
    const face = body ?? (here ? <Head id={form} size={40} /> : <Emblem name={emblem} />);
    const props = {
      className: `${body ? 'tl-lair' : `tl-stop is-${kind}`} ${tone}`,
      style: body ? undefined : { left: `${x(rows[row], col)}%`, top: `${y(row)}%` },
      'aria-label': here ? t(`现在在这里：${name}`, `You are here: ${name}`) : name,
    };
    return ready ? (
      <button
        key={`${row}-${col}`}
        type="button"
        aria-pressed={picked === col}
        onClick={() => setPicked(col)}
        {...props}
      >
        {face}
      </button>
    ) : (
      <span key={`${row}-${col}`} role="img" {...props}>
        {face}
      </span>
    );
  };
  const roads = rows.flatMap((row, r) =>
    row.flatMap(({ links }, col) =>
      links.map((to) => (
        <line
          key={`${r}-${col}-${to}`}
          className={first + r === s.index && col === s.col ? 'is-ready' : ''}
          x1={x(row, col)}
          y1={y(r)}
          x2={r + 1 < rows.length ? x(rows[r + 1], to) : 50}
          y2={r + 1 < rows.length ? y(r + 1) : 0}
        />
      )),
    ),
  );
  return (
    <div className="tl-page">
      <header className="tl-view is-map" style={backdrop(first)}>
        <TopBar onOpen={onOpen}>
          <h1 className="tl-place">{CHAPTERS[chapterAt(next)].name}</h1>
        </TopBar>
        {stop(
          boss,
          CHAPTER_STOPS - 1,
          0,
          boss.foes.map((id) => (
            <span key={id} className={bosses.includes(id) ? '' : 'is-shadow'}>
              <Figure id={id} />
            </span>
          )),
        )}
        <div className="tl-map">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <g className="is-base">{roads}</g>
            {roads}
          </svg>
          {rows.map((row, r) => row.map((item, col) => stop(item, r, col)))}
        </div>
      </header>
      <section className="tl-body">
        <div className="tl-ally is-flat">
          <Vitals name={FORM_NAMES[form]} hp={s.hp} max={s.maxHp} />
        </div>
        <footer className="tl-bottom">
          <button
            type="button"
            className="tl-button is-main"
            disabled={!target}
            onClick={() => picked !== null && onTravel(picked)}
          >
            {target && <Icon name={STOPS[target.kind][0]} size={18} />}
            {t('出发', 'Go')}
          </button>
        </footer>
      </section>
    </div>
  );
}

const emblemFor = ({ fight, pick, join, hp = 0 }: EventOption): EmblemName =>
  fight ? 'sword' : pick === 'train' ? 'train' : pick || join ? 'cards' : hp ? 'heart' : 'boot';

export function EventPage({
  session: s,
  onChoose,
  onLeave,
  onOpen,
}: {
  session: Session;
  /** 要挑牌的选项另给是哪一张。 */
  onChoose: (index: number, card?: string) => void;
  onLeave: () => void;
  onOpen: (sheet: 'menu' | 'deck') => void;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const [choosing, setChoosing] = useState(false);
  const { id, said, gift } = s.event!;
  const { figure, chased, text, options } = eventOf(id);
  const option = picked === null ? null : options[picked];
  const verb =
    option?.pick &&
    {
      train: t('升级', 'Upgrade'),
      trade: t('换掉', 'Trade'),
      remove: t('移除', 'Remove'),
      feed: t('喂掉', 'Feed'),
    }[option.pick];
  // 追着它的走在前面，它在后面躲着。
  const foes = figure ? [...(chased ? stopOf(s).foes : []), figure] : stopOf(s).foes;
  const form = evolvedForm(s.partner, s.route, 0);
  return (
    <div className="tl-page">
      <header className="tl-view is-event" style={backdrop(s.index)}>
        <TopBar onOpen={onOpen} />
        {hasThing(figure) ? (
          <Thing id={figure} size={72} />
        ) : (
          <Foes ids={foes}>
            {foes.map((foe) => (
              <span key={foe} className="tl-foe">
                <Figure id={foe} />
              </span>
            ))}
          </Foes>
        )}
        <Ally
          form={form}
          hp={s.hp}
          after={s.hp + (option && said === null ? eventHeal(s, option) : 0)}
          max={s.maxHp}
        />
      </header>
      <section className="tl-body">
        {gift && said === null && (option?.join || option?.pick === 'trade') ? (
          <Note>
            <CardText id={gift} />
          </Note>
        ) : (
          <Note tone="title">{said === null ? text : options[said].says}</Note>
        )}
        {said === null && (
          <div className="tl-options" role="group" aria-label={t('怎么做', 'What to do')}>
            {options.map((item, i) => (
              <button
                key={item.label}
                type="button"
                className={`tl-option${i === picked ? ' is-selected' : ''}`}
                aria-pressed={i === picked}
                disabled={!canChoose(s, item)}
                onClick={() => setPicked(i)}
              >
                <Emblem name={emblemFor(item)} />
                <strong>{item.label}</strong>
                <small>
                  {!!item.hp && (
                    <>
                      <Icon name="heart" label={t('生命', 'HP')} />
                      {item.hp > 0 ? `＋${eventHeal(s, item)}` : `－${-item.hp}`}
                    </>
                  )}
                  {item.pick === 'train' && (
                    <>
                      <Icon name="star" label={t('升级一张牌', 'Upgrade a card')} />
                      ＋1
                    </>
                  )}
                  {(item.pick === 'remove' || item.pick === 'feed') && (
                    <>
                      <Icon name="deck" label={t('拿掉一张牌', 'Lose a card')} />
                      －1
                    </>
                  )}
                  {item.pick === 'trade' && cardDef(gift!).name}
                  {item.join && cardDef(gift!).name}
                  {item.fight &&
                    (item.rush ? (
                      t(`${rushRounds(s)} 回合内`, `In ${rushRounds(s)} turns`)
                    ) : (
                      <Icon name="horns" label={t('精英', 'Elite')} />
                    ))}
                </small>
              </button>
            ))}
          </div>
        )}
        <footer className="tl-bottom">
          <button
            type="button"
            className="tl-button is-main"
            disabled={said === null && !option}
            onClick={() => {
              if (said !== null) onLeave();
              else if (option!.pick) setChoosing(true);
              else onChoose(picked!);
            }}
          >
            {said !== null ? t('继续', 'Continue') : (option?.label ?? t('选一个', 'Choose one'))}
          </button>
        </footer>
      </section>
      {/* 挑完就收起来，别盖住后面的那句话。 */}
      {choosing && said === null && option && verb && (
        <PickSheet
          title={
            option.pick === 'trade'
              ? t(`「${cardDef(gift!).name}」换掉哪一张`, `Trade what for ${cardDef(gift!).name}?`)
              : t(`${verb}哪一张`, `${verb} which card?`)
          }
          deck={s.deck.filter(option.pick === 'train' ? upgradable : movable)}
          upgrade={option.pick === 'train'}
          tag={option.pick === 'train' ? undefined : verb}
          action={verb}
          onPick={(card) => onChoose(picked!, card)}
          onClose={() => setChoosing(false)}
        />
      )}
    </div>
  );
}
