import { validDate, localDate, plannerClock, shiftDate, weekDates, dailyMetrics, cleanTask, uid } from './core.js';
import { linkedHabitCard } from './integration.js';

import {persianParts,persianMonth,persianYearMonths,MONTH_NAMES} from './jalali.js';
export {persianParts,persianMonth} from './jalali.js';

export function occurs(rule,date){
 if(!validDate(date)||date<rule.startDate||(rule.endDate&&date>rule.endDate))return false;
 if(rule.cadence==='daily')return true;
 if(rule.cadence==='weekly')return new Date(date+'T12:00:00').getDay()===new Date(rule.startDate+'T12:00:00').getDay();
 const anchor=persianParts(rule.startDate).day,month=persianMonth(date);
 return persianParts(date).day===Math.min(anchor,month.days.length);
}

export function occurrenceId(ruleId,date){
 const plain=`r-${ruleId}-${date}`;
 if(plain.length<=80)return plain;
 let hash=2166136261;
 for(let i=0;i<ruleId.length;i++)hash=Math.imul(hash^ruleId.charCodeAt(i),16777619);
 return `r-${ruleId.slice(0,40)}-${(hash>>>0).toString(36)}-${date}`;
}

export function materializeRoutines(state,today=plannerClock(state.settings).date,days=7){
 if(!validDate(today))return {tasks:state.tasks,routines:state.routines,count:0,changed:false};
 const until=shiftDate(today,Math.max(1,Math.min(30,Math.floor(days)||7))-1),tasks=state.tasks.slice(),keys=new Set(tasks.filter(t=>t.routineId&&t.routineDate).map(t=>JSON.stringify([t.routineId,t.routineDate])));
 const taskIds=new Set(tasks.map(t=>t.id));
 let count=0,changed=false;
 const routines=state.routines.map(rule=>{
  if(!rule.active||rule.startDate>until||(rule.endDate&&rule.endDate<today))return rule;
  const end=rule.endDate&&rule.endDate<until?rule.endDate:until;
  let from=rule.startDate>today?rule.startDate:today;
  if(rule.through&&rule.through>=from)from=shiftDate(rule.through,1);
  if(from>end)return rule;
  const project=state.projects.find(p=>p.id===rule.projectId);
  for(let d=from;d<=end;d=shiftDate(d,1)){
   const key=JSON.stringify([rule.id,d]);if(!occurs(rule,d)||keys.has(key))continue;
   const task=cleanTask({title:rule.title,date:d,start:rule.start,estimate:rule.estimate,next:rule.next,projectId:rule.projectId,project:project?.title||rule.project,routineId:rule.id,routineDate:d,id:taskIds.has(occurrenceId(rule.id,d))?uid():occurrenceId(rule.id,d)});
   if(task){tasks.push(task);keys.add(key);taskIds.add(task.id);count++;}
  }
  changed=true;return {...rule,through:end};
 });
 return {tasks,routines,count,changed};
}

export function projectTasks(state,projectId){return state.tasks.filter(t=>t.projectId===projectId);}

export function goalProgress(state,goalId){
 const projects=state.projects.filter(p=>p.goalId===goalId&&p.status!=='archived');
 const ids=new Set(projects.map(p=>p.id)),tasks=state.tasks.filter(t=>ids.has(t.projectId));
 return {projects,tasks,done:tasks.filter(t=>t.done).length,doneProjects:projects.filter(p=>p.status==='done').length};
}

export function taskTrace(state,task){
 const project=state.projects.find(p=>p.id===task.projectId);
 const goal=project?state.goals.find(g=>g.id===project.goalId):null;
 return {project:project?.title||task.project||'',goal:goal?.title||''};
}

