import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import * as data from '../src/game/data';
import {
  BLESSINGS,
  BRANCHES,
  CARDS,
  CHAPTERS,
  ENEMIES,
  FORM_NAMES,
  MAX_COPIES_PER_TURN,
  PARTNERS,
  PARTNER_IDS,
  PORTRAIT_FORMS,
  RELICS,
  asset,
  cardDefinition,
  cardText,
  copyCandidates,
  inheritanceOptions,
  needsTarget,
} from '../src/game/data';
import type { Card } from '../src/game/types';

const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

// 静态配置重构基线：声明顺序也属于行为，部分奖励与索引逻辑会按对象键顺序遍历。
describe('static game data characterization', () => {
  it('preserves the public data module export surface', () => {
    expect(Object.keys(data).sort()).toMatchInlineSnapshot(`
      [
        "BLESSINGS",
        "BRANCHES",
        "CARDS",
        "CHAPTERS",
        "ENEMIES",
        "FORM_NAMES",
        "MAX_COPIES_PER_TURN",
        "PARTNERS",
        "PARTNER_IDS",
        "PORTRAIT_FORMS",
        "RELICS",
        "asset",
        "cardDefinition",
        "cardText",
        "copyCandidates",
        "inheritanceOptions",
        "needsTarget",
      ]
    `);
  });

  it('locks catalog values and declaration order', () => {
    expect(
      digest({
        CARDS,
        PARTNERS,
        BRANCHES,
        FORM_NAMES,
        ENEMIES,
        RELICS,
        BLESSINGS,
        CHAPTERS,
        PORTRAIT_FORMS,
        PARTNER_IDS,
        MAX_COPIES_PER_TURN,
      }),
    ).toMatchInlineSnapshot(`"ce77b7904d58078e795e99ea649a9665861ba3a3a989190bd7c4cdf9a58d09af"`);
  });

  it('locks upgraded definitions and shared card helpers', () => {
    const hand: Card[] = [
      { uid: 'copy', id: 'illusion', upgraded: false },
      { uid: 'strike', id: 'strike', upgraded: false },
      { uid: 'fault', id: 'fault', upgraded: false },
      { uid: 'copied', id: 'guard', upgraded: false, copied: true },
      { uid: 'guard', id: 'guard', upgraded: true },
      { uid: 'haste', id: 'haste', upgraded: false },
    ];
    const base = { id: 'strike', upgraded: false } as const;
    const upgraded = { id: 'strike', upgraded: true } as const;
    expect(cardDefinition(base)).toBe(CARDS.strike);
    expect(cardDefinition(upgraded)).not.toBe(CARDS.strike);
    expect(
      digest({
        definitions: Object.keys(CARDS).map((id) => ({
          id,
          base: cardDefinition({ id, upgraded: false }),
          upgraded: cardDefinition({ id, upgraded: true }),
          baseText: cardText({ id, upgraded: false }),
          upgradedText: cardText({ id, upgraded: true }),
          baseNeedsTarget: needsTarget(cardDefinition({ id, upgraded: false })),
          upgradedNeedsTarget: needsTarget(cardDefinition({ id, upgraded: true })),
        })),
        copyCandidates: copyCandidates(hand, 'copy').map((card) => card.uid),
        inheritance: PARTNER_IDS.map((partner) => [partner, inheritanceOptions(partner)]),
        assets: ['guilmon', 'blackgrowmon', 'youkomon', 'core'].map(asset),
      }),
    ).toMatchInlineSnapshot(`"7423f52e179392212062c78b0a347fa8e5a018fe5e994355fa06a3048ebc9140"`);
  });
});
