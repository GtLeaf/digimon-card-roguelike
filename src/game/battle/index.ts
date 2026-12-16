// 战斗规则对外出口；engine 与审核工具从 './battle' 引用。
export { withoutTraits, cardCost, playCost, cardTarget, log } from './core';
export { enemyEnrage, enemyIntents, intent, enemyCountdown } from './enemyIntent';
export { awardRelic, finishNode, afterReward } from './rewards';
export { beginBattle } from './setup';
export { playCard } from './playCard';
export { beginEnemyTurn, enemyStep, finishEnemyTurn, endTurn } from './enemyTurn';
export { applyPotion, applySupport, applyBurst } from './abilities';
