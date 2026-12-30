// 游戏内容：卡牌与它们的来历、两位搭档、四条进化路线、敌人与关卡。
// 一张牌怎么得到只看三个字段：pool 是谁能抽，stage 是哪个阶段开放，base 是由哪张牌长成。
// 每种能力先写两张核心牌，再按阶段排，特殊牌在同阶段的最后。
// 数值由 npm run sim 的多种子对照校准，改动后请重跑并更新 docs/reports。
import type { Ability, CardDef, Effect, EnemyDef, PartnerId, RouteId } from './types';

export const PLAYER_MAX_HP = 70;

const cards: CardDef[] = [
  // ---------- 起始牌 ----------
  {
    id: 'claw',
    name: '利爪',
    pool: 'starter',
    time: 1,
    kind: 'attack',
    damage: 6,
    evo: { hits: 2 },
  },
  {
    id: 'guard',
    name: '防御',
    pool: 'starter',
    time: 1,
    kind: 'guard',
    shield: 5,
    evo: { shield: 9 },
  },
  {
    id: 'block',
    name: '架挡',
    pool: 'starter',
    time: 2,
    kind: 'guard',
    shield: 11,
    evo: { shield: 18 },
  },
  {
    id: 'fireball',
    name: '火球',
    pool: 'starter',
    time: 2,
    kind: 'attack',
    damage: 9,
    burn: 3,
    evo: { damage: 12, burn: 5, all: true },
  },
  {
    id: 'rock',
    name: '岩石粉碎',
    pool: 'starter',
    time: 2,
    kind: 'attack',
    damage: 13,
    impact: 2,
    evo: { damage: 18, impact: 4 },
  },
  {
    id: 'charm',
    name: '符咒',
    pool: 'starter',
    time: 2,
    kind: 'skill',
    seal: 8,
    evo: { seal: 9, sealSpan: 2 },
  },
  {
    id: 'shade',
    name: '狐影',
    pool: 'starter',
    time: 1,
    kind: 'skill',
    shield: 2,
    delay: 1,
    evo: { shield: 4, delay: 2 },
  },

  // ---------- 通用池 ----------
  {
    id: 'step',
    name: '疾步',
    pool: 'common',
    time: 0,
    kind: 'guard',
    shield: 6,
    evo: { shield: 10 },
  },
  {
    id: 'roar',
    name: '咆哮',
    pool: 'common',
    time: 0,
    kind: 'skill',
    rally: 4,
    bond: 1,
    evo: { rally: 6 },
  },
  {
    id: 'cannon',
    name: '全力一击',
    pool: 'common',
    time: 3,
    kind: 'attack',
    damage: 28,
    impact: 3,
    evo: { time: 2, damage: 34 },
  },
  {
    id: 'flurry',
    name: '连击',
    pool: 'common',
    time: 2,
    kind: 'attack',
    damage: 6,
    hits: 3,
    evo: { hits: 5 },
  },
  {
    id: 'sweep',
    name: '横扫',
    pool: 'common',
    time: 1,
    kind: 'attack',
    damage: 10,
    all: true,
    evo: { damage: 16 },
  },
  {
    id: 'wall',
    name: '铁壁',
    pool: 'common',
    time: 3,
    kind: 'guard',
    shield: 14,
    evo: { time: 2, shield: 18 },
  },
  {
    id: 'rush',
    name: '提速',
    pool: 'common',
    time: 0,
    kind: 'skill',
    haste: 1,
    evo: { haste: 2 },
  },
  {
    id: 'ram',
    name: '破势',
    pool: 'common',
    time: 1,
    kind: 'attack',
    damage: 8,
    impact: 3,
    evo: { damage: 11, impact: 6 },
  },
  {
    id: 'mend',
    name: '修复',
    pool: 'common',
    time: 2,
    kind: 'skill',
    heal: 3,
    exhaust: true,
    evo: { heal: 7 },
  },
  {
    id: 'brace',
    name: '攻守一体',
    pool: 'common',
    time: 1,
    kind: 'guard',
    damage: 6,
    shield: 4,
    evo: { damage: 9, shield: 8 },
  },

  // ---------- 反击：精准防御后还手 ----------
  {
    id: 'aegis',
    name: '圣盾',
    pool: 'counter',
    stage: 2,
    time: 1,
    kind: 'guard',
    shield: 7,
    counter: true,
    evo: { shield: 10 },
  },
  {
    id: 'verdict',
    name: '审判',
    pool: 'counter',
    stage: 2,
    time: 2,
    kind: 'attack',
    damage: 10,
    preciseDamage: 2,
    evo: { damage: 15, preciseDamage: 3 },
  },
  {
    id: 'riposte',
    name: '盾反',
    pool: 'counter',
    stage: 1,
    time: 1,
    kind: 'guard',
    shield: 5,
    riposte: 8,
    evo: { shield: 8, riposte: 15 },
  },
  {
    id: 'provoke',
    name: '挑衅',
    pool: 'counter',
    stage: 1,
    time: 0,
    kind: 'guard',
    shield: 6,
    delay: -1,
    evo: { shield: 10 },
  },
  {
    id: 'stance',
    name: '架势',
    pool: 'counter',
    stage: 2,
    time: 1,
    kind: 'guard',
    shield: 5,
    haste: 1,
    evo: { shield: 8, haste: 2 },
  },
  {
    id: 'bash',
    name: '盾击',
    pool: 'counter',
    stage: 2,
    base: 'ram',
    time: 1,
    kind: 'attack',
    damage: 8,
    blockDamage: 0.5,
    impact: 3,
    evo: { damage: 11, blockDamage: 1, impact: 6 },
  },
  {
    id: 'holylight',
    name: '神圣光束',
    pool: 'counter',
    stage: 2,
    base: 'fireball',
    time: 2,
    kind: 'attack',
    damage: 14,
    all: true,
    parryDamage: 0.5,
    evo: { parryDamage: 1, damage: 22 },
  },
  {
    id: 'lance',
    name: '圣枪',
    pool: 'counter',
    stage: 3,
    time: 2,
    kind: 'attack',
    damage: 14,
    parryDamage: 1,
    evo: { parryDamage: 1.5, damage: 20 },
  },
  {
    id: 'bulwark',
    name: '不动之盾',
    pool: 'counter',
    stage: 3,
    base: 'wall',
    time: 2,
    kind: 'guard',
    shield: 10,
    holdBlock: true,
    evo: { shield: 16 },
  },
  {
    id: 'royal',
    name: '皇家枪击',
    pool: 'counter',
    stage: 3,
    base: 'rock',
    time: 3,
    kind: 'attack',
    damage: 20,
    shield: 8,
    impact: 2,
    evo: { time: 2, damage: 26, shield: 10, impact: 4 },
  },

  // ---------- 灼烧：叠起来，挑时机引爆 ----------
  {
    id: 'hellfire',
    name: '地狱火',
    pool: 'burn',
    stage: 2,
    time: 1,
    kind: 'attack',
    damage: 2,
    burn: 4,
    evo: { damage: 4, burn: 6 },
  },
  {
    id: 'detonate',
    name: '引爆',
    pool: 'burn',
    stage: 2,
    time: 1,
    kind: 'attack',
    damage: 3,
    detonate: 5,
    evo: { damage: 5, detonate: 0, burnDamage: 5 },
  },
  {
    id: 'heatwave',
    name: '热浪',
    pool: 'burn',
    stage: 1,
    time: 1,
    kind: 'attack',
    damage: 4,
    burn: 3,
    all: true,
    evo: { damage: 6, burn: 5 },
  },
  {
    id: 'overheat',
    name: '过载',
    pool: 'burn',
    stage: 1,
    time: 0,
    kind: 'skill',
    cost: 2,
    burn: 5,
    evo: { cost: 0, burn: 8 },
  },
  {
    id: 'amplify',
    name: '助燃',
    pool: 'burn',
    stage: 2,
    time: 1,
    kind: 'skill',
    burnDouble: 6,
    evo: { burnDouble: 12 },
  },
  {
    id: 'magma',
    name: '炎核重炮',
    pool: 'burn',
    stage: 2,
    base: 'fireball',
    time: 2,
    kind: 'attack',
    damage: 14,
    burn: 7,
    evo: { damage: 18, burn: 9, all: true },
  },
  {
    id: 'fangs',
    name: '焚牙',
    pool: 'burn',
    stage: 2,
    base: 'flurry',
    time: 1,
    kind: 'attack',
    damage: 6,
    hits: 2,
    burningBonus: 5,
    evo: { hits: 4 },
  },
  {
    id: 'devour',
    name: '吞焰',
    pool: 'burn',
    stage: 3,
    time: 1,
    kind: 'guard',
    shield: 2,
    devour: 2,
    evo: { shield: 4, devour: 3 },
  },
  {
    id: 'ember',
    name: '余烬护甲',
    pool: 'burn',
    stage: 3,
    base: 'guard',
    time: 1,
    kind: 'guard',
    shield: 6,
    burnShield: 0.5,
    evo: { shield: 10 },
  },
  {
    id: 'doomsday',
    name: '末日',
    pool: 'burn',
    stage: 3,
    base: 'rock',
    time: 3,
    kind: 'attack',
    damage: 18,
    burnDamage: 4,
    all: true,
    evo: { time: 2, damage: 22, burnDamage: 5 },
  },

  // ---------- 符印：布下多枚，连锁触发 ----------
  {
    id: 'twinseal',
    name: '双符',
    pool: 'seal',
    stage: 2,
    time: 1,
    kind: 'skill',
    seal: 5,
    sealSpan: 2,
    evo: { sealSpan: 2, seal: 7 },
  },
  {
    id: 'release',
    name: '解印',
    pool: 'seal',
    stage: 2,
    time: 1,
    kind: 'attack',
    damage: 4,
    release: 1.5,
    evo: { damage: 6, release: 2.5 },
  },
  {
    id: 'foxfire',
    name: '狐火',
    pool: 'seal',
    stage: 1,
    time: 1,
    kind: 'attack',
    damage: 5,
    burn: 2,
    seal: 5,
    evo: { damage: 7, burn: 3, seal: 8 },
  },
  {
    id: 'purify',
    name: '净化之印',
    pool: 'seal',
    stage: 1,
    time: 1,
    kind: 'guard',
    shield: 5,
    sealShield: 2,
    evo: { shield: 8, sealShield: 3 },
  },
  {
    id: 'array',
    name: '符阵',
    pool: 'seal',
    stage: 2,
    time: 2,
    kind: 'skill',
    seal: 4,
    sealSpan: 4,
    evo: { seal: 5, sealSpan: 4 },
  },
  {
    id: 'kagura',
    name: '神乐铃',
    pool: 'seal',
    stage: 2,
    base: 'roar',
    time: 0,
    kind: 'skill',
    sealBoost: 5,
    bond: 1,
    evo: { sealBoost: 8 },
  },
  {
    id: 'paper',
    name: '纸人',
    pool: 'seal',
    stage: 2,
    base: 'shade',
    time: 0,
    kind: 'skill',
    seal: 5,
    shield: 4,
    evo: { shield: 7, sealSpan: 2 },
  },
  {
    id: 'yinyang',
    name: '阴阳术',
    pool: 'seal',
    stage: 3,
    time: 2,
    kind: 'attack',
    damage: 18,
    firedDamage: 6,
    evo: { damage: 25, firedDamage: 8 },
  },
  {
    id: 'diamond',
    name: '金刚界',
    pool: 'seal',
    stage: 3,
    base: 'block',
    time: 2,
    kind: 'guard',
    shield: 11,
    seal: 5,
    evo: { shield: 18, seal: 8 },
  },
  {
    id: 'spear',
    name: '破魔矢',
    pool: 'seal',
    stage: 3,
    base: 'charm',
    time: 3,
    kind: 'attack',
    damage: 16,
    seal: 14,
    evo: { time: 2, damage: 20, seal: 18 },
  },

  // ---------- 推迟：把敌人的行动往后推 ----------
  {
    id: 'bind',
    name: '缚咒',
    pool: 'delay',
    stage: 2,
    time: 1,
    kind: 'attack',
    damage: 4,
    shield: 2,
    delay: 1,
    evo: { damage: 6, shield: 4, delay: 2 },
  },
  {
    id: 'ambush',
    name: '伏击',
    pool: 'delay',
    stage: 2,
    time: 1,
    kind: 'attack',
    damage: 5,
    delayDamage: 4,
    evo: { damage: 8, delayDamage: 6 },
  },
  {
    id: 'snare',
    name: '绊符',
    pool: 'delay',
    stage: 1,
    time: 1,
    kind: 'skill',
    seal: 6,
    evo: { seal: 8, sealDelay: 2 },
  },
  {
    id: 'mirage',
    name: '错位',
    pool: 'delay',
    stage: 1,
    time: 0,
    kind: 'skill',
    delay: 1,
    evo: { shield: 3 },
  },
  {
    id: 'mist',
    name: '迷雾',
    pool: 'delay',
    stage: 2,
    time: 2,
    kind: 'skill',
    shield: 3,
    delay: 1,
    all: true,
    evo: { shield: 8 },
  },
  {
    id: 'pipefox',
    name: '管狐',
    pool: 'delay',
    stage: 2,
    base: 'brace',
    time: 1,
    kind: 'attack',
    damage: 10,
    shield: 5,
    evo: { damage: 15, shield: 9 },
  },
  {
    id: 'slumber',
    name: '沉睡咒',
    pool: 'delay',
    stage: 2,
    base: 'shade',
    time: 1,
    kind: 'skill',
    shield: 2,
    delay: 2,
    evo: { shield: 4, delay: 3 },
  },
  {
    id: 'drain',
    name: '摄魂',
    pool: 'delay',
    stage: 3,
    time: 1,
    kind: 'guard',
    shield: 5,
    delayShield: 3,
    evo: { shield: 8, delayShield: 5 },
  },
  {
    id: 'izuna',
    name: '饭纲',
    pool: 'delay',
    stage: 3,
    base: 'charm',
    time: 2,
    kind: 'attack',
    damage: 14,
    impact: 2,
    delayDamage: 5,
    evo: { damage: 21, delayDamage: 7 },
  },
  {
    id: 'barrier',
    name: '胎藏界',
    pool: 'delay',
    stage: 3,
    base: 'block',
    time: 2,
    kind: 'guard',
    shield: 11,
    seal: 3,
    sealDelay: 1,
    evo: { shield: 18, seal: 5 },
  },

  // ---------- 敌人牌：在破绽时击败它才掉落，只带一张，每场用一次 ----------
  {
    id: 'club',
    name: '重击',
    pool: 'loot',
    from: 'goblimon',
    time: 1,
    kind: 'attack',
    damage: 20,
    impact: 4,
    exhaust: true,
    evo: { damage: 28, impact: 6 },
  },
  {
    id: 'vanish',
    name: '隐身',
    pool: 'loot',
    from: 'bakemon',
    time: 3,
    kind: 'skill',
    dodge: 1,
    exhaust: true,
    evo: { time: 2, dodge: 2 },
  },
  {
    id: 'scale',
    name: '鳞甲硬化',
    pool: 'loot',
    from: 'monodramon',
    time: 1,
    kind: 'guard',
    shield: 8,
    rally: 2,
    exhaust: true,
    evo: { shield: 12, rally: 3 },
  },
  {
    id: 'nibble',
    name: '啃咬',
    pool: 'loot',
    from: 'kuramon',
    time: 0,
    kind: 'attack',
    damage: 5,
    hits: 3,
    exhaust: true,
    evo: { hits: 5 },
  },
  {
    id: 'bastion',
    name: '举盾',
    pool: 'loot',
    from: 'knightmon',
    time: 2,
    kind: 'guard',
    shield: 8,
    holdBlock: true,
    exhaust: true,
    evo: { shield: 14 },
  },
  {
    id: 'windup',
    name: '上紧发条',
    pool: 'loot',
    from: 'hagurumon',
    time: 0,
    kind: 'skill',
    rally: 4,
    haste: 2,
    exhaust: true,
    evo: { rally: 6 },
  },
  {
    id: 'web',
    name: '毒丝',
    pool: 'loot',
    from: 'dokugumon',
    time: 1,
    kind: 'skill',
    burn: 3,
    delay: 1,
    all: true,
    exhaust: true,
    evo: { burn: 5, delay: 2 },
  },
  {
    id: 'deathclaw',
    name: '死亡之爪',
    pool: 'loot',
    from: 'devimon',
    time: 2,
    kind: 'attack',
    damage: 20,
    heal: 8,
    exhaust: true,
    evo: { damage: 28, heal: 12 },
  },
  {
    id: 'overlord',
    name: '霸王拳',
    pool: 'loot',
    from: 'ogremon',
    time: 3,
    kind: 'attack',
    damage: 38,
    impact: 6,
    exhaust: true,
    evo: { time: 2, damage: 46, impact: 8 },
  },
];
export const CARDS: Record<string, CardDef> = Object.fromEntries(cards.map((c) => [c.id, c]));

