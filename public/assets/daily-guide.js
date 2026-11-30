import { localDate, validDate, dailyMetrics, timeToMinutes, PRIORITIES } from './core.js';
import {dailyFocus} from './flow.js';

export function nextTask(state, options={}, now=new Date()){
 const date=localDate(now), budget=[15,30,60,90].includes(options.minutes)?options.minutes:30;
 const levels=['low','medium','high'], energy=levels.includes(options.energy)?options.energy:'any';
 const minute=now.getHours()*60+now.getMinutes()+(now.getSeconds()+now.getMilliseconds()/1000)/60;
 const open=state.tasks.filter(t=>t.date===date&&!t.done);
 if(state.timer)return {kind:'timer',budget,window:0};
 if(!open.length)return {kind:'empty',budget,window:budget};
 const active=open.filter(t=>t.start&&timeToMinutes(t.start)<=minute&&timeToMinutes(t.start)+t.estimate>minute);
 const nextStart=Math.min(1440,...open.filter(t=>t.start&&timeToMinutes(t.start)>minute).map(t=>timeToMinutes(t.start)));
 let window=Math.min(budget,nextStart-minute);
 if(active.length)window=Math.min(window,...active.map(t=>timeToMinutes(t.start)+t.estimate-minute));
 window=Math.floor(window);
 if(window<1)return {kind:'no-time',budget,window:Math.max(0,window)};
 const candidates=(active.length?active:open.filter(t=>!t.start||timeToMinutes(t.start)+t.estimate<=minute)).filter(t=>energy==='any'||levels.indexOf(t.energy)<=levels.indexOf(energy));
 if(!candidates.length)return {kind:active.length?'commitment':'no-match',budget,window};
 const focus=new Set(dailyFocus(state,date).map(t=>t.id));
 const rank=t=>PRIORITIES.indexOf(t.priority)*2+(t.urgent?0:1);
 const fit=candidates.filter(t=>t.estimate<=window);
 const task=(fit.length?fit:candidates).slice().sort((a,b)=>Number(!focus.has(a.id))-Number(!focus.has(b.id))||rank(a)-rank(b)||a.estimate-b.estimate||a.id.localeCompare(b.id))[0];
 return {kind:'suggestion',task,minutes:Math.min(task.estimate,window,state.settings.focusMinutes),window,budget,partial:task.estimate>window,pinned:focus.has(task.id),active:active.length>0,conflicts:active.length>1};
}

export function carryCandidates(state,source){return state.tasks.filter(t=>t.date===source&&!t.done&&t.id!==state.timer?.taskId);}

export function carryPreview(state,source,destination,ids){
 if(!validDate(source)||!validDate(destination)||destination<=source)return {valid:false,tasks:[],minutes:0,planned:0,capacity:0,remaining:0};
 const wanted=new Set(ids),tasks=carryCandidates(state,source).filter(t=>wanted.has(t.id)),metrics=dailyMetrics(state,destination);
 const minutes=tasks.reduce((sum,t)=>sum+t.estimate,0);
 return {valid:true,tasks,minutes,planned:metrics.planned,capacity:metrics.capacity,remaining:metrics.capacity-metrics.planned-minutes};
}

export function carryApply(state,source,destination,ids){
 const moving=new Set(carryPreview(state,source,destination,ids).tasks.map(t=>t.id));
 return {tasks:state.tasks.map(t=>moving.has(t.id)?{...t,date:destination,start:''}:t),count:moving.size};
}

