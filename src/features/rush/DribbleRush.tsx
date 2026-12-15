import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, CirclePlay, Flag, Lock, Play, RefreshCw, Shirt, Trophy, Volume2, VolumeX, Zap } from 'lucide-react';
import GameSection from '../../components/GameSection';
import type { Member } from '../../components/DirectMessages';
import type { DM, MessageActions } from '../../components/useOutbox';
import { validMoves } from '../../services/responses';
import { fetchFromGas, gasAuth } from '../../services/gasService';
import { loadLocal } from '../soccer/store';
import { makeSound } from '../penalty/sound';
import { RaceField } from './RaceField';
import { kits, equipment, type Gear } from './pitch';
import { levels, today, trial, type Finish, type Race, type Score } from './run';
import './rush.css';

type Props = {
  back:()=>void; focus:(playing:boolean)=>void; members:Member[]; messages:DM[];
  send:MessageActions['send']; challenge?:Race;
};
type Book = {gear:Gear; combo:number; best:number; dodges:number; day?:Finish; kit:number; number:number; sound:boolean};
function read(key:string):Book {
  const initial={gear:{boots:"Volt",ball:"Classic",stadium:"Club field"},combo:0,best:0,dodges:0,kit:0,number:10,sound:true};
  try {
    const saved:Book={...initial,...JSON.parse(localStorage.getItem(key)||'{}')};
    if (!saved.gear || typeof saved.gear !== 'object') saved.gear=initial.gear;
    if (!Number.isInteger(saved.number) || saved.number<1 || saved.number>99) saved.number=10;
    for (const field of ['best','dodges','combo','kit'] as const) {
      if (!Number.isSafeInteger(saved[field]) || saved[field]<0) saved[field]=0;
    }
    if (saved.day && (!validMoves(saved.day.moves) || !Number.isSafeInteger(saved.day.distance))) delete saved.day;
    return saved;
  }
  catch {return initial;}
}

