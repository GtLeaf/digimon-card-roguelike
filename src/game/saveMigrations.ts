import { refreshLockedOffers } from './cardSkills';
import { PARTNERS } from './data';
import { syncRouteData } from './evolution';
import { connectMap } from './map';
import type { PersistedSave } from './saveSchema';
import { shopRelicOffers } from './shop';
import type { Save } from './types';

function migrateV1(save: Save): void {
  if (!save.run) return;
  const run = save.run;
  // v1 使用八层章节，并需重建后来加入的地图与进度字段。
  run.chapterRows = 8;
  connectMap(run.nodes);
  const completed = run.nodes.flat().filter((node) => run.path.includes(node.id));
  const pending =
    run.currentNode &&
    ['reward', 'evolution', 'blessing'].includes(run.screen) &&
    ['battle', 'elite', 'boss'].includes(run.currentNode.kind) &&
    !run.path.includes(run.currentNode.id)
      ? [run.currentNode]
      : [];
  run.victories = [...completed, ...pending].filter((node) =>
    ['battle', 'elite', 'boss'].includes(node.kind),
  ).length;
  run.bosses = [...completed, ...pending].filter((node) => node.kind === 'boss').length;
  run.formHistory = [
    ...PARTNERS[run.partner].forms.slice(0, Math.min(3, run.stage + 1)),
    ...(run.stage === 3 ? [run.form] : []),
  ];
  run.legacyEvolution = run.screen === 'evolution' && run.stage === 2;
}

function migrateV2(save: Save): void {
  // v2 的进行中对局保留八层旧章结构，按旧门槛跑完本局。
  if (save.run) save.run.chapterRows = 8;
}

function normalizeSave(save: Save, source: PersistedSave): void {
  if (save.run) {
    refreshLockedOffers(save.run);
    // 旧商店补建货架，使用随机状态副本，保留原对局后续随机序列。
    if (save.run.screen === 'shop' && source.run?.shopRelicStock === undefined)
      save.run.shopRelicStock = shopRelicOffers({ ...save.run });
  }
  syncRouteData(save.meta);
}

export function migrateSave(parsed: PersistedSave): Save {
  const save: Save = {
    ...parsed,
    version: 3,
    run: parsed.run ? { ...parsed.run, shopRelicStock: parsed.run.shopRelicStock ?? [] } : null,
  };
  if (parsed.version === 1) migrateV1(save);
  if (parsed.version === 2) migrateV2(save);
  normalizeSave(save, parsed);
  return save;
}
