import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import {localDate} from '../public/assets/core.js';
const base='http://127.0.0.1:4173/';
const server=spawn(process.execPath,['scripts/serve.mjs','--host','127.0.0.1','--port','4173'],{stdio:'inherit'});
let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch(base)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({...(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']} : {channel:'chrome'}),headless:true});
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 const errors=[];page.on('pageerror',err=>errors.push(err.message));
 const go=async(route,selector)=>{await page.goto(base+'#/'+route);await page.locator(selector).first().waitFor();};
 const stored=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('hades.onebyone.v1')));
 const click=selector=>page.locator(selector).first().click();
 const submit=async form=>{await click(form+' button[type=submit]');try{await page.locator('#editor').waitFor({state:'hidden',timeout:10000});}catch(err){const detail=await page.locator(form).evaluate(f=>({form:f.id,invalid:[...f.elements].filter(el=>el.willValidate&&!el.validity.valid).map(el=>({id:el.id,value:el.value,message:el.validationMessage})),errors:[...f.querySelectorAll('.form-error')].map(el=>el.textContent)}));throw new Error(JSON.stringify({detail,errors}),{cause:err});}};
 await go('goals','[data-action=goal-new]');
 await click('[data-action=goal-new]');await page.locator('#goal-title').fill('هدف آزمون');await submit('#goal-form');
 await click('[data-action=project-new][data-goal]');await page.locator('#project-title').fill('پروژه آزمون');await submit('#project-form');
 await click('[data-action=project-task]');await page.locator('#task-title').fill('کار آزمون');await click('details.task-steps > summary');await page.locator('#step-titles').fill('قدم یک\nقدم دو');await submit('#task-form');
 let s=await stored();assert.equal(s.goals.length,1);assert.equal(s.projects[0].goalId,s.goals[0].id);assert.equal(s.tasks[0].projectId,s.projects[0].id);assert.equal(s.tasks[0].steps.length,2);
 await click('[data-action=edit-task]');await page.locator('#task-form input[name=stepDone]').first().check();await submit('#task-form');assert.equal((await stored()).tasks[0].steps[0].done,true);
 await click('.compass-goal [data-action=linked-habit-new]');await page.locator('#habit-title').fill('عادت هدف آزمون');await submit('#habit-form');
 s=await stored();assert.equal(s.habits[0].association,'g:'+s.goals[0].id);
 await click('.compass-project [data-action=linked-habit-new]');await page.locator('#habit-title').fill('عادت پروژه آزمون');await submit('#habit-form');
 s=await stored();assert.equal(s.habits[1].association,'p:'+s.projects[0].id);assert.equal(await page.locator('.compass-goal .linked-habit-row').count(),2);
 await click('[data-action=unified-search]');await page.locator('#unified-query').fill('عادت پروژه آزمون');await page.locator('#unified-results [data-kind=habit]').first().waitFor();await click('#unified-results [data-kind=habit]');assert.equal(await page.locator('#habit-title').inputValue(),'عادت پروژه آزمون');await click('#editor [data-action=close-dialog]');
 await go('today','#quick-day-form');await click('.rhythm-quick [data-action=mood-score][data-value="3"]');await click('.mood-card [data-action=mood-edit]');await page.locator('#mood-energy').selectOption('low');await submit('#mood-form');
 await click('[data-action=guide-option][data-key=energy][data-value=low]');assert.equal(await page.locator('.guide-inputs [data-key=energy][data-value=low][aria-pressed=true]').count(),1);
 await click('.rhythm-quick [data-action=rhythm-log]');assert.ok((await stored()).habits.some(h=>h.dates.includes(localDate())));
 await go('review','.integrated-review');assert.ok((await page.locator('.integration-goal-row').first().innerText()).includes('هدف آزمون'));
 await go('routines','[data-action=routine-new]');await click('[data-action=routine-new]');await page.locator('#routine-title').fill('کار تکراری آزمون');await page.locator('#routine-cadence').selectOption('daily');await submit('#routine-form');
 s=await stored();assert.equal(s.tasks.filter(t=>t.routineId).length,7);await page.reload();await page.locator('[data-action=routine-new]').waitFor();assert.equal((await stored()).tasks.filter(t=>t.routineId).length,7);
 await go('calendar','.calendar-grid');assert.ok(await page.locator('.calendar-day').count()>=29);await click('.calendar-day.current');await page.locator('#quick-day-form').waitFor();
 await go('report','[data-action=report-range]');await click('[data-action=sleep-edit]');await page.locator('#sleep-hours').fill('7');await page.locator('#sleep-minutes').fill('30');await submit('#sleep-form');assert.equal((await stored()).sleep[localDate()].minutes,450);
 await go('cost','#cost-form');await page.locator('#cost-minutes').fill('45');await page.locator('#cost-days').fill('5');await click('#cost-form button[type=submit]');assert.ok(await page.locator('.cost-values').innerText());assert.equal((await stored()).tasks.filter(t=>t.routineId).length,7);
 // Persian date selector: direct Persian typing, invalid dates, clear, and calendar views.
 await go('today','#quick-day-form');
 await click('.page-heading [data-action=pick-date]');
 await click('#date-form .jalali-trigger');
 await page.locator('#jump-date-jtext').fill('۱۴۰۴/۱۲/۳۰');
 await click('#date-form [data-jalali=direct]');
 assert.ok((await page.locator('#date-form .jalali-error').innerText()).includes('معتبر'));
 await page.locator('#jump-date-jtext').fill('۱۴۰۵/۰۹/۱۰');await click('#date-form [data-jalali=direct]');
 assert.equal(await page.locator('#jump-date').inputValue(),'2026-12-01');await submit('#date-form');
 await click('.topbar-actions [data-action=add-task]');await page.locator('#task-title').fill('Persian date test');
 await page.locator('#task-date').locator('..').locator('.jalali-trigger').click();
 await click('#task-form [data-jalali=clear]');assert.equal(await page.locator('#task-date').inputValue(),'');
 await page.locator('#task-date').locator('..').locator('.jalali-trigger').click();
 await page.locator('#task-date-jtext').fill('۱۴۰۵/۰۹/۱۰');await click('#task-form [data-jalali=direct]');
 await submit('#task-form');assert.equal((await stored()).tasks.find(t=>t.title==='Persian date test').date,'2026-12-01');
 await go('calendar','.calendar-grid');await click('[data-action=calendar-mode][data-value=year]');assert.equal(await page.locator('.calendar-month-card').count(),12);
 await click('.calendar-month-card.current');await page.locator('.calendar-grid').waitFor();assert.ok(await page.locator('.calendar-day').count()>=29);
 await go('today','#quick-day-form');await click('[data-action=go-today]');
 // Calendar import and encrypted restore through real UI, using synthetic data.
 await go('week','[data-action=calendar-import]');
 const now=localDate(), compact=now.replaceAll('-','');
 const ics=['BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','UID:browser-event-one','DTSTART:'+compact+'T110000','DTEND:'+compact+'T113000','SUMMARY:Calendar test','END:VEVENT','END:VCALENDAR'].join('\r\n');
 const calFile={name:'calendar.ics',mimeType:'text/calendar',buffer:Buffer.from(ics)};
 const beforeImport=(await stored()).tasks.length;
 await page.locator('#calendar-file').setInputFiles(calFile);
 await page.locator('#calendar-range-form').waitFor();await click('#calendar-range-form button[type=submit]');
 await page.locator('#calendar-apply-form').waitFor();await submit('#calendar-apply-form');
 assert.equal((await stored()).tasks.length,beforeImport+1);
 await page.locator('#calendar-file').setInputFiles(calFile);
 await page.locator('#calendar-range-form').waitFor();await click('#calendar-range-form button[type=submit]');
 await page.locator('#calendar-apply-form').waitFor();assert.equal(await page.locator('#calendar-apply-form input[name=calendarItem]').count(),0);await click('#editor [data-action=close-dialog]');
 await go('settings','[data-action=backup-encrypted]');
 await click('[data-action=backup-encrypted]');await page.locator('#backup-password').fill('browser-test-passphrase');await page.locator('#backup-repeat').fill('browser-test-passphrase');
 const downloadPromise=page.waitForEvent('download');await click('#encrypted-backup-form button[type=submit]');const encryptedDownload=await downloadPromise;
 const filePath=await encryptedDownload.path();await page.locator('#editor').waitFor({state:'hidden'});assert.ok(filePath);
 await page.locator('#import-file').setInputFiles(filePath);await page.locator('#decrypt-backup-form').waitFor();await page.locator('#decrypt-password').fill('browser-test-passphrase');await click('#decrypt-backup-form button[type=submit]');await page.locator('#restore-preview-form').waitFor();
 assert.equal(await page.locator('#restore-prefer').inputValue(),'current');await submit('#restore-preview-form');assert.equal((await stored()).tasks.length,beforeImport+1);
 // Real same-origin tabs; reload after every save to verify persisted state.
 const tabs=await browser.newContext();
 const first=await tabs.newPage(),second=await tabs.newPage();
 const tabErrors=[];
 for(const p of [first,second])p.on('pageerror',err=>tabErrors.push(err.message));
 const tabState=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('hades.onebyone.v1')));
 const loaded=p=>p.locator('#quick-day-form').waitFor();
 const quick=async(p,title)=>{await p.locator('#quick-day-title').fill(title);await p.locator('#quick-day-form button[type=submit]').click();await p.waitForFunction(title=>(JSON.parse(localStorage.getItem('hades.onebyone.v1'))?.tasks||[]).some(t=>t.title===title),title);await p.waitForFunction(()=>document.querySelector('#quick-day-title')?.value==='');};
 const row=(p,id)=>p.locator('[data-task="'+id+'"]');
 const edit=async(p,id)=>{await row(p,id).locator('[data-action=edit-task]').first().click();await p.locator('#task-title').waitFor();};
 const save=async p=>{await p.locator('#task-form button[type=submit]').click();await p.locator('#editor').waitFor({state:'hidden'});};
 await first.goto(base+'#/today');await loaded(first);
 await quick(first,'Alpha');await quick(first,'Beta');
 const [a,b]=(await tabState(first)).tasks.map(t=>t.id);
 await edit(first,a);
 await first.locator('.task-advanced > summary').click();
 await first.locator('#task-notes').fill('نوشتهٔ تب اول');
 await second.goto(base+'#/today');await loaded(second);
 await edit(second,a);
 await second.locator('#task-title').fill('Alpha from second tab');
 await save(second);
 await row(second,a).locator('[data-action=toggle-task]').click();
 await second.waitForFunction(id=>JSON.parse(localStorage.getItem('hades.onebyone.v1')).tasks.find(t=>t.id===id).done,a);
 await edit(second,b);
 await second.locator('#task-title').fill('Beta from second tab');await save(second);
 await save(first);
 for(const p of [first,second]){
   await p.reload();await loaded(p);
   const {tasks}=await tabState(p),aa=tasks.find(t=>t.id===a),bb=tasks.find(t=>t.id===b);
   assert.equal(aa.title,'Alpha from second tab');assert.equal(aa.done,true);
   assert.ok(aa.completedAt);assert.equal(aa.notes,'نوشتهٔ تب اول');assert.equal(bb.title,'Beta from second tab');
 }
 // A second edit of the same field cannot silently overwrite. Enter is not consent.
 await edit(first,b);await first.locator('#task-title').fill('My conflicting title');
 await edit(second,b);await second.locator('#task-title').fill('Their conflicting title');await save(second);
 await first.locator('#task-title').press('Enter');
 await first.locator('#task-form-error').filter({hasText:'تب دیگری'}).waitFor();
 assert.equal(await first.locator('#task-title').inputValue(),'My conflicting title');
 assert.equal((await tabState(first)).tasks.find(t=>t.id===b).title,'Their conflicting title');
 await first.locator('#task-title').press('Enter');
 assert.equal((await tabState(first)).tasks.find(t=>t.id===b).title,'Their conflicting title');
 await first.locator('#task-keep-draft').click();
 await first.locator('#editor').waitFor({state:'hidden'});
 assert.equal((await tabState(first)).tasks.find(t=>t.id===b).title,'My conflicting title');
 // An editor left open after a deletion must retain the local draft, never recreate the task.
 await edit(first,b);await first.locator('#task-title').fill('Draft after deletion');
 await edit(second,b);second.once('dialog',d=>d.accept());
 await second.locator('#editor [data-action=delete-task]').click();
 await second.locator('#editor').waitFor({state:'hidden'});
 await first.locator('#task-title').press('Enter');
 await first.locator('#task-form-error').filter({hasText:'دیگر در برنامه نیست'}).waitFor();
 assert.equal(await first.locator('#task-title').inputValue(),'Draft after deletion');
 assert.ok(!(await tabState(first)).tasks.some(t=>t.id===b));
 assert.deepEqual(tabErrors,[]);
 await tabs.close();
 await page.setViewportSize({width:390,height:844});
 for(const [route,selector] of [['tools','.compass-link'],['goals','.compass-goal'],['calendar','.calendar-grid'],['report','.report-range'],['today','#quick-day-form']]){await go(route,selector);const layout=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('#app *')].filter(el=>{const r=el.getBoundingClientRect();return r.width>0&&(r.left< -3||r.right>innerWidth+3)&&!el.closest('.sidebar,.week-board,.habit-table,.rhythm-comparison');}).slice(0,12).map(el=>({tag:el.tagName,cls:String(el.className).slice(0,120),width:Math.round(el.getBoundingClientRect().width)}))}));assert.ok(layout.scrollWidth<=layout.width+3,'Horizontal page overflow on '+route+': '+JSON.stringify(layout));}
 // Isolated Flow experience; no mutation of the earlier scenarios.
 const flowContext=await browser.newContext({viewport:{width:390,height:844}});
 const flow=await flowContext.newPage();
 await flow.goto(base+'#/today');await flow.locator('#quick-day-title').fill('Flow task');
 await flow.locator('#quick-day-form select[name=estimate]').selectOption('15');
 await flow.locator('#quick-day-form button[type=submit]').click();
 await flow.locator('[data-task]').first().waitFor();
 await flow.locator('[data-action=day-focus-edit]').click();
 await flow.locator('#day-focus-form input[name=focusTask]').first().check();
 await flow.locator('#day-focus-form button[type=submit]').click();
 await flow.locator('.flow-priority-row').first().waitFor();
 const flowRow=flow.locator('[data-task]').first();
 await flowRow.locator('[data-action=quick-task-open]').click();
 await flow.locator('#quick-time-minutes').fill('12');
 await flow.locator('#quick-time-form button[type=submit]').click();
 await flow.waitForFunction(()=>JSON.parse(localStorage.getItem('hades.onebyone.v1')).tasks[0].actual===12);
 await flowRow.locator('[data-action=toggle-task]').click();
 await flow.waitForFunction(()=>JSON.parse(localStorage.getItem('hades.onebyone.v1')).tasks[0].done);
 await flow.locator('.flow-priority-row .task-checkbox[aria-pressed=true]').waitFor();
 await flow.goto(base+'#/settings');await flow.locator('#setting-motion').selectOption('off');await flow.locator('#settings-form button[type=submit]').click();
 assert.equal(await flow.locator('html').getAttribute('data-motion'),'off');
 await flow.goto(base+'#/today');await flow.locator('.flow-priorities').waitFor();
 assert.equal(await flow.locator('.flow-page-enter').count(),0);
 assert.ok(await flow.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+3));
 await flowContext.close();
 const globalContext=await browser.newContext({viewport:{width:390,height:844}});
 const globalPage=await globalContext.newPage(),globalErrors=[];globalPage.on('pageerror',err=>globalErrors.push(err.message));
 await globalPage.goto(base+'#/today');await globalPage.locator('[data-language-picker]').selectOption('en');
 await globalPage.locator('html[lang=en][dir=ltr]').waitFor();
 await globalPage.locator('#quick-day-title').fill('English · فارسی · Русский');
 await globalPage.locator('#quick-day-form select[name=estimate]').selectOption('45');
 await globalPage.locator('#quick-day-form button[type=submit]').click();
 await globalPage.locator('#task-list [data-task]').first().waitFor();
 await globalPage.locator('#task-list [data-action=edit-task]').first().click();
 await globalPage.locator('#task-form').waitFor();
 assert.equal(await globalPage.locator('#task-title').inputValue(),'English · فارسی · Русский');
 assert.equal(await globalPage.locator('#editor').getAttribute('lang'),'en');
 await globalPage.locator('#editor [data-action=close-dialog]').first().click();
 await globalPage.locator('[data-action=bulk-task-open]').click();
 await globalPage.locator('#bulk-task-titles').fill('Second task\nТретья задача');
 await globalPage.locator('#bulk-task-form button[type=submit]').click();
 await globalPage.waitForFunction(()=>JSON.parse(localStorage.getItem('hades.onebyone.v1')).tasks.length===3);
 await globalPage.goto(base+'#/settings');await globalPage.locator('#pref-density').selectOption('compact');await globalPage.locator('#pref-estimate').selectOption('45');await globalPage.locator('#preferences-form button[type=submit]').click();
 await globalPage.locator('html[data-density=compact]').waitFor();
 await globalPage.locator('[data-language-picker]').selectOption('ru');await globalPage.locator('html[lang=ru][dir=ltr]').waitFor();
 for(const [r,sel] of [['today','#quick-day-form'],['week','.week-board'],['calendar','.globe-calendar-grid'],['inbox','#capture-form'],['focus','#timer-value'],['settings','#preferences-form']]){
  await globalPage.goto(base+'#/'+r);await globalPage.locator(sel).first().waitFor();assert.ok(await globalPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+3),'International overflow '+r);
 }
 await globalPage.goto(base+'#/calendar');
 await globalPage.locator('#calendar-system').selectOption('persian');
 await globalPage.locator('[data-action=month-next]').waitFor();
 await globalPage.reload();
 assert.equal(await globalPage.locator('#calendar-system').inputValue(),'persian');
 await globalPage.locator('#calendar-system').selectOption('gregory');
 await globalPage.locator('[data-action=world-month-next]').waitFor();
 await globalPage.locator('[data-language-picker]').selectOption('fa');
 await globalPage.locator('[data-action=calendar-import]').waitFor();
 await globalPage.locator('#calendar-system').selectOption('auto');
 await globalPage.locator('.calendar-grid').waitFor();
 await globalPage.locator('[data-language-picker]').selectOption('ru');
 await globalPage.goto(base+'#/goals');await globalPage.locator('.locale-fallback[lang=fa]').first().waitFor();
 await globalPage.locator('[data-language-picker]').selectOption('fa');await globalPage.locator('html[lang=fa][dir=rtl]').waitFor();
 await globalPage.goto(base+'#/today');await globalPage.locator('#quick-day-form').waitFor();
 assert.equal(await globalPage.locator('#quick-day-form select[name=estimate]').inputValue(),'45');
 assert.equal(await globalPage.evaluate(()=>JSON.parse(localStorage.getItem('hades.onebyone.v1')).tasks.length),3);
 assert.deepEqual(globalErrors,[]);await globalContext.close();

 // Clock display and planner date are independent of device time and language.
 for(const locale of ['fa','en','ru']){
  const clockPage=await browser.newPage({timezoneId:'UTC'});
  try{
   await clockPage.clock.install({time:new Date('2026-03-08T02:00:00Z')});
   await clockPage.goto(base+'#/settings');
   await clockPage.evaluate(async locale=>{
    const {defaults,cleanTask,STORAGE_KEY}=await import('/assets/core.js');
    const data=defaults();
    data.settings.locale=locale;
    data.tasks=[cleanTask({id:'saturday',title:'Saturday',date:'2026-03-07',start:'13:05'}),
     cleanTask({id:'sunday',title:'Sunday',date:'2026-03-08',start:'13:05'})];
    localStorage.setItem(STORAGE_KEY,JSON.stringify(data));
   },locale);
   await clockPage.reload();
   await clockPage.locator('#pref-hour-format').selectOption('12');
   await clockPage.locator('#pref-plannerZone').selectOption('America/New_York');
   await clockPage.locator('#preferences-form button[type=submit]').click();
   await clockPage.waitForFunction(()=>{
    const {settings}=JSON.parse(localStorage.getItem('hades.onebyone.v1'));
    return settings.hourFormat==='12'&&settings.plannerZone==='America/New_York';
   });
   await clockPage.reload();
   assert.equal(await clockPage.locator('#pref-hour-format').inputValue(),'12');
   assert.equal(await clockPage.locator('#pref-plannerZone').inputValue(),'America/New_York');
   await clockPage.goto(base+'#/today');
   const task=clockPage.locator('#task-list [data-task=saturday] .task-main b');
   const clock=await task.textContent();
   assert.match(clock,locale==='fa'?/۱:۰۵/:/1:05/);
   assert.doesNotMatch(clock,/13:05/);
   assert.equal(await clockPage.locator('[data-task=sunday]').count(),0);
   assert.equal(await clockPage.evaluate(()=>JSON.parse(localStorage.getItem('hades.onebyone.v1')).tasks[0].start),'13:05');
  }finally{await clockPage.close();}
 }

 // The same replan can be applied, started and undone in every workspace.
 for(const locale of ['fa','en','ru']){
  const replan=await browser.newPage({viewport:{width:390,height:844}});
  const replanErrors=[];
  replan.on('pageerror',error=>replanErrors.push(error.message));
  try{
   await replan.clock.install({time:new Date(2026,11,4,10)});
   await replan.goto(base+'#/today');
   await replan.evaluate(async locale=>{
    const {defaults,cleanTask,localDate,STORAGE_KEY}=await import('/assets/core.js');
    const data=defaults();
    data.settings.locale=locale;
    data.tasks=['first','second'].map(id=>cleanTask({id,title:id,date:localDate(),estimate:30}));
    localStorage.setItem(STORAGE_KEY,JSON.stringify(data));
   },locale);
   await replan.reload();
   const read=()=>replan.evaluate(()=>JSON.parse(localStorage.getItem('hades.onebyone.v1')));
   const before=(await read()).tasks;
   await replan.locator('[data-action=rescue]:visible').first().click();
   await replan.locator('#rescue-budget button').click();
   await replan.locator('#rescue-apply button.primary').click();
   assert.notEqual((await read()).tasks[1].date,before[1].date);
   await replan.locator('[data-action=rescue-focus]').click();
   const timer=(await read()).timer;
   assert.equal(timer.taskId,before[0].id);
   assert.ok(timer.deadline);
   await replan.goto(base+'#/today');
   await replan.reload();
   await replan.locator('[data-action=rescue-undo]').click();
   assert.deepEqual((await read()).tasks,before);
   assert.equal((await read()).timer.id,timer.id);
   assert.deepEqual(replanErrors,[]);
  }finally{await replan.close();}
 }

 // Returning after midnight must settle the same timer once across open tabs.
 const focusContext=await browser.newContext({timezoneId:'UTC'});
 try{
  const first=await focusContext.newPage(),second=await focusContext.newPage();
  const clockStart=new Date('2026-03-08T04:54:00Z');
  for(const tab of [first,second]){
   await tab.clock.install({time:clockStart});
   await tab.goto(base+'#/focus');
  }
  await first.evaluate(async()=>{
   const {defaults,cleanTask,STORAGE_KEY}=await import('/assets/core.js');
   const data=defaults();
   data.settings.plannerZone='America/New_York';
   data.tasks=[cleanTask({id:'related',title:'Original title'})];
   data.timer={id:'expiry',mode:'focus',total:120,remaining:120,deadline:Date.parse('2026-03-08T04:55:00Z'),taskId:'related'};
   localStorage.setItem(STORAGE_KEY,JSON.stringify(data));
  });
  for(const tab of [first,second]){
   await tab.reload();
   await tab.locator('#timer-value').waitFor();
  }
  await first.evaluate(()=>{
   const key='hades.onebyone.v1';
   const data=JSON.parse(localStorage.getItem(key));
   data.tasks[0].title='Saved after loading both tabs';
   localStorage.setItem(key,JSON.stringify(data));
  });
  await Promise.all([first,second].map(tab=>tab.clock.fastForward(16*60000)));
  await first.waitForFunction(()=>JSON.parse(localStorage.getItem('hades.onebyone.v1')).timer===null);
  const completed=await second.evaluate(()=>JSON.parse(localStorage.getItem('hades.onebyone.v1')));
  assert.equal(completed.sessions.length,1);
  assert.equal(completed.sessions[0].date,'2026-03-07');
  assert.equal(completed.sessions[0].at,'2026-03-08T04:55:00.000Z');
  assert.equal(completed.tasks[0].actual,2);
  assert.equal(completed.tasks[0].title,'Saved after loading both tabs');
 }finally{await focusContext.close();}

 assert.deepEqual(errors,[]);console.log('Browser smoke passed: goals, projects, steps, recurring tasks, Persian calendar, sleep, time simulator, mobile layouts.');
}finally{await browser?.close();server.kill();}
