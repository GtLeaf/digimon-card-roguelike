// 小妖兽：攒噬能，再一口气用光。第一战不能进化，打完就选第一次；打败第一章的首领后再选一次。
// 不是每条路都到究极体：幻影兽停在完全体，换来便宜的进化。
import { repeat } from './deck';
import type { PartnerFile } from './deck';
import { t } from '../../lang';

export const impmon: PartnerFile = {
  partner: {
    id: 'impmon',
    name: t('小妖兽', 'Impmon'),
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
      tag: t('噬能与推迟', 'Charge and Delay'),
      abilities: ['charge', 'delay'],
      next: ['phantom', 'matador'],
    },
    {
      id: 'devil',
      forms: ['devimon'],
      tier: 1,
      after: 'fight',
      tag: t('噬能与吸血', 'Charge and Drain'),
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
      tag: t('推迟攒噬能', 'Charge from Delay'),
      goal: {
        stat: 'cancelled',
        count: 7,
        text: (count) => t(`取消 ${count} 次敌方行动`, `Cancel ${count} enemy moves`),
      },
      abilities: ['charge', 'delay'],
      core: ['bind', 'finale'],
      perks: [
        {
          kind: 'harvest',
          power: [2],
          text: (power) => t(`每推迟一格，噬能＋${power}`, `+${power} Charge per step delayed`),
        },
      ],
      cost: 4,
      cap: 2,
    },
    {
      id: 'matador',
      forms: ['matadormon', 'beelzebumon'],
      tier: 2,
      after: 'boss',
      tag: t('噬能连击', 'Charge combos'),
      goal: {
        stat: 'spent',
        count: 37,
        text: (count) => t(`消耗 ${count} 噬能`, `Use ${count} Charge`),
      },
      abilities: ['charge'],
      keeps: ['blood'],
      core: ['trick', 'finale'],
      cost: 4,
      perks: [
        {
          kind: 'load',
          power: [3, 0],
          text: (power) => t(`进化时噬能＋${power}`, `+${power} Charge on evolving`),
        },
        {
          kind: 'twin',
          power: [0, 0.5],
          text: () =>
            t(
              '首次耗噬能的攻击，再补半伤一轮',
              'First attack that uses Charge strikes again at half damage',
            ),
        },
      ],
    },
    {
      id: 'vamdemon',
      forms: ['vamdemon', 'belialvamdemon'],
      tier: 2,
      after: 'boss',
      tag: t('付血与吸血', 'Pay HP and drain it'),
      goal: {
        stat: 'bloodCards',
        count: 7,
        text: (count) => t(`打出 ${count} 张吸血牌`, `Play ${count} Drain cards`),
      },
      abilities: ['blood'],
      core: ['torrent', 'nightraid'],
      perks: [
        {
          kind: 'leech',
          power: [4, 5],
          text: (power) => t(`每咬中一个敌人，多回复 ${power}`, `+${power} HP per enemy bitten`),
        },
      ],
    },
    // 隐藏路线：第一战攒满羁绊才会出现，一步到位。
    {
      id: 'blaster',
      forms: ['beelzebumonblaster'],
      tier: 1,
      after: 'fight',
      secret: true,
      tag: t('噬能不减', 'Endless Charge'),
      goal: {
        stat: 'rushBond',
        count: 8,
        text: () => t('第一战 3 回合内攒满羁绊', 'Full Bond in 3 turns in fight 1'),
      },
      abilities: ['charge', 'burn'],
      core: ['trick', 'finale'],
      perks: [
        {
          kind: 'endless',
          power: [6],
          text: () =>
            t('进化时噬能攒满，用了也不减少', 'Evolving fills Charge and it never runs down'),
        },
      ],
    },
  ],
  names: {
    impmon: t('小妖兽', 'Impmon'),
    sorcerymon: t('术士兽', 'Sorcerymon'),
    devimon: t('恶魔兽', 'Devimon'),
    phantomon: t('幻影兽', 'Phantomon'),
    matadormon: t('斗牛士兽', 'Matadormon'),
    vamdemon: t('吸血魔兽', 'Myotismon'),
    beelzebumon: t('别西卜兽', 'Beelzemon'),
    belialvamdemon: t('贝利亚吸血魔兽', 'MaloMyotismon'),
    beelzebumonblaster: t('别西卜兽疾风形态', 'Beelzemon: Blast Mode'),
  },
};
