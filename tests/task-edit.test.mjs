import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanTask } from '../public/assets/core.js';
import { mergeTaskEdit, scheduleError } from '../public/assets/task-edit.js';

const base = cleanTask({id:'a',title:'Original',date:'2026-11-30',estimate:30,steps:[
  {id:'one',title:'First',done:true},{id:'two',title:'Second',done:false}
]});

test('notes-only merge preserves the new title, completion and step changes by ID',()=>{
  const latest = {...base,title:'New title',done:true,completedAt:'now',
    steps:[{...base.steps[0],done:false},{...base.steps[1],done:true},{id:'new',title:'Third',done:true}]};
  const {task,conflicts} = mergeTaskEdit(base,latest,{...base,notes:'Draft'},{done:['one']});
  assert.deepEqual(conflicts,[]);
  assert.deepEqual(task,{...latest,notes:'Draft'});
});

test('a different edit of the same field conflicts, the same edit does not',()=>{
  const latest = {...base,title:'Other tab'};
  assert.deepEqual(mergeTaskEdit(base,latest,{...base,title:'This tab'},{done:['one']}).conflicts,
    [['عنوان','Other tab','This tab']]);
  assert.deepEqual(mergeTaskEdit(base,latest,latest,{done:['one']}).conflicts,[]);
  assert.equal(mergeTaskEdit(base,null,base),null);
});

test('an untouched step removed by another tab is not resurrected',()=>{
  const latest = {...base,steps:[base.steps[1]]};
  assert.deepEqual(mergeTaskEdit(base,latest,base,{done:['one']}).task.steps,latest.steps);
  assert.equal(mergeTaskEdit(base,latest,base,{done:[]}).conflicts.length,1);
});

test('step removals and additions preserve other tabs’ steps',()=>{
  const latest = {...base,steps:[...base.steps,{id:'third',title:'Other',done:true}]};
  const options = {done:['one'],remove:['one'],additions:[{id:'fourth',title:'Mine',done:false}]};
  assert.deepEqual(mergeTaskEdit(base,latest,base,options).task.steps.map(s=>s.id),['two','third','fourth']);
  latest.steps[0] = {...base.steps[0],done:false};
  assert.equal(mergeTaskEdit(base,latest,base,options).conflicts.length,1);
});

test('validates the final merged schedule, including independent field changes',()=>{
  const latest = {...base,start:'23:15'};
  const draft = {...base,estimate:60};
  assert.equal(scheduleError(latest),'');
  assert.equal(scheduleError(draft),'');
  assert.match(scheduleError(mergeTaskEdit(base,latest,draft,{done:['one']}).task),/پایان روز/);
  assert.match(scheduleError({...base,date:'',start:'12:00'}),/تاریخ/);
  assert.equal(scheduleError({...latest,estimate:45}),'');
});

test('changing a free project label does not silently drop a new link',()=>{
  const latest = {...base,project:'Linked',projectId:'p1'};
  const draft = {...base,project:'Free'};
  assert.ok(mergeTaskEdit(base,latest,draft,{done:['one']}).conflicts.some(c=>c[0]==='پروژهٔ مرتبط'));
});
