import type { ReactNode } from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';

type Props = {
  title: string;
  icon: LucideIcon;
  children: ReactNode;
  expanded?: boolean;
};

export default function GameSection({ title, icon: Icon, children, expanded }: Props) {
  return (
    <details className="game-section" open={expanded}
      onToggle={event => {
        const section = event.currentTarget;
        if (!section.open) section.querySelector('video')?.pause();
      }}>
      <summary><Icon size={19} aria-hidden="true"/>{title}<ChevronDown size={18} aria-hidden="true"/></summary>
      <div>{children}</div>
    </details>
  );
}
