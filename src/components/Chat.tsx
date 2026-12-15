import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, X } from 'lucide-react';
import { gasAuth } from '../services/gasService';
import { MemberAvatar } from './ClubUI';
import MessageComposer, { cheers } from './MessageComposer';
import type { MessageActions, Reaction, TownMessage } from './useOutbox';
import './messages.css';

import type { Race } from '../features/rush/run';

interface ChatProps {
  onRace?: (race:Race)=>void;
  members: { id: string; fullName: string; avatarUrl?: string }[];
  messages: TownMessage[];
  isLoading: boolean;
  actions: MessageActions;
  recipient?: string;
}

const reactions = ['❤️', '👍', '😂', '🔥', '👏', '⚽'];
const clock = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' });
const day = new Intl.DateTimeFormat([], { month: 'short', day: 'numeric' });
const emojiOnly = /^(?:(?:\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3)(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*\s*){1,3}$/u;

function stamp(time: number) {
  if (!Number.isFinite(time)) return '';
  const date = new Date(time);
  return (date.toDateString() === new Date().toDateString() ? 'Today' : day.format(date)) + ' · ' + clock.format(date);
}

// iOS moves the visual viewport when the software keyboard opens.
function usePhoneViewport() {
  useLayoutEffect(() => {
    const shell = document.querySelector<HTMLElement>('.club-shell');
    const viewport = window.visualViewport;
    if (!shell || !viewport) return;
    function resize() {
      if (!shell || !viewport || viewport.scale !== 1) return;
      const typing = document.activeElement?.closest('.composer');
      const fit = typing && window.innerHeight - viewport.height > 80;
      shell.style.height = fit ? viewport.height + 'px' : '';
      shell.style.transform = fit ? 'translateY(' + viewport.offsetTop + 'px)' : '';
      shell.classList.toggle('chat-keyboard', !!fit);
    }
    viewport.addEventListener('resize', resize);
    viewport.addEventListener('scroll', resize);
    document.addEventListener('focusin', resize);
    document.addEventListener('focusout', resize);
    resize();
    return () => {
      viewport.removeEventListener('resize', resize);
      viewport.removeEventListener('scroll', resize);
      document.removeEventListener('focusin', resize);
      document.removeEventListener('focusout', resize);
      shell.style.height = '';
      shell.style.transform = '';
      shell.classList.remove('chat-keyboard');
    };
  }, []);
}

export default function Chat({ members, messages, isLoading, actions, recipient, onRace }: ChatProps) {
  const userId = gasAuth.getUserId() || '';
  const town = gasAuth.getActiveTown();
  const [choice, setChoice] = useState('');
  const [showLatest, setShowLatest] = useState(false);
  const feed = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const lastId = messages.at(-1)?.id;
  const selected = messages.find(m => m.id === choice);
  const people = new Map(members.map(m => [m.id, m]));
  usePhoneViewport();

  function scrollToEnd() {
    following.current = true;
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight;
    setShowLatest(false);
  }

  useLayoutEffect(() => {
    if (following.current) scrollToEnd();
    else setShowLatest(true);
  }, [lastId, isLoading]);

  useLayoutEffect(() => {
    const list = feed.current;
    if (!list) return;
    const observer = new ResizeObserver(() => {
      if (following.current) list.scrollTop = list.scrollHeight;
    });
    observer.observe(list);
    if (list.firstElementChild) observer.observe(list.firstElementChild);
    return () => observer.disconnect();
  }, []);

  function displayed(msg: TownMessage): Reaction[] {
    const all = msg.reactions ?? [];
    const local = actions.changes[msg.id];
    if (!local || local.failed) return all;
    const others = all.filter(r => r.userId !== userId);
    return local.emoji ? [...others, { userId, emoji: local.emoji }] : others;
  }

  function react(msg: TownMessage, value: string) {
    const remove = displayed(msg).some(r => r.userId === userId && r.emoji === value);
    setChoice('');
    actions.react(msg.id, remove ? '' : value, !!recipient);
  }

  return (
    <section className="conversation" aria-label={recipient ? 'Direct conversation' : 'Town chat'}>
      {!recipient && <p className="chat-audience">Everyone in {town} can see this chat</p>}
      <div className="thread-frame">
        <div data-tab-scroll="end" className="thread-feed" ref={feed} role="log" aria-label="Messages" aria-live="polite"
          onScroll={e => {
            const el = e.currentTarget;
            following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 65;
            if (following.current) setShowLatest(false);
          }}>
          <div className="thread-content">
            {!messages.length && (isLoading ? (
              <div aria-label="Loading messages" className="space-y-4">
                <div className="skeleton h-10 w-1/2 rounded-full" />
                <div className="skeleton h-10 w-2/3 rounded-full ml-auto" />
              </div>
            ) : (
              <div className="empty-thread">
                <img src="/club/panda.webp" alt="" width="68" height="68" />
                <strong>Say hi to {recipient ? 'your teammate' : 'the team'}!</strong>
                <span>Try a sticker or send a 👋</span>
              </div>
            ))}
            {messages.map((msg, index) => {
              const mine = msg.userId === userId;
              const member = people.get(msg.userId);
              const name = member?.fullName || msg.fullName;
              const time = Date.parse(msg.timestamp);
              const prev = messages[index - 1];
              const next = messages[index + 1];
              const elapsed = prev ? time - Date.parse(prev.timestamp) : Infinity;
              const start = !prev || prev.userId !== msg.userId || elapsed > 120000;
              const end = !next || next.userId !== msg.userId || Date.parse(next.timestamp) - time > 120000;
              const race = !mine && recipient && onRace && /^⚽ Dribble Rush · (\d{4}-\d{2}-\d{2}) · Beat my (\d{1,6}) m!$/.exec(msg.text);
              const sticker = cheers.find(c => c.text === msg.text);
              const large = emojiOnly.test(msg.text);
              const counts = new Map<string, number>();
              for (const reaction of displayed(msg)) counts.set(reaction.emoji, (counts.get(reaction.emoji) ?? 0) + 1);
              const failed = msg.status === 'failed';
              const canReact = !failed && msg.status !== 'sending';
              return (
                <div key={msg.id}>
                  {(!prev || elapsed > 900000 || new Date(time).toDateString() !== new Date(prev.timestamp).toDateString()) &&
                    <p className="thread-time">{stamp(time)}</p>}
                  <div className={['chat-line', mine ? 'mine' : 'theirs', start && 'first', end && 'last', !recipient && 'group-chat'].filter(Boolean).join(' ')}>
                    {!mine && !recipient && end && <MemberAvatar name={name} src={member?.avatarUrl} />}
                    {!mine && !recipient && start && <strong className="sender">{name}</strong>}
                    <button type="button" className={'chat-bubble' + (large ? ' big-emoji' : sticker ? ' cheer' : '')}
                      aria-label={(mine ? 'You' : name) + ', ' + msg.text + ', ' + stamp(time) + (canReact ? ', react' : '')}
                      aria-expanded={choice === msg.id} disabled={!canReact}
                      onClick={() => setChoice(choice === msg.id ? '' : msg.id)}>
                      {sticker ? <><img width="86" height="86" alt="" src={'/club/' + sticker.mascot + '.webp'} />
                        <span>{msg.text.slice(3)}</span></> : msg.text}
                      {(sticker || large) && <i className="cheer-stars" aria-hidden="true">✦</i>}
                    </button>
                    {race && onRace && <button className="race-invite" onClick={()=>onRace({
                      id:msg.userId,name,day:race[1],distance:Number(race[2]),moves:[]
                    })}>Open Dribble Rush →</button>}
                    {counts.size > 0 && (
                      <button className="reaction-count" type="button" onClick={() => setChoice(msg.id)} aria-label="View reactions">
                        {Array.from(counts, ([emoji, count]) => <span key={emoji}>{emoji}{count > 1 && count}</span>)}
                      </button>
                    )}
                    {actions.changes[msg.id]?.failed && (
                      <button className="message-retry" onClick={() => actions.react(msg.id, actions.changes[msg.id].emoji, !!recipient)}>
                        Reaction unconfirmed · Retry
                      </button>
                    )}
                    {failed ? (
                      <button className="message-retry" onClick={() => actions.retry(msg.id)}>Send unconfirmed · Retry</button>
                    ) : mine && !next && (
                      <span className="send-state">{msg.status === 'sending' ? 'Sending…' : 'Sent'}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        {showLatest && <button type="button" className="thread-latest" onClick={scrollToEnd}><ArrowDown size={16} /> New messages</button>}
      </div>
      {selected && (
        <div className="tapback" role="group" aria-label="React to message">
          <div><span>{selected.text}</span><button aria-label="Close reactions" onClick={() => setChoice('')}><X size={17} /></button></div>
          <div>{reactions.map(emoji => (
            <button type="button" key={emoji}
              aria-pressed={displayed(selected).some(r => r.userId === userId && r.emoji === emoji)}
              onClick={() => react(selected, emoji)}>{emoji}</button>
          ))}</div>
        </div>
      )}
      <MessageComposer actions={actions} thread={recipient ? 'dm:' + recipient : 'town:' + town}
        recipient={recipient} onSend={() => { setChoice(''); scrollToEnd(); }} />
    </section>
  );
}
