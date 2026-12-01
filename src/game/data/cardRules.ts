import type { Card, CardDef } from '../types';
import { CARDS } from './cards';

export const cardDefinition = (c: Pick<Card, 'id' | 'upgraded'>): CardDef =>
  c.upgraded ? { ...CARDS[c.id], ...CARDS[c.id].upgrade } : CARDS[c.id];
export const cardText = (c: Pick<Card, 'id' | 'upgraded'>) => cardDefinition(c).text;
export const MAX_COPIES_PER_TURN = 2;
export const copyCandidates = (hand: Card[], uid: string) =>
  hand.filter(
    (c) =>
      c.uid !== uid && !c.copied && CARDS[c.id].kind !== 'status' && CARDS[c.id].special !== 'copy',
  );
export const needsTarget = (d: CardDef) =>
  !d.all &&
  !!(
    d.damage ||
    d.mark ||
    d.burn ||
    d.weak ||
    d.devourVuln ||
    d.burnShield ||
    d.burnDouble ||
    d.special === 'markburst' ||
    d.special === 'detonate'
  );