export function timeReport(state,from,to){
 if(!validDate(from)||!validDate(to)||to<from)return null;
 const tasks=state.tasks.filter(t=>t.date&&t.date>=from&&t.date<=to);
 const sessions=state.sessions.filter(s=>s.date>=from&&s.date<=to);
 const measured=tasks.filter(t=>t.done&&t.actual>0);
 const total=tasks.reduce((a,t)=>a+t.estimate,0),actual=tasks.reduce((a,t)=>a+t.actual,0);
 const groups=new Map();
 for(const t of tasks){const trace=taskTrace(state,t),name=trace.project||'بدون پروژه';const key=t.projectId?'project:'+t.projectId:'legacy:'+name;const g=groups.get(key)||{name,planned:0,actual:0,count:0,done:0};g.planned+=t.estimate;g.actual+=t.actual;g.count++;if(t.done)g.done++;groups.set(key,g);}
 const moodDays=Object.keys(state.moods).filter(d=>d>=from&&d<=to).sort();
 const sleepDays=Object.keys(state.sleep).filter(d=>d>=from&&d<=to).sort();
 return {from,to,tasks:tasks.length,done:tasks.filter(t=>t.done).length,planned:total,actual,focus:sessions.reduce((a,s)=>a+s.minutes,0),samples:measured.length,sampleEstimate:measured.reduce((a,t)=>a+t.estimate,0),sampleActual:measured.reduce((a,t)=>a+t.actual,0),groups:[...groups.values()].sort((a,b)=>b.actual-a.actual||b.planned-a.planned),moodCount:moodDays.length,sleepCount:sleepDays.length,sleepMean:sleepDays.length?Math.round(sleepDays.reduce((a,d)=>a+state.sleep[d].minutes,0)/sleepDays.length):null};
}

export function timeCost(minutes,days,capacity){
 const n=Math.max(0,Math.min(1440,Number(minutes)||0)),d=Math.max(1,Math.min(7,Math.floor(Number(days)||1))),weekly=n*d;
 return {weekly,monthly:weekly*52/12,yearly:weekly*52,share:capacity>0?weekly/capacity*100:null};
}

export function projectPicker(state,current='',ui){
 const {e}=ui;const projects=state.projects.filter(p=>p.status==='active'||p.id===current);
 return `<label for="task-project-id">پروژهٔ مرتبط (اختیاری)</label><select id="task-project-id" name="projectId"><option value="">بدون اتصال به پروژه</option>${projects.map(p=>`<option value="${e(p.id)}" ${p.id===current?'selected':''}>${e(p.title)}${p.status!=='active'?' (غیرفعال)':''}</option>`).join('')}${current&&!projects.some(p=>p.id===current)?`<option value="${e(current)}" selected>پروژهٔ قدیمی</option>`:''}</select>`;
}

