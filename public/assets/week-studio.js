import { localDate, weekDates, dailyMetrics, timeToMinutes, minutesToTime, PRIORITIES } from './core.js';

function median(values){const v=values.slice().sort((a,b)=>a-b);const i=Math.floor(v.length/2);return v.length%2?v[i]:(v[i-1]+v[i])/2;}

function freeSlot(day,minutes,gap){
  let cursor=day.start;
  for(const [a,b] of day.occupied.slice().sort((x,y)=>x[0]-y[0])){
    if(cursor+minutes<=a-gap)break;
    if(cursor<b+gap)cursor=b+gap;
  }
  return cursor+minutes<=day.end?cursor:null;
}

function calibrationStats(state){
 const all=[],byProject=new Map();
 for(const t of state.tasks){if(!t.done||t.actual<=0||t.estimate<=0)continue;const ratio=t.actual/t.estimate;all.push(ratio);const project=t.project.trim().toLocaleLowerCase();if(project){if(!byProject.has(project))byProject.set(project,[]);byProject.get(project).push(ratio);}}
 const summary=(v,source)=>({samples:v.length,factor:Math.max(.75,Math.min(2,median(v))),source});
 return {all:all.length>=5?summary(all,'all'):null,projects:new Map([...byProject].filter(([,v])=>v.length>=3).map(([k,v])=>[k,summary(v,'project')]))};
}

export function calibration(state,task,stats=calibrationStats(state)){
 const advice=stats.projects.get(task.project.trim().toLocaleLowerCase())||stats.all;
 if(!advice)return {minutes:task.estimate,samples:0,factor:1,source:'none'};
 return {...advice,minutes:Math.max(5,Math.min(720,Math.round(task.estimate*advice.factor/5)*5))};
}

export function weekDraft(state,date,options={},now=new Date()){
  const today=localDate(now), earliest=Math.ceil((now.getHours()*60+now.getMinutes()+(now.getSeconds()||now.getMilliseconds()?1:0))/5)*5;
  const gap=[0,5,10,15].includes(options.gap)?options.gap:5;
  const days=weekDates(date,state.settings.weekStart).filter(d=>d>=today).map(d=>{
    const metrics=dailyMetrics(state,d);
    return {date:d,start:Math.max(timeToMinutes(state.settings.startTime),d===today?earliest:0),end:timeToMinutes(state.settings.endTime),capacity:metrics.capacity,planned:metrics.planned,added:0,occupied:metrics.tasks.filter(t=>t.start).map(t=>[timeToMinutes(t.start),timeToMinutes(t.start)+t.estimate])};
  });
  const candidates=state.tasks.filter(t=>!t.done&&t.id!==state.timer?.taskId&&(!t.date||(options.overdue&&t.date<today)))
    .sort((a,b)=>Number(b.urgent)-Number(a.urgent)||PRIORITIES.indexOf(a.priority)-PRIORITIES.indexOf(b.priority)||a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));
  const placements=[],skipped=[],stats=options.calibrate?calibrationStats(state):null;
  for(const task of candidates){
    const advice=stats?calibration(state,task,stats):{minutes:task.estimate,samples:0,factor:1,source:'none'};
    const minutes=options.calibrate?advice.minutes:task.estimate;
    const fit=days.filter(d=>d.planned+d.added+minutes<=d.capacity).map(d=>({day:d,start:freeSlot(d,minutes,gap)})).filter(x=>x.start!==null);
    if(options.balance!==false)fit.sort((a,b)=>(a.day.planned+a.day.added+minutes)/Math.max(1,a.day.capacity)-(b.day.planned+b.day.added+minutes)/Math.max(1,b.day.capacity)||a.day.date.localeCompare(b.day.date));
    if(!fit.length){skipped.push({id:task.id,title:task.title,minutes,reason:days.length?'capacity':'past'});continue;}
    const {day,start}=fit[0];
    placements.push({id:task.id,title:task.title,date:day.date,start:minutesToTime(start),estimate:minutes,oldDate:task.date,oldStart:task.start,oldEstimate:task.estimate,calibration:advice});
    day.occupied.push([start,start+minutes]);day.added+=minutes;
  }
  return {placements,skipped,days:days.map(({occupied,...d})=>d),total:candidates.length};
}

export function draftSignature(plan){return JSON.stringify(plan.placements.map(({id,date,start,estimate,oldDate,oldStart,oldEstimate})=>[id,date,start,estimate,oldDate,oldStart,oldEstimate]));}

export function applyDraft(state,plan){
  const rows=new Map(plan.placements.map(p=>[p.id,p]));
  return state.tasks.map(t=>{const p=rows.get(t.id);return p&&!t.done&&t.id!==state.timer?.taskId&&t.date===p.oldDate&&t.start===p.oldStart&&t.estimate===p.oldEstimate?{...t,date:p.date,start:p.start,estimate:p.estimate}:t;});
}

export function undoDraft(state,plan){
  const rows=new Map(plan.placements.map(p=>[p.id,p]));let restored=0;
  const tasks=state.tasks.map(t=>{const p=rows.get(t.id);if(!p||t.done||t.id===state.timer?.taskId||t.date!==p.date||t.start!==p.start||t.estimate!==p.estimate)return t;restored++;return {...t,date:p.oldDate,start:p.oldStart,estimate:p.oldEstimate};});
  return {tasks,restored};
}

