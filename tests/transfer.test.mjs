import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,cleanTask,normalizeState,exportICS} from '../public/assets/core.js';
import {calendarDate,parseCalendar,calendarPreview,importCalendarTasks,encryptBackup,decryptBackup,backupSummary,prepareRestore} from '../public/assets/transfer.js';
const d='2026-12-01',end='2026-12-31';
const cal=(...events)=>['BEGIN:VCALENDAR','VERSION:2.0',...events.flatMap(lines=>['BEGIN:VEVENT',...lines,'END:VEVENT']),'END:VCALENDAR'].join('\r\n');
test('imports timed, floating, all-day, escaped and folded summaries',()=>{
 const p=parseCalendar(cal(['UID:a','DTSTART:20261201T090000','DTEND:20261201T100000','SUMMARY:جلسه\\, اول',' ادامه'],['UID:b','DTSTART;VALUE=DATE:20261202','DTEND;VALUE=DATE:20261203','SUMMARY:روز آزاد']));
 assert.equal(p.events.length,2);assert.equal(p.events[0].title,'جلسه, اولادامه');assert.equal(p.events[0].start,'09:00');assert.equal(p.events[0].estimate,60);
 assert.equal(p.events[1].allDay,true);assert.equal(p.events[1].start,'');assert.equal(p.events[1].estimate,30);
});
test('UTC and supported IANA timezone describe the same instant',()=>{
 const a=calendarDate('20261201T093000Z'),b=calendarDate('20261201T130000',{TZID:'Asia/Tehran'});
 assert.equal(a.instant,b.instant);assert.equal(a.date,b.date);assert.equal(a.time,b.time);
 assert.equal(calendarDate('20261201T090000',{TZID:'Not/AZone'}),null);
 assert.equal(calendarDate('20261101T013000',{TZID:'America/New_York'}),null);
 assert.equal(calendarDate('20260308T023000',{TZID:'America/New_York'}),null);
 assert.equal(calendarDate('20260230T090000Z'),null);
});
test('unsupported recurrence, cross-day, all-day spans and cancellation are reported',()=>{
 const p=parseCalendar(cal(['UID:a','DTSTART:20261201T090000','RRULE:FREQ=DAILY'],['UID:b','DTSTART:20261201T230000','DTEND:20261202T020000'],['UID:c','DTSTART;VALUE=DATE:20261201','DTEND;VALUE=DATE:20261203'],['UID:d','DTSTART:20261201T090000','STATUS:CANCELLED'],['UID:e','DTSTART:bad']));
 assert.equal(p.events.length,0);assert.deepEqual(p.skipped,{recurring:1,invalid:1,unsupported:2,cancelled:1});
 assert.throws(()=>parseCalendar('bad'),/ICS/);
});
test('duration and alarm fields do not replace event metadata',()=>{
 const p=parseCalendar(cal(['UID:a','DTSTART:20261201T090000','DURATION:PT1H15M','SUMMARY:Work','BEGIN:VALARM','DESCRIPTION:Reminder','SUMMARY:Alarm','END:VALARM']));
 assert.equal(p.events[0].estimate,75);assert.equal(p.events[0].title,'Work');
});
test('calendar preview bounds selection and deduplicates UID within and across files',async()=>{
 const p=parseCalendar(cal(['UID:a','DTSTART:20261201T090000','SUMMARY:One'],['UID:a','DTSTART:20261201T100000','SUMMARY:Same'],['UID:b','DTSTART:20270101T090000','SUMMARY:Outside']));
 const s=defaults(),v=await calendarPreview(p,s.tasks,d,end);
 assert.equal(v.items.length,1);assert.equal(v.duplicates,1);assert.equal(v.outside,1);
 const r=importCalendarTasks(s,v.items,[v.items[0].id]);assert.equal(r.created.length,1);assert.equal(s.tasks.length,0);assert.equal(r.tasks[0].start,'09:00');
 const v2=await calendarPreview(p,r.tasks,d,end);assert.equal(v2.items.length,0);assert.equal(v2.duplicates,2);
 assert.equal(importCalendarTasks({...s,tasks:r.tasks},v.items,[v.items[0].id]).created.length,0);
});
test('reimporting native calendar export does not create duplicate tasks',async()=>{
 const t=cleanTask({id:'own id',title:'Native',date:d,start:'09:00',estimate:30});
 const v=await calendarPreview(parseCalendar(exportICS([t])),[t],d,end);assert.equal(v.items.length,0);assert.equal(v.duplicates,1);
});
test('unselected all-day events do not mutate data',async()=>{
 const p=parseCalendar(cal(['UID:x','DTSTART;VALUE=DATE:20261201','SUMMARY:Holiday']));
 const s=defaults(),v=await calendarPreview(p,s.tasks,d,end);assert.equal(importCalendarTasks(s,v.items,[]).created.length,0);
});
test('encrypted backup roundtrips private data, uses random salt and rejects wrong password and tampering',async()=>{
 const s={...defaults(),moods:{[d]:{score:3,note:'private-only-marker',energy:'low',tags:[]}},tasks:[cleanTask({id:'a',title:'کار',date:d})]};
 const pass='testing-only-passphrase';
 const a=await encryptBackup(s,pass),b=await encryptBackup(s,pass);
 assert.notEqual(a.salt,b.salt);assert.notEqual(a.iv,b.iv);assert.ok(!JSON.stringify(a).includes('private-only-marker'));
 assert.deepEqual(await decryptBackup(a,pass),s);
 await assert.rejects(decryptBackup(a,'wrong-passphrase'),/اشتباه/);
 const altered={...a,data:(a.data[0]==='A'?'B':'A')+a.data.slice(1)};await assert.rejects(decryptBackup(altered,pass),/آسیب/);
 await assert.rejects(encryptBackup(s,'short'),/۱۰/);
 await assert.rejects(decryptBackup({...a,iterations:999999999},pass),/پشتیبانی/);
});
test('restore preview shows differences, preserves current records by default and copies settings only on request',()=>{
 const current=defaults(),incoming=defaults();
 current.tasks=[cleanTask({id:'same',title:'Local'}),cleanTask({id:'local',title:'Only local'})];incoming.tasks=[cleanTask({id:'same',title:'File'}),cleanTask({id:'new',title:'New'})];
 current.dailyNotes[d]={intention:'local',reflection:'keep'};incoming.dailyNotes[d]={intention:'file'};
 current.settings.name='Local';incoming.settings.name='File';
 let result=prepareRestore(current,incoming);assert.equal(result.tasks.find(t=>t.id==='same').title,'Local');assert.equal(result.tasks.length,3);assert.equal(result.dailyNotes[d].reflection,'keep');assert.equal(result.settings.name,'Local');
 result=prepareRestore(current,incoming,'file',true);assert.equal(result.tasks.find(t=>t.id==='same').title,'File');assert.equal(result.settings.name,'File');assert.equal(result.dailyNotes[d].reflection,'keep');
 const preview=backupSummary(current,incoming).find(x=>x.key==='tasks');assert.equal(preview.add,1);assert.equal(preview.changed,1);
});
test('restore preserves current running timer and its linked task',()=>{
 const a=defaults(),b=defaults();a.tasks=[cleanTask({id:'active',title:'Active'})];b.tasks=[cleanTask({id:'active',title:'File'})];a.timer={taskId:'active',id:'timer'};
 const result=prepareRestore(a,b,'file');assert.equal(result.timer.id,'timer');assert.equal(result.tasks[0].title,'Active');
});

test('calendar imports map instants to the destination zone and reject ambiguous floating times',()=>{
 const zone={timeZone:'America/New_York'};
 const input=cal(
  ['UID:winter','DTSTART:20260101T020000Z'],
  ['UID:summer','DTSTART;TZID=Europe/Paris:20260701T110000','DTEND;TZID=Europe/Paris:20260701T120000'],
  ['UID:floating','DTSTART:20260701T090000'],
  ['UID:gap','DTSTART:20260308T023000'],
  ['UID:fold','DTSTART:20261101T013000'],
  ['UID:holiday','DTSTART;VALUE=DATE:20260101']
 );
 const parsed=parseCalendar(input,zone);
 assert.deepEqual(parsed.events.map(({uid,date,start})=>[uid,date,start]),[
  ['winter','2025-12-31','21:00'],
  ['summer','2026-07-01','05:00'],
  ['floating','2026-07-01','09:00'],
  ['holiday','2026-01-01','']
 ]);
 assert.equal(parsed.skipped.invalid,2);
});
