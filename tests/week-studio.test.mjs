import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,cleanTask} from '../public/assets/core.js';
import {weekDraft,calibration,applyDraft,undoDraft,draftSignature} from '../public/assets/week-studio.js';

const date='2026-11-30', now=new Date(date+'T08:00:00');
const task=(id,opts={})=>cleanTask({id,title:id,date:'',estimate:30,createdAt:'2026-11-01T00:00:00Z',...opts});
const state=(tasks=[],settings={})=>({...defaults(),tasks,settings:{...defaults().settings,capacity:120,buffer:0,startTime:'09:00',endTime:'12:00',...settings}});
test('weekly proposal preserves fixed days and excludes done or running tasks',()=>{
 const s=state([task('fixed',{date,start:'09:00'}),task('done',{done:true}),task('running'),task('free')]);s.timer={taskId:'running'};
 const p=weekDraft(s,date,{balance:false},now);
 assert.deepEqual(p.placements.map(x=>x.id),['free']);assert.equal(p.placements[0].start,'09:35');assert.equal(s.tasks[3].date,'');
});
test('weekly preview reserves gap, daily capacity and existing unscheduled work',()=>{
 const s=state([task('fixed',{date,start:'09:00',estimate:30}),task('reserved',{date,estimate:60}),task('a',{estimate:30}),task('b',{estimate:30})]);
 const p=weekDraft(s,date,{balance:false,gap:10},now);
 assert.equal(p.placements[0].date,date);assert.equal(p.placements[0].start,'09:40');assert.equal(p.placements[1].date,'2026-12-01');
 for(const d of p.days)assert.ok(d.planned+d.added<=d.capacity);
});
test('never books a past day or elapsed time today',()=>{
 const s=state([task('a')]);const p=weekDraft(s,date,{balance:false},new Date(date+'T10:02:01'));
 assert.equal(p.placements[0].date,date);assert.equal(p.placements[0].start,'10:05');assert.equal(weekDraft(s,'2026-11-20',{},now).placements.length,0);
});
test('balance distributes tasks rather than filling only the first day',()=>{
 const s=state([task('a'),task('b'),task('c')]);
 const p=weekDraft(s,date,{balance:true},now);assert.equal(new Set(p.placements.map(x=>x.date)).size,3);
});
test('overdue rescheduling is explicitly optional',()=>{
 const s=state([task('late',{date:'2026-11-28',start:'11:00'}),task('future',{date:'2026-12-01'})]);
 assert.equal(weekDraft(s,date,{},now).total,0);
 const p=weekDraft(s,date,{overdue:true,balance:false},now);assert.equal(p.placements[0].id,'late');assert.equal(p.placements[0].oldStart,'11:00');
});
test('calibration requires sufficient observations, prefers project and clamps outliers',()=>{
 const s=state([task('old',{project:'A',done:true,actual:60}),task('old2',{project:'A',done:true,actual:60})]);
 const a=task('a',{project:'A'});assert.equal(calibration(s,a).samples,0);s.tasks.push(task('old3',{project:'A',done:true,actual:3000}));
 assert.equal(calibration(s,a).minutes,60);assert.equal(calibration(s,a).source,'project');
 assert.equal(calibration(s,task('b',{project:'B'})).samples,0);
 s.tasks.push(task('old4',{done:true,actual:3000}),task('old5',{done:true,actual:3000}));assert.equal(calibration(s,task('b')).factor,2);
});
test('no capacity leaves task unchanged; calibration is opt-in',()=>{
 const s=state([task('a',{estimate:120})],{capacity:60});
 const p=weekDraft(s,date,{},now);assert.equal(p.placements.length,0);assert.equal(p.skipped[0].id,'a');assert.equal(applyDraft(s,p)[0].date,'');
});
test('apply and undo preserve unrelated fields, protect edits and completed tasks',()=>{
 const s=state([task('a'),task('b'),task('c')]);const p=weekDraft(s,date,{balance:false},now);s.tasks=applyDraft(s,p);
 s.tasks[0].title='renamed';s.tasks[1].done=true;s.tasks[2].estimate=50;
 const result=undoDraft(s,p);assert.equal(result.restored,1);assert.equal(result.tasks[0].date,'');assert.equal(result.tasks[0].title,'renamed');assert.equal(result.tasks[1].done,true);assert.equal(result.tasks[2].estimate,50);
});
test('stale draft cannot overwrite a changed estimate or date',()=>{
 const s=state([task('a')]);const p=weekDraft(s,date,{},now);s.tasks[0].estimate=45;
 assert.notEqual(draftSignature(p),draftSignature(weekDraft(s,date,{},now)));assert.equal(applyDraft(s,p)[0].date,'');
});
test('priority order and zero capacity are respected',()=>{
 const s=state([task('low',{priority:'low'}),task('urgent',{urgent:true,priority:'normal'}),task('important',{priority:'important'})]);s.dailyCapacity[date]=0;
 const p=weekDraft(s,date,{balance:false},now);assert.deepEqual(p.placements.map(x=>x.id),['urgent','important','low']);assert.ok(p.placements.every(x=>x.date>date));
});
