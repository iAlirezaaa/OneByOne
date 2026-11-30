import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,normalizeState,cleanTask,cleanGoal,cleanProject,cleanHabit,cleanRoutine,escapeHtml,localDate,weekDates,exportMarkdown} from '../public/assets/core.js';
import {normalizeSearch,habitLink,relatedHabits,taskSearchMatch,globalSearch,integratedWeek,associationPicker,linkedHabitCard,integratedReview,searchResults,mergeBackup} from '../public/assets/integration.js';
const d='2024-04-01',dates=weekDates(d,6);
const state=()=>{
 const s=defaults();
 s.goals=[cleanGoal({id:'g',title:'یادگیری زبان'})];
 s.projects=[cleanProject({id:'p',title:'تمرین زبان',goalId:'g'})];
 s.tasks=[cleanTask({id:'t',title:'تمرین مکالمه',date:d,projectId:'p',done:true,steps:[{id:'step',title:'واژگان'}]})];
 s.habits=[cleanHabit({id:'h',title:'مطالعه',association:'g:g',target:2,dates:[dates[0],dates[1]]}),cleanHabit({id:'hp',title:'شنیدن پادکست',association:'p:p',target:3,dates:[d]})];
 s.routines=[cleanRoutine({id:'r',title:'مرور واژگان',startDate:d,cadence:'weekly'})];
 s.moods={[d]:{score:3,energy:'low',tags:[],note:'private-unique-mood'}};
 s.sleep={[d]:{minutes:420,quality:3,note:'private-unique-sleep'}};
 return s;
};
test('Persian search accepts Arabic letters, digits, diacritics and ZWNJ',()=>{
 assert.equal(normalizeSearch('كِتاب يكم ۱۲۳'),'کتاب یکم 123');
 assert.equal(normalizeSearch('برنامه‌ریزی'),'برنامه ریزی');
});
test('habit associations persist through backups and follow project goal changes',()=>{
 const s=state(),copy=normalizeState(JSON.parse(JSON.stringify(s)),true);
 assert.equal(copy.habits[0].association,'g:g');assert.equal(habitLink(copy,copy.habits[1]).goal.id,'g');
 assert.equal(relatedHabits(copy,'goal','g').length,2);assert.equal(relatedHabits(copy,'project','p').length,1);
 copy.projects[0].goalId='';assert.equal(relatedHabits(copy,'goal','g').length,1);
 assert.equal(cleanHabit({title:'legacy'}).association,'');assert.equal(cleanHabit({title:'bad',association:'x:bad'}).association,'');
});
test('archived habits do not enter current goal progress',()=>{
 const s=state();s.habits[0].archived=true;assert.equal(relatedHabits(s,'goal','g').length,1);s.projects[0].status='archived';assert.equal(relatedHabits(s,'goal','g').length,0);
});
test('global search traverses goals, projects, linked habits, tasks and routines without private mood or sleep notes',()=>{
 const s=state();
 const types=new Set(globalSearch(s,'زبان').items.map(r=>r.kind));
 for(const k of ['goal','project','task','habit'])assert.ok(types.has(k),k);
 assert.ok(globalSearch(s,'واژگان').items.some(r=>r.kind==='task'));assert.ok(globalSearch(s,'واژگان').items.some(r=>r.kind==='routine'));
 assert.ok(globalSearch(s,'تقويم').items.some(r=>r.kind==='route'&&r.id==='calendar'));
 assert.equal(globalSearch(s,'private-unique-mood').total,0);assert.equal(globalSearch(s,'private-unique-sleep').total,0);
 assert.equal(globalSearch(s,'').total,0);
});
test('global search limits results but retains a true total and exact title first',()=>{
 const s=state();s.tasks.push(...Array.from({length:50},(_,i)=>cleanTask({id:'q'+i,title:'تمرین شماره '+i,date:d})));
 const r=globalSearch(s,'تمرین',12);assert.equal(r.items.length,12);assert.ok(r.total>=50);
 s.tasks.push(cleanTask({id:'exact',title:'تمرین'}));assert.equal(globalSearch(s,'تمرین').items[0].id,'exact');
});
test('task search uses current project and goal labels, not only cached project text',()=>{
 const s=state();s.projects[0].title='پروژهٔ تازه';assert.equal(taskSearchMatch(s,s.tasks[0],'پروژه تازه'),true);assert.equal(taskSearchMatch(s,s.tasks[0],'واژگان زبان'),true);
 assert.equal(taskSearchMatch(s,s.tasks[0],'نام نادرست'),false);
});
test('weekly summary counts unique linked habits and excludes future personal check-ins',()=>{
 const s=state();s.moods[dates.at(-1)]={score:4,energy:'',tags:[],note:''};
 const w=integratedWeek(s,d,d);
 assert.equal(w.moodDays,1);assert.equal(w.sleepDays,1);assert.equal(w.elapsed,3);assert.equal(w.habitReached,1);
 assert.equal(w.goals[0].tasks,1);assert.equal(w.goals[0].done,1);assert.equal(w.goals[0].habits,2);assert.equal(w.goals[0].habitReached,1);
});
test('backup merge preserves settings, open timer and separate fields of daily and weekly notes',()=>{
 const a=state(),b=normalizeState({schema:1,tasks:[],dailyNotes:{[d]:{intention:'new'}},reviews:{[d]:{wins:'new'}},moods:{[d]:{score:5}}},true);
 a.dailyNotes[d]={intention:'old',reflection:'keep'};a.reviews[d]={wins:'old',next:'keep'};a.timer={id:'running'};a.settings.name='keep';
 const result=mergeBackup(a,b);assert.deepEqual(result.dailyNotes[d],{intention:'new',reflection:'keep'});assert.deepEqual(result.reviews[d],{wins:'new',next:'keep'});
 assert.equal(result.timer.id,'running');assert.equal(result.settings.name,'keep');assert.equal(result.moods[d].score,5);assert.equal(result.habits.length,2);assert.equal(a.dailyNotes[d].intention,'old');
});
test('backup merges same-id items and routine cursor without regressing generated dates',()=>{
 const a=state(),b=state();a.routines[0].through='2024-04-30';b.routines[0].through=d;b.tasks[0].title='new';
 const result=mergeBackup(a,b);assert.equal(result.tasks.length,1);assert.equal(result.tasks[0].title,'new');assert.equal(result.routines[0].through,'2024-04-30');
});
test('unified plan export includes goal/project path and habits, excludes private check-in notes',()=>{
 const s=state(),out=exportMarkdown(s,d);
 assert.ok(out.includes('یادگیری زبان ← تمرین زبان'));assert.ok(out.includes('عادت‌های روز'));assert.ok(out.includes('شنیدن پادکست'));
 assert.ok(!out.includes('private-unique-mood'));assert.ok(!out.includes('private-unique-sleep'));
});
test('new linked and search UI escapes labels and exposes actual actions',()=>{
 const s=state();s.habits[0].title='<img src=x onerror=alert(1)>';s.goals[0].title='<img goal>';
 const ui={e:escapeHtml,fa:String,button:(l,a,c,attr='')=>'<button data-action="'+a+'" '+attr+'>'+l+'</button>',icon:()=>''};
 const views=[associationPicker(s,s.habits[0],ui),linkedHabitCard(s,'goal','g',d,ui),integratedReview(s,d,ui),searchResults(s,'img',ui)];
 for(const html of views){assert.ok(!html.includes('<img'));assert.ok(html.includes('&lt;img'));}
 assert.ok(views[1].includes('data-action="linked-habit-new"'));assert.ok(views[3].includes('data-action="unified-select"'));
});

test('linked habit filters support a relationship and normalized label search',async()=>{
 const {filterHabits}=await import('../public/assets/rhythm.js');const s=state();
 const r=filterHabits(s.habits,{query:'يادگيري زبان',allowedIds:new Set(['hp']),linkNames:new Map([['hp','یادگیری زبان']])});
 assert.equal(r.total,1);assert.equal(r.items[0].id,'hp');
});
