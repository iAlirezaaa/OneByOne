import {validDate,localDate,shiftDate,timeToMinutes,minutesToTime,cleanTask} from './core.js';
import {mergeBackup} from './integration.js';
const LIMIT=12*1024*1024;
function zonedParts(timeZone){
 const format=new Intl.DateTimeFormat('en-CA',{timeZone,calendar:'gregory',numberingSystem:'latn',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 return instant=>Object.fromEntries(format.formatToParts(new Date(instant)).map(({type,value})=>[type,value]));
}

export function calendarDate(value,params={},destinationZone){
 const s=String(value||'').trim(),m=s.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
 if(!m)return null;
 const date=m[1]+'-'+m[2]+'-'+m[3];if(!validDate(date))return null;
 if(!m[4])return {date,allDay:true};
 const time=m[4]+':'+m[5];if(timeToMinutes(time)===null||Number(m[6])>59)return null;
 const tz=params.TZID?.replace(/^"|"$/g,'');
 // UTC is converted to local time. Floating timestamps are explicitly local.
 // IANA TZID values are converted only when unambiguous; custom zones are not guessed.
 let instant;
 if(m[7]&&tz)return null;
 if(m[7])instant=new Date(`${date}T${time}:${m[6]}Z`).getTime();
 else if(tz||destinationZone){
  try{
   const parts=zonedParts(tz||destinationZone);
   const target=Date.parse(`${date}T${time}:${m[6]}Z`);
   const asUTC=t=>{
    const p=parts(t);
    return Date.parse(`${p.year.padStart(4,'0')}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`);
   };
   const offsets=new Set([-86400000,0,86400000].map(n=>asUTC(target+n)-(target+n)));
   const matches=[...offsets].map(o=>target-o).filter(t=>asUTC(t)===target);
   if(matches.length!==1)return null;
   instant=matches[0];
  }catch{return null;}
 }else{
  const d=new Date(`${date}T${time}:${m[6]}`);
  if(localDate(d)!==date||d.getHours()!==+m[4]||d.getMinutes()!==+m[5])return null;
  instant=d.getTime();
 }
 if(!Number.isFinite(instant))return null;
 if(destinationZone){
  try{
   const p=zonedParts(destinationZone)(instant);
   return {date:p.year.padStart(4,'0')+'-'+p.month+'-'+p.day,time:p.hour+':'+p.minute,instant,allDay:false};
  }catch{return null;}
 }
 const d=new Date(instant);
 return {date:localDate(d),time:minutesToTime(d.getHours()*60+d.getMinutes()),instant,allDay:false};
}

function unescapeText(s){return s.replace(/\\([nN,;\\])/g,(_,c)=>c.toLowerCase()==='n'?'\n':c);}

function property(line){
 // Split on the first unquoted colon; RFC parameters can contain quoted colons.
 let quote=false,index=-1;for(let i=0;i<line.length;i++){if(line[i]==='"')quote=!quote;if(line[i]===':'&&!quote){index=i;break;}}
 if(index<0)return null;
 const lhs=line.slice(0,index),parts=lhs.match(/(?:[^;"]|"[^"]*")+/g)||[];
 const name=(parts.shift()||'').toUpperCase(),params=Object.create(null);
 for(const part of parts){const eq=part.indexOf('=');if(eq>0)params[part.slice(0,eq).toUpperCase()]=part.slice(eq+1);}
 return {name,params,value:line.slice(index+1)};
}

export function parseCalendar(text,{timeZone}={}){
 if(typeof text!=='string'||text.length>2*1024*1024)throw Error('فایل تقویم بزرگ‌تر از ۲ مگابایت است.');
 const lines=text.replace(/^\uFEFF/,'').replace(/\r\n|\r/g,'\n').replace(/\n[ \t]/g,'').split('\n');
 if(!lines.some(l=>l.trim().toUpperCase()==='BEGIN:VCALENDAR')||!lines.some(l=>l.trim().toUpperCase()==='END:VCALENDAR'))throw Error('فایل معتبر ICS انتخاب کن.');
 const events=[],skipped={recurring:0,invalid:0,unsupported:0,cancelled:0},stack=[];let fields=null;
 for(const line of lines){
  const p=property(line);if(!p)continue;
  if(p.name==='BEGIN'){const component=p.value.trim().toUpperCase();stack.push(component);if(component==='VEVENT'&&stack.at(-2)==='VCALENDAR')fields=new Map();continue;}
  if(p.name==='END'){
   const component=p.value.trim().toUpperCase();
   if(component==='VEVENT'&&fields&&stack.at(-1)==='VEVENT'){
    const f=fields;fields=null;
    if(['RRULE','RDATE','EXDATE','RECURRENCE-ID'].some(k=>f.has(k)))skipped.recurring++;
    else if(f.get('STATUS')?.value.toUpperCase()==='CANCELLED')skipped.cancelled++;
    else {
     const a=f.get('DTSTART'),b=f.get('DTEND'),s=a&&calendarDate(a.value,a.params,timeZone),end=b&&calendarDate(b.value,b.params,timeZone);
     if(!s||(b&&!end))skipped.invalid++;
     else if(s.allDay){
      if((b&&(!end.allDay||end.date!==shiftDate(s.date,1)))||f.has('DURATION'))skipped.unsupported++;
      else {const title=unescapeText(f.get('SUMMARY')?.value||'رویداد بدون عنوان').trim()||'رویداد بدون عنوان';events.push({uid:f.get('UID')?.value||'',title,date:s.date,start:'',estimate:30,allDay:true});}
     }else {
      const duration=f.get('DURATION')?.value;
      const dm=duration?.match(/^PT(?:(\d+)H)?(?:(\d+)M)?$/i);
      const elapsed=b?(end.allDay?NaN:Math.ceil((end.instant-s.instant)/60000)):duration?(dm?Number(dm[1]||0)*60+Number(dm[2]||0):NaN):30;
      const offset=b&&!end.allDay?(end.date===s.date?timeToMinutes(end.time)-timeToMinutes(s.time):end.date===shiftDate(s.date,1)&&end.time==='00:00'?1440-timeToMinutes(s.time):NaN):elapsed;
      const minutes=Number.isFinite(offset)&&Math.abs(offset-elapsed)<=1?elapsed:NaN;
      // A task cannot represent a cross-midnight or >12-hour block without loss.
      if(!Number.isFinite(minutes)||minutes<=0||minutes>720||timeToMinutes(s.time)+Math.max(5,minutes)>1440)skipped.unsupported++;
      else {const title=unescapeText(f.get('SUMMARY')?.value||'رویداد بدون عنوان').trim()||'رویداد بدون عنوان';events.push({uid:f.get('UID')?.value||'',title,date:s.date,start:s.time,estimate:Math.max(5,minutes),allDay:false});}
     }
    }
   }
   if(stack.at(-1)===component)stack.pop();
   continue;
  }
  if(fields&&stack.at(-1)==='VEVENT')fields.set(p.name,p);
  if(events.length>2000)throw Error('بیش از ۲۰۰۰ رویداد؛ فایل را به بازه‌های کوچک‌تر تقسیم کن.');
 }
 return {events,skipped};
}

async function fingerprint(value){
 const bytes=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
 return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
}

export async function calendarPreview(parsed,tasks,from,to){
 const ids=new Set(tasks.map(t=>t.id)),seen=new Set(),items=[];let outside=0,duplicates=0;
 for(const ev of parsed.events){
  if(ev.date<from||ev.date>to){outside++;continue;}
  // RFC UID identifies an event across repeated imports. OneByOne's own UID
  // is also recognized, including exported percent-encoded identifiers.
  const own=ev.uid.endsWith('@onebyone.hades');
  let ownId='';if(own){try{ownId=decodeURIComponent(ev.uid.slice(0,-'@onebyone.hades'.length));}catch{}}
  const id='ics-'+await fingerprint(ev.uid?'uid:'+ev.uid:JSON.stringify([ev.title,ev.date,ev.start,ev.estimate]));
  if(ids.has(id)||(ownId&&ids.has(ownId))||seen.has(id)){duplicates++;continue;}
  seen.add(id);items.push({...ev,id,ownId});
 }
 items.sort((a,b)=>a.date.localeCompare(b.date)||a.start.localeCompare(b.start)||a.title.localeCompare(b.title,'fa'));
 return {items,outside,duplicates,skipped:parsed.skipped};
}

export function importCalendarTasks(state,items,selected){
 const ids=new Set(state.tasks.map(t=>t.id)),want=new Set(selected),created=[];
 for(const ev of items){if(!want.has(ev.id)||ids.has(ev.id)||(ev.ownId&&ids.has(ev.ownId)))continue;
  const t=cleanTask({id:ev.id,title:ev.title,date:ev.date,start:ev.start,estimate:ev.estimate,notes:ev.allDay?'از تقویم: رویداد تمام‌روز؛ ۳۰ دقیقه برآورد اولیه است.':'واردشده از تقویم ICS'});
  if(t){ids.add(t.id);created.push(t);}
 }
 return {tasks:[...state.tasks,...created],created};
}

function encode64(bytes){
 let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(s);
}

function decode64(s,max){
 if(typeof s!=='string'||s.length>Math.ceil(max/3)*4+4||!/^[A-Za-z0-9+/]*={0,2}$/.test(s))throw Error('ساختار پشتیبان رمزدار معتبر نیست.');
 return Uint8Array.from(atob(s),x=>x.charCodeAt(0));
}

async function backupKey(password,salt,iterations){
 if(typeof password!=='string'||password.length<10||password.length>256)throw Error('عبارت عبور باید ۱۰ تا ۲۵۶ نویسه باشد.');
 const subtle=globalThis.crypto?.subtle;if(!subtle)throw Error('رمزگذاری به مرورگر سازگار و HTTPS نیاز دارد.');
 const key=await subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
 return subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations},key,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}

export async function encryptBackup(state,password){
 const plain=new TextEncoder().encode(JSON.stringify(state));
 if(plain.length>LIMIT)throw Error('حجم داده برای این قالب بیش از ۱۲ مگابایت است.');
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),iterations=600000,key=await backupKey(password,salt,iterations);
 const aad=new TextEncoder().encode('OneByOne encrypted backup v1');
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},key,plain);
 return {format:'onebyone-encrypted',version:1,kdf:'PBKDF2-SHA256',cipher:'AES-256-GCM',iterations,salt:encode64(salt),iv:encode64(iv),data:encode64(new Uint8Array(encrypted))};
}