export function goalsView(state,ui,date=plannerClock(state.settings).date){
 const {heading,button,e,fa,dateLabel,icon}=ui;
 const statusLabel={active:'فعال',done:'تمام شده',archived:'آرشیو'};
 const horizonLabel={year:'سالانه',quarter:'سه‌ماهه',month:'ماهانه',long:'بلندمدت'};
 const goals=state.goals.filter(g=>g.status!=='archived'),archived=state.goals.filter(g=>g.status==='archived');
 const cards=goals.map(g=>{const p=goalProgress(state,g.id),pct=p.tasks.length?Math.round(100*p.done/p.tasks.length):0;return `<article class="panel compass-goal"><div class="panel-heading"><span class="small-caption">${horizonLabel[g.horizon]} · ${statusLabel[g.status]}</span>${button('ویرایش','goal-edit','quiet small',`data-id="${e(g.id)}"`)}</div><div class="compass-body"><h2>${e(g.title)}</h2>${g.why?`<p>${e(g.why)}</p>`:''}${g.outcome?`<p><strong>نتیجهٔ مطلوب:</strong> ${e(g.outcome)}</p>`:''}${g.due?`<p class="small-caption">تا ${dateLabel(g.due,{year:'numeric'})}</p>`:''}<div class="compass-progress" aria-label="${fa(p.done)} از ${fa(p.tasks.length)} کار تکمیل شده"><i style="width:${pct}%"></i></div><p class="small-caption">${fa(p.done)} از ${fa(p.tasks.length)} کار مرتبط تکمیل شده · ${fa(p.doneProjects)} از ${fa(p.projects.length)} پروژه تمام شده. این شمارش، تحقق خود هدف را تضمین نمی‌کند.</p>${linkedHabitCard(state,'goal',g.id,date,ui)}<div class="compass-actions">${button(icon('plus')+'پروژه برای این هدف','project-new','secondary small',`data-goal="${e(g.id)}"`)}</div></div></article>`;}).join('');
 const projects=state.projects.filter(p=>p.status!=='archived');
 const projectCards=projects.map(p=>{const ts=projectTasks(state,p.id),done=ts.filter(t=>t.done).length,g=state.goals.find(g=>g.id===p.goalId),open=ts.filter(t=>!t.done);return `<article class="panel compass-project"><div class="panel-heading"><span class="small-caption">${statusLabel[p.status]}${g?' · '+e(g.title):' · بدون هدف مرتبط'}</span>${button('ویرایش','project-edit','quiet small',`data-id="${e(p.id)}"`)}</div><div class="compass-body"><h3>${e(p.title)}</h3>${p.outcome?`<p>${e(p.outcome)}</p>`:''}${p.due?`<p class="small-caption">تا ${dateLabel(p.due,{year:'numeric'})}</p>`:''}<p class="small-caption">${fa(done)} از ${fa(ts.length)} کار انجام شده · ${fa(ts.reduce((n,t)=>n+t.actual,0))} دقیقه ثبت شده</p>${open.slice(0,4).map(t=>`<button class="compass-task" data-action="edit-task" data-id="${e(t.id)}">${e(t.title)} <span>${t.date?dateLabel(t.date):'صندوق کارها'}</span></button>`).join('')}${ts.length?`<details class="compass-all"><summary>همهٔ ${fa(ts.length)} کار</summary>${ts.map(t=>`<button class="compass-task" data-action="edit-task" data-id="${e(t.id)}">${t.done?'✓ ':''}${e(t.title)}</button>`).join('')}</details>`:''}${linkedHabitCard(state,'project',p.id,date,ui)}<div class="compass-actions">${p.status==='active'?button(icon('plus')+'قدم تازه','project-task','primary small',`data-id="${e(p.id)}"`):''}</div></div></article>`;}).join('');
 return `${heading('MOIRA / مسیر زندگی','هدف تا قدم بعدی','نتیجه‌ای که می‌خواهی مشخص کن، پروژه بساز و کارهای واقعی را به آن وصل کن.',button(icon('plus')+'هدف تازه','goal-new','primary'))}<section class="compass-intro panel"><div class="compass-body"><strong>هدف ← پروژه ← کار و عادت</strong><p class="small-caption">آمار عادت‌ها: ${dateLabel(weekDates(date,state.settings.weekStart)[0],{weekday:undefined})} تا ${dateLabel(weekDates(date,state.settings.weekStart)[6],{weekday:undefined})}</p><p>لازم نیست برای هر کار هدف بسازی. برای کارهای عادی از همان «روز من» استفاده کن.</p></div></section><div class="compass-grid">${cards||'<p class="compass-empty">هنوز هدفی نداری. از یک نتیجهٔ مشخص شروع کن.</p>'}</div><div class="compass-section-heading"><h2>پروژه‌ها</h2>${button('پروژهٔ تازه','project-new','secondary small')}</div><div class="compass-grid">${projectCards||'<p class="compass-empty">پروژه‌ها می‌توانند مستقل یا مرتبط با یک هدف باشند.</p>'}</div>${archived.length||state.projects.some(p=>p.status==='archived')?`<details class="panel compass-archive"><summary>آرشیو اهداف و پروژه‌ها</summary><div class="compass-body">${archived.map(g=>button(e(g.title),'goal-edit','secondary small',`data-id="${e(g.id)}"`)).join('')}${state.projects.filter(p=>p.status==='archived').map(p=>button(e(p.title),'project-edit','secondary small',`data-id="${e(p.id)}"`)).join('')}</div></details>`:''}`;
}

