import { ArrowRight, Heart, Tent } from 'lucide-react';
import type { Action, Run } from '../game/types';
import { Sprite } from '../components/common/Sprite';

export function RestScreen({ run, send }: { run: Run; send: (action: Action) => void }) {
  const r = run;
  return (
    <div className="choice-screen camp-screen">
      <Tent className="large-icon" />
      <span className="eyebrow">A NIGHT UNDER THE LIGHT</span>
      <h1>进化之光下，休息一晚。</h1>
      <p>你们已抵达最终形态。光不再催促改变，只是安静地陪伴。</p>
      <Sprite id={r.form} size={200} />
      <div className="option-list">
        <button className="option" onClick={() => send({ type: 'rest' })}>
          <Heart />
          <span>
            <strong>休息一晚</strong>
            <small>
              回复 {Math.ceil(r.maxHp * 0.15)} 生命 · 当前 {r.hp}/{r.maxHp}
            </small>
          </span>
          <ArrowRight />
        </button>
      </div>
    </div>
  );
}
