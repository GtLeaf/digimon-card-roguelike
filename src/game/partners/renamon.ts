// 妖狐兽：先布置符印，或把敌人的行动往后推。
import { repeat } from './deck';
import type { PartnerFile } from './deck';
import { t } from '../../lang';

export const renamon: PartnerFile = {
  partner: {
    id: 'renamon',
    name: t('妖狐兽', 'Renamon'),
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
      tag: t('符印连锁', 'Seal chains'),
      goal: {
        stat: 'sealCards',
        count: 19,
        text: (count) => t(`打出 ${count} 张符印牌`, `Play ${count} Seal cards`),
      },
      abilities: ['seal', 'burn'],
      core: ['twinseal', 'release'],
      perks: [
        {
          kind: 'chain',
          power: [2, 4],
          text: (power) =>
            t(`每触发一枚符印，之后的符印＋${power}`, `Each Seal makes later Seals +${power}`),
        },
      ],
    },
    {
      id: 'kuzuha',
      forms: ['doumon', 'kuzuhamon'],
      tier: 2,
      after: 'boss',
      tag: t('推迟行动', 'Delay and damage'),
      goal: {
        stat: 'delayCards',
        count: 11,
        text: (count) => t(`打出 ${count} 张推迟牌`, `Play ${count} Delay cards`),
      },
      abilities: ['delay'],
      core: ['bind', 'ambush'],
      perks: [
        {
          kind: 'sting',
          power: [2, 3],
          text: (power) => t(`每推迟一格造成 ${power} 伤害`, `${power} damage per step delayed`),
        },
      ],
    },
  ],
  names: {
    renamon: t('妖狐兽', 'Renamon'),
    kyubimon: t('九尾狐兽', 'Kyubimon'),
    taomon: t('祭师兽', 'Taomon'),
    doumon: t('道士兽', 'Doumon'),
    sakuyamon: t('沙古牙兽', 'Sakuyamon'),
    kuzuhamon: t('葛叶兽', 'Kuzuhamon'),
  },
};
