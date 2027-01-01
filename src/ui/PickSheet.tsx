// 从牌组里挑一张：要换牌或升级时才升起来，平时不占地方。
import { useState } from 'react';
import { CardText, DeckGrid } from './Card';
import { Note } from './Note';
import { Sheet } from './Sheet';

export function PickSheet({
  title,
  deck,
  tag,
  action,
  upgrade,
  onPick,
  onClose,
}: {
  title: string;
  /** 能挑的牌。 */
  deck: string[];
  tag?: string;
  /** 按钮上的字。 */
  action: string;
  /** 挑的是升级哪一张：写明从几变成几。 */
  upgrade?: boolean;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <Sheet title={title} onClose={onClose}>
      <Note>
        {picked &&
          (upgrade ? <CardText id={`${picked}+`} from={picked} /> : <CardText id={picked} />)}
      </Note>
      <DeckGrid deck={deck} selected={picked} tag={tag} upgrade={upgrade} onPick={setPicked} />
      <button
        type="button"
        className="tl-button is-main"
        disabled={!picked}
        onClick={() => picked && onPick(picked)}
      >
        {action}
      </button>
    </Sheet>
  );
}