export const isUpgraded = (id: string) => id.endsWith('+');
export const baseId = (id: string) => id.replace('+', '');
/** 升级把两面的主要数值提高约三成，至少加 1。 */
const UPGRADED_FIELDS = [
  'damage',
  'shield',
  'heal',
  'burn',
  'seal',
  'rally',
  'burnDouble',
  'sealBoost',
] as const;
const raise = <T extends Effect>(effect: T): T => {
  const next = { ...effect };
  for (const key of UPGRADED_FIELDS)
    if (next[key]) next[key] = next[key]! + Math.max(1, Math.round(next[key]! * 0.3));
  return next;
};
const upgradedCards = new Map<string, CardDef>();
/** 按编号取卡牌定义；「claw+」是升级后的利爪。 */
export function cardDef(id: string): CardDef {
  if (!isUpgraded(id)) return CARDS[id];
  let def = upgradedCards.get(id);
  if (!def) {
    const base = CARDS[baseId(id)];
    def = { ...raise(base), id, name: `${base.name}＋`, evo: raise(base.evo) };
    // 没有可提高的数值时（提速、错位），附带少量护盾。
    if (UPGRADED_FIELDS.every((key) => !base[key]))
      def = { ...def, shield: 3, evo: { ...def.evo, shield: 5 } };
    upgradedCards.set(id, def);
  }
  return def;
}
/** 能升级的牌：未升级过即可。 */
export const upgradable = (id: string) => !isUpgraded(id);

