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
 await until('native app bridge',()=>evaluate('Boolean(window.Capacitor?.Plugins?.App)'));
 adb('shell','input','keyevent','KEYCODE_WAKEUP');
 adb('shell','wm','dismiss-keyguard');
 adb('shell','am','start','-n',app+'/.MainActivity');
 const foreground=()=>{
  const window=adb('shell','dumpsys','window');
  const activities=adb('shell','dumpsys','activity','activities');
  return (window+'\n'+activities).split(/\r?\n/)
   .filter(line=>/mCurrentFocus|mFocusedApp|topResumedActivity|mResumedActivity/i.test(line));
 };
 try{
  await until('OneByOne foreground activity',()=>foreground().some(line=>line.includes(app)));
 }catch(error){
  console.error('Foreground activity and window:',foreground());
  throw error;
 }
 await evaluate("window.nativeBackEvents=0; document.addEventListener('backbutton',()=>window.nativeBackEvents++)");
 await evaluate("location.hash='/today'");
 await until('mobile drawer control',()=>evaluate("Boolean(document.querySelector('.mobile-menu'))"));
 await evaluate("document.querySelector('.mobile-menu').click()");
 assert.equal(await evaluate("document.querySelector('.mobile-menu').getAttribute('aria-expanded')"),'true');
 adb('shell','input','keyevent','KEYCODE_BACK');
 try{
  await until('Android Back closed the drawer',()=>evaluate("document.querySelector('.mobile-menu')?.getAttribute('aria-expanded')==='false'"));
 }catch(error){
  console.error('Back WebView state:',await evaluate("({route:location.hash,events:window.nativeBackEvents,platform:window.Capacitor.getPlatform(),width:innerWidth,menu:document.querySelector('.mobile-menu')?.getAttribute('aria-expanded')})"));
  console.error('Foreground activity and window:',foreground());
  console.error(adb('logcat','-d','-t','250','Capacitor:V','Capacitor/Console:V','Capacitor/AppPlugin:V','*:S').slice(-12000));
  throw error;
 }
 assert.equal(await evaluate('location.hash'),'#/today');

 await evaluate(`(()=>{
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true,bubbles:true}));
  document.activeElement?.blur();
 })()`);
 await until('task editor',()=>evaluate("Boolean(document.querySelector('#editor[open]'))"));
 adb('shell','input','keyevent','KEYCODE_BACK');
 await until('Android Back closed the editor',()=>evaluate("!document.querySelector('#editor[open]')"));
 assert.equal(await evaluate('location.hash'),'#/today');

 await evaluate("location.hash='/week'");
 await until('weekly view',()=>evaluate("location.hash==='#/week'&&Boolean(document.querySelector('.week-board'))"));
 adb('shell','input','keyevent','KEYCODE_BACK');
 await until('Android Back followed WebView history',()=>evaluate("location.hash==='#/today'"));
 console.log('Android Back closed the drawer and editor before following navigation history.');

 const focusDeadline=await evaluate(`(async()=>{
  const {defaults,cleanTask,STORAGE_KEY}=await import('/assets/core.js');
  const state=defaults();
  state.settings.locale='en';
  state.tasks=[cleanTask({id:'focus-task',title:'Background focus smoke'})];
  const deadline=Date.now()+20000;
  state.timer={id:'native-focus',mode:'focus',total:120,remaining:120,deadline,taskId:'focus-task'};
  localStorage.setItem(STORAGE_KEY,JSON.stringify(state));
  setTimeout(()=>location.replace('/?focus-smoke=1#/focus'),25);
  return deadline;
 })()`);
 await until('running focus screen',()=>evaluate("location.search==='?focus-smoke=1'&&document.querySelector('#timer-state')?.textContent==='Focusing.'"));
 adb('shell','input','keyevent','KEYCODE_HOME');
 adb('shell','input','keyevent','KEYCODE_SLEEP');
 await delay(Math.max(0,focusDeadline-Date.now())+2000);
 adb('shell','input','keyevent','KEYCODE_WAKEUP');
 adb('shell','wm','dismiss-keyguard');
 adb('shell','am','start','-n',app+'/.MainActivity');
 const readFocus=()=>evaluate("JSON.parse(localStorage.getItem('hades.onebyone.v1'))");
 const completed=await until('completed focus session after resume',async()=>{
  const state=await readFocus();
  return state.timer===null&&state.sessions.length===1&&state;
 });
 assert.equal(completed.sessions[0].id,'native-focus');
 assert.equal(completed.sessions[0].at,new Date(focusDeadline).toISOString());
 assert.equal(completed.sessions[0].minutes,2);
 assert.equal(completed.tasks[0].actual,2);
 await evaluate("setTimeout(()=>location.reload(),25)");
 await delay(2000);
 assert.equal((await readFocus()).sessions.length,1);
 console.log('Android recorded one focus session after backgrounding and turning off the screen.');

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