export function goalForm(g,ui){
 const {dialogHeader,e,button}=ui;
 return `${dialogHeader(g.id?'ویرایش هدف':'هدف تازه','یک نتیجهٔ مشخص، نه یک فهرست بلند.')}<form id="goal-form" data-id="${e(g.id)}"><label for="goal-title">عنوان هدف</label><input id="goal-title" name="title" maxlength="120" value="${e(g.title)}" required placeholder="مثلاً: ساخت فیلم کوتاه"><label for="goal-horizon">افق زمانی</label><select id="goal-horizon" name="horizon">${[['year','سالانه'],['quarter','سه‌ماهه'],['month','ماهانه'],['long','بلندمدت']].map(([v,l])=>`<option value="${v}" ${g.horizon===v?'selected':''}>${l}</option>`).join('')}</select><label for="goal-outcome">نتیجهٔ قابل مشاهده (اختیاری)</label><textarea id="goal-outcome" name="outcome" maxlength="500" rows="2">${e(g.outcome)}</textarea><label for="goal-why">چرا برایت مهم است؟ (اختیاری)</label><textarea id="goal-why" name="why" maxlength="800" rows="2">${e(g.why)}</textarea><label for="goal-due">تاریخ هدف (اختیاری)</label><input id="goal-due" name="due" type="date" value="${e(g.due)}">${g.id?`<label for="goal-status">وضعیت</label><select id="goal-status" name="status">${[['active','فعال'],['done','تمام شده'],['archived','آرشیو']].map(([v,l])=>`<option value="${v}" ${g.status===v?'selected':''}>${l}</option>`).join('')}</select>`:''}<div class="dialog-footer">${button('انصراف','close-dialog','quiet')}<button class="button primary" type="submit">ذخیرهٔ هدف</button></div></form>`;
}

export function projectForm(state,p,ui){
 const {dialogHeader,e,button}=ui;
 return `${dialogHeader(p.id?'ویرایش پروژه':'پروژهٔ تازه')}<form id="project-form" data-id="${e(p.id)}"><label for="project-title">نام پروژه</label><input id="project-title" name="title" maxlength="60" value="${e(p.title)}" required><label for="project-goal">هدف مرتبط (اختیاری)</label><select id="project-goal" name="goalId"><option value="">پروژهٔ مستقل</option>${state.goals.filter(g=>g.status!=='archived'||g.id===p.goalId).map(g=>`<option value="${e(g.id)}" ${g.id===p.goalId?'selected':''}>${e(g.title)}</option>`).join('')}</select><label for="project-outcome">خروجی مورد انتظار</label><textarea id="project-outcome" name="outcome" rows="2" maxlength="500">${e(p.outcome)}</textarea><label for="project-due">تاریخ هدف (اختیاری)</label><input id="project-due" name="due" type="date" value="${e(p.due)}">${p.id?`<label for="project-status">وضعیت</label><select id="project-status" name="status">${[['active','فعال'],['done','تمام شده'],['archived','آرشیو']].map(([v,l])=>`<option value="${v}" ${p.status===v?'selected':''}>${l}</option>`).join('')}</select>`:''}<div class="dialog-footer">${button('انصراف','close-dialog','quiet')}<button class="button primary" type="submit">ذخیرهٔ پروژه</button></div></form>`;
}

