import { beforeEach, describe, expect, it } from 'vitest';
import { poolCards } from '../src/game/content';
import { LAST_STOP } from '../src/game/journey';
import type { Battle, BattleStats } from '../src/game/types';
import { newSession } from '../src/game/session';
import type { Session } from '../src/game/session';
import { face, find, loadSave, meet, storeSave } from '../src/ui/save';
import type { SaveData } from '../src/ui/save';

const KEY = 'digimon-journey-v2';
const starters = poolCards('starter');
const empty = {
  session: null,
  partner: 'guilmon' as const,
  runs: 0,
  wins: 0,
  seen: starters,
  found: [],
  bosses: [],
};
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
      partner: 'renamon' as const,
      runs: 3,
      wins: 1,
      seen: [...starters, 'roar'],
      found: ['renamon', 'kyubimon', 'phantomon'],
      bosses: ['leomon'],
    } satisfies SaveData;
    expect(storeSave(save)).toBe(true);
    expect(loadSave()).toEqual(save);
  });

  it('上一版留下的对局补齐新的记数，接着能打', () => {
    const session = newSession(7, 'impmon');
    const saved = structuredClone({ ...empty, session, version: 4 });
    const old = saved.session.battle as Partial<Battle>;
    delete old.paid;
    delete old.twinned;
    for (const key of ['badges', 'hope', 'struck', 'locked', 'ice'] as const) delete old[key];
    for (const key of ['badges', 'medals', 'hope'] as const)
      delete (saved.session as Partial<Session>)[key];
    delete (old.stats as Partial<BattleStats>).bloodCards;
    store[KEY] = JSON.stringify(saved);
    expect(loadSave().session).toEqual(session);
  });

  it('进过牌组、奖励里给过、敌人掉过的牌记进图鉴，升级过的算同一张', () => {
    const session = newSession(7, 'renamon');
    Object.assign(session, {
      offers: ['foxfire', 'step'],
      drops: ['club', 'vanish'],
      event: { id: 'trader', said: null, gift: 'heatwave+' },
    });
    session.deck[0] = 'snare+';
    const met = ['snare', 'foxfire', 'step', 'club', 'vanish', 'heatwave'];
    expect(meet(starters, session)).toEqual([...starters, ...met]);
    expect(meet(meet(starters, session), session)).toHaveLength(starters.length + met.length);
    // 存档里没有这一项时，从正在打的这一局数起；认不得的牌不算。
    storeSave({ ...empty, session, seen: ['removed-card', 'step'] });
    expect(loadSave().seen).toEqual([
      ...starters,
      'step',
      'snare',
      'foxfire',
      'club',
      'vanish',
      'heatwave',
    ]);
    store[KEY] = JSON.stringify({ ...JSON.parse(store[KEY]), seen: undefined });
    expect(loadSave().seen).toEqual([...starters, ...met]);
  });

  it('走到首领面前才算见过它', () => {
    const session = newSession(7, 'renamon');
    expect(face([], session)).toEqual([]);
    session.index = LAST_STOP;
    expect(face(['leomon'], session)).toEqual(['leomon', 'beelzebumon']);
    storeSave({ ...empty, bosses: ['leomon', 'removed-enemy'] });
    expect(loadSave().bosses).toEqual(['leomon']);
  });

  it('开放过的形态一直记着，走到哪一阶段记到哪一阶段', () => {
    const session = newSession(7, 'impmon');
    expect(find([], session)).toEqual(['impmon']);
    // 打败第一章的首领后选了路线，下一场是完全体。
    Object.assign(session, { index: 6, phase: 'reward', path: ['sorcery', 'matador'] });
    const met = ['impmon', 'sorcerymon', 'matadormon'];
    expect(find([], session)).toEqual(met);
    Object.assign(session, { index: 14, phase: 'battle' });
    expect(find([], session)).toEqual([...met, 'beelzebumon']);
    // 换一局走隐藏路线，之前的还在。
    Object.assign(session, { index: 0, phase: 'reward', path: ['blaster'] });
    expect(find(met, session)).toEqual([...met, 'beelzebumonblaster']);
    // 认不得的不算。
    store[KEY] = JSON.stringify({
      version: 4,
      ...empty,
      found: ['removed-form', 'beelzebumonblaster'],
    });
    expect(loadSave().found).toEqual(['beelzebumonblaster']);
  });

  it('上一版没打完的对局补齐后接着玩，遇到一半的大耳兽也带得走', () => {
    const old: Partial<Session> = newSession(7, 'guilmon');
    delete old.fed;
    delete old.ahead;
    delete old.passed;
    delete old.resting;
    Object.assign(old, { phase: 'event', battle: null, event: { id: 'lost', said: null } });
    storeSave({ ...empty, session: old as Session });
    expect(loadSave().session).toMatchObject({
      fed: null,
      ahead: [],
      passed: [],
      resting: [],
      event: { id: 'lost', gift: 'terrier' },
    });
    store[KEY] = JSON.stringify({
      version: 4,
      session: { ...newSession(7, 'guilmon'), ahead: [{ id: 'removed-event', wins: 1 }] },
    });
    expect(loadSave().session).toBeNull();
  });

  it('旧结构的对局会放弃，但保留战绩、图鉴和形态', () => {
    const kept = { runs: 3, wins: 1, seen: [...starters, 'roar'], found: ['phantomon'] };
    storeSave({ ...empty, ...kept, session: newSession(7, 'guilmon') });
    store[KEY] = JSON.stringify({ ...JSON.parse(store[KEY]), version: 3 });
    expect(loadSave()).toEqual({ ...empty, ...kept });
  });

  it('损坏或残缺的内容不会让游戏打不开', () => {
    store[KEY] = '{oops';
    expect(loadSave().session).toBeNull();
    const session = newSession(7, 'guilmon');
    for (const broken of [
      { ...session, battle: null },
      { ...session, partner: 'agumon' },
      { ...session, deck: ['removed-card'] },
      { ...session, drops: ['removed-card'] },
      { ...session, map: undefined },
      { ...session, map: session.map.slice(1) },
      { ...session, col: 5 },
      { ...session, phase: 'event', event: { id: 'removed-event', said: null } },
      { ...session, path: ['removed-route'] },
    ]) {
      store[KEY] = JSON.stringify({
        version: 4,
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
    storeSave({ ...empty, runs: 1 });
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
    expect(storeSave(empty)).toBe(false);
  });
});
