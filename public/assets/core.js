export const SCHEMA = 1;
export const STORAGE_KEY = 'hades.onebyone.v1';
export const PRIORITIES = ['important', 'normal', 'low'];
export const ENERGY = ['high', 'medium', 'low'];
export const fa = value => Number(value || 0).toLocaleString('fa-IR');
export const uid = () => globalThis.crypto?.randomUUID?.() || `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const normalizeDigits = value => String(value).replace(/[۰-۹٠-٩]/g, c => String('۰۱۲۳۴۵۶۷۸۹'.includes(c) ? '۰۱۲۳۴۵۶۷۸۹'.indexOf(c) : '٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
export function localDate(date = new Date()) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`; }
export function plannerClock(settings,now=new Date()){
 const fraction=(now.getSeconds()+now.getMilliseconds()/1000)/60;
 if(!settings?.plannerZone)return {date:localDate(now),minute:now.getHours()*60+now.getMinutes()+fraction};
 const format=new Intl.DateTimeFormat('en-CA',{timeZone:settings.plannerZone,calendar:'gregory',numberingSystem:'latn',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 const p=Object.fromEntries(format.formatToParts(now).map(({type,value})=>[type,value]));
 return {date:p.year.padStart(4,'0')+'-'+p.month+'-'+p.day,minute:Number(p.hour)*60+Number(p.minute)+(Number(p.second)+now.getMilliseconds()/1000)/60};
}
export function validDate(value) { if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false; const d = new Date(value + 'T12:00:00'); return !isNaN(d) && localDate(d) === value; }
export function shiftDate(value, days) { const d = new Date(value + 'T12:00:00'); d.setDate(d.getDate() + days); return localDate(d); }
export function weekStart(value, startDay = 6) { const weekday = new Date(value + 'T12:00:00').getDay(); return shiftDate(value, -((weekday - startDay + 7) % 7)); }
export function weekDates(value, startDay = 6) { const start = weekStart(value, startDay); return Array.from({length:7}, (_,i) => shiftDate(start,i)); }
export function dateLabel(value, options = {}) { return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { weekday:'long', month:'long', day:'numeric', ...options }).format(new Date(value+'T12:00:00')); }
export function timeToMinutes(value) { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value || '')) return null; const [h,m] = value.split(':').map(Number); return h*60+m; }
export function minutesToTime(value) { const n = Math.max(0, Math.min(1439, Math.floor(value))); return `${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`; }
export function durationLabel(minutes) { const n = Math.max(0, Math.round(minutes)); return n >= 60 ? `${fa(Math.floor(n/60))} ساعت${n%60 ? ` و ${fa(n%60)} دقیقه` : ''}` : `${fa(n)} دقیقه`; }
function normalizeTimeZone(value){
 if(typeof value!=='string'||!/^(?:UTC|[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+)+)$/.test(value))return '';
 try{new Intl.DateTimeFormat('en',{timeZone:value});return value;}catch{return '';}
}
export function preferences(raw={}){
 const locale=['fa','en','ru'].includes(raw.locale)?raw.locale:'fa';
 return {locale,calendarView:['persian','gregory'].includes(raw.calendarView)?raw.calendarView:'auto',calendarImportZone:normalizeTimeZone(raw.calendarImportZone),plannerZone:normalizeTimeZone(raw.plannerZone),hourFormat:raw.hourFormat==='12'?'12':'24',density:raw.density==='compact'?'compact':'comfortable',startPage:['home','today','week','inbox','focus'].includes(raw.startPage)?raw.startPage:'home',quickEstimate:[15,30,45,60,90].includes(Number(raw.quickEstimate))?Number(raw.quickEstimate):30,taskOrder:['priority','time','added'].includes(raw.taskOrder)?raw.taskOrder:'added',showWellness:raw.showWellness!==false&&raw.showWellness!=='off',systemTheme:raw.systemTheme===true||raw.systemTheme==='on'};
}

