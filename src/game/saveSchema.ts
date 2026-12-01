import { z } from 'zod';
import { CARDS, ENEMIES } from './data';
import { ENCOUNTERS } from './encounters';
import { EVENTS } from './events';
import { emptyActivity, EVOLUTIONS } from './evolution';

export const METRICS = [
  'attacks',
  'defenses',
  'skills',
  'fire',
  'marks',
  'detonations',
  'markBursts',
  'selfCosts',
  'heals',
  'copies',
  'weakens',
  'combos',
  'burnKills',
  'charges',
  'cannonShots',
  'kills',
  'devourSpent',
  'bigTurns',
] as const;

const partnerSchema = z.enum(['guilmon', 'renamon', 'terriermon', 'impmon']);
const branchSchema = z.enum([
  'duke',
  'megidra',
  'sakuya',
  'kuzuha',
  'chaos',
  'saint',
  'blacksaint',
  'gluttony',
  'blast',
  'venom',
  'belial',
]);

export const activitySchema = z.object({
  counts: z.record(z.enum(METRICS), z.number().int().nonnegative()),
  cards: z.record(z.string(), z.number().int().nonnegative()),
});

export const cardSchema = z.object({
  uid: z.string(),
  id: z.string().refine((id) => id in CARDS),
  upgraded: z.boolean(),
  temporary: z.boolean().optional(),
  copied: z.boolean().optional(),
});

export const enemySchema = z.object({
  uid: z.string(),
  id: z.string().refine((id) => id in ENEMIES),
  hp: z.number(),
  maxHp: z.number().positive(),
  block: z.number(),
  burn: z.number(),
  mark: z.number(),
  strength: z.number(),
  weakened: z.number(),
  vulnerable: z.number().int().nonnegative().optional(),
  opening: z.boolean(),
  stagger: z.number(),
  devour: z.number().int().nonnegative().optional(),
  effectiveAttacks: z.number().int().nonnegative().optional(),
  armorBroken: z.boolean().optional(),
  summons: z.number().int().nonnegative().optional(),
  summonedTurn: z.number().int().nonnegative().optional(),
  summonedBy: z.string().optional(),
  rogue: z.boolean().optional(),
  deathDone: z.boolean().optional(),
  phaseOffset: z.number().int().min(0).max(3).optional(),
  damageScale: z.number().positive().max(1).optional(),
});

const enemyModifierSchema = z.object({
  hpScale: z.number().positive().max(1).optional(),
  damageScale: z.number().positive().max(1).optional(),
  phaseOffset: z.number().int().min(0).max(3).optional(),
});

export const nodeSchema = z.object({
  eventId: z
    .string()
    .refine((id) => id in EVENTS)
    .optional(),
  encounterId: z
    .string()
    .refine((id) => id.startsWith('tutorial-') || ENCOUNTERS.some((e) => e.id === id))
    .optional(),
  next: z.array(z.string()).default([]),
  id: z.string(),
  row: z.number().int(),
  lane: z.number().int(),
  kind: z.enum(['battle', 'elite', 'boss', 'camp', 'shop', 'event', 'treasure', 'evolution']),
  label: z.string(),
  enemies: z.array(z.string().refine((id) => id in ENEMIES)),
  enemyModifiers: z.array(enemyModifierSchema).max(3).optional(),
});

export const rewardSchema = z.object({
  gains: z.array(z.string()).optional(),
  unlocks: z.array(z.string()).optional(),
  cards: z.array(z.string().refine((id) => id in CARDS)),
  gold: z.number(),
  scans: z.array(z.object({ id: z.string(), before: z.number(), after: z.number() })),
  relic: z.string().optional(),
});

export const battleSchema = z.object({
  activity: activitySchema.default(emptyActivity),
  startActivity: activitySchema.default(emptyActivity),
  selfCostThisTurn: z.boolean().default(false),
  countedKills: z.array(z.string()).default([]),
  enemies: z.array(enemySchema),
  hand: z.array(cardSchema),
  draw: z.array(cardSchema),
  discard: z.array(cardSchema),
  exhaust: z.array(cardSchema),
  turn: z.number().int().positive(),
  enemyTurnIndex: z.number().int().nonnegative().nullable().default(null),
  energy: z.number(),
  block: z.number(),
  sync: z.number(),
  syncThisTurn: z.number(),
  burst: z.number(),
  burstUsed: z.boolean(),
  supportUsed: z.boolean(),
  strength: z.number(),
  charge: z.number(),
  played: z.number(),
  skillsPlayed: z.number().default(0),
  attacks: z.number(),
  attackPlays: z.number().int().nonnegative().default(0),
  nextAttackBonus: z.number().nonnegative().default(0),
  nextAttackHits: z.number().int().nonnegative().default(0),
  cannonGuardUsed: z.boolean().default(false),
  copyUses: z.number().int().min(0).max(2).default(0),
  burnFollowupUsed: z.boolean().default(false),
  burned: z.boolean(),
  marked: z.boolean(),
  defended: z.boolean(),
  weakenedThisTurn: z.boolean().default(false),
  markedThisTurn: z.boolean().default(false),
  markBurstThisTurn: z.boolean().default(false),
  devour: z.number().int().nonnegative().default(0),
  devourCapBonus: z.number().int().nonnegative().default(0),
  log: z.array(z.string()),
  feedback: z
    .array(
      z.object({
        target: z.string(),
        kind: z.enum(['damage', 'heal']),
        amount: z.number().nonnegative(),
      }),
    )
    .default([]),
});