/** 敌人掉落的牌；首领没有。 */
export const lootOf = (enemy: string) => cards.find((card) => card.from === enemy)?.id;

export const STAGE_NAMES = ['成长期', '成熟期', '完全体', '究极体'];
export const ABILITY_NAMES: Record<Ability, string> = {
  counter: '反击',
  burn: '灼烧',
  seal: '符印',
  delay: '推迟',
};
export const ABILITIES = Object.keys(ABILITY_NAMES) as Ability[];

export interface PartnerDef {
  id: PartnerId;
  name: string;
  tag: string;
  /** 成长期、成熟期；完全体与究极体由路线决定。 */
  forms: [string, string];
  /** 选定路线之前会的能力。 */
  abilities: Ability[];
  deck: string[];
  routes: RouteId[];
}
const repeat = (id: string, count: number) => Array.from({ length: count }, () => id);
export const PARTNERS: Record<PartnerId, PartnerDef> = {
  guilmon: {
    id: 'guilmon',
    name: '基尔兽',
    tag: '等时机',
    forms: ['guilmon', 'growlmon'],
    abilities: ['burn', 'counter'],
    deck: [
      ...repeat('claw', 3),
      ...repeat('guard', 3),
      ...repeat('block', 2),
      ...repeat('fireball', 2),
      ...repeat('rock', 2),
    ],
    routes: ['duke', 'megidra'],
  },
  renamon: {
    id: 'renamon',
    name: '妖狐兽',
    tag: '先布置',
    forms: ['renamon', 'kyubimon'],
    abilities: ['seal', 'delay', 'burn'],
    deck: [
      ...repeat('claw', 3),
      ...repeat('guard', 3),
      ...repeat('block', 2),
      ...repeat('charm', 2),
      ...repeat('shade', 2),
    ],
    routes: ['sakuya', 'kuzuha'],
  },
};
export const PARTNER_IDS = Object.keys(PARTNERS) as PartnerId[];
export const DECK_SIZE = 12;