export function routinesView(state,ui){
 const {heading,button,e,fa,dateLabel,icon,durationLabel}=ui;
 const labels={daily:'روزانه',weekly:'هفتگی (روز شروع)',monthly:'ماهانه (تقویم شمسی)'};
 return `${heading('کارهای تکراری','یک بار تعریف کن.','هنگام باز کردن برنامه، کارهای هفت روز آینده از قالب‌های فعال ساخته می‌شوند. اگر کاری را حذف یا جابه‌جا کنی، دوباره ساخته نمی‌شود.',button(icon('plus')+'تکرار تازه','routine-new','primary'))}<section class="panel compass-intro"><div class="compass-body"><p>تعهدهای گذشته خودکار انباشته نمی‌شوند. توقف یا ویرایش قالب، کارهایی را که قبلاً ساخته شده‌اند تغییر نمی‌دهد.</p>${button('ساخت کارهای ۳۰ روز آینده','routine-generate','secondary small')}</div></section><div class="compass-grid">${state.routines.map(r=>`<article class="panel compass-project"><div class="panel-heading"><span class="small-caption">${r.active?'فعال':'متوقف'} · ${labels[r.cadence]}</span>${button('ویرایش','routine-edit','quiet small',`data-id="${e(r.id)}"`)}</div><div class="compass-body"><h3>${e(r.title)}</h3><p>${durationLabel(r.estimate)}${r.start?' · '+e(r.start):''}</p><p class="small-caption">از ${dateLabel(r.startDate,{year:'numeric'})}${r.endDate?' تا '+dateLabel(r.endDate,{year:'numeric'}):''}${r.through?' · بررسی تا '+dateLabel(r.through):''}</p><div class="compass-actions">${button(r.active?'توقف':'فعال‌سازی','routine-toggle','secondary small',`data-id="${e(r.id)}"`)}</div></div></article>`).join('')||'<p class="compass-empty">مثلاً «مرور برنامه»، هر شنبه. یک بار تعریف کن و روزهای آینده آماده می‌شوند.</p>'}</div>`;
}

export function routineForm(state,r,ui){
 const {dialogHeader,e,button}=ui;
 return `${dialogHeader(r.id?'ویرایش تکرار':'کار تکرارشونده')}<form id="routine-form" data-id="${e(r.id)}"><label for="routine-title">نام کار</label><input id="routine-title" name="title" maxlength="180" value="${e(r.title)}" required><label for="routine-cadence">هر چند وقت؟</label><select id="routine-cadence" name="cadence">${[['daily','روزانه'],['weekly','هفتگی، در روز تاریخ شروع'],['monthly','ماهانه، روز شمسی تاریخ شروع']].map(([v,l])=>`<option value="${v}" ${r.cadence===v?'selected':''}>${l}</option>`).join('')}</select><div class="form-grid"><div><label for="routine-startdate">از تاریخ</label><input id="routine-startdate" name="startDate" type="date" value="${e(r.startDate)}" required></div><div><label for="routine-enddate">تا تاریخ (اختیاری)</label><input id="routine-enddate" name="endDate" type="date" value="${e(r.endDate)}"></div><div><label for="routine-start">ساعت (اختیاری)</label><input id="routine-start" name="start" type="time" value="${e(r.start)}"></div><div><label for="routine-estimate">دقیقه</label><input id="routine-estimate" name="estimate" type="number" min="5" max="720" value="${r.estimate}" required></div></div>${projectPicker(state,r.projectId,ui)}<label for="routine-next">قدم اول (اختیاری)</label><input id="routine-next" name="next" maxlength="250" value="${e(r.next)}"><p class="field-help">تغییرات فقط روی کارهای جدید اثر می‌گذارند. اگر ماه کوتاه‌تر باشد، تکرار در آخرین روز ماه انجام می‌شود.</p><p id="routine-error" class="form-error" role="alert"></p><div class="dialog-footer">${button('انصراف','close-dialog','quiet')}<button type="submit" class="button primary">ذخیره</button></div></form>`;
}

