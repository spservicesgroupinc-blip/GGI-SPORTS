import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readIds,storage} from '../src/lib/storage.ts';
import {validAccount,validateResponse} from '../src/services/responses.ts';
import {begin,resume} from '../src/features/penalty/session.ts';

test('denied phone storage never interrupts startup or read receipts',()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  try {
    Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new Error('unavailable')}});
    assert.deepEqual(readIds('ids'),[]);
    assert.equal(storage.setItem('key','v'),false);
    assert.doesNotThrow(()=>storage.removeItem('key'));
  } finally {
    if(original) Object.defineProperty(globalThis,'localStorage',original);
    else delete globalThis.localStorage;
  }
});

test('invalid saved games and receipts are ignored without losing valid history',()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  try {
    let raw='';
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>raw}});
    raw='{"bad":true}';
    assert.deepEqual(readIds('ids'),[]);
    raw='["a",null,"b"]';
    assert.deepEqual(readIds('ids'),['a','b']);
    const match=begin('cpu',0);
    raw=JSON.stringify(match);
    assert.deepEqual(resume('key'),match);
    raw=JSON.stringify({...match,history:[null]});
    assert.equal(resume('key'),null);
    raw=JSON.stringify({...match,reel:[{shooting:true,dive:1,kit:0,shot:[8,2,1]}]});
    assert.equal(resume('key'),null);
  } finally {
    if(original) Object.defineProperty(globalThis,'localStorage',original);
    else delete globalThis.localStorage;
  }
});

test('only complete session, poll and game data may replace working state',()=>{
  const profile={token:'token',userId:'p1',fullName:'Player',towns:['Town']};
  assert.ok(validAccount(profile));
  assert.throws(()=>validateResponse('login',{...profile,token:null}));
  const partial={messages:[],directMessages:[]};
  assert.doesNotThrow(()=>validateResponse('pollData',partial,true));
  assert.throws(()=>validateResponse('pollData',partial));
  const full={...partial,members:[],events:[],penaltyMatches:[]};
  assert.doesNotThrow(()=>validateResponse('pollData',full));
  assert.throws(()=>validateResponse('pollData',{...full,directMessages:[null]}));
  assert.throws(()=>validateResponse('pollData',{...full,members:[{id:'m',fullName:'M',towns:'bad'}]}));
  assert.throws(()=>validateResponse('penaltySubmit',[{id:'t',peer:'m',status:'finished'}]));
  assert.throws(()=>validateResponse('rushBoard',[{id:'m',distance:12,moves:[[8,1],[5,-1]]}]));
  assert.doesNotThrow(()=>validateResponse('rushBoard',[{id:'m',distance:12,moves:[[5,1],[8,-1]]}]));
});
