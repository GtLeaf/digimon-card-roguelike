// 妖狐兽：先布置符印，或把敌人的行动往后推。
import { repeat } from './deck';
import type { PartnerFile } from './deck';

export const renamon: PartnerFile = {
  partner: {
    id: 'renamon',
    name: '妖狐兽',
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
  routes: [
    {
      id: 'sakuya',
      forms: ['taomon', 'sakuyamon'],
      tier: 2,
      after: 'boss',
      tag: '符印连锁',
      goal: { stat: 'sealCards', count: 19, text: (count) => `打出 ${count} 张符印牌` },
      abilities: ['seal', 'burn'],
      core: ['twinseal', 'release'],
      perks: [
        {
          kind: 'chain',
          power: [2, 4],
          text: (power) => `每触发一枚符印，之后的符印＋${power}`,
        },
      ],
    },
    {
      id: 'kuzuha',
      forms: ['doumon', 'kuzuhamon'],
      tier: 2,
      after: 'boss',
      tag: '推迟行动',
      goal: { stat: 'delayCards', count: 11, text: (count) => `打出 ${count} 张推迟牌` },
      abilities: ['delay'],
      core: ['bind', 'ambush'],
      perks: [{ kind: 'sting', power: [2, 3], text: (power) => `每推迟一格造成 ${power} 伤害` }],
    },
  ],
  names: {
    renamon: '妖狐兽',
    kyubimon: '九尾狐兽',
    taomon: '祭师兽',
    doumon: '道士兽',
    sakuyamon: '沙古牙兽',
    kuzuhamon: '葛叶兽',
  },
};
