// 时间轴战斗的类型定义。规则层不依赖界面，可在 Node 里直接跑模拟。

export type Attribute = 'Va' | 'Vi' | 'Da' | 'Un';

/** 卡牌与形态技共用的效果字段。 */
export interface Effect {
  /** 每段伤害。 */
  damage?: number;
  hits?: number;
  /** 每段冲击；有伤害时默认 1。 */
  impact?: number;
  shield?: number;
  burn?: number;
  /** 作用于全部可选中的敌人。 */
  all?: boolean;
  /** 消耗目标全部灼烧，每层追加到首段的伤害。 */
  detonate?: number;
  /** 场上每层灼烧追加的护盾。 */
  burnShield?: number;
  /** 本回合之后的攻击每段伤害加值。 */
  rally?: number;
  bond?: number;
  /** 目标已有灼烧时每段额外伤害。 */
  burningBonus?: number;
}

export interface CardDef extends Effect {
  id: string;
  name: string;
  /** 耗时：既是费用也是出手顺序。 */
  time: number;
  kind: 'attack' | 'guard' | 'skill';
  text: string;
  exhaust?: boolean;
  /** 进化效果：当前阶段达到 stage 时，用这里的字段覆盖基础效果。 */
  evo?: Effect & { stage: number };
}

export interface Card {
  uid: number;
  id: string;
}

export interface FormDef {
  id: string;
  name: string;
  passive: string;
  skill?: Effect & { name: string; time: number };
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
  /** 蓄力起始时刻，仅用于预告；能否取消统一由破绽规则决定。 */
  chargeFrom?: number;
  /** 迅捷：同一时刻先于玩家的牌结算。 */
  swift?: boolean;
  /** 贯穿：无视一半护盾。 */
  pierce?: boolean;
  /** 举盾：本回合替同伴承受指定目标的攻击，直到被打出破绽。 */
  guardAllies?: boolean;
}

export interface EnemyDef {
  id: string;
  name: string;
  attribute: Attribute;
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
}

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
  actions: EnemyAction[];
}

export interface BattleStats {
  rounds: number;
  hpLost: number;
  damageDealt: number;
  precise: number;
  breaks: number;
  cancelled: number;
  evolutions: number;
  degenerations: number;
  hastes: number;
}

/** 供界面播放的结算记录；每次行动前清空。 */
export interface BattleEvent {
  tone: 'good' | 'bad' | 'info';
  text: string;
  /** 受到伤害的敌人下标与数值。 */
  enemy?: number;
  amount?: number;
  /** 玩家损失的生命。 */
  player?: number;
}

export interface Battle {
  rng: number;
  seq: number;
  round: number;
  /** 时间指针，回合开始为 0。 */
  cursor: number;
  /** 本回合可用时刻数；疲劳时为 5。 */
  ticks: number;
  hp: number;
  maxHp: number;
  block: number;
  bond: number;
  stage: number;
  /** 本场到达过的最高阶段；退化后低于它，不能再进化。 */
  peak: number;
  /** 定时进化规则下，当前形态剩余的回合数。 */
  formRounds: number;
  maxStage: number;
  rally: number;
  /** 已花羁绊加速：下一张有耗时的牌少花 1 个时刻。 */
  haste: boolean;
  skillUsed: boolean;
  skillFree: boolean;
  burnedThisRound: boolean;
  draw: Card[];
  hand: Card[];
  discard: Card[];
  exhausted: Card[];
  enemies: Enemy[];
  outcome: 'ongoing' | 'won' | 'lost';
  stats: BattleStats;
  events: BattleEvent[];
}

export type Action =
  | { type: 'play'; uid: number; target?: number }
  | { type: 'skill'; target?: number }
  | { type: 'evolve' }
  | { type: 'haste' }
  | { type: 'end' };

/** 决策脚本：读取当前战斗，返回一个合法行动。 */
export type Policy = (battle: Battle) => Action;