/** 进化条件：选路线前的两场战斗里，这件事做满几次就开放这条路线。 */
export interface Goal {
  stat: 'precise' | 'burnCards' | 'sealCards' | 'delayCards';
  count: number;
  text: (count: number) => string;
}
export interface RouteDef {
  id: RouteId;
  /** 完全体、究极体。 */
  forms: [string, string];
  tag: string;
  goal: Goal;
  /** 会的能力，主要的那种在前。同一位搭档的两条路线不会有相同的能力。 */
  abilities: Ability[];
  /** 选定路线时直接换入的两张核心牌。 */
  core: [string, string];
  /** 进化期间被动的数值，依次为完全体、究极体。 */
  power: [number, number];
  /** 被动说明。 */
  passive: (power: number) => string;
  /** 护盾早一格落下也算精准防御。 */
  early?: boolean;
}
export const ROUTES: Record<RouteId, RouteDef> = {
  duke: {
    id: 'duke',
    forms: ['wargrowlmon', 'dukemon'],
    tag: '防守反击',
    goal: { stat: 'precise', count: 4, text: (count) => `精准防御 ${count} 次` },
    abilities: ['counter'],
    core: ['aegis', 'verdict'],
    power: [4, 6],
    passive: (power) => `精准防御时反伤 ${power}`,
    early: true,
  },
  megidra: {
    id: 'megidra',
    forms: ['blackwargrowlmon', 'megidramon'],
    tag: '灼烧引爆',
    goal: { stat: 'burnCards', count: 5, text: (count) => `打出 ${count} 张灼烧牌` },
    abilities: ['burn'],
    core: ['hellfire', 'detonate'],
    power: [3, 5],
    passive: (power) => `施加灼烧＋${power}`,
  },
  sakuya: {
    id: 'sakuya',
    forms: ['taomon', 'sakuyamon'],
    tag: '符印连锁',
    goal: { stat: 'sealCards', count: 6, text: (count) => `打出 ${count} 张符印牌` },
    abilities: ['seal', 'burn'],
    core: ['twinseal', 'release'],
    power: [1, 2],
    passive: (power) => `每触发一枚符印，之后的符印＋${power}`,
  },
  kuzuha: {
    id: 'kuzuha',
    forms: ['doumon', 'kuzuhamon'],
    tag: '推迟行动',
    goal: { stat: 'delayCards', count: 4, text: (count) => `打出 ${count} 张推迟牌` },
    abilities: ['delay'],
    core: ['bind', 'ambush'],
    power: [3, 5],
    passive: (power) => `每推迟一格造成 ${power} 伤害`,
  },
};
/** 路线被动在该阶段的数值。 */
export const passiveValue = (route: RouteId, tier: number) =>
  ROUTES[route].power[tier >= 3 ? 1 : 0];

