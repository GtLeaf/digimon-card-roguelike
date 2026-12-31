// 敌人。每种敌人都有轻重分明的回合：重击回合考防守与卡点，喘息回合适合进攻或进化。
import type { EnemyDef } from './types';

export const enemies: EnemyDef[] = [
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
