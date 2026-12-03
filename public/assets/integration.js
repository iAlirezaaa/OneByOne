import { normalizeDigits, plannerClock, weekDates } from './core.js';
const TOOL_INDEX=[['today','روز من','امروز برنامه روزانه'],['week','هفتهٔ من','برنامه هفتگی'],['inbox','صندوق کارها','کارهای بی تاریخ عقب افتاده'],['focus','اتاق تمرکز','تایمر پومودورو'],['habits','عادت‌ها','پیگیری عادت'],['mood','حال‌وهوای من','مود احساس'],['goals','اهداف و پروژه‌ها','موایرا مسیر زندگی'],['routines','کارهای تکراری','تکرار'],['calendar','تقویم ماهانه','شمسی'],['report','گزارش زمان','خواب و استراحت انرژی کرونوس'],['cost','شبیه‌ساز تعهد','هزینه زمان'],['studio','استودیوی هفته','زمان بندی خودکار'],['review','مرور هفته','جمع بندی'],['library','جعبه‌ابزار','اکسل PDF ابسیدیان چاپ'],['matrix','اولویت‌ها','ماتریس اهمیت فوریت'],['settings','تنظیمات','پشتیبان داده حریم خصوصی'],['methods','پشتوانهٔ روش‌ها','پژوهش روش علمی']];

export function normalizeSearch(value){
 return normalizeDigits(String(value??'')).normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[ـ\u064B-\u065F\u0670]/g,'').replace(/[\u200c\u200d]/g,' ').replace(/\s+/g,' ').trim().toLocaleLowerCase('fa');
}

export function habitLink(state,h){
 const id=String(h.association||'').slice(2);
 if(h.association?.startsWith('p:')){
  const project=state.projects.find(p=>p.id===id);
  return {project,goal:project?state.goals.find(g=>g.id===project.goalId):undefined};
 }
 if(h.association?.startsWith('g:'))return {project:undefined,goal:state.goals.find(g=>g.id===id)};
 return {project:undefined,goal:undefined};
}

export function relatedHabits(state,kind,id){
 return state.habits.filter(h=>{if(h.archived)return false;const l=habitLink(state,h);return kind==='goal'?l.goal?.id===id&&l.project?.status!=='archived':l.project?.id===id;});
}

export function taskSearchMatch(state,t,query){
 const terms=normalizeSearch(query).split(' ').filter(Boolean);
 if(!terms.length)return true;
 const p=state.projects.find(p=>p.id===t.projectId),g=p?state.goals.find(g=>g.id===p.goalId):undefined;
 const text=normalizeSearch([t.title,t.project,p?.title,g?.title,t.next,t.date,...(t.steps||[]).map(s=>s.title)].filter(Boolean).join(' '));
 return terms.every(term=>text.includes(term));
}

export function globalSearch(state,query,limit=30){
 const q=normalizeSearch(query),terms=q.split(' ').filter(Boolean),results=[];
 if(!q)return {items:[],total:0};
 const add=(kind,id,title,detail='',extra='')=>{
  const name=normalizeSearch(title),hay=normalizeSearch([title,detail,extra].join(' '));
  if(!terms.every(term=>hay.includes(term)))return;
  results.push({kind,id,title,detail,rank:name===q?0:name.startsWith(q)?1:name.includes(q)?2:3});
 };
 const pm=new Map(state.projects.map(p=>[p.id,p])),gm=new Map(state.goals.map(g=>[g.id,g]));
 for(const t of state.tasks){const p=pm.get(t.projectId),g=p&&gm.get(p.goalId);add('task',t.id,t.title,[t.done?'انجام‌شده':'کار باز',t.date||'صندوق کارها',p?.title||t.project,g?.title].filter(Boolean).join(' · '),[t.next,...(t.steps||[]).map(s=>s.title)].join(' '));}
 for(const g of state.goals)add('goal',g.id,g.title,g.status==='archived'?'آرشیو هدف':'هدف',g.outcome);
 for(const p of state.projects)add('project',p.id,p.title,[p.status==='archived'?'پروژهٔ آرشیوشده':'پروژه',gm.get(p.goalId)?.title].filter(Boolean).join(' · '),p.outcome);
 for(const h of state.habits){const id=String(h.association||'').slice(2),p=h.association?.startsWith('p:')?pm.get(id):null,g=p?gm.get(p.goalId):h.association?.startsWith('g:')?gm.get(id):null;add('habit',h.id,h.title,[h.archived?'عادت آرشیوشده':'عادت',h.category,p?.title,g?.title].filter(Boolean).join(' · '),h.cue);}
 for(const r of state.routines)add('routine',r.id,r.title,r.active?'کار تکراری فعال':'تکرار متوقف‌شده',r.next);
 for(const [id,title,extra] of TOOL_INDEX)add('route',id,title,'ابزار برنامه',extra);
 results.sort((a,b)=>a.rank-b.rank||a.title.localeCompare(b.title,'fa')||a.kind.localeCompare(b.kind)||String(a.id).localeCompare(String(b.id)));
 return {items:results.slice(0,limit),total:results.length};
}

