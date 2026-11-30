import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import {localDate} from '../public/assets/core.js';
const base='http://127.0.0.1:4173/';
const server=spawn(process.execPath,['scripts/serve.mjs','--host','127.0.0.1','--port','4173'],{stdio:'inherit'});
let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch(base)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({channel:'chrome',headless:true});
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
 await page.setViewportSize({width:390,height:844});
 for(const [route,selector] of [['tools','.compass-link'],['goals','.compass-goal'],['calendar','.calendar-grid'],['report','.report-range'],['today','#quick-day-form']]){await go(route,selector);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+3),'Horizontal page overflow on '+route);}
 assert.deepEqual(errors,[]);console.log('Browser smoke passed: goals, projects, steps, recurring tasks, Persian calendar, sleep, time simulator, mobile layouts.');
}finally{await browser?.close();server.kill();}
