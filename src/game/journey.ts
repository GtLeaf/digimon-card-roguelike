// 一局旅途的路：三章，每章六站加一个首领，对应成熟期、完全体、究极体。
// 每章第一站固定是战斗，之后分成三条道，只有几处能换道；敌人的强弱由所在的章和这一站的种类决定。
import type { EnemyDef } from './types';
import { t } from '../lang';

export type StopKind = 'fight' | 'elite' | 'event' | 'camp' | 'chest' | 'boss';
export interface Stop {
  kind: StopKind;
  /** 要打的敌人；事件里打起来时用的也是这一组，营地和宝箱为空。 */
  foes: string[];
  /** 走得到下一排的哪几站。 */
  links: number[];
  /** 这一处会遇上库拉蒙，每条道各有一处，一章只遇一次。 */
  nest?: boolean;
}

/** 敌人生命与伤害的倍率。 */
export interface Scale {
  hp: number;
  damage: number;
}
export interface Chapter {
  name: string;
  /** 第一站的候选阵容。 */
  opening: string[][];
  fights: string[][];
  elites: string[][];
  bosses: string[][];
  /** 事件里追着齿轮兽的是哪一只，要在几回合之内打赢它。 */
  chase: { foes: string[]; rounds: number };
  scale: { fight: Scale; elite: Scale; boss: Scale };
}

export const CHAPTERS: Chapter[] = [
  {
    name: t('黄昏街道', 'Dusk Street'),
    opening: [['goblimon'], ['bakemon'], ['monodramon'], ['mushmon'], ['gotsumon']],
    fights: [
      ['betamon'],
      ['gotsumon', 'kuramon'],
      ['betamon', 'kuramon'],
      ['betamon', 'hagurumon'],
      ['goblimon', 'kuramon'],
      ['monodramon', 'kuramon'],
      ['mushmon', 'hagurumon'],
    ],
    elites: [['devidramon'], ['icedevimon']],
    bosses: [['leomon'], ['ogremon']],
    chase: { foes: ['goblimon', 'monodramon', 'mushmon'], rounds: 4 },
    scale: {
      fight: { hp: 1.15, damage: 1.2 },
      elite: { hp: 1.2, damage: 1.2 },
      boss: { hp: 0.87, damage: 0.9 },
    },
  },
  {
    name: t('数据荒野', 'Data Wilds'),
    opening: [
      ['knightmon', 'kuramon'],
      ['bakemon', 'hagurumon'],
      ['seadramon', 'kuramon'],
    ],
    fights: [
      ['knightmon', 'goblimon'],
      ['monodramon', 'bakemon'],
      ['dokugumon', 'hagurumon'],
      ['clockmon', 'mushmon'],
      ['seadramon', 'betamon'],
      ['gekomon', 'knightmon'],
      ['gekomon', 'dokugumon'],
    ],
    elites: [['devimon'], ['rookchessmon']],
    bosses: [['skullgreymon'], ['andromon']],
    chase: { foes: ['knightmon', 'dokugumon', 'clockmon'], rounds: 3 },
    scale: {
      fight: { hp: 1.55, damage: 1.5 },
      elite: { hp: 1.03, damage: 1.03 },
      boss: { hp: 0.98, damage: 1 },
    },
  },
  {
    name: t('黑暗裂隙', 'Dark Rift'),
    opening: [
      ['dokugumon', 'kuramon'],
      ['knightmon', 'monodramon'],
      ['knightchessmonblack', 'kuramon'],
    ],
    fights: [
      ['knightmon', 'hagurumon'],
      ['clockmon', 'monodramon'],
      ['mushmon', 'bakemon'],
      ['knightchessmonblack', 'seadramon'],
      ['knightchessmonblack', 'gotsumon'],
      ['bishopchessmon', 'gekomon'],
      ['bishopchessmon', 'mushmon'],
    ],
    elites: [['machinedramon'], ['chaosdukemon']],
    bosses: [['beelzebumon']],
    chase: { foes: ['knightmon', 'dokugumon', 'clockmon'], rounds: 3 },
    scale: {
      fight: { hp: 1.82, damage: 1.68 },
      elite: { hp: 1.08, damage: 1.02 },
      boss: { hp: 1.15, damage: 1.19 },
    },
  },
];

/** 每章几站，包括首领。 */
export const CHAPTER_STOPS = 7;
export const LAST_STOP = CHAPTERS.length * CHAPTER_STOPS - 1;
/** 第几章，从 0 起。 */
export const chapterAt = (index: number) => Math.floor(index / CHAPTER_STOPS);
/** 这一站能进化到的阶段：第一章成熟期，依次往后。 */
export const tierAt = (index: number) => chapterAt(index) + 1;
/** 某个阶段从哪一站开始。 */
export const tierFrom = (tier: number) => Math.max(0, tier - 1) * CHAPTER_STOPS;
export const CHAPTER_LABELS = [
  t('第一章', 'Chapter 1'),
  t('第二章', 'Chapter 2'),
  t('第三章', 'Chapter 3'),
];

