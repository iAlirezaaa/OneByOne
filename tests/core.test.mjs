import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {
  SCHEMA, defaults, cleanTask, normalizeState, localDate, validDate, shiftDate,
  weekStart, weekDates, timeToMinutes, normalizeDigits, escapeHtml, dailyMetrics,
  overlaps, autoSchedule, timerRemaining, finishTimer, exportCSV, exportICS,
} from '../public/assets/core.js';

const date='2026-11-30';
const makeTask=(id, overrides={})=>cleanTask({id,title:`کار ${id}`,date,estimate:30,actual:0,...overrides});
const makeState=(tasks=[],settings={})=>({...defaults(),tasks,settings:{...defaults().settings,...settings}});

// Independent CSV reader: ensures separator and newline payloads remain in one cell.
function readCSV(input) {
  const rows=[];let row=[],cell='',quoted=false;
  const source=input.replace(/^\ufeff/,'');
  for(let i=0;i<source.length;i++) {
    const c=source[i];
    if(c==='"') {
      if(quoted&&source[i+1]==='"'){cell+='"';i++;}
      else quoted=!quoted;
    } else if(c===','&&!quoted){row.push(cell);cell='';}
    else if(c==='\r'&&!quoted&&source[i+1]==='\n'){row.push(cell);rows.push(row);row=[];cell='';i++;}
    else cell+=c;
  }
  row.push(cell);rows.push(row);return rows;
}

test('calendar dates reject rollover and accept leap days',()=>{
  assert.equal(validDate('2024-02-29'),true);
  for(const invalid of ['2026-02-29','2026-04-31','2026-13-01','2026-00-10','2026-11-3','2026-11-30T00:00:00','',null]) assert.equal(validDate(invalid),false,`${invalid}`);
  assert.equal(shiftDate('2026-12-31',1),'2027-01-01');
  assert.equal(shiftDate('2024-03-01',-1),'2024-02-29');
});

test('Saturday, Sunday and Monday week starts preserve weekend boundaries',()=>{
  assert.equal(weekStart('2026-11-27',6),'2026-11-21'); // Friday
  assert.equal(weekStart('2026-11-28',6),'2026-11-28'); // Saturday
  assert.equal(weekStart('2026-11-29',6),'2026-11-28'); // Sunday
  assert.equal(weekStart('2026-11-29',0),'2026-11-29');
  assert.equal(weekStart('2026-11-29',1),'2026-11-23');
  assert.deepEqual(weekDates('2026-11-30',6),['2026-11-28','2026-11-29','2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04']);
});

test('local dates and date shifts survive timezone midnight and DST changes',()=>{
  const moduleURL=new URL('../public/assets/core.js',import.meta.url).href;
  const code=`import {localDate,shiftDate,weekStart} from ${JSON.stringify(moduleURL)}; console.log(JSON.stringify([localDate(new Date('2026-11-30T01:00:00Z')),shiftDate('2026-03-07',2),weekStart('2026-03-09',6)]));`;
  const result=execFileSync(process.execPath,['--input-type=module','-e',code],{env:{...process.env,TZ:'America/New_York'},encoding:'utf8'});
  assert.deepEqual(JSON.parse(result),['2026-11-29','2026-03-09','2026-03-07']);
});

test('Persian and Arabic numerals normalize without changing surrounding text',()=>{
  assert.equal(normalizeDigits('۱۲۳ / ٤٥٦'),'123 / 456');
  assert.equal(cleanTask({title:'کار',estimate:'۴۵',actual:'١٢'}).estimate,45);
  assert.equal(cleanTask({title:'کار',estimate:'۴۵',actual:'١٢'}).actual,12);
  assert.equal(timeToMinutes('23:59'),1439);
  for(const bad of ['24:00','09:60','9:00','-1:00','',null]) assert.equal(timeToMinutes(bad),null);
});

