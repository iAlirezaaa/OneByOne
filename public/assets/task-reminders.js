import {plannerClock,shiftDate} from './core.js';
import {habitStatus} from './rhythm.js';
import {calendarDate} from './transfer.js';

const FIRST_ID=1700000000;
const ID_COUNT=100000000;

export function plannerNotifications(state,body,now=Date.now()){
 const zone=state.settings.plannerZone||Intl.DateTimeFormat().resolvedOptions().timeZone;
 const futureInstant=(date,time)=>{
  if(!date||!time)return null;
  const stamp=date.replaceAll('-','')+'T'+time.replace(':','')+'00';
  const instant=calendarDate(stamp,{TZID:zone})?.instant;
  return instant>now?instant:null;
 };
 const byTime=(a,b)=>a.instant-b.instant||a.key.localeCompare(b.key);
 const tasks=state.tasks.flatMap(task=>{
  const instant=task.done?null:futureInstant(task.date,task.start);
  return instant===null?[]:[{key:task.id,title:task.title,instant,body:body.task}];
 }).sort(byTime).slice(0,32);
 const today=plannerClock(state.settings,new Date(now)).date;
 const habits=(state.habits||[]).flatMap(habit=>{
  if(habit.archived||!habit.reminderTime)return [];
  const upcoming=[];
  for(let offset=0;offset<7;offset++){
   const date=shiftDate(today,offset);
   const instant=habitStatus(habit,date).done?null:futureInstant(date,habit.reminderTime);
   if(instant!==null)upcoming.push({key:'habit:'+habit.id,title:habit.title,instant,body:body.habit});
  }
  return upcoming;
 }).sort(byTime).slice(0,24);
 const used=new Set();
 return [...tasks,...habits].map(({key,title,instant,body})=>{
  const signature=JSON.stringify([key,title,instant,body]);
  let hash=0;
  for(let i=0;i<signature.length;i++)hash=Math.imul(31,hash)+signature.charCodeAt(i)|0;
  let id=FIRST_ID+(hash>>>0)%ID_COUNT;
  while(used.has(id))id=FIRST_ID+(id-FIRST_ID+1)%ID_COUNT;
  used.add(id);
  return {id,title,body,schedule:{at:new Date(instant)}};
 });
}

export async function reconcilePlannerNotifications(plugin,notifications){
 const {notifications:pending}=await plugin.getPending();
 const wanted=new Set(notifications.map(({id})=>id));
 const current=new Set(pending.map(({id})=>id));
 const stale=pending.filter(({id})=>id>=FIRST_ID&&id<FIRST_ID+ID_COUNT&&!wanted.has(id)).map(({id})=>({id}));
 if(stale.length)await plugin.cancel({notifications:stale});
 const missing=notifications.filter(({id})=>!current.has(id));
 if(missing.length)await plugin.schedule({notifications:missing});
}