/** 选路线的时候：打完第一场，或者打败第一章的首领，对应第几站。 */
export const FORKS_AT = { fight: 0, boss: CHAPTER_STOPS - 1 };

/** 打赢以后抽几次奖励，每次三张里选一张。精英另给一枚徽章；最后的首领打完就通关，没有奖励。 */
export const picksAt = (index: number, kind: StopKind) =>
  index === LAST_STOP ? 0 : kind === 'boss' ? 2 : 1;
/** 打败一章的首领，回复最大生命的多少。 */
export const BOSS_HEAL = 0.5;
/** 营地里各种选择回复多少；特训另外升级一张牌，移除另外拿掉一张。 */
export const CAMP = { rest: 0.4, train: 0.3, remove: 0.3 };

/** 按所在的章和这一站的种类调整后的敌人。 */
export function scaled(def: EnemyDef, { hp, damage }: Scale): EnemyDef {
  return {
    ...def,
    hp: Math.round(def.hp * hp),
    pattern: def.pattern.map((actions) =>
      actions.map((a) => ({
        ...a,
        ...(a.damage && { damage: Math.round(a.damage * damage) }),
        ...(a.heal && { heal: Math.round(a.heal * hp) }),
      })),
    ),
  };
}

/** 第一站之后的五站怎么走：三条道各有几种排法，开局时各挑一种。 */
type Lane = Exclude<StopKind, 'boss'>[];
const LANES: Record<'chest' | 'calm' | 'elite', Lane[]> = {
  // 宝箱道：白拿一枚徽章，但打得多，进首领之前不一定歇得上。
  chest: [
    ['event', 'chest', 'fight', 'fight', 'camp'],
    ['fight', 'chest', 'event', 'fight', 'fight'],
    ['fight', 'fight', 'chest', 'fight', 'event'],
    ['event', 'fight', 'chest', 'fight', 'camp'],
  ],
  // 中间的道：打得最少，没有徽章。
  calm: [
    ['event', 'fight', 'camp', 'event', 'camp'],
    ['fight', 'event', 'event', 'fight', 'camp'],
    ['event', 'fight', 'event', 'fight', 'camp'],
  ],
  // 精英道：打完精英总能歇一歇。
  elite: [
    ['fight', 'event', 'camp', 'elite', 'camp'],
    ['event', 'fight', 'fight', 'elite', 'camp'],
    ['event', 'event', 'fight', 'elite', 'camp'],
  ],
};
/** 精英在第几站；拿了宝箱的，走到这里时已经换不到精英道上。 */
const ELITE_ROW = LANES.elite[0].indexOf('elite');

/** 开局时一次画好整张地图，之后怎么走、怎么打都不影响它。每一排是一站，排里是可选的几处。 */
export function drawMap(rand: () => number): Stop[][] {
  /** 同一章里不重复；用完了再从头来。 */
  const dealer = (groups: string[][]) => {
    let left: string[][] = [];
    return () => {
      if (!left.length) left = [...groups];
      return left.splice(Math.floor(rand() * left.length), 1)[0];
    };
  };
  const pick = <T>(from: T[]) => from[Math.floor(rand() * from.length)];
  return CHAPTERS.flatMap((chapter): Stop[][] => {
    const fight = dealer(chapter.fights);
    const elite = dealer(chapter.elites);
    const lanes = [pick(LANES.chest), pick(LANES.calm), pick(LANES.elite)];
    const chest = lanes[0].indexOf('chest');
    const nests = lanes.map((lane) =>
      pick(lane.flatMap((kind, row) => (kind === 'event' ? [row] : []))),
    );
    /** 左右翻个面，宝箱不总在同一边。 */
    const turn = rand() < 0.5 ? (lane: number) => lane : (lane: number) => 2 - lane;
    const rows = lanes[0].map((_, row): Stop[] => {
      // 直走总是可以，另外只有一处能换到旁边那条道。
      const swaps = [
        [0, 1],
        [1, 0],
        [1, 2],
        [2, 1],
      ].filter(([from, to]) => {
        // 拿过宝箱的到不了精英那里：那一排之前，不能从宝箱道换出去。
        const taken = from === 0 && row >= chest;
        return !(taken && to === 1 && row + 1 < ELITE_ROW);
      });
      const [from, to] = pick(swaps);
      const stops = lanes.map((lane, i): Stop => {
        const kind = lane[row];
        const last = row === lane.length - 1;
        return {
          kind,
          foes: kind === 'fight' ? fight() : ['elite', 'event'].includes(kind) ? elite() : [],
          links: last ? [0] : [i, ...(i === from ? [to] : [])].map(turn).sort(),
          nest: nests[i] === row,
        };
      });
      return stops.map((_, col) => stops[turn(col)]);
    });
    return [
      [{ kind: 'fight', foes: dealer(chapter.opening)(), links: [0, 1, 2] }],
      ...rows,
      [{ kind: 'boss', foes: dealer(chapter.bosses)(), links: [0] }],
    ];
  });
}