test('task normalization bounds imported values and strips unknown properties',()=>{
  const task=cleanTask({id:'x'.repeat(200),title:'  '+ 'الف'.repeat(100),date:'2026-02-30',start:'99:00',estimate:-4,actual:Infinity,priority:'admin',energy:'infinite',done:'true',urgent:1,project:'p'.repeat(90),notes:'n'.repeat(2000),unexpected:'remove'});
  assert.equal(task.id.length,80);assert.ok(task.title.length<=180);
  assert.equal(task.date,'');assert.equal(task.start,'');assert.equal(task.estimate,5);
  assert.equal(task.actual,0);assert.equal(task.priority,'normal');assert.equal(task.energy,'medium');
  assert.equal(task.done,false);assert.equal(task.urgent,false);assert.equal(task.project.length,60);assert.equal(task.notes.length,1500);
  assert.equal(Object.hasOwn(task,'unexpected'),false);
  assert.equal(cleanTask({title:'   '}),null);assert.equal(cleanTask(null),null);
  assert.equal(escapeHtml('<img src=x onerror="bad"> & \'value\''),'&lt;img src=x onerror=&quot;bad&quot;&gt; &amp; &#39;value&#39;');
});

test('strict JSON import rejects wrong schema and missing task list',()=>{
  for(const input of [null,[],{}, {schema:2,tasks:[]},{schema:'1',tasks:[]},{schema:SCHEMA,tasks:{}}]) assert.throws(()=>normalizeState(input,true),/پشتیبان معتبر/);
  assert.equal(normalizeState({schema:SCHEMA,tasks:[]},true).schema,SCHEMA);
});

test('JSON import keeps one task per id and resets unusable settings',()=>{
  const imported=normalizeState({schema:SCHEMA,tasks:[{id:'same',title:'old'},{id:'same',title:'new'},null,{title:''}],settings:{startTime:'18:00',endTime:'09:00',capacity:-30,buffer:999,weekStart:4,theme:'unknown',focusMinutes:999,breakMinutes:0}},true);
  assert.equal(imported.tasks.length,1);assert.equal(imported.tasks[0].title,'new');
  assert.deepEqual([imported.settings.startTime,imported.settings.endTime],['09:00','18:00']);
  assert.equal(imported.settings.capacity,30);assert.equal(imported.settings.buffer,80);
  assert.equal(imported.settings.weekStart,6);assert.equal(imported.settings.theme,'dark');
  assert.equal(imported.settings.focusMinutes,180);assert.equal(imported.settings.breakMinutes,1);
});

test('JSON date-keyed records ignore invalid and prototype-shaped input',()=>{
  const raw=JSON.parse('{"schema":1,"tasks":[],"dailyCapacity":{"2026-11-30":0,"__proto__":999,"2026-02-30":999},"reviews":{"2026-11-30":{"wins":"پیشرفت","__proto__":{"polluted":true},"invalid-field":"x"}},"__proto__":{"polluted":true}}');
  const state=normalizeState(raw,true);
  assert.deepEqual(state.dailyCapacity,{[date]:0});
  assert.deepEqual(state.reviews[date],{wins:'پیشرفت'});
  assert.equal({}.polluted,undefined);
  assert.equal(Object.hasOwn(state,'__proto__'),false);
});

test('daily metrics honor a deliberately zero-capacity day and its buffer',()=>{
  const state=makeState([makeTask('a',{estimate:60,actual:80,done:true}),makeTask('b',{estimate:30})],{capacity:300,buffer:20});
  let metrics=dailyMetrics(state,date);
  assert.deepEqual([metrics.available,metrics.capacity,metrics.planned,metrics.actual,metrics.done,metrics.percent],[300,240,90,80,1,50]);
  state.dailyCapacity[date]=0;metrics=dailyMetrics(state,date);
  assert.equal(metrics.capacity,0);assert.equal(metrics.remaining,-90);
});

test('overlap detection allows exact boundaries and separates different dates',()=>{
  const tasks=[makeTask('a',{start:'09:00',estimate:60}),makeTask('b',{start:'10:00',estimate:30}),makeTask('c',{start:'09:30',estimate:10}),makeTask('other-day',{date:'2026-12-01',start:'09:30',estimate:60}),makeTask('unscheduled')];
  assert.deepEqual([...overlaps(tasks)].sort(),['a','c']);
});

test('auto scheduling fills genuine gaps, preserves fixed items and respects priority',()=>{
  const state=makeState([makeTask('fixed',{start:'10:00',estimate:60}),makeTask('normal',{estimate:60}),makeTask('important',{estimate:60,priority:'important'})],{capacity:180,buffer:0,startTime:'09:00',endTime:'12:00'});
  const before=JSON.stringify(state);
  const result=autoSchedule(state,date);
  assert.equal(result.count,2);assert.deepEqual(result.skipped,[]);
  assert.equal(result.tasks.find(t=>t.id==='important').start,'09:00');
  assert.equal(result.tasks.find(t=>t.id==='normal').start,'11:00');
  assert.equal(result.tasks.find(t=>t.id==='fixed').start,'10:00');
  assert.equal(overlaps(result.tasks).size,0);assert.equal(JSON.stringify(state),before);
});

