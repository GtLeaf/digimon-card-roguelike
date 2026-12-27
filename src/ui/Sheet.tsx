// 从底部升起的弹层，点遮罩、右上角或 Esc 关闭。
import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';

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
          <button type="button" className="tl-icon-button" onClick={onClose}>
            <X size={18} />
            <span className="tl-sr">关闭</span>
          </button>
        </header>
        <div className="tl-sheet-body">{children}</div>
      </div>
    </div>
  );
}
