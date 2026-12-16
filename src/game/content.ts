// 游戏内容：基尔兽 12 张牌、三个形态、5 种敌人、1 个精英与 1 个首领。
// 数值由 npm run sim 的多种子对照校准，改动后请重跑并更新 docs/reports。
import type { Attribute, CardDef, EnemyDef, FormDef } from './types';

export const PLAYER_ATTRIBUTE: Attribute = 'Vi';
export const PLAYER_MAX_HP = 80;

const cards: CardDef[] = [
  { id: 'claw', name: '利爪', time: 1, kind: 'attack', text: '5 伤害。', damage: 5 },
  { id: 'guard', name: '防御指令', time: 1, kind: 'guard', text: '7 护盾。', shield: 7 },
  {
    id: 'fireball',
    name: '火球',
    time: 1,
    kind: 'attack',
    text: '4 伤害，2 灼烧。Ⅱ：6 伤害，3 灼烧。',
    damage: 4,
    burn: 2,
    evo: { stage: 1, damage: 6, burn: 3 },
  },
  {
    id: 'rock',
    name: '岩石粉碎',
    time: 2,
    kind: 'attack',
    text: '11 伤害，冲击 2。',
    damage: 11,
    impact: 2,
  },
  {
    id: 'twin',
    name: '双刃斩',
    time: 2,
    kind: 'attack',
    text: '4×2 伤害。Ⅱ：5×2，目标有灼烧时每段＋1。',
    damage: 4,
    hits: 2,
    evo: { stage: 1, damage: 5, burningBonus: 1 },
  },
  {
    id: 'heatwave',
    name: '热浪',
    time: 1,
    kind: 'attack',
    text: '全体 3 伤害，1 灼烧。',
    damage: 3,
    burn: 1,
    all: true,
  },
  {
    id: 'ember',
    name: '余烬护甲',
    time: 1,
    kind: 'guard',
    text: '5 护盾，场上每层灼烧＋1。Ⅱ：基础 8 护盾。',
    shield: 5,
    burnShield: 1,
    evo: { stage: 1, shield: 8 },
  },
  {
    id: 'cannon',
    name: '炎核重炮',
    time: 3,
    kind: 'attack',
    text: '16 伤害，冲击 2。Ⅲ：24 伤害，4 灼烧。',
    damage: 16,
    impact: 2,
    evo: { stage: 2, damage: 24, burn: 4 },
  },
  {
    id: 'roar',
    name: '勇气咆哮',
    time: 1,
    kind: 'skill',
    text: '获得 1 羁绊，本回合攻击每段＋2。耗竭。',
    rally: 2,
    bond: 1,
    exhaust: true,
  },
  {
    id: 'detonate',
    name: '烈焰引爆',
    time: 2,
    kind: 'attack',
    text: '6 伤害，消耗目标全部灼烧，每层＋3。',
    damage: 6,
    detonate: 3,
  },
  {
    id: 'step',
    name: '疾步',
    time: 0,
    kind: 'guard',
    text: '3 护盾。Ⅱ：5 护盾。',
    shield: 3,
    evo: { stage: 1, shield: 5 },
  },
  {
    id: 'ram',
    name: '破甲冲撞',
    time: 1,
    kind: 'attack',
    text: '3 伤害，冲击 3。',
    damage: 3,
    impact: 3,
  },
];
export const CARDS: Record<string, CardDef> = Object.fromEntries(cards.map((c) => [c.id, c]));

export const STARTER_DECK = [
  'claw',
  'claw',
  'claw',
  'guard',
  'guard',
  'guard',
  'fireball',
  'fireball',
  'rock',
  'twin',
];
/** 战后奖励池；两种脚本共用同一套挑选顺序，差异只来自战斗内决策。 */
export const REWARD_POOL = [
  'heatwave',
  'ember',
  'cannon',
  'roar',
  'detonate',
  'step',
  'ram',
  'fireball',
  'rock',
  'twin',
];

export const FORMS: FormDef[] = [
  { id: 'guilmon', name: '基尔兽', passive: '无。' },
  {
    id: 'growlmon',
    name: '古拉兽',
    passive: '每回合首次施加灼烧，额外＋1 层。',
    skill: { name: '排气烈焰', time: 1, damage: 5, impact: 2, burn: 1 },
  },
  {
    id: 'wargrowlmon',
    name: '大古拉兽',
    passive: '攻击每段伤害＋2。',
    skill: { name: '原子爆裂', time: 2, damage: 10, impact: 2, all: true },
  },
];