export default function DribbleRush({back,focus,members,messages,send,challenge}:Props) {
  const uid=gasAuth.getUserId()!, town=gasAuth.getActiveTown()!;
  const key='ggi_rush_v1_'+uid;
  const [book,setBook]=useState(()=>read(key));
  const runId=useRef(0);
  const [game,setGame]=useState<ReturnType<typeof trial>>();
  const [result,setResult]=useState<Finish>();
  const [record,setRecord]=useState(false);
  const [target,setTarget]=useState<Race>();
  const [board,setBoard]=useState<Race[]>([]);
  const [boardDay,setBoardDay]=useState('');
  const [pending,setPending]=useState(false);
  const [notice,setNotice]=useState('');
  const [sent,setSent]=useState<string[]>([]);
  const [audio]=useState(makeSound);
  const [trained]=useState(()=>Object.values(loadLocal().logs).some(row=>row.includes('mastery')));
  const request=useRef(0);
  const day=today();
  const daily=book.day?.day===day?book.day:undefined;
  const unlocked=[true,book.best>=75,book.best>=200,trained];
  const kit=unlocked[book.kit]?book.kit:0;
  const names=(id:string)=>id===uid?'You':members.find(m=>m.id===id)?.fullName||'Teammate';
  const friends=members.filter(m=>m.id!==uid && m.towns?.some(t=>t.toLowerCase()===town.toLowerCase())
    && messages.some(d=>d.fromUserId===m.id) && messages.some(d=>d.toUserId===m.id));
  const standings=boardDay===day?board:[];
  const postedRace=standings.find(r=>r.id===challenge?.id);
  const race=challenge?.day===day?postedRace && postedRace.distance>=challenge.distance?postedRace:challenge:undefined;

  function save(changes:Partial<Book>) {
    const next={...book,...changes};
    setBook(next);
    try {localStorage.setItem(key,JSON.stringify(next));}
    catch {setNotice('Phone storage is full. Records will last this session.');}
  }
  async function refresh(score?:Finish) {
    const id=++request.current;
    setPending(true);setNotice('');
    try {
      const rows=await fetchFromGas(score?'rushSubmit':'rushBoard',{day:score?.day??day,moves:score?.moves,town});
      if(id!==request.current)return;
      if(!Array.isArray(rows))throw Error();
      setBoard(rows.map((row:Score & {id:string})=>({...row,day,name:names(row.id)})));
      setBoardDay(day);
      if(score)setNotice('Best run posted to '+town+'.');
    } catch {
      if(id===request.current)setNotice('Town rankings unavailable. You can still play and retry later.');
    } finally {if(id===request.current)setPending(false);}
  }
  useEffect(()=>{void refresh();return ()=>{request.current++;audio.close();};},[]);
  useLayoutEffect(()=>{focus(!!game);return ()=>focus(false);},[game,focus]);

  function start(opponent?:Race) {
    const date=today();
    const ghost=opponent?.day===date?opponent:undefined;
    audio.unlock(book.sound);
    setTarget(ghost);
    runId.current++;
    setGame(trial(date,ghost && ghost!==challenge ? ghost.moves : undefined));
    setResult(undefined);
  }
  function finish(run:Finish) {
    setResult(run);
    const isRecord=run.distance>book.best;
    setRecord(isRecord);
    const improved=!daily || run.distance>daily.distance;
    if(improved)setSent([]);
    save({combo:Math.max(book.combo,run.combo),best:Math.max(book.best,run.distance),dodges:Math.max(book.dodges,run.clears),day:improved?run:daily});
    if(isRecord)audio.play('win');
  }
  const posted=standings.find(r=>r.id===uid);
  const post=daily && (!posted||posted.distance<daily.distance) &&
    <button className="rush-alt" disabled={pending || daily.moves.length>3600 || daily.ticks>36000}
      onClick={()=>refresh(daily)}><Trophy size={17}/>
      {daily.moves.length>3600 || daily.ticks>36000?'Long run · local record':pending?'Checking board…':'Post '+daily.distance+' m & ghost to '+town}</button>;
  if(game)return <RaceField key={runId.current}
    gear={book.gear} game={game} target={target} number={book.number} kit={kit} audio={audio}
    back={()=>setGame(undefined)} restart={()=>start(target)} onFinish={finish}
    results={result&&<>
      {record&&<div className="rush-record"><Trophy/> New personal best</div>}
      <small>{result.hit} · {levels[result.level]}</small>
      <h2>{result.distance} m</h2>
      <p>{result.clears} clear · ×{result.combo} combo · Best {book.best} m</p>
      {target&&<strong>{result.distance>target.distance?'You beat':result.distance===target.distance?'You tied':'Chasing'} {target.name} · {target.distance} m</strong>}
      {post}
      {notice&&<p role="status">{notice}</p>}
    </>}/>;

  return <main className="rush">
    <header><button className="game-back" aria-label="Back to Games" onClick={back}><ArrowLeft size={20}/> Games</button>
      <button aria-label="Game sound" aria-pressed={book.sound} onClick={()=>{audio.unlock(!book.sound);save({sound:!book.sound});}}>
        {book.sound?<Volume2/>:<VolumeX/>}</button></header>
    <div className="rush-scroll" data-tab-scroll="start">
      <div className="rush-hero"><h1>Dribble<br/><em>Rush</em></h1></div>
      <div className="rush-body">
        {(book.best > 0 || daily) && <div className="rush-records">
          <span><b>{daily?.distance??0} m</b>Today</span><span><b>{book.best} m</b>Best run</span><span><b>{book.dodges}</b>Most cleared</span>
        </div>}
        {challenge&&!race&&<p>This challenge ended. A new course is ready.</p>}
        <button className="rush-primary" onClick={()=>start(race)}><Play size={20} fill="currentColor"/>
          {race?'Beat '+race.name+' · '+race.distance+' m':'Start daily run'}</button>
        {daily&&<button className="rush-alt" onClick={()=>start({...daily,id:uid,name:'your ghost'})}>Race my ghost · {daily.distance} m</button>}
        <GameSection title="How to play" icon={CirclePlay}>
          <p>Swipe sideways or tap either side to dodge. Swipe down to slow down, or up to burst through an obstacle. Clear three rows to refill Burst.</p>
          <video className="rush-demo" controls playsInline preload="none" poster="/club/sprint.webp"
            aria-label="Dribble Rush walkthrough with on-screen swipe directions" src="/rush/dribble-rush-walkthrough.mp4"/>
        </GameSection>
        <GameSection title="Leaderboard" icon={Trophy}>
          <div className="rush-row"><strong>{town} · Today</strong>
            <button aria-label="Refresh rankings" disabled={pending} onClick={()=>refresh()}><RefreshCw size={19}/></button></div>
          <p>Same course for everyone. Resets at midnight UTC. Post a run to let your town race your ghost.</p>
          {standings.map((r,i)=><div className="rush-row" key={r.id}><span>{i+1}. {names(r.id)}</span>
            <strong>{r.distance} m</strong><button onClick={()=>start({...r,name:names(r.id)})}><Flag size={15}/> Race</button></div>)}
          {post}
          {notice?<p role="status">{notice}</p>:pending?<p>Checking rankings…</p>:!standings.length&&<p>No scores posted yet.</p>}
        </GameSection>
        {daily&&<GameSection title="Challenge a friend" icon={Zap}>
          <p>Send your best distance in a direct message. Post it to the leaderboard to include a ghost.</p>
          {!friends.length&&<p>Exchange messages with a teammate in this town to challenge them.</p>}
          {friends.map(friend=><div key={friend.id} className="rush-row"><span>{friend.fullName}</span>
            <button disabled={sent.includes(friend.id)} onClick={()=>{
              send('⚽ Dribble Rush · '+daily.day+' · Beat my '+daily.distance+' m!',friend.id);
              setSent([...sent,friend.id]);
            }}>{sent.includes(friend.id)?'Queued':'Send challenge'}</button></div>)}
        </GameSection>}
        <GameSection title="Your kit" icon={Shirt}>
          <div className="rush-kits">{kits.map((k,i)=><button key={k.name} aria-pressed={i===kit} disabled={!unlocked[i]}
            onClick={()=>save({kit:i})}>{unlocked[i]?<Shirt color={k.color} fill={k.color}/>:<Lock size={18}/>}{k.name}</button>)}</div>
          {kits.map((k,i)=>!unlocked[i]&&<p key={k.name}>{k.name} · {k.hint}</p>)}
          <label className="rush-row">Jersey number
            <select value={book.number} onChange={e=>save({number:Number(e.target.value)})}>
              {Array.from({length:99},(_,i)=><option key={i}>{i+1}</option>)}
            </select>
          </label>
          {(['boots','ball','stadium'] as const).map(item=>
            <label key={item} className="rush-row">
              {{boots:'Cleats',ball:'Ball',stadium:'Pitch'}[item]}
              <select value={book.gear[item]} onChange={e=>save({gear:{...book.gear,[item]:e.target.value}})}>
                {equipment[item].map((option,i)=>{
                  const locked=item==='stadium' && i>0 && book.combo<i*3;
                  return <option key={option} value={option} disabled={locked}>{option}{locked?' · ×'+i*3+' combo':''}</option>;
                })}
              </select>
            </label>
          )}
          <p>Best combo · ×{book.combo}</p>
        </GameSection>
      </div>
    </div>
  </main>;
}
