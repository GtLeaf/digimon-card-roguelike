// 画面顶端的一行：菜单、牌组。中间在战斗中让给敌人的血条，在地图上写地名。
import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { BadgeRow } from './Badges';
import { Icon } from './icons';
import { t } from '../lang';

/** 牌组现在有几张，写在牌组按钮的角上。 */
export const DeckSize = createContext(0);

export function TopBar({
  onOpen,
  children,
}: {
  onOpen: (sheet: 'menu' | 'deck') => void;
  children?: ReactNode;
}) {
  const size = useContext(DeckSize);
  return (
    <div className="tl-top">
      <button type="button" className="tl-tool" onClick={() => onOpen('menu')}>
        <Icon name="menu" size={18} label={t('菜单', 'Menu')} />
      </button>
      {children}
      <button type="button" className="tl-tool" onClick={() => onOpen('deck')}>
        <Icon name="deck" size={18} label={t('牌组', 'Deck')} />
        <small>{size}</small>
      </button>
      <BadgeRow />
    </div>
  );
}
