// Six corners/centres (top row first), five bend settings and three speeds.
// The keeper covers one whole column. Size and kit never affect scoring.
export type Shot = [target: number, bend: number, speed: number];
export type Plan = { kit: number; shots: Shot[]; dives: number[] };
export type Game = {
  id: string; peer: string; time: number; status: 'sent' | 'received' | 'finished';
  mine?: Plan; theirs?: Plan; score?: [number, number];
};
export type Turn = { shooting: boolean; shot: Shot | null; dive: number; kit: number; reactionAt?: number };
export type RecordBook = { games: number; wins: number; goals: number; saves: number; perfect: boolean; seen: string[] };
export const kits = [
  { name: 'Blaze', color: '#ff6d19', dark: '#c53900' },
  { name: 'Glacier', color: '#45dbfc', dark: '#155cb2' },
  { name: 'Volt', color: '#d4f824', dark: '#709b08' },
  { name: 'Orbit', color: '#d697ff', dark: '#7434cb' },
];
export const emptyBook: RecordBook = { games: 0, wins: 0, goals: 0, saves: 0, perfect: false, seen: [] };
export const trophies = (b: RecordBook) => [
  { title: 'Kickoff', hint: 'Play one match', earned: b.games > 0 },
  { title: 'Top bins', hint: 'Score five in one match', earned: b.perfect },
  { title: 'Brick wall', hint: 'Save 5 shots', earned: b.saves >= 5 },
  { title: 'Cup winner', hint: 'Win 3 matches', earned: b.wins >= 3 },
];
export const plan = (kit: number): Plan => ({ kit, shots: [], dives: [] });
export function picks(history: Turn[], kit: number): Plan {
  const moves = plan(kit);
  for (const move of history) {
    if (move.shooting && move.shot) moves.shots.push(move.shot);
    else if (!move.shooting) moves.dives.push(move.dive);
  }
  return moves;
}
export function reactToShot(turn: Turn, lane: number, elapsed: number): Turn {
  if (!turn.shot || turn.dive !== -2 || elapsed > flightTime(turn.shot) * .8) return turn;
  return { ...turn, dive: lane, reactionAt: elapsed };
}
export const goal = (turn: Turn) => !!turn.shot && turn.dive !== turn.shot[0] % 3;
export const turns = (mine: Plan, theirs: Plan): Turn[] => mine.shots.flatMap((shot, i) => [
  { shooting: true, shot, dive: theirs.dives[i], kit: theirs.kit },
  { shooting: false, shot: theirs.shots[i], dive: mine.dives[i], kit: mine.kit },
]);
export function score(history: Turn[]): [number, number] {
  const result: [number, number] = [0, 0];
  for (const turn of history) if (goal(turn)) result[turn.shooting ? 0 : 1]++;
  return result;
}
export function finished(history: Turn[]) {
  if (history.length < 10 || history.length % 2) return false;
  const [a,b] = score(history);
  return a !== b || history.length >= 20;
}
export function record(book: RecordBook, id: string, history: Turn[]): RecordBook {
  if (book.seen.includes(id)) return book;
  const [a,b] = score(history);
  return { games: book.games + 1, goals: book.goals + a, saves: book.saves + history.length / 2 - b,
    wins: book.wins + Number(a > b), perfect: book.perfect || score(history.slice(0,10))[0] === 5,
    seen: [id, ...book.seen].slice(0,100) };
}
export function matchId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2,'0')).join('');
}
export const randomLane = () => Math.floor(Math.random() * 3);
// Decide the keeper's move from previous shots, before the next finger goes down.
export function predict(history: Turn[]): number {
  const past = history.filter(t => t.shooting).slice(-3);
  return past.length && Math.random() < .53 ? past[Math.floor(Math.random()*past.length)].shot![0]%3 : randomLane();
}
export function cpuShot(): Shot {
  return [Math.floor(Math.random()*6),Math.floor(Math.random()*5),randomLane()];
}
export const flightTime = (shot: Shot | null) => .95 - (shot?.[2] ?? 1)*.12;
export const clamp = (x: number, min=0, max=1) => Math.min(max,Math.max(min,x));

export function ballAt(shot: Shot, saved: boolean, time: number) {
  const [target,curve] = shot;
  const duration = flightTime(shot);
  const endX = (target%3 - 1)*2.43;
  const endY = target < 3 ? 1.9 : .54;
  const t = clamp(time/duration);
  const arc = t*(1-t);
  const x = endX*t + (curve-2)*1.63*arc;
  const y = .126 + (endY-.126)*t + 4.905*duration*duration*arc;
  const stop = saved ? .37 : -.74;
  if (time <= duration) return { x,y,z:10.6+(stop-10.6)*t };
  const dt = time-duration;
  const drop = endY + (saved ? 1.35 : .05)*dt - 4.905*dt*dt;
  return {x:endX*(1-dt*(saved ? .47 : .08)), y:drop<.126 ? .126+(.126-drop)*.36 : drop,
    z:stop + (saved ? 5.4*dt : -.28*Math.sin(clamp(dt/.32)*Math.PI)+dt*.32)};
}
