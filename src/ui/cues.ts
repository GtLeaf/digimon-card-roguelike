// 把规则层给出的每件事归成一种「提示」，音效与打击效果都照它来，听到的和看到的就是同一件事。
import { cardEffect } from '../game/battle';
import { passiveValue } from '../game/content';
import type { Action, Battle, BattleEvent, Effect } from '../game/types';
import type { Frame } from './replay';

export type Cue =
  // 打在敌人身上
  | 'claw'
  | 'smash'
  | 'fire'
  | 'bite'
  | 'shot'
  | 'echo'
  | 'seal'
  | 'spark'
  | 'clink'
  | 'burn'
  | 'break'
  | 'delay'
  | 'hasten'
  | 'kill'
  | 'drop'
  // 敌人蓄势或举盾
  | 'rage'
  | 'brace'
  // 发生在搭档身上
  | 'hurt'
  | 'block'
  | 'shield'
  | 'precise'
  | 'counter'
  | 'heal'
  | 'cost'
  | 'evolve'
  | 'energy'
  | 'boost'
  | 'dodge'
  // 只有声音
  | 'charge'
  | 'cancel'
  | 'place';

const FIERY: (keyof Effect)[] = ['burn', 'detonate', 'burnDamage', 'burningBonus'];
/** 一张牌打中敌人时的样子：会烧的是火，会咬的是獠牙，双枪是枪火，冲击大的是重击，其余是爪痕。 */
export function strikeCue(b: Battle, action: Action): Cue {
  const card = action.type === 'play' ? b.hand.find((c) => c.uid === action.uid) : null;
  if (!card) return 'claw';
  const effect = cardEffect(b, card.id);
  if (b.evolved && b.route && effect.spend && passiveValue(b.route, b.tier, 'twin')) return 'shot';
  if (FIERY.some((key) => effect[key])) return 'fire';
  if (effect.bite) return 'bite';
  return (effect.impact ?? 1) > 1 ? 'smash' : 'claw';
}

/** 不在规则层经过里的一次提示，跟着播，不多占时间。 */
export interface Cast {
  cue: Cue;
  who: 'ally' | number;
  /** 与第几件事同时出现；等于件数时在全部播完以后。 */
  step: number;
}
/** 有些牌只影响之后，规则层没有经过可播：放下符印、给敌人添火、强化自己。b 为出牌之前的状态。 */
export function castOf(b: Battle, action: Action, frames: Frame[]): Cast | null {
  const card = action.type === 'play' && b.hand.find((c) => c.uid === action.uid);
  if (!card) return null;
  const effect = cardEffect(b, card.id);
  if (effect.seal) {
    // 牌的耗时里可能先挨了一下，符印在那之后才放下。
    const seals = (i: number) => (frames[i]?.battle ?? b).seals.length;
    const step = frames.findIndex((_, i) => seals(i) > seals(i - 1));
    return { cue: 'place', who: 'ally', step: step < 0 ? frames.length : step };
  }
  if (frames.length) return null;
  if (effect.burn || effect.burnDouble) return { cue: 'burn', who: action.target ?? 0, step: 0 };
  return { cue: 'boost', who: 'ally', step: 0 };
}

/** battle 为这件事刚发生时的战斗状态，strike 为这次行动的牌打中敌人时的样子。 */
export function cueOf(e: BattleEvent, battle: Battle, strike: Cue): Cue {
  switch (e.kind) {
    case 'hit':
      if (!e.amount) return 'clink';
      if (e.source === 'twin') return 'echo';
      return e.source === 'seal' ? 'seal' : e.source ? 'spark' : strike;
    case 'attack':
      return e.player ? 'hurt' : 'block';
    case 'shift':
      return e.amount! > 0 ? 'delay' : 'hasten';
    case 'act': {
      const { strength, unbond } = battle.enemies[e.enemy!].actions[e.action!];
      return strength || unbond ? 'rage' : 'brace';
    }
    case 'seal':
      return 'charge';
    case 'endure':
      return 'counter';
    default:
      return e.kind;
  }
}

const ON_ALLY: Cue[] = [
  'hurt',
  'block',
  'dodge',
  'shield',
  'precise',
  'counter',
  'heal',
  'cost',
  'evolve',
  'energy',
];
/** 这件事的效果画不画在 who 身上。敌人倒下时让同伴变强，画在还站着的同伴身上。 */
export function landsOn({ event, battle, cue }: Frame, who: 'ally' | number) {
  // 敌人吸走的生命，回复在它自己身上。
  if (event.kind === 'heal' && event.enemy !== undefined) return event.enemy === who;
  if (ON_ALLY.includes(cue)) return who === 'ally';
  if (who === 'ally') return false;
  return event.kind === 'rage' ? battle.enemies[who].hp > 0 : event.enemy === who;
}

/** 从最要紧的排起。不逐条播放时，一次行动只响其中最靠前的一个。 */
const WEIGHT: Cue[] = [
  'evolve',
  'hurt',
  'drop',
  'precise',
  'break',
  'kill',
  'dodge',
  'smash',
  'fire',
  'shot',
  'bite',
  'seal',
  'claw',
  'block',
  'spark',
  'burn',
  'heal',
  'energy',
  'delay',
  'shield',
  'charge',
];
export const mainCue = (frames: Frame[]) =>
  WEIGHT.find((cue) => frames.some((frame) => frame.cue === cue)) ?? frames[0]?.cue;

/** 音高倍数：连着打中时一下比一下高，越重的一下越低沉。 */
export function pitchOf(frames: Frame[], step: number) {
  const { event } = frames[step];
  if (event.kind !== 'hit') return 1;
  let combo = 0;
  while (frames[step - combo - 1]?.event.kind === 'hit') combo++;
  const heavy = Math.min(1, (event.amount ?? 0) / 40);
  return (1.08 - heavy * 0.28) * 1.06 ** Math.min(combo, 6);
}
