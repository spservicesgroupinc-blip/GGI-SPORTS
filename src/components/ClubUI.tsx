import { useState } from 'react';
import { Check, ChevronRight, Clock, MapPin } from 'lucide-react';
import { logoPaths, logoSlant } from '../clubLogo';

export function ClubLogo({ className = '' }: { className?: string }) {
  return (
    <svg className={'ggi-logo ' + className} viewBox="0 0 152 58" width="76" height="29" aria-hidden="true">
      <g transform={logoSlant}>
        {logoPaths.map(({ x, color, path }) =>
          <path key={x} transform={`translate(${x} 0)`} fill={color} d={path} />
        )}
      </g>
    </svg>
  );
}

export function FooterMark() {
  return <ClubLogo className="footer-mark" />;
}

export function ClubMark() {
  return (
    <span className="club-mark" role="img" aria-label="GGI Youth Sports">
      <ClubLogo /><span>Youth<br />Sports</span>
    </span>
  );
}

export function MemberAvatar({ name, src }: { name: string; src?: string }) {
  const [failed, setFailed] = useState('');
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('');
  return (
    <span className="club-avatar" aria-hidden="true">
      {src && src !== failed ? (
        <img src={src} alt="" referrerPolicy="no-referrer" onError={() => setFailed(src)} />
      ) : initials || 'G'}
    </span>
  );
}

export interface ClubEvent {
  id: string;
  title: string;
  date: string;
  location: string;
  capacity: number;
  currentRegistrations: number;
  attendees: string[];
}

export function EventTicket({ event, myName, onOpen, selected, compact = false }: {
  event: ClubEvent;
  myName: string;
  onOpen: (id: string) => void;
  selected?: boolean;
  compact?: boolean;
}) {
  const date = new Date(event.date);
  const going = event.attendees?.includes(myName);
  const count = event.currentRegistrations || 0;
  const spots = Math.max(0, event.capacity - count);
  const limited = event.capacity > 0;
  return (
    <button type="button" className="event-ticket press" data-selected={selected}
      onClick={() => onOpen(event.id)}>
      <span className="ticket-date">
        {date.toLocaleDateString(undefined, { month: 'short' })}
        <strong>{date.getDate()}</strong>
        {date.toLocaleDateString(undefined, { weekday: 'short' })}
      </span>
      <span className="ticket-body">
        <strong>{event.title}</strong>
        <span><Clock size={14} />{date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span>
        <span><MapPin size={14} /><span className="truncate">{event.location || 'Location TBD'}</span></span>
        {!compact && (
          <span className="ticket-status">
            {going ? <b><Check size={14} />Going</b> :
              limited ? spots ? spots + (spots === 1 ? ' spot left' : ' spots left') : 'Full' : 'No limit'}
            <span>{limited ? count + ' / ' + event.capacity : count + ' going'}</span>
          </span>
        )}
        {!compact && limited && (
          <span className="ticket-meter"><span style={{ width: Math.min(100, 100 * count / event.capacity) + '%' }} /></span>
        )}
      </span>
      <ChevronRight className="ticket-arrow" size={18} />
    </button>
  );
}
