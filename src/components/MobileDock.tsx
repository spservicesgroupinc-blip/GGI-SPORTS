import { useRef, useState, type TouchEvent } from 'react';
import {
  ArrowUpRight, CalendarDays, ChevronRight, Gamepad2, House, LayoutGrid,
  MessagesSquare, Send, Target, Users, UserSquare, X,
} from 'lucide-react';
import { gasAuth } from '../services/gasService';
import { FooterMark, MemberAvatar } from './ClubUI';
import './mobileDock.css';

const home = { view: 'dashboard', label: 'Home', icon: House } as const;
const events = { view: 'calendar', label: 'Events', icon: CalendarDays } as const;
const play = { view: 'penalty', label: 'Play', icon: Gamepad2 } as const;
const inbox = { view: 'inbox', label: 'Inbox', icon: MessagesSquare } as const;
const menu = { view: 'menu', label: 'Menu', icon: LayoutGrid } as const;
const dock = [home, events, menu, play, inbox];
export const destinations = [
  home, events, play, { view: 'soccer', label: 'Train', icon: Target },
  inbox, { view: 'profile', label: 'Profile', icon: UserSquare },
] as const;

export type Destination = typeof destinations[number]['view'];
type Props = {
  current: Destination;
  openGame:(game:'rush'|'wars')=>void;
  badges: Partial<Record<Destination | 'chat' | 'dms', number>>;
  navigate: (tab: Destination, thread?: 'chat' | 'dms') => void;
};

function Count({ value = 0 }: { value?: number }) {
  return value > 0 ? <span className="dock-count">{value > 99 ? '99+' : value}</span> : null;
}

export default function MobileDock({ current, badges, navigate, openGame }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const launch = useRef<HTMLButtonElement>(null);
  const start = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const active = open || current === 'soccer' || current === 'profile' ? 'menu' : current;
  const selected = dock.findIndex(t => t.view === active);

  function expand() {
    launch.current?.focus({ preventScroll: true });
    dialog.current?.showModal();
    setOpen(true);
  }

  function choose(tab: Destination, thread?: 'chat' | 'dms') {
    dialog.current?.close();
    navigate(tab, thread);
  }

  function begin(e: TouchEvent) {
    start.current = e.touches.length === 1 ? e.touches[0].clientY : null;
  }
  function drag(e: TouchEvent) {
    const sheet = dialog.current;
    if (!sheet || start.current === null) return;
    const dy = Math.max(0, e.touches[0].clientY - start.current);
    sheet.style.setProperty('--pull', dy + 'px');
    sheet.dataset.dragging = 'true';
  }
  function reset() {
    start.current = null;
    dialog.current?.style.removeProperty('--pull');
    if (dialog.current) delete dialog.current.dataset.dragging;
  }
  function finish(e: TouchEvent) {
    if (start.current === null) return;
    const dy = e.changedTouches[0].clientY - start.current;
    reset();
    if (!open && dy < -30) expand();
    if (open && dy > 64) dialog.current?.close();
  }

  const shortcuts = [
    home, events,
    { view: 'chat', label: 'Town chat', icon: Users },
    { view: 'dms', label: 'Direct', icon: Send },
  ] as const;

  return <>
    <nav className="club-dock md:hidden" aria-label="Main" onTouchStart={begin} onTouchEnd={finish} onTouchCancel={reset}>
      <div className="dock-rail">
        <span className="dock-marker" aria-hidden style={{ transform: 'translateX(' + selected * 100 + '%)' }} />
        {dock.map(({ view, label, icon: Icon }) => {
          const isMenu = view === 'menu';
          const badge = isMenu ? 0 : badges[view] ?? 0;
          const kind = view === 'penalty' ? 'challenges' : view === 'calendar' ? 'new events' : 'unread messages';
          return <button type="button" key={view} data-tab={view} aria-label={label}
            ref={isMenu ? launch : undefined}
            aria-haspopup={isMenu ? 'dialog' : undefined} aria-expanded={isMenu ? open : undefined}
            aria-description={badge ? badge + ' ' + kind : undefined}
            aria-current={current === view ? 'page' : isMenu && !open && active === 'menu' ? 'location' : undefined}
            onClick={() => isMenu ? expand() : navigate(view)}>
            <span className="dock-symbol" aria-hidden>
              {isMenu ? <span className="dock-tiles"><i/><i/><i/><i/></span> :
                <Icon size={view === 'penalty' ? 28 : 24} strokeWidth={active === view ? 2.5 : 2}/>}
              <Count value={badge}/>
            </span>
            <span className="dock-name">{label}</span>
          </button>;
        })}
      </div>
    </nav>

    <dialog ref={dialog} aria-label="Club menu" className="club-sheet"
      onClose={() => { reset(); setOpen(false); }} onClick={e => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}>
      <div className="sheet-panel">
        <div className="sheet-head" onTouchStart={begin} onTouchMove={drag} onTouchEnd={finish} onTouchCancel={reset}>
          <button type="button" className="sheet-profile" onClick={() => choose('profile')}>
            <MemberAvatar name={gasAuth.getFullName()} src={gasAuth.getAvatarUrl()}/>
            <span><strong>{gasAuth.getFullName()}</strong>View profile <ChevronRight size={14}/></span>
          </button>
          <button type="button" className="sheet-close" aria-label="Close menu" onClick={() => dialog.current?.close()}><X/></button>
        </div>
        <div className="sheet-content">
          <div className="sheet-posters">
            <button type="button" className="sheet-poster" onClick={() => choose('soccer')}>
              <img src="/training/pitch.webp" alt=""/>
              <ArrowUpRight/>
              <span>Soccer<br/><em>Training</em></span>
            </button>
            <button type="button" className="sheet-poster" onClick={() => {dialog.current?.close();openGame('wars');}}>
              <img src="/penalty/cover.webp" alt=""/>
              <ArrowUpRight/>
              <Count value={badges.penalty}/>
              <span>Penalty<br/><em>Wars</em></span>
            </button>
          </div>
          <button className="sheet-rush" onClick={()=>{dialog.current?.close();openGame('rush');}}>
            Dribble Rush <ArrowUpRight/>
          </button>
          <div className="sheet-links">
            {shortcuts.map(({ view, label, icon: Icon }) =>
              <button type="button" key={view}
                onClick={() => view === 'dms' || view === 'chat' ? choose('inbox', view) : choose(view)}>
                <Icon size={21}/>{label}<Count value={badges[view]}/>
              </button>
            )}
          </div>
          <FooterMark/>
        </div>
      </div>
    </dialog>
  </>;
}
