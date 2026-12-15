import type { ReactNode } from 'react';
import { ArrowRight, ArrowUpRight, CalendarDays } from 'lucide-react';
import { gasAuth } from '../services/gasService';
import { ClubMark, EventTicket, MemberAvatar, type ClubEvent } from './ClubUI';

interface DashboardProps {
  onPlay: () => void;
  invites: number;
  events: ClubEvent[];
  isLoading: boolean;
  townPicker: ReactNode;
  onViewEvents: (id?: string) => void;
  onTrain: () => void;
  onChat: () => void;
  onProfile: () => void;
}

export default function Dashboard({ events, isLoading, townPicker, onViewEvents, onChat, onTrain, onProfile, onPlay, invites }: DashboardProps) {
  const fullName = gasAuth.getFullName();
  const firstName = fullName.trim().split(/\s+/)[0];
  const today = new Date().setHours(0, 0, 0, 0);
  const upcoming = events.filter(e => Date.parse(e.date) >= today)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const registered = upcoming.filter(e => e.attendees?.includes(fullName));
  const schedule = (registered.length ? registered : upcoming).slice(0, 2);

  return (
    <div className="club-page">
      <header className="club-bar">
        <ClubMark />
        <div className="ml-auto md:hidden">{townPicker}</div>
        <button type="button" onClick={onProfile} aria-label="View profile" className="press">
          <MemberAvatar name={fullName} src={gasAuth.getAvatarUrl()} />
        </button>
      </header>
      <div className="club-scroll">
        <section className="club-art home-poster animate-fade-in">
          <img alt="" src="/club/celebrate.webp" fetchPriority="high" />
          <p className="club-label truncate">Hey, {firstName}!</p>
          <h1 className="club-display">Let's<br /><em>play.</em></h1>
          <button className="club-action press" onClick={() => onViewEvents()}>
            Find events <ArrowRight size={17} />
          </button>
        </section>
        <button className="pw-entry press" onClick={onPlay}>
          <span className="club-display">Penalty <em>Wars</em></span>
          <strong>{invites ? invites+' waiting' : 'Play'} <ArrowRight size={16}/></strong>
        </button>
        <dl className="club-stats">
          {[
            ['Registered', registered.length],
            ['Upcoming', upcoming.length],
            ['Towns', gasAuth.getTowns().length],
          ].map(([label, count]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{isLoading ? '–' : count}</dd>
            </div>
          ))}
        </dl>
        <section>
          <div className="club-row">
            <h2 className="club-display">{registered.length ? 'Your schedule' : 'Coming up'}</h2>
            <button type="button" className="club-link press" onClick={() => onViewEvents()}>
              All events <ArrowUpRight size={17} />
            </button>
          </div>
          {isLoading ? <div className="skeleton h-28 rounded-2xl" /> :
            schedule.length ? (
              <div className="grid gap-3">
                {schedule.map(event => <EventTicket key={event.id} event={event} myName={fullName}
                  onOpen={onViewEvents} compact />)}
              </div>
            ) : (
              <button className="schedule-empty press" onClick={() => onViewEvents()}>
                <CalendarDays size={26} />
                <span><strong>No upcoming events</strong>Open the board to schedule one.</span>
                <ArrowUpRight size={18} />
              </button>
            )}
        </section>
        <div className="club-shortcuts">
          <button onClick={onTrain} className="club-art press">
            <img src="/training/pitch.webp" alt="" />
            <ArrowUpRight size={19} /><span className="club-display">Train</span>
          </button>
          <button onClick={onChat} className="club-art press">
            <img src="/club/team.webp" alt="" />
            <ArrowUpRight size={19} /><span className="club-display">Town chat</span>
          </button>
        </div>
      </div>
    </div>
  );
}
