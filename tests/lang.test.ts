// 两种语言：每处文字都有英文，英文里不混中文，牌面、敌人和说明在英文下也写得出来、放得下。
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const CHINESE = /[\u3000-\u303f\u4e00-\u9fff，：；（）？！]/;
/** 牌名最多这么多个字母，再长在窄屏上放不下。 */
const NAME_LENGTH = 8;

const sources = readdirSync('src', { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
  .map((entry) => join(entry.parentPath, entry.name))
  // 模拟器只给开发者看；lang.ts 里的是语言自己的名字和分隔符。
  .filter((file) => !file.startsWith('src/sim') && file !== 'src/lang.ts');

/** 源码里没写英文的中文，和混进英文里的中文。 */
function problems(file: string) {
  const code = readFileSync(file, 'utf8');
  const tree = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const at = (node: ts.Node) =>
    `${file}:${tree.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${node.getText()}`;
  // side 是正在看哪一边：没包进 t 的、中文那边、英文那边。
  const visit = (node: ts.Node, side: 'bare' | 'zh' | 'en') => {
    if (
      ts.isCallExpression(node) &&
      ['t', 'share'].includes(node.expression.getText()) &&
      node.arguments.length > 1
    ) {
      const words = node.arguments.slice(-2);
      node.arguments.slice(0, -2).forEach((arg) => visit(arg, side));
      visit(words[0], side === 'en' ? 'en' : 'zh');
      visit(words[1], side === 'zh' ? 'zh' : 'en');
      return;
    }
    const text =
      ts.isStringLiteralLike(node) ||
      ts.isJsxText(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node);
    if (text && side !== 'zh' && CHINESE.test(node.text)) found.push(at(node));
    ts.forEachChild(node, (child) => visit(child, side));
  };
  visit(tree, 'bare');
  return found;
}

describe('语言', () => {
  it('每处中文旁边都写了英文，英文里没有中文', () => {
    expect(sources.flatMap(problems)).toEqual([]);
  });
});

describe('英文', () => {
  const load = async () => ({
    lang: await import('../src/lang'),
    content: await import('../src/game/content'),
    battle: await import('../src/game/battle'),
    session: await import('../src/game/session'),
    view: await import('../src/ui/view'),
    save: await import('../src/ui/save'),
  });
  let game: Awaited<ReturnType<typeof load>>;
  const store = new Map<string, string>();
  const english = () => {
    vi.resetModules();
    vi.stubGlobal('document', {});
    vi.stubGlobal('navigator', { language: 'ja-JP' });
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    });
  };
  beforeAll(async () => {
    english();
    game = await load();
  });
  afterEach(() => store.clear());

  it('没选过时跟着手机走，选过以后照选的来', async () => {
    expect(game.lang.lang).toBe('en');
    const pick = async () => {
      english();
      return (await import('../src/lang')).lang;
    };
    vi.stubGlobal('navigator', { language: 'zh-Hant-TW' });
    vi.resetModules();
    expect((await import('../src/lang')).lang).toBe('zh');
    game.lang.saveLang('zh');
    expect(await pick()).toBe('zh');
    game.lang.saveLang('en');
    expect(await pick()).toBe('en');
  });

  it('牌名不重样，也放得下', () => {
    const { CARDS } = game.content;
    const names = Object.values(CARDS).map(({ name }) => name);
    expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
    // 同伴牌就是它自己的名字。
    const long = Object.values(CARDS).filter(
      ({ name, guest }) => !guest && name.length > NAME_LENGTH,
    );
    expect(long.map(({ name }) => name)).toEqual([]);
  });

  it('升级前后的说明一样能逐项对比', () => {
    const { CARDS, upgradable, cardDef } = game.content;
    const { effectText, comparedText, evolvedText } = game.view;
    for (const id of Object.keys(CARDS).filter(upgradable))
      for (const text of [
        (card: string) => effectText(cardDef(card), cardDef(card).exhaust),
        evolvedText,
      ]) {
        const changes = comparedText(text(id), text(`${id}+`));
        expect(changes.map((change) => change.text).join('')).toBe(text(`${id}+`));
        // 只差数字的，不会整句都算成新的。
        const clauses = text(id).split('. ').length;
        const fresh = changes.filter((change) => change.fresh).length;
        expect(fresh, `${id} ${text(id)} → ${text(`${id}+`)}`).toBeLessThanOrEqual(clauses);
      }
  });

  it('中文时存下的对局，读出来是英文', () => {
    const { session: s, save } = game;
    const run = s.newSession(3, 'guilmon');
    const before = structuredClone(run.battle!.enemies);
    for (const enemy of run.battle!.enemies) {
      const say = (name: string) => `中${name}`;
      enemy.def.name = '哥布林兽';
      enemy.def.trait &&= '特殊能力';
      enemy.def.pattern.flat().forEach((a) => (a.name = say(a.name)));
      enemy.actions.forEach((a) => (a.name = say(a.name)));
    }
    save.storeSave({ ...save.loadSave(), session: run });
    expect(save.loadSave().session!.battle!.enemies).toEqual(before);
    expect(JSON.stringify(save.loadSave())).not.toMatch(CHINESE);
  });
});
