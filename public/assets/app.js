import {weekSummary,drawWeek} from './week-card.js';
import { rescuePlan, applyRescue, undoRescue } from './rescue.js';
import { STORAGE_KEY, SCHEMA, defaults, normalizeState, cleanTask, cleanHabit, cleanGoal, cleanProject, cleanRoutine, cleanSleep, uid, escapeHtml as e, fa, plannerClock, shiftDate, weekStart, weekDates, dateLabel, durationLabel, timeToMinutes, minutesToTime, dailyMetrics, overlaps, autoSchedule, timerRemaining, finishTimer, exportMarkdown, exportCSV, exportICS } from './core.js';
import { mergeTaskEdit, scheduleError } from './task-edit.js';
import { weekDraft, draftSignature, applyDraft, undoDraft, plannerView } from './week-studio.js';
import { nextTask, carryCandidates, carryPreview, carryApply, guideCard, carryForm } from './daily-guide.js';
import { habitStatus, logHabit, bulkHabits, habitQuick, habitView, habitForm, moodCard, moodForm, moodView, recordMood, moodHistory, exportMoodCSV, exportHabitCSV } from './rhythm.js';
import { materializeRoutines, taskTrace, persianMonth, projectPicker, goalsView, goalForm, projectForm, routinesView, routineForm, calendarView, sleepCard, reportView, calculatorView, toolsHub } from './compass.js';
import { integratedReview, searchDialog, searchResults, taskSearchMatch, mergeBackup } from './integration.js';
import {parseCalendar, calendarPreview, importCalendarTasks, encryptBackup, decryptBackup, backupSummary, prepareRestore} from './transfer.js';
let pendingCalendar=null,pendingCalendarPreview=null,pendingBackup=null,shownBackupSummary='',transferRequest=0;
import {enhanceDateInputs,fromPersian,persianParts} from './jalali.js';
import {createAccount} from './account.js';
import {launchConfig} from './launch-config.js';
import {plannerNotifications,reconcilePlannerNotifications} from './task-reminders.js';
import {focusPanel,focusForm,setDailyFocus,quickTask,quickTaskForm} from './flow.js';
import {animatePage,feedback} from './motion.js';
import {preferences,displayTime,formatter,pick,worldRoutes,languagePicker,preferencesPanel,bulkCaptureForm,parseCapture,orderTasks,worldView,worldShell,worldTaskForm,worldTaskList,worldFocusForm,worldQuickForm,worldDateForm,worldCapacityForm,gregorianMonth,worldSearchDialog,worldSearchResults} from './world.js';
let calendarMode='month';
let reportRange=30,costOptions={minutes:30,days:5};
let habitOptions={query:'',archived:false,page:0};
let guideOptions={minutes:30,energy:'any'}, carrySource='';
let draftOptions={overdue:false,balance:true,calibrate:false,gap:5}, shownDraft=null, lastAppliedDraft=null;

