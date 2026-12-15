import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { clamp, flightTime, goal, reactToShot, type Turn, type Shot } from './rules';
import { stadium } from './stadium';

type Point = [number,number];
type Props = {
  turn: Turn|null; shooting:boolean; kit:number; replay:boolean; watch:boolean; planning:boolean;
  local:boolean; reflex:boolean; onPick:(choice:Shot|number)=>void; onImpact:(move:Turn)=>void; onDone:(move:Turn)=>void;
};
const columns = ['Left','Center','Right'];
const column=(x:number)=>Math.floor(clamp((x-.066)/.868,0,.999)*3);

export default function Field(props:Props) {
  const {turn,shooting,kit,replay,watch,planning,onPick,reflex}=props;
  const canvas=useRef<HTMLCanvasElement>(null);
  const callbacks=useRef(props);
  callbacks.current=props;
  const start=useRef<{x:number;y:number;t:number;id:number;bow:number}|null>(null);
  const [aim,setAim]=useState<Point|null>(null);
  const [landed,setLanded]=useState(false);
  const [fallback,setFallback]=useState(false);
  const [failed,setFailed]=useState(false);
  const [locked,setLocked]=useState<number|null>(null);
  const reaction=useRef<{turn:Turn;time:number}|null>(null);
  const scene=useRef<ReturnType<typeof stadium>|null>(null);

  useEffect(()=>{
    const node=canvas.current!;
    const lost=()=>setFallback(true);
    node.addEventListener('webglcontextlost',lost);
    try { scene.current=stadium(node,fallback); }
    catch {
      node.removeEventListener('webglcontextlost',lost);
      if (fallback) setFailed(true); else setFallback(true);
      return;
    }
    return ()=>{node.removeEventListener('webglcontextlost',lost);scene.current?.dispose();scene.current=null;};
  },[fallback]);

  useEffect(()=>{
    const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame=0, last=0, elapsed=0, impact=false;
    setLanded(false);setLocked(null);
    reaction.current=turn && reflex && !replay && turn.dive===-2 ? {turn,time:0} : null;
    const contact=flightTime(turn?.shot??null);
    function tick(now:number) {
      const dt=last ? Math.min(80,now-last) : 0;
      if(last && dt<(turn ? 14 : 40)) {frame=requestAnimationFrame(tick);return;}
      last=now;
      if (document.hidden) {frame=requestAnimationFrame(tick);return;}
      elapsed+=dt*.001*(replay ? .5 : 1);
      const t=reduce && turn ? elapsed<.25 ? 0 : contact : elapsed;
      if (reaction.current) reaction.current.time=t;
      const move=reaction.current?.turn??turn;
      try {
        scene.current?.draw(move,Math.min(t,contact+.55),reduce?0:now*.001,kit,planning&&shooting);
      } catch {
        if (fallback) setFailed(true); else setFallback(true);
        return;
      }
      if(turn && elapsed >= (reduce ? .25 : contact) && !impact) {
        impact=true; setLanded(true); callbacks.current.onImpact(move!);
      }
      if (turn && elapsed >= (reduce ? 1 : contact+.78)) {
        callbacks.current.onDone(move!);return;
      }
      if(!reduce || turn) frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[turn,kit,replay,fallback,reflex,planning,shooting]);

  if (failed) throw new Error('Pitch unavailable');
  const idle = !turn && !watch;
  const ready=idle&&reflex&&!shooting;
  const diving=reflex&&!replay&&turn?.dive===-2&&!landed;
  function dive(lane:number) {
    const live=reaction.current;
    if(!live || live.turn.dive!==-2) return;
    live.turn=reactToShot(live.turn,lane,live.time);
    setLocked(live.turn.dive);
  }
  const point = (e:PointerEvent<HTMLDivElement>):Point=>{
    const rect=e.currentTarget.getBoundingClientRect();
    return [(e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height];
  };
  function down(e:PointerEvent<HTMLDivElement>) {
    if(!e.isPrimary || e.button!==0) return;
    if(diving){dive(column(point(e)[0]));return;}
    if(!idle || ready) return;
    const [x,y]=point(e);
    if(y<.16) return;
    start.current={x,y,t:e.timeStamp,id:e.pointerId,bow:0};
    e.currentTarget.setPointerCapture(e.pointerId);
    setAim([x,y]);
  }
  function move(e:PointerEvent<HTMLDivElement>) {
    const first=start.current;
    if(!first||first.id!==e.pointerId) return;
    const [x,y]=point(e);
    if(y<first.y-.08 && y>.48) first.bow=x-first.x;
    setAim([x,y]);
  }
  function up(e:PointerEvent<HTMLDivElement>) {
    const first=start.current;
    if(!first||first.id!==e.pointerId) return;
    start.current=null;setAim(null);
    const [x,y]=point(e);
    if(!idle) return;
    if(!shooting) {onPick(column(x));return;}
    const swipe=first.y-y>.09;
    if(!swipe && (y<.21||y>.52)) return;
    const bend=swipe?Math.round(clamp(2+8*(first.bow-(x-first.x)*.43),0,4)):2;
    const duration=e.timeStamp-first.t;
    onPick([column(x)+(y>.36?3:0),bend,swipe?duration<225?2:duration<510?1:0:1]);
  }
  const active=aim ? column(aim[0])+(shooting && aim[1]>.36 ? 3:0):-1;
  return <div className="pw-field" onPointerDown={down} onPointerMove={move} onPointerUp={up}
    onPointerCancel={()=>{start.current=null;setAim(null);}}>
    <canvas key={Number(fallback)} ref={canvas} aria-hidden="true"/>
    {idle && !ready && <>
      <div className={'pw-targets '+(shooting?'':'is-keeper')}>
        {Array.from({length:shooting?6:3},(_,i)=>
          <button key={i} className={active===i?'selected':''}
            aria-label={shooting?'Shoot '+(i<3?'high ':'low ')+columns[i%3].toLowerCase():'Dive '+columns[i].toLowerCase()}
            onClick={e=>{if(e.detail===0) onPick(shooting?[i,2,1]:i);}}>
            {shooting?<i/>:<span>{columns[i]}</span>}
          </button>)}
      </div>
      {shooting && aim && <svg className="pw-guide" viewBox="0 0 100 125" aria-hidden="true">
        <path d={'M50 103 Q'+(50+(start.current?.bow??0)*84)+' 63 '+(21+active%3*29)+' '+(active<3?38:52)}
          stroke="#ffdc86" fill="none" strokeWidth="1.1" strokeDasharray="2 2" />
      </svg>}
      {shooting && !aim && <div className="pw-flick" aria-hidden="true"><i/><i/></div>}
    </>}
    {ready&&<button className="pw-ready" onClick={()=>onPick(-2)}>Ready to save</button>}
    {diving&&<div className="pw-dive">{columns.map((label,i)=><button key={label} className={locked===i?'locked':''}
      aria-label={'Dive '+label.toLowerCase()} onClick={()=>dive(i)}>{label}</button>)}</div>}
    <div className="pw-call" role="status">
      {replay?'Slow motion':diving?locked===-2?'Too late':locked===null?'Dive!':columns[locked]:idle ? shooting?'Your kick':'Your save':watch ? props.local ? shooting?'Player 1 kicks':'Player 2 kicks':shooting?'Your kick':'Their kick':null}
    </div>
    {turn && landed && <div role="status" className="pw-verdict">
      {planning ? shooting?'Shot set':'Dive set':goal(reaction.current?.turn??turn)?'Goal!':'Saved!'}
    </div>}
  </div>;
}
