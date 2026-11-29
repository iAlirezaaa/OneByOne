import test from 'node:test';
import assert from 'node:assert/strict';
import {SCHEMA,defaults,cleanHabit,normalizeState,cleanMood,escapeHtml} from '../public/assets/core.js';
import {habitStatus,logHabit,bulkHabits,habitWeek,filterHabits,moodHistory,recordMood,exportMoodCSV,exportHabitCSV,habitQuick,moodCard} from '../public/assets/rhythm.js';
const d='2026-11-30',prev='2026-11-29',future='2026-12-01';
const habit=(id,opts={})=>cleanHabit({id,title:id,target:5,...opts});
test('old habit backups migrate without losing completed days or requiring a new schema',()=>{
 const raw={schema:SCHEMA,tasks:[],habits:[{id:'old',title:'مطالعه',cue:'چای',target:4,dates:[d,prev,d,'bad']}]};
 const s=normalizeState(raw,true);assert.deepEqual(s.habits[0].dates,[prev,d]);assert.equal(s.habits[0].kind,'check');assert.equal(s.habits[0].target,4);assert.deepEqual(s.moods,{});
 assert.deepEqual(normalizeState(JSON.parse(JSON.stringify(s)),true).habits,s.habits);
});
test('more than 100 habits survive backup and page navigation',()=>{
 const many=Array.from({length:245},(_,i)=>habit('h'+i,{title:'habit '+String(i).padStart(3,'0'),category:i%2?'study':'life'}));
 const s=normalizeState({...defaults(),habits:many},true);assert.equal(s.habits.length,245);
 const p=filterHabits(s.habits,{page:999});assert.equal(p.pages,13);assert.equal(p.items.length,5);assert.equal(p.total,245);
 const search=filterHabits(s.habits,{query:'study',page:0});assert.equal(search.total,122);assert.equal(search.items.length,20);
});
test('bulk parser supports line lists and skips duplicates including archived names',()=>{
 const r=bulkHabits('مطالعه\n- زبان\n  زبان  \n1. ورزش\nمطالعه\n\n',[habit('x',{title:'مطالعه',archived:true})],'یادگیری',6);
 assert.equal(r.added.length,2);assert.equal(r.skipped,3);assert.equal(r.added[0].title,'زبان');assert.equal(r.added[0].target,6);assert.equal(r.added[0].category,'یادگیری');
});
test('checkbox habit toggles a past day and refuses future or archived logging',()=>{
 let h=habit('x');h=logHabit(h,d,undefined,d);assert.equal(habitStatus(h,d).done,true);h=logHabit(h,d,undefined,d);assert.equal(habitStatus(h,d).done,false);
 assert.equal(logHabit(h,future,undefined,d),null);assert.equal(logHabit({...h,archived:true},d,undefined,d),null);
});
test('quantity habits record partial amounts, zero, goal success and explicit clearing',()=>{
 let h=habit('water',{kind:'amount',amountGoal:8,unit:'لیوان'});h=logHabit(h,d,3.5,d);assert.deepEqual(habitStatus(h,d),{done:false,recorded:true,amount:3.5});
 h=logHabit(h,d,8,d);assert.equal(habitStatus(h,d).done,true);h=logHabit(h,d,0,d);assert.deepEqual(habitStatus(h,d),{done:false,recorded:true,amount:0});
 h=logHabit(h,d,null,d);assert.deepEqual(habitStatus(h,d),{done:false,recorded:false,amount:null});assert.equal(logHabit(h,d,NaN,d),null);
});
test('historical goal status survives edited target and archive',()=>{
 const h=logHabit(habit('x',{kind:'amount',amountGoal:5}),prev,5,d);
 const edited=cleanHabit({...h,amountGoal:9,archived:true});assert.equal(habitStatus(edited,prev).done,true);assert.equal(habitWeek(edited,[prev,d,future],d).count,1);
 assert.equal(filterHabits([edited],{archived:true}).total,1);assert.equal(filterHabits([edited],{}).total,0);
});
test('habit normalization rejects invalid amounts, days and duplicate identifiers',()=>{
 const s=normalizeState({...defaults(),habits:[habit('same'),{id:'same',title:'new',kind:'amount',dates:[prev,'__proto__'],values:{[d]:5,[future]:-1,'bad':10},amountGoal:9}]});
 assert.equal(s.habits.length,1);assert.equal(s.habits[0].title,'new');assert.deepEqual(s.habits[0].values,{[d]:5});assert.deepEqual(s.habits[0].dates,[prev]);
});
test('mood update preserves optional notes and refuses future dates or invalid ratings',()=>{
 let log=recordMood({},d,{score:4,note:'یادداشت',tags:['work','work','bad'],energy:'low'},d);
 log=recordMood(log,d,{score:2},d);assert.equal(log[d].note,'یادداشت');assert.deepEqual(log[d].tags,['work']);assert.equal(log[d].energy,'low');
 assert.equal(recordMood(log,future,{score:3},d),null);assert.equal(recordMood(log,d,{score:6},d),null);
});
test('mood backup roundtrips, unknown fields removed, old backups load',()=>{
 const raw={...defaults(),moods:{[d]:{score:5,energy:'other',note:'x',tags:['sleep','other'],extra:1},'2026-02-30':{score:3},[prev]:{score:'3'}}};
 const s=normalizeState(raw,true);assert.deepEqual(s.moods,{[d]:{score:5,energy:'',note:'x',tags:['sleep','other']}});
 assert.deepEqual(normalizeState(JSON.parse(JSON.stringify(s)),true).moods,s.moods);
 assert.equal(cleanMood({score:0}),null);
});
test('mood history counts missing days as absent and uses actual calendar dates',()=>{
 const h=moodHistory({[prev]:{score:3},[d]:{score:4}},future,28,d);
 assert.equal(h.dates.length,28);assert.equal(h.dates.at(-1),d);assert.equal(h.count,2);assert.deepEqual(h.entries.map(m=>m.date),[prev,d]);
});
test('exports escape spreadsheet formulas and keep quantified values and score',()=>{
 const h=logHabit(habit('x',{title:'=HYPERLINK("a")',kind:'amount',amountGoal:8}),d,2,d);
 const csv=exportHabitCSV([h]);assert.ok(csv.includes("'=HYPERLINK"));assert.ok(csv.includes('"2","خیر"'));
 const mood=exportMoodCSV({[d]:{score:4,energy:'low',tags:['work'],note:'=1+1'}});
 assert.ok(mood.includes('"4","خوب"'));assert.ok(mood.includes("'=1+1"));
});
test('quick habit and mood cards expose actual actions and escape user content',()=>{
 const state={...defaults(),habits:[habit('x',{title:'<img src=x onerror=alert(1)>'})],moods:{[d]:{score:3,energy:'',note:'',tags:[]}}};
 const ui={button:(l,a,c,attrs='')=>'<button data-action="'+a+'" '+attrs+'>'+l+'</button>',e:escapeHtml,fa:String,icon:()=>''};
 const html=habitQuick(state,d,ui);assert.ok(html.includes('&lt;img'));assert.ok(!html.includes('<img'));assert.ok(html.includes('data-action="rhythm-log"'));
 assert.ok(moodCard(state,d,ui).includes('data-action="mood-score"'));assert.ok(moodCard(state,d,ui).includes('aria-pressed="true"'));
});
