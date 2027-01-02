// 玩法说明：每条规则一幅小图加一句话，图里用的就是战斗画面上的部件。
import type { ReactNode } from 'react';
import {
  BOND_CARRY,
  BREAK_CHARGE,
  CHARGE_CAP,
  DELAY_LIMIT,
  HAND_SIZE,
  KEEP_LIMIT,
  PRECISE_BONUS,
  RULES,
  STEP_RATE,
} from '../game/battle';
import { PARTNERS, ROUTES, routesFrom } from '../game/content';
import type { Ability, PartnerId } from '../game/types';
import { Card, Head, Pips } from './Card';
import { GoalMeter } from './Goals';
import { Icon } from './icons';
import type { IconName } from './icons';
import { t } from '../lang';

/** 一小段时间轴：上排是敌人的行动，下排是牌刷过的格子或放下的符印。 */
function Lane({
  foe,
  moved,
  card,
  icon = 'shield',
  seal,
}: {
  foe?: number;
  /** 行动被推到哪一格。 */
  moved?: number;
  card?: number;
  icon?: IconName;
  seal?: number;
}) {
  return (
    <div className="tl-rail tl-lane">
      {foe && (
        <div className="tl-row-foe">
          {moved && (
            <span className="tl-token is-attack is-done" style={{ gridColumn: foe }}>
              <span>
                <Icon name="sword" />
              </span>
            </span>
          )}
          <span
            className={`tl-token is-attack${moved ? ' is-moved' : ''}`}
            style={{ gridColumn: moved ?? foe }}
          >
            <span>
              <Icon name="sword" />
            </span>
          </span>
        </div>
      )}
      {(card || seal) && (
        <div className="tl-row-you">
          {card && (
            <span className="tl-swipe" style={{ gridColumn: `1 / span ${card}` }}>
              {Array.from({ length: card }, (_, i) => (
                <b key={i}>{i === card - 1 && <Icon name={icon} />}</b>
              ))}
            </span>
          )}
          {seal && (
            <span className="tl-mark" style={{ gridColumn: seal }}>
              <b className="tl-seal is-stepped">{8 * STEP_RATE}</b>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function Rule({ name, demo, children }: { name: string; demo: ReactNode; children: ReactNode }) {
  return (
    <li>
      <div className="tl-demo" aria-hidden="true">
        {demo}
      </div>
      <p>
        <strong>{name}</strong>
        {children}
      </p>
    </li>
  );
}

/** 每位搭档要讲的能力。 */
const SHOWN: Record<PartnerId, Ability[]> = {
  guilmon: ['burn'],
  renamon: ['seal', 'delay'],
  impmon: ['charge', 'blood', 'burn', 'delay'],
};

/** 只写通用规则和当前搭档会用到的机制。 */
export function Help({ partner }: { partner: PartnerId }) {
  const routes = routesFrom(PARTNERS[partner].routes);
  const route = routes.find((id) => ROUTES[id].goal)!;
  const skills = SHOWN[partner];
  const early = routes.some((id) => ROUTES[id].after === 'fight');
  return (
    <ul className="tl-rules">
      <Rule
        name={t('时间', 'Time')}
        demo={
          <>
            <Pips time={2} />
            <Lane card={2} icon="sword" />
          </>
        }
      >
        {t(
          '黄块是耗时，牌在最后一格生效',
          "Yellow blocks are a card's time. It acts on the last one",
        )}
      </Rule>
      <Rule name={t('精准', 'Perfect')} demo={<Lane foe={2} card={2} />}>
        {t(
          `护盾和攻击落在同一格：护盾＋${PRECISE_BONUS}，羁绊＋1`,
          `Your Shield lands on the same step as the attack: +${PRECISE_BONUS} Shield and +1 Bond`,
        )}
      </Rule>
      <Rule
        name={t('破绽', 'Break')}
        demo={
          <span className="tl-poise">
            <i className="is-on" />
            <i className="is-on" />
            <i />
            <i />
            <i />
          </span>
        }
      >
        {t(
          '打空韧性：打断它的下一个行动，本回合伤害 ×1.5',
          'Empty its Toughness: its next move stops and it takes ×1.5 damage this turn',
        )}
      </Rule>
      <Rule name={t('敌人牌', 'Enemy cards')} demo={<Card id="club" size="s" tabIndex={-1} />}>
        {t(
          '在破绽时击败，它的牌就摆进奖励里',
          'Beat an enemy in Break and its card joins the rewards',
        )}
      </Rule>
      <Rule
        name={t('进化', 'Evolve')}
        demo={
          <span className="tl-bond">
            {Array.from({ length: RULES.evolveCost }, (_, i) => (
              <i key={i} className="is-full" />
            ))}
          </span>
        }
      >
        {routes.some((id) => ROUTES[id].cost)
          ? t('攒够羁绊，', 'Save up Bond. ')
          : t(`花 ${RULES.evolveCost} 格羁绊，`, `Costs ${RULES.evolveCost} Bond. `)}
        {t('整手牌翻面一回合', 'Flips your whole hand for one turn')}
      </Rule>
      <Rule
        name={t('进化路线', 'Evolution paths')}
        demo={
          <span className="tl-goal is-full">
            <Head id={ROUTES[route].forms[0]} size={20} />
            <GoalMeter id={route} done={ROUTES[route].goal!.count} />
          </span>
        }
      >
        {t(
          `${early ? '打完第一场、' : ''}打败第一章的首领时选。点满条件的都能选；都没满时开放最接近的`,
          `Choose after ${early ? 'the first fight and ' : ''}the Chapter 1 boss. Every full goal opens its path. If none is full, the closest one opens`,
        )}
      </Rule>
      {skills.includes('charge') && (
        <Rule
          name={t('噬能', 'Charge')}
          demo={
            <span className="tl-charge">
              <Icon name="charge" />
              {Array.from({ length: CHARGE_CAP }, (_, i) => (
                <i key={i} className={i < 4 ? 'is-on' : ''} />
              ))}
            </span>
          }
        >
          {t(
            `最多 ${CHARGE_CAP} 点，留到下回合。打出破绽＋${BREAK_CHARGE}，有的牌一口气用光`,
            `Holds up to ${CHARGE_CAP} and stays between turns. A Break gives +${BREAK_CHARGE}. Some cards use it all at once`,
          )}
        </Rule>
      )}
      {skills.includes('blood') && (
        <Rule name={t('吸血', 'Drain')} demo={<Card id="fang" size="s" tabIndex={-1} />}>
          {t(
            '真的伤到敌人才回复，被护盾挡下就没有。付完生命会倒下的牌打不出',
            "Heals only if the hit gets past Shield. You can't play a card whose HP cost would finish you",
          )}
        </Rule>
      )}
      {skills.includes('burn') && (
        <Rule
          name={t('灼烧', 'Burn')}
          demo={
            <b className="tl-status is-flame">
              <Icon name="flame" />3
            </b>
          }
        >
          {t(
            '敌人每次行动前先受这么多伤害，再减 1',
            'The enemy takes this much before each move, then it drops by 1',
          )}
        </Rule>
      )}
      {skills.includes('seal') && (
        <Rule name={t('符印', 'Seal')} demo={<Lane foe={3} seal={3} />}>
          {t(
            '时间走到那一格就触发，赶上敌人出手时伤害翻倍',
            'Triggers when time reaches its step. ×2 damage if an enemy acts on it',
          )}
        </Rule>
      )}
      {skills.includes('delay') && (
        <Rule name={t('推迟', 'Delay')} demo={<Lane foe={2} moved={4} />}>
          {t(
            `推出时间轴就取消，每回合最多 ${DELAY_LIMIT} 格`,
            `Pushed off the timeline, a move is canceled. Up to ${DELAY_LIMIT} steps a turn`,
          )}
        </Rule>
      )}
      <Rule
        name={t('迅', 'Q')}
        demo={
          <span className="tl-token is-attack">
            <span>
              <Icon name="sword" />
              <sup>{t('迅', 'Q')}</sup>
            </span>
          </span>
        }
      >
        {t('同一格里比你的牌先出手', 'Acts before your card on the same step')}
      </Rule>
      <Rule name={t('回合结束', 'Turn end')} demo={<Icon name="keep" size={24} />}>
        {t(
          `留 ${KEEP_LIMIT} 张，再抽 ${HAND_SIZE} 张，羁绊＋1`,
          `Keep ${KEEP_LIMIT} card, draw ${HAND_SIZE}, +1 Bond`,
        )}
      </Rule>
      <Rule name={t('牌组', 'Deck')} demo={<Card id="claw+" size="s" tabIndex={-1} />}>
        {t(
          `新牌加进来，重复的牌升级，营地能移除一张。羁绊最多带 ${BOND_CARRY} 格到下一场`,
          `New cards join it and copies upgrade. Camps can remove one. Up to ${BOND_CARRY} Bond carries into the next fight`,
        )}
      </Rule>
    </ul>
  );
}
