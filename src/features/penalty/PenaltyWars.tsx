import { useState,useEffect,useRef } from 'react';
import { ArrowLeft, Volume2, VolumeX, Trophy, RotateCcw, Swords } from 'lucide-react';
import { gasAuth,fetchFromGas } from '../../services/gasService';
import type { Member } from '../../components/DirectMessages';
import type { DM } from '../../components/useOutbox';
import { ClubLogo } from '../../components/ClubUI';
import Field from './Field';
import { makeSound } from './sound';
import { cpuShot,emptyBook,finished,goal,kits,matchId,plan,predict,record,score,trophies,turns,type Game,type RecordBook,type Shot,type Turn } from './rules';
import './penalty.css';

type Props={members:Member[]; messages:DM[]; games:Game[]|null; peer:string; update:(games:Game[])=>void; back:()=>void};
type Match={id:string;peer:string;watch:Turn[];reply:boolean};
export default function PenaltyWars({members,messages,games,peer,update,back}:Props){
  const uid=gasAuth.getUserId()!;
  const key='ggi_penalty_'+uid;
  const [book,setBook]=useState<RecordBook>(()=>{try{return JSON.parse(localStorage.getItem(key)||'null')||emptyBook;}catch{return emptyBook;}});
  const [kit,setKit]=useState(()=>Number(localStorage.getItem(key+'kit'))||0);
  const [sound]=useState(makeSound);
  const [audio,setAudio]=useState(true);
  const [match,setMatch]=useState<Match|null>(null);
  const [history,setHistory]=useState<Turn[]>([]);
  const [turn,setTurn]=useState<Turn|null>(null);
  const [replay,setReplay]=useState(false);
  const [result,setResult]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const ai=useRef(1);
  const alive=useRef(true);
  useEffect(()=>{alive.current=true;return ()=>{alive.current=false;sound.close();};},[sound]);
  const name=(id:string)=>members.find(m=>m.id===id)?.fullName||'Teammate';
  const friends=members.filter(m=>m.id!==uid && m.towns?.some(t=>t.toLowerCase()===gasAuth.getActiveTown()?.toLowerCase()) &&
    messages.some(d=>d.fromUserId===m.id)&&messages.some(d=>d.toUserId===m.id))
    .sort((a,b)=>Number(b.id===peer)-Number(a.id===peer));
  const watching=!!match?.watch.length;
  const planning=!!match?.peer&&!watching;
  const shooting=history.length%2===0;
  const [a,b]=score(history);
  const rival=match?.peer?name(match.peer):'CPU';
  const awayKit=(kit+1)%kits.length;
  function start(id='',game?:Game){
    sound.unlock(audio);setHistory([]);setTurn(null);setError('');setResult(false);setReplay(false);
    ai.current=predict([]);
    const watch=game?.mine&&game.theirs?turns(game.mine,game.theirs):[];
    setMatch({id:game?.id||matchId(),peer:id,reply:game?.status==='received',watch});
    if(watch.length)setTurn(watch[0]);
  }
  function pick(choice:Shot|number){
    if(turn||result||watching)return;
    sound.unlock(audio);
    if(shooting)sound.play('kick');
    setTurn({shooting,shot:typeof choice==='number'?planning?null:cpuShot():choice,
      dive:typeof choice==='number'?choice:planning?-1:ai.current,kit:shooting?awayKit:kit});
  }
  function done(){
    if(!turn||!match)return;
    if(replay){setReplay(false);setTurn(null);return;}
    const next=[...history,turn];
    setHistory(next);setTurn(null);
    if(watching&&next.length<match.watch.length){setTurn(match.watch[next.length]);return;}
    if(match.peer?next.length===10:finished(next)){
      setResult(true);
      if(!planning){
        const updated=record(book,match.id,next);
        setBook(updated);
        try{localStorage.setItem(key,JSON.stringify(updated));}catch{}
        const [us,them]=score(next);if(us>them)sound.play('win');
      }
    }else if(next.length%2===0)ai.current=predict(next);
  }
  async function submit(cancel?:Game){
    if(busy)return;
    const id=cancel?.id||match!.id;
    const picks=plan(kit);
    for(const t of history)if(t.shooting)picks.shots.push(t.shot!);else picks.dives.push(t.dive);
    setBusy(true);setError('');
    try{
      const data:Game[]=await fetchFromGas(cancel?'penaltyCancel':'penaltySubmit',{
        matchId:id,targetUserId:cancel?.peer||match?.peer,plan:picks,reply:match?.reply});
      if(!alive.current)return;
      update(data);
      const game=data.find(g=>g.id===id);
      if(!cancel&&game?.status==='finished')start(game.peer,game);
      else setMatch(null);
    }catch(e){
      setError(e instanceof Error&&!e.message.includes('Unknown action')?e.message:'Friend play needs the new club server. Practice is available.');
    }finally{setBusy(false);}
  }
  const gamesOpen=games?.filter(g=>g.status!=='finished')||[];
  const recent=games?.filter(g=>g.status==='finished')||[];
  const last=history.at(-1);
  return <main className="pw">
    <header><button aria-label={match?'Leave match':'Back home'} onClick={()=>{if(match){setMatch(null);setError('');setTurn(null);}else back();}}><ArrowLeft/></button>
      <ClubLogo/><b>Penalty Wars</b>
      <button aria-label="Game sound" aria-pressed={audio} onClick={()=>{sound.unlock(!audio);setAudio(!audio);}}>{audio?<Volume2/>:<VolumeX/>}</button>
    </header>
    {!match?<div className="pw-scroll">
      <div className="pw-cover"><h1>Penalty<br/><em>Wars</em></h1></div>
      <div className="pw-body">
        <button className="pw-primary" onClick={()=>start()}>Play vs CPU <Swords size={20}/></button>
        <p>Five kicks each. Swipe to shoot, then pick a side to defend. Tied? Up to five sudden-death rounds.</p>
        <h2>Keeper kit</h2>
        <div className="pw-kits">{kits.map((k,i)=><button key={k.name} aria-pressed={kit===i} onClick={()=>{setKit(i);localStorage.setItem(key+'kit',String(i));}}>
          <i style={{background:k.color}}/>{k.name}</button>)}</div>
        <h2>Challenges</h2>
        {error&&<p role="alert">{error}</p>}
        {gamesOpen.map(g=><div className="pw-row" key={g.id}>
          <strong>{name(g.peer)}</strong>
          {g.status==='received'?<button onClick={()=>start(g.peer,g)}>Accept</button>:<span>Sent</span>}
          <button disabled={busy} onClick={()=>submit(g)}>{g.status==='sent'?'Cancel':'Decline'}</button></div>)}
        {games===null?<p>Friend play needs the latest club server.</p>:<>
          <p>Pick a teammate you’ve exchanged direct messages with. Set five shots and five dives each. Both plans stay hidden until the reply. Challenges last seven days.</p>
          {friends.filter(m=>!gamesOpen.some(g=>g.peer===m.id)).map(m=><div className="pw-row" key={m.id}>
            <strong>{m.fullName}</strong><button disabled={busy} onClick={()=>start(m.id)}>Challenge</button></div>)}
        </>}
        {recent.map(g=><div className="pw-row" key={g.id}><strong>{name(g.peer)}</strong>
          <span>{g.score?.join(' – ')}</span><button onClick={()=>start(g.peer,g)}>Watch</button></div>)}
        <h2>Trophy room</h2>
        <p>{book.games} matches · {book.wins} wins · {book.goals} goals · {book.saves} saves on this device</p>
        {trophies(book).map(t=><div key={t.title} className="pw-row"><Trophy color={t.earned?'#ffbe42':'#68748a'} size={19}/><strong>{t.title}</strong>{t.earned?'Earned':t.hint}</div>)}
      </div></div>:<div className="pw-scroll">
        <div className="pw-score"><strong>You</strong><b>{planning?'VS':a+' – '+b}</b><strong>{rival}</strong></div>
        <div className="pw-round">{history.length>=10&&!match.peer&&a===b?'Sudden death · ':''}{watching?'Match replay':planning?'Set your moves':'Shootout'} · Round {Math.floor(Math.min(history.length,result?history.length-1:history.length)/2)+1}</div>
        {result&&!replay?<div className="pw-body pw-end">
          <div className="pw-cover"><h1>{planning?'All set':a>b?'Victory!':a===b?'Draw':'Full time'}</h1></div>
          <p>{planning?'Only your teammate can answer. You’ll both see the results after the reply.':a+' goals · '+(history.length/2-b)+' saves'}</p>
          {error&&<p role="alert">{error}</p>}
          {planning?<button className="pw-primary" disabled={busy} onClick={()=>submit()}>{busy?'Sending…':match.reply?'Submit & watch':'Send challenge'}</button>:
            <button className="pw-primary" onClick={()=>start(match.peer)}>Play again</button>}
          <button className="pw-link" onClick={()=>setMatch(null)}>Back to lobby</button>
        </div>:<>
          <Field turn={turn} shooting={turn?.shooting??shooting} kit={turn?.kit??(shooting?awayKit:kit)}
            planning={planning} replay={replay} watch={watching} onPick={pick}
            onImpact={()=>{if(turn&&!planning)sound.play(goal(turn)?'goal':'save');}} onDone={done}/>
          <p className="pw-instruction">{replay?'Half-speed replay':watching?'Watch both sides of the shootout':shooting?'Swipe the ball toward a target or tap one.':'Tap left, center or right to cover that lane.'}</p>
        </>}
        <div className="pw-replays">{history.map((t,i)=><button key={i} disabled={!!turn} aria-label={'Replay turn '+(i+1)}
          className={planning?'':goal(t)===t.shooting?'won':'lost'} onClick={()=>{setReplay(true);setTurn(t);}}>
            {t.shooting?'K':'D'}{1+Math.floor(i/2)}</button>)}</div>
        {last&&!turn&&<button className="pw-link" onClick={()=>{setReplay(true);setTurn(last);}}><RotateCcw size={16}/> Replay last move · 0.5×</button>}
    </div>}
  </main>;
}
