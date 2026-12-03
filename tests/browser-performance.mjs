import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';
import {cleanHabit,cleanTask,defaults,localDate,shiftDate,STORAGE_KEY} from '../public/assets/core.js';

const origin='http://127.0.0.1:4175';
const fixture=defaults();
const today=localDate();
fixture.tasks=Array.from({length:10000},(_,i)=>cleanTask({
 id:'task-'+i,title:'Sample task '+i,date:i<25?today:i<125?'':shiftDate(today,-1-(i%365)),
 done:i>=125&&i%3===0,estimate:30,notes:'Fixture notes '+i
}));
fixture.habits=Array.from({length:250},(_,i)=>cleanHabit({
 id:'habit-'+i,title:'Sample habit '+i,dates:[shiftDate(today,-1)]
}));
const storageState={cookies:[],origins:[{origin,localStorage:[{name:STORAGE_KEY,value:JSON.stringify(fixture)}]}]};
const server=spawn(process.execPath,['scripts/serve.mjs','--host','127.0.0.1','--port','4175'],{stdio:'inherit'});
const load=[],capture=[];
let browser;

function stats(values){
 const sorted=[...values].sort((a,b)=>a-b);
 const percentile=fraction=>Math.round(sorted[Math.ceil(sorted.length*fraction)-1]);
 return {p50:percentile(.5),p95:percentile(.95),max:percentile(1)};
}

try{
 for(let attempt=0;;attempt++){
  try{if((await fetch(origin)).ok)break;}catch{}
  if(attempt===49)throw Error('Local server did not start');
  await delay(100);
 }
 const executablePath=process.env.CHROMIUM_PATH;
 browser=await chromium.launch(executablePath?{executablePath}:{channel:'chrome'});
 for(let sample=0;sample<12;sample++){
  const context=await browser.newContext({storageState,viewport:{width:390,height:844},serviceWorkers:'block'});
  try{
   const page=await context.newPage();
   await page.addInitScript(()=>{
    const observer=new MutationObserver(()=>{
     if(document.querySelector('#quick-day-title')){
      performance.mark('onebyone-today-ready');
      observer.disconnect();
     }
    });
    observer.observe(document,{subtree:true,childList:true});
   });
   await page.goto(origin+'/#/today',{waitUntil:'domcontentloaded'});
   await page.locator('#quick-day-title').waitFor();
   load.push(await page.evaluate(()=>performance.getEntriesByName('onebyone-today-ready')[0].startTime));
   const title='Benchmark capture '+sample;
   await page.locator('#quick-day-title').fill(title);
   capture.push(await page.evaluate(()=>new Promise((resolve,reject)=>{
    const originalField=document.querySelector('#quick-day-title');
    const originalForm=originalField.form;
    const start=performance.now();
    const observer=new MutationObserver(()=>{
     const field=document.querySelector('#quick-day-title');
     if(!field||field===originalField||field.value)return;
     observer.disconnect();
     clearTimeout(timeout);
     resolve(performance.now()-start);
    });
    const timeout=setTimeout(()=>{observer.disconnect();reject(Error('Quick capture did not finish'));},5000);
    observer.observe(document.querySelector('#app'),{subtree:true,childList:true});
    originalForm.requestSubmit();
   })));
   await page.reload();
   await page.locator('#quick-day-title').waitFor();
   const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),STORAGE_KEY);
   assert.equal(saved.tasks.length,10001);
   assert.equal(saved.tasks.at(-1).title,title);
   assert.deepEqual(saved.tasks.slice(0,-1),fixture.tasks);
   assert.deepEqual(saved.habits,fixture.habits);
  }finally{await context.close();}
 }
 console.log(JSON.stringify({environment:'desktop Chromium with mobile viewport; browser process reused',samples:load.length,
  tasks:fixture.tasks.length,habits:fixture.habits.length,todayReadyMs:stats(load),quickCaptureMs:stats(capture)},null,2));
}finally{await browser?.close();server.kill();}
