import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyAction, cloneBattle, ROUND_TICKS } from '../src/game/battle';
import {
  cardDef,
  CARDS,
  DECK_SIZE,
  ENEMIES,
  FORM_NAMES,
  GAUNTLET,
  PARTNERS,
  poolCards,
  ROUTES,
} from '../src/game/content';
import { newSession } from '../src/game/session';
import sprites from '../src/game/sprites.json';
import {
  defaultTick,
  effectText,
  evolvedText,
  keptCards,
  previewAction,
  summarize,
} from '../src/ui/view';

/**
 * 目录下全部文件名。public/ 会整个下载到玩家手机上供离线使用：
 * 少放会缺图，多放会拖慢首次离线准备，暂时用不到的素材放 assets/spare/。
 */
const filesIn = (dir: string) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();

describe('内容完整性', () => {
  it('起始牌组 12 张且只有起始牌；每条路线的卡池各 10 张', () => {
    for (const partner of Object.values(PARTNERS)) {
      expect(partner.deck).toHaveLength(DECK_SIZE);
      expect(partner.deck.every((id) => CARDS[id].pool === 'starter')).toBe(true);
      for (const id of partner.routes) {
        expect(poolCards(id)).toHaveLength(10);
        for (const core of ROUTES[id].core) expect(CARDS[core].pool).toBe(id);
        expect(partner.deck).toContain(ROUTES[id].replaces);
      }
    }
    expect(poolCards('common')).toHaveLength(10);
  });

  it('形态与敌人都有名字和立绘', () => {
    const forms = [
      ...Object.values(PARTNERS).flatMap((partner) => partner.forms),
      ...Object.values(ROUTES).map((route) => route.form),
    ];
    for (const id of forms) expect(FORM_NAMES[id]).toBeTruthy();
    const used = [...new Set([...forms, ...Object.keys(ENEMIES)])];
    for (const id of used) expect(sprites).toHaveProperty(id);
    expect(filesIn('public/sprites')).toEqual(used.map((id) => `${id}-sheet.png`).sort());
  });

  it('public/ 里没有用不到的素材', () => {
    const code = ['index.html', 'vite.config.ts', ...filesIn('src/ui').map((f) => `src/ui/${f}`)]
      .map((file) => readFileSync(file, 'utf8'))
      .join('\n');
    const unused = filesIn('public').filter(
      (file) => !file.endsWith('-sheet.png') && !code.includes(file),
    );
    expect(unused).toEqual(['THIRD_PARTY_NOTICES.txt']);
  });

  it('关卡里的敌人都存在，行动都在时间轴内', () => {
    for (const stage of GAUNTLET)
      for (const id of stage.encounters.flat()) expect(ENEMIES).toHaveProperty(id);
    for (const enemy of Object.values(ENEMIES))
      for (const action of enemy.pattern.flat()) {
        expect(action.at).toBeGreaterThanOrEqual(action.chargeFrom ?? 1);
        expect(action.at).toBeLessThanOrEqual(ROUND_TICKS);
      }
  });

  it('每张牌两面都有说明与图标，升级后数值确实变化', () => {
    for (const id of Object.keys(CARDS)) {
      const def = cardDef(id);
      expect(effectText(def), id).not.toBe('');
      expect(evolvedText(id), id).not.toBe('');
      for (const parts of [summarize(def), summarize({ ...def, ...def.evo })]) {
        expect(parts.length, id).toBeGreaterThan(0);
        // 手牌最窄时只放得下三行。
        expect(parts.length, id).toBeLessThanOrEqual(3);
      }
      const upgraded = cardDef(`${id}+`);
      expect(upgraded.name).toBe(`${def.name}＋`);
      expect(effectText(upgraded), id).not.toBe(effectText(def));
    }
  });
});

describe('卡面文字', () => {
  it('说明由数值生成，进化面只写不同的部分', () => {
    expect(effectText(CARDS.fireball)).toBe('9 伤害，3 灼烧');
    expect(evolvedText('fireball')).toBe('全体 12 伤害，5 灼烧');
    expect(evolvedText('cannon')).toBe('耗时 2，34 伤害');
    expect(evolvedText('overheat')).toBe('不失去生命，7 灼烧');
    expect(effectText(CARDS.mend, CARDS.mend.exhaust)).toBe('回复 3 生命，每场一次');
  });

  it('随战况成长的伤害显示当前值', () => {
    const { battle } = newSession(42, 'guilmon');
    const b = battle!;
    b.enemies = b.enemies.slice(0, 1);
    b.enemies[0].burn = 5;
    expect(summarize(CARDS.detonate)[0].text).toBe('3＋');
    expect(summarize(CARDS.detonate, b)[0].text).toBe('23');
    b.counter = true;
    expect(summarize(CARDS.claw, b)[0].text).toBe('12');
  });
});

describe('战斗预览', () => {
  const start = () => newSession(42, 'renamon').battle!;

  it('预览与实际结果一致，且不改动原状态', () => {
    const b = start();
    const before = structuredClone(b);
    const card = b.hand[0];
    const action = { type: 'play', uid: card.uid, target: 0, at: 6 } as const;
    const preview = previewAction(b, action)!;
    expect(b).toEqual(before);
    const real = cloneBattle(b);
    applyAction(real, action);
    expect(preview.battle).toEqual(real);
  });

  it('符印默认放在能踩中敌人行动的最早时刻', () => {
    const b = start();
    b.enemies = b.enemies.slice(0, 1);
    b.enemies[0].actions = [4, 6].map((at) => ({ at, name: '攻击', damage: 5, state: 'pending' }));
    expect(defaultTick(b, CARDS.charm, 2)).toBe(4);
    expect(defaultTick(b, CARDS.charm, 5)).toBe(6);
  });

  it('留牌以玩家指定的为准，空位自动补满', () => {
    const b = start();
    b.hand = ['guard', 'guard', 'charm', 'leaf', 'block'].map((id, uid) => ({ uid, id }));
    const auto = keptCards(b, []);
    expect(auto).toHaveLength(2);
    // 指定留下 3 号，另一个空位仍用自动选择补上。
    expect(keptCards(b, [[3, true]])).toEqual([3, auto[0]]);
    expect(keptCards(b, [[auto[0], false]])).not.toContain(auto[0]);
    // 指定超过两张时，保留最后指定的两张。
    expect(
      keptCards(b, [
        [0, true],
        [1, true],
        [3, true],
      ]),
    ).toEqual([1, 3]);
  });
});