export function defaults() { return {schema:SCHEMA,tasks:[],goals:[],projects:[],routines:[],sleep:{},habits:[],moods:{},sessions:[],reviews:{},dailyNotes:{},dailyCapacity:{},settings:{capacity:360,buffer:20,startTime:'09:00',endTime:'18:00',weekStart:6,theme:'dark',focusMinutes:25,breakMinutes:5,name:'',motion:'system',...preferences()},timer:null,onboarded:false}; }
function cleanString(value, max = 1000) { return typeof value === 'string' ? value.slice(0,max) : ''; }
function bounded(value, min, max, fallback) { const num = Number(normalizeDigits(value)); return Number.isFinite(num) ? Math.max(min,Math.min(max,Math.round(num))) : fallback; }
export function cleanTask(raw) {
  if (!raw || typeof raw !== 'object' || !cleanString(raw.title,180).trim()) return null;
  const date = validDate(raw.date) ? raw.date : '';
  return {id:cleanString(raw.id,80)||uid(),title:cleanString(raw.title,180).trim(),date,start:timeToMinutes(raw.start)!==null ? raw.start:'',estimate:bounded(raw.estimate,5,720,30),actual:bounded(raw.actual,0,100000,0),priority:PRIORITIES.includes(raw.priority)?raw.priority:'normal',energy:ENERGY.includes(raw.energy)?raw.energy:'medium',urgent:raw.urgent === true,done:raw.done===true,project:cleanString(raw.project,60),projectId:cleanString(raw.projectId,80),routineId:cleanString(raw.routineId,80),routineDate:validDate(raw.routineDate)?raw.routineDate:'',steps:cleanSteps(raw.steps),trigger:cleanString(raw.trigger,250),next:cleanString(raw.next,250),notes:cleanString(raw.notes,1500),createdAt:cleanString(raw.createdAt,40)||new Date().toISOString(),completedAt:cleanString(raw.completedAt,40)};
}
export function cleanHabit(raw){
 if(!raw||typeof raw!=='object'||!cleanString(raw.title,100).trim())return null;
 const dates=[...new Set((Array.isArray(raw.dates)?raw.dates:[]).filter(validDate))].sort();
 const values={};
 for(const [d,n] of Object.entries(raw.values&&typeof raw.values==='object'?raw.values:{})){
   if(validDate(d)&&typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=1000000)values[d]=n;
 }
 const kind=raw.kind==='amount'?'amount':'check';
 return {id:cleanString(raw.id,80)||uid(),title:cleanString(raw.title,100).trim(),cue:cleanString(raw.cue,200),category:cleanString(raw.category,60).trim(),association:typeof raw.association==='string'&&/^[gp]:.{1,80}$/.test(raw.association)?raw.association:'',target:bounded(raw.target,1,7,5),kind,amountGoal:bounded(raw.amountGoal,1,1000000,1),unit:cleanString(raw.unit,30).trim(),reminderTime:timeToMinutes(raw.reminderTime)===null?'':raw.reminderTime,archived:raw.archived===true,dates,values};
}

export function cleanMood(raw){
 if(!raw||typeof raw!=='object'||!Number.isInteger(raw.score)||raw.score<1||raw.score>5)return null;
 return {score:raw.score,energy:['low','medium','high'].includes(raw.energy)?raw.energy:'',note:cleanString(raw.note,1000),tags:[...new Set((Array.isArray(raw.tags)?raw.tags:[]).filter(x=>['work','rest','sleep','social','movement','stress','other'].includes(x)))]};
}

export function normalizeMoodLog(raw){
 const log={};
 if(raw&&typeof raw==='object')for(const [date,entry] of Object.entries(raw)){if(validDate(date)){const m=cleanMood(entry);if(m)log[date]=m;}}
 return log;
}
export function cleanGoal(raw){
 if(!raw||typeof raw!=='object'||!cleanString(raw.title,120).trim())return null;
 return {id:cleanString(raw.id,80)||uid(),title:cleanString(raw.title,120).trim(),why:cleanString(raw.why,800),outcome:cleanString(raw.outcome,500),horizon:['year','quarter','month','long'].includes(raw.horizon)?raw.horizon:'year',due:validDate(raw.due)?raw.due:'',status:['active','done','archived'].includes(raw.status)?raw.status:'active'};
}

export function cleanProject(raw){
 if(!raw||typeof raw!=='object'||!cleanString(raw.title,60).trim())return null;
 return {id:cleanString(raw.id,80)||uid(),title:cleanString(raw.title,60).trim(),goalId:cleanString(raw.goalId,80),outcome:cleanString(raw.outcome,500),due:validDate(raw.due)?raw.due:'',status:['active','done','archived'].includes(raw.status)?raw.status:'active'};
}

export function cleanSteps(raw){
 if(!Array.isArray(raw))return [];
 return [...new Map(raw.filter(x=>x&&typeof x==='object'&&cleanString(x.title,200).trim()).map(x=>({id:cleanString(x.id,80)||uid(),title:cleanString(x.title,200).trim(),done:x.done===true})).map(x=>[x.id,x])).values()];
}

