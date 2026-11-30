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
 const submit=async form=>{await click(form+' button[type=submit]');await page.locator('#editor').waitFor({state:'hidden'});};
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
 // Real same-origin tabs; reload after every save to verify persisted state.
 const tabs=await browser.newContext();
 const first=await tabs.newPage(),second=await tabs.newPage();
 const tabErrors=[];
 for(const p of [first,second])p.on('pageerror',err=>tabErrors.push(err.message));
 const tabState=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('hades.onebyone.v1')));
 const loaded=p=>p.locator('#quick-day-form').waitFor();
 const quick=async(p,title)=>{await p.locator('#quick-day-title').fill(title);await p.locator('#quick-day-form button[type=submit]').click();};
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
 for(const [route,selector] of [['tools','.compass-link'],['goals','.compass-goal'],['calendar','.calendar-grid'],['report','.report-range'],['today','#quick-day-form']]){await go(route,selector);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+3),'Horizontal page overflow on '+route);}
 assert.deepEqual(errors,[]);console.log('Browser smoke passed: goals, projects, steps, recurring tasks, Persian calendar, sleep, time simulator, mobile layouts.');
}finally{await browser?.close();server.kill();}
