// 小妖兽：攒噬能，再一口气用光。第一战不能进化，打完就选第一次；打败第一章的首领后再选一次。
// 不是每条路都到究极体：幻影兽停在完全体，换来便宜的进化。
import { repeat } from './deck';
import type { PartnerFile } from './deck';

export const impmon: PartnerFile = {
  partner: {
    id: 'impmon',
    name: '小妖兽',
    forms: ['impmon'],
    abilities: ['charge', 'delay', 'burn'],
    deck: [
      ...repeat('claw', 3),
      ...repeat('guard', 2),
      ...repeat('block', 2),
      ...repeat('fireball', 1),
      ...repeat('prank', 2),
      ...repeat('night', 2),
    ],
    routes: ['sorcery', 'devil', 'blaster'],
  },
  routes: [
    // 第一次选：决定接下来抽得到哪些牌，没有条件；变成恶魔兽还会把火球换成獠牙。
    {
      id: 'sorcery',
      forms: ['sorcerymon'],
      tier: 1,
      after: 'fight',
      tag: '噬能与推迟',
      abilities: ['charge', 'delay'],
      next: ['phantom', 'matador'],
    },
    {
      id: 'devil',
      forms: ['devimon'],
      tier: 1,
      after: 'fight',
      tag: '噬能与吸血',
      abilities: ['charge', 'blood'],
      swap: { from: 'fireball', to: 'fang' },
      next: ['matador', 'vamdemon'],
    },
    // 第二次选：决定怎么打到最后。
    {
      id: 'phantom',
      forms: ['phantomon'],
      tier: 2,
      after: 'boss',
      tag: '推迟攒噬能',
      goal: { stat: 'cancelled', count: 6, text: (count) => `取消 ${count} 次敌方行动` },
      abilities: ['charge', 'delay'],
      core: ['bind', 'finale'],
      perks: [{ kind: 'harvest', power: [2], text: (power) => `每推迟一格，噬能＋${power}` }],
      cost: 4,
      cap: 2,
    },
    {
      id: 'matador',
      forms: ['matadormon', 'beelzebumon'],
      tier: 2,
      after: 'boss',
      tag: '噬能连击',
      goal: { stat: 'spent', count: 31, text: (count) => `消耗 ${count} 噬能` },
      abilities: ['charge'],
      keeps: ['blood'],
      core: ['trick', 'finale'],
      cost: 4,
      perks: [
        { kind: 'load', power: [3, 0], text: (power) => `进化时噬能＋${power}` },
        { kind: 'twin', power: [0, 0.5], text: () => '首次耗噬能的攻击，再补半伤一轮' },
      ],
    },
    {
      id: 'vamdemon',
      forms: ['vamdemon', 'belialvamdemon'],
      tier: 2,
      after: 'boss',
      tag: '付血与吸血',
      goal: { stat: 'bloodCards', count: 7, text: (count) => `打出 ${count} 张吸血牌` },
      abilities: ['blood'],
      core: ['torrent', 'nightraid'],
      perks: [{ kind: 'leech', power: [4, 5], text: (power) => `每咬中一个敌人，多回复 ${power}` }],
    },
    // 隐藏路线：第一战攒满羁绊才会出现，一步到位。
    {
      id: 'blaster',
      forms: ['beelzebumonblaster'],
      tier: 1,
      after: 'fight',
      secret: true,
      tag: '噬能不减',
      goal: { stat: 'rushBond', count: 8, text: () => '第一战 3 回合内攒满羁绊' },
      abilities: ['charge', 'burn'],
      core: ['trick', 'finale'],
      perks: [
        {
          kind: 'endless',
          power: [6],
          text: () => '进化时噬能攒满，用了也不减少',
        },
      ],
    },
  ],
  names: {
    impmon: '小妖兽',
    sorcerymon: '术士兽',
    devimon: '恶魔兽',
    phantomon: '幻影兽',
    matadormon: '斗牛士兽',
    vamdemon: '吸血魔兽',
    beelzebumon: '别西卜兽',
    belialvamdemon: '贝利亚吸血魔兽',
    beelzebumonblaster: '别西卜兽疾风形态',
  },
};
