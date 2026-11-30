import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdirSync,chmodSync} from 'node:fs';
import {dirname} from 'node:path';
import {randomBytes,randomUUID,createHash,createCipheriv,createDecipheriv,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
const derive=promisify(scrypt);
export const hash=v=>createHash('sha256').update(v).digest('hex');
export const keyFrom=v=>{if(typeof v!=='string'||!/^[a-fA-F0-9]{64}$/.test(v))throw new Error('ONEBYONE_DATA_KEY must be 32 random bytes in hex');return Buffer.from(v,'hex');};
export function seal(data,key,context){
 const nonce=randomBytes(12),c=createCipheriv('aes-256-gcm',key,nonce);c.setAAD(Buffer.from(context));
 const out=Buffer.concat([c.update(data),c.final()]);return Buffer.concat([Buffer.from([1]),nonce,c.getAuthTag(),out]).toString('base64');
}
export function unseal(data,key,context){
 const b=Buffer.from(data,'base64');if(b.length<29||b[0]!==1)throw new Error('Invalid encrypted envelope');
 const c=createDecipheriv('aes-256-gcm',key,b.subarray(1,13));c.setAAD(Buffer.from(context));c.setAuthTag(b.subarray(13,29));
 return Buffer.concat([c.update(b.subarray(29)),c.final()]);
}
export async function passwordHash(password,salt=randomBytes(16)){
 const h=await derive(password,salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024});return salt.toString('hex')+':'+Buffer.from(h).toString('hex');
}
export async function verifyPassword(password,encoded){
 const [s,h]=encoded.split(':');if(!s||!h||h.length!==128)return false;
 const actual=Buffer.from((await passwordHash(password,Buffer.from(s,'hex'))).split(':')[1],'hex');return timingSafeEqual(actual,Buffer.from(h,'hex'));
}
export function openStore(path,key){
 if(path!==':memory:')mkdirSync(dirname(path),{recursive:true,mode:0o700});
 const db=new DatabaseSync(path);if(path!==':memory:')chmodSync(path,0o600);db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;');
 const version=db.prepare('PRAGMA user_version').get().user_version;
 if(version===0||version===1||version===2){db.exec('BEGIN IMMEDIATE');try{db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));db.exec('COMMIT');}catch(err){db.exec('ROLLBACK');db.close();throw err;}}
 else if(version!==3){db.close();throw new Error('Unsupported database schema');}
 const q=(s,...a)=>db.prepare(s).get(...a), run=(s,...a)=>db.prepare(s).run(...a), all=(s,...a)=>db.prepare(s).all(...a);
 const tx=f=>{db.exec('BEGIN IMMEDIATE');try{const v=f();db.exec('COMMIT');return v;}catch(e){db.exec('ROLLBACK');throw e;}};
 const context=(id,rev)=>'onebyone/workspace/'+id+'/'+rev;
 const read=row=>row?{revision:row.revision,state:JSON.parse(unseal(row.payload,key,context(row.user_id,row.revision))),updatedAt:row.updated_at??row.created_at}:null;
 function write(id,expected,state){
  return tx(()=>{
   const current=q('SELECT * FROM workspaces WHERE user_id=?',id),actual=current?.revision??0;
   if(actual!==expected)return {conflict:true,revision:actual};
   const revision=actual+1,now=Date.now(),payload=seal(Buffer.from(JSON.stringify(state)),key,context(id,revision));
   run('INSERT INTO workspaces VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,updated_at=excluded.updated_at',id,revision,payload,now);
   run('INSERT INTO workspace_backups VALUES(?,?,?,?)',id,revision,payload,now);
   run('DELETE FROM workspace_backups WHERE user_id=? AND revision NOT IN (SELECT revision FROM workspace_backups WHERE user_id=? ORDER BY revision DESC LIMIT 30)',id,id);
   return {revision,updatedAt:now};
  });
 }
 return {db,close:()=>db.close(),q,run,all,tx,
  createUser:(email,passwordHash)=>{const id=randomUUID();run('INSERT INTO users VALUES(?,?,?,?)',id,email,passwordHash,Date.now());return {id,email};},
  findUser:email=>q('SELECT * FROM users WHERE email=?',email),
  createSession:id=>{const token=randomBytes(32).toString('hex');run('DELETE FROM sessions WHERE expires_at<=?',Date.now());run('INSERT INTO sessions VALUES(?,?,?)',hash(token),id,Date.now()+7*86400000);return token;},
  session:token=>q('SELECT u.id,u.email FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token_hash=? AND s.expires_at>?',hash(token),Date.now()),
  revoke:token=>run('DELETE FROM sessions WHERE token_hash=?',hash(token)),
  workspace:id=>read(q('SELECT * FROM workspaces WHERE user_id=?',id)),
  write,backups:id=>all('SELECT revision,created_at FROM workspace_backups WHERE user_id=? ORDER BY revision DESC',id),
  snapshot:(id,revision)=>read(q('SELECT * FROM workspace_backups WHERE user_id=? AND revision=?',id,revision)),
  entitlement:id=>{const r=q("SELECT plan,status,expires_at FROM subscriptions WHERE user_id=? AND status IN ('active','trialing') AND expires_at>? ORDER BY expires_at DESC LIMIT 1",id,Date.now());return r?{plan:r.plan,status:r.status,expiresAt:r.expires_at}:{plan:'free',status:'inactive',expiresAt:null};}
 };
}
