import {calendarDate} from './transfer.js';

const FIRST_ID=1700000000;
const ID_COUNT=100000000;

export function taskNotifications(state,body,now=Date.now()){
 const zone=state.settings.plannerZone||Intl.DateTimeFormat().resolvedOptions().timeZone;
 const candidates=state.tasks.flatMap(task=>{
  if(task.done||!task.date||!task.start)return [];
  const stamp=task.date.replaceAll('-','')+'T'+task.start.replace(':','')+'00';
  const date=calendarDate(stamp,{TZID:zone});
  if(!date||date.instant<=now)return [];
  return [{task,instant:date.instant}];
 }).sort((a,b)=>a.instant-b.instant||a.task.id.localeCompare(b.task.id));
 const used=new Set();
 return candidates.slice(0,32).map(({task,instant})=>{
  const key=JSON.stringify([task.id,task.title,instant,body]);
  let hash=0;
  for(let i=0;i<key.length;i++)hash=Math.imul(31,hash)+key.charCodeAt(i)|0;
  let id=FIRST_ID+(hash>>>0)%ID_COUNT;
  while(used.has(id))id=FIRST_ID+(id-FIRST_ID+1)%ID_COUNT;
  used.add(id);
  return {id,title:task.title,body,schedule:{at:new Date(instant)}};
 });
}

export async function reconcileTaskNotifications(plugin,notifications){
 const {notifications:pending}=await plugin.getPending();
 const wanted=new Set(notifications.map(({id})=>id));
 const current=new Set(pending.map(({id})=>id));
 const stale=pending.filter(({id})=>id>=FIRST_ID&&id<FIRST_ID+ID_COUNT&&!wanted.has(id)).map(({id})=>({id}));
 if(stale.length)await plugin.cancel({notifications:stale});
 const missing=notifications.filter(({id})=>!current.has(id));
 if(missing.length)await plugin.schedule({notifications:missing});
}
