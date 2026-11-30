import {launchConfig} from './launch-config.js';
import {escapeHtml as e,fa,normalizeState} from './core.js';
const errors={authentication_required:'دوباره وارد حساب شو.',invalid_credentials:'ایمیل یا رمز عبور معتبر نیست.',pilot_invitation_required:'ثبت‌نام فعلاً فقط با دعوت‌نامه ممکن است.',account_exists:'این ایمیل قبلاً ثبت شده است.',rate_limit:'تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کن.',payload_too_large:'حجم فایل بیش از حد مجاز است.',invalid_workspace:'ساختار اطلاعات معتبر نیست.',billing_not_configured:'درگاه آزمایشی هنوز تنظیم نشده است.',subscription_already_active:'اشتراک قبلی وجود دارد. از مدیریت اشتراک استفاده کن.',checkout_pending:'یک خرید آزمایشی باز است؛ همان دوره را ادامه بده.',billing_customer_missing:'حساب پرداخت هنوز ایجاد نشده است.',origin_denied:'اتصال به این سرور مجاز نیست.',server_error:'سرور نتوانست درخواست را انجام دهد.'};
function base(){
 if(!launchConfig.enabled&&!launchConfig.apiOrigin)return null;
 if(!launchConfig.apiOrigin)return launchConfig.native?null:location.origin+'/api/v1';
 const u=new URL(launchConfig.apiOrigin);
 if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)return null;
 return u.origin+'/api/v1';
}
const btn=(label,action,kind='secondary',extra='')=>'<button type="button" class="button '+kind+' small" data-action="'+action+'" '+extra+'>'+label+'</button>';
export function createAccount({readState,previewRestore,notify,changed}){
 let api=null;try{api=base();}catch{}
 let config=null,session=null,entitlement=null,history=[],catalog=null,chatgptLink=null,revision=null,busy=false,register=false,message='';
 function update(){changed();}
 function clear(){session=null;entitlement=null;history=[];catalog=null;chatgptLink=null;revision=null;}
 async function request(path,method='GET',data){
  if(!api)throw new Error('سرور هنوز تنظیم نشده است.');
  const headers={Accept:'application/json'};if(session)headers.Authorization='Bearer '+session.token;if(data!==undefined)headers['Content-Type']='application/json';
  const response=await fetch(api+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(30000)});
  const body=await response.json().catch(()=>({}));
  if(!response.ok){
   if(response.status===401)clear();
   const err=new Error(errors[body.error]||(response.status===409?'نسخهٔ سرور تغییر کرده است. دوباره بررسی کن.':'ارتباط با سرور کامل نشد.'));err.status=response.status;throw err;
  }
  return body;
 }
 async function start(){
  if(!api)return;
  try{config=await request('/config');}catch{config=null;message='سرور حساب کاربری فعلاً در دسترس نیست.';}
  update();
 }
 async function refresh(){
  const me=await request('/me');entitlement=me.entitlement;
  const w=await request('/workspace');revision=w.revision;
  const b=await request('/backups');history=b.items;
  chatgptLink=config?.mcpEnabled?await request('/chatgpt/link'):null;
  catalog=null;if(!launchConfig.native&&config?.billingMode==='test'){try{catalog=await request('/billing/catalog');}catch{catalog=null;}}
 }
 async function perform(fn){
  if(busy)return;busy=true;message='در حال انجام…';update();
  try{await fn();}catch(err){message=err.message||'عملیات انجام نشد.';notify(message);}finally{busy=false;update();}
 }
 function panel(){
  const disabled=busy?'disabled':'',footer=message?'<p class="account-status" role="status">'+e(message)+'</p>':'';
  let html='<section class="panel privacy-panel account-panel" id="account-panel"><h2>حساب، نسخه‌های ابری و اشتراک</h2>';
  if(!api||!config){
   return html+'<p>نسخهٔ رایگان و محلی فعال است. حساب کاربری و خرید اشتراک پس از اتصال سرور امن فعال می‌شوند. فعلاً می‌توانی از فایل پشتیبان رمزدار برای انتقال استفاده کنی.</p>'+footer+'</section>';
  }
  if(!session){
   html+='<p>ورود به حساب آزمایشی اختیاری است. اطلاعات محلی بدون تأیید تو ارسال نمی‌شوند.</p><form id="account-auth-form" class="account-form"><label for="account-email">ایمیل</label><input id="account-email" name="email" type="email" maxlength="254" autocomplete="email" required '+disabled+'><label for="account-password">رمز عبور (حداقل ۱۲ نویسه)</label><input id="account-password" type="password" name="password" minlength="12" maxlength="256" autocomplete="'+(register?'new-password':'current-password')+'" required '+disabled+'>';
   if(register)html+='<label for="account-invite">کد دعوت</label><input id="account-invite" name="invite" type="password" autocomplete="off" required '+disabled+'>';
   html+='<div class="backup-buttons"><button type="submit" class="button primary" '+disabled+'>'+(register?'ساخت حساب آزمایشی':'ورود')+'</button>'+(config.pilot?btn(register?'حساب دارم':'ثبت‌نام با دعوت','account-toggle','secondary',disabled):'')+'</div></form>';
  }else{
   html+='<p dir="ltr" class="account-email">'+e(session.user.email)+'</p><p>نسخهٔ سرور: '+(revision===null?'—':fa(revision))+' · طرح '+(entitlement?.plan==='free'?'رایگان':entitlement?'پلاس آزمایشی':'—')+'</p><p class="field-help">این مرورگر فضای محلی مشترک دارد. قبل از ارسال، مطمئن شو داده‌ها متعلق به همین حساب‌اند. همگام‌سازی خودکار هنوز فعال نیست.</p><div class="backup-buttons">'+btn('ذخیره نسخه در سرور','account-save','primary',disabled)+btn('بررسی آخرین نسخه','account-load','secondary',disabled)+btn('به‌روزرسانی وضعیت','account-refresh','secondary',disabled)+btn('خروج از حساب','account-logout','secondary',disabled)+'</div>';
   if(history.length){html+='<details class="account-history"><summary>تاریخچهٔ پشتیبان ('+fa(history.length)+')</summary>';for(const v of history){html+='<div class="account-row"><span>نسخهٔ '+fa(v.revision)+' · '+e(new Intl.DateTimeFormat('fa-IR',{dateStyle:'short',timeStyle:'short'}).format(new Date(v.created_at)))+'</span>'+btn('پیش‌نمایش','account-version','secondary','data-id="'+v.revision+'" '+disabled)+'</div>';}html+='</details>';}
   html+='<h3>اتصال به ChatGPT</h3><p class="field-help">'+(chatgptLink?.linked?'حساب متصل است. '+(chatgptLink.writeEnabled?'ثبت کار فقط با مجوز نوشتن ممکن است.':'اتصال فقط خواندنی است.'):config.mcpEnabled?'برای اتصال آزمایشی حساب باید ابتدا هویت OAuth تأیید و توسط مدیر پیوند داده شود.':'پلاگین آمادهٔ توسعه است؛ سرور اتصال هنوز فعال نشده.')+'</p>';
   if(chatgptLink?.linked)html+=btn('قطع اتصال ChatGPT','account-chatgpt-revoke','secondary',disabled);
   html+='<h3>OneByOne Plus</h3><p>طرح اولیه: تاریخچهٔ ۳۰ نسخه به‌جای ۷ نسخهٔ رایگان. ابزارهای محلی موجود رایگان می‌مانند.</p>';
   if(launchConfig.native){html+='<p class="field-help">خرید درون‌برنامه‌ای فروشگاه هنوز متصل نیست. پرداخت وب داخل اپ فعال نمی‌شود.</p>';}
   else if(config.billingMode==='test'){
    html+='<p class="field-help">محیط آزمایشی؛ پول واقعی دریافت نمی‌شود. قیمت نهایی را در صفحهٔ درگاه بررسی کن.</p>';
    if(entitlement?.plan==='free'&&catalog?.mode==='test'&&catalog.plans?.length){html+='<div class="backup-buttons">'+catalog.plans.map(p=>{const price=new Intl.NumberFormat('fa-IR',{style:'currency',currency:p.currency.toUpperCase()}).format(p.minorAmount/100),label=p.plan==='monthly'?'ماهانه':'سالانه';return btn(e(label+' · '+price+' (آزمایشی)'),'account-'+p.plan,'secondary',disabled);}).join('')+'</div>';}
    else if(entitlement?.plan==='free')html+='<p class="field-help">قیمت آزمایشی در دسترس نیست؛ خرید تا دریافت قیمت معتبر فعال نمی‌شود.</p>';
    html+='<div class="backup-buttons">'+btn('مدیریت یا لغو اشتراک آزمایشی','account-portal','secondary',disabled)+'</div>';
   }else html+='<p class="field-help">خرید فعلاً غیرفعال است؛ درگاه فروش واقعی هنوز متصل نیست.</p>';
  }
  return html+footer+'</section>';
 }
 function submit(data){
  const isRegister=register,credentials={email:data.email,password:data.password,...(isRegister?{invite:data.invite}:{})};
  return perform(async()=>{const r=await request(isRegister?'/register':'/login','POST',credentials);session={user:r.user,token:r.token};message='ورود انجام شد.';await refresh();});
 }
 function action(name,id){
  if(name==='account-toggle'){register=!register;message='';update();return;}
  return perform(async()=>{
   if(!session)throw new Error('ابتدا وارد حساب شو.');
   if(name==='account-refresh'){await refresh();message='وضعیت حساب به‌روز شد.';}
   else if(name==='account-chatgpt-revoke'){if(!confirm('دسترسی پلاگین ChatGPT به این حساب قطع شود؟'))return;await request('/chatgpt/revoke','POST');await refresh();message='اتصال ChatGPT قطع شد.';}
   else if(name==='account-logout'){try{await request('/logout','POST');}finally{clear();}message='از حساب خارج شدی. اطلاعات محلی حذف نشده‌اند.';}
   else if(name==='account-load'||name==='account-version'){
    if(name==='account-version'&&!/^[1-9]\d*$/.test(String(id)))throw new Error('نسخه معتبر نیست.');
    const r=await request(name==='account-load'?'/workspace':'/backups/'+id);
    if(!r.state){message='هنوز نسخه‌ای در سرور ذخیره نشده است.';return;}
    previewRestore(normalizeState(r.state,true));message='پیش‌نمایش بازیابی باز شد؛ هنوز داده‌ای تغییر نکرده است.';
   }else if(name==='account-save'){
    const local=structuredClone(readState()),remote=await request('/workspace');
    if(!confirm('نسخهٔ محلی فعلی با همهٔ یادداشت‌ها و اطلاعات شخصی در حساب '+session.user.email+' ذخیره شود؟ '+(remote.revision?'نسخهٔ جاری سرور جایگزین می‌شود؛ نسخه‌های قبلی در تاریخچه می‌مانند.':'این اولین نسخهٔ حساب است.'))) {message='ارسال لغو شد.';return;}
    const r=await request('/workspace','PUT',{revision:remote.revision,state:local});revision=r.revision;await refresh();message='نسخهٔ '+fa(revision)+' با موفقیت ذخیره شد.';notify(message);
   }else if(name==='account-portal'){
    if(launchConfig.native||config.billingMode!=='test')throw new Error('مدیریت خرید وب در این نسخه فعال نیست.');
    const r=await request('/billing/portal','POST');const u=new URL(r.url);if(r.mode!=='test'||u.origin!=='https://billing.stripe.com')throw new Error('نشانی مدیریت اشتراک معتبر نیست.');location.assign(u.href);
   }else if(name==='account-monthly'||name==='account-yearly'){
    if(launchConfig.native||config.billingMode!=='test'||catalog?.mode!=='test')throw new Error('خرید آزمایشی در این نسخه فعال نیست.');
    if(!confirm('به درگاه آزمایشی بروی؟ پرداخت واقعی انجام نمی‌شود.')){message='خرید لغو شد.';return;}
    const r=await request('/billing/checkout','POST',{plan:name.endsWith('monthly')?'monthly':'yearly'});
    const u=new URL(r.url);if(r.mode!=='test'||u.protocol!=='https:'||u.hostname!=='checkout.stripe.com')throw new Error('نشانی درگاه معتبر نیست.');
    location.assign(u.href);
   }
  });
 }
 return {start,panel,submit,action};
}
