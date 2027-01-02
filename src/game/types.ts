// 时间轴战斗的类型定义。规则层不依赖界面，可在 Node 里直接跑模拟。

import type { BadgeId } from './badges';

export type PartnerId = 'guilmon' | 'renamon' | 'impmon';
export type RouteId =
  | 'duke'
  | 'megidra'
  | 'sakuya'
  | 'kuzuha'
  | 'sorcery'
  | 'devil'
  | 'phantom'
  | 'matador'
  | 'vamdemon'
  | 'blaster';
/** 能力：会同一种能力的数码兽，抽的是同一池牌。 */
export type Ability = 'counter' | 'burn' | 'seal' | 'delay' | 'charge' | 'blood';
/** 卡池：起始牌只在开局牌组里，通用池谁都能抽，敌人牌靠掉落得到，其余按能力区分。 */
export type Pool = 'starter' | 'common' | 'loot' | 'friend' | Ability;

/** 卡牌效果。伤害类字段作用于目标，其余作用于自己或整条时间轴。 */
export interface Effect {
  /** 每段伤害。 */
  damage?: number;
  hits?: number;
  /** 每段削减的韧性；有伤害时默认 1。 */
  impact?: number;
  /** 作用于全部可选中的敌人。 */
  all?: boolean;
  shield?: number;
  heal?: number;
  /** 打出时付出的生命；付完就倒下的话打不出。 */
  cost?: number;
  bond?: number;
  /** 本回合之后的攻击每段伤害加值。 */
  rally?: number;
  /** 下一张有耗时的牌少花的时刻。 */
  haste?: number;
  /** 本回合躲开接下来的几次攻击。 */
  dodge?: number;

  // —— 反击 ——
  /** 精准防御时获得反击：下一次攻击伤害翻倍。 */
  counter?: boolean;
  /** 精准防御时，对正在攻击的敌人造成的伤害。 */
  riposte?: number;
  /** 伤害追加当前护盾的倍数。 */
  blockDamage?: number;
  /** 伤害追加本回合已挡下伤害的倍数。 */
  parryDamage?: number;
  /** 落在敌人攻击的时刻时伤害翻倍，和精准防御看的是同一格。 */
  clash?: boolean;
  /** 剩余护盾留到下回合。 */
  holdBlock?: boolean;
  /** 本场每次精准防御追加的伤害。 */
  preciseDamage?: number;

  // —— 灼烧 ——
  burn?: number;
  /** 消耗目标全部灼烧，每层追加的伤害。 */
  detonate?: number;
  /** 不消耗灼烧，每层追加的伤害。 */
  burnDamage?: number;
  /** 场上每层灼烧追加的护盾。 */
  burnShield?: number;
  /** 消耗目标全部灼烧，每层获得的护盾。 */
  devour?: number;
  /** 目标灼烧翻倍，最多增加的层数。 */
  burnDouble?: number;
  /** 目标有灼烧时每段额外伤害。 */
  burningBonus?: number;

  // —— 符印 ——
  /** 在所选时刻放一枚符印的威力。 */
  seal?: number;
  /** 从所选时刻起连续放置的枚数。 */
  sealSpan?: number;
  /** 这枚符印触发时，把踩中它的敌人推迟的格数。 */
  sealDelay?: number;
  /** 这枚符印会咬住踩中的行动：跟着它一起移动，每被推迟一格增加的威力。 */
  sealHunt?: number;
  /** 场上所有符印增加的威力。 */
  sealBoost?: number;
  /** 立即触发场上全部符印，数值为威力倍率。 */
  release?: number;
  /** 本回合每触发过一枚符印追加的伤害。 */
  firedDamage?: number;
  /** 场上每枚符印追加的护盾。 */
  sealShield?: number;

  // —— 推迟 ——
  /** 目标剩余行动整体后移的格数，移出时间轴即取消；负数为提前。 */
  delay?: number;
  /** 目标本回合每被推迟一格追加的伤害。 */
  delayDamage?: number;
  /** 本回合有敌人被推迟过时，不花时间。 */
  chase?: boolean;
  /** 本回合每推迟一格获得的护盾。 */
  delayShield?: number;

