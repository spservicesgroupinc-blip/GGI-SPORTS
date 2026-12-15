import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rushEngine_} from '../src/features/rush/rules.js';

test('Apps Script and phone simulate the same course',()=>{
  const source=readFileSync(new URL('../Code.gs',import.meta.url),'utf8').replaceAll('\r','');
  const rules=readFileSync(new URL('../src/features/rush/rules.js',import.meta.url),'utf8').replaceAll('\r','');
  assert.ok(source.includes(rules.trim().replace('export function','function')));
});

test('same-day replays match exactly through the final speed tier',()=>{
  for(let i=1;i<=14;i++){
    const day='2026-12-'+String(i).padStart(2,'0');
    const game=rushEngine_(day),s=game.state,inputs=[];
    let sawDefender=false;
    while(!s.hit && s.distance<700){
      const row=s.obstacles.filter(o=>o.row===s.passed+1);
      sawDefender ||= row.some(o=>o.defender);
      const open=[0,-1,1].filter(l=>!row.some(o=>o.lane===l));
      const target=open.sort((a,b)=>Math.abs(a-s.lane)-Math.abs(b-s.lane))[0];
      const move=Math.sign(target-s.lane);
      inputs.push(move);
      game.step(move);
    }
    assert.equal(s.hit,'',day);
    assert.equal(s.level,5);
    assert.ok(sawDefender && s.clears>=60);
    const ghost=rushEngine_(day);
    inputs.forEach(m=>ghost.step(m));
    assert.deepEqual(s,ghost.state);
  }
});

test('burst protects a close dribble, slow has a cooldown, and an unattended run ends',()=>{
  const day='2026-12-15';
  const normal=rushEngine_(day), burst=rushEngine_(day),slow=rushEngine_(day);
  for(let t=0;t<190;t++){
    normal.step();
    burst.step(t===120?2:0);
    slow.step(-2);
  }
  assert.ok(normal.state.hit);
  assert.equal(burst.state.hit,'');
  assert.equal(burst.state.clears,1);
  assert.equal(burst.state.charge,1);
  assert.ok(slow.state.cooldown>0);
  assert.equal(slow.state.brake,0);
});