export const FORM_NAMES: Record<string, string> = {
  guilmon: '基尔兽',
  growlmon: '古拉兽',
  wargrowlmon: '大古拉兽',
  blackwargrowlmon: '黑大古拉兽',
  dukemon: '红莲骑士兽',
  megidramon: '灭世魔龙兽',
  renamon: '妖狐兽',
  kyubimon: '九尾狐兽',
  taomon: '祭师兽',
  doumon: '道士兽',
  sakuyamon: '沙古牙兽',
  kuzuhamon: '葛叶兽',
};
/** 该阶段进化后的形态编号：选定路线之前最多到成熟期。 */
export const evolvedForm = (partner: PartnerId, route: RouteId | null, tier: number) =>
  tier >= 2 && route
    ? ROUTES[route].forms[Math.min(tier, 3) - 2]
    : PARTNERS[partner].forms[Math.min(tier, 1)];
/** 一个形态：在哪个阶段，属于哪条路线。成长期和成熟期两条路线共用。 */
export interface FormDef {
  id: string;
  tier: number;
  route: RouteId | null;
}
/** 一位搭档的全部形态，走完一条路线再列另一条。 */
export const formsOf = (partner: PartnerId): FormDef[] => [
  ...PARTNERS[partner].forms.map((id, tier) => ({ id, tier, route: null })),
  ...PARTNERS[partner].routes.flatMap((route) =>
    ROUTES[route].forms.map((id, i) => ({ id, tier: i + 2, route })),
  ),
];

