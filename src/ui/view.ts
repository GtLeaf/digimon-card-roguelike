// 界面用的只读推导：出牌预览、效果摘要、敌方行动说明。不修改战斗状态。
import {
  applyAction,
  cardEffect,
  cardTime,
  cloneBattle,
  finishRound,
  formSkill,
  needsTarget,
  skillTime,
  targetable,
} from '../game/battle';
import { CARDS, FORMS } from '../game/content';
import type { Action, Battle, BattleEvent, Effect, Enemy, EnemyAction } from '../game/types';

export type Selection = { kind: 'card'; uid: number } | { kind: 'skill' } | { kind: 'evolve' };

export interface Choice {
  title: string;
  text: string;
  effect: Effect | null;
  /** 实际耗时；进化不耗时。 */
  time: number;
  landing: number;
  playable: boolean;
  /** 需要目标时可选的敌人下标；不需要目标为 null。 */
  targets: number[] | null;
}

/** 把当前选中的牌、形态技或进化整理成可展示、可执行的选项。 */
export function describeSelection(b: Battle, selection: Selection): Choice | null {
  if (selection.kind === 'evolve') {
    const next = FORMS[b.stage + 1];
    if (!next) return null;
    return {
      title: `进化为${next.name}`,
      text: `打断每个敌人的下一个行动，并可免费使用一次「${next.skill?.name ?? '形态技'}」。被动：${next.passive}`,
      effect: null,
      time: 0,
      landing: b.cursor,
      playable: true,
      targets: null,
    };
  }
  let effect: Effect;
  let time: number;
  let title: string;
  let text: string;
  if (selection.kind === 'skill') {
    const skill = formSkill(b);
    if (!skill) return null;
    effect = skill;
    time = skillTime(b);
    title = `形态技 · ${skill.name}`;
    text = `${effectText(b, skill)}。每回合一次，进化瞬间可免费使用。`;
  } else {
    const card = b.hand.find((c) => c.uid === selection.uid);
    if (!card) return null;
    effect = cardEffect(b, card.id);
    time = cardTime(b, card.id);
    title = CARDS[card.id].name;
    text = CARDS[card.id].text;
  }
  const landing = b.cursor + time;
  const targets = needsTarget(effect)
    ? b.enemies.flatMap((e, i) => (targetable(e, landing) ? [i] : []))
    : null;
  return {
    title,
    text,
    effect,
    time,
    landing,
    playable: landing <= b.ticks && (targets === null || targets.length > 0),
    targets,
  };
}

export function toAction(selection: Selection, target: number | undefined): Action {
  if (selection.kind === 'evolve') return { type: 'evolve' };
  if (selection.kind === 'skill') return { type: 'skill', target };
  return { type: 'play', uid: selection.uid, target };
}

export interface Preview {
  events: BattleEvent[];
  hpLost: number;
  outcome: Battle['outcome'];
}

/** 在副本上试走一步，返回会发生的事。回合内没有随机，预览与实际结果一致。 */
export function previewAction(b: Battle, action: Action): Preview | null {
  const copy = cloneBattle(b);
  if (action.type === 'end') finishRound(copy);
  else if (!applyAction(copy, action)) return null;
  return { events: copy.events, hpLost: b.hp - copy.hp, outcome: copy.outcome };
}

/** 把效果写成一句完整的话，用于形态技说明。 */
export function effectText(b: Battle, effect: Effect) {
  const parts: string[] = [];
  if (effect.damage) {
    const each = effect.damage + b.rally + (b.stage === 2 ? 2 : 0);
    parts.push(
      `${effect.all ? '全体 ' : ''}${each}${(effect.hits ?? 1) > 1 ? `×${effect.hits}` : ''} 伤害`,
    );
  }
  if (effect.shield) parts.push(`${effect.shield} 护盾`);
  if (effect.burn) parts.push(`${effect.burn} 灼烧`);
  if ((effect.impact ?? 1) > 1) parts.push(`冲击 ${effect.impact}`);
  return parts.join('，');
}

export interface Part {
  icon: 'damage' | 'shield' | 'burn' | 'impact' | 'boost' | 'bond';
  text: string;
}

/** 把效果压缩成几个带图标的短语，用于卡面和形态技按钮。 */
export function summarize(b: Battle, effect: Effect): Part[] {
  const parts: Part[] = [];
  if (effect.damage) {
    const each = effect.damage + b.rally + (b.stage === 2 ? 2 : 0);
    parts.push({
      icon: 'damage',
      text: `${effect.all ? '全体 ' : ''}${each}${(effect.hits ?? 1) > 1 ? `×${effect.hits}` : ''}`,
    });
  }
  if (effect.shield) parts.push({ icon: 'shield', text: `${effect.shield}` });
  if (effect.burn) parts.push({ icon: 'burn', text: `${effect.burn}` });
  if (effect.detonate) parts.push({ icon: 'burn', text: '引爆' });
  if ((effect.impact ?? 1) > 1) parts.push({ icon: 'impact', text: `冲击 ${effect.impact}` });
  if (effect.rally) parts.push({ icon: 'boost', text: `攻击＋${effect.rally}` });
  if (effect.bond) parts.push({ icon: 'bond', text: `羁绊＋${effect.bond}` });
  return parts;
}

/** 卡牌的进化效果是否已经生效。 */
export const evoActive = (b: Battle, id: string) => {
  const evo = CARDS[id].evo;
  return !!evo && b.stage >= evo.stage;
};

export const actionDamage = (e: Enemy, a: EnemyAction) =>
  a.damage ? `${a.damage + e.strength}${(a.hits ?? 1) > 1 ? `×${a.hits}` : ''}` : '';

export function describeEnemyAction(e: Enemy, a: EnemyAction) {
  const parts: string[] = [];
  if (a.damage) parts.push(`${actionDamage(e, a)} 伤害`);
  if (a.shield) parts.push(`获得 ${a.shield} 护盾`);
  if (a.strength) parts.push(`之后每段伤害＋${a.strength}`);
  if (a.guardAllies) parts.push('替同伴承受指定目标的攻击');
  const tags: string[] = [];
  if (a.chargeFrom) tags.push(`蓄力：时刻 ${a.chargeFrom} 起蓄力，时刻 ${a.at} 出手`);
  if (a.swift) tags.push('迅捷：同一时刻先于你的牌结算');
  if (a.pierce) tags.push('贯穿：无视一半护盾');
  const state = a.state === 'done' ? '（已结算）' : a.state === 'cancelled' ? '（已取消）' : '';
  return `${e.def.name} · 时刻 ${a.at}「${a.name}」${state}：${parts.join('，')}。${tags.join('；')}`;
}
