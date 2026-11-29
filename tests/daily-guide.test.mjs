import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,cleanTask,escapeHtml} from '../public/assets/core.js';
import {nextTask,carryCandidates,carryPreview,carryApply,guideCard,carryForm} from '../public/assets/daily-guide.js';
const date='2026-11-30', next='2026-12-01', now=new Date(date+'T10:00:00');
const t=(id,opts={})=>cleanTask({id,title:id,date,estimate:30,...opts});
const s=(tasks=[])=>({...defaults(),tasks,settings:{...defaults().settings,capacity:120,buffer:0}});
test('guide chooses a fitting important task without modifying any data',()=>{
 const state=s([t('long',{priority:'important',estimate:60}),t('fit',{priority:'important',estimate:20}),t('low',{priority:'low',estimate:10})]);
 const before=JSON.stringify(state),g=nextTask(state,{minutes:30},now);
 assert.equal(g.task.id,'fit');assert.equal(g.minutes,20);assert.equal(g.partial,false);assert.equal(JSON.stringify(state),before);
});
test('guide protects the active scheduled block and next appointment',()=>{
 const state=s([t('active',{start:'09:50',estimate:30}),t('free',{priority:'important'}),t('future',{start:'10:15',estimate:20})]);
 const g=nextTask(state,{minutes:60},now);assert.equal(g.task.id,'active');assert.equal(g.minutes,15);assert.equal(g.conflicts,false);
 const before=nextTask(s([t('free',{estimate:60}),t('future',{start:'10:15'})]),{minutes:60},now);assert.equal(before.task.id,'free');assert.equal(before.minutes,15);assert.equal(before.partial,true);
});
test('does not start a future timed task even seconds before its start',()=>{
 const state=s([t('free'),t('future',{start:'10:00'})]);assert.equal(nextTask(state,{},new Date(date+'T09:59:59')).kind,'no-time');
});
test('guide excludes future dates, completed and inbox tasks',()=>{
 const state=s([t('future',{date:next}),t('done',{done:true}),t('inbox',{date:''})]);assert.equal(nextTask(state,{},now).kind,'empty');
 assert.equal(nextTask(s([t('later',{start:'11:00'})]),{},now).kind,'no-match');
});
test('energy filter never silently overrides choice',()=>{
 const state=s([t('high',{energy:'high',priority:'important'}),t('low',{energy:'low'})]);
 assert.equal(nextTask(state,{energy:'low'},now).task.id,'low');assert.equal(nextTask(s([t('high',{energy:'high'})]),{energy:'low'},now).kind,'no-match');
 const active=s([t('high',{energy:'high',start:'10:00'}),t('low',{energy:'low'})]);assert.equal(nextTask(active,{energy:'low'},now).kind,'commitment');
});
test('timer blocks second session and respects configured maximum',()=>{
 const state=s([t('work',{estimate:60})]);state.settings.focusMinutes=10;assert.equal(nextTask(state,{minutes:90},now).minutes,10);
 state.timer={taskId:'work'};assert.equal(nextTask(state,{},now).kind,'timer');
});
test('partial start is marked and overlapping active blocks flagged',()=>{
 const g=nextTask(s([t('a',{start:'09:55',estimate:25}),t('b',{start:'10:00',estimate:30})]),{minutes:60},now);
 assert.equal(g.conflicts,true);assert.equal(g.window,20);assert.equal(g.partial,true);
});
test('carry preview considers destination existing work and reserve',()=>{
 const state=s([t('a',{estimate:60,start:'09:00'}),t('b',{estimate:30}),t('done',{done:true}),t('fixed',{date:next,estimate:90,start:'10:00'})]);
 const p=carryPreview(state,date,next,['a','b','done']);assert.equal(p.tasks.length,2);assert.equal(p.minutes,90);assert.equal(p.remaining,-60);
 assert.equal(carryPreview(state,date,date,['a']).valid,false);
});
test('carry preserves active task and unrelated fields, clears only moved start',()=>{
 const state=s([t('a',{start:'09:00',actual:12,notes:'notes'}),t('b',{start:'10:00'}),t('done',{done:true}),t('future',{date:next,start:'11:00'})]);state.timer={taskId:'b'};
 assert.deepEqual(carryCandidates(state,date).map(x=>x.id),['a']);const result=carryApply(state,date,next,['a','a','b','done','future']);
 assert.equal(result.count,1);assert.equal(result.tasks[0].date,next);assert.equal(result.tasks[0].start,'');assert.equal(result.tasks[0].actual,12);assert.equal(result.tasks[0].notes,'notes');assert.equal(result.tasks[1].start,'10:00');assert.equal(result.tasks[3].start,'11:00');assert.equal(state.tasks[0].date,date);
});
test('stale selection does not carry a completed task',()=>{
 const state=s([t('a')]);assert.equal(carryPreview(state,date,next,['a']).tasks.length,1);state.tasks[0].done=true;assert.equal(carryApply(state,date,next,['a']).count,0);
});
test('guide and carry views escape task labels, and offer named real actions',()=>{
 const state=s([t('a',{title:'<img src=x onerror=alert(1)>'})]), g=nextTask(state,{},now);
 const ui={button:(label,action,cls,attrs='')=>'<button data-action="'+action+'" '+attrs+'>'+label+'</button>',icon:()=>'',e:escapeHtml,fa:String,durationLabel:String,dialogHeader:()=>'<h2>جمع‌بندی</h2>'};
 const guide=guideCard(g,{minutes:30,energy:'any'},ui),carry=carryForm(state.tasks,next,ui);
 assert.ok(guide.includes('&lt;img'));assert.ok(carry.includes('&lt;img'));assert.ok(!guide.includes('<img'));assert.ok(!carry.includes('<img'));
 assert.ok(guide.includes('data-action="guide-focus"'));assert.ok(carry.includes('id="carry-submit"'));assert.ok(carry.includes('name="task"'));
});
