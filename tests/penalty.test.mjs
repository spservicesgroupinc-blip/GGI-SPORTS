import { test } from 'node:test';
import assert from 'node:assert/strict';
import { score, finished, emptyBook, record, reactToShot, flightTime, goal } from '../src/features/penalty/rules.ts';
import { begin, passPhone } from '../src/features/penalty/session.ts';

const kick = { shot:[3,2,1], dive:2, kit:1, shooting:true };
const save = { ...kick, shooting:false, dive:0 };
const history = dive => Array.from({length:5},()=>[ {...kick,dive:-1}, {...save,shot:null,dive} ]).flat();

test('pass and play locks both sets of choices and awards no practice stats',()=>{
  const first = passPhone({...begin('local',0),history:history(0)});
  assert.ok(first.handoff);
  assert.deepEqual(first.history,[]);
  assert.deepEqual(first.reel,[]);
  const second = passPhone({...first,handoff:false,history:history(2)});
  assert.equal(second.mode,'reveal');
  assert.deepEqual(score(second.reel),[5,0]);
  assert.equal(second.reel[0].kit,1);
  assert.equal(second.reel[1].kit,0);
});

test('the first timely dive counts and late taps cannot turn a miss into a save',()=>{
  const incoming={...save,dive:-2};
  const timely=reactToShot(incoming,0,.22);
  assert.equal(goal(timely),false);
  assert.equal(reactToShot(timely,1,.3),timely);
  assert.equal(goal(reactToShot(incoming,0,flightTime(incoming.shot)*.9)),true);
});

test('sudden death waits for both kicks and replays do not award trophies twice',()=>{
  const tied=Array.from({length:5},()=>[kick,{...save,dive:2}]).flat();
  assert.equal(finished(tied),false);
  assert.equal(finished([...tied,kick]),false);
  const won=[...tied,kick,save];
  assert.equal(finished(won),true);
  assert.equal(finished([...tied,...tied]),true);
  const book=record(emptyBook,'match',won);
  assert.equal(book.saves,1);
  assert.equal(book.wins,1);
  assert.equal(record(book,'match',won),book);
});
