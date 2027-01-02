// 基尔兽：等敌人出手，再还手或引爆。
import { repeat } from './deck';
import type { PartnerFile } from './deck';
import { t } from '../../lang';

export const guilmon: PartnerFile = {
  partner: {
    id: 'guilmon',
    name: t('基尔兽', 'Guilmon'),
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
  routes: [
    {
      id: 'duke',
      forms: ['wargrowlmon', 'dukemon'],
      tier: 2,
      after: 'boss',
      tag: t('防守反击', 'Guard and counter'),
      goal: {
        stat: 'precise',
        count: 13,
        text: (count) => t(`精准防御 ${count} 次`, `${count} Perfect guards`),
      },
      abilities: ['counter'],
      core: ['aegis', 'verdict'],
      perks: [
        {
          kind: 'riposte',
          power: [4, 6],
          text: (power) => t(`精准防御时反伤 ${power}`, `Perfect: reflect ${power}`),
        },
      ],
      early: true,
    },
    {
      id: 'megidra',
      forms: ['blackwargrowlmon', 'megidramon'],
      tier: 2,
      after: 'boss',
      tag: t('灼烧引爆', 'Burn and blast'),
      goal: {
        stat: 'burnCards',
        count: 14,
        text: (count) => t(`打出 ${count} 张灼烧牌`, `Play ${count} Burn cards`),
      },
      abilities: ['burn'],
      core: ['hellfire', 'detonate'],
      perks: [
        {
          kind: 'kindle',
          power: [5, 8],
          text: (power) => t(`施加灼烧＋${power}`, `Your Burns get +${power}`),
        },
      ],
    },
  ],
  names: {
    guilmon: t('基尔兽', 'Guilmon'),
    growlmon: t('古拉兽', 'Growlmon'),
    wargrowlmon: t('大古拉兽', 'WarGrowlmon'),
    blackwargrowlmon: t('黑大古拉兽', 'BlackWarGrowlmon'),
    dukemon: t('红莲骑士兽', 'Gallantmon'),
    megidramon: t('灭世魔龙兽', 'Megidramon'),
  },
};
