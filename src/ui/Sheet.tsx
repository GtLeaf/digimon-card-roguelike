// 从底部升起的窗口，点遮罩、右上角或 Esc 关闭。page 时占满整页，图鉴和进化图用。
import { useEffect } from 'react';
import type { ReactNode } from 'react';
import type { PartnerId } from '../game/types';
import { Icon } from './icons';
import { t } from '../lang';

export function Sheet({
  title,
  aside,
  head,
  page = false,
  partner,
  covered = false,
  onClose,
  children,
}: {
  title: string;
  /** 标题旁边的小字。 */
  aside?: string;
  /** 摆在标题的位置，例如页签。 */
  head?: ReactNode;
  page?: boolean;
  /** 换成这位搭档的配色，不给就跟着外面。 */
  partner?: PartnerId;
  /** 上面又盖了一页：先轮到那一页关。 */
  covered?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && !covered && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [covered, onClose]);
  return (
    // 窗口里的点击也会传上来，只认遮罩自己的；不能半路拦下，按钮的轻响要在最外层才听得到。
    <div
      className="tl-sheet-backdrop"
      data-partner={partner}
      inert={covered}
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        className={`tl-sheet${page ? ' is-page' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header>
          {head ?? (
            <span>
              <strong>{title}</strong>
              {aside && <small>{aside}</small>}
            </span>
          )}
          <button type="button" className="tl-tool" onClick={onClose}>
            <Icon name="close" size={16} label={t('关闭', 'Close')} />
          </button>
        </header>
        <div className="tl-sheet-body">{children}</div>
      </div>
    </div>
  );
}

/** 整页只看一张时的底栏：左右翻到前后一张，中间还能放一个按钮。 */
export function Turner({
  onTurn,
  children,
}: {
  onTurn: (by: number) => void;
  children?: ReactNode;
}) {
  return (
    <footer className="tl-turner">
      <button type="button" className="tl-button" onClick={() => onTurn(-1)}>
        <Icon name="next" size={16} label={t('往前翻', 'Previous')} />
      </button>
      {children}
      <button type="button" className="tl-button" onClick={() => onTurn(1)}>
        <Icon name="next" size={16} label={t('往后翻', 'Next')} />
      </button>
    </footer>
  );
}