export function cleanRoutine(raw){
 if(!raw||typeof raw!=='object'||!cleanString(raw.title,180).trim()||!validDate(raw.startDate))return null;
 const endDate=validDate(raw.endDate)&&raw.endDate>=raw.startDate?raw.endDate:'';
 const start=timeToMinutes(raw.start)!==null?raw.start:'';
 const estimate=bounded(raw.estimate,5,720,30);
 return {id:cleanString(raw.id,80)||uid(),title:cleanString(raw.title,180).trim(),startDate:raw.startDate,endDate,cadence:['daily','weekly','monthly'].includes(raw.cadence)?raw.cadence:'weekly',start:start&&timeToMinutes(start)+estimate<=1440?start:'',estimate,projectId:cleanString(raw.projectId,80),project:cleanString(raw.project,60),next:cleanString(raw.next,250),active:raw.active!==false,through:validDate(raw.through)&&raw.through>=raw.startDate?raw.through:''};
}

export function cleanSleep(raw){
 if(!raw||typeof raw!=='object'||!Number.isFinite(raw.minutes)||raw.minutes<0||raw.minutes>1440)return null;
 return {minutes:Math.round(raw.minutes),quality:[1,2,3,4,5].includes(raw.quality)?raw.quality:0,note:cleanString(raw.note,500)};
}

