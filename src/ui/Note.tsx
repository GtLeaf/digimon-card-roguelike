// 说明文字：直接写在机身上，不画框。平时空着，点了牌、敌人或行动才写，一次只说一件事。
import type { ReactNode } from 'react';

export function Note({
  tone,
  children,
}: {
  /** tip 是请玩家做什么，bad 是现在做不到，title 是页面上的一句大字。 */
  tone?: 'tip' | 'bad' | 'title';
  children?: ReactNode;
}) {
  return (
    <p className={`tl-note${tone ? ` is-${tone}` : ''}`} aria-live="polite">
      {children}
    </p>
  );
}
