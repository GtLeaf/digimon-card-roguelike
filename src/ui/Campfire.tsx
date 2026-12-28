// 营地的篝火：16×16 的点阵，三帧轮流显示。
import { trace } from './icons';

const COLORS = {
  r: '#d8361c',
  o: '#ff7a1c',
  y: '#ffc93c',
  w: '#fff6d0',
  b: '#9a5a2e',
  d: '#5a3018',
};
const LOGS = `
.bb..........bb.
.dbbbb....bbbbd.
...ddbbbbbbdd...
.bbbbddddddbbbb.`;
const FLAMES = [
  `
.......r........
.......rr.......
......rro.......
.....rroor..r...
.....roooorrr...
....rrooyoor....
....rooyyoorr...
...rrooyyyoor...
...rooyywyoor...
...rooyywwyoor..
...rroyywwyorr..
....rooyyyyor...`,
  `
................
......r.........
......rr...r....
.....rror..rr...
....rrooorroor..
....rooyoooor...
...rrooyyooor...
...rooyyyyoorr..
...rooywwyyoor..
...rroywwwyoor..
....royywwyor...
....rrooyyoor...`,
  `
..........r.....
.........rr.....
....r....ror....
....rr..rroor...
.....roorooor...
.....rooyoyor...
....rrooyyyoor..
....rooyyyyoor..
...rrooywwyyor..
...rooyywwwyor..
...rrooywwyoor..
....rrooyyoor...`,
];
const SKY = `${'................\n'.repeat(12)}`;
const Art = ({ bitmap }: { bitmap: string }) =>
  Object.entries(COLORS).map(([mark, color]) => (
    <path key={mark} fill={color} d={trace(bitmap, mark)} />
  ));

export function Campfire({ size }: { size: number }) {
  return (
    <span className="tl-fire" aria-hidden="true">
      <svg viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges">
        {FLAMES.map((flame, i) => (
          <g key={i}>
            <Art bitmap={flame} />
          </g>
        ))}
        <Art bitmap={`${SKY}${LOGS.trim()}`} />
      </svg>
    </span>
  );
}
