import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, Smile, Sticker, X } from 'lucide-react';
import type { MessageActions } from './useOutbox';

export const cheers = [
  { mascot: 'tiger', text: '🐯 Let’s go!' },
  { mascot: 'panda', text: '🐼 Great game!' },
  { mascot: 'fox', text: '🦊 Nice pass!' },
  { mascot: 'koala', text: '🐨 You got this!' },
  { mascot: 'panther', text: '🐾 GOOOAL!' },
  { mascot: 'bunny', text: '🐰 I’m in!' },
];

const groups = [
  [0, '😀', 'Faces'], [6, '⚽', 'Sports and games'], [1, '👋', 'People'],
  [3, '🐶', 'Animals'], [4, '🍕', 'Food'], [5, '🚀', 'Travel'],
  [7, '💡', 'Objects'], [8, '💟', 'Symbols'], [9, '🏁', 'Flags'],
] as const;
const tones = ['👋', '👋🏻', '👋🏼', '👋🏽', '👋🏾', '👋🏿'];
type EmojiList = typeof import('emojibase-data/en/compact.json').default;

function EmojiPicker({ insert }: { insert: (value: string) => void }) {
  const [list, setList] = useState<EmojiList>([]);
  const [failed, setFailed] = useState(false);
  const [group, setGroup] = useState(0);
  const [tone, setTone] = useState(0);
  const [search, setSearch] = useState('');
  useEffect(() => {
    import('emojibase-data/en/compact.json').then(({ default: data }) => {
      setList(data.filter(item => item.group !== undefined && item.group !== 2)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
    }).catch(() => setFailed(true));
  }, []);

  const query = useDeferredValue(search.trim().toLowerCase());
  const results = useMemo(() => list.filter(item => query
    ? [item.label, ...(item.tags ?? []), item.unicode].some(tag => tag.toLowerCase().includes(query))
    : item.group === group), [list, query, group]);
  return (
    <div className="emoji-picker">
      <div className="emoji-tools">
        <input type="search" aria-label="Search emoji" placeholder="Search emoji" value={search}
          onChange={e => setSearch(e.target.value)} />
        <button type="button" aria-label="Change skin tone" onClick={() => setTone((tone + 1) % tones.length)}>
          {tones[tone]}
        </button>
      </div>
      <div className="emoji-groups no-scrollbar" role="group" aria-label="Emoji categories">
        {groups.map(([id, icon, label]) => (
          <button type="button" key={id} aria-label={label} aria-pressed={group === id && !query}
            onClick={() => { setGroup(id); setSearch(''); }}>{icon}</button>
        ))}
      </div>
      <div className="emoji-grid" key={query || group}>
        {results.map(item => {
          const option = item.skins?.[tone - 1] ?? item;
          return <button className="press" type="button" key={item.hexcode} aria-label={option.label}
            onClick={() => insert(option.unicode)}>{option.unicode}</button>;
        })}
        {!results.length && <p role="status">{failed ? 'Use the emoji key on your phone.' : list.length ? 'No emoji found' : 'Loading emoji…'}</p>}
      </div>
    </div>
  );
}

interface Props {
  actions: MessageActions;
  thread: string;
  recipient?: string;
  onSend: () => void;
}

export default function MessageComposer({ actions, thread, recipient, onSend }: Props) {
  const [text, setText] = useState(() => actions.drafts.get(thread) ?? '');
  const [panel, setPanel] = useState<'emoji' | 'stickers' | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const selection = useRef({ start: text.length, end: text.length });

  useLayoutEffect(() => {
    const field = input.current;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = Math.min(112, field.scrollHeight) + 'px';
  }, [text]);

  function update(value: string) {
    setText(value);
    if (value) actions.drafts.set(thread, value);
    else actions.drafts.delete(thread);
  }

  function insert(value: string) {
    const { start, end } = selection.current;
    const after = start + value.length;
    selection.current = { start: after, end: after };
    update(text.slice(0, start) + value + text.slice(end));
    requestAnimationFrame(() => input.current?.setSelectionRange(after, after));
  }

  function send() {
    if (!text.trim() || text.length > 1000) return;
    actions.send(text, recipient);
    selection.current = { start: 0, end: 0 };
    update('');
    setPanel(null);
    onSend();
  }

  return (
    <div className="composer" onKeyDown={e => { if (e.key === 'Escape') setPanel(null); }}>
      {text.length > 900 && <p role="status" className={text.length > 1000 ? 'text-danger-text' : 'text-muted'}>{text.length} / 1000</p>}
      <div className="message-tools">
        <button type="button" className="press" aria-label={panel === 'stickers' ? 'Close stickers' : 'Team stickers'}
          aria-expanded={panel === 'stickers'} onClick={() => setPanel(panel === 'stickers' ? null : 'stickers')}>
          {panel === 'stickers' ? <X /> : <Sticker />}
        </button>
        <div className="message-field">
          <textarea ref={input} rows={1} value={text} enterKeyHint="send"
            aria-label={recipient ? 'Direct message' : 'Town message'}
            placeholder={recipient ? 'Message' : 'Message the town'}
            onFocus={() => setPanel(null)}
            onChange={e => update(e.target.value)}
            onSelect={e => { selection.current = { start: e.currentTarget.selectionStart, end: e.currentTarget.selectionEnd }; }}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }} />
          <button type="button" aria-label={panel === 'emoji' ? 'Close emoji' : 'Emoji'}
            aria-expanded={panel === 'emoji'} onClick={() => setPanel(panel === 'emoji' ? null : 'emoji')}>
            {panel === 'emoji' ? <X /> : <Smile />}
          </button>
          <button type="button" className="send-button press" disabled={!text.trim() || text.length > 1000}
            aria-label="Send message" onPointerDown={e => e.preventDefault()} onClick={send}>
            <ArrowUp size={23} strokeWidth={3} />
          </button>
        </div>
      </div>
      {panel === 'emoji' && <EmojiPicker insert={insert} />}
      {panel === 'stickers' && (
        <div className="sticker-grid" role="group" aria-label="Team stickers">
          {cheers.map(({ mascot, text: cheer }) => (
            <button type="button" className="press" key={mascot} onClick={() => {
              insert((text ? ' ' : '') + cheer);
              setPanel(null);
            }}>
              <img src={'/club/' + mascot + '.webp'} width="52" height="52" alt="" />
              {cheer.slice(3)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
