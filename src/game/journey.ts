// 一局旅途的路：三章，每章四站加一个首领，对应成熟期、完全体、究极体。
// 每章第一站固定是战斗，之后每站二选一；敌人的强弱由所在的章和这一站的种类决定。
import type { EnemyDef } from './types';

export type StopKind = 'fight' | 'elite' | 'event' | 'camp' | 'boss';
export interface Stop {
  kind: StopKind;
  /** 要打的敌人；事件里打起来时用的也是这一组，营地为空。 */
  foes: string[];
  /** 走得到下一排的哪几站。 */
  links: number[];
  /** 这一处会遇上库拉蒙，每章一处。 */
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
    name: '黄昏街道',
    opening: [['goblimon'], ['bakemon'], ['monodramon'], ['mushmon']],
    fights: [
      ['goblimon', 'kuramon'],
      ['hagurumon', 'kuramon'],
      ['monodramon', 'kuramon'],
      ['mushmon', 'kuramon'],
    ],
    elites: [['devidramon'], ['goblimon', 'mushmon']],
    bosses: [['leomon'], ['ogremon']],
    chase: { foes: ['goblimon', 'monodramon', 'mushmon'], rounds: 4 },
    scale: {
      fight: { hp: 1.15, damage: 1.2 },
      elite: { hp: 1.2, damage: 1.2 },
      boss: { hp: 0.87, damage: 0.9 },
    },
  },
  {
    name: '数据荒野',
    opening: [
      ['knightmon', 'kuramon'],
      ['bakemon', 'hagurumon'],
      ['dokugumon', 'kuramon'],
    ],
    fights: [
      ['knightmon', 'goblimon'],
      ['monodramon', 'bakemon'],
      ['dokugumon', 'hagurumon'],
      ['clockmon', 'mushmon'],
    ],
    elites: [['devimon'], ['devidramon', 'bakemon']],
    bosses: [['skullgreymon'], ['andromon']],
    chase: { foes: ['knightmon', 'dokugumon', 'clockmon'], rounds: 3 },
    scale: {
      fight: { hp: 1.5, damage: 1.45 },
      elite: { hp: 0.97, damage: 0.97 },
      boss: { hp: 0.98, damage: 1 },
    },
  },
  {
    name: '黑暗裂隙',
    opening: [
      ['dokugumon', 'kuramon'],
      ['knightmon', 'monodramon'],
      ['clockmon', 'kuramon'],
    ],
    fights: [
      ['clockmon', 'hagurumon'],
      ['knightmon', 'hagurumon'],
      ['clockmon', 'monodramon'],
      ['mushmon', 'bakemon'],
    ],
    elites: [['machinedramon'], ['chaosdukemon']],
    bosses: [['beelzebumon']],
    chase: { foes: ['knightmon', 'dokugumon', 'clockmon'], rounds: 3 },
    scale: {
      fight: { hp: 1.75, damage: 1.62 },
      elite: { hp: 1.08, damage: 1.02 },
      boss: { hp: 1.08, damage: 1.14 },
    },
  },
];

/** 每章几站，包括首领。 */
export const CHAPTER_STOPS = 5;
export const LAST_STOP = CHAPTERS.length * CHAPTER_STOPS - 1;
/** 第几章，从 0 起。 */
export const chapterAt = (index: number) => Math.floor(index / CHAPTER_STOPS);
/** 这一站能进化到的阶段：第一章成熟期，依次往后。 */
export const tierAt = (index: number) => chapterAt(index) + 1;
/** 某个阶段从哪一站开始。 */
export const tierFrom = (tier: number) => Math.max(0, tier - 1) * CHAPTER_STOPS;
export const CHAPTER_LABELS = ['第一章', '第二章', '第三章'];

/** 选路线的时候：打完第一场，或者打败第一章的首领，对应第几站。 */
export const FORKS_AT = { fight: 0, boss: CHAPTER_STOPS - 1 };

/** 打赢以后抽几次奖励，每次三张里选一张。最后的首领打完就通关，没有奖励。 */
export const picksAt = (index: number, kind: StopKind) =>
  index === LAST_STOP ? 0 : kind === 'fight' ? 1 : 2;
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
      actions.map((a) => (a.damage ? { ...a, damage: Math.round(a.damage * damage) } : a)),
    ),
  };
}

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
  const flip = <T>(pair: T[]) => (rand() < 0.5 ? pair : pair.reverse());
  return CHAPTERS.flatMap((chapter): Stop[][] => {
    const fight = dealer(chapter.fights);
    const elite = dealer(chapter.elites);
    const early = rand() < 0.5;
    const both = [0, 1];
    /** 第二排两处都能直着走，只有一处还能斜着走。 */
    const wide = rand() < 0.5 ? 0 : 1;
    const second: Stop[] = flip([
      { kind: 'event', foes: elite(), links: both, nest: early },
      { kind: 'fight', foes: fight(), links: both },
    ]);
    second[1 - wide].links = [1 - wide];
    return [
      [{ kind: 'fight', foes: dealer(chapter.opening)(), links: both }],
      second,
      flip([
        { kind: 'fight', foes: fight(), links: both },
        { kind: 'elite', foes: elite(), links: both },
      ]),
      flip([
        { kind: 'camp', foes: [], links: [0] },
        { kind: 'event', foes: elite(), links: [0], nest: !early },
      ]),
      [{ kind: 'boss', foes: dealer(chapter.bosses)(), links: [0] }],
    ];
  });
}
