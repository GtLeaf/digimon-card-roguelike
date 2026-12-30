// 画面顶端的一行：菜单、旅途进度、牌组。战斗中不需要进度，中间让给敌人的血条。
import type { ReactNode } from 'react';
import { GAUNTLET } from '../game/content';
import { Icon } from './icons';
import type { IconName } from './icons';

/** 六场战斗的进度：打过的打勾，精英与首领有自己的标记。 */
function Journey({ index }: { index: number }) {
  return (
    <span
      className="tl-journey"
      role="img"
      aria-label={`第 ${index + 1} 场，共 ${GAUNTLET.length} 场`}
    >
      {GAUNTLET.map((stage, i) => {
        const icon: IconName | null =
          i === GAUNTLET.length - 1 ? 'skull' : stage.label === '精英' ? 'horns' : null;
        return (
          <i key={stage.label} className={i < index ? 'is-done' : i === index ? 'is-now' : ''}>
            {i < index ? <Icon name="check" size={10} /> : icon && <Icon name={icon} size={10} />}
          </i>
        );
      })}
    </span>
  );
}

export function TopBar({
  index,
  onOpen,
  children,
}: {
  /** 将要打的是第几场；战斗中不写。 */
  index?: number;
  onOpen: (sheet: 'menu' | 'deck') => void;
  children?: ReactNode;
}) {
  return (
    <div className="tl-top">
      <button type="button" className="tl-tool" onClick={() => onOpen('menu')}>
        <Icon name="menu" size={18} label="菜单" />
      </button>
      {index !== undefined && <Journey index={index} />}
      {children}
      <button type="button" className="tl-tool" onClick={() => onOpen('deck')}>
        <Icon name="deck" size={18} label="牌组" />
      </button>
    </div>
  );
}