export function guideCard(r,options,ui){
 const {button,icon,e,fa,durationLabel}=ui;
 const segmented=(key,items)=>`<div class="segmented" role="group" aria-label="${key==='minutes'?'زمان آزاد':'انرژی فعلی'}">${items.map(([v,l])=>`<button type="button" data-action="guide-option" data-key="${key}" data-value="${v}" class="${options[key]===v?'selected':''}" aria-pressed="${options[key]===v}">${l}</button>`).join('')}</div>`;
 let body;
 if(r.kind==='suggestion'){
 const trace=ui.trace?.(r.task);const reasons=[r.active?'در بازهٔ رزروشدهٔ همین کار هستی':r.pinned?'یکی از سه کار اصلی انتخابی توست':r.task.priority==='important'?'کار مهم امروز است':r.task.urgent?'کار فوری است':'از کارهای باز امروز است',r.partial?'فقط یک شروع کوتاه پیشنهاد شده؛ قرار نیست کل کار تمام شود':'برآورد کل کار در وقت آزاد جا می‌گیرد'];
 if(r.conflicts)reasons.push('بازه‌ها تداخل دارند؛ نقشهٔ روز را بررسی کن');
 if(r.window<r.budget)reasons.push('تا تعهد بعدی یا پایان بازه زمان کمتری داری');
 body=`<div class="next-step-content"><span class="lead-icon">${icon('flag')}</span><div><h2>${e(r.task.title)}</h2><p>${e(r.task.next||r.task.steps?.find(s=>!s.done)?.title||'اولین قدم کوچک این کار را انتخاب کن.')}</p>${r.task.trigger?`<span class="ifthen-line">اگر ${e(r.task.trigger)}، آنگاه ${e(r.task.next||r.task.title)}.</span>`:''}${trace?.goal||trace?.project?`<p class="guide-trace">مسیر: ${[trace.goal,trace.project].filter(Boolean).map(e).join(' ← ')} <a class="text-link" href="#/goals">دیدن اهداف</a></p>`:''}<p class="guide-reason">${reasons.join(' · ')}</p></div></div><div class="next-step-bottom"><span>${durationLabel(r.minutes)} نوبت تمرکز · برآورد کل ${durationLabel(r.task.estimate)}</span>${button(icon('play')+'شروع '+fa(r.minutes)+' دقیقه','guide-focus','primary small',`data-id="${e(r.task.id)}" data-minutes="${r.minutes}"`)}</div>`;
 }else{
 const messages={timer:['یک نوبت تمرکز یا استراحت باز است.','نوبت فعلی را ادامه بده.','focus','رفتن به اتاق تمرکز'],empty:['کار بازی برای امروز نداری.','یک کار ثبت کن یا از صندوق کارها انتخاب کن.','inbox','دیدن صندوق'],commitment:['الان یک تعهد زمان‌دار داری.','انرژی انتخابی با آن کار نمی‌خواند؛ برنامه را بررسی کن.','week','دیدن برنامه'],'no-match':['کار مناسبی با این شرایط پیدا نشد.','زمان یا انرژی انتخابی را عوض کن، یا منتظر بازهٔ بعدی بمان.','week','دیدن برنامه'],'no-time':['وقت آزاد کافی نیست.','زمان دیگری را برای شروع انتخاب کن.','week','دیدن برنامه']};
 const [title,description,route,label]=messages[r.kind]||messages['no-match'];
 body=`<div class="next-step-content"><span class="lead-icon">${icon('spark')}</span><div><h2>${title}</h2><p>${description}</p></div></div><div class="next-step-bottom"><span>پیشنهاد، نه اجبار.</span><a class="button secondary small" href="#/${route}">${label}</a></div>`;
 }
 return `<section class="panel next-step guide-card"><div class="panel-heading"><h2>الان چه کار کنم؟</h2><span class="small-caption">یک پیشنهاد روشن</span></div><div class="guide-inputs"><div><span class="small-caption">چقدر وقت داری؟</span>${segmented('minutes',[[15,'۱۵'],[30,'۳۰'],[60,'۶۰'],[90,'۹۰']].map(([v,l])=>[v,l+' دقیقه']))}</div><div><span class="small-caption">انرژی‌ات چطور است؟</span>${segmented('energy',[['any','فرقی ندارد'],['low','کم'],['medium','متوسط'],['high','زیاد']])}</div>${ui.loggedEnergy&&options.energy!==ui.loggedEnergy?`<div class="guide-energy"><span class="small-caption">اگر هنوز همان انرژی ثبت‌شده را داری:</span>${button('استفاده از انرژی ثبت‌شده','guide-option','quiet small',`data-key="energy" data-value="${e(ui.loggedEnergy)}"`)}</div>`:''}</div>${body}</section>`;
}

export function carryForm(candidates,destination,ui){
 const {dialogHeader,button,e,durationLabel}=ui;
 return `${dialogHeader('جمع‌بندی این روز','فقط کارهایی را انتخاب کن که می‌خواهی دوباره برایشان جا باز کنی.')}<form id="carry-form"><label for="carry-date">انتقال به تاریخ</label><input id="carry-date" name="destination" type="date" min="${destination}" value="${destination}" required><p class="field-help">ساعت شروع کارهای منتقل‌شده پاک می‌شود؛ برآورد، زمان ثبت‌شده و سایر اطلاعات حفظ می‌شوند.</p><div class="carry-list">${candidates.map(t=>`<label class="carry-item"><input type="checkbox" name="task" value="${e(t.id)}" checked><span><strong>${e(t.title)}</strong><small>${durationLabel(t.estimate)}${t.start?' · ساعت قبلی '+e(t.start):''}</small></span></label>`).join('')}</div><div id="carry-preview" class="carry-preview" aria-live="polite"></div><div class="dialog-footer">${button('انصراف','close-dialog','quiet')}<button type="submit" id="carry-submit" class="button primary">انتقال موارد انتخاب‌شده</button></div></form>`;
}
