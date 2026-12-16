// 多种子对照：三种脚本在完全相同的对局上各跑一遍，汇总通关率与每场战斗的损耗。
import { RULES } from '../game/battle';
import { BOTS } from './bots';
import { GAUNTLET } from '../game/content';
import { simulateRun } from './run';
import type { RunResult } from './run';

export interface StageSummary {
  label: string;
  /** 打到这一场的局数。 */
  reached: number;
  winRate: number;
  /** 以下均为获胜场次的平均值。 */
  hpLost: number;
  rounds: number;
  precise: number;
  cancelled: number;
  evolutions: number;
}
export interface BotSummary {
  id: string;
  name: string;
  ablation: boolean;
  runs: number;
  wins: number;
  winRate: number;
  cleared: number;
  stages: StageSummary[];
}

const mean = (values: number[]) =>
  values.length ? values.reduce((total, value) => total + value, 0) / values.length : 0;

function summarize(id: string, name: string, ablation: boolean, runs: RunResult[]): BotSummary {
  const wins = runs.filter((run) => run.won).length;
  return {
    id,
    name,
    ablation,
    runs: runs.length,
    wins,
    winRate: wins / runs.length,
    cleared: mean(runs.map((run) => run.cleared)),
    stages: GAUNTLET.map((stage, index) => {
      const reached = runs.flatMap((run) => (run.battles[index] ? [run.battles[index]] : []));
      const won = reached.filter((battle) => battle.won);
      return {
        label: stage.label,
        reached: reached.length,
        winRate: reached.length ? won.length / reached.length : 0,
        hpLost: mean(won.map((battle) => battle.hpLost)),
        rounds: mean(won.map((battle) => battle.rounds)),
        precise: mean(won.map((battle) => battle.precise)),
        cancelled: mean(won.map((battle) => battle.cancelled)),
        evolutions: mean(won.map((battle) => battle.evolutions)),
      };
    }),
  };
}

export const seedAt = (index: number) => index * 7919 + 42;

/** 覆盖规则开关，供模拟工具成组对比。 */
export function setRules(overrides: Partial<typeof RULES>) {
  Object.assign(RULES, overrides);
}

export function runSuite(count: number, offset = 0, only?: string[]): BotSummary[] {
  return BOTS.filter((bot) => !only || only.includes(bot.id)).map((bot) =>
    summarize(
      bot.id,
      bot.name,
      !!bot.ablation,
      Array.from({ length: count }, (_, i) => simulateRun(seedAt(offset + i), bot.make)),
    ),
  );
}