test('auto scheduling cannot exceed remaining daily capacity even when the clock has space',()=>{
  const state=makeState([makeTask('fixed',{start:'09:00',estimate:60}),makeTask('fit',{estimate:30}),makeTask('too-much',{estimate:30})],{capacity:120,buffer:20,startTime:'09:00',endTime:'18:00'});
  const result=autoSchedule(state,date);
  assert.equal(result.count,1);assert.equal(result.tasks.find(t=>t.id==='fit').start,'10:00');
  assert.deepEqual(result.skipped,['too-much']);
  assert.ok(result.tasks.filter(t=>t.start).reduce((sum,t)=>sum+t.estimate,0)<=96);
});

test('auto scheduling skips tasks that cannot fit in working hours and handles adjacent busy blocks',()=>{
  const state=makeState([makeTask('a',{start:'09:00',estimate:60}),makeTask('b',{start:'10:00',estimate:60}),makeTask('oversize',{estimate:90}),makeTask('fits',{estimate:30})],{capacity:600,buffer:0,startTime:'09:00',endTime:'12:00'});
  const result=autoSchedule(state,date);
  assert.equal(result.tasks.find(t=>t.id==='fits').start,'11:00');
  assert.deepEqual(result.skipped,['oversize']);assert.equal(result.count,1);
});

test('completed tasks without a clock time still consume the daily budget',()=>{
  const state=makeState([makeTask('done',{done:true,estimate:90}),makeTask('remaining',{estimate:60}),makeTask('tomorrow',{date:'2026-12-01'})],{capacity:120,buffer:0,startTime:'09:00',endTime:'18:00'});
  const result=autoSchedule(state,date);
  assert.equal(result.count,0);assert.deepEqual(result.skipped,['remaining']);
  assert.equal(result.tasks.find(t=>t.id==='done').start,'');assert.equal(result.tasks.find(t=>t.id==='tomorrow').start,'');
});

test('auto scheduling does not allocate work on a zero-capacity day',()=>{
  const state=makeState([makeTask('a')]);state.dailyCapacity[date]=0;
  const result=autoSchedule(state,date);assert.equal(result.count,0);assert.deepEqual(result.skipped,['a']);
});

test('timer countdown uses its persisted deadline and clamps at zero',()=>{
  assert.equal(timerRemaining({deadline:2001,remaining:25},1000),2);
  assert.equal(timerRemaining({deadline:2001,remaining:25},3000),0);
  assert.equal(timerRemaining({deadline:null,remaining:25},3000),25);
  assert.equal(timerRemaining(null,3000),0);
});

test('focus completion is recorded exactly once after persisted reload or stale timer restoration',()=>{
  const now=new Date('2026-11-30T12:00:00Z').getTime();
  const state=makeState([makeTask('a')]);
  const timer={id:'session-1',mode:'focus',total:1500,remaining:1500,deadline:now-1000,taskId:'a',startedAt:new Date(now-1500000).toISOString()};
  state.timer={...timer};finishTimer(state,now);
  assert.equal(state.sessions.length,1);assert.equal(state.sessions[0].minutes,25);
  assert.equal(state.tasks[0].actual,25);assert.equal(state.timer,null);
  const restored=normalizeState(JSON.parse(JSON.stringify(state)),true);
  finishTimer(restored,now+5000);restored.timer={...timer};finishTimer(restored,now+10000);
  assert.equal(restored.sessions.length,1);assert.equal(restored.tasks[0].actual,25);assert.equal(restored.timer,null);
});

test('ending a paused focus records only elapsed time and breaks record no task work',()=>{
  const now=new Date('2026-11-30T12:00:00Z').getTime();
  const state=makeState([makeTask('a')]);
  state.timer={id:'partial',mode:'focus',total:1500,remaining:600,deadline:null,taskId:'a'};
  finishTimer(state,now);assert.equal(state.sessions[0].minutes,15);assert.equal(state.tasks[0].actual,15);
  state.timer={id:'rest',mode:'break',total:300,remaining:0,deadline:null,taskId:'a'};
  finishTimer(state,now);assert.equal(state.sessions.length,1);assert.equal(state.tasks[0].actual,15);
});