export async function decryptBackup(raw,password){
 if(!raw||raw.format!=='onebyone-encrypted'||raw.version!==1||raw.kdf!=='PBKDF2-SHA256'||raw.cipher!=='AES-256-GCM'||raw.iterations!==600000)throw Error('قالب پشتیبان رمزدار پشتیبانی نمی‌شود.');
 const salt=decode64(raw.salt,16),iv=decode64(raw.iv,12),data=decode64(raw.data,LIMIT+16);
 if(salt.length!==16||iv.length!==12||data.length<16||data.length>LIMIT+16)throw Error('ساختار پشتیبان رمزدار معتبر نیست.');
 const key=await backupKey(password,salt,raw.iterations),aad=new TextEncoder().encode('OneByOne encrypted backup v1');
 try{const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad},key,data);return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('عبارت عبور اشتباه است یا فایل آسیب دیده است.');}
}

export function backupSummary(current,incoming){
 const summary=[];
 for(const [key,label] of [['tasks','کار'],['habits','عادت'],['goals','هدف'],['projects','پروژه'],['routines','تکرار'],['sessions','نوبت تمرکز']]){
  const existing=new Map(current[key].map(x=>[x.id,x]));let add=0,changed=0;
  for(const x of incoming[key]){if(!existing.has(x.id))add++;else if(JSON.stringify(x)!==JSON.stringify(existing.get(x.id)))changed++;}
  summary.push({key,label,add,changed,total:incoming[key].length});
 }
 for(const [key,label] of [['dailyNotes','یادداشت روز'],['reviews','مرور هفته'],['dailyCapacity','ظرفیت روز'],['moods','حال‌وهوا'],['sleep','خواب']]){
  let add=0,changed=0;for(const [d,v] of Object.entries(incoming[key])){if(!Object.hasOwn(current[key],d))add++;else if(JSON.stringify(v)!==JSON.stringify(current[key][d]))changed++;}
  summary.push({key,label,add,changed,total:Object.keys(incoming[key]).length});
 }
 return summary;
}

export function prepareRestore(current,incoming,prefer='current',copySettings=false){
 const next=prefer==='file'?mergeBackup(current,incoming):mergeBackup(incoming,current);
 next.settings=copySettings?incoming.settings:current.settings;
 next.timer=current.timer;next.onboarded=current.onboarded||incoming.onboarded;
 // The running timer must continue referencing the same local task.
 if(current.timer?.taskId){const running=current.tasks.find(t=>t.id===current.timer.taskId);if(running)next.tasks=next.tasks.map(t=>t.id===running.id?running:t);}
 return next;
}
