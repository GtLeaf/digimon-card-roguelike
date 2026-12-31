// 游戏内容的总目录：把卡牌、搭档、敌人合到一起，再写查询用的函数和关卡。
// 每种能力的牌在 cards/ 里各一个文件，每位搭档在 partners/ 里各一个文件，敌人在 enemies.ts。
// 一张牌怎么得到只看三个字段：pool 是谁能抽，stage 是哪个阶段开放，base 是由哪张牌长成。
// 每种能力先写两张核心牌，再按阶段排，特殊牌在同阶段的最后。
// 数值由 npm run sim 的多种子对照校准，改动后请重跑并更新 docs/reports。
import { burn } from './cards/burn';
import { charge } from './cards/charge';
import { common } from './cards/common';
import { counter } from './cards/counter';
import { delay } from './cards/delay';
import { loot } from './cards/loot';
import { seal } from './cards/seal';
import { starter } from './cards/starter';
import { enemies } from './enemies';
import { guilmon } from './partners/guilmon';
import { impmon } from './partners/impmon';
import { renamon } from './partners/renamon';
import type {
  Ability,
  CardDef,
  Effect,
  EnemyDef,
  PartnerDef,
  PartnerId,
  RouteDef,
  RouteId,
} from './types';

export const PLAYER_MAX_HP = 70;

const cards: CardDef[] = [
  ...starter,
  ...common,
  ...counter,
  ...burn,
  ...seal,
  ...delay,
  ...charge,
  ...loot,
];
export const CARDS: Record<string, CardDef> = Object.fromEntries(cards.map((c) => [c.id, c]));

export const isUpgraded = (id: string) => id.endsWith('+');
export const baseId = (id: string) => id.replace('+', '');
/** 升级把两面的主要数值提高约三成，至少加 1。 */
const UPGRADED_FIELDS = [
  'damage',
  'shield',
  'heal',
  'burn',
  'seal',
  'rally',
  'burnDouble',
  'sealBoost',
  'charge',
  'spendHeal',
] as const;
const raise = <T extends Effect>(effect: T): T => {
  const next = { ...effect };
  for (const key of UPGRADED_FIELDS)
    if (next[key]) next[key] = next[key]! + Math.max(1, Math.round(next[key]! * 0.3));
  return next;
};
const upgradedCards = new Map<string, CardDef>();
/** 按编号取卡牌定义；「claw+」是升级后的利爪。 */
export function cardDef(id: string): CardDef {
  if (!isUpgraded(id)) return CARDS[id];
  let def = upgradedCards.get(id);
  if (!def) {
    const base = CARDS[baseId(id)];
    def = { ...raise(base), id, name: `${base.name}＋`, evo: raise(base.evo) };
    // 没有可提高的数值时（提速、错位），附带少量护盾。
    if (UPGRADED_FIELDS.every((key) => !base[key]))
      def = { ...def, shield: 3, evo: { ...def.evo, shield: 5 } };
    upgradedCards.set(id, def);
  }
  return def;
}
/** 能升级的牌：未升级过即可。 */
export const upgradable = (id: string) => !isUpgraded(id);

/** 敌人掉落的牌；首领没有。 */
export const lootOf = (enemy: string) => cards.find((card) => card.from === enemy)?.id;

export const STAGE_NAMES = ['成长期', '成熟期', '完全体', '究极体'];
export const ABILITY_NAMES: Record<Ability, string> = {
  counter: '反击',
  burn: '灼烧',
  seal: '符印',
  delay: '推迟',
  charge: '噬能',
};
export const ABILITIES = Object.keys(ABILITY_NAMES) as Ability[];

const files = [guilmon, renamon, impmon];
export const PARTNERS = Object.fromEntries(
  files.map(({ partner }) => [partner.id, partner]),
) as Record<PartnerId, PartnerDef>;
export const PARTNER_IDS = Object.keys(PARTNERS) as PartnerId[];
export const DECK_SIZE = 12;
export const ROUTES = Object.fromEntries(
  files.flatMap(({ routes }) => routes.map((route) => [route.id, route])),
) as Record<RouteId, RouteDef>;
export const ROUTE_IDS = Object.keys(ROUTES) as RouteId[];
export const FORM_NAMES: Record<string, string> = Object.assign(
  {},
  ...files.map(({ names }) => names),
);

/** 接下来能选的路线：还没选过时看搭档，选过以后看路线。 */
export const nextRoutes = (partner: PartnerId, route: RouteId | null) =>
  (route ? ROUTES[route].next : PARTNERS[partner].routes) ?? [];
/** 路线在某个阶段用到第几个形态；形态用完就停在最后一个，还没到时为 -1。 */
const stepOf = ({ tier: first, forms }: RouteDef, tier: number) =>
  Math.min(tier - first, forms.length - 1);
/** 路线被动在该阶段的数值；没有被动或还没到时为 0。 */
export const passiveValue = (route: RouteId, tier: number) =>
  ROUTES[route].perk?.power[stepOf(ROUTES[route], tier)] ?? 0;
