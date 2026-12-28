// 从底部升起的窗口，点遮罩、右上角或 Esc 关闭。
import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { Icon } from './icons';

export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="tl-sheet-backdrop" onClick={onClose}>
      <div
        className="tl-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <header>
          <strong>{title}</strong>
          <button type="button" className="tl-tool" onClick={onClose}>
            <Icon name="close" size={16} label="关闭" />
          </button>
        </header>
        <div className="tl-sheet-body">{children}</div>
      </div>
    </div>
  );
}
