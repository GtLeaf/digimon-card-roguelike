import { beforeEach, describe, expect, it } from 'vitest';
import { poolCards } from '../src/game/content';
import {
  chooseRoute,
  growth,
  newSession,
  openRoutes,
  sessionAct,
  takeReward,
} from '../src/game/session';
import { find, loadSave, meet, storeSave } from '../src/ui/save';

const KEY = 'digimon-journey-v2';
const starters = poolCards('starter');
const empty = {
  session: null,
  partner: 'guilmon' as const,
  runs: 0,
  wins: 0,
  seen: starters,
  found: [],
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
      partner: 'renamon',
      runs: 3,
      wins: 1,
      seen: [...starters, 'roar'],
      found: ['renamon', 'kyubimon', 'phantomon'],
    } as const;
    expect(storeSave({ ...save, seen: [...save.seen], found: [...save.found] })).toBe(true);
    expect(loadSave()).toEqual(save);
  });

  it('进过牌组、奖励里给过、敌人掉过的牌记进图鉴，升级过的算同一张', () => {
    const session = newSession(7, 'renamon');
    Object.assign(session, { offers: ['foxfire', 'step'], drops: ['club'], loot: 'vanish+' });
    session.deck[0] = 'snare+';
    const met = ['snare', 'foxfire', 'step', 'club', 'vanish'];
    expect(meet(starters, session)).toEqual([...starters, ...met]);
    expect(meet(meet(starters, session), session)).toHaveLength(starters.length + met.length);
    // v0.9.0 的存档没有这一项，从正在打的这一局数起；认不得的牌不算。
    storeSave({ ...empty, session, seen: ['removed-card', 'step'] });
    expect(loadSave().seen).toEqual([...starters, 'step', 'snare', 'foxfire', 'club', 'vanish']);
    store[KEY] = JSON.stringify({ ...JSON.parse(store[KEY]), seen: undefined });
    expect(loadSave().seen).toEqual([...starters, ...met]);
  });

  it('v0.9.0 的对局接着打：狐叶楔换成利爪，先抽过奖励的照样去选路线', () => {
    const session = newSession(7, 'renamon');
    store[KEY] = JSON.stringify({
      version: 2,
      session: {
        ...session,
        deck: session.deck.map((id, i) => (id === 'claw' ? (i ? 'leaf' : 'leaf+') : id)),
        battle: { ...session.battle, hand: [{ uid: 99, id: 'leaf' }] },
      },
      partner: 'renamon',
      runs: 1,
      wins: 0,
    });
    const loaded = loadSave().session!;
    expect(loaded.deck.filter((id) => id.startsWith('claw'))).toHaveLength(3);
    expect(loaded.battle!.hand).toEqual([{ uid: 99, id: 'claw' }]);
    expect(JSON.stringify(loaded)).not.toContain('leaf');
    // 停在第二战奖励上的旧对局：抽完再选路线，选完另有一次按新规则的奖励。
    Object.assign(loaded, { phase: 'reward', index: 1, picks: 1, offers: ['roar', 'ram', 'step'] });
    expect(takeReward(loaded, 'ram', 'claw')).toBe(true);
    expect(loaded.phase).toBe('route');
    expect(chooseRoute(loaded, openRoutes(loaded)[0])).toBe(true);
    expect(loaded).toMatchObject({ phase: 'reward', index: 1, picks: 1 });
    takeReward(loaded, null);
    expect(loaded).toMatchObject({ phase: 'battle', index: 2 });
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
    loaded.index = 1;
    expect(openRoutes(loaded)).toEqual(['sakuya', 'kuzuha']);
  });

  it('v0.10.0 的对局没有噬能和走过的路线，按眼下的路线补上', () => {
    const session = newSession(7, 'renamon');
    Object.assign(session, { index: 1, phase: 'route', records: [session.battle!.stats] });
    expect(chooseRoute(session, 'sakuya')).toBe(true);
    takeReward(session, null);
    const old = JSON.parse(JSON.stringify(session));
    delete old.path;
    delete old.battle.charge;
    for (const key of ['spent', 'rushBond']) delete old.battle.stats[key];
    store[KEY] = JSON.stringify({ version: 2, session: old, partner: 'renamon', runs: 1, wins: 0 });
    session.battle!.stats.rushBond = 0;
    expect(loadSave().session).toEqual(session);
    // 从这一局走到的形态记起。
    expect(loadSave().found).toEqual(['renamon', 'kyubimon', 'taomon']);
  });

  it('开放过的形态一直记着，走到哪一阶段记到哪一阶段', () => {
    const session = newSession(7, 'impmon');
    expect(find([], session)).toEqual(['impmon']);
    // 第二战后选了路线，下一场是完全体。
    Object.assign(session, { index: 1, phase: 'reward', path: ['sorcery', 'matador'] });
    const met = ['impmon', 'sorcerymon', 'matadormon'];
    expect(find([], session)).toEqual(met);
    Object.assign(session, { index: 4, phase: 'battle' });
    expect(find([], session)).toEqual([...met, 'beelzebumon']);
    // 换一局走隐藏路线，之前的还在。
    Object.assign(session, { index: 0, phase: 'reward', path: ['blaster'] });
    expect(find(met, session)).toEqual([...met, 'beelzebumonblaster']);
    // 认不得的不算。
    store[KEY] = JSON.stringify({
      version: 2,
      ...empty,
      found: ['removed-form', 'beelzebumonblaster'],
    });
    expect(loadSave().found).toEqual(['beelzebumonblaster']);
  });

  it('版本不符时放弃进行中的对局，但保留战绩', () => {
    storeSave({ ...empty, session: newSession(7, 'guilmon'), runs: 3, wins: 1 });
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
      { ...session, path: ['removed-route'] },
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
