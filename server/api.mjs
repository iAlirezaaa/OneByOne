import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {timingSafeEqual,createHash} from 'node:crypto';
import {openStore,keyFrom,passwordHash,verifyPassword} from './db.mjs';
import {makeBilling} from './billing.mjs';
import {makeMcp} from './mcp.mjs';
import {normalizeState,SCHEMA} from '../public/assets/core.js';
const ROOT=fileURLToPath(new URL('../public/',import.meta.url));
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.ttf':'font/ttf','.pdf':'application/pdf','.xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','.zip':'application/zip'};
const MAX=6*1024*1024;
class HttpError extends Error{constructor(status,message){super(message);this.status=status;}}
const fail=(s,m)=>{throw new HttpError(s,m);};
const emailOf=v=>typeof v==='string'?v.trim().toLowerCase():'';
const validEmail=v=>v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const validPass=v=>typeof v==='string'&&v.length>=12&&v.length<=256;
const same=(a,b)=>timingSafeEqual(createHash('sha256').update(String(a)).digest(),createHash('sha256').update(String(b)).digest());
async function body(req,limit=MAX){
 let bytes=0,parts=[];
 for await(const part of req){bytes+=part.length;if(bytes>limit)fail(413,'payload_too_large');parts.push(part);}
 return Buffer.concat(parts);
}
async function json(req,limit=MAX){
 if(!String(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))fail(415,'json_required');
 try{return JSON.parse(await body(req,limit));}catch(e){if(e instanceof HttpError)throw e;fail(400,'invalid_json');}
}
function workspace(raw){
 if(!raw||raw.schema!==SCHEMA||!Array.isArray(raw.tasks))fail(400,'invalid_workspace');
 for(const k of ['tasks','goals','projects','routines','habits','sessions'])if(!Array.isArray(raw[k])||raw[k].length>20000)fail(400,'invalid_workspace');
 for(const k of ['sleep','moods','reviews','dailyNotes','dailyCapacity','settings'])if(!raw[k]||typeof raw[k]!=='object'||Array.isArray(raw[k]))fail(400,'invalid_workspace');
 const state=normalizeState(raw,true);state.timer=null;return state;
}
export function createApp({env=process.env,store,transport=fetch,staticDir=ROOT}={}){
 if(!env.PUBLIC_ORIGIN)throw new Error('PUBLIC_ORIGIN required');
 const publicOrigin=new URL(env.PUBLIC_ORIGIN).origin;
 if(!publicOrigin.startsWith('https://')&&!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(publicOrigin))throw new Error('PUBLIC_ORIGIN must use HTTPS outside localhost');
 const origins=new Set([publicOrigin,...String(env.NATIVE_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean)]);
 const allowSignup=env.PILOT_SIGNUP==='true'&&String(env.PILOT_INVITE_CODE||'').length>=24;
 const billing=makeBilling(store,env,transport);
 const buckets=new Map();
 function throttle(key,limit,windowMs=60000){
  const now=Date.now();if(buckets.size>5000){for(const [k,v] of buckets)if(v.until<=now)buckets.delete(k);if(buckets.size>5000)fail(429,'rate_limit');}
  const prev=buckets.get(key);const b=prev&&prev.until>now?prev:{count:0,until:now+windowMs};b.count++;buckets.set(key,b);if(b.count>limit)fail(429,'rate_limit');
 }
 const mcp=makeMcp({env,store,transport,throttle});
 const dummyHash='00000000000000000000000000000000:'+('00'.repeat(64));
 return createServer(async(req,res)=>{
  const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');
  try{
   const url=new URL(req.url,'http://localhost'),p=url.pathname,method=req.method;
   if(await mcp.handle(req,res,p,json,send))return;
   if(p==='/assets/launch-config.js'&&(method==='GET'||method==='HEAD')){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});return res.end(method==='HEAD'?undefined:'export const launchConfig={native:false,enabled:true,apiOrigin:""};\n');}
   if(!p.startsWith('/api/v1/')){
    if(method!=='GET'&&method!=='HEAD')return send(405,{error:'method_not_allowed'});
    const root=resolve(staticDir),path=resolve(root,'.'+decodeURIComponent(p==='/'?'/index.html':p));
    if(!path.startsWith(root+sep))return send(404,{error:'not_found'});
    try{const info=await stat(path);if(!info.isFile()||!TYPES[extname(path)])return send(404,{error:'not_found'});
     res.writeHead(200,{'Content-Type':TYPES[extname(path)],'Cache-Control':'no-cache'});res.end(method==='HEAD'?undefined:await readFile(path));return;
    }catch{return send(404,{error:'not_found'});}
   }
   const origin=req.headers.origin;
   if(origin&&!origins.has(origin))return send(403,{error:'origin_denied'});
   if(origin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');}
   if(method==='OPTIONS'){res.writeHead(204,{'Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type','Cache-Control':'no-store'});return res.end();}
   if(p==='/api/v1/health'&&method==='GET')return send(200,{ok:true,schema:3});
   if(p==='/api/v1/config'&&method==='GET')return send(200,{account:true,pilot:allowSignup,billingMode:billing.enabled?'test':'disabled',nativeBilling:false,mcpEnabled:mcp.enabled});
   if(p==='/api/v1/billing/webhook'&&method==='POST'){
    const raw=await body(req,512*1024);const result=await billing.webhook(raw,req.headers['stripe-signature']);return send(result.status,{ok:result.status===200});
   }
   if((p==='/api/v1/register'||p==='/api/v1/login')&&method==='POST'){
    throttle('auth:global',100);throttle('auth:ip:'+req.socket.remoteAddress,12);
    const b=await json(req,16*1024),email=emailOf(b?.email),password=b?.password;
    if(!validEmail(email)||!validPass(password))fail(400,'invalid_credentials');
    throttle('auth:email:'+email,6);
    if(p.endsWith('/register')){
     if(!allowSignup||!same(b.invite||'',env.PILOT_INVITE_CODE))fail(403,'pilot_invitation_required');
     const ph=await passwordHash(password);let u;
     try{u=store.createUser(email,ph);}catch(e){if(store.findUser(email))fail(409,'account_exists');throw e;}
     return send(201,{user:u,token:store.createSession(u.id)});
    }
    const u=store.findUser(email),ok=await verifyPassword(password,u?.password_hash||dummyHash);
    if(!u||!ok)fail(401,'invalid_credentials');
    return send(200,{user:{id:u.id,email:u.email},token:store.createSession(u.id)});
   }
   const token=String(req.headers.authorization||'').match(/^Bearer ([a-f0-9]{64})$/)?.[1],user=token&&store.session(token);
   if(!user)fail(401,'authentication_required');
   throttle('user:'+user.id,180);
   if(p==='/api/v1/chatgpt/link'&&method==='GET')return send(200,mcp.linkInfo(user));
   if(p==='/api/v1/chatgpt/revoke'&&method==='POST'){store.run('DELETE FROM mcp_identities WHERE user_id=?',user.id);return send(200,{ok:true});}
   if(p==='/api/v1/me'&&method==='GET')return send(200,{user,entitlement:store.entitlement(user.id)});
   if(p==='/api/v1/logout'&&method==='POST'){store.revoke(token);return send(200,{ok:true});}
   if(p==='/api/v1/workspace'&&method==='GET')return send(200,store.workspace(user.id)||{revision:0,state:null,updatedAt:null});
   if(p==='/api/v1/workspace'&&method==='PUT'){
    const b=await json(req);if(!Number.isSafeInteger(b?.revision)||b.revision<0)fail(400,'invalid_revision');
    const result=store.write(user.id,b.revision,workspace(b.state));return send(result.conflict?409:200,result);
   }
   if(p==='/api/v1/backups'&&method==='GET'){
    const limit=store.entitlement(user.id).plan==='free'?7:30;return send(200,{items:store.backups(user.id).slice(0,limit),limit});
   }
   const match=p.match(/^\/api\/v1\/backups\/([1-9]\d*)$/);
   if(match&&method==='GET'){
    const rev=Number(match[1]),limit=store.entitlement(user.id).plan==='free'?7:30;
    if(!Number.isSafeInteger(rev)||!store.backups(user.id).slice(0,limit).some(x=>x.revision===rev))fail(404,'backup_not_found');
    return send(200,store.snapshot(user.id,rev));
   }
   if(p==='/api/v1/billing/catalog'&&method==='GET')return send(200,await billing.catalog());
   if(p==='/api/v1/billing/portal'&&method==='POST'){
    if(!billing.enabled)fail(503,'billing_not_configured');
    if(origin&&origin!==publicOrigin)fail(403,'web_checkout_only');
    try{return send(200,{url:await billing.portal(user),mode:'test'});}catch(err){if(err.message==='billing_customer_missing')fail(404,'billing_customer_missing');throw err;}
   }
   if(p==='/api/v1/billing/checkout'&&method==='POST'){
    if(!billing.enabled)fail(503,'billing_not_configured');
    if(origin&&origin!==publicOrigin)fail(403,'web_checkout_only');
    const b=await json(req,4096);if(!['monthly','yearly'].includes(b?.plan))fail(400,'invalid_plan');
    if(store.entitlement(user.id).plan!=='free')fail(409,'subscription_already_active');
    try{return send(200,{url:await billing.checkout(user,b.plan),mode:'test'});}catch(err){if(['subscription_already_active','checkout_pending'].includes(err.message))fail(409,err.message);throw err;}
   }
   return send(404,{error:'not_found'});
  }catch(e){if(res.headersSent){res.end();return;}return send(e instanceof HttpError?e.status:500,{error:e instanceof HttpError?e.message:'server_error'});}
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const env=process.env,key=keyFrom(env.ONEBYONE_DATA_KEY),store=openStore(env.DB_PATH||'data/onebyone.sqlite',key);
 const server=createApp({env,store});const port=Number(env.PORT||8787);
 server.listen(port,env.HOST||'127.0.0.1',()=>console.log('OneByOne pilot server on port '+port));
 for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>{store.close();process.exit(0);}));
}
