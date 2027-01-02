// 徽章：打赢精英二选一，带在身上直到这一局结束。八枚来自动画里的八种心，谁拿着都用得上。
import { t } from '../lang';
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
    name: t('勇气徽章', 'Courage'),
    text: t(
      `每回合第一次攻击＋${BADGE.courage} 伤害`,
      `First attack each turn +${BADGE.courage} damage`,
    ),
  },
  friendship: {
    id: 'friendship',
    name: t('友情徽章', 'Friendship'),
    text: t(
      `每场开始时羁绊＋${BADGE.friendship}`,
      `Start each fight with +${BADGE.friendship} Bond`,
    ),
  },
  love: {
    id: 'love',
    name: t('爱心徽章', 'Love'),
    text: t(`每场打赢后回复 ${BADGE.love} 生命`, `Heal ${BADGE.love} HP after each win`),
  },
  knowledge: {
    id: 'knowledge',
    name: t('知识徽章', 'Knowledge'),
    text: t(
      `回合结束时多留 ${BADGE.knowledge} 张牌`,
      `Keep ${BADGE.knowledge} more card at turn end`,
    ),
  },
  purity: {
    id: 'purity',
    name: t('纯真徽章', 'Sincerity'),
    text: t(`精准防御再＋${BADGE.purity} 护盾`, `Perfect guards give +${BADGE.purity} Shield`),
  },
  honesty: {
    id: 'honesty',
    name: t('诚实徽章', 'Reliability'),
    text: t(`敌人的韧性－${BADGE.honesty}`, `Enemies have ${BADGE.honesty} less Toughness`),
  },
  hope: {
    id: 'hope',
    name: t('希望徽章', 'Hope'),
    text: t('会倒下时留住 1 生命，只有一次', 'Survive a fatal hit with 1 HP, once only'),
  },
  light: {
    id: 'light',
    name: t('光明徽章', 'Light'),
    text: t(
      `进化后，下一张牌耗时－${BADGE.light}`,
      `After you evolve, next card: time -${BADGE.light}`,
    ),
  },
};
export const BADGE_IDS = Object.keys(BADGES) as BadgeId[];
/** 打赢一次精英摆出几枚来选。 */
export const BADGE_CHOICES = 2;
