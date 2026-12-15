import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Shirt, Users, ChevronRight, Gamepad2, RotateCcw, Smartphone, Trophy, Volume2, VolumeX, X } from 'lucide-react';
import { gasAuth, fetchFromGas } from '../../services/gasService';
import type { Member } from '../../components/DirectMessages';
import type { DM } from '../../components/useOutbox';
import GameSection from '../../components/GameSection';
import { MemberAvatar } from '../../components/ClubUI';
import Field from './Field';
import { makeSound } from './sound';
import { begin, passPhone, read, readBook, resume, store, type Session } from './session';
import { cpuShot, finished, goal, kits, picks, predict, record, score, trophies, turns,
  type Game, type Shot, type Turn } from './rules';
import './penalty.css';

type Props = {members:Member[]; messages:DM[]; games:Game[]|null; peer:string; update:(games:Game[])=>void; back:()=>void; onFocusChange?:(focused:boolean)=>void};

function KitPicker({kit,choose}:{kit:number;choose:(i:number)=>void}) {
  return <div className="pw-kits" role="group" aria-label="Keeper kit">
    {kits.map((k,i)=><button key={k.name} aria-pressed={kit===i} onClick={()=>choose(i)}>
      <i style={{background:k.color}}/>{k.name}</button>)}
  </div>;
}

function Scorecard({history,planning,disabled,onPlay}:{
  history:Turn[]; planning:boolean; disabled:boolean; onPlay:(t:Turn)=>void;
}) {
  const rounds=Math.max(5,Math.ceil(history.length/2));
  const card=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(card.current)card.current.scrollLeft=card.current.scrollWidth;},[rounds]);
  return <div className="pw-card" ref={card} aria-label="Replay a move">
    {['Kick','Dive'].map((role,row)=><div key={role}>
      <small>{role}</small>
      {Array.from({length:rounds},(_,i)=>{
        const t=history[2*i+row];
        const win=t && goal(t)===t.shooting;
        const label=!t?'empty':planning?'set':goal(t)?'goal':'saved';
        return <button key={i} disabled={!t||disabled} aria-label={'Replay '+role+' '+(i+1)+', '+label}
          className={t?planning?'set':win?'won':'lost':''} onClick={()=>onPlay(t)}>
          {!t?i+1:planning||win?<Check size={15}/>:<X size={15}/>}
        </button>;
      })}
    </div>)}
  </div>;
}

