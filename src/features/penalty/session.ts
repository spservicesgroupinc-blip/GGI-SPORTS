import { validPlan, validShot } from '../../services/responses.ts';
import { emptyBook, kits, matchId, picks, predict, turns, type Plan, type RecordBook, type Turn } from './rules.ts';

export type Session = {
  id: string;
  mode: 'cpu'|'friend'|'local'|'watch'|'reveal';
  kit: number;
  peer: string;
  reply: boolean;
  reflex: boolean;
  history: Turn[];
  reel: Turn[];
  first?: Plan;
  handoff?: boolean;
  ai: number;
  over?: boolean;
};

export function begin(mode: Session['mode'], kit: number, reflex = false): Session {
  return { id:matchId(), mode, kit, peer:'', reply:false, reflex, history:[], reel:[], ai:predict([]) };
}

// Neither side gets to see the other player's picks before the reveal.
export function passPhone(session: Session): Session {
  if(session.mode !== 'local' || session.history.length !== 10) return session;
  const moves = picks(session.history,session.kit);
  if(!session.first) return { ...session, first:moves, handoff:true, history:[], kit:(session.kit+1)%kits.length };
  return { ...session, mode:'reveal', first:undefined, kit:session.first.kit, history:[],
    reel:turns(session.first,moves) };
}

export function read<T>(key:string, fallback:T):T {
  try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; }
  catch { return fallback; }
}
export function store(key:string,value:unknown) {
  try {
    if (value===null) localStorage.removeItem(key);
    else localStorage.setItem(key,JSON.stringify(value));
    return true;
  } catch {return false;}
}
export function readBook(key:string) {
  const book=read<RecordBook>(key,emptyBook);
  return Array.isArray(book.seen) && [book.games,book.goals,book.saves,book.wins].every(Number.isSafeInteger)
    ? book : emptyBook;
}
export function resume(key:string):Session|null {
  const s=read<Session|null>(key,null);
  if (!s || !kits[s.kit] || !Array.isArray(s.history) || !Array.isArray(s.reel) ||
      !['cpu','friend','local','reveal'].includes(s.mode) || s.history.length>20) return null;
  const validTurn = (turn:Turn) => turn && typeof turn.shooting === 'boolean' &&
    Number.isInteger(turn.kit) && !!kits[turn.kit] && Number.isInteger(turn.dive) &&
    turn.dive >= -2 && turn.dive <= 2 && (turn.shot === null && !turn.shooting || validShot(turn.shot));
  if (!s.history.every(validTurn) || !s.reel.every(validTurn) ||
      (s.first && !validPlan(s.first)) || (s.mode === 'reveal' && s.reel.length !== 10)) return null;
  return s;
}
