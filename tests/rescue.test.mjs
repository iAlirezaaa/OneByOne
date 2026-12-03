import test from 'node:test';
import assert from 'node:assert/strict';
import {rescuePlan} from '../public/assets/rescue.js';
const date='2026-12-03';
const task=(id,estimate,start='')=>({id,date,estimate,start,priority:'normal'});
test('preserves fixed appointments and drafts without changing original tasks',()=>{
  const tasks=[task('fixed',15,'10:10'),task('first',12),task('second',20)];
  const before=structuredClone(tasks);
  const plan=rescuePlan(tasks,date,600,45);
  assert.deepEqual(plan.changes.map(r=>[r.start,r.keep]),[['10:25',true],['',false]]);
  assert.deepEqual(tasks,before);
  const edited=rescuePlan(tasks,date,600,45,{first:{keep:true,minutes:10}});
  assert.deepEqual(edited.changes.map(r=>r.start),['10:00','10:25']);
});
test('rejects forced overflow and respects midnight',()=>{
  const plan=rescuePlan([task('late',20)],date,1435,45,{late:{keep:true,minutes:20}});
  assert.equal(plan.changes[0].invalid,true);
});
import {normalizeState} from '../public/assets/core.js';
import {applyRescue,undoRescue} from '../public/assets/rescue.js';
test('a saved Sites rearrangement can be undone after upgrading',()=>{
  const state=normalizeState({tasks:[{id:'one',title:'A',date,estimate:20},{id:'two',title:'B',date,estimate:40}]});
  const plan=rescuePlan(state.tasks,date,600,30);
  applyRescue(state,plan.changes,date,'2026-12-04');
  const upgraded=normalizeState(JSON.parse(JSON.stringify(state)));
  assert.equal(upgraded.lastRescue.firstId,'one');
  assert.equal(undoRescue(upgraded),0);
  assert.deepEqual(upgraded.tasks.map(t=>[t.date,t.start,t.estimate]),[[date,'',20],[date,'',40]]);
});