export function cleanDateLog(raw,cleaner){
 const result={};
 if(raw&&typeof raw==='object')for(const [d,v] of Object.entries(raw)){if(validDate(d)){const item=cleaner(v);if(item)result[d]=item;}}
 return result;
}
export function normalizeState(raw, strict = false) {
  if (!raw || typeof raw !== 'object' || (strict && (raw.schema!==SCHEMA || !Array.isArray(raw.tasks)))) throw new Error('این فایل، پشتیبان معتبر OneByOne نیست.');
  const state = defaults(); const s = raw.settings || {};
  state.tasks = [...new Map((Array.isArray(raw.tasks)?raw.tasks:[]).map(cleanTask).filter(Boolean).map(t=>[t.id,t])).values()];
  state.settings = {capacity:bounded(s.capacity,30,1440,360),buffer:bounded(s.buffer,0,80,20),startTime:timeToMinutes(s.startTime)!==null?s.startTime:'09:00',endTime:timeToMinutes(s.endTime)!==null?s.endTime:'18:00',weekStart:[0,1,6].includes(s.weekStart)?s.weekStart:6,theme:s.theme==='light'?'light':'dark',focusMinutes:bounded(s.focusMinutes,1,180,25),breakMinutes:bounded(s.breakMinutes,1,60,5),name:cleanString(s.name,40),motion:s.motion==='off'?'off':'system',...preferences(s)};
  if(timeToMinutes(state.settings.endTime)<=timeToMinutes(state.settings.startTime)) {state.settings.startTime='09:00';state.settings.endTime='18:00';}
  state.habits = [...new Map((Array.isArray(raw.habits)?raw.habits:[]).map(cleanHabit).filter(Boolean).map(h=>[h.id,h])).values()];
  state.moods=normalizeMoodLog(raw.moods);
  for(const [key,cleaner] of [['goals',cleanGoal],['projects',cleanProject],['routines',cleanRoutine]])state[key]=[...new Map((Array.isArray(raw[key])?raw[key]:[]).map(cleaner).filter(Boolean).map(x=>[x.id,x])).values()];
  state.sleep=cleanDateLog(raw.sleep,cleanSleep);
  state.sessions=(Array.isArray(raw.sessions)?raw.sessions:[]).filter(s=>s&&typeof s.id==='string'&&validDate(s.date)).map(s=>({id:cleanString(s.id,80),taskId:cleanString(s.taskId,80),date:s.date,minutes:bounded(s.minutes,0,180,0),at:cleanString(s.at,40)}));
  for(const key of ['reviews','dailyNotes']) for(const [date,obj] of Object.entries(raw[key]||{}).slice(-2000)) if(validDate(date)&&obj&&typeof obj==='object') {state[key][date]={}; for(const [field,val] of Object.entries(obj).slice(0,10)) if(/^[a-zA-Z]+$/.test(field)) state[key][date][field]=cleanString(val,3000);}
  for(const [date,n] of Object.entries(raw.dailyCapacity||{}).slice(-2000)) if(validDate(date)) state.dailyCapacity[date]=bounded(n,0,1440,360);
  const t=raw.timer;
  if(t&&typeof t==='object'&&['focus','break'].includes(t.mode)&&typeof t.id==='string') {const total=bounded(t.total,60,10800,1500);state.timer={id:cleanString(t.id,80),mode:t.mode,total,remaining:bounded(t.remaining,0,total,total),deadline:typeof t.deadline==='number'&&Number.isFinite(t.deadline)?t.deadline:null,taskId:cleanString(t.taskId,80),startedAt:cleanString(t.startedAt,40)||new Date().toISOString()};}
  const last=raw.lastRescue;
  if(last && validDate(last.date) && Array.isArray(last.entries)){
    const schedule=v=>v && validDate(v.date) && (v.start==='' || timeToMinutes(v.start)!==null) && Number.isInteger(v.estimate) && v.estimate>=5 && v.estimate<=720;
    const fields=v=>({date:v.date,start:v.start,estimate:v.estimate});
    const entries=last.entries.slice(0,10000).filter(x=>x && typeof x.id==='string' && schedule(x.before) && schedule(x.after)).map(x=>({id:x.id,before:fields(x.before),after:fields(x.after)}));
    if(entries.length)state.lastRescue={date:last.date,firstId:cleanString(last.firstId,80),entries};
  }
  state.onboarded=raw.onboarded===true;
  return state;
}
export function dailyMetrics(state, date) {
  const tasks=state.tasks.filter(t=>t.date===date); const available=state.dailyCapacity[date]??state.settings.capacity;
  const capacity=Math.floor(available*(1-state.settings.buffer/100));
  const planned=tasks.reduce((s,t)=>s+t.estimate,0); const done=tasks.filter(t=>t.done).length;
  return {tasks,available,capacity,planned,done,total:tasks.length,remaining:capacity-planned,actual:tasks.reduce((s,t)=>s+t.actual,0),focus:state.sessions.filter(s=>s.date===date).reduce((a,s)=>a+s.minutes,0),percent:tasks.length?Math.round(done/tasks.length*100):0};
}
export function overlaps(tasks) {
  const scheduled=tasks.filter(t=>t.start&&t.date).sort((a,b)=>timeToMinutes(a.start)-timeToMinutes(b.start)); const ids=new Set();
  for(let i=0;i<scheduled.length;i++) for(let j=i+1;j<scheduled.length;j++) if(scheduled[i].date===scheduled[j].date&&timeToMinutes(scheduled[j].start)<timeToMinutes(scheduled[i].start)+scheduled[i].estimate) {ids.add(scheduled[i].id);ids.add(scheduled[j].id);}
  return ids;
}
export function autoSchedule(state,date) {
  const tasks=state.tasks.map(t=>({...t})); const day=tasks.filter(t=>t.date===date); const start=timeToMinutes(state.settings.startTime), end=timeToMinutes(state.settings.endTime);
  const occupied=day.filter(t=>t.start).map(t=>[timeToMinutes(t.start),timeToMinutes(t.start)+t.estimate]).sort((a,b)=>a[0]-b[0]);
  const capacity=dailyMetrics(state,date).capacity; let reserved=day.filter(t=>t.start||t.done).reduce((n,t)=>n+t.estimate,0);
  let count=0; const skipped=[];
  const candidates=day.filter(t=>!t.done&&!t.start).sort((a,b)=>PRIORITIES.indexOf(a.priority)-PRIORITIES.indexOf(b.priority)||Number(b.urgent)-Number(a.urgent));
  for(const task of candidates) {
    if(reserved+task.estimate>capacity){skipped.push(task.id);continue;}
    let cursor=start;
    for(const [a,b] of occupied) {if(cursor+task.estimate<=a)break;if(cursor<b)cursor=b;}
    if(cursor+task.estimate>end){skipped.push(task.id);continue;}
    task.start=minutesToTime(cursor); occupied.push([cursor,cursor+task.estimate]);occupied.sort((a,b)=>a[0]-b[0]);reserved+=task.estimate;count++;
  }
  return {tasks,count,skipped};
}
export function timerRemaining(timer, now=Date.now()) { return timer ? Math.max(0,Math.ceil(timer.deadline===null?timer.remaining:(timer.deadline-now)/1000)) : 0; }
export function finishTimer(state, now=Date.now()) {
  const t=state.timer;if(!t)return state;
  const left=timerRemaining(t,now);const minutes=Math.max(0,Math.round((t.total-left)/60));
  const finishedAt=new Date(t.deadline===null?now:Math.min(now,t.deadline));
  if(t.mode==='focus'&&minutes>0&&!state.sessions.some(s=>s.id===t.id)) {state.sessions.push({id:t.id,taskId:t.taskId,date:plannerClock(state.settings,finishedAt).date,minutes,at:finishedAt.toISOString()});const task=state.tasks.find(x=>x.id===t.taskId);if(task)task.actual+=minutes;}
  state.timer=null;return state;
}
export function exportMarkdown(state,date,week=false) {
  const dates=week?weekDates(date,state.settings.weekStart):[date];let lines=[`# OneByOne | ${week?'برنامهٔ هفته':'برنامهٔ روز'}`, '', '> یکی‌یکی، با هادس.', ''];
  const projects=new Map(state.projects.map(p=>[p.id,p])),goals=new Map(state.goals.map(g=>[g.id,g]));
  for(const day of dates) {const m=dailyMetrics(state,day);lines.push(`## ${dateLabel(day)} (${day})`, `ظرفیت برنامه: ${m.capacity} دقیقه | برنامه‌ریزی: ${m.planned} دقیقه`, '');for(const t of m.tasks) lines.push(`- [${t.done?'x':' '}] ${t.title.replace(/[\r\n]/g,' ')}${t.start?` | ${t.start}`:''} | ${t.estimate} دقیقه`,...([projects.get(t.projectId)?.title||t.project,goals.get(projects.get(t.projectId)?.goalId)?.title].filter(Boolean).length?[`  - مسیر: ${[goals.get(projects.get(t.projectId)?.goalId)?.title,projects.get(t.projectId)?.title||t.project].filter(Boolean).map(x=>x.replace(/[\r\n]/g,' ')).join(' ← ')}`]:[]),...(t.next?[`  - قدم بعدی: ${t.next.replace(/[\r\n]/g,' ')}`]:[]),...(t.trigger?[`  - اگر ${t.trigger.replace(/[\r\n]/g,' ')}، آنگاه ${t.next||t.title}`]:[]),...(t.steps||[]).map(step=>`  - [${step.done?'x':' '}] ${step.title.replace(/[\r\n]/g,' ')}`));lines.push('');const habits=state.habits.filter(h=>!h.archived);if(habits.length&&day<=localDate()){lines.push('### عادت‌های روز');for(const h of habits){const logged=h.dates.includes(day);const amount=h.values?.[day];lines.push(`- [${logged?'x':' '}] ${h.title.replace(/[\r\n]/g,' ')}${h.kind==='amount'&&amount!==undefined?` | ${amount} ${h.unit.replace(/[\r\n]/g,' ')}`:''}`);}lines.push('');}}
  const review=state.reviews[weekStart(date,state.settings.weekStart)];if(week&&review)lines.push('## مرور هفته',...Object.entries(review).map(([key,v])=>`${({wins:'چه پیش رفت؟',friction:'چه مانعی داشتم؟',learn:'چه یاد گرفتم؟',next:'هفتهٔ بعد چه تغییری می‌دهم؟',outcome:'نتیجهٔ هفته'}[key]||key)}\n${v}\n`));
  return lines.join('\n');
}
export function exportCSV(tasks) {const cell=x=>{let s=String(x??'');if(/^[\t\r\n]|^\s*[=+@\-＝＋－＠]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};return '\ufeff'+[['کار','تاریخ','شروع','برآورد دقیقه','واقعی دقیقه','اولویت','وضعیت','پروژه','نشانه','گام بعدی'],...tasks.map(t=>[t.title,t.date,t.start,t.estimate,t.actual,t.priority,t.done?'انجام شد':'باز',t.project,t.trigger,t.next])].map(row=>row.map(cell).join(',')).join('\r\n');}
function icsEscape(s) { return String(s).replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,'); }
export function exportICS(tasks) {
  let lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Hades//OneByOne//FA','CALSCALE:GREGORIAN','METHOD:PUBLISH'];
  // ICS timestamps without a TZID or Z represent wall time. Use UTC only for arithmetic.
  const stamp=d=>d.toISOString().slice(0,19).replace(/[-:]/g,'');
  const exportedAt=stamp(new Date())+'Z';
  for(const task of tasks.filter(t=>t.date&&t.start&&!t.done)){
    const start=new Date(`${task.date}T${task.start}:00Z`);
    const end=new Date(start.getTime()+task.estimate*60000);
    const description=[task.next,task.trigger?`اگر ${task.trigger}`:''].filter(Boolean).join('\n');
    lines.push('BEGIN:VEVENT',`UID:${encodeURIComponent(task.id)}@onebyone.hades`,`DTSTAMP:${exportedAt}`,
      `DTSTART:${stamp(start)}`,`DTEND:${stamp(end)}`,`SUMMARY:${icsEscape(task.title)}`,
      `DESCRIPTION:${icsEscape(description)}`,'END:VEVENT');
  }
  lines.push('END:VCALENDAR');return lines.map(line=>{let parts=[],piece='',bytes=0;for(const ch of line){const n=new TextEncoder().encode(ch).length;if(bytes+n>73){parts.push(piece);piece=' ';bytes=1;}piece+=ch;bytes+=n;}parts.push(piece);return parts.join('\r\n');}).join('\r\n')+'\r\n';
}
