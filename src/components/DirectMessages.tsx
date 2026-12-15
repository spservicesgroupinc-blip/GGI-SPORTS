import type { Race } from '../features/rush/run';
import { MemberAvatar } from './ClubUI';
import { useState, useEffect } from 'react';
import { ChevronLeft, Users, Circle, Swords } from 'lucide-react';
import { gasAuth } from '../services/gasService';
import Chat from './Chat';
import type { DM, MessageActions } from './useOutbox';

export interface Member {
  id: string;
  fullName: string;
  lastSeen?: string;
  towns?: string[];
  role?: string;
  avatarUrl?: string;
}

interface DirectMessagesProps {
  onRace: (race:Race)=>void;
  onPlay: (id:string)=>void;
  actions: MessageActions;
  directMessages: DM[];
  members: Member[];
  markDMsAsSeen: (userId: string) => void;
  seenMessageIds: string[];
  isLoading?: boolean;
  /** Reports whether a focused thread view is open so the shell can hide global nav (ERG-04). */
  onFocusedChange?: (focused: boolean) => void;
}

export default function DirectMessages({ actions, directMessages, members, markDMsAsSeen, seenMessageIds, isLoading = false, onFocusedChange, onPlay, onRace }: DirectMessagesProps) {
  const [selectedId, setSelectedId] = useState('');
  const [search, setSearch] = useState('');
  const currentUserId = gasAuth.getUserId();
  const selectedUser = members.find(member => member.id === selectedId);
  const seen = new Set(seenMessageIds);
  const threads = new Map<string, DM[]>();
  const unread = new Map<string, number>();
  for (const msg of directMessages) {
    if (msg.fromUserId !== currentUserId && msg.toUserId !== currentUserId) continue;
    const peer = msg.fromUserId === currentUserId ? msg.toUserId : msg.fromUserId;
    if (!threads.has(peer)) threads.set(peer, []);
    threads.get(peer)!.push(msg);
    if (msg.toUserId === currentUserId && !seen.has(msg.id)) {
      unread.set(peer, (unread.get(peer) ?? 0) + 1);
    }
  }
  const latest = (id: string) => threads.get(id)?.at(-1);
  const sortedMembers = members.filter(m => m.id !== currentUserId && m.fullName.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => (Date.parse(latest(b.id)?.timestamp ?? '') || 0) - (Date.parse(latest(a.id)?.timestamp ?? '') || 0));

  const focused = !!selectedUser;
  useEffect(() => {
    onFocusedChange?.(focused);
    return () => onFocusedChange?.(false);
  }, [focused, onFocusedChange]);

  const unreadInThread = unread.get(selectedId);
  useEffect(() => {
    if (focused && unreadInThread) markDMsAsSeen(selectedId);
  }, [focused, selectedId, unreadInThread, markDMsAsSeen]);

  const isOnline = (lastSeen?: string) => {
    if (!lastSeen) return false;
    const diff = new Date().getTime() - new Date(lastSeen).getTime();
    return diff < 10 * 60 * 1000; // 10 minutes
  };

  if (selectedUser) {
    return (
      <div className="flex-1 flex flex-col h-full overflow-hidden relative">
        <header className="pt-safe pb-3 flex items-center gap-3 px-4 md:px-8 bg-canvas/80 backdrop-blur-md sticky top-0 z-10 shrink-0">
          <button
            onClick={() => setSelectedId('')}
            aria-label="Back to messages"
            title="Back"
            className="p-3 -ml-2 rounded-full text-body-text hover:text-ink bg-sunken hover:bg-stroke transition-colors"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <MemberAvatar name={selectedUser.fullName} src={selectedUser.avatarUrl} />
          <div className="flex-1 min-w-0">
            <h1 className="text-xl font-extrabold text-ink tracking-tight truncate flex items-center gap-2">
              <span className="truncate">{selectedUser.fullName}</span>
              {isOnline(selectedUser.lastSeen) ? (
                <Circle className="w-2.5 h-2.5 fill-success text-success" aria-label="Online" />
              ) : (
                <Circle className="w-2.5 h-2.5 fill-stroke text-stroke" aria-label="Offline" />
              )}
            </h1>
            <p className="text-xs text-muted font-medium">Direct message</p>
          </div>
          <button className="p-3 text-brand-text" aria-label="Open Penalty Wars" onClick={()=>onPlay(selectedId)}><Swords/></button>
        </header>

        <Chat onRace={onRace} key={selectedId} recipient={selectedId} actions={actions} members={members}
          isLoading={isLoading} messages={(threads.get(selectedId) ?? []).map(m => ({
            ...m, userId: m.fromUserId, fullName: m.fromUserId === currentUserId ? gasAuth.getFullName() : selectedUser.fullName,
          }))} />
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden relative">
      <div className="px-4 py-3">
        <input className="member-search" type="search" placeholder="Find a teammate" aria-label="Find a teammate"
          value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      <div data-tab-scroll="start" className="flex-1 overflow-y-auto px-4 md:px-8 pb-4 md:pb-8 space-y-2">
        <div className="max-w-3xl mx-auto space-y-2.5">
          {isLoading ? (
            [0, 1, 2].map(i => (
              <div key={i} className="flex items-center gap-4 py-3">
                <div className="skeleton w-12 h-12 rounded-full shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="skeleton h-4 w-1/3" />
                  <div className="skeleton h-3 w-2/3" />
                </div>
              </div>
            ))
          ) : sortedMembers.length === 0 ? (
            <div className="text-center mt-10 animate-pop-in">
              <div className="w-16 h-16 mx-auto rounded-full bg-brand-100 flex items-center justify-center animate-float">
                <Users className="w-7 h-7 text-brand-600" />
              </div>
              <p className="text-body-text mt-5 text-base max-w-xs mx-auto">{search ? 'No teammates match that name.' : 'No other members in your town yet.'}</p>
            </div>
          ) : (
            sortedMembers.map(member => {
              const unreadCount = unread.get(member.id) ?? 0;
              const lastMessage = latest(member.id);

              return (
                <button
                  key={member.id}
                  onClick={() => setSelectedId(member.id)}
                  className="member-row press w-full text-left flex items-center"
                >
                  <div className="relative shrink-0">
                    <MemberAvatar name={member.fullName} src={member.avatarUrl} />
                    {isOnline(member.lastSeen) && (
                      <div className="absolute bottom-0.5 right-0.5 w-3 h-3 bg-success border-2 border-surface rounded-full"></div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <span className="text-ink font-bold truncate">{member.fullName}</span>
                      {lastMessage && (
                        <span className="text-xs text-muted shrink-0 tabular">
                          {lastMessage.status === 'failed' ? 'Retry' : lastMessage.status === 'sending' ? 'Sending…' :
                            new Date(lastMessage.timestamp).toDateString() === new Date().toDateString()
                            ? new Date(lastMessage.timestamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
                            : new Date(lastMessage.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-sm text-body-text">
                      <span className="truncate">
                        {lastMessage ? (lastMessage.fromUserId === currentUserId ? 'You: ' : '') + lastMessage.text : 'No messages yet'}
                      </span>
                      {unreadCount > 0 && (
                        <span className="bg-info text-on-info min-w-[20px] h-5 text-xs font-bold rounded-full flex items-center justify-center px-1.5 shrink-0 tabular">
                          {unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
