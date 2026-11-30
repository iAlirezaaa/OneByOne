import {validDate,localDate,shiftDate,normalizeDigits,fa,escapeHtml as e} from './core.js';

const formatter=new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn',{year:'numeric',month:'numeric',day:'numeric'});
const labeler=new Intl.DateTimeFormat('fa-IR-u-ca-persian',{year:'numeric',month:'long',day:'numeric'});
export const MONTH_NAMES=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
const WEEK_NAMES=['یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه','شنبه'];
const MIN_YEAR=1000,MAX_YEAR=2000;

export function persianParts(date){
 if(!validDate(date))return null;
 const p=formatter.formatToParts(new Date(date+'T12:00:00'));
 return Object.fromEntries(p.filter(x=>['year','month','day'].includes(x.type)).map(x=>[x.type,Number(x.value)]));
}
export function persianMonth(date,firstWeekday=6){
 const parts=persianParts(date);if(!parts)return null;
 const first=shiftDate(date,1-parts.day),days=[];
 for(let i=0;i<32;i++){const d=shiftDate(first,i);if(persianParts(d).month!==parts.month)break;days.push(d);}
 const weekday=[0,1,6].includes(firstWeekday)?firstWeekday:6;
 return {first,days,offset:(new Date(first+'T12:00:00').getDay()-weekday+7)%7,previous:shiftDate(first,-1),next:shiftDate(first,days.length),year:parts.year,month:parts.month};
}
export function fromPersian(year,month,day){
 if(!Number.isInteger(year)||year<MIN_YEAR||year>MAX_YEAR||!Number.isInteger(month)||month<1||month>12||!Number.isInteger(day)||day<1||day>31)return null;
 // Use the same Intl Persian calendar as display, avoiding a different leap-year algorithm.
 const base=String(year+621)+'-03-10',want=year*10000+month*100+day;
 let low=0,high=390;
 while(low<=high){
  const mid=(low+high)>>1,d=shiftDate(base,mid),p=persianParts(d),key=p.year*10000+p.month*100+p.day;
  if(key===want)return d;
  if(key<want)low=mid+1;else high=mid-1;
 }
 return null;
}
export function persianLabel(date){return validDate(date)?labeler.format(new Date(date+'T12:00:00')):'';}
export function parsePersianDate(value){
 const m=normalizeDigits(value).trim().match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
 return m?fromPersian(Number(m[1]),Number(m[2]),Number(m[3])):null;
}
export function dateAllowed(value,min='',max=''){
 return validDate(value)&&(!validDate(min)||value>=min)&&(!validDate(max)||value<=max);
}
export function persianYearMonths(year,weekStart=6){
 const start=fromPersian(year,1,1);if(!start)return [];
 const out=[];let d=start;
 for(let i=0;i<12;i++){const m=persianMonth(d,weekStart);out.push(m);d=m.next;}
 return out;
}
export function enhanceDateInputs(root,{weekStart=6}={}){
 for(const input of root.querySelectorAll('input[type="date"]:not([data-persian-enhanced])')){
  input.dataset.persianEnhanced='true';
  const box=document.createElement('div');box.className='jalali-field';
  input.before(box);box.append(input);
  const trigger=document.createElement('button');trigger.type='button';trigger.className='jalali-trigger';
  trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-controls',input.id+'-jalali-panel');
  const panel=document.createElement('div');panel.className='jalali-panel';panel.id=input.id+'-jalali-panel';panel.hidden=true;
  const fallback=document.createElement('button');fallback.type='button';fallback.className='jalali-fallback';fallback.textContent='ورود تاریخ میلادی';
  fallback.setAttribute('aria-expanded','false');
  input.hidden=true;box.prepend(trigger,panel,fallback);
  let anchor=input.value||localDate();
  const sync=()=>{
   trigger.textContent=input.value?persianLabel(input.value):'انتخاب تاریخ شمسی';
   trigger.setAttribute('aria-label',(input.labels?.[0]?.textContent?.trim()||'تاریخ')+'؛ '+trigger.textContent);
  };
  const close=()=>{panel.hidden=true;trigger.setAttribute('aria-expanded','false');};
  const choose=value=>{
   if(value&&!dateAllowed(value,input.min,input.max))return;
   if(!value&&input.required)return;
   input.value=value;sync();close();input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));trigger.focus();
  };
  const render=()=>{
   const m=persianMonth(anchor,weekStart),today=localDate(),selected=input.value;
   if(!m)return;
   const p=persianParts(selected||anchor);
   const numeric=p?String(p.year)+'/'+String(p.month).padStart(2,'0')+'/'+String(p.day).padStart(2,'0'):'';
   const safeMonth=m.year>=MIN_YEAR&&m.year<=MAX_YEAR;
   panel.innerHTML=
    '<div class="jalali-top"><button type="button" data-jalali="prev" aria-label="ماه قبل">‹</button><strong>'+e(MONTH_NAMES[m.month-1])+' '+fa(m.year)+'</strong><button type="button" data-jalali="next" aria-label="ماه بعد">›</button></div>'+
    '<div class="jalali-selects"><label class="sr-only" for="'+e(input.id)+'-jm">ماه</label><select id="'+e(input.id)+'-jm" data-jalali-month aria-label="ماه شمسی">'+MONTH_NAMES.map((n,i)=>'<option value="'+(i+1)+'" '+(m.month===i+1?'selected':'')+'>'+n+'</option>').join('')+'</select><label class="sr-only" for="'+e(input.id)+'-jy">سال</label><input id="'+e(input.id)+'-jy" type="text" data-jalali-year aria-label="سال شمسی" maxlength="4" value="'+m.year+'" inputmode="numeric"></div>'+
    '<div class="jalali-grid">'+Array.from({length:7},(_,i)=>'<span class="jalali-weekday" title="'+WEEK_NAMES[(weekStart+i)%7]+'">'+['ی','د','س','چ','پ','ج','ش'][(weekStart+i)%7]+'</span>').join('')+Array.from({length:m.offset},()=>'<span aria-hidden="true"></span>').join('')+m.days.map((d,i)=>'<button type="button" data-jalali-date="'+d+'" class="jalali-day '+(d===today?'is-today ':'')+(d===selected?'is-selected':'')+'" aria-label="'+e(persianLabel(d))+'" aria-pressed="'+(d===selected)+'" '+(dateAllowed(d,input.min,input.max)?'':'disabled')+'>'+fa(i+1)+'</button>').join('')+'</div>'+
    '<div class="jalali-direct"><label for="'+e(input.id)+'-jtext">یا تاریخ را بنویس</label><div><input id="'+e(input.id)+'-jtext" type="text" inputmode="numeric" placeholder="۱۴۰۵/۰۹/۱۰" value="'+e(numeric)+'" autocomplete="off" data-jalali-text><button type="button" data-jalali="direct">تأیید</button></div><small class="jalali-error" role="status"></small></div>'+
    '<div class="jalali-footer"><button type="button" data-jalali="today" '+(dateAllowed(today,input.min,input.max)?'':'disabled')+'>امروز</button>'+(!input.required?'<button type="button" data-jalali="clear">بدون تاریخ</button>':'')+'<button type="button" data-jalali="close">بستن</button></div>';
   const year=panel.querySelector('[data-jalali-year]'),month=panel.querySelector('[data-jalali-month]');
   if(!safeMonth){year.disabled=true;month.disabled=true;}
   const changeMonth=()=>{const d=fromPersian(Number(normalizeDigits(year.value)),Number(month.value),1);if(d){anchor=d;render();}else panel.querySelector('.jalali-error').textContent='سال بین ۱۰۰۰ و ۲۰۰۰ انتخاب کن.';};
   month.addEventListener('change',changeMonth);year.addEventListener('change',changeMonth);
  };
  const open=()=>{for(const other of root.querySelectorAll('.jalali-panel:not([hidden])')){if(other!==panel){other.hidden=true;other.previousElementSibling?.setAttribute('aria-expanded','false');}}
   anchor=input.value||localDate();render();panel.hidden=false;trigger.setAttribute('aria-expanded','true');
  };
  trigger.addEventListener('click',()=>panel.hidden?open():close());
  input.labels?.[0]?.addEventListener('click',event=>{if(input.hidden){event.preventDefault();if(panel.hidden)open();trigger.focus();}});
  fallback.addEventListener('click',()=>{input.hidden=!input.hidden;fallback.textContent=input.hidden?'ورود تاریخ میلادی':'پنهان‌کردن تاریخ میلادی';fallback.setAttribute('aria-expanded',String(!input.hidden));if(!input.hidden){close();input.focus();}});
  panel.addEventListener('click',event=>{
   const b=event.target.closest('button');if(!b||b.disabled)return;
   if(b.dataset.jalaliDate){choose(b.dataset.jalaliDate);return;}
   const action=b.dataset.jalali;
   if(action==='close'){close();trigger.focus();}
   else if(action==='today')choose(localDate());
   else if(action==='clear')choose('');
   else if(action==='prev'||action==='next'){const m=persianMonth(anchor,weekStart);anchor=action==='prev'?m.previous:m.next;render();panel.querySelector('[data-jalali="'+action+'"]')?.focus();}
   else if(action==='direct'){const value=parsePersianDate(panel.querySelector('[data-jalali-text]').value);if(value&&dateAllowed(value,input.min,input.max))choose(value);else panel.querySelector('.jalali-error').textContent='تاریخ شمسی معتبر و در بازهٔ مجاز وارد کن.';}
  });
  panel.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();trigger.focus();}if(event.key==='Enter'&&event.target.matches('[data-jalali-text]')){event.preventDefault();panel.querySelector('[data-jalali="direct"]').click();}else if(event.key==='Enter'&&event.target.matches('[data-jalali-year]')){event.preventDefault();event.target.blur();}});
  input.addEventListener('input',sync);input.addEventListener('change',sync);
  input.addEventListener('invalid',event=>{if(input.hidden){event.preventDefault();open();panel.querySelector('.jalali-error').textContent=input.required&&!input.value?'تاریخ را انتخاب کن.':'تاریخ در بازهٔ مجاز نیست.';trigger.focus();}});
  sync();
 }
}
