import type {
  Metric as SchemaMetric,
  PersistedActivity,
  PersistedBattle,
  PersistedCard,
  PersistedEnemy,
  PersistedEnemyModifier,
  PersistedMapNode,
  PersistedMeta,
  PersistedReward,
  PersistedRun,
  PersistedSave,
} from './saveSchema';

export type Partner = PersistedRun['partner'];
export type Branch = NonNullable<PersistedRun['branch']>;
export type Screen = PersistedRun['screen'];
export type NodeKind = PersistedMapNode['kind'];
export type CardKind = 'attack' | 'skill' | 'power' | 'status';
export type Special =
  | 'detonate'
  | 'shieldhit'
  | 'markburst'
  | 'copy'
  | 'cannon'
  | 'purge'
  | 'sacrifice'
  | 'devour'
  | 'devouraura'
  | 'lure'
  | 'spinstep'
  | 'windup'
  | 'pyre'
  | 'izuna';
export interface CardDef {
  id: string;
  name: string;
  cost: number;
  kind: CardKind;
  family: Partner | Branch | 'common' | 'status';
  text: string;
  damage?: number;
  hits?: number;
  shield?: number;
  burn?: number;
  mark?: number;
  markPower?: number;
  draw?: number;
  heal?: number;
  energy?: number;
  charge?: number;
  chargeMultiplier?: number;
  chargedDamage?: number;
  upgradeDamage?: number;
  // 强化后的吸血量（不设置则强化不改变吸血）
  upgradeDrain?: number;
  // 散射攻击：第 1 段锁定所选目标，其余段从存活敌人中随机索敌（逐段独立结算与动画）
  scatter?: boolean;
  // 消耗至多 N 层蓄能，每层使每段伤害 +1（不清空全部蓄能）
  chargeSeg?: number;
  upgradeText?: string;
  // 强化后额外抽牌（设置后能量强化不再享受默认 +1）
  upgradeDraw?: number;
  strength?: number;
  all?: boolean;
  exhaust?: boolean;
  special?: Special;
  art: string;
  unlockForm?: string;
  unlockForms?: string[];
  series?: string;
  weak?: number;
  drain?: number;
  // 只有本回合此前已主动自损，才能触发此牌的吸血
  drainRequiresSelfCost?: boolean;
  // 本回合下一张攻击牌一次性追加的总伤害，不按段数或目标数放大
  nextAttackBonus?: number;
  copyChoice?: boolean;
  upgrade: CardUpgrade;
  // 比例吸血：每造成 N 点生命伤害回复 1 生命（与 drain 二选一）
  drainRatio?: number;
  upgradeDrainRatio?: number;
  devour?: number;
  devourPower?: number;
  devourShield?: number;
  devourWeak?: number;
  devourHeal?: number;
  // 消耗至多 3 层噬能，每层增加的攻击段数
  devourHits?: number;
  // devourHits 消耗噬能的上限（不设默认 3）
  devourHitsCap?: number;
  // 此牌击败敌人时获得噬能
  killDevour?: number;
  // 此牌击败敌人时抽牌
  killDraw?: number;
  // 自损牌：此牌击败敌人时返还本牌的自损生命
  refundSelfCostOnKill?: boolean;
  // 风压推进：本回合下一张攻击牌增加段数
  windupHits?: number;
  // 目标生命低于一半时每段额外伤害
  executeBonus?: number;
  // 目标已有灼烧时每段额外伤害，不消耗灼烧
  burningBonus?: number;
  // 盾击类：当前护盾每 N 点追加 1 伤害（默认 2）
  shieldDiv?: number;
  // 消耗目标全部灼烧，每层获得的额外护盾
  burnShield?: number;
  // 使目标已有灼烧翻倍，不叠加首次灼烧的额外层数
  burnDouble?: boolean;
  // 消耗全部护盾，每点追加的伤害
  shieldSpend?: number;
  // 末日审判：灼烧每层追加伤害但不消耗灼烧
  burnPower?: number;
  // 若本回合已自损过，额外追加伤害
  selfCostBonus?: number;
  // 若本回合已消耗过符印，额外施加的符印层数
  burstMarkBonus?: number;
  // 本回合第二张及以后的攻击牌打出时伤害翻倍
  multiAttackDouble?: boolean;
  devourVuln?: number;
  devourVulnFallback?: number;
  devourAuraGain?: number;
  // 消耗全部噬能，每 N 层获得 1 力量
  devourStrength?: number;
  devourAll?: boolean;
  convert?: number;
}
// 强化存放最终数值，不再通过卡牌类型推断减费或逐段增伤。
export type CardUpgrade = Partial<Omit<CardDef, 'upgrade'>> & { text: string };
export type Card = PersistedCard;
export interface EnemyDef {
  id: string;
  name: string;
  art: string;
  hp: number;
  style:
    | 'charge'
    | 'jam'
    | 'shield'
    | 'buff'
    | 'evade'
    | 'rapid'
    | 'spider'
    | 'chicken'
    | 'sword'
    | 'core'
    | 'expanded';
  scan: boolean;
  support?: string;
  guard?: boolean;
  onDeath?: 'explode' | 'rally';
}
export type Enemy = PersistedEnemy;
export interface Intent {
  name: string;
  type: 'attack' | 'block' | 'debuff' | 'buff' | 'heal';
  damage: number;
  hits: number;
  shield: number;
  detail: string;
  heal?: number;
  // 未指定时治疗缺血最多的存活同伴；self 仅治疗行动者
  healTarget?: 'self';
  drain?: number;
  jam?: number;
  strength?: number;
  strengthTarget?: 'self' | 'all';
  strengthCap?: number;
  summon?: string[];
  pierce?: boolean;
}
export type BattleNumber = PersistedBattle['feedback'][number];
export type Metric = SchemaMetric;
// 运行时的活动统计允许只记录已发生的指标，不要求持久化 Schema 推导出完整字典。
export type Activity = Omit<PersistedActivity, 'counts'> & {
  counts: Partial<Record<Metric, number>>;
};
export type Battle = Omit<PersistedBattle, 'activity' | 'startActivity'> & {
  activity: Activity;
  startActivity: Activity;
};
export type EnemyModifier = PersistedEnemyModifier;
export type MapNode = PersistedMapNode;
export type Reward = PersistedReward;
export type Run = Omit<
  PersistedRun,
  'activity' | 'battle' | 'shopRelicStock' | 'bonuses' | 'eventResolved' | 'spotlight'
