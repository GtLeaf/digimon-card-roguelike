// 路边的东西：16×16 的点阵，和营地的篝火一样大小。
import { trace } from './icons';

const COLORS: Record<string, string> = {
  k: '#171321',
  g: '#8d8da6',
  l: '#cfd6e8',
  d: '#4a4a5e',
  c: '#7be9f4',
  b: '#2c7bd1',
  w: '#fcfbf7',
  s: '#6b657d',
  n: '#3c8f4a',
  o: '#a9652c',
  r: '#6b3b17',
  y: '#ffd033',
  p: '#fff3b8',
};
const THINGS: Record<string, string> = {
  computer: `
................
..kkkkkkkkkkkk..
.kllllllllllllk.
.klkkkkkkkkkkgk.
.klkbbbbbbbbkgk.
.klkbccbbbbbkgk.
.klkbbbccbbbkgk.
.klkbccccccbkgk.
.klkbbbbbbbbkgk.
.klkkkkkkkkkkgk.
.kggggggggggcgk.
..kkkkkkkkkkkk..
....kddddddk....
..kkkkkkkkkkkk..
.kllglglglglggk.
.kkkkkkkkkkkkkk.`,
  bin: `
................
.....kkkkkk.....
..kkkllllllkkk..
.kllllllllllllk.
.kggggggggggggk.
..kkkkkkkkkkkk..
..knwnnwwnnwnk..
..knwnwnnwnwnk..
..knwnnnnwnwnk..
..knwnwnnnnwnk..
..knwnwnnwnwnk..
..knwnnwwnnwnk..
..knwnnnnnnwnk..
...knnnnnnnnk...
...kkkkkkkkkk...
................`,
  chest: `
................
......p..p......
...p...pp...p...
..kkkkkkkkkkkk..
.kooyooooooyook.
.krryrrrrrryrrk.
.krryrrrrrryrrk.
.kkkkkkkkkkkkkk.
.kpyppyyppyyppk.
.kkkkkkkkkkkkkk.
.kooyookkooyook.
.kooyokyykoyook.
.krryrrkkrryrrk.
.krryrrrrrryrrk.
.kkkkkkkkkkkkkk.
................`,
  spring: `
................
.......w........
....w.....c.....
.......c........
.....c....w.....
................
...n.......nn...
..nkkkkkkkkkkn..
.nkslsslsslsskn.
.kslbbbbbbbblsk.
.ksbbccwccbbbsk.
.klbccwwwcccblk.
.ksbbcccccbbbsk.
.kslbbbbbbbblsk.
.nkslsslsslsskn.
..nkkkkkkkkkkn..`,
};
/** 打开之前的样子，只在刚出现时闪过。 */
const SHUT: Record<string, string> = {
  chest: `
................
................
................
..kkkkkkkkkkkk..
.kooyooooooyook.
.kooyooooooyook.
.krryrrrrrryrrk.
.krryrrrrrryrrk.
.kkkkkkyykkkkkk.
.kooyookkooyook.
.kooyokyykoyook.
.kooyookkooyook.
.krryrrrrrryrrk.
.krryrrrrrryrrk.
.kkkkkkkkkkkkkk.
................`,
};
const Art = ({ bitmap }: { bitmap: string }) =>
  Object.entries(COLORS).map(([mark, color]) => (
    <path key={mark} fill={color} d={trace(bitmap, mark)} />
  ));
export const hasThing = (id: string) => Object.hasOwn(THINGS, id);

export function Thing({ id, size }: { id: string; size: number }) {
  return (
    <span className="tl-thing" aria-hidden="true">
      <svg viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges">
        {SHUT[id] && (
          <g className="is-shut">
            <Art bitmap={SHUT[id]} />
          </g>
        )}
        <g>
          <Art bitmap={THINGS[id]} />
        </g>
      </svg>
    </span>
  );
}