export const runSchema = z
  .object({
    activity: activitySchema.default(emptyActivity),
    victories: z.number().int().nonnegative().default(0),
    bosses: z.number().int().min(0).max(5).default(0),
    formHistory: z.array(z.string().refine((id) => id in EVOLUTIONS)).default([]),
    evolutionTarget: z
      .string()
      .refine((id) => id in EVOLUTIONS)
      .nullable()
      .default(null),
    evolutionReturn: z.enum(['node', 'camp']).default('node'),
    legacyEvolution: z.boolean().default(false),
    bonuses: z.array(z.enum(['holyward', 'ritual'])).default([]),
    partner: partnerSchema,
    form: z.string().refine((id) => id in EVOLUTIONS),
    stage: z.number().int().min(0).max(3),
    branch: branchSchema.nullable(),
    training: z.enum(['attack', 'defense']),
    inherit: z.enum(['ember', 'ward', 'seal', 'flow']),
    hp: z.number().min(0),
    maxHp: z.number().positive(),
    gold: z.number().min(0),
    deck: z.array(cardSchema),
    relics: z.array(z.string()),
    blessing: z.string(),
    support: z.string(),
    potions: z.number(),
    rng: z.number(),
    seq: z.number(),
    row: z.number().int().min(0).max(59),
    chapterRows: z.number().int().min(6).max(12).default(10),
    nodes: z.array(z.array(nodeSchema)).min(6).max(60),
    path: z.array(z.string()),
    screen: z.enum([
      'map',
      'battle',
      'reward',
      'camp',
      'shop',
      'event',
      'treasure',
      'evolution',
      'blessing',
      'result',
      'rest',
    ]),
    currentNode: nodeSchema.nullable(),
    battle: battleSchema.nullable(),
    reward: rewardSchema.nullable(),
    shopStock: z.array(z.string()),
    shopRelicStock: z.array(z.string()).optional(),
    shopBought: z.array(z.string()),
    shopRemoved: z.boolean(),
    eventResolved: z.boolean().optional(),
    spotlight: z.array(z.string()).optional(),
    supportSpent: z.boolean().default(false),
    evolved: z.number(),
    won: z.boolean(),
    kills: z.number(),
    damageDealt: z.number(),
    message: z.string(),
  })
  .refine((r) => r.screen !== 'battle' || r.battle !== null)
  .refine((r) => r.screen !== 'reward' || r.reward !== null);

export const metaSchema = z.object({
  unlockedRoutes: z.array(z.enum(['chaos', 'purification', 'mechanical'])).default([]),
  scans: z.record(z.string(), z.number()),
  partners: z.array(z.string()),
  games: z.number(),
  wins: z.number(),
  discovered: z.array(z.string()),
});

export const saveSchema = z.object({
  version: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  meta: metaSchema,
  run: runSchema.nullable(),
  settings: z.object({ reducedMotion: z.boolean(), sound: z.boolean() }),
});

export const saveVersionSchema = z.object({ version: z.number() });

export type Metric = (typeof METRICS)[number];
export type PersistedActivity = z.infer<typeof activitySchema>;
export type PersistedCard = z.infer<typeof cardSchema>;
export type PersistedEnemy = z.infer<typeof enemySchema>;
export type PersistedEnemyModifier = z.infer<typeof enemyModifierSchema>;
export type PersistedMapNode = z.infer<typeof nodeSchema>;
export type PersistedReward = z.infer<typeof rewardSchema>;
export type PersistedBattle = z.infer<typeof battleSchema>;
export type PersistedRun = z.infer<typeof runSchema>;
export type PersistedMeta = z.infer<typeof metaSchema>;
export type PersistedSave = z.infer<typeof saveSchema>;
