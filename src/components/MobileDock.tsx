import { CalendarDays, Gamepad2, House, MessagesSquare, Target, UserSquare } from 'lucide-react';
import './mobileDock.css';

const tabs = [
  { view: 'dashboard', label: 'Home', icon: House },
  { view: 'calendar', label: 'Events', icon: CalendarDays },
  { view: 'penalty', label: 'Games', icon: Gamepad2 },
  { view: 'soccer', label: 'Train', icon: Target },
  { view: 'inbox', label: 'Inbox', icon: MessagesSquare },
] as const;

export const destinations = [...tabs, { view: 'profile', label: 'Profile', icon: UserSquare }] as const;
export type Destination = typeof destinations[number]['view'];

type Props = {
  current: Destination;
  badges: Partial<Record<Destination, number>>;
  navigate: (tab: Destination) => void;
};

export default function MobileDock({ current, badges, navigate }: Props) {
  const active = current === 'profile' ? 'dashboard' : current;
  return (
    <nav className="club-dock md:hidden" aria-label="Main">
      <div className="dock-rail">
        {tabs.map(({ view, label, icon: Icon }) => {
          const count = badges[view] ?? 0;
          const kind = view === 'penalty' ? 'challenges' : view === 'calendar' ? 'new events' : 'unread messages';
          return (
            <button key={view} type="button" data-tab={view}
              aria-label={label} aria-description={count ? count + ' ' + kind : undefined}
              aria-current={current === view ? 'page' : active === view ? 'location' : undefined}
              onClick={() => navigate(view)}>
              <span className="dock-symbol" aria-hidden="true">
                <Icon size={view === 'penalty' ? 27 : 23} strokeWidth={active === view ? 2.5 : 2}/>
                {count > 0 && <span className="dock-count">{count > 99 ? '99+' : count}</span>}
              </span>
              {label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