export function calendarView(state,date,ui,mode='month'){
 const {heading,button,fa,dateLabel,e}=ui,m=persianMonth(date,state.settings.weekStart);
 const names=['یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه','شنبه'];
 const byDate=new Map();
 for(const t of state.tasks){if(!t.date)continue;if(!byDate.has(t.date))byDate.set(t.date,[]);byDate.get(t.date).push(t);}
 const modeBar=`<div class="calendar-modebar"><div class="segmented" role="group" aria-label="نمای تقویم">${[['month','ماه'],['year','سال']].map(([id,label])=>`<button type="button" data-action="calendar-mode" data-value="${id}" class="${mode===id?'selected':''}" aria-pressed="${mode===id}">${label}</button>`).join('')}</div>${button('انتخاب تاریخ شمسی','pick-date','secondary small')}${button('ورود تقویم','calendar-import','quiet small')}</div>`;
 if(mode==='year'){
  const months=persianYearMonths(m.year,state.settings.weekStart);
  const monthCards=months.map(month=>{
   let planned=0,total=0,done=0;
   for(const day of month.days){const ts=byDate.get(day)||[];total+=ts.length;done+=ts.filter(t=>t.done).length;planned+=ts.reduce((sum,t)=>sum+t.estimate,0);}
   return `<button class="calendar-month-card ${m.month===month.month?'current':''}" data-action="calendar-open-month" data-date="${month.first}" aria-label="${MONTH_NAMES[month.month-1]} ${fa(m.year)}؛ ${fa(total)} کار"><strong>${MONTH_NAMES[month.month-1]}</strong><small>${fa(done)} از ${fa(total)} کار انجام شده</small><span>${fa(Math.round(planned/60*10)/10)} ساعت برنامه</span><i style="--month-progress:${total?done/total*100:0}%"></i></button>`;
  }).join('');
  return `${heading('تقویم شمسی','سال من',fa(m.year),button('سال قبل','calendar-year-prev','secondary small')+button('سال بعد','calendar-year-next','secondary small')+button('امروز','go-today','quiet small'))}${modeBar}<section class="panel calendar-year-panel"><div class="calendar-year-grid">${monthCards||'<p>سال خارج از بازهٔ انتخابگر است؛ با نمای ماه ادامه بده.</p>'}</div></section><p class="small-caption">ماه را انتخاب کن تا برنامهٔ روزهای آن را ببینی. آمار بر اساس تاریخ کارهاست.</p>`;
 }
 let total=0,done=0,planned=0;
 const days=m.days.map(d=>{
  const ts=byDate.get(d)||[],open=ts.filter(t=>!t.done).length,minutes=ts.reduce((n,t)=>n+t.estimate,0),capacity=Math.floor((state.dailyCapacity[d]??state.settings.capacity)*(1-state.settings.buffer/100));
  total+=ts.length;done+=ts.length-open;planned+=minutes;
  return `<button class="calendar-day ${d===plannerClock(state.settings).date?'current':''} ${d===date?'selected-day':''}" data-action="open-day" data-date="${d}" aria-label="${dateLabel(d)}؛ ${fa(open)} کار باز"><strong>${fa(persianParts(d).day)}</strong>${ts.length?`<span>${fa(open)} باز / ${fa(ts.length)}</span><small class="${minutes>capacity?'warning-text':''}">${fa(minutes)} از ${fa(capacity)} دقیقه</small>`:'<span class="small-caption">—</span>'}</button>`;
 }).join('');
 return `${heading('تقویم شمسی','ماه من',MONTH_NAMES[m.month-1]+' '+fa(m.year),button('ماه قبل','month-prev','secondary small')+button('ماه بعد','month-next','secondary small')+button('امروز','go-today','quiet small'))}${modeBar}<p class="small-caption calendar-month-summary">${fa(done)} از ${fa(total)} کار تکمیل شده · ${fa(Math.round(planned/60*10)/10)} ساعت برنامهٔ ماه</p><section class="panel calendar-panel"><div class="calendar-grid">${Array.from({length:7},(_,i)=>`<span class="calendar-weekday">${names[(state.settings.weekStart+i)%7]}</span>`).join('')}${Array.from({length:m.offset},()=>'<span aria-hidden="true" class="calendar-blank"></span>').join('')}${days}</div></section><p class="small-caption">روی هر روز بزن تا جزئیات و کارهای آن را ببینی.</p>`;
}

export function sleepCard(state,date,ui){
 const {button,e,durationLabel}=ui,s=state.sleep[date];
 return `<section class="panel rhythm-quick"><div class="panel-heading"><h2>خواب و استراحت</h2>${button(s?'ویرایش':'ثبت اختیاری','sleep-edit','quiet small',`data-date="${date}" ${date>localDate()?'disabled':''}`)}</div><div class="rhythm-body"><p>${s?durationLabel(s.minutes)+(s.quality?' · کیفیت ثبت‌شده '+e(String(s.quality))+' از ۵':''):'اگر خواستی مدت خواب شب قبل را ثبت کن.'}</p><p class="small-caption">این ثبت به‌طور خودکار ظرفیت یا اولویت کارها را تغییر نمی‌دهد.</p></div></section>`;
}

