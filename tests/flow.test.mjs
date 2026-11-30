import test from 'node:test';import assert from 'node:assert/strict';
import {defaults,cleanTask,normalizeState} from '../public/assets/core.js';
import {dailyFocus,setDailyFocus,quickTask} from '../public/assets/flow.js';
import {nextTask} from '../public/assets/daily-guide.js';
const d='2026-12-01',now=new Date(d+'T10:00:00'),t=(id,extra={})=>cleanTask({id,title:id,date:d,estimate:30,...extra});
const state=(tasks=[])=>({...defaults(),tasks});
test('daily selection validates three distinct same-day tasks and retains notes',()=>{
 const s=state([t('a'),t('b'),t('c'),t('d'),t('later',{date:'2026-12-02'})]);s.dailyNotes[d]={intention:'keep'};
 assert.equal(setDailyFocus(s,d,['a','a']),null);assert.equal(setDailyFocus(s,d,['a','b','c','d']),null);assert.equal(setDailyFocus(s,d,['later']),null);
 const next=setDailyFocus(s,d,['b','a']);assert.deepEqual(dailyFocus(next,d).map(x=>x.id),['b','a']);assert.equal(next.dailyNotes[d].intention,'keep');assert.equal(s.dailyNotes[d].focusIds,undefined);
 const restored=normalizeState(JSON.parse(JSON.stringify(next)),true);assert.equal(dailyFocus(restored,d).length,2);restored.tasks[1].date='2026-12-02';assert.deepEqual(dailyFocus(restored,d).map(x=>x.id),['a']);
});
test('chosen tasks guide attention without overriding appointment, fit or energy',()=>{
 let s=state([t('a',{priority:'important'}),t('b',{energy:'medium'})]);s=setDailyFocus(s,d,['b']);
 assert.equal(nextTask(s,{},now).task.id,'b');assert.equal(nextTask(s,{},now).pinned,true);
 s.tasks[1].energy='high';assert.equal(nextTask(s,{energy:'medium'},now).task.id,'a');
 s.tasks[0].start='09:55';assert.equal(nextTask(s,{},now).task.id,'a');
});
test('quick actions preserve other work and guard active timers',()=>{
 const s=state([t('a',{start:'10:00',actual:12,steps:[{id:'step',title:'Step',done:true}],routineId:'r',routineDate:d}),t('b')]);
 const log=quickTask(s,'a','log',15,d);assert.equal(log.task.actual,27);assert.equal(log.state.sessions.length,0);assert.equal(s.tasks[0].actual,12);
 let n=0;const duplicate=quickTask(s,'a','duplicate',0,d,()=>String(++n));assert.equal(duplicate.task.date,'');assert.equal(duplicate.task.start,'');assert.equal(duplicate.task.actual,0);assert.equal(duplicate.task.routineId,'');assert.equal(duplicate.task.steps[0].done,false);assert.notEqual(duplicate.task.steps[0].id,'step');
 const moved=quickTask(s,'a','move',0,d);assert.equal(moved.task.date,'2026-12-02');assert.equal(moved.task.start,'');assert.equal(moved.task.actual,12);
 s.timer={taskId:'a'};assert.ok(quickTask(s,'a','log',10,d).error);assert.ok(quickTask(s,'a','move',0,d).error);assert.ok(quickTask(s,'b','log',-5,d).error);
});
test('motion preference migrates safely',()=>{assert.equal(normalizeState({...defaults(),settings:{motion:'off'}}).settings.motion,'off');assert.equal(normalizeState({...defaults(),settings:{motion:'invalid'}}).settings.motion,'system');});
