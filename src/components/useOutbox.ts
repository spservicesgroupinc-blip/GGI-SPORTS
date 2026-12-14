import { useEffect, useRef, useState } from 'react';
import { fetchFromGas, gasAuth } from '../services/gasService';

export type Reaction = { userId: string; emoji: string };
export interface Message {
  id: string;
  text: string;
  timestamp: string;
  reactions?: Reaction[];
  status?: 'sending' | 'sent' | 'failed';
}
export interface TownMessage extends Message {
  userId: string;
  fullName: string;
  town?: string;
}
export interface DM extends Message {
  fromUserId: string;
  toUserId: string;
}
interface Outgoing extends TownMessage {
  clientId: string;
  recipient?: string;
}
type ReactionChange = { emoji: string; saving: boolean; failed?: boolean };

// Keep the outbox and drafts above both tabs. A slow request belongs to its
// original account, town and recipient even if the member has moved on.
export function useOutbox(town: string | null, messages: TownMessage[], direct: DM[]) {
  const token = gasAuth.getToken();
  const [outbox, setOutbox] = useState<Outgoing[]>([]);
  const [changes, setChanges] = useState<Record<string, ReactionChange>>({});
  const drafts = useRef(new Map<string, string>());
  const queues = useRef(new Map<string, Promise<void>>());

  useEffect(() => {
    setOutbox([]);
    setChanges({});
    drafts.current.clear();
    queues.current.clear();
  }, [token]);

  useEffect(() => {
    const rows = new Map([...messages, ...direct].map(m => [m.id, m]));
    if (outbox.some(m => rows.has(m.id))) {
      setOutbox(prev => prev.filter(m => !rows.has(m.id)));
    }
    // A poll started before the write may still contain the old reaction.
    const synced = Object.entries(changes).filter(([id, change]) => {
      const row = rows.get(id);
      const emoji = row?.reactions?.find(r => r.userId === gasAuth.getUserId())?.emoji ?? '';
      return row && !change.saving && emoji === change.emoji;
    });
    if (synced.length) setChanges(prev => {
      const next = { ...prev };
      for (const [id, entry] of synced) if (next[id] === entry) delete next[id];
      return next;
    });
  }, [messages, direct, outbox, changes]);

  function queueWrite(key: string, write: () => Promise<void>) {
    const queue = queues.current;
    const previous = queue.get(key) ?? Promise.resolve();
    const request = previous.then(async () => {
      if (token && gasAuth.getToken() === token) await write();
    });
    queue.set(key, request);
    void request.finally(() => { if (queue.get(key) === request) queue.delete(key); });
  }

  function react(id: string, emoji: string, direct: boolean) {
    const change = { emoji, saving: true };
    setChanges(prev => ({ ...prev, [id]: change }));
    queueWrite('reaction:' + id, async () => {
      let failed = false;
      try {
        await fetchFromGas('reactToMessage', { messageId: id, emoji, town, direct });
      } catch {
        failed = true;
      }
      // A later tap wins even when the network is slow.
      setChanges(prev => prev[id] === change
        ? { ...prev, [id]: { emoji, saving: false, failed } } : prev);
    });
  }

  function enqueue(message: Outgoing) {
    const { clientId, recipient, town, text } = message;
    const key = recipient ? 'dm:' + recipient : 'town:' + town;
    queueWrite(key, async () => {
      try {
        const result = await fetchFromGas(recipient ? 'sendDirectMessage' : 'sendMessage',
          { clientId, town, targetUserId: recipient, text });
        if (!result?.id) throw new Error('Missing message ID');
        if (gasAuth.getToken() === token) {
          setOutbox(prev => prev.map(m => m.clientId === clientId ? { ...m, id: result.id, status: 'sent' } : m));
        }
      } catch {
        if (gasAuth.getToken() === token) {
          setOutbox(prev => prev.map(m => m.clientId === clientId ? { ...m, status: 'failed' } : m));
        }
      }
    });
  }

  function send(text: string, recipient?: string) {
    const userId = gasAuth.getUserId();
    if (!town || !userId || !text.trim() || text.length > 1000) return;
    const clientId = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    const message: Outgoing = {
      id: userId + '_' + clientId, clientId, text: text.trim(), recipient, town,
      userId, fullName: gasAuth.getFullName(), timestamp: new Date().toISOString(), status: 'sending',
    };
    setOutbox(prev => [...prev, message]);
    enqueue(message);
  }

  function retry(id: string) {
    const message = outbox.find(m => m.id === id && m.status === 'failed');
    if (!message) return;
    setOutbox(prev => prev.map(m => m.id === id ? { ...m, status: 'sending' } : m));
    enqueue(message);
  }

  const pending = outbox.filter(m => m.userId === gasAuth.getUserId());
  const townMessages = [...messages, ...pending.filter(m => !m.recipient && m.town === town && !messages.some(row => row.id === m.id))];
  const directMessages: DM[] = [...direct, ...pending
    .filter(m => m.recipient && !direct.some(row => row.id === m.id))
    .map(m => ({ ...m, fromUserId: m.userId, toUserId: m.recipient! }))];

  return { townMessages, directMessages, actions: { send, retry, react, changes, drafts: drafts.current } };
}

export type MessageActions = ReturnType<typeof useOutbox>['actions'];
