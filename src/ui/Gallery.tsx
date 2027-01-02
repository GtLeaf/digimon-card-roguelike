// 图鉴：先是一整页牌，只有图案和名字；点一张，整页换成它，写明效果、怎么得到、由什么长成。
// 没见过的牌只露出影子，不说叫什么、怎么得到，也不会从别的牌那里露馅。
import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  ABILITIES,
  ABILITY_NAMES,
  CARDS,
  ENEMIES,
  FORM_NAMES,
  growsInto,
  STAGE_NAMES,
  upgradable,
  usersOf,
} from '../game/content';
import type { Pool } from '../game/types';
import { Card, CardText, Head } from './Card';
import { Icon } from './icons';
import { Sheet, Turner } from './Sheet';
import { ownersOf, shelvesOf } from './view';
import { AND, t } from '../lang';

const TABS: [pool: Pool, name: string][] = [
  ['starter', t('起始', 'Starter')],
  ['common', t('通用', 'Common')],
  ...ABILITIES.map((id): [Pool, string] => [id, ABILITY_NAMES[id]]),
  ['loot', t('途中', 'Found')],
];
/** 同伴和敌人牌摆在同一页。 */
const pageOf = (id: string): Pool => (CARDS[id].pool === 'friend' ? 'loot' : CARDS[id].pool);
/** 一张张往后翻的顺序，和摆的顺序一样。 */
const ORDER = TABS.flatMap(([pool]) => shelvesOf(pool).flatMap(([, ids]) => ids));

/** 怎么得到：一句话，加上拿得到它的数码兽；敌人牌是掉落它的敌人。 */
function sourceOf(id: string): { text: string; heads: string[] } {
  const { pool, stage, from, guest } = CARDS[id];
  if (guest) return { text: t('路上带着走', 'Travels with you'), heads: [guest] };
  if (from)
    return {
      text: t(`${ENEMIES[from].name}掉落`, `Dropped by ${ENEMIES[from].name}`),
      heads: [from],
    };
  if (pool === 'common') return { text: t('谁都能抽到', 'Anyone can find it'), heads: [] };
  if (pool === 'starter')
    return { text: t('开局就有', 'In the starting deck'), heads: ownersOf(id) };
  return { text: t(`${STAGE_NAMES[stage!]}起`, `From ${STAGE_NAMES[stage!]}`), heads: usersOf(id) };
}

export function Gallery({
  seen,
  pool: first = 'starter',
  card,
  onClose,
}: {
  seen: string[];
  /** 先翻到哪一页。 */
  pool?: Pool;
  /** 从别处点过来看这一张：直接翻开，关掉就回到来的地方。 */
  card?: string;
  onClose: () => void;
}) {
  const [pool, setPool] = useState(card ? pageOf(card) : first);
  /** 点开的那张。 */
  const [look, setLook] = useState<string | null>(card ?? null);
  const [upgraded, setUpgraded] = useState(false);
  const show = (id: string) => {
    setPool(pageOf(id));
    setLook(id);
  };
  const back = () => {
    if (card) return onClose();
    setLook(null);
    setUpgraded(false);
  };
  const tile = (id: string) => {
    const unmet = !seen.includes(id);
    return (
      <Card
        key={id}
        id={id}
        size="tile"
        unmet={unmet}
        aria-label={unmet ? t('还没见过的牌', "A card you haven't seen") : undefined}
        onClick={() => show(id)}
      />
    );
  };
  return (
    <Sheet
      title={t('图鉴', 'Cards')}
      aside={`${seen.length}/${ORDER.length}`}
      page
      onClose={look ? back : onClose}
    >
      {/* 点开的一张盖在上面，关掉时还停在原来的地方。 */}
      <div className="tl-album" inert={look !== null}>
        <nav className="tl-tabs" aria-label={t('卡牌来历', 'Where cards come from')}>
          {TABS.map(([id, name]) => (
            <button
              key={id}
              type="button"
              className={id === pool ? 'is-selected' : ''}
              aria-pressed={id === pool}
              onClick={() => setPool(id)}
            >
              {name}
            </button>
          ))}
        </nav>
        <div key={pool} className="tl-shelves">
          {shelvesOf(pool).map(([name, ids]) => (
            <section key={name}>
              {name && <h3>{name}</h3>}
              <div className={`tl-tiles${ids.length > 12 ? ' is-many' : ''}`}>{ids.map(tile)}</div>
            </section>
          ))}
        </div>
      </div>
      {look && (
        <Entry
          id={look}
          seen={seen}
          upgraded={upgraded}
          tile={tile}
          onUpgrade={() => setUpgraded(!upgraded)}
          onTurn={(by) => show(ORDER[(ORDER.indexOf(look) + by + ORDER.length) % ORDER.length])}
          onBack={back}
        />
      )}
    </Sheet>
  );
}

/** 点开的一张。再点一下牌就回去。 */
function Entry({
  id,
  seen,
  upgraded,
  tile,
  onUpgrade,
  onTurn,
  onBack,
}: {
  id: string;
  seen: string[];
  /** 看的是升级后的样子。 */
  upgraded: boolean;
  tile: (id: string) => ReactNode;
  onUpgrade: () => void;
  onTurn: (by: number) => void;
  onBack: () => void;
}) {
  const { base } = CARDS[id];
  const met = seen.includes(id);
  const better = met && upgradable(id);
  const face = better && upgraded ? `${id}+` : id;
  const { text, heads } = sourceOf(id);
  const kin = met ? (base ? [base] : growsInto(id)).filter((other) => seen.includes(other)) : [];
  return (
    <section className="tl-entry">
      <Card key={id} id={face} size="xl" unmet={!met} onClick={onBack} />
      <div className="tl-note" aria-live="polite">
        {met ? <CardText id={face} /> : <span>{t('还没见过', 'Not seen yet')}</span>}
      </div>
      {met && (
        <p className="tl-source">
          {text}
          {heads.map((head) => (
            <Head key={head} id={head} />
          ))}
          <span className="tl-unseen">{heads.map((head) => FORM_NAMES[head]).join(AND)}</span>
        </p>
      )}
      {kin.length > 0 && (
        <div className="tl-kin">
          <Icon name="sprout" size={16} />
          {base ? t('由它长成', 'Grows from') : t('能长成', 'Grows into')}
          {kin.map(tile)}
        </div>
      )}
      <Turner onTurn={onTurn}>
        {better && (
          <button type="button" className="tl-button" onClick={onUpgrade}>
            {upgraded ? t('升级前', 'Before upgrade') : t('升级后', 'Upgraded')}
          </button>
        )}
      </Turner>
    </section>
  );
}
