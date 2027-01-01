// 徽章：打赢精英二选一，带在身上直到这一局结束。八枚来自动画里的八种心，谁拿着都用得上。
export type BadgeId =
  'courage' | 'friendship' | 'love' | 'knowledge' | 'purity' | 'honesty' | 'hope' | 'light';

export interface BadgeDef {
  id: BadgeId;
  name: string;
  /** 一句话说清它做什么。 */
  text: string;
}

/** 各枚徽章的数值，规则和说明都从这里取。 */
export const BADGE = {
  courage: 4,
  friendship: 1,
  love: 5,
  knowledge: 1,
  purity: 2,
  honesty: 1,
  light: 1,
};

export const BADGES: Record<BadgeId, BadgeDef> = {
  courage: {
    id: 'courage',
    name: '勇气徽章',
    text: `每回合第一次攻击＋${BADGE.courage} 伤害`,
  },
  friendship: {
    id: 'friendship',
    name: '友情徽章',
    text: `每场开始时羁绊＋${BADGE.friendship}`,
  },
  love: { id: 'love', name: '爱心徽章', text: `每场打赢后回复 ${BADGE.love} 生命` },
  knowledge: {
    id: 'knowledge',
    name: '知识徽章',
    text: `回合结束时多留 ${BADGE.knowledge} 张牌`,
  },
  purity: { id: 'purity', name: '纯真徽章', text: `精准防御再＋${BADGE.purity} 护盾` },
  honesty: { id: 'honesty', name: '诚实徽章', text: `敌人的韧性－${BADGE.honesty}` },
  hope: { id: 'hope', name: '希望徽章', text: '会倒下时留住 1 生命，只有一次' },
  light: { id: 'light', name: '光明徽章', text: `进化后，下一张牌耗时－${BADGE.light}` },
};
export const BADGE_IDS = Object.keys(BADGES) as BadgeId[];
/** 打赢一次精英摆出几枚来选。 */
export const BADGE_CHOICES = 2;