/** 被动说明；没有被动时为空。 */
export const passiveText = (route: RouteId, tier: number) => {
  const power = passiveValue(route, tier);
  return power ? ROUTES[route].perk!.text(power) : '';
};
/** 该阶段进化后的形态编号。 */
export const evolvedForm = (partner: PartnerId, route: RouteId | null, tier: number) => {
  const { forms } = PARTNERS[partner];
  const step = route ? stepOf(ROUTES[route], tier) : -1;
  return step >= 0 ? ROUTES[route!].forms[step] : forms[Math.min(tier, forms.length - 1)];
};
/** 一个形态：从哪个阶段用到哪个阶段，属于哪条路线。选路线之前的不属于任何一条。 */
export interface FormDef {
  id: string;
  tier: number;
  until: number;
  route: RouteId | null;
}
/** 一段路线的形态。最后一个会一直用到底，但只算到拿得到牌的阶段。 */
export const routeForms = (route: RouteId): FormDef[] => {
  const { forms, tier, next, cap = 3 } = ROUTES[route];
  return forms.map((id, i) => ({
    id,
    tier: tier + i,
    until: i < forms.length - 1 || next ? tier + i : cap,
    route,
  }));
};
/** 从这里往下能走到的全部路线，走完一条再列另一条。 */
export const routesFrom = (routes: RouteId[]): RouteId[] => [
  ...new Set(routes.flatMap((route) => [route, ...routesFrom(ROUTES[route].next ?? [])])),
];
/** 一位搭档的全部形态，走完一条路线再列另一条。 */
export const formsOf = (partner: PartnerId): FormDef[] => [
  ...PARTNERS[partner].forms.map((id, tier) => ({ id, tier, until: tier, route: null })),
  ...routesFrom(PARTNERS[partner].routes).flatMap(routeForms),
];

/** 某个卡池里的全部卡牌编号。 */
export const poolCards = (pool: CardDef['pool']) =>
  cards.filter((card) => card.pool === pool).map((card) => card.id);

/** 现在会的能力：选定路线之后只看路线。 */
export const abilitiesOf = (partner: PartnerId, route: RouteId | null) =>
  route ? ROUTES[route].abilities : PARTNERS[partner].abilities;
/** 会不会噬能：会的搭档一开始就会，走哪条路线都留着。 */
export const usesCharge = (partner: PartnerId) => PARTNERS[partner].abilities.includes('charge');
/** 能长成哪些特殊牌。 */
export const growsInto = (id: string) =>
  cards.filter((card) => card.base === baseId(id)).map((card) => card.id);

/** 走到某个阶段时，有机会拿到的全部牌。 */
export function cardsFor(partner: PartnerId, route: RouteId | null, stage: number) {
  const { keeps = [], cap = 3 } = route ? ROUTES[route] : {};
  const found = new Set([...PARTNERS[partner].deck, ...poolCards('common')]);
  const open = [...abilitiesOf(partner, route), ...keeps]
    .flatMap(poolCards)
    .filter((id) => CARDS[id].stage! <= Math.min(stage, cap));
  // 特殊牌也可以由另一张特殊牌长成，一直找到没有新的为止。
  for (let size = 0; size < found.size;) {
    size = found.size;
    for (const id of open) if (!CARDS[id].base || found.has(CARDS[id].base)) found.add(id);
  }
  return [...found];
}
/** 哪些形态拿得到这张牌，按进化的先后排列。隐藏路线不在这里透露。 */
export const usersOf = (id: string) =>
  PARTNER_IDS.flatMap((partner) =>
    formsOf(partner)
      .filter(
        ({ tier, until, route }) =>
          tier > 0 &&
          !(route && ROUTES[route].secret) &&
          cardsFor(partner, route, until).includes(id),
      )
      .map((form) => form.id),
  );

export const ENEMIES: Record<string, EnemyDef> = Object.fromEntries(enemies.map((e) => [e.id, e]));

export interface Stage {
  label: string;
  /** 候选阵容，按局内随机数抽取其一。 */
  encounters: string[][];
  /** 本场可进化到的阶段。 */
  tier: number;
  /** 胜利后抽几次奖励，每次三张里选一张。 */
  picks: number;
  /** 敌人生命与伤害的倍率，让同一种敌人在后面的战斗里更强。 */
  hp: number;
  damage: number;
  /** 战前经过营地：休息与特训各回复多少比例的最大生命，特训另外升级一张牌。 */
  camp?: { rest: number; train: number };
}
/** 按关卡倍率调整后的敌人。 */
export function stageEnemy(id: string, stage: Stage): EnemyDef {
  const def = ENEMIES[id];
  return {
    ...def,
    hp: Math.round(def.hp * stage.hp),
    pattern: def.pattern.map((actions) =>
      actions.map((a) => (a.damage ? { ...a, damage: Math.round(a.damage * stage.damage) } : a)),
    ),
  };
}
/** 黄昏街区。第二场后选定进化路线，第五场后在营地休整，再打首领。 */
export const GAUNTLET: Stage[] = [
  {
    label: '第一战',
    encounters: [['goblimon'], ['bakemon'], ['monodramon']],
    tier: 1,
    picks: 1,
    hp: 1.15,
    damage: 1.25,
  },
  {
    label: '第二战',
    encounters: [
      ['goblimon', 'kuramon'],
      ['hagurumon', 'kuramon'],
      ['monodramon', 'kuramon'],
    ],
    tier: 1,
    picks: 1,
    hp: 1.15,
    damage: 1.15,
  },
  {
    label: '第三战',
    encounters: [
      ['knightmon', 'kuramon'],
      ['bakemon', 'hagurumon'],
      ['dokugumon', 'kuramon'],
    ],
    tier: 2,
    picks: 2,
    hp: 1.55,
    damage: 1.5,
  },
  {
    label: '第四战',
    encounters: [
      ['knightmon', 'goblimon'],
      ['monodramon', 'bakemon'],
      ['dokugumon', 'hagurumon'],
    ],
    tier: 2,
    picks: 2,
    hp: 1.7,
    damage: 1.6,
  },
  {
    label: '精英',
    encounters: [['devimon'], ['ogremon']],
    tier: 3,
    picks: 2,
    hp: 1,
    damage: 1.1,
  },
  {
    label: '首领',
    encounters: [['beelzebumon']],
    tier: 3,
    picks: 0,
    hp: 1.1,
    damage: 1.1,
    camp: { rest: 0.4, train: 0.3 },
  },
];
