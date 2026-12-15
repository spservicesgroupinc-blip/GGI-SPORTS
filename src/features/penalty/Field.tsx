import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { clamp, flightTime, goal, type Turn, type Shot } from './rules';
import { stadium } from './stadium';

type Point = [number,number];
type Props = {
  turn: Turn|null; shooting:boolean; kit:number; replay:boolean; watch:boolean; planning:boolean;
  onPick:(choice:Shot|number)=>void; onImpact:()=>void; onDone:()=>void;
};
const columns = ['Left','Center','Right'];
const column=(x:number)=>Math.floor(clamp((x-.066)/.868,0,.999)*3);

export default function Field(props:Props) {
  const {turn,shooting,kit,replay,watch,planning,onPick}=props;
  const canvas=useRef<HTMLCanvasElement>(null);
  const callbacks=useRef(props);
  callbacks.current=props;
  const start=useRef<{x:number;y:number;t:number;id:number;bow:number}|null>(null);
  const [aim,setAim]=useState<Point|null>(null);
  const [landed,setLanded]=useState(false);
  const [fallback,setFallback]=useState(false);
  const scene=useRef<ReturnType<typeof stadium>|null>(null);

  useEffect(()=>{
    const node=canvas.current!;
    const lost=()=>setFallback(true);
    node.addEventListener('webglcontextlost',lost);
    scene.current=stadium(node,fallback);
    return ()=>{node.removeEventListener('webglcontextlost',lost);scene.current?.dispose();};
  },[fallback]);

  useEffect(()=>{
    const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame=0, last=0, elapsed=0, impact=false;
    setLanded(false);
    const contact=flightTime(turn?.shot??null);
    function tick(now:number) {
      const dt=last ? Math.min(80,now-last) : 0;
      if(last && dt<(turn ? 14 : 40)) {frame=requestAnimationFrame(tick);return;}
      last=now;
      if (document.hidden) {frame=requestAnimationFrame(tick);return;}
      elapsed+=dt*.001*(replay ? .5 : 1);
      const t=reduce && turn ? elapsed<.25 ? 0 : contact : elapsed;
      scene.current?.draw(turn,Math.min(t,contact+.55),reduce?0:now*.001,kit);
      if(turn && elapsed >= (reduce ? .25 : contact) && !impact) {
        impact=true; setLanded(true); callbacks.current.onImpact();
      }
      if (turn && elapsed >= (reduce ? 1 : contact+.78)) {
        callbacks.current.onDone();return;
      }
      if(!reduce || turn) frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[turn,kit,replay,fallback]);

  const idle = !turn && !watch;
  const point = (e:PointerEvent<HTMLDivElement>):Point=>{
    const rect=e.currentTarget.getBoundingClientRect();
    return [(e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height];
  };
  function down(e:PointerEvent<HTMLDivElement>) {
    if(!idle || !e.isPrimary || e.button!==0) return;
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
    {idle && <>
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
    <div className="pw-call" role="status">
      {replay?'Slow motion':idle ? shooting?'Your kick':'Your save':watch ? shooting?'Your kick':'Their kick':null}
    </div>
    {turn && landed && <div className="pw-verdict">
      {planning ? shooting?'Shot set':'Dive set':goal(turn)?'Goal!':'Saved!'}
    </div>}
  </div>;
}
