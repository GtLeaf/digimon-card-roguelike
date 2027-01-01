// 基尔兽：等敌人出手，再还手或引爆。
import { repeat } from './deck';
import type { PartnerFile } from './deck';

export const guilmon: PartnerFile = {
  partner: {
    id: 'guilmon',
    name: '基尔兽',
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
      tag: '防守反击',
      goal: { stat: 'precise', count: 13, text: (count) => `精准防御 ${count} 次` },
      abilities: ['counter'],
      core: ['aegis', 'verdict'],
      perks: [{ kind: 'riposte', power: [4, 6], text: (power) => `精准防御时反伤 ${power}` }],
      early: true,
    },
    {
      id: 'megidra',
      forms: ['blackwargrowlmon', 'megidramon'],
      tier: 2,
      after: 'boss',
      tag: '灼烧引爆',
      goal: { stat: 'burnCards', count: 14, text: (count) => `打出 ${count} 张灼烧牌` },
      abilities: ['burn'],
      core: ['hellfire', 'detonate'],
      perks: [{ kind: 'kindle', power: [5, 8], text: (power) => `施加灼烧＋${power}` }],
    },
  ],
  names: {
    guilmon: '基尔兽',
    growlmon: '古拉兽',
    wargrowlmon: '大古拉兽',
    blackwargrowlmon: '黑大古拉兽',
    dukemon: '红莲骑士兽',
    megidramon: '灭世魔龙兽',
  },
};
