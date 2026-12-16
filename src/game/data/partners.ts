// 四位搭档、究极分支与形态名称。
import type { Branch, Partner } from '../types';
export const PARTNERS: Record<
  Partner,
  { name: string; tag: string; description: string; forms: string[]; branches: Branch[] }
> = {
  guilmon: {
    name: '基尔兽',
    tag: '火焰 · 勇气',
    description: '用烈焰突破防线，或以圣盾守护羁绊。',
    forms: ['guilmon', 'growlmon', 'wargrowlmon'],
    branches: ['duke', 'megidra', 'chaos'],
  },
  renamon: {
    name: '妖狐兽',
    tag: '符印 · 灵巧',
    description: '编织符印与术式，让每一次出牌彼此呼应。',
    forms: ['renamon', 'kyubimon', 'taomon'],
    branches: ['sakuya', 'kuzuha'],
  },
  terriermon: {
    name: '大耳兽',
    tag: '连射 · 蓄能',
    description: '用连射掌握节奏，或蓄能化身重装炮台。',
    forms: ['terriermon', 'galgomon', 'rapidmon'],
    branches: ['saint', 'blacksaint'],
  },
  impmon: {
    name: '小妖兽',
    tag: '恶作剧 · 吞噬',
    description: '积攒噬能，在暴食与堕天之间选择你的魔王之路。',
    forms: ['impmon', 'sorcerymon', 'matadormon'],
    branches: ['gluttony', 'blast', 'venom', 'belial'],
  },
};
export const BRANCHES: Record<
  Branch,
  { name: string; art: string; tag: string; passive: string; cards: string[]; partner: Partner }
> = {
  saint: {
    name: '撒多格杜兽',
    art: 'saintgalgomon',
    tag: '连射压制',
    passive: '每回合第二张攻击牌结算后，获得 1 蓄能并抽 1 张牌。',
    cards: ['giantMissile', 'burstShot'],
    partner: 'terriermon',
  },
  blacksaint: {
    name: '黑撒多格杜兽',
    art: 'blacksaintgalgomon',
    tag: '重装炮击',
    passive: '每回合首次防御出牌额外获得 1 蓄能；首次成功消耗蓄能后，获得 6 护盾。',
    cards: ['heavySalvo', 'fortressLoad'],
    partner: 'terriermon',
  },
  chaos: {
    name: '混沌红莲骑士兽',
    art: 'chaosdukemon',
    tag: '血契循环',
    passive: '每回合首次主动自损后获得 6 护盾。',
    cards: ['chaoslance', 'chaosward'],
    partner: 'guilmon',
  },
  duke: {
    name: '红莲骑士兽',
    art: 'dukemon',
    tag: '圣炎化盾',
    passive: '每回合首次打出提供护盾的牌，额外获得 3 护盾。',
    cards: ['royal', 'aegis'],
    partner: 'guilmon',
  },
  megidra: {
    name: '灭世魔龙兽',
    art: 'megidramon',
    tag: '灼烧爆发',
    passive: '每回合首次实际施加灼烧，额外增加 2 层。',
    cards: ['megido', 'apocalypse'],
    partner: 'guilmon',
  },
  sakuya: {
    name: '沙古牙兽',
    art: 'sakuyamon',
    tag: '术式循环',
    passive: '每回合首次消耗符印，抽 1 张牌。',
    cards: ['sacred', 'mirrors'],
    partner: 'renamon',
  },
  kuzuha: {
    name: '葛叶兽',
    art: 'kuzuhamon',
    tag: '结界式神',
    passive: '每回合第二张技能牌触发式神，攻击一名敌人造成 4 伤害。',
    cards: ['foxguardian', 'mandala'],
    partner: 'renamon',
  },
  gluttony: {
    name: '别西卜兽',
    art: 'beelzebumon',
    tag: '暴食吞噬',
    passive: '每击败一个敌人，本场攻击每段伤害＋1，并回复 4 生命。',
    cards: ['twinClaw', 'deathCannon'],
    partner: 'impmon',
  },
  blast: {
    name: '别西卜兽 · 疾风形态',
    art: 'beelzebumonblaster',
    tag: '疾风连射',
    passive: '攻击牌的第 3 段及以后，每段伤害＋1。',
    cards: ['gustCannon', 'shiningWing'],
    partner: 'impmon',
  },
  venom: {
    name: '怨毒吸血魔兽',
    art: 'venommyotismon',
    tag: '剧毒吸血',
    passive: '施加虚弱额外＋1；每回合首次施加虚弱时回复 3 生命；敌方每层虚弱使其受到的伤害＋1。',
    cards: ['venomFog', 'bloodFeast'],
    partner: 'impmon',
  },
  belial: {
    name: '贝利亚吸血魔兽',
    art: 'belialvamdemon',
    tag: '绝望收割',
    passive: '击败敌人时抽 1 张牌并回复 2 生命；消耗噬能时每层额外＋2 伤害。',
    cards: ['despairHowl', 'darkDisaster'],
    partner: 'impmon',
  },
};
export const FORM_NAMES: Record<string, string> = {
  terriermon: '大耳兽',
  galgomon: '加鲁哥兽',
  blackgalgomon: '黑加鲁哥兽',
  rapidmon: '拉比兽',
  blackrapidmon: '黑拉比兽',
  saintgalgomon: '撒多格杜兽',
  blacksaintgalgomon: '黑撒多格杜兽',
  blackgrowmon: '黑古拉兽',
  blackwargrowlmon: '黑大古拉兽',
  chaosdukemon: '混沌红莲骑士兽',
  youkomon: '妖狐兽（蓝）',
  doumon: '道士兽',
  guilmon: '基尔兽',
  growlmon: '古拉兽',
  wargrowlmon: '大古拉兽',
  renamon: '妖狐兽',
  kyubimon: '九尾狐兽',
  taomon: '祭师兽',
  dukemon: '红莲骑士兽',
  megidramon: '灭世魔龙兽',
  sakuyamon: '沙古牙兽',
  kuzuhamon: '葛叶兽',
  impmon: '小妖兽',
  sorcerymon: '术士兽',
  matadormon: '斗牛士兽',
  matadormonAwakened: '斗牛士兽 · 觉醒',
  devimon: '恶魔兽',
  vamdemon: '吸血魔兽',
  beelzebumon: '别西卜兽',
  beelzebumonblaster: '别西卜兽 · 疾风形态',
  venommyotismon: '怨毒吸血魔兽',
  belialvamdemon: '贝利亚吸血魔兽',
};
export const PARTNER_IDS = Object.keys(PARTNERS) as Partner[];
export const inheritanceOptions = (partner: Partner) =>
  partner === 'guilmon'
    ? ['ember', 'ward']
    : partner === 'renamon'
      ? ['seal', 'flow']
      : ['ward', 'flow'];
