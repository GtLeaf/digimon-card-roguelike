// 彩色的小图案：16×16 的点阵，几个色阶，左上受光。地图上的站点和事件、营地的选项用。
import { trace } from './icons';

const COLORS: Record<string, string> = {
  k: '#171321',
  w: '#ffffff',
  s: '#cfd8e6',
  g: '#8793ab',
  d: '#566079',
  y: '#ffd75a',
  o: '#c98613',
  b: '#8a4f24',
  B: '#5b3114',
  r: '#e8402f',
  R: '#9c1f22',
  p: '#ff9c8a',
  O: '#ff9a3c',
  T: '#d9601f',
  c: '#eaf6ff',
  C: '#8fc6ff',
  n: '#e7cfa0',
};
const EMBLEMS = {
  sword: `
.............kkk
............kwsk
...........kwsgk
..........kwsgk.
.........kwsgk..
........kwsgk...
.......kwsgk....
..kk..kwsgk.....
..kokkwsgk......
...kyksgk.......
...kyykk........
...kkyyok.......
..kbkkkook......
.kbBk..kkk......
kobk............
kkk.............`,
  tent: `
.......kk.......
......kOOk......
......kOTk......
.....kOOTTk.....
.....kOOTTk.....
....kOOkkTTk....
....kOOkkTTk....
...kOOkyykTTk...
...kOOkyykTTk...
..kOOkyyookTTk..
..kOOkyyookTTk..
.kOOkyyyoookTTk.
.kOOkyyyoookTTk.
kOOkkkkkkkkkkTTk
kkkkkkkkkkkkkkkk
................`,
  horns: `
kk............kk
knk..........knk
knnk........knnk
knnnk.kkkk.knnnk
.knnnkrrrrknnnk.
..kknrrrrrrnkk..
...krrrrrrrrk...
...krrrrrrrRk...
..krkkrrrrkkRk..
..krkykrrkykRk..
..krrkkrrkkRRk..
...krrrrrrRRk...
...krkkkkkkRk...
....kwkwkwkk....
.....krrRRk.....
......kkkk......`,
  help: `
....kkkkkkk.....
...kcccccccck...
..kcccccccccCk..
..kccCkkkkcccCk.
..kccCk..kcccCk.
..kkkkk..kcccCk.
.......kkcccCk..
......kcccCCk...
.....kcccCkk....
.....kccCk......
.....kccCk......
.....kkkkk......
.....kccCk......
.....kccCk......
.....kkkkk......
................`,
  chest: `
................
..kkkkkkkkkkkk..
.kbyybbbbbbyybk.
kbbyybbbbbbyybBk
kbbyybbbbbbyybBk
kbbyybbbbbbyybBk
kkkkkkkyykkkkkkk
kooooykyykyooook
kkkkkkkookkkkkkk
kbbyybbkkbbyybBk
kbbyybbbbbbyybBk
kbbyybbbbbbyybBk
kBByyBBBBBByyBBk
.kkkkkkkkkkkkkk.
................
................`,
  heart: `
................
..kkkk....kkkk..
.krrrrk..krrrRk.
krpprrrkkrrrrrRk
krpprrrrrrrrrrRk
krprrrrrrrrrrrRk
krrrrrrrrrrrrrRk
.krrrrrrrrrrrRk.
.krrrrrrrrrrRRk.
..krrrrrrrrRRk..
...krrrrrrRRk...
....krrrrRRk....
.....krrRRk.....
......kRRk......
.......kk.......
................`,
  train: `
................
................
..kkk......kkk..
.kwsgk....kwsgk.
.kwsgk....kwsgk.
kkwsgk....kwsgkk
kskwsgkkkkwsgkgk
kskwsgssssgsgkgk
kgkwsgggggwsgkdk
kgkwsgkkkkwsgkdk
kkwsgk....kwsgkk
.kwsgk....kwsgk.
.ksgdk....ksgdk.
..kkk......kkk..
................
................`,
  cards: `
.....kkkkkkkkk..
.....kyyyyyyok..
.....kyCCCCCok..
..kkkkkkkkkCok..
..kyyyyyyokCok..
..kyrrrrrokCok..
..kyrrwrrokCok..
..kyrwwwrokCok..
..kyrrwrrokook..
..kyRRRRRokkkk..
..kycccccok.....
..kycgggcok.....
..kycccccok.....
..koooooook.....
..kkkkkkkkk.....
................`,
  boot: `
................
......kkkkk.....
......kbbbBk....
......kyyyok....
......kbbbBk....
......kbbbBk....
......kbbbBk....
.....kbbbbBk....
....kbbbbbBBkk..
...kbbbbbbbbBBk.
...kbbbbbbbbbBk.
...kkkkkkkkkkkk.
...kgggggkkgggk.
...kkkkkkkkkkkk.
................
................`,
} as const;
export type EmblemName = keyof typeof EMBLEMS;

const PATHS = Object.fromEntries(
  Object.entries(EMBLEMS).map(([name, bitmap]) => [
    name,
    Object.entries(COLORS)
      .map(([mark, color]) => [color, trace(bitmap, mark)])
      .filter(([, path]) => path),
  ]),
) as Record<EmblemName, [color: string, path: string][]>;

/** 只是图案：说明写在它旁边的字或外面的 aria-label 里。 */
export function Emblem({ name, size = 32 }: { name: EmblemName; size?: number }) {
  return (
    <svg
      className="tl-emblem"
      viewBox="0 0 16 16"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {PATHS[name].map(([color, path]) => (
        <path key={color} fill={color} d={path} />
      ))}
    </svg>
  );
}
