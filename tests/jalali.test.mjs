import test from 'node:test';
import assert from 'node:assert/strict';
import {persianParts,persianMonth,fromPersian,parsePersianDate,persianYearMonths,dateAllowed} from '../public/assets/jalali.js';
import {defaults,cleanTask,shiftDate,dateLabel,escapeHtml} from '../public/assets/core.js';
import {calendarView,occurs} from '../public/assets/compass.js';

test('Nowruz, leap Esfand and year rollover use the same Persian calendar',()=>{
 assert.equal(fromPersian(1403,1,1),'2024-03-20');
 assert.equal(fromPersian(1403,12,30),'2025-03-20');
 assert.equal(fromPersian(1404,1,1),'2025-03-21');
 assert.equal(fromPersian(1404,12,30),null);
 assert.equal(fromPersian(1405,1,1),'2026-03-21');
 assert.deepEqual(persianParts('2026-12-01'),{year:1405,month:9,day:10});
 assert.ok(dateLabel('2026-12-01').includes('آذر'));
});
test('Persian/Arabic/Latin digits work, malformed or impossible dates are rejected',()=>{
 for(const text of ['۱۴۰۵/۰۹/۱۰','١٤٠٥/٠٩/١٠','1405-9-10'])assert.equal(parsePersianDate(text),'2026-12-01');
 for(const text of ['۱۴۰۵/۰۹/۳۱','1405/13/1','1405/00/01','1405/12/0','2026/12/01','bad','1405/9/10 extra','1404/12/30'])assert.equal(parsePersianDate(text),null,text);
});
test('conversion roundtrips each day across several Gregorian and Persian boundaries',()=>{
 for(let i=0;i<800;i++){const d=shiftDate('2024-02-20',i),p=persianParts(d);assert.equal(fromPersian(p.year,p.month,p.day),d);}
});
test('year view generates all twelve months and respects leap year and week start',()=>{
 const a=persianYearMonths(1403,6),b=persianYearMonths(1404,1);
 assert.equal(a.length,12);assert.equal(a.reduce((n,m)=>n+m.days.length,0),366);
 assert.equal(b.reduce((n,m)=>n+m.days.length,0),365);
 assert.equal(a[0].first,'2024-03-20');assert.equal(a[11].next,'2025-03-21');
 assert.equal(a[0].offset,4);assert.equal(b[0].offset,4);
 assert.deepEqual(a.slice(0,6).map(m=>m.days.length),[31,31,31,31,31,31]);
});
test('date constraints remain Gregorian internally and reject values outside limits',()=>{
 const d=fromPersian(1405,9,10);
 assert.equal(dateAllowed(d,'2026-12-01','2026-12-05'),true);
 assert.equal(dateAllowed(d,'2026-12-02',''),false);
 assert.equal(dateAllowed(d,'','2026-11-30'),false);
 assert.equal(dateAllowed('bad'),false);
});
test('month and year views point to the same underlying task dates and real actions',()=>{
 const s=defaults();s.tasks=[cleanTask({id:'one',title:'Work',date:'2026-12-01',estimate:60,done:true})];
 const ui={heading:()=>'<header></header>',button:(l,a)=>'<button data-action="'+a+'">'+l+'</button>',e:escapeHtml,fa:String,dateLabel};
 const month=calendarView(s,'2026-12-01',ui),year=calendarView(s,'2026-12-01',ui,'year');
 assert.ok(month.includes('data-date="2026-12-01"'));assert.ok(month.includes('1 از 1 کار تکمیل شده'));
 assert.equal((year.match(/data-action="calendar-open-month"/g)||[]).length,12);
 assert.ok(year.includes('data-date="2026-11-22"'));
 assert.ok(year.includes('1 از 1 کار انجام شده'));
});
