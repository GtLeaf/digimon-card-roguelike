import { beforeEach, describe, expect, it } from 'vitest';
import { growth, newSession, openRoutes, sessionAct } from '../src/game/session';
import { loadSave, storeSave } from '../src/ui/save';

const KEY = 'digimon-journey-v2';
const empty = { session: null, partner: 'guilmon', runs: 0, wins: 0 };
let store: Record<string, string>;

beforeEach(() => {
  store = {};
  // 测试跑在 Node 里，这里只补上存档用到的两个方法。
  globalThis.localStorage = {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => void (store[key] = value),
  } as Storage;
});

describe('本地存档', () => {
  it('没有存档时给出空白起点', () => {
    expect(loadSave()).toEqual(empty);
  });

  it('进行中的一局与战绩可以原样读回', () => {
    const save = {
      session: newSession(7, 'renamon'),
      partner: 'renamon',
      runs: 3,
      wins: 1,
    } as const;
    expect(storeSave(save)).toBe(true);
    expect(loadSave()).toEqual(save);
  });

  it('v0.7.0 的对局没有敌人牌和进化条件的计数，补上空的接着打', () => {
    const session = newSession(7, 'renamon');
    sessionAct(session, { type: 'end' });
    session.records = [
      { ...session.battle!.stats, label: '第一战', enemies: [], won: true, hpBefore: 70 },
    ];
    const old = JSON.parse(JSON.stringify(session));
    for (const key of ['loot', 'drops']) delete old[key];
    for (const key of ['dodge', 'drops']) delete old.battle[key];
    for (const stats of [old.battle.stats, ...old.records])
      for (const key of ['burnCards', 'sealCards', 'delayCards']) delete stats[key];
    store[KEY] = JSON.stringify({ version: 2, session: old, partner: 'renamon', runs: 1, wins: 0 });
    const loaded = loadSave().session!;
    expect(loaded).toEqual({ ...session, records: old.records });
    expect(sessionAct(loaded, { type: 'end' })).toBe(true);
    // 打完的那场没数过，两条路线都开放。
    expect(growth(loaded.records, 'sakuya')).toBe(0);
    loaded.records[0].precise = 9;
    expect(openRoutes(loaded)).toEqual(['sakuya', 'kuzuha']);
  });

  it('版本不符时放弃进行中的对局，但保留战绩', () => {
    storeSave({ session: newSession(7, 'guilmon'), partner: 'guilmon', runs: 3, wins: 1 });
    store[KEY] = JSON.stringify({ ...JSON.parse(store[KEY]), version: 1 });
    expect(loadSave()).toEqual({ ...empty, runs: 3, wins: 1 });
  });

  it('损坏或残缺的内容不会让游戏打不开', () => {
    store[KEY] = '{oops';
    expect(loadSave().session).toBeNull();
    const session = newSession(7, 'guilmon');
    for (const broken of [
      { ...session, battle: null },
      { ...session, partner: 'agumon' },
      { ...session, deck: ['removed-card'] },
      { ...session, loot: 'removed-card' },
      { ...session, plan: undefined },
    ]) {
      store[KEY] = JSON.stringify({
        version: 2,
        session: broken,
        partner: 'x',
        runs: -2,
        wins: 'x',
      });
      expect(loadSave()).toEqual(empty);
    }
  });

  it('旧版存档键不被读取也不被改动', () => {
    store['digimon-journey-v1'] = '{"version":3}';
    storeSave({ session: null, partner: 'guilmon', runs: 1, wins: 0 });
    expect(store['digimon-journey-v1']).toBe('{"version":3}');
    expect(loadSave().runs).toBe(1);
  });

  it('写入失败时如实返回', () => {
    globalThis.localStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    } as unknown as Storage;
    expect(storeSave({ session: null, partner: 'guilmon', runs: 0, wins: 0 })).toBe(false);
  });
});
