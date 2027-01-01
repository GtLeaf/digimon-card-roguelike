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
    // 考节奏：一回合两下轻的，一回合一下重的，蜷起来时趁机进攻。
    id: 'mushmon',
    name: '蘑菇兽',
    hp: 78,
    poise: 5,
    pattern: [
      [
        { at: 3, name: '毒孢子', damage: 6 },
        { at: 6, name: '毒孢子', damage: 8 },
      ],
      [{ at: 5, name: '蘑菇炸弹', damage: 19, chargeFrom: 2 }],
      [{ at: 2, name: '蜷缩', shield: 10 }],
    ],
  },
  {
    // 考收尾：每回合都有第 6 格的一下，推迟和留到最后的护盾都用得上。
    id: 'clockmon',
    name: '时钟兽',
    hp: 84,
    poise: 5,
    pattern: [
      [
        { at: 1, name: '倒计时', strength: 1, swift: true },
        { at: 6, name: '报时', damage: 12 },
      ],
      [
        { at: 2, name: '秒针', damage: 5 },
        { at: 4, name: '秒针', damage: 5 },
        { at: 6, name: '秒针', damage: 5 },
      ],
      [
        { at: 3, name: '上弦', shield: 10 },
        { at: 6, name: '报时', damage: 9 },
      ],
    ],
  },
  {
    // 考打破绽：石头身子韧性高，硬化的回合几乎打不动，滚过来之前要挡准。
    id: 'gotsumon',
    name: '矿石兽',
    hp: 92,
    poise: 9,
    pattern: [
      [
        { at: 2, name: '愤怒之石', damage: 8 },
        { at: 5, name: '愤怒之石', damage: 8 },
      ],
      [{ at: 1, name: '硬化', shield: 16, swift: true }],
      [{ at: 4, name: '滚石', damage: 19, chargeFrom: 2 }],
    ],
  },
  {
    // 考提前架盾：电击又快又轻，挡不了准的，只能先把护盾举起来。
    id: 'betamon',
    name: '贝塔兽',
    hp: 72,
    poise: 4,
    pattern: [
      [
        { at: 2, name: '电击', damage: 5, swift: true },
        { at: 4, name: '电击', damage: 5, swift: true },
      ],
      [{ at: 6, name: '高压电流', damage: 15, chargeFrom: 4 }],
      [
        { at: 1, name: '潜水', shield: 8 },
        { at: 5, name: '电击', damage: 6, swift: true },
      ],
    ],
  },
  {
    // 考长线：盘起来的回合积攒护盾，最后一格的冰息可以推迟掉。
    id: 'seadramon',
    name: '海龙兽',
    hp: 96,
    poise: 6,
    pattern: [
      [{ at: 3, name: '冰箭', damage: 5, hits: 2 }],
      [
        { at: 1, name: '盘绕', shield: 12, swift: true },
        { at: 5, name: '甩尾', damage: 11 },
      ],
      [{ at: 6, name: '冰之息', damage: 20, chargeFrom: 3 }],
    ],
  },
  {
    // 考打断：歌唱完就少一点羁绊，先打它、推迟它或者打出破绽都来得及。
    id: 'gekomon',
    name: '怪蛙兽',
    trait: '唱完一首歌，你的羁绊就少 1。',
    hp: 62,
    poise: 4,
    pattern: [
      [{ at: 5, name: '催眠曲', unbond: 1 }],
      [
        { at: 2, name: '音波', damage: 5 },
        { at: 6, name: '催眠曲', unbond: 1 },
      ],
      [{ at: 4, name: '音波', damage: 10 }],
    ],
  },
  {
    // 考应变：快慢夹着来，快的挡不准，慢的才是重的。
    id: 'knightchessmonblack',
    name: '马棋兽',
    hp: 84,
    poise: 6,
    pattern: [
      [
        { at: 1, name: '跃进', damage: 5, swift: true },
        { at: 4, name: '投枪', damage: 9 },
      ],
      [
        { at: 3, name: '跃进', damage: 5, swift: true },
        { at: 6, name: '投枪', damage: 9 },
      ],
      [{ at: 2, name: '整队', shield: 8, strength: 1 }],
    ],
  },
  {
    // 考击杀顺序：祷告让全体回复，留着它就打不完。
    id: 'bishopchessmon',
    name: '相棋兽',
    trait: '祷告让它和同伴都回复生命。',
    hp: 74,
    poise: 5,
    pattern: [
      [
        { at: 3, name: '祷告', heal: 9 },
        { at: 6, name: '圣光', damage: 7 },
      ],
      [{ at: 5, name: '权杖', damage: 14, chargeFrom: 3 }],
      [{ at: 4, name: '祷告', heal: 9, shield: 6 }],
    ],
  },
  {
    // 第一章的精英：红瞳每回合定住一张手牌，挡准一次才解得开。
    id: 'devidramon',
    name: '邪龙兽',
    trait: '每回合定住一张手牌，精准防御能解开。',
    rule: 'glare',
    hp: 190,
    poise: 7,
    pattern: [
      [
        { at: 2, name: '深红之爪', damage: 11 },
        { at: 4, name: '深红之爪', damage: 11 },
      ],
      [
        { at: 3, name: '黑翼', damage: 9 },
        { at: 6, name: '噬咬', damage: 15 },
      ],
      [{ at: 5, name: '黑翼俯冲', damage: 29, chargeFrom: 2 }],
    ],
  },
  {
    // 第一章的精英：冻住自己要出手的一格，牌停不上去，就没法在那里挡准。
    id: 'icedevimon',
    name: '冰恶魔兽',
    trait: '每回合有一格结冰，牌不能停在上面。',
    rule: 'ice',
    hp: 175,
    poise: 7,
    pattern: [
      [
        { at: 3, name: '冰爪', damage: 10 },
        { at: 5, name: '冰爪', damage: 10 },
      ],
      [{ at: 4, name: '霜翼', damage: 21, chargeFrom: 2 }],
      [
        { at: 2, name: '寒气', damage: 6 },
        { at: 6, name: '寒气', damage: 10 },
      ],
    ],
  },
  {
    // 第二章的精英：你失去多少生命，它就回复多少，挡不满就打不完。
    id: 'devimon',
    name: '恶魔兽',
    trait: '你失去多少生命，它就回复多少。',
    rule: 'drain',
    hp: 300,
    poise: 8,
    pattern: [
      [
        { at: 2, name: '爪击', damage: 16 },
        { at: 6, name: '爪击', damage: 16 },
      ],
      [
        { at: 3, name: '恶意之触', damage: 13 },
        { at: 5, name: '恶意之触', damage: 13 },
      ],
      [{ at: 5, name: '死亡之爪', damage: 43, chargeFrom: 2 }],
    ],
  },
  {
    // 第二章的精英：不打出破绽就啃不动，拳头慢而重。
    id: 'rookchessmon',
    name: '车棋兽',
    trait: '露出破绽之前，受到的伤害减半。',
    rule: 'armor',
    hp: 240,
    poise: 8,
    pattern: [
      [{ at: 4, name: '城墙', damage: 30, chargeFrom: 2 }],
      [
        { at: 2, name: '炮击', damage: 7, hits: 2 },
        { at: 5, name: '炮击', damage: 7, hits: 2 },
      ],
      [{ at: 6, name: '王车易位', damage: 37, chargeFrom: 3 }],
    ],
  },
  {
    // 第一章首领：堂堂正正的两拳，提气的回合是空当，兽王拳要挡准。
    id: 'leomon',
    name: '狮子兽',
    hp: 310,
    poise: 9,
    pattern: [
      [
        { at: 3, name: '狮子剑', damage: 14 },
        { at: 6, name: '狮子剑', damage: 16 },
      ],
      [{ at: 2, name: '提气', shield: 14, strength: 2 }],
      [{ at: 4, name: '兽王拳', damage: 45, chargeFrom: 2 }],
    ],
  },
  {
    // 第一章首领：每三回合一次超重击，前两回合是准备期。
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
    // 第二章首领：没有防守，一味猛攻，飞弹在最后一格才落下。
    id: 'skullgreymon',
    name: '丧尸暴龙兽',
    hp: 370,
    poise: 10,
    pattern: [
      [{ at: 4, name: '骨爪', damage: 24 }],
      [
        { at: 2, name: '撕咬', damage: 15 },
        { at: 4, name: '撕咬', damage: 15 },
      ],
      [{ at: 6, name: '背负飞弹', damage: 50, chargeFrom: 2 }],
    ],
  },
  {
    // 第二章首领：先架起装甲再出手，考先破盾还是先防守。
    id: 'andromon',
    name: '安杜路兽',
    hp: 340,
    poise: 10,
    pattern: [
      [
        { at: 1, name: '装甲', shield: 12, swift: true },
        { at: 5, name: '旋转刃', damage: 22 },
      ],
      [
        { at: 3, name: '机枪', damage: 5, hits: 4 },
        { at: 6, name: '校准', strength: 1 },
      ],
      [{ at: 5, name: '闪电刃', damage: 44, chargeFrom: 3 }],
    ],
  },
  {
    // 第三章的精英：数到 0 就是无限炮，打出破绽能让它重新数。
    id: 'machinedramon',
    name: '机械邪龙兽',
    trait: '数到 0 就开炮，打出破绽会重新数。',
    rule: 'count',
    hp: 400,
    poise: 10,
    pattern: [
      [
        { at: 2, name: '激光', damage: 8, hits: 2 },
        { at: 5, name: '激光', damage: 8, hits: 2 },
      ],
      [
        { at: 1, name: '瞄准', shield: 10, swift: true },
        { at: 4, name: '巨爪', damage: 22 },
      ],
      [{ at: 6, name: '无限炮', damage: 66, chargeFrom: 2 }],
    ],
  },
  {
    // 第三章的精英：魔盾挡下的伤害会弹回来，先等等，或者先举盾再打。
    id: 'chaosdukemon',
    name: '混沌公爵兽',
    trait: '打在它护盾上的伤害会弹回来。',
    rule: 'mirror',
    hp: 360,
    poise: 10,
    pattern: [
      [
        { at: 1, name: '魔盾', shield: 16, swift: true },
        { at: 4, name: '魔枪', damage: 22 },
      ],
      [
        { at: 2, name: '突刺', damage: 9, hits: 2 },
        { at: 5, name: '突刺', damage: 9, hits: 2 },
      ],
      [
        { at: 2, name: '魔盾', shield: 16 },
        { at: 5, name: '审判射击', damage: 39, chargeFrom: 3 },
      ],
    ],
  },
  {
    // 最后的首领：连射、装填、蓄力炮击循环；装填的回合是抢攻和进化的窗口。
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
