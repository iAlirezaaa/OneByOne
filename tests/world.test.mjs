import test from 'node:test';import assert from 'node:assert/strict';
import {defaults,normalizeState,cleanTask,preferences} from '../public/assets/core.js';
import {formatter,parseCapture,orderTasks,gregorianMonth,languagePicker,worldTaskForm,worldSearchResults} from '../public/assets/world.js';
test('preferences normalize and survive backup without changing existing data',()=>{
 const state=defaults();state.tasks=[cleanTask({id:'a',title:'فارسی · English · Русский'})];state.settings={...state.settings,locale:'ru',density:'compact',quickEstimate:45,taskOrder:'priority',showWellness:false,systemTheme:true,startPage:'week'};
 const copy=normalizeState(JSON.parse(JSON.stringify(state)),true);
 for(const key of Object.keys(preferences()))assert.equal(copy.settings[key],state.settings[key]);
 assert.equal(copy.tasks[0].title,state.tasks[0].title);assert.equal(preferences({locale:'invalid',quickEstimate:999}).locale,'fa');assert.equal(preferences({quickEstimate:999}).quickEstimate,30);
});
test('calendar is Gregorian in EN and RU with leap years and chosen week starts',()=>{
 const m=gregorianMonth('2024-02-13',1);assert.equal(m.days.length,29);assert.equal(m.offset,3);assert.equal(m.previous,'2024-01-01');assert.equal(m.next,'2024-03-01');
 assert.equal(gregorianMonth('2025-12-01',0).next,'2026-01-01');assert.equal(gregorianMonth('2025-01-01',0).previous,'2024-12-01');
 assert.match(formatter('en').date('2026-12-01',{year:'numeric'}),/2026/);assert.match(formatter('ru').duration(65),/1 ч 5 мин/);
});
test('bulk capture validates all lines atomically and keeps punctuation and languages',()=>{
 let i=0;const tasks=parseCapture('- Plan\n• مطالعه\n1. Проверить проект',45,'2026-12-01',()=>String(++i));
 assert.deepEqual(tasks.map(t=>t.title),['Plan','مطالعه','Проверить проект']);assert.ok(tasks.every(t=>t.estimate===45&&t.start===''&&t.date==='2026-12-01'));
 assert.equal(parseCapture('a\n'+'b'.repeat(181),30,''),null);assert.equal(parseCapture(Array(51).fill('a').join('\n'),30,''),null);assert.equal(parseCapture('a',1,''),null);assert.equal(parseCapture('a',30,'bad'),null);
});
test('task sorting preserves inputs and completed tasks stay last',()=>{
 const x=[{id:'a',priority:'low',done:false,start:'12:00'},{id:'b',priority:'important',done:false,start:'11:00'},{id:'c',priority:'important',done:true,start:'09:00'}];
 assert.deepEqual(orderTasks(x,'priority').map(t=>t.id),['b','a','c']);assert.deepEqual(orderTasks(x,'time').map(t=>t.id),['b','a','c']);assert.equal(x[0].id,'a');
});
test('language picker and translated task form escape user content',()=>{
 const s=defaults();s.settings.locale='en';const t=cleanTask({id:'a',title:'<script>alert(1)</script>'});
 assert.match(languagePicker('ru'),/value="ru" selected/);const html=worldTaskForm(s,t,'a',{dialogHeader:x=>'<h2>'+x+'</h2>',button:()=>''});assert.ok(html.includes('Edit task'));assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<script>'));
});

test('planner clock follows the selected zone across midnight and DST',async()=>{
 const {plannerClock}=await import('../public/assets/core.js');
 const settings=preferences({plannerZone:'America/New_York'});
 assert.equal(normalizeState({settings}).settings.plannerZone,settings.plannerZone);
 assert.deepEqual(plannerClock(settings,new Date('2026-03-08T02:00:00Z')),{date:'2026-03-07',minute:1260});
 assert.deepEqual(plannerClock(settings,new Date('2026-03-08T06:59:00Z')),{date:'2026-03-08',minute:119});
 assert.deepEqual(plannerClock(settings,new Date('2026-03-08T07:00:00Z')),{date:'2026-03-08',minute:180});
});
