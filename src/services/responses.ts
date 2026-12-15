// Reject incomplete snapshots before replacing working screens with them.
const invalid = () => new Error('The club sent incomplete data. Please try again.');
const text = (v: unknown) => typeof v === 'string';
const strings = (v: unknown) => Array.isArray(v) && v.every(text);
const rows = (list: unknown, valid: (item: any) => boolean) =>
  Array.isArray(list) && list.every(row => row && text(row.id) && valid(row));

export function validAccount(data: any) {
  return !!data && text(data.token) && data.token.length > 0 && text(data.userId) &&
    data.userId.length > 0 && text(data.fullName) && strings(data.towns);
}

const member = (m: any) => text(m.fullName) && (m.towns == null || strings(m.towns));
const event = (e: any) => text(e.title) && text(e.date) && text(e.location) &&
  (e.attendees == null || strings(e.attendees));
const message = (m: any) => text(m.text) && text(m.timestamp) &&
  (m.reactions == null || (Array.isArray(m.reactions) &&
    m.reactions.every((r: any) => r && text(r.userId) && text(r.emoji))));
const index = (v: number, max: number) => Number.isInteger(v) && v >= 0 && v <= max;
export const validShot = (shot: unknown) => Array.isArray(shot) && shot.length === 3 &&
  index(shot[0], 5) && index(shot[1], 4) && index(shot[2], 2);
export const validPlan = (plan: any) => index(plan?.kit, 3) &&
  Array.isArray(plan.shots) && plan.shots.length === 5 && plan.shots.every(validShot) &&
  Array.isArray(plan.dives) && plan.dives.length === 5 && plan.dives.every((lane:number) => index(lane, 2));
export const validMoves = (moves: unknown) => Array.isArray(moves) && moves.every((move, i) =>
  Array.isArray(move) && move.length === 2 && Number.isSafeInteger(move[0]) &&
  move[0] >= 0 && (!i || moves[i-1][0] < move[0]) && [-2,-1,1,2].includes(move[1]));
const match = (m: any) => text(m.peer) && ['received','sent','finished'].includes(m.status) &&
  (m.status !== 'finished' || (Array.isArray(m.score) && m.score.length === 2 &&
    m.score.every((n:number) => index(n,5)) && validPlan(m.mine) && validPlan(m.theirs)));

export function validateResponse(action: string, data: any, messagesOnly = false) {
  switch (action) {
    case 'register':
    case 'login':
      if (!validAccount(data)) throw invalid();
      break;
    case 'pollData':
      if (!rows(data?.messages, m => message(m) && text(m.userId)) ||
          !rows(data?.directMessages, m => message(m) && text(m.fromUserId) && text(m.toUserId))) throw invalid();
      if (!messagesOnly && (!rows(data.events,event) || !rows(data.members,member))) throw invalid();
      if (data.penaltyMatches != null && !rows(data.penaltyMatches,match)) throw invalid();
      break;
    case 'getMembers':
      if (!rows(data,member)) throw invalid();
      break;
    case 'getEvents':
      if (!rows(data,event)) throw invalid();
      break;
    case 'penaltySubmit':
    case 'penaltyCancel':
      if (!rows(data,match)) throw invalid();
      break;
    case 'rushBoard':
    case 'rushSubmit':
      if (!rows(data, r => Number.isSafeInteger(r.distance) && r.distance >= 0 && validMoves(r.moves))) throw invalid();
      break;
    case 'addTownToUser':
    case 'removeTownFromUser':
      if (!strings(data?.towns)) throw invalid();
      break;
  }
}
