import {createHmac,timingSafeEqual} from 'node:crypto';
export function makeBilling(store,env,transport=fetch){
 const secret=env.STRIPE_TEST_SECRET||'',hook=env.STRIPE_WEBHOOK_SECRET||'';
 const prices={monthly:env.STRIPE_MONTHLY_PRICE||'',yearly:env.STRIPE_YEARLY_PRICE||''};
 const enabled=secret.startsWith('sk_test_')&&hook.startsWith('whsec_')&&Object.values(prices).every(p=>p.startsWith('price_'))&&prices.monthly!==prices.yearly;
 async function stripe(path,params,idempotency){
  if(!enabled)throw new Error('Billing sandbox unavailable');
  const headers={Authorization:'Bearer '+secret,'Stripe-Version':'2025-09-30.clover'};
  if(idempotency)headers['Idempotency-Key']=idempotency;
  const resp=await transport('https://api.stripe.com/v1/'+path,{method:params?'POST':'GET',headers:params?{...headers,'Content-Type':'application/x-www-form-urlencoded'}:headers,body:params?new URLSearchParams(params):undefined,signal:AbortSignal.timeout(15000)});
  if(!resp.ok)throw new Error('Payment provider unavailable');return resp.json();
 }
 async function checkout(user,plan){
  if(!enabled||!Object.hasOwn(prices,plan))throw new Error('Billing unavailable');
  if(store.entitlement(user.id).plan!=='free')throw new Error('Subscription already active');
  let customer=store.q('SELECT customer_id FROM billing_customers WHERE user_id=?',user.id)?.customer_id;
  if(!customer){const c=await stripe('customers',{email:user.email,'metadata[onebyone_user]':user.id},'onebyone-test-customer-'+user.id);
   if(!/^cus_[A-Za-z0-9]+$/.test(c.id))throw new Error('Invalid provider response');
   store.run('INSERT OR IGNORE INTO billing_customers VALUES(?,?)',user.id,c.id);
   customer=store.q('SELECT customer_id FROM billing_customers WHERE user_id=?',user.id).customer_id;
  }
  const origin=new URL(env.PUBLIC_ORIGIN).origin;
  const result=await stripe('checkout/sessions',{mode:'subscription',customer,success_url:origin+'/#/settings?billing=success',cancel_url:origin+'/#/settings?billing=cancel','line_items[0][price]':prices[plan],'line_items[0][quantity]':'1','subscription_data[metadata][onebyone_user]':user.id,client_reference_id:user.id},'onebyone-test-checkout-'+user.id+'-'+plan+'-'+Math.floor(Date.now()/60000));
  const url=new URL(result.url);if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com')throw new Error('Invalid checkout URL');return url.href;
 }
 function verify(raw,header,now=Date.now()){
  if(!enabled||typeof header!=='string')return false;
  const parts=header.split(',').map(s=>s.split('=')),ts=Number(parts.find(p=>p[0]==='t')?.[1]);
  if(!Number.isSafeInteger(ts)||Math.abs(now/1000-ts)>300)return false;
  const expected=createHmac('sha256',hook).update(String(ts)+'.').update(raw).digest();
  return parts.filter(p=>p[0]==='v1'&&/^[a-f0-9]{64}$/i.test(p[1])).some(p=>timingSafeEqual(expected,Buffer.from(p[1],'hex')));
 }
 async function webhook(raw,signature){
  if(!verify(raw,signature))return {status:400};
  let event;try{event=JSON.parse(raw);}catch{return {status:400};}
  if(event.livemode!==false||typeof event.id!=='string')return {status:400};
  if(store.q('SELECT 1 FROM billing_events WHERE provider=? AND event_id=?','stripe_test',event.id))return {status:200};
  if(!['customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','checkout.session.completed'].includes(event.type))return {status:200};
  const obj=event.data?.object,subId=event.type==='checkout.session.completed'?obj?.subscription:obj?.id;
  if(typeof subId!=='string'||!/^sub_[A-Za-z0-9]+$/.test(subId))return {status:400};
  // Re-read canonical provider state; a redirect or a client assertion grants nothing.
  const s=await stripe('subscriptions/'+encodeURIComponent(subId));
  const customer=typeof s.customer==='string'?s.customer:s.customer?.id;
  const link=store.q('SELECT user_id FROM billing_customers WHERE customer_id=?',customer);
  if(!link||s.livemode!==false||s.metadata?.onebyone_user!==link.user_id)return {status:400};
  const item=s.items?.data?.[0],plan=Object.keys(prices).find(k=>prices[k]===item?.price?.id);
  const end=Number(item?.current_period_end??s.current_period_end)*1000;
  const active=!!plan&&['active','trialing'].includes(s.status)&&Number.isSafeInteger(end)&&end>Date.now();
  store.tx(()=>{
   store.run('INSERT INTO subscriptions VALUES(?,?,?,?,?,?,?) ON CONFLICT(provider,provider_id) DO UPDATE SET plan=excluded.plan,status=excluded.status,updated_at=excluded.updated_at,expires_at=excluded.expires_at','stripe_test',subId,link.user_id,plan||'unknown',active?s.status:'inactive',Date.now(),Number.isSafeInteger(end)?end:null);
   store.run('INSERT OR IGNORE INTO billing_events VALUES(?,?,?)','stripe_test',event.id,Date.now());
  });return {status:200};
 }
 return {enabled,checkout,verify,webhook};
}