export function rhythmComparison(state,from,to,ui){
 const {fa,e,dateLabel,durationLabel}=ui;
 const start=from<shiftDate(to,-29)?shiftDate(to,-29):from;
 const data=new Map();
 for(let d=start;d<=to;d=shiftDate(d,1))data.set(d,{date:d,planned:0,done:0,total:0,focus:0});
 for(const t of state.tasks){const row=data.get(t.date);if(row){row.planned+=t.estimate;row.total++;if(t.done)row.done++;}}
 for(const s of state.sessions){const row=data.get(s.date);if(row)row.focus+=s.minutes;}
 const mood=['خیلی پایین','پایین','معمولی','خوب','خیلی خوب'];
 return `<details class="panel compass-archive"><summary>مقایسهٔ روزبه‌روز (حداکثر ۳۰ روز)</summary><div class="rhythm-comparison" tabindex="0" role="region" aria-label="جدول مقایسهٔ روزها"><table><thead><tr><th>روز</th><th>انجام‌شده / کل</th><th>تمرکز ثبت‌شده</th><th>حال‌وهوا</th><th>خواب ثبت‌شده</th></tr></thead><tbody>${[...data.values()].reverse().map(r=>`<tr><td>${dateLabel(r.date)}</td><td>${fa(r.done)} / ${fa(r.total)}</td><td>${r.focus?durationLabel(r.focus):'—'}</td><td>${state.moods[r.date]?mood[state.moods[r.date].score-1]:'—'}</td><td>${state.sleep[r.date]?durationLabel(state.sleep[r.date].minutes):'—'}</td></tr>`).join('')}</tbody></table></div><div class="compass-body"><p class="small-caption">این جدول فقط هم‌زمانی ثبت‌ها را نشان می‌دهد؛ رابطهٔ علت و معلولی یا نمرهٔ عملکرد ایجاد نمی‌کند.</p></div></details>`;
}

export function reportView(state,date,range,ui){
 const {heading,button,fa,e,durationLabel,dateLabel}=ui;
 const from=shiftDate(date,-(range-1)),r=timeReport(state,from,date);
 return `${heading('CHRONOS / شناخت زمان','زمان کجا می‌رود؟','آمار براساس کارها و نوبت‌های ثبت‌شده است؛ نه نظارت بر دستگاه.',button('تاریخ','pick-date','secondary small'))}<div class="report-range segmented" role="group" aria-label="بازهٔ گزارش">${[7,30,90,365].map(n=>`<button data-action="report-range" data-value="${n}" aria-pressed="${range===n}" class="${range===n?'selected':''}">${fa(n)} روز</button>`).join('')}</div><p class="small-caption">${dateLabel(from,{year:'numeric'})} تا ${dateLabel(date,{year:'numeric'})}</p><div class="review-stats"><div><span>برآورد کارهای تاریخ‌دار</span><strong>${durationLabel(r.planned)}</strong></div><div><span>زمان واقعی ثبت‌شده روی همان کارها</span><strong>${durationLabel(r.actual)}</strong></div><div><span>نوبت‌های تمرکز ثبت‌شده در بازه</span><strong>${durationLabel(r.focus)}</strong></div></div><section class="panel compass-intro"><div class="compass-body"><strong>${fa(r.done)} از ${fa(r.tasks)} کار تاریخ‌دار تکمیل شده</strong><p>برای ${fa(r.samples)} کار تکمیل‌شده با زمان واقعی، تخمین ${durationLabel(r.sampleEstimate)} و زمان ثبت‌شده ${durationLabel(r.sampleActual)} بوده است.</p><p class="small-caption">زمان تمرکز می‌تواند بخشی از زمان واقعی کار باشد؛ این دو با هم جمع نمی‌شوند. زمان واقعی کار به تاریخ برنامهٔ آن نسبت داده شده، نه لزوماً تاریخ انجام.</p></div></section><section class="panel compass-intro"><div class="panel-heading"><h2>زمان براساس پروژه</h2></div><div class="compass-body">${r.groups.map(g=>`<div class="report-project"><span>${e(g.name)}</span><span>${durationLabel(g.actual)} ثبت‌شده · ${durationLabel(g.planned)} برآورد</span></div>`).join('')||'<p>برای دیدن گزارش، ابتدا چند کار ثبت کن.</p>'}</div></section><section class="panel compass-intro"><div class="panel-heading"><h2>ریتم شخصی</h2></div><div class="compass-body"><p>${fa(r.moodCount)} روز ثبت حال‌وهوا · ${fa(r.sleepCount)} روز ثبت خواب${r.sleepMean!==null?' · میانگین خواب ثبت‌شده '+durationLabel(r.sleepMean):''}</p><p class="small-caption">روزهای بدون ثبت وارد میانگین نمی‌شوند. این داده‌ها علت یا تشخیص پزشکی را نشان نمی‌دهند.</p><div class="compass-actions"><a class="text-link" href="#/mood">تاریخچهٔ حال‌وهوا</a>${button('ثبت خواب این روز','sleep-edit','secondary small',`data-date="${date}" ${date>localDate()?'disabled':''}`)}</div></div></section>${rhythmComparison(state,from,date,ui)}${sleepCard(state,date,ui)}`;
}

