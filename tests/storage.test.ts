import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptySave, reduceGame } from '../src/game/engine';
import { loadSave, parseSave, SAVE_KEY, writeSave } from '../src/game/storage';
import type { Save } from '../src/game/types';

const BEFORE_V2_KEY = `${SAVE_KEY}-before-v2`;
const BEFORE_V3_KEY = `${SAVE_KEY}-before-v3`;

function browserStorage(
  initial: Record<string, string> = {},
  options: { failGet?: boolean; failSet?: string } = {},
) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: vi.fn((key: string) => {
      if (options.failGet) throw new Error('storage denied');
      return values.get(key) ?? null;
    }),
    setItem: vi.fn((key: string, value: string) => {
      if (options.failSet === key) throw new Error('quota exceeded');
      values.set(key, value);
    }),
  };
}

function useStorage(storage: ReturnType<typeof browserStorage>) {
  vi.stubGlobal('localStorage', storage);
  return storage;
}

function startedSave(): Save {
  return reduceGame(reduceGame(emptySave(), { type: 'start', partner: 'guilmon', seed: 42 }), {
    type: 'bless',
    id: 'guard',
  });
}

function legacyRun(version: 1 | 2) {
  const legacy = structuredClone(startedSave()) as unknown as {
    version: number;
    run: Record<string, unknown>;
  };
  legacy.version = version;
  if (version === 1) {
    for (const key of [
      'activity',
      'victories',
      'bosses',
      'formHistory',
      'evolutionTarget',
      'evolutionReturn',
      'legacyEvolution',
      'bonuses',
    ])
      delete legacy.run[key];
  }
  return legacy;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('save parsing and version migration', () => {
  it('round-trips v3 and migrates v1/v2 to the same current shape idempotently', () => {
    const current = startedSave();
    expect(parseSave(JSON.stringify(current))).toEqual(current);

    for (const version of [1, 2] as const) {
      const raw = JSON.stringify(legacyRun(version));
      const migrated = parseSave(raw);
      expect(migrated.version).toBe(3);
      expect(migrated.run!.chapterRows).toBe(8);
      expect(migrated.run!.shopRelicStock).toEqual([]);
      expect(migrated.run!.rng).toBe(current.run!.rng);
      expect(parseSave(JSON.stringify(migrated))).toEqual(migrated);
    }
  });

  it('rebuilds v1 map links, battle progress and form history including pending rewards', () => {
    const legacy = legacyRun(1);
    const run = legacy.run as unknown as Save['run'] & Record<string, unknown>;
    const pending = run!.nodes[0][0];
    const completedBoss = run!.nodes[0][1];
    pending.kind = 'elite';
    completedBoss.kind = 'boss';
    run!.path = [completedBoss.id];
    run!.currentNode = pending;
    run!.screen = 'reward';
    run!.reward = { cards: [], gold: 0, scans: [] };
    run!.nodes[0][0].next = [];

    const migrated = parseSave(JSON.stringify(legacy)).run!;
    expect(migrated.nodes[0][0].next).toHaveLength(1);
    expect(migrated.victories).toBe(2);
    expect(migrated.bosses).toBe(1);
    expect(migrated.formHistory).toEqual(['guilmon']);
    expect(migrated.activity).toEqual({ counts: {}, cards: {} });
  });

  it('preserves v1 pending evolution eligibility and rebuilds its form history', () => {
    const legacy = legacyRun(1);
    const run = legacy.run as unknown as Save['run'] & Record<string, unknown>;
    run!.stage = 2;
    run!.form = 'wargrowlmon';
    run!.screen = 'evolution';
    run!.currentNode = null;

    const migrated = parseSave(JSON.stringify(legacy)).run!;
    expect(migrated.legacyEvolution).toBe(true);
    expect(migrated.formHistory).toEqual(['guilmon', 'growlmon', 'wargrowlmon']);
  });

  it.each([
    ['损坏 JSON', '{'],
    ['缺少字段', '{}'],
    [
      '错误字段类型',
      JSON.stringify({ ...emptySave(), settings: { reducedMotion: 'no', sound: false } }),
    ],
    ['未来版本', JSON.stringify({ ...emptySave(), version: 4 })],
    [
      '战斗状态不完整',
      JSON.stringify({
        ...startedSave(),
        run: { ...startedSave().run, battle: null, screen: 'battle' },
      }),
    ],
  ])('rejects %s', (_label, raw) => {
    expect(() => parseSave(raw)).toThrow();
  });
});

describe('browser save loading and backups', () => {
  it('returns an empty save when no record exists', () => {
    useStorage(browserStorage());
    expect(loadSave()).toEqual({ save: emptySave(), error: '' });
  });

  it('loads v3 without creating version backups', () => {
    const raw = JSON.stringify(startedSave());
    const storage = useStorage(browserStorage({ [SAVE_KEY]: raw }));
    expect(loadSave()).toEqual({ save: parseSave(raw), error: '' });
    expect(storage.values.has(BEFORE_V2_KEY)).toBe(false);
    expect(storage.values.has(BEFORE_V3_KEY)).toBe(false);
  });

  it('backs up the exact v1 source before both migrations', () => {
    const raw = JSON.stringify(legacyRun(1));
    const storage = useStorage(browserStorage({ [SAVE_KEY]: raw }));
    expect(loadSave().save.version).toBe(3);
    expect(storage.values.get(BEFORE_V2_KEY)).toBe(raw);
    expect(storage.values.get(BEFORE_V3_KEY)).toBe(raw);
  });

  it('backs up the exact v2 source only before v3', () => {
    const raw = JSON.stringify(legacyRun(2));
    const storage = useStorage(browserStorage({ [SAVE_KEY]: raw }));
    expect(loadSave().save.version).toBe(3);
    expect(storage.values.has(BEFORE_V2_KEY)).toBe(false);
    expect(storage.values.get(BEFORE_V3_KEY)).toBe(raw);
  });

  it('never overwrites existing migration backups', () => {
    const raw = JSON.stringify(legacyRun(1));
    const storage = useStorage(
      browserStorage({
        [SAVE_KEY]: raw,
        [BEFORE_V2_KEY]: 'original v2 backup',
        [BEFORE_V3_KEY]: 'original v3 backup',
      }),
    );
    expect(loadSave().error).toBe('');
    expect(storage.values.get(BEFORE_V2_KEY)).toBe('original v2 backup');
    expect(storage.values.get(BEFORE_V3_KEY)).toBe('original v3 backup');
  });

  it.each([
    ['损坏 JSON', '{'],
    ['缺少字段', '{}'],
    [
      '错误字段类型',
      JSON.stringify({ ...emptySave(), settings: { reducedMotion: 1, sound: false } }),
    ],
    ['未来版本', JSON.stringify({ ...emptySave(), version: 99 })],
  ])('preserves the original record and reports %s', (_label, raw) => {
    const storage = useStorage(browserStorage({ [SAVE_KEY]: raw }));
    const loaded = loadSave();
    expect(loaded.save).toEqual(emptySave());
    expect(loaded.error).toContain('无法读取上次存档，已保留原记录。');
    expect(storage.values.get(SAVE_KEY)).toBe(raw);
    expect(storage.values.has(BEFORE_V2_KEY)).toBe(false);
    expect(storage.values.has(BEFORE_V3_KEY)).toBe(false);
  });

  it('keeps the original record when a migration backup cannot be written', () => {
    const raw = JSON.stringify(legacyRun(1));
    const storage = useStorage(browserStorage({ [SAVE_KEY]: raw }, { failSet: BEFORE_V2_KEY }));
    expect(loadSave().save).toEqual(emptySave());
    expect(loadSave().error).toContain('已保留原记录');
    expect(storage.values.get(SAVE_KEY)).toBe(raw);
  });

  it('reports storage read failures without inventing progress', () => {
    useStorage(browserStorage({}, { failGet: true }));
    const loaded = loadSave();
    expect(loaded.save).toEqual(emptySave());
    expect(loaded.error).toContain('已保留原记录');
  });
});

describe('browser save writing', () => {
  it('writes the current JSON under the stable save key', () => {
    const save = startedSave();
    const storage = useStorage(browserStorage());
    expect(writeSave(save)).toBe('');
    expect(storage.values.get(SAVE_KEY)).toBe(JSON.stringify(save));
  });

  it('returns a warning and leaves the previous value intact on write failure', () => {
    const previous = JSON.stringify(emptySave());
    const storage = useStorage(browserStorage({ [SAVE_KEY]: previous }, { failSet: SAVE_KEY }));
    expect(writeSave(startedSave())).toContain('浏览器未能保存进度');
    expect(storage.values.get(SAVE_KEY)).toBe(previous);
  });
});