export function integratedWeek(state,date,today=plannerClock(state.settings).date){
 const dates=weekDates(date,state.settings.weekStart),ds=new Set(dates),past=new Set(dates.filter(d=>d<=today));
 const tasks=state.tasks.filter(t=>ds.has(t.date)),active=state.habits.filter(h=>!h.archived);
 const habitRows=active.map(h=>({habit:h,count:h.dates.filter(d=>past.has(d)).length,target:h.target}));
 const goals=state.goals.filter(g=>g.status==='active').map(goal=>{
  const ids=new Set(state.projects.filter(p=>p.goalId===goal.id&&p.status!=='archived').map(p=>p.id));
  const related=tasks.filter(t=>ids.has(t.projectId));
  const habits=habitRows.filter(({habit:h})=>h.association==='g:'+goal.id||(h.association?.startsWith('p:')&&ids.has(h.association.slice(2))));
  return {goal,tasks:related.length,done:related.filter(t=>t.done).length,habits:habits.length,habitReached:habits.filter(h=>h.count>=h.target).length};
 });
 return {dates,elapsed:past.size,habits:habitRows,habitReached:habitRows.filter(h=>h.count>=h.target).length,moodDays:[...past].filter(d=>!!state.moods[d]).length,sleepDays:[...past].filter(d=>!!state.sleep[d]).length,goals};
}

export function associationPicker(state,h,ui){
 const {e}=ui,current=h.association||'';
 const goals=state.goals.filter(g=>g.status==='active'||current==='g:'+g.id),projects=state.projects.filter(p=>p.status==='active'||current==='p:'+p.id);
 const known=goals.some(g=>current==='g:'+g.id)||projects.some(p=>current==='p:'+p.id);
 const opt=(kind,item)=>`<option value="${e(kind+':'+item.id)}" ${current===kind+':'+item.id?'selected':''}>${e(item.title)}${item.status!=='active'?' (غیرفعال)':''}</option>`;
 return `<label for="habit-association">مرتبط با هدف یا پروژه (اختیاری)</label><select id="habit-association" name="association"><option value="">مستقل</option>${goals.length?`<optgroup label="اهداف">${goals.map(g=>opt('g',g)).join('')}</optgroup>`:''}${projects.length?`<optgroup label="پروژه‌ها">${projects.map(p=>opt('p',p)).join('')}</optgroup>`:''}${current&&!known?`<option value="${e(current)}" selected>ارتباط قدیمی</option>`:''}</select><p class="field-help">عادت بخشی از پیشرفت هدف را نشان می‌دهد؛ زمان آن خودکار به ظرفیت کارها اضافه نمی‌شود.</p>`;
}

export function linkedHabitCard(state,kind,id,date,ui){
 const {e,fa,button,icon}=ui,hs=relatedHabits(state,kind,id),ds=new Set(weekDates(date,state.settings.weekStart).filter(d=>d<=plannerClock(state.settings).date));
 const item=kind==='goal'?state.goals.find(g=>g.id===id):state.projects.find(p=>p.id===id);
 const assoc=(kind==='goal'?'g:':'p:')+id;
 return `<div class="linked-habits"><div class="linked-heading"><strong>عادت‌های مرتبط · هفتهٔ انتخاب‌شده</strong>${item?.status==='active'?button(icon('plus')+'عادت','linked-habit-new','quiet small',`data-association="${e(assoc)}"`):''}</div>${hs.length?hs.slice(0,5).map(h=>`<button class="linked-habit-row" data-action="edit-habit" data-id="${e(h.id)}"><span>${e(h.title)}</span><small>${fa(h.dates.filter(d=>ds.has(d)).length)} / ${fa(h.target)} روز این هفته</small></button>`).join(''):'<p class="small-caption">هنوز عادتی متصل نشده است.</p>'}${hs.length>5?`${button('دیدن همهٔ '+fa(hs.length)+' عادت مرتبط','linked-habit-filter','secondary small',`data-association="${e(assoc)}"`)}`:''}</div>`;
}