  // —— 噬能 ——
  /** 获得的噬能。 */
  charge?: number;
  /** 最多用掉多少噬能。没写下面两项时，每点让攻击多打一段。 */
  spend?: number;
  /** 每用掉一点追加的伤害。 */
  spendDamage?: number;
  /** 每用掉一点回复的生命。 */
  spendHeal?: number;
  /** 手上每有一点噬能追加的护盾，不会用掉。 */
  chargeShield?: number;
  /** 这次攻击打出破绽时获得的噬能。 */
  breakCharge?: number;
  /** 取消目标的下一个行动，并拿到它的敌人牌；首领没有牌可拿。 */
  steal?: boolean;

  // —— 吸血 ——
  /** 每一段真的伤到敌人时回复的生命；被护盾全挡下就没有。 */
  bite?: number;
  /** 本回合每付出一点生命追加的伤害、护盾。 */
  bloodDamage?: number;
  bloodShield?: number;
}

export interface CardDef extends Effect {
  id: string;
  name: string;
  pool: Pool;
  /** 耗时：既是费用也是出手顺序。 */
  time: number;
  kind: 'attack' | 'guard' | 'skill';
  /** 能力牌从哪个阶段起开放：1 成熟期，2 完全体，3 究极体。 */
  stage?: number;
  /** 特殊牌由哪张牌长成。牌组里有那张才抽得到，拿到时直接把它换掉。 */
  base?: string;
  exhaust?: boolean;
  /** 敌人牌：掉落它的敌人。 */
  from?: string;
  /** 同伴：跟着走的是谁。 */
  guest?: string;
  /** 只有这位搭档抽得到，用在别人拿着不像样的牌上。 */
  only?: PartnerId;
  /** 进化面：进化的那一回合，用这里的字段覆盖基础面。 */
  evo: Effect & { time?: number };
}

export interface Card {
  uid: number;
  /** 卡牌编号；升级过的牌以「+」结尾。 */
  id: string;
}

export interface EnemyActionDef {
  /** 结算所在时刻（1～6）。 */
  at: number;
  name: string;
  damage?: number;
  hits?: number;
  shield?: number;
  /** 自身之后每段伤害加值。 */
  strength?: number;
  /** 蓄力起始时刻，仅用于预告。 */
  chargeFrom?: number;
  /** 迅捷：同一时刻先于玩家的牌结算。 */
  swift?: boolean;
  /** 全体敌人回复的生命。 */
  heal?: number;
  /** 让玩家失去的羁绊。 */
  unbond?: number;
  /** 举盾：本回合替同伴承受指定目标的攻击，直到被打出破绽。 */
  guardAllies?: boolean;
}

export interface EnemyDef {
  id: string;
  name: string;
  hp: number;
  poise: number;
  /** 按回合循环的时间轴模板。 */
  pattern: EnemyActionDef[][];
  /** 该时刻之后本回合不可被选中。 */
  vanishAfter?: number;
  /** 死亡时使存活同伴获得的力量。 */
  onDeathStrength?: number;
  /** 点开敌人时显示的特殊能力，一句话；没有特殊能力就不写。 */
  trait?: string;
  /** 精英独有的规矩，每只一条。 */
  rule?: EliteRule;
}
/** 精英的规矩。 */
export type EliteRule =
  /** 每回合定住一张手牌，精准防御解开。 */
  | 'glare'
  /** 每回合冻住一格，牌不能停在上面。 */
  | 'ice'
  /** 让你失去多少生命，就回复多少。 */
  | 'drain'
  /** 露出破绽之前，受到的伤害减半。 */
  | 'armor'
  /** 倒数，数到 0 就开炮；打出破绽重新数。 */
  | 'count'
  /** 被它的护盾挡下的伤害弹回来。 */
  | 'mirror';

