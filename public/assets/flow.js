import {validDate,plannerClock,shiftDate,dailyMetrics,cleanTask,uid} from './core.js';
export function dailyFocus(state,date){
 if(!validDate(date))return [];
 let ids;try{ids=JSON.parse(state.dailyNotes?.[date]?.focusIds||'[]');}catch{return [];}
 if(!Array.isArray(ids))return [];
 const tasks=new Map(state.tasks.filter(t=>t.date===date).map(t=>[t.id,t]));
 return [...new Set(ids.filter(id=>typeof id==='string'&&tasks.has(id)))].slice(0,3).map(id=>tasks.get(id));
}
export function setDailyFocus(state,date,ids){
 if(!validDate(date)||!Array.isArray(ids)||ids.length>3||new Set(ids).size!==ids.length)return null;
 const allowed=new Set(state.tasks.filter(t=>t.date===date).map(t=>t.id));
 if(ids.some(id=>typeof id!=='string'||!allowed.has(id)))return null;
 return {...state,dailyNotes:{...state.dailyNotes,[date]:{...state.dailyNotes[date],focusIds:JSON.stringify(ids)}}};
}
export function quickTask(state,id,action,minutes=0,now=plannerClock(state.settings).date,newId=uid){
 const t=state.tasks.find(x=>x.id===id);
 if(!t)return {error:'کار دیگر وجود ندارد.'};
 if(action==='duplicate'){
  const copy=cleanTask({...t,id:newId(),date:'',start:'',done:false,actual:0,completedAt:'',createdAt:new Date().toISOString(),routineId:'',routineDate:'',steps:(t.steps||[]).map(s=>({...s,id:newId(),done:false}))});
  return {state:{...state,tasks:[...state.tasks,copy]},task:copy};
 }
 if(action==='move'){
  if(t.done||t.id===state.timer?.taskId)return {error:'کار انجام‌شده یا متصل به تایمر را نمی‌توان منتقل کرد.'};
  const date=shiftDate(t.date&&t.date>=now?t.date:now,1),task={...t,date,start:''};
  return {state:{...state,tasks:state.tasks.map(x=>x.id===id?task:x)},task};
 }
 if(action==='log'){
  if(t.id===state.timer?.taskId)return {error:'ابتدا نوبت تایمر همین کار را تمام کن تا زمان دوبار شمرده نشود.'};
  if(!Number.isInteger(minutes)||minutes<1||minutes>720||t.actual+minutes>100000)return {error:'زمان ثبت‌شده معتبر نیست؛ ۱ تا ۷۲۰ دقیقه وارد کن.'};
  const task={...t,actual:t.actual+minutes};
  return {state:{...state,tasks:state.tasks.map(x=>x.id===id?task:x)},task};
 }
 return {error:'عملیات معتبر نیست.'};
}
export function focusPanel(state,date,ui){
 const {e,fa,button,icon,durationLabel}=ui,chosen=dailyFocus(state,date),done=chosen.filter(t=>t.done).length;
 const percent=chosen.length?100*done/chosen.length:0;
 return '<section class="panel flow-priorities"><div class="panel-heading"><div><span class="eyebrow">THREE / سه قدم</span><h2>کارهای اصلی این روز</h2></div>'+button(chosen.length?'تغییر انتخاب':'انتخاب کارها','day-focus-edit','secondary small')+'</div><div class="flow-priority-body">'+(chosen.length?'<div class="flow-completion" role="img" aria-label="'+fa(done)+' از '+fa(chosen.length)+' کار اصلی انجام شده"><span style="--flow-progress:'+percent+'%"></span></div><p class="small-caption">'+fa(done)+' از '+fa(chosen.length)+' کار اصلی انجام شده</p>'+chosen.map((t,i)=>'<div class="flow-priority-row"><span class="flow-index">'+fa(i+1)+'</span><button class="flow-priority-title" data-action="edit-task" data-id="'+e(t.id)+'"><strong>'+e(t.title)+'</strong><small>'+durationLabel(t.estimate)+(t.done?' · انجام شد':'')+'</small></button><button class="task-checkbox '+(t.done?'checked':'')+'" data-action="toggle-task" data-id="'+e(t.id)+'" aria-label="'+e(t.title)+'؛ '+(t.done?'بازگرداندن به کارهای باز':'انجام شد')+'" aria-pressed="'+t.done+'">'+(t.done?icon('check'):'')+'</button></div>').join(''):'<p>حداکثر سه کار را از همین روز انتخاب کن. این انتخاب فقط به مرتب‌کردن توجه کمک می‌کند؛ زمان و اولویت سایر کارها عوض نمی‌شود.</p>')+'</div></section>';
}
export function focusForm(state,date,ui){
 const {e,fa,dateLabel,durationLabel,dialogHeader,button}=ui,chosen=new Set(dailyFocus(state,date).map(t=>t.id)),tasks=state.tasks.filter(t=>t.date===date).sort((a,b)=>Number(a.done)-Number(b.done));
 return dialogHeader('سه کار اصلی',dateLabel(date))+'<form id="day-focus-form" data-date="'+date+'"><p class="field-help">تا سه کار انتخاب کن. کار تکمیل‌شده در انتخاب باقی می‌ماند و با تغییر تاریخ، دیگر در این روز نمایش داده نمی‌شود.</p><div class="carry-list">'+(tasks.map(t=>'<label class="carry-item"><input type="checkbox" name="focusTask" value="'+e(t.id)+'" '+(chosen.has(t.id)?'checked':'')+'><span><strong>'+e(t.title)+'</strong><small>'+durationLabel(t.estimate)+(t.done?' · انجام شد':'')+'</small></span></label>').join('')||'<p>ابتدا برای این روز کاری ثبت کن.</p>')+'</div><p class="form-error" role="alert"></p><div class="dialog-footer">'+button('انصراف','close-dialog','quiet')+'<button type="submit" class="button primary">ذخیرهٔ انتخاب</button></div></form>';
}
export function quickTaskForm(state,t,ui,now=plannerClock(state.settings).date){
 const {e,fa,button,dialogHeader,dateLabel,durationLabel}=ui;
 const next=shiftDate(t.date&&t.date>=now?t.date:now,1),m=dailyMetrics(state,next),locked=t.id===state.timer?.taskId;
 return dialogHeader('عملیات سریع',e(t.title))+'<div class="quick-task-actions"><p class="small-caption">زمان واقعی این کار: '+durationLabel(t.actual)+'</p><form id="quick-time-form" data-id="'+e(t.id)+'"><label for="quick-time-minutes">زمان کار انجام‌شده خارج از تایمر (دقیقه)</label><div class="quick-time-input"><input type="number" id="quick-time-minutes" name="minutes" min="1" max="720" step="1" value="15" required '+(locked?'disabled':'')+'><button type="submit" class="button primary small" '+(locked?'disabled':'')+'>ثبت زمان</button></div><p class="field-help">'+(locked?'ابتدا تایمر متصل را تمام کن.':'به زمان واقعی کار اضافه می‌شود؛ نوبت تمرکز جدید نمی‌سازد.')+'</p><p class="form-error" role="alert"></p></form><div class="quick-task-choice"><div><strong>انتقال به روز بعد</strong><p>'+dateLabel(next)+' · '+durationLabel(Math.max(0,m.remaining))+' ظرفیت خالی'+(m.remaining<t.estimate?' · احتمال پرشدن بیش از ظرفیت':'')+'</p></div>'+button('انتقال','quick-task-move','secondary small','data-id="'+e(t.id)+'" '+(locked||t.done?'disabled':''))+'</div><div class="quick-task-choice"><div><strong>ساخت یک نسخهٔ تازه</strong><p>در صندوق کارها، بدون تاریخ، زمان واقعی و پیشرفت قبلی.</p></div>'+button('تکثیر','quick-task-duplicate','secondary small','data-id="'+e(t.id)+'"')+'</div></div>';
}