export function integratedReview(state,date,ui){
 const {e,fa,button}=ui,w=integratedWeek(state,date);
 const active=w.goals.filter(g=>g.tasks||g.habits);
 return `<section class="panel rhythm-review integrated-review"><div class="panel-heading"><h2>تصویر یکپارچهٔ هفته</h2><a class="text-link" href="#/goals">اهداف و پروژه‌ها</a></div><div class="rhythm-body"><div class="integration-stats"><div><strong>${fa(w.habitReached)} / ${fa(w.habits.length)}</strong><small>عادت‌ها به هدف هفتگی رسیده‌اند</small></div><div><strong>${fa(w.moodDays)} / ${fa(w.elapsed)}</strong><small>روزهای دارای ثبت حال‌وهوا</small></div><div><strong>${fa(w.sleepDays)} / ${fa(w.elapsed)}</strong><small>روزهای دارای ثبت خواب</small></div></div>${active.length?`<h3>قدم‌ها در مسیر هدف‌ها</h3>${active.slice(0,5).map(g=>`<div class="integration-goal-row"><button data-action="goal-edit" data-id="${e(g.goal.id)}">${e(g.goal.title)}</button><small>${fa(g.done)} از ${fa(g.tasks)} کار · ${fa(g.habitReached)} از ${fa(g.habits)} عادت</small></div>`).join('')}`:'<p class="small-caption">کارها یا عادت‌ها را به پروژه‌ها و اهداف وصل کن تا اینجا مسیر پیشرفت را ببینی.</p>'}<p class="small-caption">پیشرفت عادت‌ها با هدف فعلی سنجیده می‌شود. تعداد ثبت‌های شخصی، امتیاز عملکرد نیست؛ روز بدون ثبت، دادهٔ ناموجود است.</p><div class="compass-actions"><a class="text-link" href="#/habits">عادت‌ها</a><a class="text-link" href="#/mood">حال‌وهوا</a><a class="text-link" href="#/report">گزارش زمان و خواب</a></div></div></section>`;
}

export function searchResults(state,query,ui){
 const {e,fa}=ui;
 if(!normalizeSearch(query))return '<p class="small-caption">عنوان کار، پروژه، هدف، عادت یا نام یک ابزار را بنویس. متن یادداشت‌های خصوصی حال‌وهوا و خواب جست‌وجو نمی‌شود.</p>';
 const r=globalSearch(state,query);
 return `<p class="small-caption">${fa(r.total)} نتیجه${r.total>r.items.length?'؛ '+fa(r.items.length)+' مورد اول':''}</p>${r.items.length?r.items.map(v=>`<button type="button" class="unified-result" data-action="unified-select" data-kind="${e(v.kind)}" data-id="${e(v.id)}"><strong>${e(v.title)}</strong><small>${e(v.detail)}</small></button>`).join(''):'<p>نتیجه‌ای پیدا نشد. عبارت دیگری را امتحان کن.</p>'}`;
}

export function searchDialog(state,ui){
 const {dialogHeader}=ui;
 return `${dialogHeader('در OneByOne پیدا کن','همهٔ ابزارها و کارهای خودت، از یک جا.')}<form id="unified-search-form"><label for="unified-query">جست‌وجو</label><input id="unified-query" name="query" maxlength="120" autocomplete="off" placeholder="مثلاً: مطالعه، پروژه یا تقویم"><div id="unified-results" role="region" aria-label="نتیجهٔ جست‌وجو">${searchResults(state,'',ui)}</div></form>`;
}

export function mergeBackup(current,incoming){
 const next={...current};
 const merge=(a,b)=>[...new Map([...a,...b].map(x=>[x.id,x])).values()];
 for(const key of ['tasks','habits','sessions','goals','projects'])next[key]=merge(current[key],incoming[key]);
 for(const key of ['reviews','dailyNotes']){
  next[key]={...current[key]};
  for(const [d,v] of Object.entries(incoming[key]))next[key][d]={...current[key][d],...v};
 }
 for(const key of ['dailyCapacity','moods','sleep'])next[key]={...current[key],...incoming[key]};
 const routines=new Map(current.routines.map(r=>[r.id,r]));
 for(const r of incoming.routines){const old=routines.get(r.id);routines.set(r.id,{...r,through:old?.through>r.through?old.through:r.through});}
 next.routines=[...routines.values()];

 return next;
}
