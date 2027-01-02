// 游戏根组件：按当前阶段切换页面，并管理存档与菜单、牌组、玩法、设置等弹层。
import { Component, useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { cloneBattle } from './game/battle';
import { ROUTES } from './game/content';
import {
  campRemove,
  campRest,
  campTrain,
  chooseEvent,
  chooseRoute,
  gainOf,
  leaveEvent,
  newSession,
  rescueOf,
  sessionAct,
  takeBadge,
  takeReward,
  stopOf,
  travel,
} from './game/session';
import type { Session } from './game/session';
import type { Action } from './game/types';
import { Worn } from './ui/Badges';
import { BattleView } from './ui/BattleView';
import { CardText, DeckGrid, preloadCards, Wearer } from './ui/Card';
import { castOf, cueOf, strikeCue } from './ui/cues';
import { Evolution } from './ui/Evolution';
import { Gallery } from './ui/Gallery';
import { Help } from './ui/Help';
import { Icon } from './ui/icons';
import { EventPage, MapPage } from './ui/Journey';
import { backToSettings, clearReturn, LanguageSwitch } from './ui/LanguageSwitch';
import { Note } from './ui/Note';
import { OfflinePanel } from './ui/OfflinePanel';
import { BadgePage, CampPage, ResultPage, RewardPage, RoutePage, TitlePage } from './ui/pages';
import type { Frame, Replay } from './ui/replay';
import { face, find, loadSave, meet, storeSave } from './ui/save';
import type { SaveData } from './ui/save';
import { Sheet } from './ui/Sheet';
import { playSound } from './ui/sound';
import { SoundSwitch } from './ui/SoundSwitch';
import { DeckSize } from './ui/TopBar';
import './ui/theme.css';
import './ui/card.css';
import './ui/battle.css';
import './ui/pages.css';
import { t } from './lang';

/** 牌组：点一张看说明；战斗中另外写明牌都在哪里。 */
function Deck({ session: s }: { session: Session }) {
  const [look, setLook] = useState<string | null>(null);
  const b = s.phase === 'battle' ? s.battle : null;
  const pick = (id: string) => setLook(id === look ? null : id);
  return (
    <>
      <Note>
        {look ? (
          <CardText id={look} />
        ) : (
          <>
            <span>{t(`${s.deck.length} 张`, `${s.deck.length} cards`)}</span>
            {b && (
              <span>
                <i>
                  {t('待抽', 'Draw')} {b.draw.length}
                </i>
                <i>
                  {t('手牌', 'Hand')} {b.hand.length}
                </i>
                <i>
                  {t('弃牌', 'Used')} {b.discard.length}
                </i>
                {b.exhausted.length > 0 && (
                  <i>
                    {t('用尽', 'Gone')} {b.exhausted.length}
                  </i>
                )}
              </span>
            )}
          </>
        )}
      </Note>
      <DeckGrid deck={s.deck} selected={look} onPick={pick} />
    </>
  );
}

type SheetName = 'menu' | 'deck' | 'evolution' | 'cards' | 'help' | 'settings';

function Game() {
  const [save, setSave] = useState<SaveData>(loadSave);
  const [sheet, setSheet] = useState<SheetName | null>(() =>
    backToSettings() ? 'settings' : null,
  );
  const [saveFailed, setSaveFailed] = useState(false);
  const [confirmQuit, setConfirmQuit] = useState(false);
  // 上一个战斗行动的经过。只用来播放，不写进存档。
  const [replay, setReplay] = useState<Replay | null>(null);
  // 胜负已分但结尾还在播放：先留在战斗画面。
  const [closing, setClosing] = useState(false);
  useEffect(() => setSaveFailed(!storeSave(save)), [save]);
  useEffect(preloadCards, []);
  useEffect(clearReturn, []);
  const session = save.session;

  const update = (next: Session) => {
    const cleared = next.phase === 'won' && session?.phase !== 'won';
    setSave({
      ...save,
      session: next,
      wins: save.wins + (cleared ? 1 : 0),
      seen: meet(save.seen, next),
      found: find(save.found, next),
      bosses: face(save.bosses, next),
    });
  };
  const mutate = (change: (s: Session) => void) => {
    if (!session) return;
    const next = structuredClone(session);
    change(next);
    setReplay(null);
    update(next);
  };
  const act = (action: Action) => {
    if (!session?.battle) return;
    const next = structuredClone(session);
    const frames: Frame[] = [];
    const strike = strikeCue(session.battle, action);
    const done = sessionAct(next, action, (event, now) => {
      const battle = cloneBattle(now);
      frames.push({ event, battle, cue: cueOf(event, battle, strike) });
    });
    if (!done) return;
    setReplay((last) => ({
      id: (last?.id ?? 0) + 1,
      action,
      before: session.battle!,
      frames,
      cast: castOf(session.battle!, action, frames),
    }));
    setClosing(next.phase !== 'battle');
    update(next);
  };
  const finish = useCallback(() => {
    setClosing(false);
    setReplay(null);
  }, []);
  const start = () => {
    setSheet(null);
    finish();
    const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
    const next = newSession(seed, save.partner);
    setSave({ ...save, session: next, runs: save.runs + 1, found: find(save.found, next) });
  };
  const toTitle = () => {
    finish();
    setSave({ ...save, session: null });
    setSheet(null);
  };
  const open = (name: SheetName | null) => {
    setConfirmQuit(false);
    setSheet(name);
  };

  let screen: ReactNode;
  if (!session)
    screen = (
      <TitlePage
        save={save}
        onPartner={(partner) => {
          if (partner !== save.partner) playSound('partner');
          setSave({ ...save, partner });
        }}
        onStart={start}
        onOpen={open}
      />
    );
  else if (session.battle && (session.phase === 'battle' || closing))
    screen = (
      <BattleView
        key={session.index}
        battle={session.battle}
        stageIndex={session.index}
        boss={stopOf(session).kind === 'boss'}
        rescue={rescueOf(session)}
        // 刚打完、结尾还在播放时，这一场已经记进去了。
        records={session.phase === 'battle' ? session.records : session.records.slice(0, -1)}
        replay={replay}
        learning={session.index === 0 && save.wins === 0 && save.runs <= 1}
        onAction={act}
        onOpen={open}
        onFinish={finish}
      />
    );
  else if (session.phase === 'map')
    screen = (
      <MapPage
        key={session.index}
        session={session}
        bosses={save.bosses}
        onTravel={(col) => {
          playSound('partner');
          mutate((s) => void travel(s, col));
        }}
        onOpen={open}
      />
    );
  else if (session.phase === 'event')
    screen = (
      <EventPage
        key={session.index}
        session={session}
        onChoose={(index, card) => {
          const next = structuredClone(session);
          chooseEvent(next, index, card);
          if (next.deck.length > session.deck.length) playSound('gain');
          else if (card) playSound(next.deck.length < session.deck.length ? 'discard' : 'upgrade');
          else if (next.hp < session.hp) playSound('hurt');
          else if (next.hp > session.hp) playSound('heal');
          else playSound('tap');
          mutate((s) => void chooseEvent(s, index, card));
        }}
        onLeave={() => {
          playSound('tap');
          mutate((s) => void leaveEvent(s));
        }}
        onOpen={open}
      />
    );
  else if (session.phase === 'badge')
    screen = (
      <BadgePage
        session={session}
        onTake={(id) => {
          playSound('gain');
          mutate((s) => void takeBadge(s, id));
        }}
        onOpen={open}
      />
    );
  else if (session.phase === 'reward')
    screen = (
      <RewardPage
        session={session}
        onTake={(id) => {
          if (id) playSound(gainOf(session.deck, id).kind === 'new' ? 'gain' : 'upgrade');
          mutate((s) => void takeReward(s, id));
        }}
        onOpen={open}
      />
    );
  else if (session.phase === 'route')
    screen = (
      <RoutePage
        session={session}
        found={save.found}
        onChoose={(id) => {
          playSound('route');
          mutate((s) => void chooseRoute(s, id));
        }}
        onOpen={open}
      />
    );
  else if (session.phase === 'camp')
    screen = (
      <CampPage
        session={session}
        onRest={() => {
          playSound('heal');
          mutate((s) => void campRest(s));
        }}
        onTrain={(id) => {
          playSound('upgrade');
          mutate((s) => void campTrain(s, id));
        }}
        onRemove={(id) => {
          playSound('discard');
          mutate((s) => void campRemove(s, id));
        }}
        onOpen={open}
      />
    );
  else screen = <ResultPage session={session} onStart={start} onTitle={toTitle} />;

  const partner = session?.partner ?? save.partner;
  return (
    <Wearer value={{ partner, route: session?.route ?? null, found: save.found }}>
      <div className="tl-app" data-partner={partner}>
        {saveFailed && (
          <p className="tl-warning" role="alert">
            {t('进度无法保存到本机', "Progress can't be saved on this device")}
          </p>
        )}
        <Worn.Provider
          value={{
            badges: session?.badges ?? [],
            spent: session && !(session.battle?.hope ?? session.hope) ? ['hope'] : [],
          }}
        >
          <DeckSize.Provider value={session?.deck.length ?? 0}>{screen}</DeckSize.Provider>
        </Worn.Provider>
        {sheet === 'evolution' && (
          <Evolution
            partner={partner}
            session={session}
            seen={save.seen}
            found={save.found}
            onClose={() => open(null)}
          />
        )}
        {sheet === 'cards' && (
          <Gallery
            seen={save.seen}
            pool={session?.route ? ROUTES[session.route].abilities[0] : undefined}
            onClose={() => open(null)}
          />
        )}
        {sheet === 'help' && (
          <Sheet title={t('玩法', 'Help')} onClose={() => open(null)}>
            <Help partner={partner} />
          </Sheet>
        )}
        {sheet === 'settings' && (
          <Sheet title={t('设置', 'Settings')} onClose={() => open(null)}>
            <LanguageSwitch />
            <SoundSwitch />
            <OfflinePanel />
          </Sheet>
        )}
        {sheet === 'deck' && session && (
          <Sheet title={t('牌组', 'Deck')} onClose={() => open(null)}>
            <Deck session={session} />
          </Sheet>
        )}
        {sheet === 'menu' && (
          <Sheet title={t('菜单', 'Menu')} onClose={() => open(null)}>
            <button type="button" className="tl-button" onClick={() => open('evolution')}>
              <Icon name="spark" size={16} /> {t('进化', 'Evolve')}
            </button>
            <button type="button" className="tl-button" onClick={() => open('cards')}>
              <Icon name="book" size={16} /> {t('图鉴', 'Cards')}
            </button>
            <button type="button" className="tl-button" onClick={() => open('help')}>
              <Icon name="help" size={16} /> {t('玩法', 'Help')}
            </button>
            <button type="button" className="tl-button" onClick={() => open('settings')}>
              <Icon name="gear" size={16} /> {t('设置', 'Settings')}
            </button>
            <button
              type="button"
              className={`tl-button ${confirmQuit ? 'is-danger' : 'is-quiet'}`}
              onClick={() => (confirmQuit ? toTitle() : setConfirmQuit(true))}
            >
              {confirmQuit ? t('确认放弃', 'Yes, give up') : t('放弃本局', 'Give up this run')}
            </button>
          </Sheet>
        )}
      </div>
    </Wearer>
  );
}

/** 存档与新版本规则对不上导致界面出错时，给玩家一条不必清浏览器数据的退路。 */
class Recover extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="tl-app">
        <div className="tl-page tl-recover">
          <h1>{t('这一局与当前版本不兼容', "This run doesn't work with this version")}</h1>
          <button
            type="button"
            className="tl-button is-main"
            onClick={() => {
              storeSave({ ...loadSave(), session: null });
              this.setState({ failed: false });
            }}
          >
            {t('回到标题', 'Back to title')}
          </button>
        </div>
      </div>
    );
  }
}

export default function App() {
  return (
    <Recover>
      <Game />
    </Recover>
  );
}
