// 徽章：12×12 的点阵，每枚一种颜色。带着的排在菜单按钮下面，点一下看它做什么。
import { createContext, useContext, useState } from 'react';
import { BADGES } from '../game/badges';
import type { BadgeId } from '../game/badges';
import { trace } from './icons';

const LOOKS: Record<BadgeId, [color: string, light: string, bitmap: string]> = {
  courage: [
    '#ff8a3c',
    '#ffe2b0',
    `
.....##.....
.#...##...#.
..#.####.#..
...######...
..###++###..
####++++####
####++++####
..###++###..
...######...
..#.####.#..
.#...##...#.
.....##.....`,
  ],
  friendship: [
    '#5aa9ff',
    '#d6ebff',
    `
............
.##......##.
.+##....##+.
..+##..##+..
...+####+...
....####....
....####....
...+####+...
..+##..##+..
.+##....##+.
.##......##.
............`,
  ],
  love: [
    '#ff6b6b',
    '#ffd9d9',
    `
............
.###....###.
##+##..#####
#++#########
#+##########
############
.##########.
..########..
...######...
....####....
.....##.....
............`,
  ],
  knowledge: [
    '#b98cff',
    '#ecdcff',
    `
............
............
.###....###.
#+++#..#+++#
#+.+####+.+#
#+.+#..#+.+#
#+.+####+.+#
#+++#..#+++#
.###....###.
............
............
............`,
  ],
  purity: [
    '#62d67a',
    '#dcffe2',
    `
.....##.....
.....##.....
....####....
....#+##....
...#++###...
...#+####...
..#+######..
..#+######..
..########..
..########..
...######...
....####....`,
  ],
  honesty: [
    '#c3ccd8',
    '#ffffff',
    `
.....##.....
....#++#....
....#++#....
.##..##..##.
#++#.##.#++#
#++######++#
.##..##..##.
.....##.....
....####....
...##++##...
...##++##...
....####....`,
  ],
  hope: [
    '#ffd033',
    '#fff6c9',
    `
.....##.....
.....##.....
..##.##.##..
..########..
...##++##...
#####++#####
#####++#####
...##++##...
..########..
..##.##.##..
.....##.....
.....##.....`,
  ],
  light: [
    '#ff9fe0',
    '#ffe9fa',
    `
.....##.....
....#++#....
....#++#....
.....##.....
..########..
.#++####++#.
.#++####++#.
..########..
.....##.....
....#++#....
....#++#....
.....##.....`,
  ],
};
const PATHS = Object.fromEntries(
  Object.entries(LOOKS).map(([id, [, , bitmap]]) => [id, [trace(bitmap, '#'), trace(bitmap, '+')]]),
);

export function BadgeIcon({ id, size = 24 }: { id: BadgeId; size?: number }) {
  const [color, light] = LOOKS[id];
  const [main, shine] = PATHS[id];
  return (
    <svg
      className="tl-crest"
      viewBox="0 0 12 12"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <path d={main} fill={color} />
      <path d={shine} fill={light} />
    </svg>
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
    <span className="tl-badges" role="group" aria-label="徽章">
      {badges.map((id) => (
        <button
          key={id}
          type="button"
          className={spent.includes(id) ? 'is-spent' : ''}
          aria-label={`${BADGES[id].name}：${BADGES[id].text}`}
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