export function plannerView(state,selectedDate,options,plan,last,ui){
  const {heading,dateControls,button,icon,e,fa,durationLabel,dateLabel}=ui;
  const total=plan.placements.reduce((n,p)=>n+p.estimate,0);
  const option=(key,title,desc)=>`<button type="button" class="draft-option ${options[key]?'on':''}" data-action="draft-option" data-value="${key}" aria-pressed="${!!options[key]}"><span><strong>${title}</strong><small>${desc}</small></span><span class="draft-switch" aria-hidden="true"></span></button>`;
  return `${heading('ONEBYONE / WEEK STUDIO','هفته را قابل‌انجام کن.','کارهای آزاد را به یک برنامهٔ واقعی تبدیل کن. این پیشنهاد تا وقتی تأیید نکنی هیچ داده‌ای را تغییر نمی‌دهد.',dateControls(true))}
  <div class="draft-layout"><section class="panel draft-controls"><span class="eyebrow">۰۱ / روش چیدن</span><h2>قواعد پیشنهادی</h2><p>کارهای بی‌تاریخ وارد پیش‌نمایش می‌شوند. کارهای دارای تاریخ آینده، انجام‌شده و کار متصل به تایمر ثابت می‌مانند.</p>
  ${option('overdue','کارهای عقب‌افتاده','کارهای باز با تاریخ گذشته را هم دوباره زمان‌بندی کن.')}
  ${option('balance','توزیع متعادل','کارها را با توجه به نسبت پرشدن روزها پخش کن؛ خاموش = اولین روز آزاد.')}
  ${option('calibrate','برآورد از تجربهٔ شخصی','با حداقل ۳ نمونهٔ هم‌پروژه یا ۵ نمونهٔ کلی، میانهٔ نسبت زمان ثبت‌شده به تخمین را اعمال کن.')}
  <div class="draft-gap"><strong>فاصلهٔ بین بازه‌ها</strong><div class="segmented" role="group" aria-label="فاصلهٔ بین کارها">${[0,5,10,15].map(n=>`<button type="button" data-action="draft-gap" data-value="${n}" class="${options.gap===n?'selected':''}" aria-pressed="${options.gap===n}">${fa(n)} دقیقه</button>`).join('')}</div></div>
  <p class="small-caption">برآورد تطبیقی یک پیشنهاد آماری محدود به زمان‌های ثبت‌شده است، نه پیش‌بینی قطعی. ظرفیت روز و بازهٔ کاری از تنظیمات تو می‌آیند.</p></section>
  <section class="panel draft-preview"><span class="eyebrow">۰۲ / پیش‌نمایش زنده</span><h2>طرح پیشنهادی هفته</h2><div class="draft-kpis"><div><strong>${fa(plan.placements.length)}</strong><small>کار جا گرفته</small></div><div><strong>${durationLabel(total)}</strong><small>زمان پیشنهادی</small></div><div><strong>${fa(plan.skipped.length)}</strong><small>بدون جای کافی</small></div></div>
  ${plan.days.length?plan.days.map(d=>{const assigned=plan.placements.filter(p=>p.date===d.date).sort((a,b)=>a.start.localeCompare(b.start));const percent=d.capacity?Math.min(100,(d.planned+d.added)/d.capacity*100):0;return `<article class="draft-day"><header><strong>${dateLabel(d.date)}</strong><small>${fa(d.planned+d.added)} / ${fa(d.capacity)} دقیقه</small></header><div class="draft-meter" role="img" aria-label="${fa(d.planned+d.added)} دقیقه از ${fa(d.capacity)}"><i style="width:${percent}%"></i></div>${assigned.length?assigned.map(p=>`<div class="draft-task"><time dir="ltr">${p.start}</time><span><strong>${e(p.title)}</strong><small>${p.oldDate?'انتقال از تاریخ گذشته · ':''}${durationLabel(p.estimate)}${p.estimate!==p.oldEstimate?` (قبلاً ${durationLabel(p.oldEstimate)}؛ ${fa(p.calibration.samples)} نمونه)`:''}</small></span></div>`).join(''):'<p class="small-caption">بدون کار پیشنهادی تازه</p>'}</article>`;}).join(''):'<p class="notice">این هفته گذشته است؛ هفتهٔ جاری یا آینده را انتخاب کن.</p>'}
  ${plan.skipped.length?`<div class="draft-unplaced"><h3>فعلاً بدون جای کافی</h3>${plan.skipped.map(p=>`<p>${e(p.title)} · ${durationLabel(p.minutes)}</p>`).join('')}<p class="small-caption">این کارها دست‌نخورده می‌مانند. هفته یا ظرفیت دیگری را انتخاب کن.</p></div>`:''}
  <div class="draft-actions">${button(icon('check')+'اعمال این برنامه','draft-apply','primary',plan.placements.length?'':'disabled')}${last?button('بازگردانی آخرین اعمال','draft-undo','secondary'):''}<a class="text-link" href="#/week">دیدن برنامهٔ هفته</a></div></section></div>`;
}
