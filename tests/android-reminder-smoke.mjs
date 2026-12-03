import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';

const app='com.hades.onebyone';
const apk='mobile/android/app/build/outputs/apk/debug/app-debug.apk';
const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8',timeout:45000}).trim();
async function until(label,check,timeout=30000){
 const deadline=Date.now()+timeout;
 while(Date.now()<deadline){
  try{const value=await check();if(value)return value;}catch(error){
   if(Date.now()+1000>=deadline)throw error;
  }
  await delay(1000);
 }
 throw Error('Timed out waiting for '+label);
}

adb('install','-r',apk);
adb('shell','pm','grant',app,'android.permission.POST_NOTIFICATIONS');
adb('shell','am','start','-n',app+'/.MainActivity');
const pid=await until('app process',()=>adb('shell','pidof',app));
const port=adb('forward','tcp:0','localabstract:webview_devtools_remote_'+pid);
let socket;
let requestId=0;
function evaluate(expression){
 return new Promise((resolve,reject)=>{
  const id=++requestId;
  const timer=setTimeout(()=>{socket.removeEventListener('message',onMessage);reject(Error('WebView did not respond'));},10000);
  function onMessage(event){
   const response=JSON.parse(event.data);
   if(response.id!==id)return;
   clearTimeout(timer);
   socket.removeEventListener('message',onMessage);
   const failure=response.error?.message||response.result?.exceptionDetails?.exception?.description;
   if(failure||response.result?.exceptionDetails)reject(Error(failure||'WebView evaluation failed'));
   else resolve(response.result.result.value);
  }
  socket.addEventListener('message',onMessage);
  socket.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,awaitPromise:true,returnByValue:true}}));
 });
}

let reminderId;
try{
 const target=await until('debug WebView',async()=>{
  const response=await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(2000)});
  return (await response.json()).find(page=>page.type==='page'&&page.url.startsWith('https://localhost'));
 });
 socket=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{
  socket.addEventListener('open',resolve,{once:true});
  socket.addEventListener('error',reject,{once:true});
 });
 await until('native notification bridge',()=>evaluate('Boolean(window.Capacitor?.Plugins?.LocalNotifications)'));
 await evaluate(`(async()=>{
  const {defaults,cleanTask,plannerClock,minutesToTime,STORAGE_KEY}=await import('/assets/core.js');
  const state=defaults();
  state.settings.locale='en';
  state.settings.plannerZone='Pacific/Honolulu';
  const instant=Math.ceil(Date.now()/60000)*60000+180000;
  const local=plannerClock(state.settings,new Date(instant));
  const later=plannerClock(state.settings,new Date(instant+60000));
  state.tasks=[
   cleanTask({id:'reboot',title:'Reboot reminder smoke',date:local.date,start:minutesToTime(local.minute)}),
   cleanTask({id:'cancel',title:'Second reminder smoke',date:later.date,start:minutesToTime(later.minute)})
  ];
  localStorage.setItem(STORAGE_KEY,JSON.stringify(state));
  setTimeout(()=>location.replace('/?reminder-smoke=1#/settings'),25);
 })()`);
 await until('notification switch',()=>evaluate("location.search==='?reminder-smoke=1'&&document.querySelector('[data-action=toggle-task-reminders]')?.textContent==='Turn on'"));
 await evaluate("document.querySelector('[data-action=toggle-task-reminders]').click()");
 const pending=()=>evaluate("Capacitor.Plugins.LocalNotifications.getPending().then(result=>result.notifications.map(item=>item.id))");
 const ids=await until('two scheduled reminders',async()=>{
  const list=await pending();
  return list.length===2&&list;
 });
 await until('enabled switch',()=>evaluate("document.querySelector('[data-action=toggle-task-reminders]')?.textContent==='Turn off'"));
 await evaluate("document.querySelector('[data-action=toggle-task-reminders]').click()");
 await until('cancellation',async()=>!(await pending()).length);
 await until('disabled switch',()=>evaluate("document.querySelector('[data-action=toggle-task-reminders]')?.textContent==='Turn on'"));
 await evaluate("document.querySelector('[data-action=toggle-task-reminders]').click()");
 const renewed=await until('same two reminder IDs',async()=>{
  const list=await pending();
  return list.length===2&&list;
 });
 assert.deepEqual([...renewed].sort(),[...ids].sort());
 reminderId=await evaluate(`(async()=>{
  const {plannerNotifications}=await import('/assets/task-reminders.js');
  const state=JSON.parse(localStorage.getItem('hades.onebyone.v1'));
  return plannerNotifications(state,{task:'Task start time',habit:'Habit reminder'})[0]?.id;
 })()`);
 assert(renewed.includes(reminderId),'Expected the reboot reminder to be pending');
}finally{
 socket?.close();
 adb('forward','--remove','tcp:'+port);
}
adb('reboot');
await until('Android reboot',()=>adb('shell','getprop','sys.boot_completed')==='1',120000);
await until('active notification after Android reboot',()=>{
 const active=adb('shell','cmd','notification','list');
 return active.split(/\r?\n/).some(line=>line.includes('|'+app+'|'+reminderId+'|'));
},360000);
console.log('Android delivered the scheduled reminder after reboot without reopening OneByOne.');
