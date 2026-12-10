import { Calendar as CalendarIcon, MapPin, Users, Ticket, Sparkles, ChevronRight } from 'lucide-react';
import { gasAuth } from '../services/gasService';

interface DashboardProps {
  events: any[];
  isLoading: boolean;
  onViewEvents: () => void;
}

function dayParts(dateStr: string) {
  const d = new Date(dateStr);
  return {
    day: d.toLocaleDateString(undefined, { day: 'numeric' }),
    month: d.toLocaleDateString(undefined, { month: 'short' }).toUpperCase(),
  };
}

const STAGGER = ['', '', 'animate-delay-100', 'animate-delay-200', 'animate-delay-300'];

export default function Dashboard({ events, isLoading, onViewEvents }: DashboardProps) {
  const fullName = gasAuth.getFullName();
  const towns = gasAuth.getTowns();
  const activeTown = gasAuth.getActiveTown();
  const firstName = fullName.split(' ')[0];

  const myEvents = events.filter(e => e.attendees?.includes(fullName));

  const upcomingEvents = myEvents
    .filter(e => new Date(e.date) >= new Date(new Date().setHours(0,0,0,0)))
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .slice(0, 3);

  const stats = [
    { icon: Ticket, value: myEvents.length, label: 'Registered' },
    { icon: CalendarIcon, value: events.length, label: 'Live events' },
    { icon: MapPin, value: towns.length, label: 'Towns' },
  ];

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      <header className="pt-safe pb-3 px-4 md:px-8 sticky top-0 z-10 shrink-0 bg-canvas/80 backdrop-blur-md">
        <div className="flex items-center gap-2 text-brand-text">
          <Sparkles className="w-4 h-4" />
          <span className="text-xs font-bold uppercase tracking-[0.18em]">{activeTown} Club</span>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 md:px-8 pb-28 md:pb-10">
        <div className="max-w-4xl mx-auto space-y-8">

          {/* Hero — one warm wash instead of a grid of boxes */}
          <section
            className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-brand-100 via-brand-50 to-surface px-6 py-8 md:px-10 md:py-12 animate-pop-in"
          >
            {/* floating deco icons — playful, decorative only */}
            <CalendarIcon className="absolute -right-4 -top-5 w-28 h-28 text-brand-300/25 rotate-12 pointer-events-none hidden sm:block animate-float" />
            <MapPin className="absolute right-16 bottom-3 w-12 h-12 text-brand-300/30 -rotate-12 pointer-events-none hidden sm:block animate-float animate-delay-400" />

            <h1 className="text-3xl md:text-5xl font-extrabold text-ink tracking-tight leading-[1.08]">
              Hey {firstName},<br />
              <span className="text-brand-text">let's play.</span>
            </h1>
            <p className="text-body-text mt-3 text-base md:text-lg max-w-md">
              Everything happening in your club — games, practices, and the crew showing up.
            </p>

            {/* Stats as inline pills, not boxes */}
            <div className="flex flex-wrap gap-2.5 mt-7">
              {isLoading
                ? [0, 1, 2].map(i => <div key={i} className="skeleton h-11 w-32 rounded-full" />)
                : stats.map(({ icon: Icon, value, label }, i) => (
                    <div
                      key={label}
                      className={`flex items-center gap-2.5 h-11 pl-3 pr-4 rounded-full bg-surface/80 backdrop-blur-sm shadow-soft animate-pop-in ${STAGGER[i + 1]}`}
                    >
                      <span className="w-7 h-7 rounded-full bg-brand-100 text-brand-text flex items-center justify-center">
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                      <span className="text-lg font-extrabold text-ink tabular leading-none">{value}</span>
                      <span className="text-xs font-semibold text-muted">{label}</span>
                    </div>
                  ))}
            </div>
          </section>

          {/* Upcoming */}
          <section className="animate-rise-in animate-delay-200">
            <div className="flex items-center justify-between mb-4 px-1">
              <h2 className="text-xl md:text-2xl font-extrabold text-ink tracking-tight">Your next games</h2>
              <button
                onClick={onViewEvents}
                className="press min-h-[44px] px-4 rounded-full bg-brand-700 text-white text-sm font-bold shadow-brand hover:bg-brand-600 flex items-center gap-1.5"
              >
                All events <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {isLoading ? (
              <div className="space-y-3">
                {[0, 1].map(i => (
                  <div key={i} className="flex items-center gap-4 py-3 px-1">
                    <div className="skeleton w-16 h-16 rounded-2xl" />
                    <div className="flex-1 space-y-2">
                      <div className="skeleton h-5 w-2/3" />
                      <div className="skeleton h-4 w-1/3" />
                    </div>
                  </div>
                ))}
              </div>
            ) : upcomingEvents.length > 0 ? (
              <ul className="space-y-2.5">
                {upcomingEvents.map((event, i) => {
                  const dp = dayParts(event.date);
                  return (
                    <li key={event.id} className={`animate-rise-in ${STAGGER[i + 1]}`}>
                      <button
                        onClick={onViewEvents}
                        className="press w-full flex items-center gap-4 text-left rounded-3xl bg-surface/85 hover:bg-surface shadow-soft hover:shadow-float px-4 py-4 md:px-6 md:py-5"
                      >
                        {/* Date badge — the fun part */}
                        <div className="w-14 h-14 md:w-16 md:h-16 shrink-0 rounded-2xl bg-brand-100 text-brand-text flex flex-col items-center justify-center rotate-[-3deg] group-hover:rotate-0">
                          <span className="text-[10px] font-extrabold tracking-widest leading-none">{dp.month}</span>
                          <span className="text-xl md:text-2xl font-extrabold leading-none mt-0.5 tabular">{dp.day}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="font-bold text-ink text-base md:text-lg leading-tight truncate">{event.title}</h3>
                          <div className="flex items-center gap-x-3 mt-1.5 text-sm text-body-text">
                            <span className="flex items-center gap-1.5 tabular">
                              <CalendarIcon className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                              {new Date(event.date).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                            </span>
                            <span className="flex items-center gap-1.5 min-w-0">
                              <MapPin className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                              <span className="truncate">{event.location}</span>
                            </span>
                          </div>
                        </div>
                        <span className="hidden sm:flex items-center gap-1 text-xs font-bold text-success-text bg-success/10 px-3 py-1.5 rounded-full shrink-0">
                          <Users className="w-3.5 h-3.5" /> Going
                        </span>
                        <ChevronRight className="w-5 h-5 text-muted shrink-0" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="text-center py-12 px-6 animate-pop-in">
                <div className="w-20 h-20 mx-auto rounded-full bg-brand-100 flex items-center justify-center animate-float">
                  <Sparkles className="w-9 h-9 text-brand-600" />
                </div>
                <h3 className="text-xl font-bold text-ink mt-6">Nothing on your schedule yet</h3>
                <p className="text-body-text text-base mt-2 max-w-sm mx-auto">Pick a game from the event board and it'll show up right here.</p>
                <button
                  onClick={onViewEvents}
                  className="press mt-7 min-h-[48px] bg-brand-700 hover:bg-brand-600 text-white text-base font-bold px-8 rounded-full shadow-brand"
                >
                  Browse events
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
