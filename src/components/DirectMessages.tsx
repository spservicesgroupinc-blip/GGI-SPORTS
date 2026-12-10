import React, { useState, useEffect, useRef } from 'react';
import { Send, ArrowLeft, Users, Circle, Clock, AlertCircle, Loader2 } from 'lucide-react';
import { gasAuth, fetchFromGas } from '../services/gasService';

export interface Member {
  id: string;
  fullName: string;
  lastSeen?: string;
  towns?: string[];
  role?: string;
  avatarUrl?: string;
}

export interface DM {
  id: string;
  fromUserId: string;
  toUserId: string;
  text: string;
  timestamp: string;
}

interface DirectMessagesProps {
  onBack?: () => void;
  directMessages: DM[];
  members: Member[];
  markDMsAsSeen: (userId: string) => void;
  seenMessageIds: string[];
  isLoading?: boolean;
  /** Reports whether a focused thread view is open so the shell can hide global nav (ERG-04). */
  onFocusedChange?: (focused: boolean) => void;
}

export default function DirectMessages({ onBack, directMessages, members, markDMsAsSeen, seenMessageIds, isLoading = false, onFocusedChange }: DirectMessagesProps) {
  const [selectedUser, setSelectedUser] = useState<Member | null>(null);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [optimisticDMs, setOptimisticDMs] = useState<DM[]>([]);
  const [sendError, setSendError] = useState<string | null>(null);
  const [retryPayload, setRetryPayload] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useRef(
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  const currentUserId = gasAuth.getUserId();

  const filteredMembers = members.filter(m => m.id !== currentUserId);

  const sortedMembers = [...filteredMembers].sort((a, b) => {
      const aMessages = directMessages.filter(m => (m.fromUserId === a.id || m.toUserId === a.id));
      const bMessages = directMessages.filter(m => (m.fromUserId === b.id || m.toUserId === b.id));
      const aLatest = aMessages.length > 0 ? new Date(aMessages[aMessages.length - 1].timestamp).getTime() : 0;
      const bLatest = bMessages.length > 0 ? new Date(bMessages[bMessages.length - 1].timestamp).getTime() : 0;
      return bLatest - aLatest;
  });

  const activeMessages = selectedUser
    ? [...directMessages, ...optimisticDMs].filter(m =>
        (m.fromUserId === currentUserId && m.toUserId === selectedUser.id) ||
        (m.fromUserId === selectedUser.id && m.toUserId === currentUserId)
      ).sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
    : [];

  // Deduplicate by ID
  const uniqueMessages = Array.from(new Map(activeMessages.map(m => [m.id, m])).values());

  useEffect(() => {
    onFocusedChange?.(selectedUser !== null);
    return () => onFocusedChange?.(false);
  }, [selectedUser, onFocusedChange]);

  useEffect(() => {
    if (selectedUser) {
      markDMsAsSeen(selectedUser.id);
    }
  }, [selectedUser, directMessages, markDMsAsSeen]);

  useEffect(() => {
    // Clear optimistic DMs once they appear in the real list
    if (directMessages.length > 0) {
      setOptimisticDMs(prev => prev.filter(optMsg => !directMessages.some(m => m.id === optMsg.id || m.text === optMsg.text && m.fromUserId === optMsg.fromUserId && new Date(m.timestamp).getTime() - new Date(optMsg.timestamp).getTime() < 5000)));
    }
  }, [directMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: reduceMotion.current ? 'auto' : 'smooth' });
  }, [uniqueMessages, selectedUser]);

  const send = async (textToSend: string, tempId: string, targetUserId: string) => {
    try {
      await fetchFromGas('sendDirectMessage', { targetUserId, text: textToSend });
      setSendError(null);
      setRetryPayload(null);
    } catch (err) {
      console.error('Failed to send DM:', err);
      setOptimisticDMs(prev => prev.filter(m => m.id !== tempId));
      setInputText(textToSend); // Preserve draft
      setSendError("Message didn't send — your draft is saved below.");
      setRetryPayload(textToSend);
    } finally {
      setIsSending(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || isSending || !selectedUser) return;

    const textToSend = inputText.trim();
    setInputText('');
    setIsSending(true);

    const tempId = 'temp-' + Date.now();
    setOptimisticDMs(prev => [...prev, {
      id: tempId,
      fromUserId: currentUserId || '',
      toUserId: selectedUser.id,
      text: textToSend,
      timestamp: new Date().toISOString()
    }]);

    await send(textToSend, tempId, selectedUser.id);
  };

  const handleRetry = async () => {
    if (!retryPayload || isSending || !selectedUser) return;
    const textToSend = retryPayload;
    setIsSending(true);
    setSendError(null);
    setRetryPayload(null);
    setInputText('');
    const tempId = 'temp-' + Date.now();
    setOptimisticDMs(prev => [...prev, {
      id: tempId,
      fromUserId: currentUserId || '',
      toUserId: selectedUser.id,
      text: textToSend,
      timestamp: new Date().toISOString()
    }]);
    await send(textToSend, tempId, selectedUser.id);
  };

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
            onClick={() => setSelectedUser(null)}
            aria-label="Back to messages"
            title="Back"
            className="p-3 -ml-2 rounded-full text-body-text hover:text-ink bg-sunken hover:bg-stroke transition-colors md:hidden"
          >
            <ArrowLeft className="w-6 h-6" />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="text-xl font-extrabold text-ink tracking-tight truncate flex items-center gap-2">
              {selectedUser.fullName}
              {isOnline(selectedUser.lastSeen) ? (
                <Circle className="w-2.5 h-2.5 fill-success text-success" aria-label="Online" />
              ) : (
                <Circle className="w-2.5 h-2.5 fill-stroke text-stroke" aria-label="Offline" />
              )}
            </h1>
            <p className="text-xs text-muted font-medium">Messages</p>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-4 md:px-8 space-y-4">
          <div className="max-w-3xl mx-auto">
            {uniqueMessages.length === 0 ? (
              <div className="flex flex-col items-center gap-3 mt-10 mx-auto max-w-sm text-center animate-pop-in">
                <div className="w-16 h-16 rounded-full bg-brand-100 flex items-center justify-center animate-float">
                  <Users className="w-7 h-7 text-brand-600" />
                </div>
                <p className="text-base text-body-text max-w-xs">No messages yet — send one to start the conversation!</p>
              </div>
            ) : (
              uniqueMessages.map((msg) => {
                const isMine = msg.fromUserId === currentUserId;
                return (
                  <div key={msg.id} className={`flex flex-col ${isMine ? 'items-end' : 'items-start'} max-w-[85%] ${isMine ? 'ml-auto' : 'mr-auto'} mb-4 animate-rise-in`}>
                    <div className={`px-4 py-2.5 rounded-3xl ${
                      isMine
                        ? 'bg-brand-100 text-on-brand rounded-br-md'
                        : 'bg-surface text-body-text shadow-soft rounded-bl-md'
                    }`}>
                      <p className="text-base leading-snug whitespace-pre-wrap">{msg.text}</p>
                    </div>
                    <div className="text-xs text-muted font-medium mt-1 px-1 flex flex-row items-center gap-1 tabular">
                      <Clock className="w-3 h-3" />
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
          <div ref={messagesEndRef} className="h-4" />
        </div>

        <div className="p-4 pb-[calc(env(safe-area-inset-bottom)+76px)] md:pb-4 bg-canvas/85 backdrop-blur-md shrink-0 z-10 w-full">
          <div className="max-w-3xl mx-auto">
            {sendError && (
              <div role="alert" className="flex items-center gap-2 mb-3 px-3 py-2.5 bg-danger/10 rounded-2xl text-sm text-danger-text">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span className="flex-1">{sendError}</span>
                {retryPayload && (
                  <button
                    onClick={handleRetry}
                    disabled={isSending}
                    className="min-h-[44px] px-3 text-sm font-semibold text-danger-text hover:underline disabled:opacity-50"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}
            <form onSubmit={handleSend} className="flex gap-2">
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Type a message..."
                className="flex-1 min-h-[48px] bg-surface border border-stroke rounded-full px-5 text-ink text-base focus:outline-none focus:border-brand-500 focus:bg-surface transition-colors placeholder:text-muted shadow-soft"
                disabled={isSending}
              />
              <button
                type="submit"
                disabled={isSending || !inputText.trim()}
                aria-label="Send message"
                className={`press text-white min-h-[48px] min-w-[48px] rounded-full disabled:opacity-40 flex items-center justify-center shrink-0 ${
                  inputText.trim() || isSending ? 'bg-brand-700 hover:bg-brand-600 shadow-brand' : 'bg-sunken text-muted border border-stroke'
                }`}
              >
                {isSending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden relative">
      <header className="pt-safe pb-3 flex items-center gap-3 px-4 md:px-8 bg-canvas/80 backdrop-blur-md sticky top-0 z-10 shrink-0">
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-extrabold text-ink tracking-tight truncate">Direct</h1>
          <p className="text-xs text-muted font-medium">Pick a teammate to message</p>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 md:px-8 pb-28 md:pb-8 space-y-2">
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
              <p className="text-body-text mt-5 text-base max-w-xs mx-auto">No other members in your town yet.</p>
            </div>
          ) : (
            sortedMembers.map((member, i) => {
              const unreadCount = directMessages.filter(m => m.fromUserId === member.id && m.toUserId === currentUserId && !seenMessageIds.includes(m.id)).length;
              const messagesWithUser = directMessages.filter(m => m.fromUserId === member.id || m.toUserId === member.id);
              const lastMessage = messagesWithUser.length > 0 ? messagesWithUser[messagesWithUser.length - 1] : null;

              return (
                <button
                  key={member.id}
                  onClick={() => setSelectedUser(member)}
                  className={`animate-rise-in ${STAGGER_DM[Math.min(i, 4)]} press w-full text-left bg-surface/85 hover:bg-surface shadow-soft hover:shadow-float rounded-3xl p-4 flex items-center gap-4`}
                >
                  <div className="relative shrink-0">
                    {member.avatarUrl ? (
                      <img
                        src={member.avatarUrl}
                        alt=""
                        className="w-12 h-12 rounded-full object-cover bg-brand-100"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-12 h-12 bg-brand-100 text-on-brand rounded-full flex items-center justify-center text-lg font-extrabold uppercase">
                        {member.fullName.substring(0, 2)}
                      </div>
                    )}
                    {isOnline(member.lastSeen) && (
                      <div className="absolute bottom-0.5 right-0.5 w-3 h-3 bg-success border-2 border-surface rounded-full"></div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <span className="text-ink font-bold truncate">{member.fullName}</span>
                      {lastMessage && (
                        <span className="text-xs text-muted shrink-0 tabular">
                          {new Date(lastMessage.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric' })}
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

const STAGGER_DM = ['', 'animate-delay-100', 'animate-delay-200', 'animate-delay-300', 'animate-delay-400'];