> & {
  activity: Activity;
  battle: Battle | null;
  /** 当前运行时始终提供货架；仅旧存档输入允许缺省。 */
  shopRelicStock: string[];
  bonuses: string[];
  /** 回响信号已结算，保留结果页面直到选择离开 */
  eventResolved?: boolean;
  /** 进化后获得的新卡 uid，下一场战斗洗入抽牌堆前半段后清空 */
  spotlight?: string[];
};
export type Meta = Omit<PersistedMeta, 'unlockedRoutes'> & {
  unlockedRoutes: string[];
};
export type Save = Omit<PersistedSave, 'version' | 'meta' | 'run'> & {
  version: 3;
  meta: Meta;
  run: Run | null;
};
export type Action =
  | { type: 'start'; partner: Partner; seed?: number }
  | { type: 'node'; id: string }
  | { type: 'play'; uid: string; target?: string; copyUid?: string }
  | { type: 'endTurn' }
  | { type: 'beginEnemyTurn' }
  | { type: 'enemyStep' }
  | { type: 'finishEnemyTurn' }
  | { type: 'support'; target?: string }
  | { type: 'burst' }
  | { type: 'potion' }
  | { type: 'reward'; card?: string }
  | { type: 'continue' }
  | { type: 'camp'; mode: 'heal' | 'upgrade'; uid?: string }
  | { type: 'buy'; id: string }
  | { type: 'remove'; uid: string }
  | { type: 'event'; choice: 'risk' | 'safe'; uid?: string }
  | { type: 'bless'; id: string }
  | { type: 'track'; form: string | null }
  | { type: 'campEvolution' }
  | { type: 'deferEvolution' }
  | { type: 'rest' }
  | {
      type: 'evolve';
      form?: string;
      branch?: Branch;
      training?: 'attack' | 'defense';
      /** 兼容旧调用；进化不再替换旧牌，此字段已忽略。 */
      replace?: string[];
      inherit?: Run['inherit'];
    }
  | { type: 'convert'; id: string }
  | { type: 'equip'; id: string }
  | { type: 'settings'; key: 'sound' | 'reducedMotion' }
  | { type: 'abandon' };
