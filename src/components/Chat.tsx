import { MemberAvatar } from './ClubUI';
import React, { useState, useEffect, useRef } from 'react';
import { Send, Loader2, ArrowLeft, AlertCircle } from 'lucide-react';
import { fetchFromGas, gasAuth } from '../services/gasService';

interface Message {
  id: string;
  userId: string;
  fullName: string;
  text: string;
  timestamp: string;
}

interface ChatProps {
  onBack?: () => void;
  members: { id: string; avatarUrl?: string }[];
  messages: Message[];
  isLoading: boolean;
  onRefresh: () => void;
  key?: string | null;
}

export default function Chat({ onBack, members, messages, isLoading, onRefresh }: ChatProps) {
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [optimisticMessages, setOptimisticMessages] = useState<Message[]>([]);
  const [sendError, setSendError] = useState<string | null>(null);
  const [retryText, setRetryText] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useRef(
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  const currentUserId = gasAuth.getUserId() || '';

  // Filter out optimistic messages that are now in the real messages list
  const activeMessages = [...messages, ...optimisticMessages].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  // Deduplicate by ID
  const uniqueMessages = Array.from(new Map(activeMessages.map(m => [m.id, m])).values());

  useEffect(() => {
    if (messages.length > 0) {
      setOptimisticMessages(prev => prev.filter(optMsg => !messages.some(m => m.id === optMsg.id || (m.text === optMsg.text && m.userId === optMsg.userId && Math.abs(Date.parse(m.timestamp) - Date.parse(optMsg.timestamp)) < 5000))));
    }
  }, [messages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: reduceMotion.current ? 'auto' : 'smooth' });
  }, [uniqueMessages.at(-1)?.id]);

  const send = async (textToSend: string, tempId: string) => {
    try {
      await fetchFromGas('sendMessage', { text: textToSend, fullName: gasAuth.getFullName() });
      setSendError(null);
      setRetryText(null);
      onRefresh();
    } catch (err) {
      console.error('Failed to send message:', err);
      // Put message back if failed
      setOptimisticMessages(prev => prev.filter(m => m.id !== tempId));
      setInputText(textToSend);
      setSendError("Message didn't send — your draft is saved below.");
      setRetryText(textToSend);
    } finally {
      setIsSending(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || isSending) return;

    const textToSend = inputText;
    setInputText('');
    setIsSending(true);

    const tempId = 'temp-' + Date.now();
    const tempMsg: Message = {
      id: tempId,
      userId: currentUserId,
      fullName: gasAuth.getFullName(),
      text: textToSend,
      timestamp: new Date().toISOString()
    };

    setOptimisticMessages(prev => [...prev, tempMsg]);
    await send(textToSend, tempId);
  };

  const handleRetry = async () => {
    if (!retryText || isSending) return;
    const textToSend = retryText;
    setIsSending(true);
    setSendError(null);
    setRetryText(null);
    setInputText('');
    const tempId = 'temp-' + Date.now();
    setOptimisticMessages(prev => [...prev, {
      id: tempId,
      userId: currentUserId,
      fullName: gasAuth.getFullName(),
      text: textToSend,
      timestamp: new Date().toISOString()
    }]);
    await send(textToSend, tempId);
  };

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <header className="chat-audience">
        {onBack && (
          <button
            onClick={onBack}
            aria-label="Back"
            title="Back"
            className="p-3 -ml-2 text-body-text hover:text-ink transition-colors bg-sunken hover:bg-stroke rounded-full md:hidden flex items-center justify-center shrink-0"
          >
            <ArrowLeft className="w-6 h-6" />
          </button>
        )}
        <h2 className="sr-only">Town chat</h2>
        <span className="flex-1 text-xs text-body-text font-semibold">
          Visible to everyone in {gasAuth.getActiveTown() || 'your town'}
        </span>
      </header>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {isLoading ? (
          // Layout-matched bubble skeletons (STA-02)
          <div className="space-y-4 max-w-3xl mx-auto">
            {[0, 1, 2, 3, 4].map(i => (
              <div key={i} className={`flex flex-col ${i % 2 === 0 ? 'items-start' : 'items-end'}`}>
                <div className="skeleton h-3 w-24 mb-1 px-1" />
                <div className={`skeleton h-14 rounded-2xl ${i % 2 === 0 ? 'rounded-tl-sm' : 'rounded-tr-sm'}`} style={{ width: `${45 + ((i * 17) % 35)}%` }} />
              </div>
            ))}
          </div>
        ) : uniqueMessages.length === 0 ? (
          <div className="text-center mt-12 px-6 animate-pop-in">
            <div className="w-16 h-16 mx-auto rounded-full bg-brand-100 flex items-center justify-center animate-float">
              <Send className="w-7 h-7 text-brand-600 -rotate-12" />
            </div>
            <p className="text-body-text mt-5 text-base max-w-xs mx-auto">No messages yet — say hi to your {gasAuth.getActiveTown() || ''} teammates!</p>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto">
            {uniqueMessages.map((msg) => {
              const isMe = msg.userId === currentUserId;
              return (
                <div key={msg.id} className={`chat-line flex flex-col ${isMe ? 'items-end mine' : 'items-start teammate'} mb-4 animate-fade-in`}>
                  {!isMe && <MemberAvatar name={msg.fullName} src={members.find(m => m.id === msg.userId)?.avatarUrl} />}
                  <span className="text-xs text-muted mb-1 px-1">
                    {isMe ? 'You' : msg.fullName} · <span className="tabular">{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </span>
                  <div
                    className={`chat-bubble px-4 py-2.5 rounded-3xl max-w-[92%] ${
                      isMe
                        ? 'bg-brand-100 text-on-brand rounded-br-md'
                        : 'bg-surface text-body-text shadow-soft rounded-bl-md'
                    }`}
                  >
                    <p className="whitespace-pre-wrap break-words text-base">{msg.text}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="composer town-composer">
        <div className="max-w-3xl mx-auto">
          {sendError && (
            <div role="alert" className="flex items-center gap-2 mb-3 px-3 py-2.5 bg-danger/10 rounded-2xl text-sm text-danger-text">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="flex-1">{sendError}</span>
              {retryText && (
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
              placeholder="Message the town…" aria-label="Town message"
              className="flex-1 min-h-[48px] bg-surface border border-stroke focus:border-brand-500 focus:bg-surface rounded-full px-5 text-ink text-base outline-none transition-colors placeholder:text-muted shadow-soft"
              disabled={isSending}
            />
            <button
              type="submit"
              disabled={!inputText.trim() || isSending}
              aria-label="Send message"
              className={`press min-h-[48px] min-w-[48px] rounded-full flex items-center justify-center shrink-0 ${
                inputText.trim() || isSending
                  ? 'bg-brand-700 hover:bg-brand-600 text-white shadow-brand'
                  : 'bg-sunken text-muted border border-stroke'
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
