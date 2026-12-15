import type { ReactNode } from 'react';
import { ArrowRight, CalendarDays } from 'lucide-react';
import { gasAuth } from '../services/gasService';
import { ClubMark, EventTicket, MemberAvatar, type ClubEvent } from './ClubUI';

interface DashboardProps {
  events: ClubEvent[];
  isLoading: boolean;
  townPicker: ReactNode;
  onViewEvents: (id?: string) => void;
  onProfile: () => void;
}

export default function Dashboard({ events, isLoading, townPicker, onViewEvents, onProfile }: DashboardProps) {
  const fullName = gasAuth.getFullName();
  const firstName = fullName.trim().split(/\s+/)[0];
  const today = new Date().setHours(0, 0, 0, 0);
  const upcoming = events.filter(e => Date.parse(e.date) >= today)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const registered = upcoming.filter(e => e.attendees?.includes(fullName));
  const schedule = (registered.length ? registered : upcoming).slice(0, 3);

  return (
    <div className="club-page">
      <header className="club-bar">
        <ClubMark />
        <div className="ml-auto md:hidden">{townPicker}</div>
        <button type="button" onClick={onProfile} aria-label="View profile" className="home-profile press">
          <MemberAvatar name={fullName} src={gasAuth.getAvatarUrl()} />
          <span>Profile</span>
        </button>
      </header>
      <div data-tab-scroll="start" className="club-scroll">
        <section className="club-art home-poster animate-fade-in">
          <img alt="" src="/club/celebrate.webp" fetchPriority="high" />
          <p className="club-label truncate">Hey, {firstName}!</p>
          <h1 className="club-display">Your<br /><em>club.</em></h1>
          <button className="club-action press" onClick={() => onViewEvents()}>
            Browse events <ArrowRight size={17} />
          </button>
        </section>
        <section>
          <div className="club-row">
            <h2 className="club-display">{registered.length ? 'Your schedule' : 'Coming up'}</h2>
            {schedule.length > 0 && <span className="schedule-count">{registered.length || upcoming.length} upcoming</span>}
          </div>
          {isLoading ? <div className="skeleton h-28 rounded-2xl" /> :
            schedule.length ? (
              <div className="grid gap-3">
                {schedule.map(event => <EventTicket key={event.id} event={event} myName={fullName}
                  onOpen={onViewEvents} compact />)}
              </div>
            ) : (
              <div className="schedule-empty">
                <CalendarDays size={26} />
                <span><strong>Your schedule is clear</strong>Games and practices you join will appear here.</span>
              </div>
            )}
        </section>
      </div>
    </div>
  );
}
