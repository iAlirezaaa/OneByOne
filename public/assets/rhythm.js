import { localDate, plannerClock, validDate, shiftDate, weekDates, cleanHabit, cleanMood, uid } from './core.js';
import { habitLink, associationPicker, relatedHabits, normalizeSearch } from './integration.js';
export const MOOD_LABELS=['خیلی پایین','پایین','معمولی','خوب','خیلی خوب'];
const ENERGY_LABELS={low:'کم',medium:'متوسط',high:'زیاد'};
const TAG_LABELS={work:'کار',rest:'استراحت',sleep:'خواب',social:'ارتباطات',movement:'تحرک',stress:'فشار',other:'سایر'};
export function habitStatus(h,date){
 const recorded=Object.prototype.hasOwnProperty.call(h.values||{},date);
 return {done:h.dates.includes(date),recorded:recorded||h.dates.includes(date),amount:recorded?h.values[date]:null};
}

export function logHabit(h,date,value,today=localDate()){
 if(!h||h.archived||!validDate(date)||date>today)return null;
 const old=habitStatus(h,date);let dates=h.dates.filter(d=>d!==date),values={...h.values};
 if(h.kind==='amount'){
  if(value===null){delete values[date];}
  else {if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>1000000)return null;values[date]=Math.round(value*100)/100;if(values[date]>=h.amountGoal)dates.push(date);}
 }else if(!old.done)dates.push(date);
 return {...h,dates:[...new Set(dates)].sort(),values};
}

export function bulkHabits(raw,existing,category='',target=5){
 const key=s=>s.trim().replace(/\s+/g,' ').toLocaleLowerCase();
 const seen=new Set(existing.map(h=>key(h.title))),added=[];let skipped=0;
 for(const line of String(raw||'').split(/\r?\n/)){
  const title=line.replace(/^\s*(?:[-*•]\s+|\d+[.)]\s+)/,'').trim();
  if(!title)continue;
  const normalized=key(title.slice(0,100));
  if(seen.has(normalized)){skipped++;continue;}
  seen.add(normalized);added.push(cleanHabit({title,category,target,id:uid()}));
 }
 return {added,skipped};
}

export function habitWeek(h,dates,today=localDate()){
 const count=dates.filter(d=>d<=today&&h.dates.includes(d)).length;
 return {count,target:h.target,reached:count>=h.target};
}

export function filterHabits(habits,options){
 const terms=normalizeSearch(options.query).split(' ').filter(Boolean);
 const filtered=habits.filter(h=>(options.archived? h.archived:!h.archived)&&(!options.allowedIds||options.allowedIds.has(h.id))&&terms.every(term=>normalizeSearch([h.title,h.cue,h.category,options.linkNames?.get(h.id)||''].join(' ')).includes(term))).sort((a,b)=>a.category.localeCompare(b.category,'fa')||a.title.localeCompare(b.title,'fa')||a.id.localeCompare(b.id));
 const pages=Math.max(1,Math.ceil(filtered.length/20)),page=Math.max(0,Math.min(pages-1,options.page||0));
 return {items:filtered.slice(page*20,(page+1)*20),total:filtered.length,pages,page};
}

export function moodHistory(moods,end,days=28,today=localDate()){
 if(!validDate(end))return {dates:[],entries:[],count:0};
 const until=end>today?today:end;
 const dates=Array.from({length:Math.max(1,Math.min(90,days))},(_,i)=>shiftDate(until,i-(Math.max(1,Math.min(90,days))-1)));
 const entries=dates.filter(d=>moods[d]).map(date=>({date,...moods[date]}));
 return {dates,entries,count:entries.length};
}

export function recordMood(log,date,patch,today=localDate()){
 if(!validDate(date)||date>today)return null;
 const m=cleanMood({...log[date],...patch});
 return m?{...log,[date]:m}:null;
}