export default function PenaltyWars({members,messages,games,peer,update,back,onFocusChange}:Props){
  const uid=gasAuth.getUserId()!;
  const key='ggi_penalty_'+uid;
  const saveKey=key+'_match_'+gasAuth.getActiveTown();
  const [book,setBook]=useState(()=>readBook(key));
  const [kit,setKit]=useState(()=>{const id=read(key+'kit',0);return kits[id]?id:0;});
  const [sound]=useState(makeSound);
  const [audio,setAudio]=useState(()=>read(key+'_audio',true));
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [reflex,setReflex]=useState(()=>!reduce && read(key+'_reflex',true));
  const [match,setMatch]=useState<Session|null>(null);
  const [saved,setSaved]=useState(()=>resume(saveKey));
  const [turn,setTurn]=useState<Turn|null>(null);
  const [replay,setReplay]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [newCups,setNewCups]=useState<string[]>([]);
  const [replace,setReplace]=useState<Session|null>(null);
  const focused = !!match || !!replace;
  useLayoutEffect(() => {
    onFocusChange?.(focused);
    return () => onFocusChange?.(false);
  }, [focused, onFocusChange]);
  const alive=useRef(true);
  const scroll=useRef<HTMLDivElement>(null);
  useEffect(()=>{alive.current=true;return ()=>{alive.current=false;sound.close();};},[sound]);

  const name=(id:string)=>members.find(m=>m.id===id)?.fullName||'Teammate';
  const open=games?.filter(g=>g.status!=='finished')||[];
  const recent=games?.filter(g=>g.status==='finished')||[];
  const friends=members.filter(m=>m.id!==uid && !open.some(g=>g.peer===m.id) &&
    m.towns?.some(t=>t.trim().toLowerCase()===gasAuth.getActiveTown()?.trim().toLowerCase()) &&
    messages.some(d=>d.fromUserId===m.id)&&messages.some(d=>d.toUserId===m.id))
    .sort((a,b)=>Number(b.id===peer)-Number(a.id===peer));
  const local=match?.mode==='local'||match?.mode==='reveal';
  const watching=!!match?.reel.length;
  const planning=match?.mode==='friend'||match?.mode==='local';
  const history=match?.history??[];
  const shooting=history.length%2===0;
  const [a,b]=score(history);
  const rival=local?'Player 2':match?.peer?name(match.peer):'CPU';
  const self=local?'Player 1':'You';
  const currentKit=match?.kit??kit;
  const awayKit=(currentKit+1)%kits.length;
  const result=!!match?.over&&!replay;
  const last=history.at(-1);
  const round=Math.max(1,Math.ceil((history.length+(match?.over?0:1))/2));
  const isReaction=!!match?.reflex&&!reduce;
  const saveGame=(s:Session|null)=>{
    setSaved(s);
    if(!store(saveKey,s))setNotice('Storage is full. Keep the game open to continue.');
  };
  function enter(s:Session) {
    sound.unlock(audio);
    setError('');setNotice('');setReplay(false);setNewCups([]);setReplace(null);
    setMatch(s);
    setTurn(s.reel[s.history.length]??null);
    if(s.mode!=='watch') saveGame(s);
    scroll.current?.scrollTo(0,0);
  }
  function start(s:Session) {
    if(saved && saved.id!==s.id && s.mode!=='watch'){ setReplace(s);return; }
    enter(s);
  }
  function leave(){
    setMatch(null);setError('');setTurn(null);setReplay(false);setReplace(null);
    scroll.current?.scrollTo(0,0);
  }
  function watch(game:Game) {
    if(game.mine&&game.theirs) enter({...begin('watch',game.mine.kit),peer:game.peer,id:game.id,reel:turns(game.mine,game.theirs)});
  }
  function pick(choice:Shot|number){
    if(!match||turn||match.over||watching)return;
    sound.unlock(audio);
    if(shooting||!planning)sound.play('kick');
    setTurn({shooting,shot:typeof choice==='number'?planning?null:cpuShot():choice,
      dive:typeof choice==='number'?choice:planning?-1:match.ai,kit:shooting?awayKit:currentKit});
  }
  function playAgain(t:Turn){
    if(turn||busy)return;
    setReplay(true);setTurn(t);scroll.current?.scrollTo(0,0);
  }
  function done(move:Turn){
    if(!turn||!match)return;
    setTurn(null);
    if(replay){setReplay(false);return;}
    const next=[...history,move];
    const state={...match,history:next};
    if(watching&&next.length<match.reel.length){
      setMatch(state);setTurn(match.reel[next.length]);
      if(local)saveGame(state);
      return;
    }
    if(match.mode==='cpu'?finished(next):next.length===10){
      if(match.mode==='local'){
        const passed=passPhone(state);
        setMatch(passed);saveGame(passed);
        setTurn(passed.reel[0]??null);
      }else{
        state.over=true;
        setMatch(state);
        if(planning)saveGame(state);
        else{
          if(match.mode!=='watch')saveGame(null);
          if(!local){
            const updated=record(book,match.id,next);
            setNewCups(trophies(updated).filter((t,i)=>t.earned&&!trophies(book)[i].earned).map(t=>t.title));
            setBook(updated);store(key,updated);
          }
          const [us,them]=score(next);
          if(us>them||local)sound.play('win');
        }
      }
      scroll.current?.scrollTo(0,0);
    }else{
      if(next.length%2===0)state.ai=predict(next);
      setMatch(state);saveGame(state);
    }
  }
  async function submit(cancel?:Game){
    if(busy)return;
    const id=cancel?.id||match!.id;
    setBusy(true);setError('');
    try{
      const data:Game[]=await fetchFromGas(cancel?'penaltyCancel':'penaltySubmit',{
        matchId:id,targetUserId:cancel?.peer||match?.peer,plan:picks(history,currentKit),reply:match?.reply});
      if(!alive.current||uid!==gasAuth.getUserId())return;
      update(data);
      if(saved?.id===id)saveGame(null);
      const game=data.find(g=>g.id===id);
      if(!cancel&&game?.status==='finished')watch(game);
      else{setNotice(cancel?'Challenge closed.':'Challenge sent. Come back here for the result.');leave();}
    }catch(e){
      setError(e instanceof Error&&!e.message.includes('Unknown action')?e.message:'Friend play needs the new club server. You can still play on this phone.');
    }finally{if(alive.current)setBusy(false);}
  }

  const picker=<KitPicker kit={kit} choose={i=>{setKit(i);store(key+'kit',i);}}/>;
  return <main className="pw">
    <header>
      <button disabled={busy} className="game-back" aria-label={match?'Leave match':'Back to Games'} onClick={match?leave:back}><ArrowLeft size={20}/> {match?'Leave match':'Games'}</button>
      <button aria-label="Game sound" aria-pressed={audio} onClick={()=>{sound.unlock(!audio);setAudio(!audio);store(key+'_audio',!audio);}}>{audio?<Volume2/>:<VolumeX/>}</button>
    </header>
    <div data-tab-scroll="start" className="pw-scroll" ref={scroll}>
    {!match?<fieldset disabled={busy}>
      <div className="pw-cover"><h1>Penalty<br/><em>Wars</em></h1></div>
      <div className="pw-body">
        {notice&&<p className="pw-notice" role="status">{notice}</p>}
        {error&&<p role="alert">{error}</p>}
        {saved&&<button className="pw-primary pw-resume" onClick={()=>enter(saved)}>
          Resume {saved.mode==='cpu'?'vs CPU':saved.peer?'challenge':'two-player match'} <ChevronRight size={18}/></button>}
        <button className="pw-primary" onClick={()=>start(begin('cpu',kit,reflex))}><Gamepad2 size={21}/> Play vs CPU</button>
        <button className="pw-primary pw-secondary" onClick={()=>start(begin('local',kit))}><Smartphone size={18}/> Two players · One phone</button>
        <p>Five kicks each. Take turns shooting and defending.</p>
        <GameSection title="Keeper settings" icon={Shirt}>
          {!reduce&&<div className="pw-style">
            <strong>CPU keeper mode</strong>
            {['Predict','React'].map((text,i)=><button key={text} aria-pressed={reflex===!!i}
              onClick={()=>{setReflex(!!i);store(key+'_reflex',!!i);}}>{text}</button>)}
          </div>}
          <p>{reflex&&!reduce?'Watch the ball and tap a lane before it reaches the goal.':'Choose your dive before the kick. Take as long as you need.'}</p>
          <h2>Keeper kit</h2>{picker}
        </GameSection>
        <GameSection title="Challenges" icon={Users} expanded={!!peer || open.some(g=>g.status==='received')}>
          {open.map(g=><div className="pw-row" key={g.id}>
            <strong>{name(g.peer)}</strong>
            {g.status==='received'?<button onClick={()=>start(saved?.id===g.id?saved:{...begin('friend',kit),peer:g.peer,id:g.id,reply:true})}>Accept</button>:<span>Sent</span>}
            <button onClick={()=>submit(g)}>{g.status==='sent'?'Cancel':'Decline'}</button></div>)}
          {games===null?<p>Friend play needs the latest club server. Both modes above work offline.</p>:<>
            <p>Challenge a teammate from your town after you’ve both sent a direct message. Your picks stay hidden until they reply. Invitations last seven days.</p>
            {!friends.length&&!open.length&&<p>No eligible teammates yet.</p>}
            {friends.map(m=><div className="pw-row" key={m.id}>
              <MemberAvatar name={m.fullName} src={m.avatarUrl}/><strong>{m.fullName}</strong>
              <button onClick={()=>start({...begin('friend',kit),peer:m.id})}>Challenge</button></div>)}
          </>}
          {recent.map(g=><div className="pw-row" key={g.id}><strong>{name(g.peer)}</strong>
            <span>{g.score?.join(' – ')}</span><button onClick={()=>watch(g)}>Watch</button></div>)}
        </GameSection>
        <GameSection title="Trophy room" icon={Trophy}>
          <p>{book.games} matches · {book.wins} wins · {book.goals} goals · {book.saves} saves on this device</p>
          {trophies(book).map(t=><div key={t.title} className="pw-row"><Trophy color={t.earned?'#ffbe42':'#68748a'} size={19}/><strong>{t.title}</strong>{t.earned?'Earned':t.hint}</div>)}
        </GameSection>
      </div>
      {replace&&<div className="pw-confirm" role="dialog" aria-modal="true" aria-label="Replace saved match">
        <div><h2>Replace saved match?</h2><p>Starting this game clears the unfinished match on this phone.</p>
          <button className="pw-primary" onClick={()=>enter(replace)}>Start new match</button>
          <button autoFocus className="pw-link" onClick={()=>setReplace(null)}>Keep saved match</button>
        </div></div>}
    </fieldset>:match.handoff?<div className="pw-body pw-pass">
      <Smartphone size={48}/><h1>Pass the <em>phone</em></h1>
      <p>Player 1’s picks are locked. Player 2, choose your keeper kit and set your five shots and dives. You’ll watch the match together.</p>
      <KitPicker kit={match.kit} choose={i=>setMatch({...match,kit:i})}/>
      <button className="pw-primary" onClick={()=>enter({...match,handoff:false})}>I’m Player 2 · Start</button>
    </div>:<>
      <div className="pw-score"><strong>{self}</strong><b>{planning?'VS':a+' – '+b}</b><strong>{rival}</strong></div>
      <div className="pw-round">{round>5?'Sudden death':watching?'Match replay':planning?local?match.first?'Player 2 picks':'Player 1 picks':'Set your moves':'Shootout'} · Round {round>5?round-5:round} / 5</div>
      {result?<div className="pw-body pw-end">
        <div className="pw-cover"><h1>{planning?'All set':a===b?'Draw':local?(a>b?'P1 wins!':'P2 wins!'):a>b?'Victory!':'Full time'}</h1></div>
        <p>{planning?'Review your moves below before sending.':local?'Player 1 kicks first in each round.':a+' goals · '+(history.length/2-b)+' saves'}</p>
        {newCups.length>0&&<div className="pw-awards"><Trophy size={18}/> {newCups.join(' · ')}</div>}
        {error&&<p role="alert">{error}</p>}
        {planning?<button className="pw-primary" disabled={busy} onClick={()=>submit()}>{busy?'Sending…':match.reply?'Submit & watch':'Send challenge'}</button>:
          <button className="pw-primary" onClick={()=>{leave();if(!saved)enter({...begin(local?'local':match.peer?'friend':'cpu',kit,reflex&&!local&&!match.peer),peer:match.peer});}}>
            {saved?'Keep saved match':match.peer?'Challenge again':'Play again'}</button>}
        <button className="pw-link" disabled={busy} onClick={leave}>Back to lobby</button>
      </div>:<>
        <Field local={local} turn={turn} shooting={turn?.shooting??shooting} kit={turn?.kit??(shooting?awayKit:currentKit)}
          planning={planning} reflex={isReaction} replay={replay} watch={watching} onPick={pick}
          onImpact={move=>{if(!planning)sound.play(goal(move)?'goal':'save');}} onDone={done}/>
        <p className="pw-instruction" aria-live="polite">{replay?'Half-speed replay':watching?local?'Player 1 kicks · Player 2 replies':'Watch both sides of the shootout':shooting?'Swipe the ball toward a target or tap one.':isReaction?'Watch the kick. Tap the lane the ball is heading for.':'Tap left, center or right to cover that lane.'}</p>
      </>}
      <Scorecard history={history} planning={planning} disabled={!!turn||busy} onPlay={playAgain}/>
      {last&&!turn&&<button className="pw-link" disabled={busy} onClick={()=>playAgain(last)}><RotateCcw size={16}/> Replay last move · 0.5×</button>}
    </>}
    </div>
  </main>;
}