/** 某个卡池里的全部卡牌编号。 */
export const poolCards = (pool: CardDef['pool']) =>
  cards.filter((card) => card.pool === pool).map((card) => card.id);

/** 现在会的能力：选定路线之后只看路线。 */
export const abilitiesOf = (partner: PartnerId, route: RouteId | null) =>
  route ? ROUTES[route].abilities : PARTNERS[partner].abilities;
/** 能长成哪些特殊牌。 */
export const growsInto = (id: string) =>
  cards.filter((card) => card.base === baseId(id)).map((card) => card.id);

/** 走到某个阶段时，有机会拿到的全部牌。 */
export function cardsFor(partner: PartnerId, route: RouteId | null, stage: number) {
  const found = new Set([...PARTNERS[partner].deck, ...poolCards('common')]);
  const open = abilitiesOf(partner, route)
    .flatMap(poolCards)
    .filter((id) => CARDS[id].stage! <= stage);
  // 特殊牌也可以由另一张特殊牌长成，一直找到没有新的为止。
  for (let size = 0; size < found.size;) {
    size = found.size;
    for (const id of open) if (!CARDS[id].base || found.has(CARDS[id].base)) found.add(id);
  }
  return [...found];
}
/** 哪些形态拿得到这张牌，按进化的先后排列。 */
export const usersOf = (id: string) =>
  PARTNER_IDS.flatMap((partner) =>
    formsOf(partner)
      .filter(({ tier, route }) => tier > 0 && cardsFor(partner, route, tier).includes(id))
      .map((form) => form.id),
  );