const app=document.querySelector('#app'), editor=document.querySelector('#editor');
let storageAvailable=true, bootMessage='';
let state;
const taskDrafts = new WeakMap();
try { const saved=localStorage.getItem(STORAGE_KEY);state=saved?normalizeState(JSON.parse(saved)):defaults(); } catch {state=defaults();storageAvailable=false;bootMessage='ذخیره‌سازی مرورگر در دسترس نیست. برای نگهداری برنامه، خروجی پشتیبان بگیر.';}
const plannerDate=now=>plannerClock(state.settings,now).date;
let selectedDate=plannerDate(), search='', taskFilter='all', methods=[], toastTimeout, deferredInstall;
const icons={sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',moon:'<path d="M21 13a9 9 0 0 1-10-10A9 9 0 1 0 21 13Z"/>',grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',today:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 11h18m-13 5h4"/>',week:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 11h18m-12 0v10m6-10v10"/>',inbox:'<path d="M4 4h16l2 12v4H2v-4L4 4Z"/><path d="M2 15h6l2 3h4l2-3h6"/>',focus:'<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6m3 3 2 2"/>',habits:'<path d="M5 12a7 7 0 0 1 12-5l3 3M20 4v6h-6M19 12A7 7 0 0 1 7 17l-3-3M4 20v-6h6"/>',review:'<path d="M4 3h16v18H4zM8 8h8m-8 4h8m-8 4h4"/>',book:'<path d="M12 5C9 2 5 2 2 3v17c4-1 7-1 10 1 3-2 6-2 10-1V3c-3-1-7-1-10 2Zm0 0v16"/>',download:'<path d="M12 3v12m-4-4 4 4 4-4M4 17v4h16v-4"/>',settings:'<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>',plus:'<path d="M12 5v14M5 12h14"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',check:'<path d="m5 12 4 4L19 6"/>',play:'<path d="m8 5 11 7-11 7z"/>',pause:'<path d="M8 5v14m8-14v14"/>',chevron:'<path d="m9 5 7 7-7 7"/>',back:'<path d="m15 5-7 7 7 7"/>',menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',edit:'<path d="m15 4 5 5M4 15 16 3l5 5L9 20l-6 1z"/>',trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',spark:'<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',shield:'<path d="m12 3 9 4v5c0 5-9 9-9 9s-9-4-9-9V7z"/><path d="m8 12 3 3 5-6"/>',paper:'<path d="M5 2h9l5 5v15H5zM14 2v6h5M8 12h8m-8 4h8"/>',keyboard:'<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M10 13h.01M14 13h.01M18 13h.01M7 16h10"/>',home:'<path d="m3 10 9-8 9 8v11h-7v-7h-4v7H3z"/>',external:'<path d="M14 3h7v7m0-7L10 14M10 3H3v18h18v-7"/>',flag:'<path d="M5 22V3m0 0c5-4 9 4 15 0v10c-6 4-10-4-15 0"/>',reset:'<path d="M3 10a9 9 0 1 1 1 8M3 4v6h6"/>'};
const icon=(name,cls='')=>`<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||icons.grid}</svg>`;
const priorityLabel=p=>({important:'مهم',normal:'معمولی',low:'کم‌اولویت'}[p]);
const energyLabel=p=>({high:'انرژی زیاد',medium:'انرژی متوسط',low:'انرژی کم'}[p]);
const button=(label,action,cls='secondary',extra='')=>`<button type="button" class="button ${cls}" data-action="${action}" ${extra}>${label}</button>`;
const link=(label,route,cls='secondary')=>`<a class="button ${cls}" href="#/${route}">${label}</a>`;
const routes={today:'روز من',week:'هفتهٔ من',studio:'استودیوی هفته',inbox:'صندوق کارها',focus:'اتاق تمرکز',matrix:'اولویت‌ها',habits:'عادت‌ها',mood:'حال‌وهوای من',review:'مرور هفته',goals:'اهداف و پروژه‌ها',routines:'کارهای تکراری',calendar:'تقویم شمسی',report:'گزارش زمان',cost:'شبیه‌ساز تعهد',tools:'ابزارهای بیشتر',methods:'پشتوانهٔ روش‌ها',library:'جعبه‌ابزار',settings:'تنظیمات'};
const route=()=>location.hash.replace(/^#\/?/,'').split('?')[0]||'home';
const remindersKey='onebyone.task-reminders.enabled';
const notificationPlugin=launchConfig.native?globalThis.Capacitor?.Plugins?.LocalNotifications:null;
let reminderQueue=Promise.resolve();
let togglingReminders=false;
function remindersEnabled(){
 try{return localStorage.getItem(remindersKey)==='true';}catch{return false;}
}
function refreshTaskReminders(){
 if(!notificationPlugin)return Promise.resolve();
 const refresh=async()=>{
  const enabled=remindersEnabled();
  const allowed=enabled&&(await notificationPlugin.checkPermissions()).display==='granted';
  const upcoming=allowed?plannerNotifications(state,{
   task:T('زمان شروع کار','Task start time','Время начала задачи'),
   habit:T('یادآوری عادت','Habit reminder','Напоминание о привычке')
  }):[];
  await reconcilePlannerNotifications(notificationPlugin,upcoming);
 };
 reminderQueue=reminderQueue.catch(()=>{}).then(refresh);
 return reminderQueue;
}
async function toggleTaskReminders(){
 if(!notificationPlugin||togglingReminders)return;
 togglingReminders=true;
 try{
  const enabling=!remindersEnabled();
  if(enabling&&(await notificationPlugin.requestPermissions()).display!=='granted'){
   toast(T('اجازهٔ اعلان داده نشده. می‌توانی آن را در تنظیمات دستگاه فعال کنی.','Notifications are blocked. You can enable them in device settings.','Разрешите уведомления в настройках устройства.'));
   return;
  }
  localStorage.setItem(remindersKey,String(enabling));
  await refreshTaskReminders();
 }catch{
  toast(T('به‌روزرسانی یادآوری‌ها ممکن نشد.','Could not update reminders.','Не удалось обновить напоминания.'));
 }finally{
  togglingReminders=false;
  if(route()==='settings')render();
 }
}
function reminderSettings(){
 const enabled=remindersEnabled();
 return `<section class="panel"><h2>${T('یادآوری کارها و عادت‌ها','Task and habit reminders','Напоминания о задачах и привычках')}</h2><p>${T('این دستگاه برای کارهای زمان‌دار و عادت‌هایی که ساعت یادآوری دارند اعلان می‌دهد. نام کار یا عادت در اعلان دیده می‌شود.','This device can remind you about scheduled tasks and habits with a reminder time. Notifications show task or habit titles.','Устройство напоминает о задачах и привычках с заданным временем. В уведомлениях видны их названия.')}</p>${button(enabled?T('خاموش کردن','Turn off','Выключить'):T('روشن کردن','Turn on','Включить'),'toggle-task-reminders','secondary')}</section>`;
}
function persist(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));storageAvailable=true;if(remindersEnabled())void refreshTaskReminders().catch(()=>{});return true;}catch{storageAvailable=false;toast('حافظهٔ مرورگر پر یا غیرفعال است. از تنظیمات پشتیبان بگیر.');return false;}}
function toast(message){const el=document.querySelector('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>el.classList.remove('show'),5200);}
function navigate(value){location.hash=`/${value}`;}
const T=(fa,en,ru)=>pick(state.settings.locale||'fa',fa,en,ru);
const isWorld=()=>state.settings.locale==='en'||state.settings.locale==='ru';
function worldUI(){return {...compassUI(),brand,link,accountPanel:()=>account.panel()};}
function effectiveTheme(){return state.settings.systemTheme?(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):state.settings.theme;}
function theme(){const prefs=preferences(state.settings);document.documentElement.lang=prefs.locale;document.querySelector('.skip-link').textContent=pick(prefs.locale,'رفتن به محتوای اصلی','Skip to main content','Перейти к основному содержимому');document.documentElement.dir=prefs.locale==='fa'?'rtl':'ltr';document.documentElement.dataset.density=prefs.density;document.documentElement.dataset.theme=effectiveTheme();document.documentElement.dataset.motion=state.settings.motion==='off'?'off':'system';document.querySelector('meta[name="theme-color"]').content=effectiveTheme()==='dark'?'#151616':'#F1EDE5';}
function brand(){return `<a href="#/home" class="brand" aria-label="${T('OneByOne؛ خانه','OneByOne home','OneByOne: главная')}"><span dir="ltr" class="wordmark">one<span>by</span>one<b>.</b></span><span class="brand-by" dir="ltr">BY HADES</span></a>`;}
function footer(){return `<footer class="site-footer"><div>${brand()}<p>برای کارهای مهم. برای زندگی.</p></div><div class="footer-links"><a href="#/methods">پشتوانهٔ روش‌ها</a><a href="#/library">فایل‌های آماده</a><a href="#/settings">داده‌ها و حریم خصوصی</a><a href="https://github.com/iAlirezaaa/OneByOne" target="_blank" rel="noopener">کد پروژه ${icon('external')}</a></div><a class="hades-signature" href="https://ialirezaaa.github.io/" target="_blank" rel="noopener"><img src="./assets/hades-mark.png" alt="" width="8" height="38"><span>بخشی از جهان <b dir="ltr">HADES</b></span></a></footer>`;}

function home(){return `<div class="landing"><header class="landing-header">${brand()}<nav aria-label="منوی اصلی"><a href="#/home" data-action="home-tools">ابزارها</a><a href="#/methods">روش‌ها و پژوهش</a><a href="#/library">روی کاغذ و فراتر</a></nav><div class="header-actions">${languagePicker(state.settings.locale)}<button class="icon-button" data-action="theme" aria-label="تغییر حالت روشن و تیره">${icon(state.settings.theme==='dark'?'sun':'moon')}</button>${link('ورود به برنامه','today','primary small')}</div></header>
<main id="main" tabindex="-1"><section class="hero"><div class="hero-copy"><span class="eyebrow"><span class="tiny-line"></span> یکی‌یکی، با هادس</span><h1>زمانت را<br>پس بگیر.<br><em>یکی‌یکی.</em></h1><p>قرار نیست کارهای بیشتری را در روز جا بدهی.<br>برای چیزهایی که مهم‌اند، جا باز کن.</p><div class="hero-actions">${link('روزت را بساز '+icon('plus'),'today','primary large')}${link('استودیوی هفته','studio','text large')}</div><div class="hero-notes"><span>${icon('shield')} بدون نیاز به حساب</span><span>${icon('book')} با تکیه بر پژوهش</span><span>${icon('paper')} دیجیتال و کاغذی</span></div></div>
<div class="hero-visual" aria-label="پیش‌نمایش نمونهٔ برنامه‌ریزی روزانه"><div class="orbit orbit-one"></div><div class="orbit orbit-two"></div><span class="orbit-label" dir="ltr">LESS NOISE. MORE INTENTION.</span><div class="floating-focus"><span class="focus-dot"></span><span>فقط همین یک کار</span><strong dir="ltr">25:00</strong></div><div class="preview-sheet"><div class="preview-sheet-top"><span class="eyebrow">نمونهٔ یک روز آرام‌تر</span><span class="preview-date" dir="ltr">MON / 09:00</span></div><h2>امروز، با یک قدم.</h2><p>مهم‌ترین چیزی که می‌خواهم جلو ببرم</p><div class="preview-priority"><span class="square-icon">${icon('flag')}</span><div><strong>یک صفحه از ایده‌ام را بنویسم</strong><small>قدم اول: بازکردن دفتر و نوشتن تیتر</small></div></div><div class="preview-timeline"><div><time>۰۹:۰۰</time><span class="preview-block coral"><strong>فضای تمرکز</strong><small>یک کار، یک بازهٔ مشخص</small></span></div><div><time>۱۰:۰۰</time><span class="preview-block quiet">کمی فاصله. یک فنجان چای.</span></div><div><time>۱۰:۳۰</time><span class="preview-block"><strong>کارهای سبک‌تر</strong><small>پاسخ‌ها، پیگیری‌ها، جمع‌وجورکردن</small></span></div></div><div class="preview-bottom"><span>جا برای اتفاق‌های پیش‌بینی‌نشده</span><span class="mini-capacity"><i></i><i></i><i></i><i></i><i></i><i></i><i class="free"></i><i class="free"></i></span></div></div><div class="floating-note">${icon('check')}<span>یک قدم کوچک،<br><b>واقعاً انجام‌شده.</b></span></div><div class="hero-caption">برنامه‌ای که با زندگی تو هماهنگ می‌شود.</div></div></section>
<div class="principle-band"><span>کمتر پراکنده.</span><i></i><span>بیشتر آگاهانه.</span><i></i><span>به اندازهٔ ظرفیت تو.</span><a href="#/methods">روش پشت ابزار ${icon('book')}</a></div>
<section id="tools" class="home-tools"><div class="section-heading"><div><span class="eyebrow">از فکر تا انجام</span><h2>یک ریتم ساده برای روزهای واقعی.</h2></div><p>فکرت را خالی کن. زمانش را پیدا کن.<br>همان یک قدم را جلو ببر.</p></div><div class="tool-editorial"><a href="#/inbox" class="editorial-tool"><span class="tool-symbol">${icon('inbox')}</span><h3>از ذهنت بیرونش بیاور.</h3><p>ایده‌ها و کارها را یک جا ثبت کن؛ بعد برای هرکدام یک گامِ قابل‌انجام بنویس.</p><span class="text-link">صندوق کارها ${icon('plus')}</span></a><a href="#/week" class="editorial-tool"><span class="tool-symbol">${icon('week')}</span><h3>جایش را در زندگی پیدا کن.</h3><p>هفته را با ظرفیت واقعی بچین. کارها زمان می‌گیرند؛ استراحت و اتفاق‌های ناگهانی هم جا می‌خواهند.</p><span class="text-link">برنامه‌ریز هفته ${icon('week')}</span></a><a href="#/focus" class="editorial-tool"><span class="tool-symbol">${icon('focus')}</span><h3>حالا، فقط همین یک کار.</h3><p>یک بازهٔ تمرکز با طول دلخواه. زمان واقعی را ثبت کن و نوبت بعد، دقیق‌تر برنامه بریز.</p><span class="text-link">اتاق تمرکز ${icon('play')}</span></a></div></section>
<section class="research-feature"><div class="research-graphic" aria-hidden="true"><div class="if-tile"><span>اگر</span><strong>وقتِ شروع رسید</strong></div><span class="connection-line"></span><div class="then-tile"><span>آنگاه</span><strong>قدم بعدی را انجام می‌دهم</strong>${icon('check')}</div><span class="research-small" dir="ltr">INTENTION → ACTION</span></div><div><span class="eyebrow">پژوهش، تبدیل به عمل</span><h2>«باید انجامش بدهم»<br>را به یک شروع روشن تبدیل کن.</h2><p>برای هر کار، مشخص کن چه زمانی یا با چه نشانه‌ای شروع می‌کنی و دقیقاً چه کاری انجام می‌دهی. این سازوکارِ «اگر… آنگاه…» از ستون‌های OneByOne است.</p>${link('پژوهش‌ها و روش‌ها','methods','text') }<span class="source-caption">نیت اجرایی · مرور فراتحلیلی ۲۰۲۴/۲۰۲۵</span></div></section>
<section class="portable-feature"><div><span class="eyebrow">ابزار باید با تو بیاید</span><h2>روی صفحه.<br>روی کاغذ.<br><em>هر جا که فکر می‌کنی.</em></h2><p>یک روش، در چند شکل. برنامه‌ات را در مرورگر بساز، با اکسل ادامه بده یا روی میزت بگذار.</p>${link('همهٔ فایل‌های آماده '+icon('download'),'library','primary')}</div><div class="portable-stack"><a href="./downloads/OneByOne-Planner.xlsx" download class="portable-row"><span class="file-symbol excel">X</span><div><strong>پلنر اکسل</strong><span>ظرفیت، برآورد و پیشرفت با فرمول‌های آماده</span></div>${icon('download')}</a><a href="./downloads/OneByOne-Obsidian.zip" download class="portable-row"><span class="file-symbol obsidian">O</span><div><strong>فضای ابسیدیان</strong><span>یادداشت‌های روز و هفته، بدون افزونهٔ جانبی</span></div>${icon('download')}</a><a href="./downloads/OneByOne-Print-Planner.pdf" download class="portable-row"><span class="file-symbol paper">${icon('paper')}</span><div><strong>دفتر قابل چاپ</strong><span>صفحه‌های کاربردی، فضای کافی برای نوشتن</span></div>${icon('download')}</a><p class="portable-footnote">فایل‌های باز و قابل‌استفاده؛ هیچ اشتراکی لازم نیست.</p></div></section>
<section class="closing-cta"><span class="eyebrow">لازم نیست همه‌چیز را امروز انجام بدهی.</span><h2>فقط قدم بعدی‌ات را پیدا کن.</h2>${link('از همین امروز شروع کن','today','primary large')}</section></main>${footer()}</div>`;}

const navItems=[['today','today'],['week','week'],['inbox','inbox'],['focus','focus']];
const extraNav=[['studio','spark'],['matrix','grid'],['habits','habits'],['mood','review'],['review','review'],['tools','grid']];
function extraMenu(r){return `<details class="nav-extras" ${(extraNav.some(([id])=>id===r)||['goals','routines','calendar','report','cost'].includes(r))?'open':''}><summary>ابزارهای تکمیلی <span aria-hidden="true">+</span></summary><nav aria-label="ابزارهای تکمیلی">${extraNav.map(([id,ic])=>`<a href="#/${id}" class="nav-item ${(r===id||(id==='tools'&&['goals','routines','calendar','report','cost'].includes(r)))?'active':''}" ${r===id?'aria-current="page"':''}>${icon(ic)}<span>${routes[id]}</span></a>`).join('')}</nav></details>`;}
function shell(view){const r=route();const inbox=state.tasks.filter(t=>!t.date&&!t.done).length;return `<div class="workspace"><aside id="planner-drawer" class="sidebar">${brand()}<span class="nav-heading">فضای برنامه‌ریزی</span><nav aria-label="فضای برنامه‌ریزی">${navItems.map(([id,ic])=>`<a href="#/${id}" class="nav-item ${r===id?'active':''}" ${r===id?'aria-current="page"':''}>${icon(ic)}<span>${routes[id]}</span>${id==='inbox'&&inbox?`<b class="nav-count">${fa(inbox)}</b>`:''}</a>`).join('')}</nav>${extraMenu(r)}<span class="nav-heading secondary-nav-heading">راهنما و تنظیمات</span><nav aria-label="منابع و تنظیمات">${[['methods','book'],['library','download'],['settings','settings']].map(([id,ic])=>`<a href="#/${id}" class="nav-item ${r===id?'active':''}" ${r===id?'aria-current="page"':''}>${icon(ic)}<span>${routes[id]}</span></a>`).join('')}</nav><div class="sidebar-bottom"><div class="sidebar-note"><span class="tiny-line"></span><p>همه‌چیز،<br>از یک قدم شروع می‌شود.</p></div><a class="back-home" href="#/home">${icon('home')} دربارهٔ OneByOne</a><div class="sidebar-signature" dir="ltr">A LITTLE MORE INTENTIONAL.<br><b>HADES</b></div></div></aside><div class="workspace-body"><header class="app-topbar"><div class="breadcrumbs"><button class="icon-button mobile-menu" data-action="menu" aria-controls="planner-drawer" aria-label="منو" aria-expanded="false">${icon('menu')}</button><a href="#/home" dir="ltr">OneByOne</a><span>/</span><b>${routes[r]||'روز من'}</b></div><div class="topbar-actions">${languagePicker(state.settings.locale)}<button class="icon-button unified-search-button" data-action="unified-search" aria-label="جست‌وجوی همهٔ برنامه" title="جست‌وجوی همهٔ برنامه">${icon('search')}</button><span class="save-label">${icon(storageAvailable?'shield':'paper')} ${storageAvailable?'ذخیره روی این دستگاه':'نیاز به پشتیبان'}</span><button class="icon-button" data-action="theme" aria-label="تغییر حالت روشن و تیره">${icon(state.settings.theme==='dark'?'sun':'moon')}</button>${button(icon('plus')+'<span>کار تازه</span>','add-task','primary small')}</div></header>${state.timer?`<a class="running-banner" href="#/focus">${icon('focus')} ${state.timer.mode==='focus'?'نوبت تمرکز':'زمان استراحت'} ${state.timer.deadline?'در جریان است':'مکث شده'} <b data-timer-mini dir="ltr"></b><span>رفتن به اتاق تمرکز</span></a>`:''}<main id="main" class="app-main" tabindex="-1">${view}</main><footer class="app-footer"><span>یکی‌یکی، با هادس.</span><span>برنامه‌ای برای زندگی؛ با جا برای زندگی.</span></footer></div><nav class="mobile-bottom" aria-label="دسترسی سریع">${[['today','today'],['week','week'],['focus','focus'],['inbox','inbox']].map(([id,ic])=>`<a href="#/${id}" ${r===id?'aria-current="page"':''}>${icon(ic)}<span>${routes[id]}</span></a>`).join('')}<button data-action="menu">${icon('menu')}<span>بیشتر</span></button></nav></div>`;}
function heading(eyebrow,title,description='',actions=''){return `<div class="page-heading"><div><span class="eyebrow">${eyebrow}</span><h1>${title}</h1>${description?`<p>${description}</p>`:''}</div>${actions?`<div class="page-actions">${actions}</div>`:''}</div>`;}
function dateControls(weekly=false){return `<div class="date-controls"><button class="icon-button" data-action="previous-date" data-step="${weekly?7:1}" aria-label="${weekly?'هفته':'روز'} قبل">${icon('chevron')}</button><button class="date-display" data-action="pick-date">${weekly?`${dateLabel(weekDates(selectedDate,state.settings.weekStart)[0],{weekday:undefined})} تا ${dateLabel(weekDates(selectedDate,state.settings.weekStart)[6],{weekday:undefined})}`:dateLabel(selectedDate)}</button><button class="icon-button" data-action="next-date" data-step="${weekly?7:1}" aria-label="${weekly?'هفته':'روز'} بعد">${icon('back')}</button>${button('امروز','go-today','quiet small')}</div>`;}
function empty(title,text,action='add-task',label='اولین کار را بنویس',ic='inbox'){return `<div class="empty-state"><span class="empty-icon">${icon(ic)}</span><h3>${title}</h3><p>${text}</p>${action?button(icon('plus')+label,action,'secondary small'):''}</div>`;}
function taskRow(t,{compact=false,conflicts=new Set()}={}){const trace=taskTrace(state,t),steps=t.steps||[];return `<article class="task-row ${t.done?'is-done':''} ${conflicts.has(t.id)?'has-conflict':''}" data-task="${e(t.id)}"><button class="task-checkbox ${t.done?'checked':''}" data-action="toggle-task" data-id="${e(t.id)}" aria-label="${e(t.title)}؛ ${t.done?'بازگرداندن به کارهای باز':'انجام شد'}" aria-pressed="${t.done}">${t.done?icon('check'):''}</button><button class="task-main" data-action="edit-task" data-id="${e(t.id)}"><strong>${e(t.title)}</strong><span>${t.start?`<b dir="ltr">${e(displayTime(t.start,state.settings))}</b> · `:''}${durationLabel(t.estimate)}${trace.project?` · ${e(trace.project)}`:''}${steps.length?` · ${fa(steps.filter(s=>s.done).length)}/${fa(steps.length)} قدم`:''}${!compact&&trace.goal?`<span class="task-next">هدف: ${e(trace.goal)}</span>`:''}${!compact&&(t.next||steps.find(s=>!s.done))?`<span class="task-next">${e(t.next||steps.find(s=>!s.done)?.title)}</span>`:''}${conflicts.has(t.id)?'<span class="conflict-label">تداخل زمانی</span>':''}</span></button><span class="priority-mark ${t.priority}" title="${priorityLabel(t.priority)}">${t.priority==='important'?icon('flag'):''}</span>${!compact&&!t.done?`<button class="icon-button task-focus" data-action="focus-task" data-id="${e(t.id)}" aria-label="تمرکز روی ${e(t.title)}">${icon('play')}</button>`:''}<button class="icon-button" data-action="quick-task-open" data-id="${e(t.id)}" aria-label="عملیات سریع ${e(t.title)}">${icon('menu')}</button></article>`;}
function capacityBar(m){const used=m.capacity?Math.min(100,m.planned/m.capacity*100):(m.planned?100:0);return `<div class="capacity-bar ${m.remaining<0?'overloaded':''}" role="img" aria-label="${fa(m.planned)} از ${fa(m.capacity)} دقیقه ظرفیت"><span style="width:${used}%"></span></div>`;}
function upcomingNotice(state,date,ui,now=new Date()){
 const clock=plannerClock(state.settings,now);
 if(date!==clock.date)return '';
 const {e,fa,button}=ui,minute=Math.floor(clock.minute),items=state.tasks.filter(t=>t.date===date&&!t.done&&t.start&&timeToMinutes(t.start)>=minute&&timeToMinutes(t.start)<=minute+60).sort((a,b)=>a.start.localeCompare(b.start));
 if(!items.length)return '';
 const t=items[0],delta=timeToMinutes(t.start)-minute;
 return `<div class="notice upcoming-notice"><span><strong>${delta===0?'اکنون:':'تا '+fa(delta)+' دقیقهٔ دیگر:'} ${e(t.title)}</strong> <b dir="ltr">${e(displayTime(t.start,state.settings))}</b>${items.length>1?' · '+fa(items.length-1)+' تعهد دیگر در یک ساعت آینده':''}</span>${button('دیدن کار','edit-task','quiet small',`data-id="${e(t.id)}"`)}</div>`;
}
function today(){const m=dailyMetrics(state,selectedDate), conflicts=overlaps(m.tasks);const open=m.tasks.filter(t=>!t.done), lead=open.find(t=>t.priority==='important')||open[0];const overdue=state.tasks.filter(t=>t.date&&t.date<selectedDate&&!t.done).length;const filtered=m.tasks.filter(t=>(taskFilter!=='open'||!t.done)&&(taskFilter!=='done'||t.done)&&taskSearchMatch(state,t,search));const notes=state.dailyNotes[selectedDate]||{};return `${heading(dateLabel(selectedDate,{year:'numeric'}),selectedDate===plannerDate()?'امروز، یک قدم جلوتر.':'برنامهٔ این روز.',state.settings.name?`${e(state.settings.name)}، برای چیزی که مهم است جا باز کن.`:'روزت را به اندازهٔ ظرفیتت بچین؛ با جا برای نفس‌کشیدن.',dateControls())}
${firstRunCard()}
<div class="metrics-strip"><div><span>ظرفیت برنامهٔ امروز</span><strong>${durationLabel(m.capacity)}</strong><small>${fa(state.settings.buffer)}٪ از وقت آزاد، کنار گذاشته شده</small></div><div><span>زمان برنامه‌ریزی‌شده</span><strong class="${m.remaining<0?'warning-text':''}">${durationLabel(m.planned)}</strong>${capacityBar(m)}</div><div><span>قدم‌های انجام‌شده</span><strong>${fa(m.done)} <small>از ${fa(m.total)}</small></strong><small>${m.total?`${fa(m.percent)}٪ برنامهٔ امروز`:'اولین قدم منتظر توست'}</small></div><div><span>تمرکز ثبت‌شده</span><strong>${durationLabel(m.focus)}</strong><small>با تایمر اتاق تمرکز</small></div></div>
${upcomingNotice(state,selectedDate,{e,fa,button})}${m.remaining<0?`<div class="notice warning">${icon('focus')} برنامه ${durationLabel(-m.remaining)} بیشتر از ظرفیت انتخابی توست. می‌توانی کاری را جابه‌جا کنی یا ظرفیت روز را تغییر بدهی. ${button('ظرفیت روز','day-capacity','quiet small')}</div>`:''}
<div class="day-layout"><div class="day-primary">${selectedDate===plannerDate()?guideCard(nextTask(state,guideOptions),guideOptions,{button,icon,e,fa,durationLabel,trace:t=>taskTrace(state,t),loggedEnergy:state.moods[selectedDate]?.energy}):`<section class="panel next-step"><div class="panel-heading"><span class="eyebrow">همین یک کار</span><span class="small-caption">قدم بعدی، روشن و کوچک</span></div>${lead?`<div class="next-step-content"><span class="lead-icon">${icon('flag')}</span><div><h2>${e(lead.title)}</h2><p>${e(lead.next||'اولین قدم را در ویرایش کار مشخص کن.')}</p>${lead.trigger?`<span class="ifthen-line">اگر ${e(lead.trigger)}، آنگاه ${e(lead.next||lead.title)}.</span>`:''}</div></div><div class="next-step-bottom"><span>${icon('focus')}${durationLabel(lead.estimate)}<i>·</i>${energyLabel(lead.energy)}</span>${button(icon('play')+'شروع تمرکز','focus-task','primary small',`data-id="${e(lead.id)}"`)}</div>`:`<div class="next-step-content"><span class="lead-icon">${icon('spark')}</span><div><h2>${m.done?'قدم‌های امروزت انجام شدند.':'امروز چه چیزی ارزش وقت‌گذاشتن دارد؟'}</h2><p>${m.done?'می‌توانی روزت را مرور کنی یا برای فردا جا باز کنی.':'لازم نیست بزرگ باشد؛ کافی است بتوانی شروعش کنی.'}</p></div></div><div class="next-step-bottom"><span>یک قدم کافی است برای شروع.</span>${button(icon('plus')+'نوشتن یک کار','add-task','primary small')}</div>`}</section>`}
${focusPanel(state,selectedDate,compassUI())}<section class="panel tasks-panel"><div class="panel-heading"><h2>کارهای امروز <span class="count-badge">${fa(m.total)}</span></h2><div class="globe-actions">${button('ثبت گروهی','bulk-task-open','quiet small')}${button(icon('plus')+'افزودن','add-task','quiet small')}</div></div><form id="quick-day-form" class="quick-day-form"><label class="sr-only" for="quick-day-title">عنوان کار این روز</label><input id="quick-day-title" name="title" maxlength="180" required placeholder="یک کار تازه…" autocomplete="off"><select name="estimate" aria-label="برآورد مدت کار">${[15,30,45,60,90].map(n=>`<option value="${n}" ${n===preferences(state.settings).quickEstimate?'selected':''}>${fa(n)} دقیقه</option>`).join('')}</select><button class="button secondary small" type="submit">ثبت سریع</button></form><div class="task-toolbar"><div class="segmented" role="group" aria-label="نمایش کارها">${[['all','همه'],['open','باز'],['done','انجام‌شده']].map(([id,l])=>`<button data-action="task-filter" data-value="${id}" class="${taskFilter===id?'selected':''}" aria-pressed="${taskFilter===id}">${l}</button>`).join('')}</div><label class="search-box">${icon('search')}<input id="task-search" placeholder="پیداکردن کار…" value="${e(search)}" aria-label="جست‌وجوی کارهای امروز"></label></div><div id="task-list">${filtered.length?orderTasks(filtered,preferences(state.settings).taskOrder).map(t=>taskRow(t,{conflicts})).join(''):empty(m.total?'کاری با این فیلتر پیدا نشد.':'برنامهٔ امروز هنوز باز است.',m.total?'فیلتر یا عبارت جست‌وجو را تغییر بده.':'یک کار مهم، یک زمان مشخص، یک شروع کوچک.',m.total?'':'add-task')}</div>${overdue?`<div class="panel-footnote"><span>${fa(overdue)} کار باز از روزهای قبل داری.</span><a href="#/inbox">مرور و جابه‌جایی</a></div>`:''}</section>
<section class="panel reflection"><div class="panel-heading"><h2>یک یادداشت برای خودت</h2><span class="small-caption">همراه با برنامه ذخیره می‌شود</span></div><label for="daily-note">اگر امروز فقط یک چیز جلو برود، چه چیزی باشد؟</label><textarea id="daily-note" data-note="intention" rows="3" maxlength="3000" placeholder="چیزی که امروز برایم مهم است…">${e(notes.intention||'')}</textarea><div class="day-close-line"><span class="small-caption">کارها خودکار منتقل نمی‌شوند.</span>${button("جمع‌بندی و انتقال کارهای باز","carry-open","secondary small")}</div></section>${state.settings.showWellness!==false?`${moodCard(state,selectedDate,{button,e,fa})}${habitQuick(state,selectedDate,{button,icon,e,fa})}<details class="day-more panel"><summary>ثبت اختیاری خواب و استراحت</summary>${sleepCard(state,selectedDate,compassUI())}</details>`:''}</div>
<aside class="day-secondary">${rescueActions()}${selectedDate===plannerDate()?button("برنامه‌م به‌هم ریخت","rescue","secondary"):""}<section class="panel timeline-panel"><div class="panel-heading"><h2>نقشهٔ روز</h2><button class="icon-button" data-action="day-capacity" aria-label="تنظیم ظرفیت امروز">${icon('settings')}</button></div><p class="panel-intro">بازهٔ کاری <b dir="ltr">${e(displayTime(state.settings.startTime,state.settings))} — ${e(displayTime(state.settings.endTime,state.settings))}</b></p><div class="day-timeline">${m.tasks.filter(t=>t.start).sort((a,b)=>timeToMinutes(a.start)-timeToMinutes(b.start)).map(t=>`<button class="timeline-item ${t.done?'done':''} ${conflicts.has(t.id)?'conflict':''}" data-action="edit-task" data-id="${e(t.id)}"><time dir="ltr" datetime="${e(t.start)}">${e(displayTime(t.start,state.settings))}</time><span><strong>${e(t.title)}</strong><small>${durationLabel(t.estimate)}${conflicts.has(t.id)?' · تداخل زمانی':''}</small></span></button>`).join('')||`<div class="timeline-empty"><span class="timeline-tick">۰۹:۰۰</span><div></div><span class="timeline-tick">۱۲:۰۰</span><div></div><span class="timeline-tick">۱۵:۰۰</span><p>کارهایت را در بازه‌های مشخص قرار بده.</p></div>`}</div>${button(icon('spark')+'چیدن زمان‌های خالی','auto-schedule','secondary full')}<p class="small-caption">با توجه به ظرفیت، اولویت و بازه‌های آزاد همین روز</p></section><section class="small-focus"><div><span class="eyebrow">کمی خلوت برای تمرکز</span><strong dir="ltr">${String(state.settings.focusMinutes).padStart(2,'0')}:00</strong><p>مدت نوبت را خودت انتخاب کن.</p></div><a href="#/focus" class="round-play" aria-label="رفتن به اتاق تمرکز">${icon('play')}</a></section><div class="gentle-note">${icon('book')}<p>«اگر شروع کار برایم سخت شد، فقط اولین قدم کوچک را انجام می‌دهم.»<a href="#/methods">دربارهٔ برنامهٔ اگر… آنگاه…</a></p></div><div class="export-inline">${button(icon('download')+'مارک‌داون','export-md','quiet small')}${button(icon('today')+'تقویم','export-ics','quiet small')}${button(icon('paper')+'چاپ','print','quiet small')}</div></aside></div>`;}

function week(){const dates=weekDates(selectedDate,state.settings.weekStart);const tasks=state.tasks.filter(t=>dates.includes(t.date));const planned=tasks.reduce((s,t)=>s+t.estimate,0),capacity=dates.reduce((n,d)=>n+dailyMetrics(state,d).capacity,0);const rev=state.reviews[dates[0]]||{};return `${heading('هفته را از بالا ببین','برای مهم‌ها جا باز کن.','شروع هفته و ظرفیت هر روز را می‌توانی تغییر بدهی.',dateControls(true))}<div class="week-summary"><div><span class="eyebrow">نتیجهٔ مهم این هفته</span><input class="outcome-input" data-review="outcome" value="${e(rev.outcome||'')}" maxlength="3000" placeholder="تا پایان هفته، می‌خواهم…" aria-label="نتیجهٔ مهم هفته"></div><div class="week-summary-number"><strong>${durationLabel(planned)}</strong><span>از ${durationLabel(capacity)} ظرفیت برنامه</span></div></div><div class="week-board" role="region" aria-label="روزهای هفته" tabindex="0">${dates.map(day=>{const m=dailyMetrics(state,day),isToday=day===plannerDate();return `<section class="week-day ${isToday?'is-today':''}"><header><button data-action="open-day" data-date="${day}"><span>${dateLabel(day,{month:undefined,day:undefined})}${isToday?'<b>امروز</b>':''}</span><strong>${dateLabel(day,{weekday:undefined})}</strong></button><button class="icon-button" data-action="add-on-day" data-date="${day}" aria-label="افزودن کار به ${dateLabel(day)}">${icon('plus')}</button></header><div class="week-capacity ${m.remaining<0?'warning-text':''}"><span>${fa(m.planned)} / ${fa(m.capacity)} دقیقه</span>${capacityBar(m)}</div><div class="week-tasks">${m.tasks.map(t=>`<button class="week-task ${t.done?'done':''} ${t.priority}" data-action="edit-task" data-id="${e(t.id)}">${t.done?icon('check'):''}<strong>${e(t.title)}</strong><span>${t.start?`<b dir="ltr">${e(displayTime(t.start,state.settings))}</b> · `:''}${fa(t.estimate)} دقیقه</span></button>`).join('')||'<div class="week-empty">جا برای یک قدم تازه</div>'}</div><button class="week-capacity-edit" data-action="day-capacity" data-date="${day}">${icon('settings')} ظرفیت روز</button></section>`;}).join('')}</div><div class="week-bottom"><p>${icon('keyboard')} برای جابه‌جایی کار، روی آن بزن و تاریخش را عوض کن.</p><div>${button(icon('download')+'خروجی هفته','export-week','secondary small')}${link('تقویم شمسی','calendar','secondary small')}${button('ورود تقویم','calendar-import','secondary small')}${link('استودیوی هفته','studio','primary small')}${link('مرور همین هفته','review','secondary small')}</div></div><section class="panel weekly-inbox"><div class="panel-heading"><h2>هنوز زمان ندارند</h2><a class="text-link" href="#/inbox">صندوق کارها</a></div>${state.tasks.some(t=>!t.date&&!t.done)?state.tasks.filter(t=>!t.date&&!t.done).slice(0,5).map(t=>taskRow(t,{compact:true})).join(''):'<p class="panel-intro">کارهای بی‌تاریخ اینجا می‌مانند تا برایشان جا پیدا کنی.</p>'}</section>`;}
function inbox(){const tasks=state.tasks.filter(t=>!t.done).filter(t=>!search||`${t.title} ${t.project}`.includes(search));const unscheduled=tasks.filter(t=>!t.date),overdue=tasks.filter(t=>t.date&&t.date<plannerDate()),future=tasks.filter(t=>t.date&&t.date>=plannerDate());return `${heading('ذهن خلوت‌تر، انتخاب روشن‌تر','فکرش را اینجا بگذار.','فعلاً فقط ثبت کن؛ لازم نیست همین حالا برای همه‌چیز تصمیم بگیری.') }<form id="capture-form" class="capture-form"><label class="sr-only" for="capture-title">یک کار، فکر یا ایده</label>${icon('plus')}<input id="capture-title" name="title" maxlength="180" required placeholder="یک کار، یک فکر، یک «یادم باشد»…" autocomplete="off"><button class="button primary" type="submit">ثبت در صندوق</button></form><div class="globe-actions">${button('ثبت گروهی','bulk-task-open','secondary small')}</div><div class="inbox-grid"><section class="panel"><div class="panel-heading"><h2>منتظر تصمیم <span class="count-badge">${fa(unscheduled.length)}</span></h2></div>${unscheduled.length?unscheduled.map(t=>taskRow(t)).join(''):empty('اینجا جای فکرهای باز توست.','از کادر بالا شروع کن. بعد می‌توانی تاریخ، اولویت و قدم اول را انتخاب کنی.','','','inbox')}</section><section class="panel"><div class="panel-heading"><h2>بازمانده از قبل <span class="count-badge">${fa(overdue.length)}</span></h2></div>${overdue.length?overdue.map(t=>`<div class="overdue-task"><span>${dateLabel(t.date)}</span>${taskRow(t)}<div class="overdue-actions">${button('برای امروز','move-today','quiet small',`data-id="${e(t.id)}"`)}${button('برگردد به صندوق','unschedule','quiet small',`data-id="${e(t.id)}"`)}</div></div>`).join(''):empty('کاری از قبل منتظر نمانده.','اگر روزی برنامه تغییر کرد، اینجا فرصت دوباره برای تصمیم‌گرفتن است.','','','check')}</section></div><section class="panel future-tasks"><div class="panel-heading"><h2>زمان‌بندی‌شده <span class="count-badge">${fa(future.length)}</span></h2></div>${future.length?future.sort((a,b)=>a.date.localeCompare(b.date)).map(t=>`<div class="future-task"><span class="future-date">${dateLabel(t.date)}</span>${taskRow(t,{compact:true})}</div>`).join(''):'<p class="panel-intro">با تعیین تاریخ، کارها در برنامهٔ روز و هفته ظاهر می‌شوند.</p>'}</section>`;}

function focus(){const t=state.timer;const task=state.tasks.find(x=>x.id===t?.taskId);const recent=state.sessions.filter(s=>s.date===plannerDate());return `${heading('یک بازه، یک کار','کمی جهان را ساکت کن.','مدت تمرکز و استراحت را با ریتم خودت هماهنگ کن.')}<div class="focus-layout"><section class="focus-room"><div class="focus-tabs segmented">${[['focus','تمرکز'],['break','استراحت']].map(([id,label])=>`<button data-action="timer-mode" data-value="${id}" class="${(t?.mode||'focus')===id?'selected':''}" aria-pressed="${(t?.mode||'focus')===id}">${label}</button>`).join('')}</div><div class="timer-face" style="--progress:0"><span class="timer-eyebrow">${t?.mode==='break'?'وقتِ فاصله‌گرفتن':'فقط همین لحظه'}</span><strong id="timer-value" dir="ltr">${String(state.settings.focusMinutes).padStart(2,'0')}:00</strong><span id="timer-state">آماده برای شروع</span><div class="timer-mark"></div></div><div class="focus-task-selector"><label for="focus-task">این نوبت را به کدام کار اختصاص می‌دهی؟</label><select id="focus-task" ${t&&(t.deadline||timerRemaining(t)<t.total)?'disabled':''}><option value="">تمرکز آزاد</option>${state.tasks.filter(x=>!x.done||x.id===t?.taskId).map(x=>`<option value="${e(x.id)}" ${x.id===t?.taskId?'selected':''}>${e(x.title)}</option>`).join('')}</select>${task?.next?`<p>قدم اول: ${e(task.next)}</p>`:''}</div><div class="timer-controls">${button(icon(t?.deadline?'pause':'play')+(t?.deadline?'مکث':t?'ادامه':'شروع تمرکز'),'toggle-timer','primary large', 'id="toggle-timer"')}${button(icon('check')+'پایان نوبت','finish-timer','secondary', t?'':'disabled')}${button(icon('reset'),'reset-timer','quiet','aria-label="شروع دوبارهٔ تایمر"')}</div><div class="duration-options"><span>زمان تمرکز</span>${[25,45,50].map(n=>`<button data-action="duration" data-value="${n}" class="${state.settings.focusMinutes===n?'selected':''}">${fa(n)} دقیقه</button>`).join('')}${button('دلخواه','custom-duration','quiet small')}</div><p class="focus-note">عدد ۲۵ یک نقطهٔ شروع است. کوتاه‌تر یا بلندترش کن.<br>تایمر بعد از بازگشت به صفحه، زمان باقی‌مانده را به‌روز می‌کند.</p></section><aside><section class="panel focus-guidance"><span class="eyebrow">قبل از شروع</span><h2>شروع را آسان کن.</h2><div><span>${icon('flag')}</span><p>یک نتیجهٔ کوچک انتخاب کن؛ مثلاً «نوشتن پاراگراف اول».</p></div><div><span>${icon('inbox')}</span><p>فکر تازه‌ای آمد؟ در صندوق ثبتش کن و به کارت برگرد.</p></div><div><span>${icon('review')}</span><p>اگر وسط کار توقف کردی، قدم بعدی را برای بازگشت بنویس.</p></div>${button(icon('plus')+'ثبت یک فکر','add-inbox','secondary full')}</section><section class="panel session-history"><div class="panel-heading"><h2>نوبت‌های امروز</h2><span class="count-badge">${fa(recent.length)}</span></div>${recent.length?recent.slice(-6).reverse().map(s=>`<div><span>${e(state.tasks.find(t=>t.id===s.taskId)?.title||'تمرکز آزاد')}</span><b>${fa(s.minutes)} دقیقه</b></div>`).join(''):'<p class="panel-intro">زمان ثبت‌شده اینجا می‌آید؛ برای شناخت ریتم خودت.</p>'}<div class="session-total"><span>مجموع تمرکز</span><strong>${durationLabel(recent.reduce((n,s)=>n+s.minutes,0))}</strong></div></section></aside></div>`;}

function matrix(){const open=state.tasks.filter(t=>!t.done);const quadrants=[{important:true,urgent:true,title:'انجام بده',sub:'مهم و فوری',color:'coral'},{important:true,urgent:false,title:'برای آن جا باز کن',sub:'مهم، بدون فوریت',color:'sage'},{important:false,urgent:true,title:'واگذار یا محدود کن',sub:'فوری، اهمیت کمتر',color:'gold'},{important:false,urgent:false,title:'دوباره انتخاب کن',sub:'بدون اهمیت و فوریت بالا',color:'muted'}];return `${heading('ماتریس اهمیت و فوریت','هر کار فوری، مهم نیست.','یک چارچوب برای تصمیم‌گرفتن. اهمیت و فوریت هر کار را خودت تعیین می‌کنی.')}<div class="matrix-grid">${quadrants.map(q=>{const ts=open.filter(t=>(t.priority==='important')===q.important&&t.urgent===q.urgent);return `<section class="panel matrix-quadrant ${q.color}"><div class="matrix-title"><div><span class="eyebrow">${q.sub}</span><h2>${q.title}</h2></div><span class="count-badge">${fa(ts.length)}</span></div>${ts.length?ts.map(t=>taskRow(t,{compact:true})).join(''):'<div class="matrix-empty">فعلاً کاری در این بخش نیست.</div>'}</section>`;}).join('')}</div><div class="notice">${icon('book')} این ماتریس یک ابزار رایج تصمیم‌گیری است؛ برتری علمی آن نسبت به همهٔ روش‌ها اثبات نشده است. <a href="#/methods">منابع و توضیح روش‌ها</a></div>`;}
function habits(){return habitView(state,selectedDate,habitOptions,{heading,dateControls,button,icon,e,fa,dateLabel,empty});}
function mood(){return moodView(state,selectedDate,{heading,dateControls,button,icon,e,fa,dateLabel});}
function review(){const dates=weekDates(selectedDate,state.settings.weekStart),tasks=state.tasks.filter(t=>dates.includes(t.date)),done=tasks.filter(t=>t.done),observed=done.filter(t=>t.actual>0),estimated=observed.reduce((n,t)=>n+t.estimate,0),actual=observed.reduce((n,t)=>n+t.actual,0),data=state.reviews[dates[0]]||{};return `${heading('توقف کوتاه، انتخاب بهتر','این هفته چه یاد گرفتی؟','برنامه برای کمک به توست. ببین چه جواب داد و چه چیزی به تغییر نیاز دارد.',dateControls(true))}${button(T('کارت هفتگی من','My weekly card','Моя карточка недели'),'week-card','secondary')}<div class="review-stats"><div><span>کارهای انجام‌شده</span><strong>${fa(done.length)} <small>از ${fa(tasks.length)}</small></strong></div><div><span>تمرکز ثبت‌شده</span><strong>${durationLabel(state.sessions.filter(s=>dates.includes(s.date)).reduce((n,s)=>n+s.minutes,0))}</strong></div><div><span>تخمین / زمان واقعیِ کارهای ثبت‌شده</span><strong>${fa(estimated)} <small>/</small> ${fa(actual)} <small>دقیقه</small></strong><small>${observed.length?`بر اساس ${fa(observed.length)} کار تکمیل‌شده با زمان واقعی`:'پس از ثبت زمان واقعی، این مقایسه معنا پیدا می‌کند.'}</small></div></div><section class="review-chart panel"><div class="panel-heading"><h2>ریتم هفته</h2><span class="small-caption">کارهای تکمیل‌شده در هر روز برنامه</span></div><div class="week-chart">${dates.map(d=>{const m=dailyMetrics(state,d);const max=Math.max(1,...dates.map(day=>dailyMetrics(state,day).total));return `<div class="chart-column"><span>${fa(m.done)} از ${fa(m.total)}</span><div class="chart-track"><i style="height:${m.total/max*100}%"><b style="height:${m.total?m.done/m.total*100:0}%"></b></i></div><small>${dateLabel(d,{month:undefined,day:undefined})}</small></div>`;}).join('')}</div></section>${integratedReview(state,selectedDate,compassUI())}<div class="review-grid">${[['wins','چه چیزی جلو رفت؟','حتی قدم‌های کوچک و ناتمامِ ارزشمند را بنویس.'],['friction','کجا گیر کردم؟','کار مبهم بود؟ زمانش کم بود؟ اولویتش تغییر کرد؟'],['learn','چه چیزی از ریتم خودم فهمیدم؟','چه زمانی بهتر کار کردم؟ کدام برآورد واقع‌بینانه نبود؟'],['next','هفتهٔ بعد چه چیزی را عوض می‌کنم؟','یک تغییر مشخص و کوچک انتخاب کن.']].map(([key,label,placeholder])=>`<section class="panel review-question"><label for="review-${key}"><span class="square-icon">${icon(key==='wins'?'check':key==='next'?'spark':'review')}</span>${label}</label><textarea id="review-${key}" data-review="${key}" maxlength="3000" rows="5" placeholder="${placeholder}">${e(data[key]||'')}</textarea></section>`).join('')}</div><div class="review-footer"><span class="save-label">${icon('shield')} پاسخ‌ها روی همین دستگاه ذخیره می‌شوند.</span>${button(icon('download')+'دریافت مرور و برنامهٔ هفته','export-week','primary')}</div>`;}

function methodsView(){return `${heading('روش روشن. منبع روشن.','پژوهش، در خدمت زندگی.','OneByOne از سازوکارهای پژوهش‌شده استفاده می‌کند. این محصول هنوز در یک مطالعهٔ مستقل ارزیابی نشده است.')}<section class="methods-intro"><span class="research-badge">${icon('book')} آخرین مرور منابع: ۹ آذر ۱۴۰۵</span><h2>برای هر روش، می‌گوییم<br>چه می‌دانیم و چه نمی‌دانیم.</h2><p>بعضی روش‌ها پشتوانهٔ فراتحلیلی دارند؛ بعضی، چارچوب‌های مفیدی برای تصمیم‌گیری‌اند. زمانِ مناسب تمرکز، تعداد اولویت‌ها و حاشیهٔ آزاد را تو تنظیم می‌کنی.</p></section><div class="method-list">${methods.length?methods.map((m,i)=>`<article class="method-card" id="method-${e(m.id)}"><div class="method-card-heading"><span class="method-icon">${icon(['focus','flag','review','book','habits','grid','today','inbox','spark'][i%9])}</span><div><span class="evidence-label">${e(m.evidenceLabelFa)}</span><h2>${e(m.nameFa)}</h2><p>${e(m.subtitleFa)}</p></div></div><p class="method-summary">${e(m.summaryFa)}</p><ul class="method-steps">${m.stepsFa.map(s=>`<li>${icon('check')}<span>${e(s)}</span></li>`).join('')}</ul><details><summary>حدود شواهد و منابع ${icon('plus')}</summary><p>${e(m.cautionFa)}</p><div class="citation-list">${m.citations.map(c=>`<a href="${e(c.url)}" target="_blank" rel="noopener noreferrer"><span>${e(c.title)}</span><small>${e(c.authors)} · ${e(c.year)}</small>${icon('external')}</a>`).join('')}</div></details></article>`).join(''):'<p class="notice">در حال بارگذاری منابع…</p>'}</div><section class="methods-outro"><h2>هدف: برنامه‌ای که از تجربهٔ تو یاد می‌گیرد.</h2><p>زمان تخمینی را با زمان واقعی مقایسه کن، موانع را در مرور هفته ببین و تنظیمات را تغییر بده. منبع پژوهش در کنار هر روش آمده است.</p>${link('این روش‌ها را در روزت امتحان کن','today','primary')}</section>`;}
function library(){return `${heading('یک روش، چند شکل','جعبه‌ابزار تو.','ابزارها را بردار و هر جا که راحت‌تری ادامه بده؛ روی صفحه، روی میز، در یادداشت‌هایت.')}<div class="library-grid"><article class="download-card"><div class="file-preview spreadsheet-preview"><div class="sheet-letter">XLSX</div><div class="fake-sheet"><div>روز من <b>ONEBYONE</b></div><span></span><span></span><span></span><span></span><span></span><span></span></div></div><div class="download-info"><span class="eyebrow">برای دوست‌داران جدول</span><h2>پلنر اکسل</h2><p>برنامهٔ روز و هفته، وضعیت کارها، ظرفیت آزاد و مقایسهٔ برآورد با زمان واقعی؛ با سلول‌های ورودی مشخص و فرمول‌های آماده.</p><div class="file-tags"><span>قابل ویرایش</span><span>فرمول‌دار</span><span>فارسی</span></div><a class="button primary full" href="./downloads/OneByOne-Planner.xlsx" download>${icon('download')} دریافت فایل اکسل</a></div></article><article class="download-card"><div class="file-preview obsidian-preview"><span class="file-corner">MARKDOWN</span><div class="fake-note"><span># برنامهٔ امروز</span><p>- [ ] یک قدم مهم</p><p>- [ ] وقت برای خودم</p><i>[[مرور هفته]]</i></div></div><div class="download-info"><span class="eyebrow">برای فکرهای به‌هم‌پیوسته</span><h2>فضای ابسیدیان</h2><p>قالب‌های روزانه، هفتگی، پروژه، عادت و اگر… آنگاه…؛ همراه راهنمای فارسی و ظاهر هماهنگ با هادس. بدون افزونهٔ جانبی.</p><div class="file-tags"><span>فایل‌های باز</span><span>آفلاین</span><span>بدون افزونه</span></div><a class="button primary full" href="./downloads/OneByOne-Obsidian.zip" download>${icon('download')} دریافت بستهٔ ابسیدیان</a></div></article><article class="download-card"><div class="file-preview print-preview"><span class="file-corner">PRINT KIT</span><div class="fake-paper"><b>امروز، یک قدم جلوتر.</b><span>مهم‌ترین کار امروز</span><i></i><span>جا برای کارهای مهم</span><i></i><i></i><i></i><small>ONEBYONE / HADES</small></div></div><div class="download-info"><span class="eyebrow">برای فکرکردن با دست</span><h2>دفتر قابل چاپ</h2><p>برنامهٔ روزانه و هفتگی، مرور هفته، کارت شروع، پیگیری عادت و راهنما؛ با فضای نوشتن کافی و مصرف کمِ جوهر.</p><div class="file-tags"><span>PDF</span><span>قطع A4</span><span>۶ صفحه</span></div><a class="button primary full" href="./downloads/OneByOne-Print-Planner.pdf" download>${icon('download')} دریافت فایل چاپی</a></div></article></div><section class="panel your-exports"><div><span class="eyebrow">برنامهٔ خودت هم همراهت می‌آید</span><h2>از کارهایی که اینجا ساختی، خروجی بگیر.</h2><p>مارک‌داون برای یادداشت‌ها، CSV برای جدول و فایل تقویم برای کارهای زمان‌دار. انتقال فایل دستی است و همگام‌سازی خودکار بین ابزارها ندارد.</p></div><div>${button(icon('paper')+'برنامهٔ روز · MD','export-md','secondary')}${button(icon('week')+'برنامهٔ هفته · MD','export-week','secondary')}${button(icon('grid')+'همهٔ کارها · CSV','export-csv','secondary')}${button(icon('today')+'دریافت تقویم · ICS','export-ics','secondary')}${button(icon('today')+'واردکردن تقویم · ICS','calendar-import','secondary')}${button(icon('download')+'پشتیبان رمزدار','backup-encrypted','primary')}${button('پشتیبان ساده · JSON','backup','secondary')}${button(icon('paper')+'چاپ برنامهٔ فعلی','print','secondary')}</div></section><section class="library-how"><div><span class="square-icon">${icon('download')}</span><h3>دریافت کن</h3><p>فایل‌ها مستقیم و بدون ثبت‌نام در دسترس‌اند.</p></div><div><span class="square-icon">${icon('edit')}</span><h3>برای خودت تغییر بده</h3><p>ظرفیت، ریتم و جزئیات را با زندگی خودت هماهنگ کن.</p></div><div><span class="square-icon">${icon('habits')}</span><h3>یک هفته امتحان کن</h3><p>در مرور هفته ببین چه چیزی مفید بود و چه چیزی نیاز به تغییر دارد.</p></div></section>`;}

function settings(){return `${heading('هم‌اندازهٔ زندگی تو','تنظیمات و داده‌ها.','ریتم کار، ظرفیت و فایل‌هایت را اینجا مدیریت کن.')}<div class="settings-grid"><form id="settings-form" class="panel settings-form"><div class="panel-heading"><h2>ریتم برنامه‌ریزی</h2></div><label for="setting-name">دوست داری چه صدایت کنیم؟</label><input id="setting-name" name="name" maxlength="40" value="${e(state.settings.name)}" placeholder="نام دلخواه"><div class="form-grid"><div><label for="setting-capacity">زمان در دسترس روزانه (دقیقه)</label><input id="setting-capacity" name="capacity" type="number" min="30" max="1440" step="1" value="${state.settings.capacity}" required></div><div><label for="setting-buffer">حاشیهٔ آزاد (%)</label><input id="setting-buffer" name="buffer" type="number" min="0" max="80" step="1" value="${state.settings.buffer}" required></div></div><p class="field-help">حاشیهٔ آزاد بخشی از زمان در دسترس است که برنامه‌ریزی نمی‌شود. ۲۰٪ یک تنظیم اولیه است، نه عدد بهینهٔ علمی.</p><div class="form-grid"><div><label for="setting-start">شروع بازهٔ کاری</label><input id="setting-start" name="startTime" type="time" value="${state.settings.startTime}" required></div><div><label for="setting-end">پایان بازهٔ کاری</label><input id="setting-end" name="endTime" type="time" value="${state.settings.endTime}" required></div></div><label for="setting-week">شروع هفته</label><select id="setting-week" name="weekStart">${[[6,'شنبه'],[1,'دوشنبه'],[0,'یکشنبه']].map(([v,l])=>`<option value="${v}" ${state.settings.weekStart===v?'selected':''}>${l}</option>`).join('')}</select><div class="form-grid"><div><label for="setting-focus">نوبت تمرکز (دقیقه)</label><input id="setting-focus" name="focusMinutes" type="number" min="1" max="180" value="${state.settings.focusMinutes}" required></div><div><label for="setting-break">نوبت استراحت (دقیقه)</label><input id="setting-break" name="breakMinutes" type="number" min="1" max="60" value="${state.settings.breakMinutes}" required></div></div><label for="setting-motion">حرکت رابط</label><select id="setting-motion" name="motion"><option value="system" ${state.settings.motion!=='off'?'selected':''}>انیمیشن نرم (تابع تنظیمات دستگاه)</option><option value="off" ${state.settings.motion==='off'?'selected':''}>بدون انیمیشن</option></select><button class="button primary" type="submit">ذخیرهٔ تنظیمات</button></form><div>${preferencesPanel(state.settings)}<section class="panel privacy-panel"><span class="square-icon">${icon('shield')}</span><h2>برنامه‌ات روی دستگاه توست.</h2><p>کارها، هدف‌ها، پروژه‌ها، عادت‌ها، خواب، حال‌وهوا، یادداشت‌ها و زمان‌ها در حافظهٔ همین مرورگر ذخیره می‌شوند. اطلاعات بدون تأیید تو به سرور ارسال نمی‌شوند؛ حساب آزمایشی و انتقال نسخه فقط در صورت اتصال سرور قابل استفاده است. پاک‌کردن داده‌های مرورگر ممکن است برنامه را حذف کند.</p><p>در کد برنامه رهگیری تبلیغاتی قرار نداده‌ایم. میزبان وب ممکن است داده‌های فنی درخواست‌ها را ثبت کند. فایل پشتیبان کمک می‌کند برنامه را نگه داری یا به دستگاه دیگری منتقل کنی.</p><div class="backup-buttons">${button(icon('download')+'پشتیبان رمزدار','backup-encrypted','primary')}${button('پشتیبان ساده','backup','secondary')}${button('واردکردن پشتیبان','import','secondary')}</div><p class="field-help">پشتیبان شامل عادت‌ها، خواب و یادداشت‌های خصوصی حال‌وهواست. فایل رمزدار برای انتقال دستی مناسب‌تر است. پیش از ادغام، تفاوت‌ها و سیاست حفظ اطلاعات را بررسی کن؛ تنظیمات فقط با انتخاب تو وارد می‌شوند.</p></section>${account.panel()}<section class="panel install-panel"><h2>پلاگین OneByOne برای ChatGPT</h2><p>بررسی برنامه، ظرفیت روز و پروژه‌ها و ثبت کار با اجازهٔ کاربر در نسخهٔ آزمایشی سرور. اطلاعات محلی تا زمانی که خودت آن‌ها را به حساب منتقل نکنی، در دسترس پلاگین نیستند.</p><p class="field-help">پلاگین هنوز در فروشگاه ChatGPT منتشر نشده است.</p><a class="button secondary small" href="https://github.com/iAlirezaaa/OneByOne/blob/main/docs/CHATGPT.fa.md" target="_blank" rel="noopener noreferrer">راهنمای اتصال آزمایشی</a></section><section class="panel install-panel"><h2>همراهت روی صفحهٔ اصلی</h2><p>در آیفون: منوی اشتراک Safari، سپس «Add to Home Screen». در مرورگرهای سازگار هم می‌توانی برنامه را نصب کنی. بعد از نخستین بارگذاری کامل، ابزارهای اصلی آفلاین کار می‌کنند.</p>${button('نصب برنامه','install','secondary',deferredInstall?'':'hidden')}</section><section class="panel danger-panel"><h2>شروع دوباره</h2><p>فقط داده‌های همین برنامه پاک می‌شوند. پیش از ادامه یک پشتیبان بگیر.</p>${button(icon('trash')+'پاک‌کردن داده‌های OneByOne','clear-data','danger')}</section></div></div>`;}

function compassUI(){return {heading,button,icon,e,fa,dateLabel,durationLabel,dialogHeader};}
function calendarPreference(){
 const selected=preferences(state.settings).calendarView;
 return `<label class="calendar-preference">${T('نوع تقویم','Calendar system','Календарная система')}
 <select id="calendar-system">${[
 ['auto',T('پیش‌فرض زبان','Language default','По языку')],
 ['persian',T('شمسی','Persian','Персидский')],
 ['gregory',T('میلادی','Gregorian','Григорианский')]
 ].map(([value,label])=>`<option value="${value}" ${value===selected?'selected':''}>${label}</option>`).join('')}</select></label>`;
}
function render(){theme();let r=route();if(r!=='home'&&!routes[r]){navigate('today');return;}const views={today,week,studio:()=>{shownDraft=weekDraft(state,selectedDate,draftOptions);return plannerView(state,selectedDate,draftOptions,shownDraft,lastAppliedDraft,{heading,dateControls,button,icon,e,fa,durationLabel,dateLabel});},inbox,focus,matrix,habits,mood,review,goals:()=>goalsView(state,compassUI(),selectedDate),routines:()=>routinesView(state,compassUI()),calendar:()=>calendarPreference()+(preferences(state.settings).calendarView==='gregory'?worldView(state,selectedDate,'calendar',worldUI(),{}):calendarView(state,selectedDate,compassUI(),calendarMode)),report:()=>reportView(state,selectedDate,reportRange,compassUI()),cost:()=>calculatorView(state,costOptions,compassUI()),tools:()=>toolsHub(compassUI()),methods:methodsView,library,settings};if(isWorld()){const translated=worldRoutes.includes(r);const view=translated?(r==='calendar'?calendarPreference():'')+worldView(state,selectedDate,r,worldUI(),{guideOptions,taskFilter,search,firstRun:r==='today'?firstRunCard():''}):views[r]();app.innerHTML=r==='home'?view:worldShell(state,r,(r==='week'?button(T('کارت هفتگی من','My weekly card','Моя карточка недели'),'week-card','secondary'):'')+view+(r==='today' && selectedDate===plannerDate()?button(T('برنامه‌م به‌هم ریخت','Replan my day','Перепланировать день'),'rescue','secondary')+rescueActions():''),worldUI(),translated);}else app.innerHTML=r==='home'?home():shell(views[r]());if(r==='settings'&&notificationPlugin)app.querySelector('#preferences-form')?.closest('.panel')?.insertAdjacentHTML('afterend',reminderSettings());animatePage(app,r,selectedDate,state.settings.motion!=='off');document.title=isWorld()?formatter(state.settings.locale).route(r)+' | OneByOne':r==='home'?'OneByOne | زمانت را پس بگیر، یکی‌یکی.':`${routes[r]} | OneByOne از هادس`;document.body.classList.remove('menu-open');updateTimerUI();}

let rescue;
function rescueActions(){
  const last=state.lastRescue;
  if(!last || selectedDate!==plannerDate())return '';
  const first=state.tasks.find(t=>t.id===last.firstId && t.date===selectedDate && !t.done);
  return `<section class="panel"><h2>${T('آخرین بازچینی','Last revised plan','Последняя перепланировка')}</h2>${first?button(T('شروع تمرکز روی ','Focus on ','Начать фокус на задаче ')+e(first.title),'rescue-focus','primary'):''} ${button(T('برگشت از آخرین بازچینی','Undo last revision','Отменить перепланировку'),'rescue-undo','secondary')}</section>`;
}
function startRescue(){
  rescue = null;
  showDialog(dialogHeader('برنامه‌م به‌هم ریخت') + `<form id="rescue-budget"><label for="rescue-min">${T('از همین حالا چند دقیقه وقت داری؟','How many minutes do you have from now?','Сколько минут у вас сейчас есть?')}</label><input id="rescue-min" name="minutes" type="number" min="1" max="1440" value="45" required><div class="dialog-footer"><button class="button primary">${T('دیدن پیشنهاد','Preview plan','Посмотреть план')}</button></div></form>`,true);
}
function rescuePreview(){
  const {date,now,budget,choices}=rescue;
  const {fixed,changes}=rescuePlan(state.tasks,date,now,budget,choices);
  const problem=changes.some(row=>row.invalid);
  editor.innerHTML=dialogHeader(T('پیشنهاد برای باقی امروز','Plan for the rest of today','План на остаток дня'), new Intl.NumberFormat(state.settings.locale).format(budget)+T(' دقیقه از ساعت ',' min from ',' мин с ')+minutesToTime(now))+
    (fixed.length?`<p>${T('با ساعت قبلی می\u200cماند: ','Keeping their existing times: ','Останутся на прежнее время: ')}${fixed.map(t=>e(t.title)+' ('+e(t.start)+')').join('، ')}</p>`:'')+
    `<form id="rescue-apply">${changes.map(({task,keep,minutes,start,invalid})=>`<fieldset data-rescue-id="${e(task.id)}"><legend>${e(task.title)}</legend><label>${T('زمان پیشنهادی (دقیقه)','Duration (minutes)','Длительность (минуты)')}<input type="number" min="5" max="720" required value="${minutes}"></label><label>${T('برنامه','Schedule','План')}<select><option value="keep" ${keep?'selected':''}>${T('امروز','Today','Сегодня')}</option><option value="move" ${keep?'':'selected'}>${T('انتقال به فردا','Move to tomorrow','Перенести на завтра')}</option></select></label><p>${invalid?'در این بازه جا نمی‌شود؛ زمان را کم کن یا به فردا منتقل کن.':keep?T('شروع در ','Start at ','Начало в ')+start:T('فردا، بدون ساعت','Tomorrow, unscheduled','Завтра, без времени')}</p></fieldset>`).join('') || `<p>${T('کار بازی برای بازچینی باقی نمانده.','No open tasks to rearrange.','Нет незавершённых задач для перепланировки.')}</p>`}<div class="dialog-footer"><button type="button" class="button quiet" data-action="rescue">${T('تغییر وقت','Change available time','Изменить доступное время')}</button><button class="button primary" ${problem||!changes.length?'disabled':''}>${T('اعمال برنامه','Apply plan','Применить план')}</button></div></form>`;
}
editor.addEventListener('change',event=>{
  const field=event.target.closest('[data-rescue-id]');
  if(!field || !field.querySelector('input').reportValidity())return;
  rescue.choices[field.dataset.rescueId]={keep:field.querySelector('select').value==='keep',minutes:Number(field.querySelector('input').value)};
  rescuePreview();
});

function showDialog(content,localized=false){editor.lang=localized?state.settings.locale:'fa';editor.dir=localized&&isWorld()?'ltr':'rtl';editor.innerHTML=content;if(!localized||!isWorld())enhanceDateInputs(editor,{weekStart:state.settings.weekStart});editor.showModal();const field=[...editor.querySelectorAll('input:not([type="checkbox"]),textarea,select,.jalali-trigger')].find(el=>!el.disabled&&el.getClientRects().length);(field||editor.querySelector('button'))?.focus();}
function openUnifiedSearch(){
 if(editor.open)return;
 showDialog(isWorld()?worldSearchDialog(state,worldUI()):searchDialog(state,compassUI()),isWorld());
}
function transferError(form,err){
 if(!form.isConnected)return;
 const error=form.querySelector('.form-error');
 if(error)error.textContent=String(err?.message||'عملیات انجام نشد. دوباره تلاش کن.');
}

function setTransferBusy(form,busy){form.querySelectorAll('button[type="submit"]').forEach(b=>b.disabled=busy);form.setAttribute('aria-busy',String(busy));}

function transferDialog(html){if(editor.open)editor.close();showDialog(html);}

function openProtectedBackup(){
 transferDialog(`${dialogHeader('پشتیبان با عبارت عبور','فایل خصوصی برای نگهداری یا انتقال به دستگاه دیگر.')}<form id="encrypted-backup-form"><label for="backup-password">عبارت عبور (حداقل ۱۰ نویسه)</label><input id="backup-password" type="password" name="password" autocomplete="new-password" minlength="10" maxlength="256" required><label for="backup-repeat">تکرار عبارت عبور</label><input id="backup-repeat" name="repeat" type="password" autocomplete="new-password" minlength="10" maxlength="256" required><p class="field-help">رمزگذاری روی دستگاه تو انجام می‌شود. عبارت عبور ذخیره یا ارسال نمی‌شود. بدون آن بازیابی ممکن نیست.</p><p class="form-error" role="alert"></p><div class="dialog-footer">${button('انصراف','close-dialog','quiet')}<button type="submit" class="button primary">ساخت فایل رمزدار</button></div></form>`);
}

async function saveProtectedBackup(form,data){
 if(data.password!==data.repeat){transferError(form,Error('دو عبارت عبور یکسان نیستند.'));return;}
 setTransferBusy(form,true);
 try{
  const blob=await encryptBackup({...state,exportedAt:new Date().toISOString()},data.password);
  if(!editor.open||!form.isConnected)return;
  download(JSON.stringify(blob),`OneByOne-Secure-${plannerDate()}.json`,'application/json');
  editor.close();toast('فایل رمزدار آماده شد. عبارت عبور را جداگانه نگه دار.');
 }catch(err){transferError(form,err);}finally{if(form.isConnected)setTransferBusy(form,false);}
}

function showRestorePreview(incoming,encrypted=false){
 pendingBackup={incoming,encrypted};
 const summary=backupSummary(state,incoming);shownBackupSummary=JSON.stringify(summary);
 transferDialog(`${dialogHeader('پیش‌نمایش بازیابی','هیچ داده‌ای هنوز تغییر نکرده است.')}<form id="restore-preview-form"><div class="transfer-summary">${summary.filter(r=>r.total||r.changed).map(r=>`<div><strong>${e(r.label)}</strong><span>${fa(r.add)} تازه · ${fa(r.changed)} متفاوت</span></div>`).join('')||'<p>این فایل اطلاعات تازه‌ای ندارد.</p>'}</div><label for="restore-prefer">اگر شناسه یا تاریخ یکسان اما محتوا متفاوت بود</label><select id="restore-prefer" name="prefer"><option value="current">حفظ اطلاعات فعلی دستگاه</option><option value="file">ترجیح اطلاعات فایل</option></select><label class="checkbox-label"><input name="copySettings" type="checkbox"> تنظیمات فایل را هم وارد کن</label><p class="field-help">ادغام، موارد موجود را حذف نمی‌کند. تایمر دستگاه مقصد حفظ می‌شود. تایمر فعال فایل بازیابی نمی‌شود. ${encrypted?'فایل رمزدار روی همین دستگاه باز شد.':''}</p><p class="form-error" role="alert"></p><div class="dialog-footer">${button('انصراف','close-dialog','quiet')}<button type="submit" class="button primary">ادغام اطلاعات</button></div></form>`);
}

function applyRestore(form,data){
 if(!pendingBackup?.incoming)return;
 const incoming=pendingBackup.incoming;
 if(JSON.stringify(backupSummary(state,incoming))!==shownBackupSummary){showRestorePreview(incoming,pendingBackup.encrypted);toast('داده‌های فعلی تغییر کرده‌اند؛ پیش‌نمایش را دوباره بررسی کن.');return;}
 if(data.prefer==='file'&&!confirm('محتوای متفاوت فایل جایگزین موارد هم‌شناسه شود؟'))return;
 const previous=state;state=prepareRestore(state,incoming,data.prefer,form.elements.copySettings.checked);
 if(!persist()){state=previous;transferError(form,Error('ذخیره انجام نشد؛ دادهٔ قبلی حفظ شد.'));return;}
 pendingBackup=null;editor.close();render();toast('اطلاعات ادغام شد؛ هیچ مورد مستقل حذف نشد.');
}

function openDecryptForm(raw){
 pendingBackup={raw};
 transferDialog(`${dialogHeader('بازکردن پشتیبان رمزدار','عبارت عبوری را وارد کن که هنگام ساخت فایل انتخاب کرده‌ای.')}<form id="decrypt-backup-form"><label for="decrypt-password">عبارت عبور</label><input type="password" id="decrypt-password" name="password" autocomplete="off" minlength="10" maxlength="256" required><p class="form-error" role="alert"></p><div class="dialog-footer">${button('انصراف','close-dialog','quiet')}<button type="submit" class="button primary">بازکردن فایل</button></div></form>`);
}

async function openEncryptedBackup(form,data){
 const raw=pendingBackup?.raw;if(!raw)return;
 setTransferBusy(form,true);
 try{const decoded=await decryptBackup(raw,data.password);if(!editor.open||!form.isConnected)return;showRestorePreview(normalizeState(decoded,true),true);}catch(err){transferError(form,err);}finally{if(form.isConnected)setTransferBusy(form,false);}
}

function showCalendarRange(parsed,filename){
 pendingCalendar={parsed,filename};pendingCalendarPreview=null;
 const dates=parsed.events.map(x=>x.date).sort(),from=dates[0]||plannerDate(),to=dates.at(-1)||from;
 transferDialog(`${dialogHeader('ورود تقویم','رویدادها را قبل از تبدیل به کار بررسی کن.')}<form id="calendar-range-form"><p class="small-caption">${e(filename)} · ${fa(parsed.events.length)} رویداد قابل بررسی</p><div class="form-grid"><div><label for="ics-from">از تاریخ</label><input id="ics-from" name="from" type="date" value="${from}" required></div><div><label for="ics-to">تا تاریخ</label><input id="ics-to" name="to" type="date" value="${to}" required></div></div><div class="transfer-summary">${Object.entries(parsed.skipped).map(([k,n])=>`<div><span>${({recurring:'تکرار پیچیده',invalid:'زمان یا منطقهٔ نامعتبر',unsupported:'چندروزه یا خارج از ظرفیت مدل',cancelled:'لغوشده'})[k]}</span><strong>${fa(n)} کنار گذاشته شد</strong></div>`).join('')}</div><p class="field-help">تاریخ و ساعت به زمان محلی دستگاه تبدیل می‌شوند. رویداد تمام‌روز به کار بدون ساعت با تخمین ۳۰ دقیقه تبدیل می‌شود. موارد تکراری یا رویدادهای تغییرکرده با شناسهٔ یکسان دوباره وارد نمی‌شوند.</p><p class="form-error" role="alert"></p><div class="dialog-footer">${button('انصراف','close-dialog','quiet')}<button type="submit" class="button primary">پیش‌نمایش رویدادها</button></div></form>`);
}

async function reviewCalendar(form,data){
 if(!pendingCalendar||data.from>data.to){transferError(form,Error('بازهٔ تاریخ معتبر انتخاب کن.'));return;}
 setTransferBusy(form,true);
 try{
  const p=await calendarPreview(pendingCalendar.parsed,state.tasks,data.from,data.to);
  if(!editor.open||!form.isConnected)return;
  if(p.items.length>250){transferError(form,Error('بیش از ۲۵۰ رویداد در بازه است؛ تاریخ‌ها را محدودتر کن.'));return;}
  pendingCalendarPreview={items:p.items,from:data.from,to:data.to};
  transferDialog(`${dialogHeader('تأیید رویدادهای تقویم','فقط موارد انتخاب‌شده به برنامه اضافه می‌شوند.')}<form id="calendar-apply-form"><p class="small-caption">${fa(p.items.length)} تازه · ${fa(p.duplicates)} تکراری · ${fa(p.outside)} خارج از بازه</p><div class="carry-list">${p.items.map(ev=>`<label class="carry-item"><input type="checkbox" name="calendarItem" value="${e(ev.id)}" ${ev.allDay?'':'checked'}><span><strong>${e(ev.title.slice(0,180))}</strong><small>${dateLabel(ev.date)} · ${ev.allDay?'تمام‌روز؛ ۳۰ دقیقه تخمینی':e(ev.start)+' · '+durationLabel(ev.estimate)}</small></span></label>`).join('')||'<p>رویداد تازه‌ای در بازه نیست.</p>'}</div><p class="field-help">رویدادهای تمام‌روز از پیش انتخاب نشده‌اند. پس از ورود، تداخل و ظرفیت روز در برنامهٔ روز و هفته قابل بررسی است.</p><p class="form-error" role="alert"></p><div class="dialog-footer">${button('تغییر بازه','calendar-back','secondary small')}<button type="submit" class="button primary" ${p.items.length?'':'disabled'}>افزودن انتخاب‌ها</button></div></form>`);
 }catch(err){transferError(form,err);}finally{if(form.isConnected)setTransferBusy(form,false);}
}

function applyCalendar(form){
 if(!pendingCalendarPreview)return;
 const ids=new FormData(form).getAll('calendarItem');
 if(!ids.length){transferError(form,Error('حداقل یک رویداد انتخاب کن.'));return;}
 const result=importCalendarTasks(state,pendingCalendarPreview.items,ids),previous=state;
 state={...state,tasks:result.tasks};
 if(!persist()){state=previous;transferError(form,Error('ذخیره انجام نشد؛ دادهٔ قبلی محفوظ است.'));return;}
 pendingCalendar=null;pendingCalendarPreview=null;editor.close();render();toast(fa(result.created.length)+' رویداد اضافه شد؛ موارد تکراری کنار گذاشته شدند.');
}
function dialogHeader(title,sub=''){return `<div class="dialog-header"><div><span class="eyebrow">ONEBYONE / HADES</span><h2 id="dialog-title">${title}</h2>${sub?`<p>${sub}</p>`:''}</div><button class="icon-button" data-action="close-dialog" aria-label="${T('بستن','Close','Закрыть')}">${icon('close')}</button></div>`;}
let firstRunDraft;
function firstRunCard(){
 if(state.onboarded||state.tasks.length||state.habits.length)return '';
 return `<section class="onboarding"><span class="square-icon" aria-hidden="true">${icon('spark')}</span><div><strong>${T('آماده‌سازی روز اول','Set up your first day','Настройте свой первый день')}</strong><p>${T('زبان و وقت روزانه‌ات را انتخاب کن و یک کار بنویس.','Choose your language and daily capacity, then add a task.','Выберите язык и время на день, затем добавьте задачу.')}</p></div>${button(T('شروع','Get started','Начать'),'first-run-start','primary small')}${button(T('فعلاً رد کن','Skip for now','Пока пропустить'),'dismiss-onboarding','quiet small')}</section>`;
}
function firstRunStep(step){
 const draft=firstRunDraft;
 const t=(fa,en,ru)=>pick(draft.locale,fa,en,ru);
 const options=(items,selected)=>items.map(([value,label])=>`<option value="${value}" ${String(value)===String(selected)?'selected':''}>${e(label)}</option>`).join('');
 const name=t('آماده‌سازی روز اول','Set up your first day','Настройте свой первый день');
 const body=step===1?`
  <label for="first-run-language">${t('زبان','Language','Язык')}</label><select id="first-run-language" name="locale">${options([['fa','فارسی'],['en','English'],['ru','Русский']],draft.locale)}</select>
  <label for="first-run-week">${t('آغاز هفته','Week starts on','Начало недели')}</label><select id="first-run-week" name="weekStart">${options(Array.from({length:7},(_,i)=>[i,new Intl.DateTimeFormat(draft.locale,{weekday:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2026,0,4+i)))]),draft.weekStart)}</select>
  <label for="first-run-capacity">${t('ظرفیت روزانه (دقیقه)','Daily capacity (minutes)','Время на день (мин)')}</label><input id="first-run-capacity" type="number" name="capacity" min="0" max="1440" value="${draft.capacity}" required>
 `:`
  <label for="first-run-title">${t('اولین کار (اختیاری)','First task (optional)','Первая задача (необязательно)')}</label><input id="first-run-title" name="title" maxlength="180" value="${e(draft.title||'')}">
  <label class="checkbox-label"><input name="sample" type="checkbox" ${draft.sample?'checked':''}>${t('یک کار نمونهٔ قابل حذف اضافه کن','Add a sample task I can delete','Добавить пример задачи, который можно удалить')}</label>
 `;
 showDialog(dialogHeader(name)+`<form id="first-run-form" data-step="${step}" class="globe-form">${body}<p class="form-error" id="first-run-error" role="alert"></p><div class="dialog-footer">${step===2?button(t('برگشت','Back','Назад'),'first-run-back','secondary'):button(t('انصراف','Cancel','Отмена'),'close-dialog','quiet')}<button type="submit" class="button primary">${step===1?t('ادامه','Continue','Далее'):t('ذخیره و رفتن به امروز','Save and open Today','Сохранить и открыть день')}</button></div></form>`,true);
 editor.lang=draft.locale;
 editor.dir=draft.locale==='fa'?'rtl':'ltr';
}
function submitFirstRun(form,data){
 if(!firstRunDraft)return;
 if(form.dataset.step==='1'){
  Object.assign(firstRunDraft,{locale:preferences({locale:data.locale}).locale,weekStart:Number(data.weekStart),capacity:Number(data.capacity)});
  firstRunStep(2);
  return;
 }
 const draft={...firstRunDraft,...data,sample:form.elements.sample.checked};
 const submit=form.querySelector('button[type=submit]');
 submit.disabled=true;
 const fail=()=>{
  submit.disabled=false;
  form.querySelector('#first-run-error').textContent=T('ذخیره نشد. دوباره امتحان کن.','Could not save. Try again.','Не удалось сохранить. Повторите попытку.');
 };
 withTaskWrite(()=>{
  if(!form.isConnected||!editor.open)return;
  const previous=state,current=readCurrentTaskState(),date=plannerClock(current.settings).date;
  const sample=pick(draft.locale,'نمونه: سه کار فردا را بنویس','Sample: Write down three tasks for tomorrow','Пример: запишите три задачи на завтра');
  const tasks=[draft.title,draft.sample?sample:''].map(title=>cleanTask({title,date,estimate:preferences(current.settings).quickEstimate})).filter(Boolean);
  if(current.tasks.length+tasks.length>20000){fail();return;}
  state={...current,onboarded:true,settings:{...current.settings,locale:draft.locale,weekStart:draft.weekStart,capacity:draft.capacity},tasks:[...current.tasks,...tasks]};
  if(!persist()){state=previous;fail();return;}
  firstRunDraft=null;
  editor.close();
  selectedDate=date;
  render();
  document.querySelector('#quick-day-title')?.focus();
 },fail);
}
function taskEditor(id='',date=selectedDate,projectId=''){const t=state.tasks.find(x=>x.id===id)||{title:'',date,start:'',estimate:30,actual:0,priority:'normal',energy:'medium',urgent:false,next:'',trigger:'',project:'',projectId,steps:[],notes:''};showDialog(isWorld()?worldTaskForm(state,t,id,worldUI()):`${dialogHeader(id?'این قدم را روشن‌تر کن.':'یک قدم تازه.','کار کوچک و مشخص، شروع راحت‌تری دارد.')}<form id="task-form" data-id="${e(id)}"><label for="task-title">چه کاری می‌خواهی انجام بدهی؟</label><input id="task-title" name="title" value="${e(t.title)}" maxlength="180" placeholder="مثلاً: پیش‌نویس یک صفحه را بنویسم" required><details class="extra-fields task-start-details" ${t.next||t.trigger?'open':''}><summary>آماده‌کردن شروع (اختیاری) ${icon('plus')}</summary><label for="task-next">اولین قدم قابل‌انجام</label><input id="task-next" name="next" value="${e(t.next)}" maxlength="250" placeholder="مثلاً: فایل را باز کنم و تیترها را بنویسم"><div class="ifthen-form"><span>اگر</span><label class="sr-only" for="task-trigger">نشانهٔ شروع</label><input id="task-trigger" name="trigger" value="${e(t.trigger)}" maxlength="250" placeholder="مثلاً: چای صبحم تمام شد…"><span>آنگاه قدم اول را انجام می‌دهم.</span></div></details><div class="form-grid"><div><label for="task-date">تاریخ <small>خالی = صندوق کارها</small></label><input id="task-date" type="date" name="date" value="${e(t.date)}"></div><div><label for="task-start">ساعت شروع <small>اختیاری</small></label><input id="task-start" type="time" name="start" value="${e(t.start)}"></div><div><label for="task-estimate">زمان تخمینی (دقیقه)</label><input id="task-estimate" type="number" name="estimate" min="5" max="720" step="5" value="${t.estimate}" required></div></div><details class="extra-fields task-advanced" ${t.actual||t.priority!=='normal'||t.energy!=='medium'||t.urgent||t.project||t.projectId||t.notes?'open':''}><summary>جزئیات بیشتر (اختیاری) ${icon('plus')}</summary><div class="form-grid"><div><label for="task-actual">زمان واقعی (دقیقه)</label><input id="task-actual" type="number" name="actual" min="0" max="100000" step="1" value="${t.actual}" required></div><div><label for="task-priority">اهمیت</label><select id="task-priority" name="priority">${['important','normal','low'].map(p=>`<option value="${p}" ${t.priority===p?'selected':''}>${priorityLabel(p)}</option>`).join('')}</select></div><div><label for="task-energy">انرژی مورد نیاز</label><select id="task-energy" name="energy">${['high','medium','low'].map(p=>`<option value="${p}" ${t.energy===p?'selected':''}>${energyLabel(p)}</option>`).join('')}</select></div></div><label class="checkbox-label"><input name="urgent" type="checkbox" ${t.urgent?'checked':''}> این کار فوری است</label><div class="extra-fields"><p class="small-caption">پروژه و یادداشت</p>${projectPicker(state,t.projectId||'',{e})}<label for="task-project">نام پروژهٔ آزاد (اگر پروژه‌ای انتخاب نشده)</label><input id="task-project" name="project" value="${e(t.project)}" maxlength="60" placeholder="مثلاً: پروژهٔ شخصی"><label for="task-notes">یادداشت / قدم بعدی برای بازگشت</label><textarea id="task-notes" name="notes" rows="2" maxlength="1500">${e(t.notes)}</textarea></div></details>${stepFields(t)}<p id="task-form-error" class="form-error" role="alert"></p><button type="button" id="task-keep-draft" class="button secondary small" hidden>ذخیرهٔ نسخهٔ من برای موارد بالا</button><div class="dialog-footer">${id?button(icon('trash')+'حذف','delete-task','danger small',`data-id="${e(id)}"`):'<span></span>'}<div>${button('انصراف','close-dialog','quiet')}<button type="submit" class="button primary">${id?'ذخیرهٔ تغییرات':'ثبت این قدم'}</button></div></div></form>`,isWorld());if(id) {const form=editor.querySelector('#task-form');taskDrafts.set(form,{base:structuredClone(t),conflict:null});form.querySelector('#task-keep-draft').onclick=()=>{if(form.reportValidity())saveTaskForm(form,true);};}}
function stepFields(t){
 const steps=t.steps||[];
 return `<details class="extra-fields task-steps" ${steps.length?'open':''}><summary>تقسیم به قدم‌های کوچک ${steps.length?'('+fa(steps.filter(s=>s.done).length)+'/'+fa(steps.length)+')':''} ${icon('plus')}</summary><p class="field-help">قدم‌ها بخشی از همین کار هستند؛ زمان جداگانه به ظرفیت روز اضافه نمی‌کنند.</p>${steps.map(s=>`<div class="step-line"><label><input type="checkbox" name="stepDone" value="${e(s.id)}" ${s.done?'checked':''}><span>${e(s.title)}</span></label><label class="step-remove"><input type="checkbox" name="stepRemove" value="${e(s.id)}"> حذف</label></div>`).join('')}<label for="step-titles">قدم‌های تازه (هر خط یک قدم)</label><textarea id="step-titles" name="stepTitles" rows="3" maxlength="5000" placeholder="فایل را باز کنم&#10;طرح اولیه را بنویسم"></textarea></details>`;
}

function readCurrentTaskState() {
 const saved = localStorage.getItem(STORAGE_KEY);
 return saved ? normalizeState(JSON.parse(saved),true) : defaults();
}

function withTaskWrite(fn,onError) {
 // Prevent simultaneous editor, completion and deletion writes from racing.
 if (navigator.locks?.request) navigator.locks.request(STORAGE_KEY+'-task-edit',fn).catch(onError);
 else try { fn(); } catch { onError(); }
}

function saveTaskForm(form, keepDraft=false) {
 const error = form.querySelector('#task-form-error');
 const overwrite = form.querySelector('#task-keep-draft');
 const fd = new FormData(form);
 const data = Object.fromEntries(fd);
 const editing = taskDrafts.get(form);
 const perform = () => {
   if (!form.isConnected || !editor.open) return;
   let current;
   try {
     current = readCurrentTaskState();
   } catch {
     error.textContent = 'داده‌های تازهٔ مرورگر خوانده نشد. تغییراتت هنوز در همین پنجره است.';
     return;
   }
   const additions = String(data.stepTitles || '').split(/\r?\n/).map(s=>s.trim())
     .filter(Boolean).map(title=>({id:uid(),title,done:false}));
   const draft = cleanTask({...editing?.base,...data,urgent:fd.has('urgent')});
   if (!draft) { error.textContent = T("عنوان کار را بنویس.","Enter a task title.","Введите название задачи."); return; }
   let task = {...draft,steps:additions}, latest;
   if (form.dataset.id) {
     overwrite.hidden = true;
     latest = current.tasks.find(t=>t.id===form.dataset.id);
     if (!latest || !editing) {
       error.textContent = 'این کار دیگر در برنامه نیست. متن تغییراتت اینجا مانده تا اگر خواستی کپی‌اش کنی.';
       return;
     }
     const merged = mergeTaskEdit(editing.base,latest,draft,{
       done:fd.getAll('stepDone'),remove:fd.getAll('stepRemove'),additions
     });
     const fingerprint = JSON.stringify(merged.conflicts);
     if (merged.conflicts.length && (!keepDraft || editing.conflict!==fingerprint)) {
       editing.conflict = fingerprint;
       overwrite.hidden = false;
       error.textContent = 'این موارد در تب دیگری هم تغییر کرده‌اند: '+ [...new Set(merged.conflicts.map(c=>c[0]))].join('، ') +
         '. هنوز چیزی ذخیره نشده. می‌توانی متن را کپی کنی و نسخهٔ تازه را ببینی، یا برای همین موارد نسخهٔ خودت را انتخاب کنی.';
       return;
     }
     task = merged.task;
   }
   if (task.projectId && (!latest || task.projectId!==latest.projectId)) {
     const linked = current.projects.find(p=>p.id===task.projectId);
     if (!linked) { error.textContent = 'پروژه‌ای که انتخاب کردی دیگر در برنامه نیست. یک پروژهٔ دیگر انتخاب کن یا اتصال را بردار.'; return; }
     task.project = linked.title;
   }
   const invalid = scheduleError(task);
   if (invalid) { error.textContent = invalid; return; }
   const next = {...current,onboarded:true,tasks:editing
     ? current.tasks.map(t=>t.id===task.id ? task : t)
     : [...current.tasks,task]};
   const previous = state;
   state = next;
   if (!persist()) {
     state = previous;
     error.textContent = T("ذخیره انجام نشد. تغییراتت در همین پنجره مانده.","Saving failed. Your draft remains in this window.","Не удалось сохранить. Черновик остался в окне.");
     return;
   }
   editor.close();render();toast(editing?T("تغییرات ذخیره شد.","Changes saved.","Изменения сохранены."):T("یک قدم تازه ثبت شد.","Task added.","Задача добавлена."));
 };
 withTaskWrite(perform,()=>{
   error.textContent = 'ذخیره انجام نشد. تغییراتت هنوز اینجاست؛ دوباره امتحان کن.';
 });
}

function updateTaskStatus(id, remove=false) {
 withTaskWrite(()=>{
   const current=readCurrentTaskState(), task=current.tasks.find(t=>t.id===id);
   if(!task){toast(T("این کار دیگر در برنامه نیست.","This task no longer exists.","Этой задачи больше нет."));return;}
   if(remove) current.tasks=current.tasks.filter(t=>t.id!==id);
   else {task.done=!task.done;task.completedAt=task.done?new Date().toISOString():'';}
   const previous=state;
   state=current;
   if(!persist()){state=previous;return;}
   if(remove)editor.close();
   render();if(!remove)feedback(app,id,task.done?'done':'change',state.settings.motion!=='off');toast(remove?T("کار حذف شد.","Task deleted.","Задача удалена."):task.done?T("یک قدم انجام شد.","Task completed.","Задача выполнена."):T("کار به فهرست باز برگشت.","Task reopened.","Задача снова открыта."));
 },()=>toast('داده‌های تازهٔ مرورگر خوانده نشد و تغییری ذخیره نشد.'));
}

function savePrefs(form,data){
 const next=preferences({...state.settings,...data,showWellness:form.elements.showWellness.checked,systemTheme:form.elements.systemTheme.checked});
 withTaskWrite(()=>{const old=state,current=readCurrentTaskState();state={...current,settings:{...current.settings,...next}};if(!persist()){state=old;return;}if(selectedDate===plannerClock(old.settings).date)selectedDate=plannerDate();render();toast(T('شخصی‌سازی ذخیره شد.','Preferences saved.','Настройки сохранены.'));},()=>toast(T('تنظیمات ذخیره نشد.','Preferences could not be saved.','Не удалось сохранить настройки.')));
}

function changeLanguage(locale){
 if(!['fa','en','ru'].includes(locale))return;
 withTaskWrite(()=>{const prev=state,current=readCurrentTaskState();state={...current,settings:{...current.settings,locale}};if(!persist()){state=prev;return;}render();},()=>toast(T('زبان ذخیره نشد.','Language could not be saved.','Не удалось сохранить язык.')));
}

function saveBulkTasks(form,data){
 const error=form.querySelector('.form-error'),tasks=parseCapture(data.titles,Number(data.estimate),data.date||'');
 if(!tasks){error.textContent=T('۱ تا ۵۰ عنوان معتبر با حداکثر ۱۸۰ نویسه وارد کن.','Enter 1–50 valid titles, up to 180 characters each.','Введите 1–50 названий длиной до 180 символов.');return;}
 if(form.dataset.saving==='true')return;
 form.dataset.saving='true';const submit=form.querySelector('[type=submit]');submit.disabled=true;
 const unlock=()=>{if(form.isConnected){delete form.dataset.saving;submit.disabled=false;}};
 withTaskWrite(()=>{if(!form.isConnected||!editor.open)return;const current=readCurrentTaskState(),prev=state;if(current.tasks.length+tasks.length>20000){error.textContent=T('ظرفیت ذخیرهٔ کارها کافی نیست.','Task limit reached.','Достигнут лимит задач.');unlock();return;}state={...current,onboarded:true,tasks:[...current.tasks,...tasks]};if(!persist()){state=prev;unlock();return;}editor.close();render();toast(T('کارها ثبت شدند.','Tasks added.','Задачи добавлены.'));},()=>{unlock();toast(T('ثبت انجام نشد.','Could not add tasks.','Не удалось добавить задачи.'));});
}
function saveDayFocus(form){
 const ids=new FormData(form).getAll('focusTask'),date=form.dataset.date;
 withTaskWrite(()=>{
  if(!form.isConnected||!editor.open)return;
  const current=readCurrentTaskState(),next=setDailyFocus(current,date,ids);
  if(!next){form.querySelector('.form-error').textContent=T("تا سه کار از همین روز انتخاب کن؛ اگر کاری جابه‌جا شده، دوباره پنجره را باز کن.","Choose up to three tasks from this day; reopen if a task has moved.","Выберите до трёх задач этого дня; если задача перенесена, откройте окно снова.");return;}
  const prev=state;state=next;if(!persist()){state=prev;return;}
  editor.close();render();toast(T("کارهای اصلی این روز ذخیره شدند.","Daily priorities saved.","Главные задачи сохранены."));
 },()=>toast('انتخاب ذخیره نشد؛ دوباره تلاش کن.'));
}

function runQuickTask(id,action,minutes=0,form=null){
 withTaskWrite(()=>{
  if(!editor.open||(form&&!form.isConnected))return;
  const current=readCurrentTaskState(),result=quickTask(current,id,action,minutes);
  if(result.error){if(form)form.querySelector('.form-error').textContent=result.error;else toast(result.error);return;}
  if(action==='move'){
   const capacity=dailyMetrics(current,result.task.date);
   if(!confirm('کار به '+dateLabel(result.task.date)+' منتقل شود؟ ساعت قبلی پاک می‌شود.'+(capacity.remaining<result.task.estimate?' ظرفیت مقصد کافی نیست.':'')))return;
  }
  const prev=state;state=result.state;if(!persist()){state=prev;return;}
  editor.close();render();feedback(app,result.task.id,'change',state.settings.motion!=='off');
  toast(action==='log'?T("زمان واقعی کار ثبت شد.","Actual time logged.","Время записано."):action==='move'?T("کار به روز بعد منتقل شد.","Task moved to the next day.","Задача перенесена на следующий день."):T("نسخهٔ تازه در صندوق کارها ثبت شد.","Copy added to inbox.","Копия добавлена во входящие."));
 },()=>toast('تغییر ذخیره نشد؛ دوباره تلاش کن.'));
}
function editGoal(id=''){
 const g=state.goals.find(x=>x.id===id)||{id:'',title:'',why:'',outcome:'',horizon:'year',due:'',status:'active'};
 showDialog(goalForm(g,compassUI()));
}

function editProject(id='',goalId=''){
 const p=state.projects.find(x=>x.id===id)||{id:'',title:'',goalId,outcome:'',due:'',status:'active'};
 showDialog(projectForm(state,p,compassUI()));
}

function editRoutine(id=''){
 const r=state.routines.find(x=>x.id===id)||{id:'',title:'',startDate:plannerDate(),endDate:'',cadence:'weekly',start:'',estimate:30,projectId:'',project:'',next:'',active:true,through:''};
 showDialog(routineForm(state,r,compassUI()));
}

function refreshRoutines(days=7,notify=false){
 if(!state.routines.length){if(notify)toast('ابتدا یک کار تکرارشونده تعریف کن.');return false;}
 const result=materializeRoutines(state,plannerDate(),days);
 if(!result.changed){if(notify)toast('کارهای این بازه قبلاً بررسی شده‌اند.');return false;}
 const previous={tasks:state.tasks,routines:state.routines};
 state.tasks=result.tasks;state.routines=result.routines;
 if(!persist()){Object.assign(state,previous);return false;}
 if(notify)toast(fa(result.count)+' کار تکراری جدید ساخته شد.');return true;
}

function saveRoutineList(routines){
 const result=materializeRoutines({...state,routines},plannerDate(),7);
 const previous={tasks:state.tasks,routines:state.routines};
 state.tasks=result.tasks;state.routines=result.routines;
 if(!persist()){Object.assign(state,previous);return false;}
 return true;
}

function editSleep(date){
 if(!date||date>plannerDate())return;
 const s=state.sleep[date]||{minutes:0,quality:0,note:''},exists=!!state.sleep[date];
 showDialog(`${dialogHeader('خواب شب قبل',dateLabel(date))}<form id="sleep-form" data-date="${date}"><div class="form-grid"><div><label for="sleep-hours">ساعت</label><input id="sleep-hours" name="hours" type="number" min="0" max="24" value="${exists?Math.floor(s.minutes/60):''}" required></div><div><label for="sleep-minutes">دقیقه</label><input id="sleep-minutes" name="minutes" type="number" min="0" max="59" value="${exists?s.minutes%60:0}" required></div></div><label for="sleep-quality">کیفیت ذهنی (اختیاری)</label><select id="sleep-quality" name="quality"><option value="0">ثبت نشود</option>${[1,2,3,4,5].map(n=>`<option value="${n}" ${n===s.quality?'selected':''}>${fa(n)} از ۵</option>`).join('')}</select><label for="sleep-note">یادداشت خصوصی (اختیاری)</label><textarea id="sleep-note" name="note" rows="2" maxlength="500">${e(s.note)}</textarea><p class="field-help">این داده صرفاً گزارش شخصی است؛ برای تغییر برنامه تصمیم با خودت است.</p><p class="form-error" id="sleep-error" role="alert"></p><div class="dialog-footer">${exists?button('حذف ثبت','sleep-delete','danger small',`data-date="${date}"`):'<span></span>'}<button type="submit" class="button primary">ذخیره</button></div></form>`);
}
function habitEditor(id='',association=''){
 const h=state.habits.find(x=>x.id===id)||{id:'',title:'',cue:'',category:'',target:5,kind:'check',amountGoal:1,unit:'',dates:[],values:{},archived:false};
 showDialog(habitForm({...h,association:h.association||association},{dialogHeader,button,e,habitReminderLabel:notificationPlugin?T('ساعت یادآوری روزانه (اختیاری)','Daily reminder time (optional)','Время ежедневного напоминания (необязательно)'):null},state));
}
function saveRhythm(key,value){
 const previous=state[key];state[key]=value;
 if(persist())return true;
 state[key]=previous;return false;
}
function amountEditor(id,date){
 const h=state.habits.find(x=>x.id===id);
 if(!h||h.archived||h.kind!=='amount'||date>plannerDate())return;
 const status=habitStatus(h,date);
 showDialog(`${dialogHeader('ثبت مقدار',dateLabel(date))}<form id="habit-amount-form" data-id="${e(id)}" data-date="${date}"><label for="amount-value">${e(h.title)} · هدف ${fa(h.amountGoal)} ${e(h.unit)}</label><input id="amount-value" name="amount" type="number" min="0" max="1000000" step="0.01" value="${status.amount===null?'':status.amount}" placeholder="۰" required><p class="field-help">مقدار کل امروز را وارد کن، نه فقط افزایش جدید.</p><div class="dialog-footer">${status.recorded?button('پاک‌کردن ثبت روز','habit-amount-clear','danger small',`data-id="${e(id)}" data-date="${date}"`):'<span></span>'}<button class="button primary" type="submit">ثبت مقدار</button></div></form>`);
}
function bulkEditor(){
 showDialog(`${dialogHeader('چند عادت را یک‌جا اضافه کن','هر سطر یک عادت. نام‌های تکراری دوباره ساخته نمی‌شوند.')}<form id="habit-bulk-form"><label for="bulk-habits">فهرست عادت‌ها</label><textarea id="bulk-habits" name="titles" rows="7" maxlength="100000" placeholder="مطالعه&#10;پیاده‌روی&#10;تمرین زبان" required></textarea><label for="bulk-category">دستهٔ مشترک (اختیاری)</label><input id="bulk-category" name="category" maxlength="60"><label for="bulk-target">هدف هفتگی مشترک (روز)</label><input id="bulk-target" name="target" type="number" min="1" max="7" value="5" required><p class="field-help">نوع اولیه: انجام شد / نشد. می‌توانی هر عادت را جداگانه تنظیم کنی.</p><div class="dialog-footer">${button('انصراف','close-dialog','quiet')}<button type="submit" class="button primary">افزودن به عادت‌ها</button></div></form>`);
}
function moodEditor(date){
 if(date>plannerDate()||!state.moods[date])return;
 showDialog(moodForm(date,state.moods[date],{dialogHeader,e,button,dateLabel}));
}

function capacityEditor(date=selectedDate){if(isWorld()){showDialog(worldCapacityForm(state,date,worldUI()),true);return;}showDialog(`${dialogHeader('برای این روز چقدر جا داری؟',dateLabel(date))}<form id="capacity-form" data-date="${date}"><label for="day-minutes">زمان در دسترس (دقیقه)</label><input id="day-minutes" name="minutes" type="number" min="0" max="1440" value="${state.dailyCapacity[date]??state.settings.capacity}" required><p class="field-help">با حاشیهٔ آزاد ${fa(state.settings.buffer)}٪، فقط باقیِ این زمان برنامه‌ریزی می‌شود. برای روز آزاد یا تعطیل، صفر بگذار.</p><div class="dialog-footer">${button('پیش‌فرض روزانه','reset-capacity','quiet small',`data-date="${date}"`)}<button class="button primary" type="submit">ذخیرهٔ ظرفیت</button></div></form>`);}
function carryEditor(){
 carrySource=selectedDate;
 const candidates=carryCandidates(state,carrySource),destination=carrySource<plannerDate()?plannerDate():shiftDate(carrySource,1);
 if(!candidates.length){toast('کار بازی برای انتقال وجود ندارد. کار متصل به تایمر نیز ثابت می‌ماند.');return;}
 showDialog(carryForm(candidates,destination,{dialogHeader,button,e,durationLabel}));refreshCarry();
}
function carrySelection(){
 const form=document.querySelector('#carry-form');if(!form)return null;
 const data=new FormData(form),destination=String(data.get('destination')||''),ids=data.getAll('task');
 return {destination,ids,preview:carryPreview(state,carrySource,destination,ids)};
}
function refreshCarry(){
 const s=carrySelection();if(!s)return;
 const p=s.preview,target=document.querySelector('#carry-preview'),submit=document.querySelector('#carry-submit');
 submit.disabled=!p.valid||!p.tasks.length||s.destination<plannerDate();
 target.textContent=!p.valid||s.destination<plannerDate()?'تاریخ مقصد باید بعد از این روز و امروز یا بعد از امروز باشد.':p.tasks.length?fa(p.tasks.length)+' کار، '+durationLabel(p.minutes)+'؛ برنامهٔ مقصد پس از انتقال: '+durationLabel(p.planned+p.minutes)+' از '+durationLabel(p.capacity)+' ظرفیت.'+(p.remaining<0?' هشدار: '+durationLabel(-p.remaining)+' بیش از ظرفیت.':' '+durationLabel(p.remaining)+' ظرفیت باقی می‌ماند.'):'هیچ کاری انتخاب نشده است.';
 target.classList.toggle('warning-text',p.valid&&p.remaining<0);
}
function makeTimer(mode='focus',taskId=''){const total=(mode==='focus'?state.settings.focusMinutes:state.settings.breakMinutes)*60;return {id:uid(),mode,total,remaining:total,deadline:null,taskId,startedAt:new Date().toISOString()};}
function download(content,filename,type){const blob=new Blob([content],{type});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
let settlingFocusTimer=false;
function settleFocusTimer(id,expired){
 if(settlingFocusTimer)return;
 settlingFocusTimer=true;
 withTaskWrite(()=>{
  try{
   const current=readCurrentTaskState(),timer=current.timer,now=Date.now();
   if(timer?.id!==id||(expired&&(!timer.deadline||timerRemaining(timer,now)>0))){
    state=current;
    render();
    return;
   }
   const previous=state;
   state=finishTimer(current,now);
   if(!persist()){state=previous;return;}
   render();
   if(!expired)toast(T('زمان سپری‌شدهٔ نوبت ثبت شد. خود کار را جداگانه تکمیل کن.','Elapsed time recorded. Complete the task separately.','Время записано. Завершите задачу отдельно.'));
   else if(timer.mode==='focus')toast(T('این نوبت ثبت شد. وقت یک استراحت کوتاه است.','Session logged. Time for a short break.','Сессия записана. Время для перерыва.'));
   else toast(T('زمان استراحت تمام شد. برای قدم بعدی آماده‌ای؟','Break finished. Ready for the next step?','Перерыв окончен. Готовы к следующему шагу?'));
  }finally{settlingFocusTimer=false;}
 },()=>{
  settlingFocusTimer=false;
  toast(T('ثبت نوبت ممکن نشد.','Could not save the session.','Не удалось сохранить сессию.'));
 });
}
function updateTimerUI(){const t=state.timer;const seconds=t?timerRemaining(t):state.settings.focusMinutes*60;const value=`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;const display=document.querySelector('#timer-value');if(display)display.textContent=value;document.querySelectorAll('[data-timer-mini]').forEach(el=>el.textContent=value);const face=document.querySelector('.timer-face');if(face)face.style.setProperty('--progress',`${t?(1-seconds/t.total)*100:0}%`);const status=document.querySelector('#timer-state');if(status)status.textContent=t?.deadline?(t.mode==='focus'?T('یک کار، همین حالا.','Focusing.','Фокус.'):T('کمی از صفحه فاصله بگیر.','Take a short break.','Сделайте перерыв.')):t?T('مکث؛ هر وقت آماده بودی.','Paused.','Пауза.'):T('آماده برای شروع','Ready to start','Готово к началу');if(t?.deadline&&seconds===0)settleFocusTimer(t.id,true);}

function setMobileDrawer(open,{restoreFocus=false}={}){
 const trigger=document.querySelector('.mobile-menu');
 document.body.classList.toggle('menu-open',open);
 trigger?.setAttribute('aria-expanded',String(open));
 if(open){
  const drawer=document.querySelector('#planner-drawer');
  (drawer?.querySelector('[aria-current="page"]')||drawer?.querySelector('a'))?.focus();
 }else if(restoreFocus)trigger?.focus();
}
document.addEventListener('click',event=>{if(document.body.classList.contains('menu-open')&&!event.target.closest('.sidebar,[data-action="menu"]'))setMobileDrawer(false,{restoreFocus:true});if(event.target.closest('.skip-link')){event.preventDefault();document.querySelector('#main')?.focus();document.querySelector('#main')?.scrollIntoView();return;}const el=event.target.closest('[data-action]');if(!el)return;const a=el.dataset.action,id=el.dataset.id;if(a.startsWith('account-')){void account.action(a,id);return;}switch(a){
  case 'home-tools':event.preventDefault();document.querySelector('#tools')?.scrollIntoView({behavior:'smooth'});break;
  case 'theme':state.settings.theme=effectiveTheme()==='dark'?'light':'dark';state.settings.systemTheme=false;persist();render();break;
  case 'menu':setMobileDrawer(!document.body.classList.contains('menu-open'),{restoreFocus:true});break;
  case 'close-dialog':editor.close();break;
  case 'unified-search':openUnifiedSearch();break;
  case 'unified-select':{const kind=el.dataset.kind;editor.close();if(kind==='task'&&state.tasks.some(t=>t.id===id))taskEditor(id);else if(kind==='habit'&&state.habits.some(h=>h.id===id))habitEditor(id);else if(kind==='goal'&&state.goals.some(g=>g.id===id))editGoal(id);else if(kind==='project'&&state.projects.some(p=>p.id===id))editProject(id);else if(kind==='routine'&&state.routines.some(r=>r.id===id))editRoutine(id);else if(kind==='route'&&Object.prototype.hasOwnProperty.call(routes,id)){if(route()===id)render();else navigate(id);}break;}
  case 'bulk-task-open':showDialog(bulkCaptureForm(state,route()==='inbox'?'':selectedDate,worldUI()),isWorld());break;
  case 'world-month-prev':case 'world-month-next':{const m=gregorianMonth(selectedDate,state.settings.weekStart);if(m){selectedDate=a==='world-month-prev'?m.previous:m.next;render();}break;}
  case 'add-task':taskEditor('',route()==='inbox'?'':selectedDate);break;
  case 'add-inbox':taskEditor('','');break;
  case 'add-on-day':taskEditor('',el.dataset.date);break;
  case 'edit-task':taskEditor(id);break;
  case 'day-focus-edit':showDialog(isWorld()?worldFocusForm(state,selectedDate,worldUI()):focusForm(state,selectedDate,compassUI()),isWorld());break;
  case 'quick-task-open':{const t=state.tasks.find(t=>t.id===id);if(t)showDialog(isWorld()?worldQuickForm(state,t,worldUI()):quickTaskForm(state,t,compassUI()),isWorld());break;}
  case 'quick-task-move':runQuickTask(id,'move');break;
  case 'quick-task-duplicate':runQuickTask(id,'duplicate');break;
  case 'toggle-task':updateTaskStatus(id);break;
  case 'delete-task':if(confirm(T("این کار حذف شود؟","Delete this task?","Удалить эту задачу?")))updateTaskStatus(id,true);break;
  case 'move-today':{const t=state.tasks.find(t=>t.id===id);if(t){t.date=plannerDate();t.start='';persist();render();toast('کار به امروز منتقل شد؛ ساعت قبلی پاک شد.');}break;}
  case 'unschedule':{const t=state.tasks.find(t=>t.id===id);if(t){t.date='';t.start='';persist();render();}break;}
  case 'previous-date':selectedDate=shiftDate(selectedDate,-Number(el.dataset.step||1));render();break;
  case 'next-date':selectedDate=shiftDate(selectedDate,Number(el.dataset.step||1));render();break;
  case 'go-today':selectedDate=plannerDate();render();break;
  case 'open-day':selectedDate=el.dataset.date;navigate('today');break;
  case 'pick-date':if(isWorld()){showDialog(worldDateForm(state,selectedDate,worldUI()),true);break;}showDialog(`${dialogHeader('به کدام روز برویم؟')}<form id="date-form"><label for="jump-date">تاریخ</label><input id="jump-date" name="date" type="date" value="${selectedDate}" required><p class="field-help">تاریخ را با تقویم شمسی انتخاب کن یا مستقیماً به شکل سال/ماه/روز بنویس. ورود میلادی هم در دسترس است.</p><div class="dialog-footer"><button class="button primary" type="submit">رفتن به تاریخ</button></div></form>`);break;
  case 'first-run-start':firstRunDraft={locale:state.settings.locale,weekStart:state.settings.weekStart,capacity:state.settings.capacity};firstRunStep(1);break;
  case 'first-run-back':{const data=new FormData(el.form||el.closest('form'));firstRunDraft.title=data.get('title');firstRunDraft.sample=data.has('sample');firstRunStep(1);break;}
  case 'dismiss-onboarding':state.onboarded=true;persist();render();break;
  case 'task-filter':taskFilter=el.dataset.value;render();break;
  case 'day-capacity':capacityEditor(el.dataset.date||selectedDate);break;
  case 'reset-capacity':delete state.dailyCapacity[el.dataset.date];persist();editor.close();render();break;
  case 'guide-option':{const key=el.dataset.key,value=key==='minutes'?Number(el.dataset.value):el.dataset.value;if((key==='minutes'&&[15,30,60,90].includes(value))||(key==='energy'&&['any','low','medium','high'].includes(value))){guideOptions={...guideOptions,[key]:value};render();}break;}
  case 'guide-focus':{const g=nextTask(state,guideOptions);if(selectedDate!==plannerDate()||g.kind!=='suggestion'||g.task.id!==id||g.minutes!==Number(el.dataset.minutes)){render();toast('شرایط تغییر کرد؛ پیشنهاد تازه را بررسی کن.');break;}state.timer=makeTimer('focus',id);state.timer.total=g.minutes*60;state.timer.remaining=state.timer.total;state.timer.deadline=Date.now()+state.timer.total*1000;persist();navigate('focus');break;}
  case 'carry-open':carryEditor();break;
  case 'draft-option':{const key=el.dataset.value;if(['overdue','balance','calibrate'].includes(key)){draftOptions={...draftOptions,[key]:!draftOptions[key]};render();}break;}
  case 'draft-gap':{const n=Number(el.dataset.value);if([0,5,10,15].includes(n)){draftOptions={...draftOptions,gap:n};render();}break;}
  case 'draft-apply':{const fresh=weekDraft(state,selectedDate,draftOptions);if(!shownDraft||draftSignature(shownDraft)!==draftSignature(fresh)){render();toast('پیشنهاد تغییر کرد؛ قبل از اعمال دوباره آن را بررسی کن.');break;}if(!fresh.placements.length)break;state.tasks=applyDraft(state,fresh);lastAppliedDraft=fresh;persist();render();toast('پیشنهاد هفته اعمال شد. امکان بازگردانی تا پایان این نشست وجود دارد.');break;}
  case 'draft-undo':{if(!lastAppliedDraft)break;const result=undoDraft(state,lastAppliedDraft);state.tasks=result.tasks;lastAppliedDraft=null;persist();render();toast(fa(result.restored)+' کار بازگردانده شد؛ کارهای تکمیل‌شده یا تغییرکرده دست‌نخورده ماندند.');break;}
  case 'week-card':void openWeekCard();break;
  case 'rescue-focus':{
    const task=state.tasks.find(t=>t.id===state.lastRescue?.firstId && !t.done && t.date===plannerDate());
    if(!task)break;
    if(state.timer){navigate('focus');toast(T('نوبت تمرکز قبلی هنوز باز است.','Your previous focus session is still open.','Предыдущий сеанс фокуса ещё открыт.'));break;}
    const timer=makeTimer('focus',task.id);
    timer.total=timer.remaining=Math.min(timer.total,task.estimate*60);
    timer.deadline=Date.now()+timer.remaining*1000;
    state.timer=timer;persist();navigate('focus');break;
  }
  case 'rescue-undo':{
    if(!state.lastRescue)break;
    const skipped=undoRescue(state);const saved=persist();render();
    if(saved)toast(skipped?T('بازچینی برگشت؛ کارهایی که بعداً ویرایش کردی حفظ شدند.','Plan restored. Later edits were kept.','План восстановлен. Последующие правки сохранены.'):T('بازچینی برگشت.','Plan restored.','План восстановлен.'));break;
  }
  case 'rescue':startRescue();break;
  case 'auto-schedule':{const result=autoSchedule(state,selectedDate);state.tasks=result.tasks;persist();render();toast(result.count?`${fa(result.count)} کار در زمان‌های خالی قرار گرفت.${result.skipped.length?` برای ${fa(result.skipped.length)} کار جا نبود؛ بدون ساعت باقی ماند.`:''}`:'بازهٔ کافی یا کارِ بدون ساعت پیدا نشد. ظرفیت و بازهٔ کاری را بررسی کن.');break;}
  case 'focus-task':if(state.timer){navigate('focus');toast('یک نوبت از قبل باز است. برای تغییر کار، اول آن را تمام کن.');}else{state.timer=makeTimer('focus',id);persist();navigate('focus');}break;
  case 'toggle-timer':{if(!state.timer)state.timer=makeTimer('focus',document.querySelector('#focus-task')?.value||'');const t=state.timer;if(t.deadline){t.remaining=timerRemaining(t);t.deadline=null;}else{t.taskId=document.querySelector('#focus-task')?.value||t.taskId;t.deadline=Date.now()+t.remaining*1000;}persist();render();break;}
  case 'finish-timer':if(state.timer)settleFocusTimer(state.timer.id,false);break;
  case 'reset-timer':if(!state.timer||confirm(T("تایمر بدون ثبت زمانِ این نوبت از نو شروع شود؟","Reset without recording this session?","Сбросить таймер без записи сессии?"))){const mode=state.timer?.mode||'focus',task=state.timer?.taskId||'';state.timer=makeTimer(mode,task);persist();render();}break;
  case 'timer-mode':if(state.timer&&state.timer.total!==timerRemaining(state.timer)&&!confirm(T("نوبت فعلی بدون ثبت زمان کنار گذاشته شود؟","Discard this session without logging time?","Сбросить сессию без записи времени?")))break;state.timer=makeTimer(el.dataset.value);persist();render();break;
  case 'duration':if(state.timer?.deadline){toast(T("برای تغییر مدت، ابتدا نوبت را مکث یا تمام کن.","Pause or finish the session first.","Сначала приостановите или завершите сессию."));break;}if(state.timer&&timerRemaining(state.timer)<state.timer.total&&!confirm('تغییر مدت، زمان نوبت مکث‌شده را از نو شروع می‌کند. ادامه می‌دهی؟'))break;state.settings.focusMinutes=Number(el.dataset.value);if(state.timer)state.timer=makeTimer(state.timer.mode,state.timer.taskId);persist();render();break;
  case 'custom-duration':showDialog(`${dialogHeader('زمان تمرکزِ خودت.')}<form id="duration-form"><label for="custom-minutes">دقیقه</label><input id="custom-minutes" type="number" name="minutes" min="1" max="180" value="${state.settings.focusMinutes}" required><p class="field-help">تغییر مدت، از نوبت بعد اعمال می‌شود.</p><div class="dialog-footer"><button class="button primary" type="submit">ذخیرهٔ مدت</button></div></form>`);break;
  case 'add-habit':habitEditor();break;
  case 'linked-habit-new':habitEditor('',el.dataset.association||'');break;
  case 'linked-habit-filter':habitOptions={query:'',archived:false,page:0,association:el.dataset.association};if(route()==='habits')render();else navigate('habits');break;
  case 'linked-habit-clear':habitOptions={query:'',archived:false,page:0};render();break;
  case 'edit-habit':habitEditor(id);break;
  case 'goal-new':editGoal();break;
  case 'goal-edit':editGoal(id);break;
  case 'project-new':editProject('',el.dataset.goal||'');break;
  case 'project-edit':editProject(id);break;
  case 'project-task':if(state.projects.some(p=>p.id===id&&p.status==='active'))taskEditor('',plannerDate(),id);break;
  case 'routine-new':editRoutine();break;
  case 'routine-edit':editRoutine(id);break;
  case 'routine-toggle':{const r=state.routines.find(x=>x.id===id);if(r&&saveRoutineList(state.routines.map(x=>x.id===id?{...x,active:!x.active}:x)))render();break;}
  case 'routine-generate':if(refreshRoutines(30,true))render();break;
  case 'calendar-mode':if(['month','year'].includes(el.dataset.value)){calendarMode=el.dataset.value;render();}break;
  case 'calendar-open-month':selectedDate=el.dataset.date;calendarMode='month';render();break;
  case 'calendar-year-prev':
  case 'calendar-year-next':{const p=persianParts(selectedDate),year=p.year+(a==='calendar-year-prev'?-1:1),d=fromPersian(year,p.month,1);if(d){selectedDate=d;render();}break;}
  case 'month-prev':selectedDate=persianMonth(selectedDate,state.settings.weekStart).previous;render();break;
  case 'month-next':selectedDate=persianMonth(selectedDate,state.settings.weekStart).next;render();break;
  case 'report-range':{const n=Number(el.dataset.value);if([7,30,90,365].includes(n)){reportRange=n;render();}break;}
  case 'sleep-edit':editSleep(el.dataset.date);break;
  case 'sleep-delete':{const d=el.dataset.date;if(state.sleep[d]&&confirm('ثبت خواب این روز حذف شود؟')){const log={...state.sleep};delete log[d];if(saveRhythm('sleep',log)){editor.close();render();}}break;}
  case 'rhythm-log':{const h=state.habits.find(x=>x.id===id),d=el.dataset.date;if(!h||h.archived||d>plannerDate())break;if(h.kind==='amount'){amountEditor(id,d);break;}const updated=logHabit(h,d,undefined,plannerDate());if(updated&&saveRhythm('habits',state.habits.map(x=>x.id===id?updated:x)))render();break;}
  case 'habit-bulk':bulkEditor();break;
  case 'habit-filter':habitOptions={...habitOptions,association:'',archived:el.dataset.value==='true',page:0};render();break;
  case 'habit-page':habitOptions={...habitOptions,page:habitOptions.page+Number(el.dataset.value)};render();break;
  case 'habit-archive':{const h=state.habits.find(x=>x.id===id);if(h&&saveRhythm('habits',state.habits.map(x=>x.id===id?{...x,archived:!x.archived}:x))){editor.close();render();toast(h.archived?'عادت دوباره فعال شد.':'عادت آرشیو شد؛ سوابق محفوظ‌اند.');}break;}
  case 'habit-amount-clear':{const h=state.habits.find(x=>x.id===id),updated=logHabit(h,el.dataset.date,null,plannerDate());if(updated&&saveRhythm('habits',state.habits.map(x=>x.id===id?updated:x))){editor.close();render();}break;}
  case 'habit-export':download(exportHabitCSV(state.habits),'OneByOne-Habits.csv','text/csv;charset=utf-8');break;
  case 'mood-score':{const d=el.dataset.date,log=recordMood(state.moods,d,{score:Number(el.dataset.value)},plannerDate());if(log&&saveRhythm('moods',log)){render();toast('حال‌وهوا ثبت شد؛ جزئیات اختیاری است.');}break;}
  case 'mood-edit':moodEditor(el.dataset.date);break;
  case 'mood-open-day':selectedDate=el.dataset.date;render();break;
  case 'mood-delete':{const d=el.dataset.date;if(state.moods[d]&&confirm('فقط ثبت حال‌وهوای این روز حذف شود؟')){const log={...state.moods};delete log[d];if(saveRhythm('moods',log)){editor.close();render();}}break;}
  case 'mood-export':download(exportMoodCSV(state.moods),'OneByOne-Private-Mood.csv','text/csv;charset=utf-8');break;
  case 'delete-habit':if(state.habits.some(h=>h.id===id&&h.archived)&&confirm('این عادت و تاریخچهٔ آن برای همیشه حذف شود؟')){if(saveRhythm('habits',state.habits.filter(h=>h.id!==id))){editor.close();render();}}break;
  case 'export-md':download(exportMarkdown(state,selectedDate),`OneByOne-${selectedDate}.md`,'text/markdown;charset=utf-8');toast('برنامه و عادت‌های روز دریافت شد؛ یادداشت‌های حال‌وهوا و خواب شامل آن نیستند.');break;
  case 'export-week':download(exportMarkdown(state,selectedDate,true),`OneByOne-Week-${weekStart(selectedDate,state.settings.weekStart)}.md`,'text/markdown;charset=utf-8');toast('برنامه، عادت‌ها و مرور هفته دریافت شد؛ یادداشت‌های حال‌وهوا و خواب شامل آن نیستند.');break;
  case 'export-csv':download(exportCSV(state.tasks),'OneByOne-Tasks.csv','text/csv;charset=utf-8');break;
  case 'export-ics':{const ts=state.tasks.filter(t=>t.date&&t.start&&!t.done);if(!ts.length){toast('برای خروجی تقویم، ابتدا به یک کارِ باز تاریخ و ساعت بده.');break;}download(exportICS(ts),'OneByOne-Calendar.ics','text/calendar;charset=utf-8');toast('تقویم دریافت شد. زمان‌ها مطابق ساعت محلی برنامه وارد می‌شوند.');break;}
  case 'backup':download(JSON.stringify({...state,exportedAt:new Date().toISOString()},null,2),`OneByOne-Backup-${plannerDate()}.json`,'application/json');break;
  case 'import':document.querySelector('#import-file').click();break;
  case 'backup-encrypted':openProtectedBackup();break;
  case 'toggle-task-reminders':void toggleTaskReminders();break;
  case 'calendar-import':document.querySelector('#calendar-file').click();break;
  case 'calendar-back':if(pendingCalendar)showCalendarRange(pendingCalendar.parsed,pendingCalendar.filename);break;
  case 'print':printPlan();break;
  case 'clear-data':if(confirm('همهٔ کارها، هدف‌ها، پروژه‌ها، قالب‌های تکرار، خواب، عادت‌ها، حال‌وهوا، یادداشت‌ها و زمان‌های این برنامه روی همین دستگاه پاک شوند؟ این کار قابل بازگشت نیست؛ پشتیبان گرفته‌ای؟')){state=defaults();persist();navigate('today');render();toast('برنامه برای یک شروع تازه آماده است.');}break;
  case 'install':if(deferredInstall){deferredInstall.prompt();deferredInstall=null;}else toast('از منوی مرورگر، افزودن به صفحهٔ اصلی را انتخاب کن.');break;
}});

document.addEventListener('submit',event=>{const f=event.target;if(!(f instanceof HTMLFormElement))return;event.preventDefault();const data=Object.fromEntries(new FormData(f));if(f.id==='account-auth-form'){void account.submit(data);return;}switch(f.id){
  case 'encrypted-backup-form':void saveProtectedBackup(f,data);break;
  case 'decrypt-backup-form':void openEncryptedBackup(f,data);break;
  case 'restore-preview-form':applyRestore(f,data);break;
  case 'calendar-range-form':void reviewCalendar(f,data);break;
  case 'calendar-apply-form':applyCalendar(f);break;
  case 'first-run-form':submitFirstRun(f,data);break;
  case 'preferences-form':savePrefs(f,data);break;
  case 'bulk-task-form':saveBulkTasks(f,data);break;
  case 'day-focus-form':saveDayFocus(f);break;
  case 'quick-time-form':runQuickTask(f.dataset.id,'log',Number(data.minutes),f);break;
  case 'rescue-budget':{
    const clock=plannerClock(state.settings);
    rescue={date:clock.date,now:Math.floor(clock.minute),budget:Number(data.minutes),choices:Object.create(null)};
    rescuePreview();break;
  }
  case 'rescue-apply':{
    const {changes}=rescuePlan(state.tasks,rescue.date,rescue.now,rescue.budget,rescue.choices);
    if(changes.some(row=>row.invalid))return;
    applyRescue(state,changes,rescue.date,shiftDate(rescue.date,1));
    const saved=persist();editor.close();render();if(saved)toast(T('برنامهٔ تازه اعمال شد.','New plan applied.','Новый план применён.'));break;
  }
  case 'task-form':saveTaskForm(f);break;
  case 'quick-day-form':{if(f.dataset.saving==='true')break;const date=selectedDate,estimate=[15,30,45,60,90].includes(Number(data.estimate))?Number(data.estimate):preferences(state.settings).quickEstimate;const t=cleanTask({title:data.title,date,estimate,id:uid()});if(!t)break;f.dataset.saving='true';const fields=[...f.elements];fields.forEach(el=>el.disabled=true);const unlock=()=>{if(f.isConnected){delete f.dataset.saving;fields.forEach(el=>el.disabled=false);}};withTaskWrite(()=>{if(!f.isConnected)return;const prev=state,current=readCurrentTaskState();state={...current,onboarded:true,tasks:[...current.tasks,t]};if(!persist()){state=prev;unlock();return;}render();feedback(app,t.id,'change',state.settings.motion!=='off');document.querySelector('#quick-day-title')?.focus();toast('کار با برآورد '+fa(estimate)+' دقیقه ثبت شد.');},()=>{unlock();toast(T("کار ذخیره نشد.","Could not save task.","Не удалось сохранить задачу."));});break;}
  case 'carry-form':{const s=carrySelection();if(!s||!s.preview.valid||!s.preview.tasks.length||s.destination<plannerDate())break;if(s.preview.remaining<0&&!confirm('برنامهٔ مقصد بیش از ظرفیت می‌شود. با این حال منتقل شود؟'))break;const result=carryApply(state,carrySource,s.destination,s.ids);state.tasks=result.tasks;persist();editor.close();render();toast(fa(result.count)+' کار منتقل شد؛ ساعت قبلی حذف شد.');break;}
  case 'capture-form':{const t=cleanTask({title:data.title,date:'',estimate:preferences(state.settings).quickEstimate,id:uid()});if(t){state.tasks.push(t);persist();render();document.querySelector('#capture-title')?.focus();toast(T("فکرت ثبت شد.","Added to inbox.","Добавлено во входящие."));}break;}
  case 'unified-search-form':{document.querySelector('#unified-results')?.querySelector('button')?.focus();break;}
  case 'goal-form':{const old=state.goals.find(x=>x.id===f.dataset.id);if(f.dataset.id&&!old)break;const g=cleanGoal({...old,...data,id:old?.id||uid()});if(!g)break;if(saveRhythm('goals',old?state.goals.map(x=>x.id===g.id?g:x):[...state.goals,g])){editor.close();render();toast('هدف ذخیره شد.');}break;}
  case 'project-form':{const old=state.projects.find(x=>x.id===f.dataset.id);if(f.dataset.id&&!old)break;const p=cleanProject({...old,...data,id:old?.id||uid()});if(!p)break;if(saveRhythm('projects',old?state.projects.map(x=>x.id===p.id?p:x):[...state.projects,p])){editor.close();render();toast('پروژه ذخیره شد.');}break;}
  case 'routine-form':{const old=state.routines.find(x=>x.id===f.dataset.id);if(f.dataset.id&&!old)break;const err=document.querySelector('#routine-error');if(data.endDate&&data.endDate<data.startDate){err.textContent='پایان نباید قبل از شروع باشد.';break;}if(data.start&&timeToMinutes(data.start)+Number(data.estimate)>1440){err.textContent='این بازه از پایان روز عبور می‌کند.';break;}const p=state.projects.find(x=>x.id===data.projectId),r=cleanRoutine({...old,...data,project:p?.title||'',id:old?.id||uid()});if(!r)break;if(saveRoutineList(old?state.routines.map(x=>x.id===r.id?r:x):[...state.routines,r])){editor.close();render();toast('قالب ذخیره و کارهای هفت روز آینده بررسی شدند.');}break;}
  case 'cost-form':costOptions={minutes:Math.max(0,Math.min(1440,Number(data.minutes)||0)),days:Math.max(1,Math.min(7,Number(data.days)||1))};render();break;
  case 'sleep-form':{const d=f.dataset.date,minutes=Number(data.hours)*60+Number(data.minutes),item=cleanSleep({minutes,quality:Number(data.quality),note:data.note});if(!item||d>plannerDate()){document.querySelector('#sleep-error').textContent='مدت خواب باید بین صفر و ۲۴ ساعت باشد.';break;}if(saveRhythm('sleep',{...state.sleep,[d]:item})){editor.close();render();toast('ثبت خواب ذخیره شد.');}break;}
  case 'habit-form':{const old=state.habits.find(h=>h.id===f.dataset.id);if(f.dataset.id&&!old)break;const h=cleanHabit({...old,...data,target:Number(data.target),amountGoal:Number(data.amountGoal),kind:old&&(old.dates.length||Object.keys(old.values||{}).length)?old.kind:data.kind||old?.kind||'check',id:old?.id||uid()});if(!h)break;if(saveRhythm('habits',old?state.habits.map(x=>x.id===h.id?h:x):[...state.habits,h])){habitOptions={query:'',archived:h.archived,page:0};editor.close();render();}break;}
  case 'habit-search-form':habitOptions={...habitOptions,query:String(data.query||''),page:0};render();document.querySelector('#habit-query')?.focus();break;
  case 'habit-bulk-form':{const r=bulkHabits(data.titles,state.habits,data.category,Number(data.target));if(!r.added.length){toast('عادت تازه‌ای پیدا نشد؛ نام‌های تکراری رد شدند.');break;}if(saveRhythm('habits',[...state.habits,...r.added])){habitOptions={query:'',archived:false,page:0};editor.close();render();toast(fa(r.added.length)+' عادت اضافه شد'+(r.skipped?'؛ '+fa(r.skipped)+' تکراری رد شد.':'.'));}break;}
  case 'habit-amount-form':{const h=state.habits.find(x=>x.id===f.dataset.id),updated=logHabit(h,f.dataset.date,Number(data.amount),plannerDate());if(updated&&saveRhythm('habits',state.habits.map(x=>x.id===h.id?updated:x))){editor.close();render();}break;}
  case 'mood-form':{const d=f.dataset.date;if(!state.moods[d])break;const log=recordMood(state.moods,d,{score:Number(data.score),energy:data.energy,note:data.note,tags:new FormData(f).getAll('tag')},plannerDate());if(log&&saveRhythm('moods',log)){editor.close();render();toast('جزئیات حال‌وهوا ذخیره شد.');}break;}
  case 'capacity-form':state.dailyCapacity[f.dataset.date]=Number(data.minutes);persist();editor.close();render();break;
  case 'date-form':selectedDate=data.date;if(route()==='calendar')calendarMode='month';editor.close();render();break;
  case 'duration-form':state.settings.focusMinutes=Number(data.minutes);if(state.timer&&timerRemaining(state.timer)===state.timer.total&&!state.timer.deadline)state.timer=makeTimer(state.timer.mode,state.timer.taskId);persist();editor.close();render();break;
  case 'settings-form':if(timeToMinutes(data.endTime)<=timeToMinutes(data.startTime)){toast(T("پایان بازهٔ کاری باید بعد از شروع آن باشد.","Workday end must be after its start.","Конец рабочего дня должен быть позже начала."));return;}state.settings={...state.settings,...data,capacity:Number(data.capacity),buffer:Number(data.buffer),weekStart:Number(data.weekStart),focusMinutes:Number(data.focusMinutes),breakMinutes:Number(data.breakMinutes)};persist();render();toast(T("ریتم تازه ذخیره شد.","Settings saved.","Настройки сохранены."));break;
}});

document.addEventListener('input',event=>{const el=event.target;if(el.id==='unified-query'){document.querySelector('#unified-results').innerHTML=isWorld()?worldSearchResults(state,el.value):searchResults(state,el.value,compassUI());return;}if(el.id==='task-search'){search=el.value;if(isWorld()){document.querySelector('#task-list').innerHTML=worldTaskList(state,selectedDate,taskFilter,search,worldUI());return;}const m=dailyMetrics(state,selectedDate);const filtered=m.tasks.filter(t=>(taskFilter!=='open'||!t.done)&&(taskFilter!=='done'||t.done)&&taskSearchMatch(state,t,search));document.querySelector('#task-list').innerHTML=filtered.length?orderTasks(filtered,preferences(state.settings).taskOrder).map(t=>taskRow(t,{conflicts:overlaps(m.tasks)})).join(''):empty('کاری پیدا نشد.','عبارت جست‌وجو را تغییر بده.','','');}if(el.dataset.note){state.dailyNotes[selectedDate]??={};state.dailyNotes[selectedDate][el.dataset.note]=el.value;persist();}if(el.dataset.review){const day=weekStart(selectedDate,state.settings.weekStart);state.reviews[day]??={};state.reviews[day][el.dataset.review]=el.value;persist();}});
document.addEventListener('change',event=>{if(event.target.matches('[data-language-picker]')){changeLanguage(event.target.value);return;}if(event.target.id==='habit-kind'){document.querySelector('#habit-amount-fields').hidden=event.target.value!=='amount';}if(event.target.closest('#carry-form'))refreshCarry();if(event.target.id==='focus-task'){if(!state.timer)state.timer=makeTimer('focus',event.target.value);else if(!state.timer.deadline&&timerRemaining(state.timer)===state.timer.total)state.timer.taskId=event.target.value;persist();}});
document.querySelector('#import-file').addEventListener('change',async event=>{const file=event.target.files[0];event.target.value='';if(!file)return;const request=++transferRequest;try{if(file.size>17*1024*1024)throw Error('فایل پشتیبان بزرگ‌تر از ۱۷ مگابایت است.');const raw=JSON.parse(await file.text());if(request!==transferRequest)return;if(raw?.format==='onebyone-encrypted'){openDecryptForm(raw);return;}showRestorePreview(normalizeState(raw,true));}catch(err){if(request===transferRequest)toast(err instanceof SyntaxError?'فایل JSON معتبر انتخاب کن.':err.message||'فایل قابل خواندن نیست.');}});
document.querySelector('#calendar-file').addEventListener('change',async event=>{const file=event.target.files[0];event.target.value='';if(!file)return;const request=++transferRequest;try{if(file.size>2*1024*1024)throw Error('فایل تقویم بزرگ‌تر از ۲ مگابایت است.');const parsed=parseCalendar(await file.text(),{timeZone:state.settings.calendarImportZone});if(request===transferRequest)showCalendarRange(parsed,file.name);}catch(err){if(request===transferRequest)toast(err.message||'فایل تقویم قابل خواندن نیست.');}});

function printPlan(){const weekly=route()==='week'||route()==='review';const dates=weekly?weekDates(selectedDate,state.settings.weekStart):[selectedDate];let area=document.querySelector('#print-area');if(!area){area=document.createElement('section');area.id='print-area';document.body.append(area);}area.innerHTML=`<header><b dir="ltr">onebyone. / HADES</b><h1>${weekly?'برنامهٔ هفته':'برنامهٔ روز'}</h1><p>${dateLabel(dates[0],{year:'numeric'})}</p></header>${dates.map(d=>{const m=dailyMetrics(state,d);return `<section class="print-day"><h2>${dateLabel(d)}</h2><p>ظرفیت: ${durationLabel(m.capacity)} · برنامه: ${durationLabel(m.planned)}</p>${m.tasks.length?`<table><thead><tr><th>وضعیت</th><th>کار و قدم بعدی</th><th>شروع</th><th>دقیقه</th></tr></thead><tbody>${m.tasks.map(t=>`<tr><td>${t.done?'✓':'□'}</td><td><strong>${e(t.title)}</strong>${t.next?`<br>${e(t.next)}`:''}${t.trigger?`<br>اگر ${e(t.trigger)}، آنگاه ${e(t.next||t.title)}`:''}</td><td>${e(t.start||'—')}</td><td>${fa(t.estimate)}</td></tr>`).join('')}</tbody></table>`:'<div class="print-blank"></div>'}${state.dailyNotes[d]?.intention?`<p>یادداشت: ${e(state.dailyNotes[d].intention)}</p>`:''}</section>`;}).join('')}${weekly&&state.reviews[dates[0]]?`<section class="print-review"><h2>مرور هفته</h2>${Object.entries(state.reviews[dates[0]]).map(([k,v])=>`<p><b>${{wins:'چه پیش رفت؟',friction:'مانع‌ها',learn:'یادگیری',next:'تغییر هفتهٔ بعد',outcome:'نتیجهٔ هفته'}[k]||e(k)}:</b> ${e(v)}</p>`).join('')}</section>`:''}<footer>یکی‌یکی؛ برای کارهای مهم، با جا برای زندگی.</footer>`;window.print();}

window.addEventListener('hashchange',()=>{const fromDrawer=document.body.classList.contains('menu-open');search='';taskFilter='all';render();window.scrollTo({top:0,behavior:'instant'});if(fromDrawer)document.querySelector('#main')?.focus();});
window.addEventListener('storage',event=>{if(event.key===STORAGE_KEY||event.key===null){try{const saved=localStorage.getItem(STORAGE_KEY);state=saved?normalizeState(JSON.parse(saved),true):defaults();if(!editor.open&&!['INPUT','TEXTAREA'].includes(document.activeElement?.tagName))render();else updateTimerUI();}catch{}}});
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();deferredInstall=event;if(route()==='settings')render();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){const changed=refreshRoutines();if(changed&&!editor.open&&!['INPUT','TEXTAREA'].includes(document.activeElement?.tagName))render();else updateTimerUI();}});
document.addEventListener('keydown',event=>{if(((event.metaKey||event.ctrlKey)&&event.shiftKey&&event.key.toLowerCase()==='k')||(event.key==='/'&&!event.metaKey&&!event.ctrlKey&&!event.altKey&&!event.target.closest('input,textarea,select,[contenteditable]'))){event.preventDefault();openUnifiedSearch();return;}if((event.metaKey||event.ctrlKey)&&event.key==='k'){event.preventDefault();if(!editor.open)taskEditor('','');}if(event.key==='Escape'&&!editor.open&&document.body.classList.contains('menu-open')){event.preventDefault();setMobileDrawer(false,{restoreFocus:true});}});
editor.addEventListener('close',()=>{if(!editor.open){firstRunDraft=null;editor.querySelectorAll('input[type=password]').forEach(input=>input.value='');pendingBackup=null;pendingCalendar=null;pendingCalendarPreview=null;shownBackupSummary='';}});
editor.addEventListener('click',event=>{if(event.target===editor){const r=editor.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)editor.close();}});
const account=createAccount({readState:()=>state,previewRestore:incoming=>showRestorePreview(incoming,false),notify:toast,changed:()=>{const panel=document.querySelector('#account-panel');if(panel)panel.outerHTML=account.panel();}});
if(!location.hash&&preferences(state.settings).startPage!=='home')history.replaceState(null,'','#/'+preferences(state.settings).startPage);matchMedia('(prefers-color-scheme: light)').addEventListener?.('change',()=>{if(state.settings.systemTheme)theme();});
refreshRoutines();render();void account.start();if(bootMessage)toast(bootMessage);setInterval(updateTimerUI,1000);
fetch(new URL('./methods.json',import.meta.url)).then(r=>{if(!r.ok)throw new Error();return r.json();}).then(data=>{methods=data;if(route()==='methods')render();}).catch(()=>{if(route()==='methods')toast('بارگذاری منابع انجام نشد. اتصال را بررسی کن و صفحه را دوباره باز کن.');});
if(!launchConfig.native&&'serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('./sw.js').catch(()=>{});

async function openWeekCard(){
  const dates=weekDates(selectedDate,state.settings.weekStart);
  showDialog(dialogHeader(T('کارت هفتگی من','My weekly card','Моя карточка недели'),'فقط آمار هفته در تصویر می‌آید.')+
    `<canvas width="960" height="760" style="width:100%;height:auto" role="img" aria-label="${T('خلاصهٔ آماری هفته','Weekly totals','Итоги недели')}"></canvas><div class="dialog-footer"></div>`,true);
  const canvas=editor.querySelector('canvas'),footer=editor.querySelector('.dialog-footer');
  try{
    await drawWeek(canvas,weekSummary(state,dates),state.settings.locale);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!blob)throw new Error();
    if(!canvas.isConnected || !editor.open)return;
    const url=URL.createObjectURL(blob),name='OneByOne-'+dates[0]+'.png';
    editor.addEventListener('close',()=>URL.revokeObjectURL(url),{once:true});
    const save=document.createElement('a');
    save.className='button secondary';save.textContent=T('ذخیرهٔ تصویر','Save image','Сохранить изображение');save.href=url;save.download=name;
    footer.append(save);
    if(typeof File==='undefined')return;
    const payload={files:[new File([blob],name,{type:'image/png'})]};
    if(navigator.canShare?.(payload)){
      const share=document.createElement('button');share.className='button primary';share.textContent='اشتراک‌گذاری';
      share.onclick=()=>navigator.share(payload).catch(error=>{if(error.name!=='AbortError')toast(T('تصویر را ذخیره کن و از گالری بفرست.','Save the image and share it from your gallery.','Сохраните изображение и отправьте его из галереи.'));});
      footer.append(share);
    }
  }catch{toast(T('ساخت تصویر ممکن نشد. دوباره امتحان کن.','Could not create the image. Try again.','Не удалось создать изображение. Попробуйте ещё раз.'));}
}

document.addEventListener('change',event=>{
 if(event.target.id!=='calendar-system')return;
 state.settings.calendarView=preferences({calendarView:event.target.value}).calendarView;
 persist();render();
 document.querySelector('#calendar-system')?.focus();
});

if(notificationPlugin){
 void refreshTaskReminders().catch(()=>{});
 document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='visible')void refreshTaskReminders().catch(()=>{});
 });
}
