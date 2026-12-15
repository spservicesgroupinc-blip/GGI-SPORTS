import { rushEngine_ } from './rules';
import type { Runner } from './pitch';

export type Moves = [number,number][];
export type Score = { distance:number; moves:Moves };
export type Race = Score & { day:string; id:string; name:string };
export type Finish = Score & { day:string; clears:number; hit:string; level:number; ticks:number; combo:number };
export const levels=['Rookie','Starter','Pro','Elite','Legend','Unstoppable'];
export const skills=['Nutmeg','Rainbow','Spin','Step-over'];
export const today=()=>new Date().toISOString().slice(0,10);

export function trial(day:string,ghost?:Moves) {
  const game=rushEngine_(day);
  const rival=ghost && rushEngine_(day);
  const moves:Moves=[];
  const queue:number[]=[];
  let index=0, combo=0, bestCombo=0, lastLane=0, lastTrick=0;
  const recent:Runner[]=[];
  const s=game.state;
  function steer(move:number) {
    if (queue.length<3) queue.push(move);
  }
  function advance() {
    const action=queue.shift() || 0;
    if (action) moves.push([s.tick,action]);
    const previous=s.clears;
    game.step(action);
    if(s.clears>previous){
      // Consecutive cuts or tricks count. Coasting breaks the chain.
      combo=(s.lane!==lastLane || s.tricks!==lastTrick)?combo+1:0;
      bestCombo=Math.max(bestCombo,combo);
      lastLane=s.lane;lastTrick=s.tricks;
    }
    if (ghost && rival && !rival.state.hit) {
      rival.step(ghost[index]?.[0]===rival.state.tick ? ghost[index++][1] : 0);
    }
    // Keep two seconds for the instant replay, independent of run length.
    recent.push({...s,obstacles:s.obstacles.map(o=>({...o}))});
    if (recent.length>120) recent.shift();
  }
  function finish():Finish {
    return { day,moves,distance:Math.floor(s.distance),clears:s.clears,hit:s.hit,level:s.level,ticks:s.tick,combo:bestCombo };
  }
  return {s,get combo(){return combo;},rival:rival?.state,recent,steer,advance,finish};
}