// 每种敌人都有轻重分明的回合：重击回合考防守与卡点，喘息回合适合进攻或进化。
const enemies: EnemyDef[] = [
  {
    // 考基础卡点：一次蓄力重击，之后有整回合的空当。
    id: 'goblimon',
    name: '哥布林兽',
    hp: 86,
    poise: 5,
    pattern: [
      [
        { at: 2, name: '棍击', damage: 7 },
        { at: 5, name: '棍击', damage: 7 },
      ],
      [{ at: 5, name: '重击', damage: 20, chargeFrom: 3 }],
      [{ at: 4, name: '战吼', strength: 2 }],
    ],
  },
  {
    // 考手速：时刻 3 之后不可选中，只能先打后防；符印仍能打中它。
    id: 'bakemon',
    name: '猛鬼兽',
    trait: '时刻 3 后隐身，只有符印能打中。',
    hp: 70,
    poise: 4,
    vanishAfter: 3,
    pattern: [
      [{ at: 5, name: '鬼爪', damage: 10 }],
      [
        { at: 4, name: '鬼爪', damage: 12 },
        { at: 6, name: '怨念', damage: 9 },
      ],
      [{ at: 3, name: '哀嚎', strength: 2 }],
    ],
  },
  {
    // 考蓄力应对：硬化的回合打不动它，紧接着就是连撞与重拳。
    id: 'monodramon',
    name: '独角龙兽',
    hp: 80,
    poise: 6,
    pattern: [
      [{ at: 1, name: '鳞甲硬化', shield: 12, strength: 1, swift: true }],
      [
        { at: 3, name: '撞击', damage: 8 },
        { at: 5, name: '撞击', damage: 8 },
      ],
      [{ at: 4, name: '粉碎拳', damage: 20, chargeFrom: 2 }],
    ],
  },
  {
    // 考击杀顺序：死亡时强化存活的同伴。
    id: 'kuramon',
    name: '库拉蒙',
    trait: '被击败时，同伴每段伤害＋2。',
    hp: 28,
    poise: 3,
    onDeathStrength: 2,
    pattern: [
      [{ at: 3, name: '啃咬', damage: 6 }],
      [
        { at: 2, name: '啃咬', damage: 4 },
        { at: 6, name: '啃咬', damage: 4 },
      ],
    ],
  },
  {
    // 考目标选择：举盾期间替同伴承伤。
    id: 'knightmon',
    name: '骑士兽',
    trait: '举盾后替同伴承伤，出现破绽时失效。',
    hp: 84,
    poise: 5,
    pattern: [
      [
        { at: 1, name: '举盾', shield: 6, guardAllies: true, swift: true },
        { at: 5, name: '斩击', damage: 10 },
      ],
      [{ at: 4, name: '狂战斩', damage: 9, hits: 2, chargeFrom: 2 }],
      [
        { at: 1, name: '举盾', shield: 10, guardAllies: true, swift: true },
        { at: 6, name: '磨剑', strength: 2 },
      ],
    ],
  },
  {
    // 考速战：拖得越久越痛。
    id: 'hagurumon',
    name: '齿轮兽',
    hp: 60,
    poise: 4,
    pattern: [
      [
        { at: 2, name: '上紧发条', strength: 2 },
        { at: 5, name: '齿轮', damage: 5 },
      ],
      [
        { at: 3, name: '齿轮', damage: 5 },
        { at: 6, name: '上紧发条', strength: 2 },
      ],
    ],
  },
  {
    // 考持续防守：小攻击多而密，结茧的回合是空当。
    id: 'dokugumon',
    name: '毒蛛兽',
    hp: 80,
    poise: 6,
    pattern: [
      [
        { at: 2, name: '毒丝', damage: 5 },
        { at: 4, name: '毒丝', damage: 5 },
        { at: 6, name: '毒丝', damage: 5 },
      ],
      [
        { at: 1, name: '突刺', damage: 6, swift: true },
        { at: 3, name: '毒丝', damage: 6 },
        { at: 5, name: '毒丝', damage: 6 },
      ],
      [{ at: 3, name: '结茧', shield: 10, strength: 1 }],
    ],
  },
  {
    // 精英：连击回合与蓄力大招交替。
    id: 'devimon',
    name: '恶魔兽',
    hp: 300,
    poise: 8,
    pattern: [
      [
        { at: 2, name: '爪击', damage: 15 },
        { at: 6, name: '爪击', damage: 15 },
      ],
      [
        { at: 1, name: '恶意', strength: 2, swift: true },
        { at: 4, name: '邪翼', shield: 10 },
      ],
      [{ at: 5, name: '死亡之爪', damage: 43, chargeFrom: 2 }],
    ],
  },
  {
    // 精英：每三回合一次超重击，前两回合是准备期。
    id: 'ogremon',
    name: '奥加兽',
    hp: 310,
    poise: 9,
    pattern: [
      [{ at: 3, name: '骨棒', damage: 20 }],
      [
        { at: 2, name: '骨棒', damage: 14 },
        { at: 5, name: '骨棒', damage: 14 },
      ],
      [{ at: 5, name: '霸王拳', damage: 48, chargeFrom: 1 }],
    ],
  },
  {
    // 首领：连射、装填、蓄力炮击循环；装填的回合是抢攻和进化的窗口。
    id: 'beelzebumon',
    name: '别西卜兽',
    hp: 430,
    poise: 10,
    pattern: [
      [
        { at: 2, name: '连射', damage: 4, hits: 3 },
        { at: 5, name: '连射', damage: 5, hits: 3 },
      ],
      [{ at: 3, name: '装填', shield: 16, strength: 1 }],
      [
        { at: 1, name: '黑暗之爪', damage: 9, swift: true },
        { at: 5, name: '死亡加农', damage: 40, chargeFrom: 3 },
      ],
    ],
  },
];
export const ENEMIES: Record<string, EnemyDef> = Object.fromEntries(enemies.map((e) => [e.id, e]));

