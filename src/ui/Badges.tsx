// 徽章：金边圆章，每枚一种颜色。带着的排在菜单按钮下面，点一下看它做什么。
import { createContext, useContext, useState } from 'react';
import { BADGE_IDS, BADGES } from '../game/badges';
import type { BadgeId } from '../game/badges';
import { t } from '../lang';

/** 八枚横排成一张图，由 tools/build_badges.py 画，顺序与 BADGE_IDS 相同。 */
const SHEET = new URL(`${import.meta.env.BASE_URL}badges.png`, document.baseURI).href;

/** 一枚是 36×36，只按整数倍放大。 */
export function BadgeIcon({ id, zoom = 1 }: { id: BadgeId; zoom?: number }) {
  const size = 36 * zoom;
  return (
    <i
      className="tl-crest"
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        backgroundImage: `url(${SHEET})`,
        backgroundPosition: `${-BADGE_IDS.indexOf(id) * size}px 0`,
        backgroundSize: `auto ${size}px`,
      }}
    />
  );
}

/** 这一局带着哪几枚，和已经用掉的那枚。 */
export const Worn = createContext<{ badges: BadgeId[]; spent: BadgeId[] }>({
  badges: [],
  spent: [],
});

export function BadgeRow() {
  const { badges, spent } = useContext(Worn);
  const [look, setLook] = useState<BadgeId | null>(null);
  if (!badges.length) return null;
  return (
    <span className="tl-badges" role="group" aria-label={t('徽章', 'Crests')}>
      {badges.map((id) => (
        <button
          key={id}
          type="button"
          className={spent.includes(id) ? 'is-spent' : ''}
          aria-label={t(
            `${BADGES[id].name}：${BADGES[id].text}`,
            `${BADGES[id].name}: ${BADGES[id].text}`,
          )}
          aria-expanded={look === id}
          onClick={() => setLook(look === id ? null : id)}
          onBlur={() => setLook(null)}
        >
          <BadgeIcon id={id} />
          {look === id && (
            <span>
              <strong>{BADGES[id].name}</strong>
              {BADGES[id].text}
            </span>
          )}
        </button>
      ))}
    </span>
  );
}