export function calculatorView(state,options,ui){
 const {heading,fa,durationLabel,button}=ui,c=weekDates(plannerClock(state.settings).date,state.settings.weekStart).reduce((n,d)=>n+dailyMetrics(state,d).capacity,0),r=timeCost(options.minutes,options.days,c);
 return `${heading('پیش از تعهد','هزینهٔ زمانی یک تصمیم','برای مقایسهٔ تصمیم‌ها؛ این محاسبه پیش‌بینی قطعی نیست.')}<section class="panel cost-panel"><div class="compass-body"><form id="cost-form"><div class="form-grid"><div><label for="cost-minutes">دقیقه در هر روز</label><input id="cost-minutes" name="minutes" type="number" min="0" max="1440" value="${options.minutes}" required></div><div><label for="cost-days">چند روز در هفته؟</label><input id="cost-days" name="days" type="number" min="1" max="7" value="${options.days}" required></div></div><button class="button primary small" type="submit">محاسبه</button></form><div class="cost-values">${[['هفته',r.weekly],['ماه (میانگین)',r.monthly],['سال',r.yearly]].map(([l,v])=>`<div><span>${l}</span><strong>${durationLabel(v)}</strong></div>`).join('')}</div><p>${r.share===null?'ظرفیت این هفته صفر است؛ نسبت قابل محاسبه نیست.':'معادل '+fa(Math.round(r.share))+'٪ ظرفیت برنامهٔ هفتهٔ فعلی.'}</p><p class="small-caption">با فرض ۵۲ هفته در سال و ثبات الگو. هیچ کاری به برنامه اضافه نمی‌شود.</p></div></section>`;
}

export function toolsHub(ui){
 const {heading}=ui;
 return `${heading('ابزارهای تکمیلی','برنامه‌ریزی عمیق‌تر','فقط وقتی لازم داری وارد این بخش‌ها شو.')}<div class="compass-grid">${[['goals','اهداف و پروژه‌ها','از نتیجهٔ بلندمدت به کارهای روزانه.'],['routines','کارهای تکراری','تعهدهای تکراری را یک بار تعریف کن.'],['calendar','تقویم ماهانه','روزها در تقویم شمسی.'],['report','گزارش زمان','هفته تا سال؛ داده‌های ثبت‌شده.'],['cost','شبیه‌ساز تعهد','هزینهٔ زمانی قبل از قبول یک تعهد.']].map(([r,t,d])=>`<a class="panel compass-link" href="#/${r}"><h2>${t}</h2><p>${d}</p><span class="text-link">باز کردن ابزار</span></a>`).join('')}</div>`;
}
