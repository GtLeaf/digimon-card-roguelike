// 敌人。每种敌人都有轻重分明的回合：重击回合考防守与卡点，喘息回合适合进攻或进化。
import type { EnemyDef } from './types';
import { t } from '../lang';

export const enemies: EnemyDef[] = [
  {
    // 考基础卡点：一次蓄力重击，之后有整回合的空当。
    id: 'goblimon',
    name: t('哥布林兽', 'Goblimon'),
    hp: 86,
    poise: 5,
    pattern: [
      [
        { at: 2, name: t('棍击', 'Club'), damage: 7 },
        { at: 5, name: t('棍击', 'Club'), damage: 7 },
      ],
      [{ at: 5, name: t('重击', 'Smash'), damage: 20, chargeFrom: 3 }],
      [{ at: 4, name: t('战吼', 'War Cry'), strength: 2 }],
    ],
  },
  {
    // 考手速：时刻 3 之后不可选中，只能先打后防；符印仍能打中它。
    id: 'bakemon',
    name: t('猛鬼兽', 'Bakemon'),
    trait: t('时刻 3 后隐身，只有符印能打中。', 'Hides after step 3. Only Seals can hit it then.'),
    hp: 70,
    poise: 4,
    vanishAfter: 3,
    pattern: [
      [{ at: 5, name: t('鬼爪', 'Ghost Claw'), damage: 10 }],
      [
        { at: 4, name: t('鬼爪', 'Ghost Claw'), damage: 12 },
        { at: 6, name: t('怨念', 'Grudge'), damage: 9 },
      ],
      [{ at: 3, name: t('哀嚎', 'Wail'), strength: 2 }],
    ],
  },
  {
    // 考蓄力应对：硬化的回合打不动它，紧接着就是连撞与重拳。
    id: 'monodramon',
    name: t('独角龙兽', 'Monodramon'),
    hp: 80,
    poise: 6,
    pattern: [
      [{ at: 1, name: t('鳞甲硬化', 'Harden Scales'), shield: 12, strength: 1, swift: true }],
      [
        { at: 3, name: t('撞击', 'Ram'), damage: 8 },
        { at: 5, name: t('撞击', 'Ram'), damage: 8 },
      ],
      [{ at: 4, name: t('粉碎拳', 'Beat Knuckle'), damage: 20, chargeFrom: 2 }],
    ],
  },
  {
    // 考击杀顺序：死亡时强化存活的同伴。
    id: 'kuramon',
    name: t('库拉蒙', 'Kuramon'),
    trait: t('被击败时，同伴每段伤害＋2。', 'When it falls, its allies deal +2 per hit.'),
    hp: 28,
    poise: 3,
    onDeathStrength: 2,
    pattern: [
      [{ at: 3, name: t('啃咬', 'Nibble'), damage: 6 }],
      [
        { at: 2, name: t('啃咬', 'Nibble'), damage: 4 },
        { at: 6, name: t('啃咬', 'Nibble'), damage: 4 },
      ],
    ],
  },
  {
    // 考目标选择：举盾期间替同伴承伤。
    id: 'knightmon',
    name: t('骑士兽', 'Knightmon'),
    trait: t(
      '举盾后替同伴承伤，出现破绽时失效。',
      'Behind its shield it takes hits for allies, until Break.',
    ),
    hp: 84,
    poise: 5,
    pattern: [
      [
        { at: 1, name: t('举盾', 'Raise Shield'), shield: 6, guardAllies: true, swift: true },
        { at: 5, name: t('斩击', 'Slash'), damage: 10 },
      ],
      [{ at: 4, name: t('狂战斩', 'Berserk Sword'), damage: 9, hits: 2, chargeFrom: 2 }],
      [
        { at: 1, name: t('举盾', 'Raise Shield'), shield: 10, guardAllies: true, swift: true },
        { at: 6, name: t('磨剑', 'Sharpen'), strength: 2 },
      ],
    ],
  },
  {
    // 考速战：拖得越久越痛。
    id: 'hagurumon',
    name: t('齿轮兽', 'Hagurumon'),
    hp: 60,
    poise: 4,
    pattern: [
      [
        { at: 2, name: t('上紧发条', 'Wind Up'), strength: 2 },
        { at: 5, name: t('齿轮', 'Gear'), damage: 5 },
      ],
      [
        { at: 3, name: t('齿轮', 'Gear'), damage: 5 },
        { at: 6, name: t('上紧发条', 'Wind Up'), strength: 2 },
      ],
    ],
  },
  {
    // 考持续防守：小攻击多而密，结茧的回合是空当。
    id: 'dokugumon',
    name: t('毒蛛兽', 'Dokugumon'),
    hp: 80,
    poise: 6,
    pattern: [
      [
        { at: 2, name: t('毒丝', 'Poison Thread'), damage: 5 },
        { at: 4, name: t('毒丝', 'Poison Thread'), damage: 5 },
        { at: 6, name: t('毒丝', 'Poison Thread'), damage: 5 },
      ],
      [
        { at: 1, name: t('突刺', 'Stab'), damage: 6, swift: true },
        { at: 3, name: t('毒丝', 'Poison Thread'), damage: 6 },
        { at: 5, name: t('毒丝', 'Poison Thread'), damage: 6 },
      ],
      [{ at: 3, name: t('结茧', 'Cocoon'), shield: 10, strength: 1 }],
    ],
  },
  {
    // 考节奏：一回合两下轻的，一回合一下重的，蜷起来时趁机进攻。
    id: 'mushmon',
    name: t('蘑菇兽', 'Mushroomon'),
    hp: 78,
    poise: 5,
    pattern: [
      [
        { at: 3, name: t('毒孢子', 'Spores'), damage: 6 },
        { at: 6, name: t('毒孢子', 'Spores'), damage: 8 },
      ],
      [{ at: 5, name: t('蘑菇炸弹', 'Fungus Bomb'), damage: 19, chargeFrom: 2 }],
      [{ at: 2, name: t('蜷缩', 'Curl Up'), shield: 10 }],
    ],
  },
  {
    // 考收尾：每回合都有第 6 格的一下，推迟和留到最后的护盾都用得上。
    id: 'clockmon',
    name: t('时钟兽', 'Clockmon'),
    hp: 84,
    poise: 5,
    pattern: [
      [
        { at: 1, name: t('倒计时', 'Countdown'), strength: 1, swift: true },
        { at: 6, name: t('报时', 'Chime'), damage: 12 },
      ],
      [
        { at: 2, name: t('秒针', 'Second Hand'), damage: 5 },
        { at: 4, name: t('秒针', 'Second Hand'), damage: 5 },
        { at: 6, name: t('秒针', 'Second Hand'), damage: 5 },
      ],
      [
        { at: 3, name: t('上弦', 'Wind'), shield: 10 },
        { at: 6, name: t('报时', 'Chime'), damage: 9 },
      ],
    ],
  },
  {
    // 考打破绽：石头身子韧性高，硬化的回合几乎打不动，滚过来之前要挡准。
    id: 'gotsumon',
    name: t('矿石兽', 'Gotsumon'),
    hp: 92,
    poise: 9,
    pattern: [
      [
        { at: 2, name: t('愤怒之石', 'Rock Fist'), damage: 8 },
        { at: 5, name: t('愤怒之石', 'Rock Fist'), damage: 8 },
      ],
      [{ at: 1, name: t('硬化', 'Harden'), shield: 16, swift: true }],
      [{ at: 4, name: t('滚石', 'Boulder'), damage: 19, chargeFrom: 2 }],
    ],
  },
  {
    // 考提前架盾：电击又快又轻，挡不了准的，只能先把护盾举起来。
    id: 'betamon',
    name: t('贝塔兽', 'Betamon'),
    hp: 72,
    poise: 4,
    pattern: [
      [
        { at: 2, name: t('电击', 'Shock'), damage: 5, swift: true },
        { at: 4, name: t('电击', 'Shock'), damage: 5, swift: true },
      ],
      [{ at: 6, name: t('高压电流', 'Electric Shock'), damage: 15, chargeFrom: 4 }],
      [
        { at: 1, name: t('潜水', 'Dive'), shield: 8 },
        { at: 5, name: t('电击', 'Shock'), damage: 6, swift: true },
      ],
    ],
  },
  {
    // 考长线：盘起来的回合积攒护盾，最后一格的冰息可以推迟掉。
    id: 'seadramon',
    name: t('海龙兽', 'Seadramon'),
    hp: 96,
    poise: 6,
    pattern: [
      [{ at: 3, name: t('冰箭', 'Ice Bolt'), damage: 5, hits: 2 }],
      [
        { at: 1, name: t('盘绕', 'Coil'), shield: 12, swift: true },
        { at: 5, name: t('甩尾', 'Tail Whip'), damage: 11 },
      ],
      [{ at: 6, name: t('冰之息', 'Ice Blast'), damage: 20, chargeFrom: 3 }],
    ],
  },
  {
    // 考打断：歌唱完就少一点羁绊，先打它、推迟它或者打出破绽都来得及。
    id: 'gekomon',
    name: t('怪蛙兽', 'Gekomon'),
    trait: t('唱完一首歌，你的羁绊就少 1。', 'Each song it finishes costs you 1 Bond.'),
    hp: 62,
    poise: 4,
    pattern: [
      [{ at: 5, name: t('催眠曲', 'Lullaby'), unbond: 1 }],
      [
        { at: 2, name: t('音波', 'Sound Wave'), damage: 5 },
        { at: 6, name: t('催眠曲', 'Lullaby'), unbond: 1 },
      ],
      [{ at: 4, name: t('音波', 'Sound Wave'), damage: 10 }],
    ],
  },
  {
    // 考应变：快慢夹着来，快的挡不准，慢的才是重的。
    id: 'knightchessmonblack',
    name: t('马棋兽', 'KnightChessmon'),
    hp: 84,
    poise: 6,
    pattern: [
      [
        { at: 1, name: t('跃进', 'Leap'), damage: 5, swift: true },
        { at: 4, name: t('投枪', 'Javelin'), damage: 9 },
      ],
      [
        { at: 3, name: t('跃进', 'Leap'), damage: 5, swift: true },
        { at: 6, name: t('投枪', 'Javelin'), damage: 9 },
      ],
      [{ at: 2, name: t('整队', 'Line Up'), shield: 8, strength: 1 }],
    ],
  },
  {
    // 考击杀顺序：祷告让全体回复，留着它就打不完。
    id: 'bishopchessmon',
    name: t('相棋兽', 'BishopChessmon'),
    trait: t('祷告让它和同伴都回复生命。', 'Its Prayer heals it and its allies.'),
    hp: 74,
    poise: 5,
    pattern: [
      [
        { at: 3, name: t('祷告', 'Prayer'), heal: 9 },
        { at: 6, name: t('圣光', 'Holy Light'), damage: 7 },
      ],
      [{ at: 5, name: t('权杖', 'Scepter'), damage: 14, chargeFrom: 3 }],
      [{ at: 4, name: t('祷告', 'Prayer'), heal: 9, shield: 6 }],
    ],
  },
  {
    // 第一章的精英：红瞳每回合定住一张手牌，挡准一次才解得开。
    id: 'devidramon',
    name: t('邪龙兽', 'Devidramon'),
    trait: t(
      '每回合定住一张手牌，精准防御能解开。',
      'Locks a card each turn. A Perfect guard frees it.',
    ),
    rule: 'glare',
    hp: 190,
    poise: 7,
    pattern: [
      [
        { at: 2, name: t('深红之爪', 'Crimson Claw'), damage: 11 },
        { at: 4, name: t('深红之爪', 'Crimson Claw'), damage: 11 },
      ],
      [
        { at: 3, name: t('黑翼', 'Dark Wing'), damage: 9 },
        { at: 6, name: t('噬咬', 'Bite'), damage: 15 },
      ],
      [{ at: 5, name: t('黑翼俯冲', 'Wing Dive'), damage: 29, chargeFrom: 2 }],
    ],
  },
  {
    // 第一章的精英：冻住自己要出手的一格，牌停不上去，就没法在那里挡准。
    id: 'icedevimon',
    name: t('冰恶魔兽', 'IceDevimon'),
    trait: t(
      '每回合有一格结冰，牌不能停在上面。',
      'One step freezes each turn. No card can land on it.',
    ),
    rule: 'ice',
    hp: 175,
    poise: 7,
    pattern: [
      [
        { at: 3, name: t('冰爪', 'Ice Claw'), damage: 10 },
        { at: 5, name: t('冰爪', 'Ice Claw'), damage: 10 },
      ],
      [{ at: 4, name: t('霜翼', 'Frost Wing'), damage: 21, chargeFrom: 2 }],
      [
        { at: 2, name: t('寒气', 'Chill'), damage: 6 },
        { at: 6, name: t('寒气', 'Chill'), damage: 10 },
      ],
    ],
  },
  {
    // 第二章的精英：你失去多少生命，它就回复多少，挡不满就打不完。
    id: 'devimon',
    name: t('恶魔兽', 'Devimon'),
    trait: t('你失去多少生命，它就回复多少。', 'It heals as much HP as you lose.'),
    rule: 'drain',
    hp: 300,
    poise: 8,
    pattern: [
      [
        { at: 2, name: t('爪击', 'Claw'), damage: 16 },
        { at: 6, name: t('爪击', 'Claw'), damage: 16 },
      ],
      [
        { at: 3, name: t('恶意之触', 'Evil Touch'), damage: 13 },
        { at: 5, name: t('恶意之触', 'Evil Touch'), damage: 13 },
      ],
      [{ at: 5, name: t('死亡之爪', 'Death Claw'), damage: 43, chargeFrom: 2 }],
    ],
  },
  {
    // 第二章的精英：不打出破绽就啃不动，拳头慢而重。
    id: 'rookchessmon',
    name: t('车棋兽', 'RookChessmon'),
    trait: t('露出破绽之前，受到的伤害减半。', 'Takes half damage until Break.'),
    rule: 'armor',
    hp: 240,
    poise: 8,
    pattern: [
      [{ at: 4, name: t('城墙', 'Rampart'), damage: 30, chargeFrom: 2 }],
      [
        { at: 2, name: t('炮击', 'Cannon Fire'), damage: 7, hits: 2 },
        { at: 5, name: t('炮击', 'Cannon Fire'), damage: 7, hits: 2 },
      ],
      [{ at: 6, name: t('王车易位', 'Castling'), damage: 37, chargeFrom: 3 }],
    ],
  },
  {
    // 第一章首领：堂堂正正的两拳，提气的回合是空当，兽王拳要挡准。
    id: 'leomon',
    name: t('狮子兽', 'Leomon'),
    hp: 310,
    poise: 9,
    pattern: [
      [
        { at: 3, name: t('狮子剑', 'Lion Sword'), damage: 14 },
        { at: 6, name: t('狮子剑', 'Lion Sword'), damage: 16 },
      ],
      [{ at: 2, name: t('提气', 'Focus'), shield: 14, strength: 2 }],
      [{ at: 4, name: t('兽王拳', 'Fist of the Beast King'), damage: 45, chargeFrom: 2 }],
    ],
  },
  {
    // 第一章首领：每三回合一次超重击，前两回合是准备期。
    id: 'ogremon',
    name: t('奥加兽', 'Ogremon'),
    hp: 310,
    poise: 9,
    pattern: [
      [{ at: 3, name: t('骨棒', 'Bone Club'), damage: 20 }],
      [
        { at: 2, name: t('骨棒', 'Bone Club'), damage: 14 },
        { at: 5, name: t('骨棒', 'Bone Club'), damage: 14 },
      ],
      [{ at: 5, name: t('霸王拳', 'Pummel Whack'), damage: 48, chargeFrom: 1 }],
    ],
  },
  {
    // 第二章首领：没有防守，一味猛攻，飞弹在最后一格才落下。
    id: 'skullgreymon',
    name: t('丧尸暴龙兽', 'SkullGreymon'),
    hp: 370,
    poise: 10,
    pattern: [
      [{ at: 4, name: t('骨爪', 'Bone Claw'), damage: 24 }],
      [
        { at: 2, name: t('撕咬', 'Rip'), damage: 15 },
        { at: 4, name: t('撕咬', 'Rip'), damage: 15 },
      ],
      [{ at: 6, name: t('背负飞弹', 'Dark Shot'), damage: 50, chargeFrom: 2 }],
    ],
  },
  {
    // 第二章首领：先架起装甲再出手，考先破盾还是先防守。
    id: 'andromon',
    name: t('安杜路兽', 'Andromon'),
    hp: 340,
    poise: 10,
    pattern: [
      [
        { at: 1, name: t('装甲', 'Plating'), shield: 12, swift: true },
        { at: 5, name: t('旋转刃', 'Spinning Blade'), damage: 22 },
      ],
      [
        { at: 3, name: t('机枪', 'Machine Gun'), damage: 5, hits: 4 },
        { at: 6, name: t('校准', 'Calibrate'), strength: 1 },
      ],
      [{ at: 5, name: t('闪电刃', 'Lightning Blade'), damage: 44, chargeFrom: 3 }],
    ],
  },
  {
    // 第三章的精英：数到 0 就是无限炮，打出破绽能让它重新数。
    id: 'machinedramon',
    name: t('机械邪龙兽', 'Machinedramon'),
    trait: t(
      '数到 0 就开炮，打出破绽会重新数。',
      'Fires when the count hits 0. A Break resets it.',
    ),
    rule: 'count',
    hp: 400,
    poise: 10,
    pattern: [
      [
        { at: 2, name: t('激光', 'Laser'), damage: 8, hits: 2 },
        { at: 5, name: t('激光', 'Laser'), damage: 8, hits: 2 },
      ],
      [
        { at: 1, name: t('瞄准', 'Take Aim'), shield: 10, swift: true },
        { at: 4, name: t('巨爪', 'Mega Claw'), damage: 22 },
      ],
      [{ at: 6, name: t('无限炮', 'Giga Cannon'), damage: 66, chargeFrom: 2 }],
    ],
  },
  {
    // 第三章的精英：魔盾挡下的伤害会弹回来，先等等，或者先举盾再打。
    id: 'chaosdukemon',
    name: t('混沌公爵兽', 'ChaosGallantmon'),
    trait: t('打在它护盾上的伤害会弹回来。', 'Damage that hits its Shield bounces back.'),
    rule: 'mirror',
    hp: 360,
    poise: 10,
    pattern: [
      [
        { at: 1, name: t('魔盾', 'Demon Shield'), shield: 16, swift: true },
        { at: 4, name: t('魔枪', 'Demon Lance'), damage: 22 },
      ],
      [
        { at: 2, name: t('突刺', 'Stab'), damage: 9, hits: 2 },
        { at: 5, name: t('突刺', 'Stab'), damage: 9, hits: 2 },
      ],
      [
        { at: 2, name: t('魔盾', 'Demon Shield'), shield: 16 },
        { at: 5, name: t('审判射击', 'Judecca Prison'), damage: 39, chargeFrom: 3 },
      ],
    ],
  },
  {
    // 最后的首领：连射、装填、蓄力炮击循环；装填的回合是抢攻和进化的窗口。
    id: 'beelzebumon',
    name: t('别西卜兽', 'Beelzemon'),
    hp: 430,
    poise: 10,
    pattern: [
      [
        { at: 2, name: t('连射', 'Double Impact'), damage: 4, hits: 3 },
        { at: 5, name: t('连射', 'Double Impact'), damage: 5, hits: 3 },
      ],
      [{ at: 3, name: t('装填', 'Reload'), shield: 16, strength: 1 }],
      [
        { at: 1, name: t('黑暗之爪', 'Darkness Claw'), damage: 9, swift: true },
        { at: 5, name: t('死亡加农', 'Cannon'), damage: 40, chargeFrom: 3 },
      ],
    ],
  },
];