export interface Stage {
  label: string;
  /** 候选阵容，按局内随机数抽取其一。 */
  encounters: string[][];
  /** 本场可进化到的阶段。 */
  tier: number;
  /** 胜利后抽几次奖励，每次三张里选一张。 */
  picks: number;
  /** 敌人生命与伤害的倍率，让同一种敌人在后面的战斗里更强。 */
  hp: number;
  damage: number;
  /** 战前经过营地：休息与特训各回复多少比例的最大生命，特训另外升级一张牌。 */
  camp?: { rest: number; train: number };
}
/** 按关卡倍率调整后的敌人。 */
export function stageEnemy(id: string, stage: Stage): EnemyDef {
  const def = ENEMIES[id];
  return {
    ...def,
    hp: Math.round(def.hp * stage.hp),
    pattern: def.pattern.map((actions) =>
      actions.map((a) => (a.damage ? { ...a, damage: Math.round(a.damage * stage.damage) } : a)),
    ),
  };
}
/** 黄昏街区。第二场后选定进化路线，第五场后在营地休整，再打首领。 */
export const GAUNTLET: Stage[] = [
  {
    label: '第一战',
    encounters: [['goblimon'], ['bakemon'], ['monodramon']],
    tier: 1,
    picks: 1,
    hp: 1.15,
    damage: 1.25,
  },
  {
    label: '第二战',
    encounters: [
      ['goblimon', 'kuramon'],
      ['hagurumon', 'kuramon'],
      ['monodramon', 'kuramon'],
    ],
    tier: 1,
    picks: 1,
    hp: 1.15,
    damage: 1.15,
  },
  {
    label: '第三战',
    encounters: [
      ['knightmon', 'kuramon'],
      ['bakemon', 'hagurumon'],
      ['dokugumon', 'kuramon'],
    ],
    tier: 2,
    picks: 2,
    hp: 1.55,
    damage: 1.5,
  },
  {
    label: '第四战',
    encounters: [
      ['knightmon', 'goblimon'],
      ['monodramon', 'bakemon'],
      ['dokugumon', 'hagurumon'],
    ],
    tier: 2,
    picks: 2,
    hp: 1.7,
    damage: 1.6,
  },
  {
    label: '精英',
    encounters: [['devimon'], ['ogremon']],
    tier: 3,
    picks: 2,
    hp: 1,
    damage: 1.1,
  },
  {
    label: '首领',
    encounters: [['beelzebumon']],
    tier: 3,
    picks: 0,
    hp: 1.1,
    damage: 1.1,
    camp: { rest: 0.4, train: 0.3 },
  },
];
/** 打完这一场后选择进化路线。 */
export const ROUTE_AFTER = 1;