export function csvRows(rows){
 const cell=x=>{let s=String(x??'');if(/^[\t\r\n]|^\s*[=+@\-＝＋－＠]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
 return '\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n');
}

export function exportHabitCSV(habits){
 const rows=[['عادت','دسته','آرشیو','هدف روزانه','واحد','هدف هفتگی','تاریخ','مقدار ثبت‌شده','هدف روز محقق شده']];
 for(const h of habits){const ds=[...new Set([...h.dates,...Object.keys(h.values||{})])].sort();for(const d of ds.length?ds:[''])rows.push([h.title,h.category,h.archived?'بله':'خیر',h.kind==='amount'?h.amountGoal:1,h.kind==='amount'?h.unit:'بار',h.target,d,d?(h.values?.[d]??(h.dates.includes(d)?1:'')):'',d?(h.dates.includes(d)?'بله':'خیر'):'']);}
 return csvRows(rows);
}

export function exportMoodCSV(log){
 return csvRows([['تاریخ','امتیاز حال‌وهوا (۱ تا ۵)','حال‌وهوا','انرژی','عامل‌ها','یادداشت'],...Object.keys(log).sort().map(d=>[d,log[d].score,MOOD_LABELS[log[d].score-1],ENERGY_LABELS[log[d].energy]||'',log[d].tags.map(t=>TAG_LABELS[t]).join('، '),log[d].note])]);
}

export function habitQuick(state,date,ui){
 const {e,fa,button,icon}=ui;
 const active=state.habits.filter(h=>!h.archived),done=active.filter(h=>h.dates.includes(date)).length;
 const shown=active.slice().sort((a,b)=>Number(a.dates.includes(date))-Number(b.dates.includes(date))).slice(0,5);
 return `<section class="panel rhythm-quick"><div class="panel-heading"><h2>عادت‌های این روز</h2><a class="text-link" href="#/habits">همهٔ عادت‌ها</a></div><div class="rhythm-body">${active.length?`<p class="small-caption">${fa(done)} از ${fa(active.length)} عادت در این روز به هدف رسیده‌اند؛ هدف هر عادت در صفحهٔ عادت‌ها مشخص است.</p>${shown.map(h=>{const st=habitStatus(h,date);return `<div class="rhythm-quick-row"><span><strong>${e(h.title)}</strong>${h.kind==='amount'?`<small>${st.amount===null?'ثبت نشده':fa(st.amount)} / ${fa(h.amountGoal)} ${e(h.unit)}</small>`:''}</span>${button(h.kind==='amount'?'ثبت مقدار':st.done?icon('check')+'انجام شد':'ثبت انجام','rhythm-log',st.done?'secondary small':'quiet small',`data-id="${e(h.id)}" data-date="${date}" ${date>plannerClock(state.settings).date?'disabled':''} ${h.kind==='check'?`aria-pressed="${st.done}"`:''}`)}</div>`;}).join('')}${active.length>5?`<a class="text-link" href="#/habits">دیدن ${fa(active.length)} عادت</a>`:''}`:`<p>هر عادتی را که می‌خواهی پیگیری کنی اینجا اضافه کن.</p>${button(icon('plus')+'عادت تازه','add-habit','secondary small')}`}</div></section>`;
}

export function habitView(state,date,options,ui){
 const {heading,dateControls,button,icon,e,fa,dateLabel,empty}=ui;
 const filter=options.association||'',type=filter.startsWith('g:')?'goal':'project',id=filter.slice(2);
 const filteredItem=filter?(type==='goal'?state.goals.find(g=>g.id===id):state.projects.find(p=>p.id===id)):null;
 const allowedIds=filter?new Set(relatedHabits(state,type,id).map(h=>h.id)):null;
 const linkNames=new Map(state.habits.map(h=>{const l=habitLink(state,h);return [h.id,[l.goal?.title,l.project?.title].filter(Boolean).join(' ')];}));
 const dates=weekDates(date,state.settings.weekStart),page=filterHabits(state.habits,{...options,allowedIds,linkNames}),active=state.habits.filter(h=>!h.archived).length;
 const rows=page.items.map(h=>{const stats=habitWeek(h,dates,plannerClock(state.settings).date),linked=habitLink(state,h);return `<div class="habit-table-row"><div><strong>${e(h.title)}</strong><small>${[h.category,linked.project?.title||linked.goal?.title||'',h.cue?'بعد از '+h.cue:'',h.kind==='amount'?`${fa(h.amountGoal)} ${h.unit} در روز`:''].filter(Boolean).map(e).join(' · ')||'ثبت انجام'}</small></div>${dates.map(d=>{const st=habitStatus(h,d);return `<button class="habit-check rhythm-cell ${st.done?'checked':''} ${st.recorded?'recorded':''}" data-action="rhythm-log" data-id="${e(h.id)}" data-date="${d}" aria-label="${e(h.title)}، ${dateLabel(d)}${h.kind==='amount'?st.amount===null?'، ثبت نشده':`، ${fa(st.amount)} ${e(h.unit)}`:''}" ${h.kind==='check'?`aria-pressed="${st.done}"`:''} ${d>localDate()||h.archived?'disabled':''}>${h.kind==='amount'?st.amount===null?'<span>+</span>':fa(st.amount):st.done?icon('check'):'<span></span>'}</button>`;}).join('')}<span class="habit-progress">${fa(stats.count)} <small>/ ${fa(stats.target)}</small></span><button class="icon-button" data-action="edit-habit" data-id="${e(h.id)}" aria-label="ویرایش ${e(h.title)}">${icon('edit')}</button></div>`;}).join('');
 return `${heading('عادت‌ها، در ریتم زندگی','عادت‌های من','هر تعداد که لازم داری اضافه کن؛ با دسته‌بندی و جست‌وجو، فهرست قابل مدیریت می‌ماند.',button(icon('plus')+'عادت تازه','add-habit','primary')+dateControls(true))}
 <div class="rhythm-toolbar"><form id="habit-search-form"><label class="sr-only" for="habit-query">جست‌وجوی عادت، دسته یا هدف</label><input id="habit-query" name="query" value="${e(options.query)}" placeholder="نام عادت، دسته یا هدف…" maxlength="100"><button type="submit" class="button secondary small">جست‌وجو</button></form><div class="segmented" role="group" aria-label="فهرست عادت‌ها">${[[false,'فعال'],[true,'آرشیو']].map(([v,l])=>`<button data-action="habit-filter" data-value="${v}" class="${options.archived===v?'selected':''}" aria-pressed="${options.archived===v}">${l}</button>`).join('')}</div>${button('افزودن گروهی','habit-bulk','secondary small')}${button(icon('download')+'خروجی اکسل (CSV)','habit-export','quiet small')}</div>
 ${filter?`<div class="notice linked-filter"><span>فقط عادت‌های مرتبط با: <strong>${e(filteredItem?.title||'ارتباط قدیمی')}</strong></span>${button('نمایش همه','linked-habit-clear','secondary small')}</div>`:''}<section class="panel habits-panel"><div class="panel-heading"><h2>${options.archived?'عادت‌های آرشیوشده':'عادت‌های فعال'} <span class="count-badge">${fa(page.total)}</span></h2><small class="small-caption">${fa(active)} فعال · ${fa(state.habits.length-active)} آرشیو</small></div>${page.total?`<div class="habit-table" role="region" aria-label="پیگیری عادت‌های هفته" tabindex="0"><div class="habit-table-header"><span>عادت و نشانهٔ شروع</span>${dates.map(d=>`<span>${dateLabel(d,{month:undefined,day:undefined})}<small>${dateLabel(d,{weekday:undefined,month:undefined})}</small></span>`).join('')}<span>این هفته</span><span></span></div>${rows}</div>${page.pages>1?`<div class="rhythm-pagination">${button('صفحهٔ قبل','habit-page','secondary small',`data-value="-1" ${page.page===0?'disabled':''}`)}<span>صفحهٔ ${fa(page.page+1)} از ${fa(page.pages)}</span>${button('صفحهٔ بعد','habit-page','secondary small',`data-value="1" ${page.page+1===page.pages?'disabled':''}`)}</div>`:''}`:empty(options.query?'عادتی با این جست‌وجو پیدا نشد.':options.archived?'آرشیو خالی است.':'یک عادت، در اندازهٔ یک شروع.',options.query?'عبارت دیگری را امتحان کن.':options.archived?'آرشیو سابقه را نگه می‌دارد.':'مثلاً پنج دقیقه مطالعه.','add-habit','عادت تازه','habits')}</section>
 <div class="gentle-note">${icon('habits')}<p>در عادت‌های تعدادی روی روز بزن و مقدار را وارد کن. عدد هدف هفتگی، تعداد روزهایی است که به هدف رسیده‌ای. روزهای آینده قابل ثبت نیستند؛ تغییر هدف، ثبت‌های قبلی را بازنویسی نمی‌کند.</p></div>`;
}

export function habitForm(h,ui,state){
 const {dialogHeader,e,button,habitReminderLabel}=ui,locked=h.dates.length>0||Object.keys(h.values||{}).length>0;
 return `${dialogHeader(h.id?'عادت را تنظیم کن.':'یک عادت تازه.')}<form id="habit-form" data-id="${e(h.id)}"><label for="habit-title">چه کاری را تکرار می‌کنی؟</label><input id="habit-title" name="title" value="${e(h.title)}" maxlength="100" required placeholder="مثلاً: مطالعه"><label for="habit-target">چند روز در هفته؟</label><input id="habit-target" name="target" type="number" min="1" max="7" value="${h.target}" required>${habitReminderLabel?`<label for="habit-reminder-time">${e(habitReminderLabel)}</label><input id="habit-reminder-time" name="reminderTime" type="time" value="${e(h.reminderTime||'')}">`:''}<details class="extra-fields" ${h.category||h.cue||h.association||h.kind==='amount'?'open':''}><summary>ارتباط با هدف، دسته و روش پیگیری</summary>${state?associationPicker(state,h,ui):''}<label for="habit-category">دسته (اختیاری)</label><input id="habit-category" name="category" maxlength="60" value="${e(h.category)}" placeholder="مثلاً: یادگیری"><label for="habit-cue">بعد از چه اتفاقی؟ (اختیاری)</label><input id="habit-cue" name="cue" maxlength="200" value="${e(h.cue)}" placeholder="مثلاً: چای صبح"><label for="habit-kind">نوع پیگیری</label><select id="habit-kind" name="kind" ${locked?'disabled':''}><option value="check" ${h.kind==='check'?'selected':''}>انجام شد / نشد</option><option value="amount" ${h.kind==='amount'?'selected':''}>مقدار (دقیقه، لیوان، صفحه…)</option></select>${locked?'<p class="field-help">برای حفظ معنی سوابق، نوع ثبت پس از اولین ثبت قابل تغییر نیست؛ می‌توانی عادت تازه بسازی.</p>':''}<div id="habit-amount-fields" ${h.kind==='amount'?'':'hidden'}><label for="habit-goal">هدف مقدار در هر روز</label><input id="habit-goal" name="amountGoal" type="number" min="1" max="1000000" value="${h.amountGoal}" required><label for="habit-unit">واحد</label><input id="habit-unit" name="unit" maxlength="30" value="${e(h.unit)}" placeholder="مثلاً: دقیقه"></div></details><div class="dialog-footer"><div>${h.id?button(h.archived?'بازگردانی به فعال':'آرشیو','habit-archive','secondary small',`data-id="${e(h.id)}"`):''}${h.id&&h.archived?button('حذف کامل','delete-habit','danger small',`data-id="${e(h.id)}"`):''}</div><button type="submit" class="button primary">ذخیرهٔ عادت</button></div></form>`;
}

export function moodCard(state,date,ui){
 const {e,fa,button}=ui,m=state.moods[date],future=date>plannerClock(state.settings).date;
 return `<section class="panel rhythm-quick mood-card"><div class="panel-heading"><h2>حال‌وهوای این روز</h2><a class="text-link" href="#/mood">تاریخچه</a></div><div class="rhythm-body"><p class="small-caption">${future?'برای روزهای آینده نمی‌توان حال‌وهوا ثبت کرد.':'الان یا در مجموع این روز، چه حسی داری؟'}</p><div class="mood-options" role="group" aria-label="حال‌وهوای روز">${MOOD_LABELS.map((l,i)=>`<button data-action="mood-score" data-date="${date}" data-value="${i+1}" class="mood-choice ${m?.score===i+1?'chosen':''}" aria-pressed="${m?.score===i+1}" ${future?'disabled':''}><span class="mood-glyph" aria-hidden="true">${['☁','﹏','—','◡','✳'][i]}</span><span>${l}</span></button>`).join('')}</div>${m?`<p class="small-caption">ثبت شده: ${MOOD_LABELS[m.score-1]}${m.energy?' · انرژی '+ENERGY_LABELS[m.energy]:''}${m.tags.length?' · '+m.tags.map(t=>TAG_LABELS[t]).join('، '):''}</p>${button('ویرایش جزئیات و یادداشت','mood-edit','quiet small',`data-date="${date}" ${future?'disabled':''}`)}`:'<p class="small-caption">اختیاری، خصوصی و بدون امتیاز بهره‌وری.</p>'}</div></section>`;
}

export function moodForm(date,m,ui){
 const {dialogHeader,e,button,dateLabel}=ui;
 return `${dialogHeader('حال‌وهوای روز',dateLabel(date))}<form id="mood-form" data-date="${date}"><label for="mood-score">حال‌وهوا</label><select id="mood-score" name="score">${MOOD_LABELS.map((l,i)=>`<option value="${i+1}" ${m.score===i+1?'selected':''}>${l}</option>`).join('')}</select><label for="mood-energy">انرژی (اختیاری)</label><select id="mood-energy" name="energy"><option value="">ثبت نشود</option>${Object.entries(ENERGY_LABELS).map(([v,l])=>`<option value="${v}" ${m.energy===v?'selected':''}>${l}</option>`).join('')}</select><label>چه چیزهایی همراه این حس بودند؟ (اختیاری)</label><div class="mood-tags">${Object.entries(TAG_LABELS).map(([v,l])=>`<label><input type="checkbox" name="tag" value="${v}" ${m.tags.includes(v)?'checked':''}>${l}</label>`).join('')}</div><label for="mood-note">یادداشت خصوصی (اختیاری)</label><textarea id="mood-note" name="note" maxlength="1000" rows="3" placeholder="اگر خواستی، چند کلمه بنویس…">${e(m.note)}</textarea><div class="dialog-footer">${button('حذف ثبت این روز','mood-delete','danger small',`data-date="${date}"`)}<button type="submit" class="button primary">ذخیره</button></div></form>`;
}

export function moodView(state,date,ui){
 const {heading,dateControls,button,icon,e,fa,dateLabel}=ui;
 const h=moodHistory(state.moods,date,28);
 return `${heading('ثبت شخصی، بدون قضاوت','حال‌وهوای من','روندی از چیزهایی که خودت ثبت کرده‌ای. این نمودار تشخیص پزشکی، پیش‌بینی یا امتیاز عملکرد نیست.',dateControls(true))}${moodCard(state,date,ui)}<section class="panel mood-history"><div class="panel-heading"><h2>۲۸ روز اخیر</h2><span class="small-caption">${fa(h.count)} روز ثبت‌شده از ${fa(h.dates.length)}</span></div><div class="rhythm-body"><div class="mood-calendar">${h.dates.map(d=>{const m=state.moods[d];return `<button class="mood-day ${m?'level-'+m.score:''}" data-action="mood-open-day" data-date="${d}" aria-label="${dateLabel(d)}؛ ${m?MOOD_LABELS[m.score-1]:'ثبت نشده'}"><span>${dateLabel(d,{weekday:undefined,month:undefined})}</span><small>${m?MOOD_LABELS[m.score-1]:'—'}</small></button>`;}).join('')}</div><p class="small-caption">روزهای بدون ثبت، دادهٔ گمشده هستند؛ به‌عنوان حال بد یا خوب شمرده نمی‌شوند.</p></div></section><section class="panel mood-history"><div class="panel-heading"><h2>ثبت‌های این بازه</h2>${button(icon('download')+'خروجی خصوصی CSV','mood-export','quiet small')}</div><div class="rhythm-body">${h.entries.length?h.entries.slice().reverse().map(m=>`<article class="mood-entry"><div><strong>${dateLabel(m.date)} · ${MOOD_LABELS[m.score-1]}</strong><small>${m.energy?'انرژی '+ENERGY_LABELS[m.energy]:''}${m.tags.length?' · '+m.tags.map(t=>TAG_LABELS[t]).join('، '):''}</small>${m.note?`<p>${e(m.note)}</p>`:''}</div>${button('ویرایش','mood-edit','quiet small',`data-date="${m.date}"`)}</article>`).join(''):'<p>هنوز در این بازه چیزی ثبت نشده است.</p>'}<p class="small-caption">اطلاعات در مرورگر همین دستگاه ذخیره می‌شوند؛ فایل خروجی شامل یادداشت‌هاست، آن را فقط در جای امن نگه دار.</p></div></section>`;
}