const enemies: EnemyDef[] = [
  {
    // 考基础卡点：固定时刻的重击。
    id: 'goblimon',
    name: '哥布林兽',
    trait: '固定时刻的重击。把护盾牌正好落在它出手的时刻，就是精准防御。',
    attribute: 'Vi',
    hp: 76,
    poise: 4,
    pattern: [
      [{ at: 4, name: '重击', damage: 13 }],
      [
        { at: 2, name: '棍击', damage: 7 },
        { at: 5, name: '重击', damage: 13 },
      ],
    ],
  },
  {
    // 考手速：时刻 3 之后不可选中，只能先打后防。
    id: 'bakemon',
    name: '猛鬼兽',
    trait: '时刻 3 之后隐身，本回合无法再被选中。先打它，再防守。',
    attribute: 'Vi',
    hp: 58,
    poise: 3,
    vanishAfter: 3,
    pattern: [
      [{ at: 5, name: '鬼爪', damage: 10 }],
      [
        { at: 4, name: '鬼爪', damage: 10 },
        { at: 6, name: '怨念', damage: 7, pierce: true },
      ],
    ],
  },
  {
    // 考破韧：疫苗克制病毒，冲击减半，硬破不划算。
    id: 'monodramon',
    name: '独角龙兽',
    trait: '疫苗克制病毒：你对它的冲击减半，很难打出破绽。',
    attribute: 'Va',
    hp: 66,
    poise: 5,
    pattern: [
      [
        { at: 1, name: '鳞甲硬化', shield: 8, swift: true },
        { at: 6, name: '粉碎拳', damage: 17, chargeFrom: 4 },
      ],
      [
        { at: 3, name: '撞击', damage: 8 },
        { at: 5, name: '撞击', damage: 8 },
      ],
    ],
  },
  {
    // 考击杀顺序：死亡时强化存活的同伴。
    id: 'kuramon',
    name: '库拉蒙',
    trait: '被击败时，存活的同伴每段伤害＋2。注意击杀顺序。',
    attribute: 'Un',
    hp: 24,
    poise: 2,
    onDeathStrength: 2,
    pattern: [
      [{ at: 3, name: '啃咬', damage: 5 }],
      [
        { at: 2, name: '啃咬', damage: 5 },
        { at: 5, name: '啃咬', damage: 5 },
      ],
    ],
  },
  {
    // 考目标选择：举盾期间替同伴承伤；数据被病毒克制，容易打出破绽。
    id: 'knightmon',
    name: '骑士兽',
    trait: '举盾后替同伴承受指定目标的攻击，打出破绽才会失效。病毒克制数据：你对它的冲击翻倍。',
    attribute: 'Da',
    hp: 80,
    poise: 5,
    pattern: [
      [
        { at: 1, name: '举盾', shield: 6, guardAllies: true, swift: true },
        { at: 5, name: '斩击', damage: 14 },
      ],
      [
        { at: 1, name: '举盾', shield: 6, guardAllies: true, swift: true },
        { at: 4, name: '狂战斩', damage: 8, hits: 2 },
      ],
    ],
  },
  {
    // 精英：蓄力大招要么打断，要么硬吃。
    id: 'devimon',
    name: '恶魔兽',
    trait: '死亡之爪威力极大。在它出手前打出破绽，或用进化打断。',
    attribute: 'Vi',
    hp: 130,
    poise: 6,
    pattern: [
      [
        { at: 2, name: '爪击', damage: 11 },
        { at: 5, name: '死亡之爪', damage: 24, chargeFrom: 3 },
      ],
      [
        { at: 3, name: '邪翼', damage: 8, hits: 2 },
        { at: 6, name: '爪击', damage: 11 },
      ],
      [
        { at: 1, name: '恶意', strength: 2, swift: true },
        { at: 4, name: '爪击', damage: 11 },
      ],
    ],
  },
  {
    // 首领：连射与蓄力炮击同回合出现，只来得及处理其一。
    id: 'beelzebumon',
    name: '别西卜兽',
    trait: '连射与死亡加农同回合出现；装填后每段伤害＋1，拖得越久越危险。',
    attribute: 'Vi',
    hp: 340,
    poise: 8,
    pattern: [
      [
        { at: 2, name: '连射', damage: 4, hits: 3 },
        { at: 6, name: '死亡加农', damage: 22, chargeFrom: 4 },
      ],
      [
        { at: 1, name: '黑暗之爪', damage: 7, swift: true },
        { at: 5, name: '压制射击', damage: 4, hits: 3 },
      ],
      [
        { at: 3, name: '装填', shield: 14, strength: 1 },
        { at: 5, name: '连射', damage: 4, hits: 3 },
      ],
    ],
  },
];
export const ENEMIES: Record<string, EnemyDef> = Object.fromEntries(enemies.map((e) => [e.id, e]));

export interface Stage {
  label: string;
  /** 候选阵容，按局内随机数抽取其一。 */
  encounters: string[][];
  /** 本场可进化到的最高阶段。 */
  maxStage: number;
  /** 战前在营地回复的最大生命比例。 */
  restBefore?: number;
  reward: boolean;
}
/** 黄昏街区：三场普通战、一场精英战、首领前的营地与首领战。 */
export const GAUNTLET: Stage[] = [
  {
    label: '普通一',
    encounters: [['goblimon'], ['bakemon'], ['monodramon']],
    maxStage: 1,
    reward: true,
  },
  {
    label: '普通二',
    encounters: [
      ['goblimon', 'kuramon'],
      ['knightmon', 'kuramon'],
      ['bakemon', 'goblimon'],
    ],
    maxStage: 1,
    reward: true,
  },
  {
    label: '普通三',
    encounters: [
      ['knightmon', 'goblimon'],
      ['monodramon', 'bakemon'],
      ['knightmon', 'bakemon'],
    ],
    maxStage: 1,
    reward: true,
  },
  { label: '精英', encounters: [['devimon'], ['devimon', 'kuramon']], maxStage: 2, reward: true },
  { label: '首领', encounters: [['beelzebumon']], maxStage: 2, restBefore: 0.3, reward: false },
];
