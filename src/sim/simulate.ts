// 模拟工具的入口：由 tools/simulate.mjs 打包后在多个工作线程里并行执行。
import { RULES } from '../game/battle';
import {
  ABILITY_NAMES,
  CARDS,
  ENEMIES,
  PARTNERS,
  poolCards,
  ROUTES,
  usersOf,
} from '../game/content';
import {
  CHAPTER_LABELS,
  CHAPTER_STOPS,
  CHAPTERS,
  FORKS_AT,
  LAST_STOP,
  tierFrom,
} from '../game/journey';
import { BOTS } from './bots';
import { ALL_ROUTES, BUILDERS, CARD_VALUES, FORKS, simulateRun } from './run';
import type { RunConfig, RunResult } from './run';

export type { RunConfig, RunResult };
export {
  ABILITY_NAMES,
  ALL_ROUTES,
  BOTS,
  BUILDERS,
  CARDS,
  ENEMIES,
  CHAPTER_LABELS,
  CHAPTER_STOPS,
  CHAPTERS,
  FORKS,
  FORKS_AT,
  LAST_STOP,
  tierFrom,
  PARTNERS,
  poolCards,
  ROUTES,
  usersOf,
};

export const seedAt = (index: number) => index * 7919 + 42;

/** 覆盖规则开关、选牌顺序，供成组对比。 */
export function configure(rules: Partial<typeof RULES>, values?: Record<string, number>) {
  Object.assign(RULES, rules);
  if (values) Object.assign(CARD_VALUES, values);
}

export const runBatch = (config: RunConfig, from: number, count: number): RunResult[] =>
  Array.from({ length: count }, (_, i) => simulateRun(seedAt(from + i), config));
