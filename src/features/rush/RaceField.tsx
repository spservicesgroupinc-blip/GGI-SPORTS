import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Pause, Play, RotateCcw, X } from 'lucide-react';
import { buildPitch, type Runner, type Gear } from './pitch';
import { levels, skills, trial, type Finish, type Race } from './run';
import type { makeSound } from '../penalty/sound';

type Props = {
  gear:Gear; game:ReturnType<typeof trial>; target?:Race; kit:number; number:number;
  audio:ReturnType<typeof makeSound>; onFinish:(result:Finish)=>void;
  back:()=>void; restart:()=>void; results:React.ReactNode;
};
type Status = 'running'|'paused'|'replay'|'done'|'failed';
const controls:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowUp:2,ArrowDown:-2};
const hud=(s:Runner)=>({
  distance:Math.floor(s.distance),level:s.level,clears:s.clears,charge:s.charge,
  skill:s.skill,boost:!!s.boost,brake:!!s.brake,cooldown:Math.ceil(s.cooldown/60),
  speed:Math.round(s.speed*3.6)
});

export function RaceField(props:Props) {
  const {gear,game,target,kit,number,audio,back,restart,results}=props;
  const latest=useRef(props);
  latest.current=props;
  const canvas=useRef<HTMLCanvasElement>(null);
  const touch=useRef<{x:number;y:number;id:number}|null>(null);
  const [status,setStatus]=useState<Status>('running');
  const [info,setInfo]=useState(()=>hud(game.s));
  const pitch=useRef<ReturnType<typeof buildPitch>|null>(null);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(()=>{
    const el=canvas.current!;
    try {
      pitch.current=buildPitch(el,kit,number,reduced,gear);
      pitch.current.render(game.s);
    } catch { setStatus('failed'); }
    const lost=(e:Event)=>{e.preventDefault();setStatus('failed');};
    el.addEventListener('webglcontextlost',lost);
    return ()=>{
      el.removeEventListener('webglcontextlost',lost);
      pitch.current?.dispose();
      pitch.current=null;
    };
  },[game,kit,number,reduced,gear]);

  useEffect(()=>{
    if (!pitch.current || (status!=='running' && status!=='replay')) return;
    let last=0,acc=0,frame=0,played=0,lastHud=0;
    const replay=status==='replay';
    const pause=()=>setStatus(replay?'done':'paused');
    const hidden=()=>{if(document.hidden) pause();};
    const key=(e:KeyboardEvent)=>{
      if (e.key==='Escape') pause();
      if (!replay && controls[e.key]) {
        e.preventDefault();
        if(!e.repeat) game.steer(controls[e.key]);
      }
    };
    const paint=(time:number)=>{
      if (!last) last=time;
      const dt=Math.min(100,time-last);
      last=time;
      if (replay) {
        played+=dt*.03;
        const s=game.recent[Math.min(Math.floor(played),game.recent.length-1)];
        pitch.current?.render(s);
        if(played>=game.recent.length){setStatus('done');return;}
      } else {
        acc+=dt*.06;
        const s=game.s;
        const prev=s.clears,level=s.level,charge=s.charge;
        while(acc>=1&&!s.hit){game.advance();acc--;}
        pitch.current?.render(s,game.rival);
        if (s.hit) {
          audio.play('save');
          latest.current.onFinish(game.finish());
          setInfo(hud(s));
          setStatus('done');
          return;
        }
        if (s.level>level) audio.play('win');
        else if (s.clears>prev) audio.play('kick');
        else if (s.charge<charge) audio.play('goal');
        if(s.tick-lastHud>=4 || s.clears!==prev || charge!==s.charge) {lastHud=s.tick;setInfo(hud(s));}
      }
      frame=requestAnimationFrame(draw);
    };
    const draw = (time:number) => {
      try { paint(time); } catch { setStatus('failed'); }
    };
    frame=requestAnimationFrame(draw);
    window.addEventListener('blur',pause);
    document.addEventListener('visibilitychange',hidden);
    window.addEventListener('keydown',key);
    return ()=>{
      cancelAnimationFrame(frame);
      window.removeEventListener('blur',pause);
      document.removeEventListener('visibilitychange',hidden);
      window.removeEventListener('keydown',key);
      touch.current=null;
    };
  },[status,game,audio]);

  function gesture(e:PointerEvent<HTMLCanvasElement>,up=false) {
    const p=touch.current;
    if(!p || p.id!==e.pointerId || status!=='running') return;
    const x=e.clientX-p.x,y=e.clientY-p.y;
    if (Math.max(Math.abs(x),Math.abs(y))>=21) {
      game.steer(Math.abs(x)>Math.abs(y)?Math.sign(x):-2*Math.sign(y));
    } else if(up) {
      const rect=e.currentTarget.getBoundingClientRect();
      game.steer(p.x-rect.left<rect.width/2?-1:1);
    } else return;
    touch.current=null;
  }
  const active=status==='running';
  return <section className={'rush-field'+(active&&info.boost?' boosting':'')} aria-label="Dribble Rush">
    <canvas ref={canvas} aria-label="Swipe or tap either side to change lanes"
      onPointerDown={e=>{
        if(active && e.isPrimary){
          e.currentTarget.setPointerCapture(e.pointerId);
          touch.current={x:e.clientX,y:e.clientY,id:e.pointerId};
        }
      }} onPointerMove={e=>gesture(e)} onPointerUp={e=>gesture(e,true)} onPointerCancel={()=>touch.current=null}/>
    {active && <>
      <div className="rush-hud">
        <div><small>{levels[info.level]}</small><b>{info.distance} m</b></div>
        <div><small>{target?'Beat '+target.distance+' m':info.speed+' km/h'}</small>
          <strong>{game.combo>=2?'×'+game.combo+' combo':info.clears+' clear'}</strong></div>
        <button aria-label="Pause run" onClick={()=>setStatus('paused')}><Pause fill="currentColor"/></button>
      </div>
      <div className="rush-call">
        {info.boost?skills[info.skill]+'!':info.brake?'Pullback':info.distance<11?'Swipe left or right':info.distance%85<10&&info.level?levels[info.level]+'!':''}
      </div>
      <div className="rush-controls">
        <button aria-label="Left" onClick={()=>game.steer(-1)}><ArrowLeft/></button>
        <button disabled={!!info.cooldown||info.boost} onClick={()=>game.steer(-2)}><ArrowDown/>{info.cooldown?info.cooldown+'s':'Slow'}</button>
        <button className="rush-power" disabled={info.charge<3||info.brake} onClick={()=>game.steer(2)}>
          <ArrowUp/>{info.charge===3?'Burst':info.charge+'/3'}</button>
        <button aria-label="Right" onClick={()=>game.steer(1)}><ArrowRight/></button>
      </div>
    </>}
    {active&&game.rival&&!game.rival.hit&&target&&<span className="rush-gap">
      {Math.abs(game.s.distance-game.rival.distance)<.5?'Level with ghost':Math.round(Math.abs(game.s.distance-game.rival.distance))+' m '+(game.s.distance>game.rival.distance?'ahead':'behind')}
    </span>}
    {status==='replay' && <button className="rush-skip" onClick={()=>{pitch.current?.render(game.s);setStatus('done');}}>Replay · Skip <X size={17}/></button>}
    {status!=='replay' && !active && <div className="rush-overlay"><div className="rush-panel">
      {status==='done'?<>
        {results}
        <button className="rush-primary" onClick={restart}><RotateCcw size={19}/> Run again</button>
        <button className="rush-alt" onClick={()=>setStatus('replay')}><Play size={17}/> Slow-motion replay</button>
      </>:status==='failed'?<>
        <h2>Pitch unavailable</h2><p>3D graphics couldn't start. Check that WebGL is enabled on your phone.</p>
      </>:<>
        <h2>Paused</h2><p>Swipe sideways to dodge. Swipe up to burst through a blocker or down to slow the game.</p>
        <button className="rush-primary" onClick={()=>setStatus('running')}><Play/> Resume</button>
      </>}
      <button className="rush-alt" onClick={back}>{status==='paused'?'End run':'Back to Dribble Rush'}</button>
    </div></div>}
  </section>;
}
