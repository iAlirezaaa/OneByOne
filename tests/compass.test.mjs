import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,normalizeState,cleanTask,cleanGoal,cleanProject,cleanRoutine,cleanSleep,escapeHtml,shiftDate} from '../public/assets/core.js';
import {persianParts,persianMonth,occurs,occurrenceId,materializeRoutines,projectTasks,goalProgress,taskTrace,timeReport,timeCost,calendarView,goalsView,calculatorView} from '../public/assets/compass.js';
const d='2026-11-30';
const task=(id,opts={})=>cleanTask({id,title:id,date:d,estimate:30,...opts});
const routine=(id,opts={})=>cleanRoutine({id,title:id,startDate:d,cadence:'daily',estimate:25,...opts});
test('old backups migrate new collections without losing previous records',()=>{
 const s=normalizeState({schema:1,tasks:[{title:'کار قدیمی',project:'نام آزاد',id:'old'}],habits:[{title:'عادت',id:'h',dates:[d]}],moods:{[d]:{score:3}}},true);
 assert.equal(s.tasks[0].project,'نام آزاد');assert.equal(s.tasks[0].projectId,'');assert.deepEqual(s.tasks[0].steps,[]);assert.equal(s.habits.length,1);assert.equal(s.moods[d].score,3);
 assert.deepEqual(s.goals,[]);assert.deepEqual(s.projects,[]);assert.deepEqual(s.routines,[]);assert.deepEqual(s.sleep,{});
});
test('goals, project relationships and substeps roundtrip with unique identifiers',()=>{
 const g=cleanGoal({id:'g',title:'Goal',horizon:'quarter',why:'why'}),p=cleanProject({id:'p',title:'Project',goalId:'g'});
 const s={...defaults(),goals:[g],projects:[p],tasks:[task('a',{projectId:'p',steps:[{id:'s',title:'one',done:true},{id:'s',title:'two',done:false},{title:'  '}]}),task('b',{projectId:'p',done:true}),task('legacy',{project:'Project'})]};
 const copy=normalizeState(JSON.parse(JSON.stringify(s)),true);
 assert.equal(copy.tasks[0].steps.length,1);assert.equal(copy.tasks[0].steps[0].title,'two');assert.equal(projectTasks(copy,'p').length,2);assert.equal(goalProgress(copy,'g').done,1);
 assert.deepEqual(taskTrace(copy,copy.tasks[0]),{project:'Project',goal:'Goal'});assert.deepEqual(taskTrace(copy,copy.tasks[2]),{project:'Project',goal:''});
});
test('goal progress excludes archived projects and does not mark outcome complete',()=>{
 const s={...defaults(),goals:[cleanGoal({id:'g',title:'G'})],projects:[cleanProject({id:'p',title:'P',goalId:'g',status:'archived'})],tasks:[task('a',{projectId:'p',done:true})]};
 assert.equal(goalProgress(s,'g').tasks.length,0);assert.equal(s.goals[0].status,'active');
});
test('Persian calendar uses real month boundaries and configurable first day',()=>{
 assert.deepEqual(persianParts('2024-03-20'),{year:1403,month:1,day:1});
 const m=persianMonth('2024-04-01',6);assert.equal(m.first,'2024-03-20');assert.equal(m.days.length,31);assert.equal(m.next,'2024-04-20');assert.equal(m.previous,'2024-03-19');
 assert.equal(persianMonth('2024-10-01').days.length,30);
 assert.equal(persianMonth('2024-03-20',1).offset,2);
});
test('daily and weekly routines obey start and inclusive end, monthly clamps short Persian months',()=>{
 const w=routine('w',{cadence:'weekly',startDate:'2026-11-30',endDate:'2026-12-07'});
 assert.equal(occurs(w,'2026-11-30'),true);assert.equal(occurs(w,'2026-12-01'),false);assert.equal(occurs(w,'2026-12-07'),true);assert.equal(occurs(w,'2026-12-14'),false);
 const m=routine('m',{cadence:'monthly',startDate:'2024-09-21'});
 assert.equal(persianParts(m.startDate).day,31);assert.equal(occurs(m,'2024-10-21'),true);assert.equal(occurs(m,'2024-10-20'),false);
});
test('recurrences materialize seven days only and never regenerate deleted or moved occurrences',()=>{
 let s={...defaults(),routines:[routine('r',{startDate:'2026-11-20'})]};const p=materializeRoutines(s,d,7);
 assert.equal(p.count,7);assert.equal(p.tasks[0].date,d);assert.equal(p.routines[0].through,'2026-12-06');assert.equal(s.tasks.length,0);
 s={...s,tasks:p.tasks.slice(1).map((t,i)=>i===0?{...t,date:'2026-12-10'}:t),routines:p.routines};
 assert.equal(materializeRoutines(s,d,7).count,0);const next=materializeRoutines(s,'2026-12-01',7);assert.equal(next.count,1);assert.equal(next.tasks.at(-1).routineDate,'2026-12-07');
 assert.equal(next.tasks.filter(t=>t.routineDate===d).length,0);
});
test('recurrence ids are stable across openings; old missed days never pile up',()=>{
 const s={...defaults(),routines:[routine('r',{startDate:'2025-01-01'})]};
 const a=materializeRoutines(s,d,7),b=materializeRoutines(s,d,7);assert.deepEqual(a.tasks.map(t=>t.id),b.tasks.map(t=>t.id));
 assert.equal(a.tasks[0].id,occurrenceId('r',d));assert.ok(occurrenceId('a'.repeat(80),d).length<=80);
 const paused={...s,routines:[{...s.routines[0],active:false}]};assert.equal(materializeRoutines(paused,d,7).changed,false);
});
test('routines retain distinct occurrences and linked project names, preserve existing edits',()=>{
 const p=cleanProject({id:'p',title:'P'}),r=routine('r',{projectId:'p',endDate:shiftDate(d,1)});
 const old=task('old',{routineId:'r',routineDate:d,date:shiftDate(d,5),title:'Edited'});
 const result=materializeRoutines({...defaults(),projects:[p],routines:[r],tasks:[old]},d,7);
 assert.equal(result.count,1);assert.equal(result.tasks[0].title,'Edited');assert.equal(result.tasks[1].project,'P');assert.equal(result.tasks[1].date,shiftDate(d,1));
});
test('sleep records normalize safely and legacy backups remain valid',()=>{
 assert.equal(cleanSleep({minutes:-1}),null);assert.equal(cleanSleep({minutes:1441}),null);
 const s=normalizeState({...defaults(),sleep:{[d]:{minutes:450,quality:4,note:'note'},bad:{minutes:4},'2026-12-01':{minutes:0,quality:99}}},true);
 assert.equal(s.sleep[d].minutes,450);assert.equal(s.sleep['2026-12-01'].minutes,0);assert.equal(s.sleep['2026-12-01'].quality,0);assert.equal(s.sleep.bad,undefined);
});
test('time report separates focus from actual minutes, counts only selected dates and no missing sleep',()=>{
 const s={...defaults(),tasks:[task('a',{actual:45,done:true,project:'P'}),task('b',{actual:15}),task('outside',{date:'2026-12-01',actual:100})],sessions:[{date:d,minutes:20}],moods:{[d]:{score:3}},sleep:{[d]:{minutes:420}}};
 const r=timeReport(s,d,d);assert.equal(r.planned,60);assert.equal(r.actual,60);assert.equal(r.focus,20);assert.equal(r.sampleActual,45);assert.equal(r.done,1);assert.equal(r.moodCount,1);assert.equal(r.sleepMean,420);
 assert.equal(timeReport(s,'2026-11-29','2026-11-29').sleepMean,null);assert.equal(timeReport(s,d,'2026-11-29'),null);
});
test('separate projects with identical names do not merge statistics',()=>{
 const projects=[cleanProject({id:'p1',title:'same'}),cleanProject({id:'p2',title:'same'})];
 const r=timeReport({...defaults(),projects,tasks:[task('a',{projectId:'p1'}),task('b',{projectId:'p2'})]},d,d);assert.equal(r.groups.length,2);
});
test('time cost uses 52 weeks and does not divide by zero',()=>{
 const r=timeCost(30,5,1000);assert.equal(r.weekly,150);assert.equal(r.monthly,650);assert.equal(r.yearly,7800);assert.equal(r.share,15);assert.equal(timeCost(30,5,0).share,null);
});
test('views escape labels and expose real calendar and task actions',()=>{
 const s={...defaults(),goals:[cleanGoal({id:'g',title:'<img onerror=bad>'})],projects:[cleanProject({id:'p',goalId:'g',title:'P'})],tasks:[task('a',{projectId:'p'})]};
 const ui={heading:()=>'<header></header>',button:(l,a,c,attrs='')=>'<button data-action="'+a+'" '+attrs+'>'+l+'</button>',e:escapeHtml,fa:String,dateLabel:String,durationLabel:String,icon:()=>''};
 const g=goalsView(s,ui);assert.ok(g.includes('&lt;img'));assert.ok(!g.includes('<img'));assert.ok(g.includes('data-action="project-task"'));
 assert.ok(calendarView(s,d,ui).includes('data-action="open-day"'));assert.ok(calculatorView(s,{minutes:30,days:5},ui).includes('id="cost-form"'));
});
