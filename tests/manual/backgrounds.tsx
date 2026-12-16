// 使用实际战斗组件，测试进度仅在内存中，不读取或写入玩家存档。
import { useCallback, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CHAPTERS } from '../../src/game/data';
import { beginBattle } from '../../src/game/battle';
import { emptySave, makeRun, reduceGame } from '../../src/game/engine';
import type { Action } from '../../src/game/types';
import { useBattleQueue } from '../../src/hooks/useBattleQueue';
import { BattleScreen } from '../../src/screens/BattleScreen';
import '../../src/styles/index.css';

const enemies = ['hagurumon', 'beelzebumon', 'andromon', 'devidramon', 'core'];
function BattlePreview({ chapter, count }: { chapter: number; count: number }) {
  const [save, setSave] = useState(() => {
    const state = emptySave();
    const run = makeRun('guilmon', 42, false);
    run.row = chapter * run.chapterRows;
    run.blessing = 'guard';
    const node = {
      ...run.nodes[run.row][0],
      enemies: Array.from({ length: count }, () => enemies[chapter]),
    };
    run.currentNode = node;
    beginBattle(run, node);
    state.run = run;
    state.settings.reducedMotion = true;
    return state;
  });
  const send = useCallback(
    (action: Action) => setSave((current) => reduceGame(current, action)),
    [],
  );
  const queue = useBattleQueue(save, send, send);
  const run = save.run!;
  return run.screen === 'battle' && run.battle ? (
    <BattleScreen
      run={run}
      battle={run.battle}
      theme={CHAPTERS[chapter].theme}
      motion={queue.motion}
      battleBusy={queue.battleBusy}
      queueAction={queue.queueAction}
      send={send}
      openDeck={() => {}}
      onHelp={() => {}}
    />
  ) : (
    <p>战斗已结束，切换场景可重新验收。</p>
  );
}

function Preview() {
  const [chapter, setChapter] = useState(0);
  const [count, setCount] = useState(1);
  return (
    <main style={{ maxWidth: 750, margin: '0 auto' }}>
      <div className="deck-filters" style={{ padding: 12 }}>
        <select
          aria-label="章节背景"
          value={chapter}
          onChange={(event) => setChapter(Number(event.target.value))}
        >
          {CHAPTERS.map((item, index) => (
            <option key={item.theme} value={index}>
              第{index + 1}章 · {item.name}
            </option>
          ))}
        </select>
        <select
          aria-label="敌人数量"
          value={count}
          onChange={(event) => setCount(Number(event.target.value))}
        >
          {[1, 2, 3].map((value) => (
            <option key={value} value={value}>
              {value} 位敌人
            </option>
          ))}
        </select>
      </div>
      <BattlePreview key={`${chapter}-${count}`} chapter={chapter} count={count} />
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<Preview />);