export interface EnemyAction extends EnemyActionDef {
  state: 'pending' | 'done' | 'cancelled';
}

export interface Enemy {
  def: EnemyDef;
  hp: number;
  block: number;
  poise: number;
  poiseMax: number;
  burn: number;
  strength: number;
  broken: boolean;
  guarding: boolean;
  /** 本回合被推迟的总格数。 */
  delayed: number;
  /** 倒数重来以后，时间轴模板往后错开几回合。 */
  skip?: number;
  actions: EnemyAction[];
}

/** 放在时间轴上的符印，走到该回合该时刻时触发。 */
export interface Seal {
  round: number;
  at: number;
  power: number;
  delay: number;
  /** 放下时的编号，预览里靠它认出挪了位置的那一枚；旧存档里的没有。 */
  uid?: number;
  /** 会跟着行动走的符印，每推迟一格增加的威力。 */
  hunt?: number;
  /** 已经跟上的行动：哪个敌人的第几个。 */
  prey?: { enemy: number; action: number };
}

export interface BattleStats {
  rounds: number;
  hpLost: number;
  damageDealt: number;
  precise: number;
  breaks: number;
  cancelled: number;
  evolutions: number;
  /** 触发的符印数、推迟的格数、灼烧造成的伤害，用来检查路线是否各有打法。 */
  seals: number;
  delayed: number;
  burned: number;
  played: number;
  /** 打出的灼烧牌、符印牌、推迟牌、吸血牌张数，进化条件按张数算。 */
  burnCards: number;
  sealCards: number;
  delayCards: number;
  bloodCards: number;
  /** 用掉的噬能，以及前三回合里羁绊到过的最高值。 */
  spent: number;
  rushBond: number;
}

/** 进化期间的被动。 */
export type PerkKind =
  /** 精准防御时反伤。 */
  | 'riposte'
  /** 施加的灼烧更多。 */
  | 'kindle'
  /** 每触发一枚符印，之后的符印更强。 */
  | 'chain'
  /** 每推迟一格造成伤害。 */
  | 'sting'
  /** 每推迟一格得到噬能。 */
  | 'harvest'
  /** 进化时得到噬能。 */
  | 'load'
  /** 每咬中一个敌人，多回复生命；连打几段也只多一次。 */
  | 'leech'
  /** 第一次耗噬能的攻击再打一轮，数值是这一轮的伤害倍率。 */
  | 'twin'
  /** 进化时得到噬能，这一回合怎么用都不减少。 */
  | 'endless';
export interface Perk {
  kind: PerkKind;
  /** 数值，依次对应路线的每个形态；0 是那个形态没有。 */
  power: number[];
  text: (power: number) => string;
}

export interface PartnerDef {
  id: PartnerId;
  name: string;
  /** 选路线之前的形态，从成长期起；只有一个时，选了路线才能进化。 */
  forms: string[];
  /** 选定路线之前会的能力。 */
  abilities: Ability[];
  deck: string[];
  /** 第一次能选的路线。 */
  routes: RouteId[];
}

/** 进化条件：选路线前的战斗里，这件事做满几次就开放这条路线。 */
export interface Goal {
  stat:
    | 'precise'
    | 'burnCards'
    | 'sealCards'
    | 'delayCards'
    | 'bloodCards'
    | 'cancelled'
    | 'spent'
    | 'rushBond';
  count: number;
  text: (count: number) => string;
}
/** 一段进化路线。走完一段还能接着选的写在 next 里，几段连起来就是一张图。 */
export interface RouteDef {
  id: RouteId;
  /** 依次的形态，第一个在 tier 阶段用上，之后每个阶段换下一个。 */
  forms: string[];
  tier: number;
  /** 什么时候选：打完第一场，或者打败第一章的首领。 */
  after: 'fight' | 'boss';
  tag: string;
  /** 没有条件的随时能选。 */
  goal?: Goal;
  /** 条件做满之前不会露面。 */
  secret?: boolean;
  /** 会的能力，主要的那种在前。 */
  abilities: Ability[];
  /** 上一段会这些能力时，第一个形态也留着；再进化一次就不再抽得到。 */
  keeps?: Ability[];
  /** 选定路线时直接换入的两张核心牌。 */
  core?: [string, string];
  /** 选定路线时把一张起始牌换成另一张。 */
  swap?: { from: string; to: string };
  perks?: Perk[];
  /** 进化花的羁绊，不写就用通常的。 */
  cost?: number;
  /** 最多拿到哪个阶段的牌。 */
  cap?: number;
  /** 护盾早一格落下也算精准防御。 */
  early?: boolean;
  next?: RouteId[];
}

