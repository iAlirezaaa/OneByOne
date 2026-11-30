import {createHmac,timingSafeEqual,randomUUID} from 'node:crypto';
export function makeBilling(store,env,transport=fetch){
 const secret=env.STRIPE_TEST_SECRET||'',hook=env.STRIPE_WEBHOOK_SECRET||'';
 const prices={monthly:env.STRIPE_MONTHLY_PRICE||'',yearly:env.STRIPE_YEARLY_PRICE||''};
 const enabled=secret.startsWith('sk_test_')&&hook.startsWith('whsec_')&&Object.values(prices).every(p=>p.startsWith('price_'))&&prices.monthly!==prices.yearly;
 let eventQueue=Promise.resolve();
 async function stripe(path,params,idempotency){
  if(!enabled)throw new Error('Billing sandbox unavailable');
  const headers={Authorization:'Bearer '+secret,'Stripe-Version':'2025-09-30.clover'};
  if(idempotency)headers['Idempotency-Key']=idempotency;
  const resp=await transport('https://api.stripe.com/v1/'+path,{method:params?'POST':'GET',headers:params?{...headers,'Content-Type':'application/x-www-form-urlencoded'}:headers,body:params?new URLSearchParams(params):undefined,signal:AbortSignal.timeout(15000)});
  if(!resp.ok)throw new Error('Payment provider unavailable');const result=await resp.json();if(result.livemode===true)throw new Error('Live billing forbidden');return result;
 }
 async function catalog(){
  if(!enabled)return {mode:'disabled',plans:[]};
  const plans=await Promise.all(Object.entries(prices).map(async ([plan,id])=>{
   const p=await stripe('prices/'+encodeURIComponent(id));
   if(p.livemode!==false||!p.active||p.type!=='recurring'||p.recurring?.interval!==(plan==='monthly'?'month':'year')||p.recurring?.interval_count!==1||!Number.isInteger(p.unit_amount)||p.unit_amount<=0||!['usd','eur'].includes(p.currency))throw new Error('Invalid sandbox price');
   return {plan,minorAmount:p.unit_amount,currency:p.currency,interval:p.recurring.interval};
  }));
  return {mode:'test',plans};
 }
 async function checkout(user,plan){
  if(!enabled||!Object.hasOwn(prices,plan))throw new Error('Billing unavailable');
  if(store.entitlement(user.id).plan!=='free')throw new Error('subscription_already_active');
  await catalog();
  let customer=store.q('SELECT customer_id FROM billing_customers WHERE user_id=?',user.id)?.customer_id;
  if(!customer){
   const c=await stripe('customers',{email:user.email,'metadata[onebyone_user]':user.id},'onebyone-test-customer-'+user.id);
   if(!/^cus_[A-Za-z0-9]+$/.test(c.id))throw new Error('Invalid provider response');
   store.run('INSERT OR IGNORE INTO billing_customers VALUES(?,?)',user.id,c.id);
   customer=store.q('SELECT customer_id FROM billing_customers WHERE user_id=?',user.id).customer_id;
  }
  const list=await stripe('subscriptions?customer='+encodeURIComponent(customer)+'&status=all&limit=100');
  if(!Array.isArray(list.data)||list.has_more)throw new Error('Cannot verify existing subscriptions');
  if(list.data.some(s=>['active','trialing','past_due','unpaid','incomplete','paused'].includes(s.status)))throw new Error('subscription_already_active');
  const attempt=store.tx(()=>{
   const old=store.q('SELECT * FROM checkout_attempts WHERE user_id=?',user.id),now=Date.now();
   if(old&&old.expires_at>now){if(old.plan!==plan)throw new Error('checkout_pending');return old;}
   const row={attempt_id:randomUUID(),plan,expires_at:now+60*60000,checkout_url:''};
   store.run('INSERT INTO checkout_attempts VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET attempt_id=excluded.attempt_id,plan=excluded.plan,expires_at=excluded.expires_at,checkout_url=excluded.checkout_url',user.id,row.attempt_id,plan,row.expires_at,'');
   return row;
  });
  if(attempt.checkout_url)return attempt.checkout_url;
  const origin=new URL(env.PUBLIC_ORIGIN).origin;
  const result=await stripe('checkout/sessions',{mode:'subscription',customer,success_url:origin+'/#/settings?billing=success',cancel_url:origin+'/#/settings?billing=cancel','line_items[0][price]':prices[plan],'line_items[0][quantity]':'1','subscription_data[metadata][onebyone_user]':user.id,client_reference_id:user.id,expires_at:String(Math.floor(attempt.expires_at/1000))},'onebyone-test-checkout-'+attempt.attempt_id);
  const url=new URL(result.url);if(url.origin!=='https://checkout.stripe.com')throw new Error('Invalid checkout URL');
  store.run('UPDATE checkout_attempts SET checkout_url=? WHERE user_id=? AND attempt_id=?',url.href,user.id,attempt.attempt_id);
  return url.href;
 }
 async function portal(user){
  const customer=store.q('SELECT customer_id FROM billing_customers WHERE user_id=?',user.id)?.customer_id;
  if(!customer)throw new Error('billing_customer_missing');
  const p=await stripe('billing_portal/sessions',{customer,return_url:new URL(env.PUBLIC_ORIGIN).origin+'/#/settings'});
  const url=new URL(p.url);if(url.origin!=='https://billing.stripe.com')throw new Error('Invalid portal URL');return url.href;
 }
 function verify(raw,header,now=Date.now()){
  if(!enabled||typeof header!=='string')return false;
  const parts=header.split(',').map(s=>s.split('=')),ts=Number(parts.find(p=>p[0]==='t')?.[1]);
  if(!Number.isSafeInteger(ts)||Math.abs(now/1000-ts)>300)return false;
  const expected=createHmac('sha256',hook).update(String(ts)+'.').update(raw).digest();
  return parts.filter(p=>p[0]==='v1'&&/^[a-f0-9]{64}$/i.test(p[1])).some(p=>timingSafeEqual(expected,Buffer.from(p[1],'hex')));
 }
 async function applyWebhook(raw,signature){
  if(!verify(raw,signature))return {status:400};
  let event;try{event=JSON.parse(raw);}catch{return {status:400};}
  if(event.livemode!==false||typeof event.id!=='string')return {status:400};
  if(store.q('SELECT 1 FROM billing_events WHERE provider=? AND event_id=?','stripe_test',event.id))return {status:200};
  if(!['customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','customer.subscription.paused','customer.subscription.resumed','checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type))return {status:200};
  const obj=event.data?.object,subId=event.type.startsWith('checkout.session.')?obj?.subscription:obj?.id;
  if(typeof subId!=='string'||!/^sub_[A-Za-z0-9]+$/.test(subId))return {status:400};
  // Re-read canonical provider state; a redirect or a client assertion grants nothing.
  const s=await stripe('subscriptions/'+encodeURIComponent(subId));
  const customer=typeof s.customer==='string'?s.customer:s.customer?.id;
  const link=store.q('SELECT user_id FROM billing_customers WHERE customer_id=?',customer);
  if(!link||s.livemode!==false||s.metadata?.onebyone_user!==link.user_id)return {status:400};
  const item=s.items?.data?.find(i=>Object.values(prices).includes(i.price?.id)),plan=Object.keys(prices).find(k=>prices[k]===item?.price?.id);
  const end=Number(item?.current_period_end??s.current_period_end)*1000;
  const active=!!plan&&['active','trialing'].includes(s.status)&&Number.isSafeInteger(end)&&end>Date.now();
  store.tx(()=>{
   store.run('INSERT INTO subscriptions VALUES(?,?,?,?,?,?,?) ON CONFLICT(provider,provider_id) DO UPDATE SET plan=excluded.plan,status=excluded.status,updated_at=excluded.updated_at,expires_at=excluded.expires_at','stripe_test',subId,link.user_id,plan||'unknown',active?s.status:'inactive',Date.now(),Number.isSafeInteger(end)?end:null);
   store.run('INSERT OR IGNORE INTO billing_events VALUES(?,?,?)','stripe_test',event.id,Date.now());
   if(active)store.run('DELETE FROM checkout_attempts WHERE user_id=?',link.user_id);
  });return {status:200};
 }
 function webhook(raw,signature){const p=eventQueue.then(()=>applyWebhook(raw,signature));eventQueue=p.catch(()=>{});return p;}
 return {enabled,catalog,checkout,portal,verify,webhook};
}