test('CSV preserves Persian, quoted separators and multiline fields within cells',()=>{
  const title='نوشتن "داستان", بخش یک\nادامه';
  const csv=exportCSV([makeTask('a',{title})]);const rows=readCSV(csv);
  assert.ok(csv.startsWith('\ufeff'));assert.equal(rows.length,2);assert.equal(rows[1].length,10);
  assert.equal(rows[1][0],title);assert.equal(rows[1][3],'30');
});

test('CSV makes formula-leading text inert including linefeeds, leading spaces and full-width variants',()=>{
  // Spreadsheet import behavior varies; hostile text must visibly receive a text prefix.
  const values=['=1+1','+SUM(1,2)','-1+1','@SUM(1,2)','\t=1+1','\r=1+1','\n=1+1','  =1+1','＝1+1','＋1+1','－1+1','＠SUM(1,2)'];
  for(const value of values) {
    const task=makeTask('x');task.title=value;
    const output=readCSV(exportCSV([task]))[1][0];
    assert.ok(output.startsWith("'")||output.startsWith('\t'),`Unsafe CSV text: ${JSON.stringify(value)}`);
  }
});

test('ICS folds UTF-8 Persian text without breaking characters and escapes multiline text',()=>{
  const title='تمرکز روی طراحی داستان و بازبینی نتیجه؛ '.repeat(8)+'😀';
  const task=makeTask('a',{title,start:'10:00',next:'خط یک\nخط دو; بخش, بعدی\\ادامه'});
  const ics=exportICS([task]);const lines=ics.split('\r\n');
  assert.ok(lines.every(line=>Buffer.byteLength(line,'utf8')<=75));
  const unfolded=ics.replace(/\r\n[ \t]/g,'');
  assert.ok(unfolded.includes(`SUMMARY:${task.title}`));
  assert.ok(unfolded.includes('DESCRIPTION:خط یک\\nخط دو\\; بخش\\, بعدی\\\\ادامه'));
  assert.equal(unfolded.includes('\ufffd'),false);
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
});

test('ICS includes only scheduled open tasks and calculates midnight rollover',()=>{
  const ics=exportICS([makeTask('a',{start:'23:45',estimate:30}),makeTask('done',{start:'10:00',done:true}),makeTask('no-clock'),makeTask('no-date',{date:'',start:'10:00'})]);
  assert.equal(ics.match(/BEGIN:VEVENT/g)?.length,1);
  assert.ok(ics.includes('DTSTART:20261130T234500'));assert.ok(ics.includes('DTEND:20261201T001500'));
});

test('ICS cannot inject extra events through an imported task identifier',()=>{
  const task=makeTask('evil\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nSUMMARY:injected',{start:'10:00'});
  const ics=exportICS([task]);
  assert.equal(ics.match(/(?:^|\r\n)BEGIN:VEVENT(?:\r\n|$)/g)?.length,1);
  assert.equal(ics.match(/(?:^|\r\n)END:VEVENT(?:\r\n|$)/g)?.length,1);
});

test('ICS text does not emit bare carriage returns from imported descriptions',()=>{
  const ics=exportICS([makeTask('a',{start:'10:00',next:'متن\rادامه'})]);
  assert.equal(ics.replace(/\r\n/g,'').includes('\r'),false);
});

test('focus finishing after a late resume is recorded on the planned end date',()=>{
 const state=defaults();
 state.settings.plannerZone='America/New_York';
 const deadline=Date.parse('2026-03-08T04:55:00Z');
 state.timer={id:'late-resume',mode:'focus',total:1500,remaining:1500,deadline,taskId:''};
 finishTimer(state,Date.parse('2026-03-08T05:10:00Z'));
 assert.equal(state.sessions[0].date,'2026-03-07');
 assert.equal(state.sessions[0].at,'2026-03-08T04:55:00.000Z');
 assert.equal(state.sessions[0].minutes,25);
});

test('ICS export preserves floating task times across a device DST transition',()=>{
 const task=makeTask('dst',{date:'2026-03-08',start:'02:30',estimate:60});
 const ics=exportICS([task]);
 assert.match(ics,/^DTSTART:20260308T023000\r?$/m);
 assert.match(ics,/^DTEND:20260308T033000\r?$/m);
});