/** 结算记录的种类，界面据此选动效。 */
export type EventKind =
  | 'hit'
  | 'burn'
  | 'seal'
  | 'break'
  | 'cancel'
  | 'shift'
  | 'kill'
  | 'rage'
  | 'drop'
  | 'attack'
  | 'dodge'
  | 'act'
  | 'shield'
  | 'precise'
  | 'counter'
  | 'heal'
  | 'cost'
  | 'evolve'
  | 'energy'
  /** 希望徽章留住了最后一点生命。 */
  | 'endure';

/** 供界面播放的结算记录；每次行动前清空。 */
export interface BattleEvent {
  kind: EventKind;
  text: string;
  /** 相关的敌人下标，以及它的第几个行动。 */
  enemy?: number;
  action?: number;
  /** 伤害、护盾等数值。 */
  amount?: number;
  /** 玩家损失的生命。 */
  player?: number;
  /** 敌人受到的这一下来自卡牌之外：符印，反伤与路线被动，或补上的那一轮；掉的牌是偷来的。 */
  source?: 'seal' | 'passive' | 'twin' | 'steal';
}

export interface Battle {
  rng: number;
  seq: number;
  partner: PartnerId;
  route: RouteId | null;
  /** 可进化到的阶段：1 成熟期，2 完全体，3 究极体。 */
  tier: number;
  round: number;
  /** 时间指针，回合开始为 0。 */
  cursor: number;
  hp: number;
  maxHp: number;
  block: number;
  /** 本回合护盾已挡下的伤害。 */
  parried: number;
  /** 回合结束时护盾不清空。 */
  holdBlock: boolean;
  bond: number;
  /** 本回合处于进化状态，手牌使用进化面。 */
  evolved: boolean;
  rally: number;
  haste: number;
  /** 下一次攻击伤害翻倍。 */
  counter: boolean;
  /** 本回合还能躲开几次攻击。 */
  dodge: number;
  /** 噬能，跨回合保留。 */
  charge: number;
  /** 本回合付出的生命。 */
  paid: number;
  /** 本回合已经补过一轮攻击。 */
  twinned: boolean;
  /** 带着的徽章。 */
  badges: BadgeId[];
  /** 希望徽章还没用过。 */
  hope: boolean;
  /** 本回合已经攻击过，勇气徽章不再加伤害。 */
  struck: boolean;
  /** 被红瞳定住的手牌，和结了冰的那一格；没有就是 null。 */
  locked: number | null;
  ice: number | null;
  seals: Seal[];
  /** 本回合触发过的符印枚数。 */
  fired: number;
  draw: Card[];
  hand: Card[];
  discard: Card[];
  exhausted: Card[];
  enemies: Enemy[];
  /** 在破绽时被击败的敌人，各掉落一张自己的牌。 */
  drops: string[];
  outcome: 'ongoing' | 'won' | 'lost';
  stats: BattleStats;
  events: BattleEvent[];
}

export type Action =
  /** at 为符印放置的时刻；不晚于落点的时刻算下回合。 */
  | { type: 'play'; uid: number; target?: number; at?: number }
  | { type: 'evolve' }
  /** keep 为留到下回合的牌；不给则自动保留。 */
  | { type: 'end'; keep?: number[] };

/** 决策脚本：读取当前战斗，返回一个合法行动。 */
export type Policy = (battle: Battle) => Action;
