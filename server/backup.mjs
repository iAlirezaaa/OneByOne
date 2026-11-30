import {DatabaseSync,backup as sqliteBackup} from 'node:sqlite';
import {mkdir,readFile,writeFile,rm,mkdtemp,chmod,link} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,dirname,join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {seal,unseal,keyFrom} from './db.mjs';
const AAD='onebyone/database-backup/v1';
function validate(path){
 const db=new DatabaseSync(path,{readOnly:true});
 try{if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw new Error('Database integrity check failed');
 if(![1,2,3].includes(db.prepare('PRAGMA user_version').get().user_version))throw new Error('Unsupported database version');}finally{db.close();}
}
export async function createBackup(source,destination,key){
 const dir=await mkdtemp(join(tmpdir(),'onebyone-db-'));const tmp=join(dir,'snapshot.sqlite');
 try{
  const db=new DatabaseSync(source,{readOnly:true});
  try{await sqliteBackup(db,tmp);}finally{db.close();}
  validate(tmp);
  const encoded=seal(await readFile(tmp),key,AAD);
  await mkdir(dirname(destination),{recursive:true,mode:0o700});
  const out=destination+'.'+randomUUID()+'.tmp';
  try{await writeFile(out,JSON.stringify({format:'onebyone-db-backup',version:1,cipher:'AES-256-GCM',createdAt:new Date().toISOString(),data:encoded})+'\n',{mode:0o600,flag:'wx'});await link(out,destination);}finally{await rm(out,{force:true});}
 }finally{await rm(dir,{recursive:true,force:true});}
}
export async function restoreBackup(source,destination,key){
 const envelope=JSON.parse(await readFile(source,'utf8'));
 if(envelope.format!=='onebyone-db-backup'||envelope.version!==1||envelope.cipher!=='AES-256-GCM')throw new Error('Invalid backup format');
 const data=unseal(envelope.data,key,AAD),dir=dirname(destination);
 await mkdir(dir,{recursive:true,mode:0o700});
 const temp=destination+'.'+randomUUID()+'.tmp';
 try{await writeFile(temp,data,{mode:0o600,flag:'wx'});validate(temp);await link(temp,destination);await chmod(destination,0o600);}
 finally{await rm(temp,{force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [action,source,destination]=process.argv.slice(2);
 if(!source||!destination||!['create','restore'].includes(action))throw new Error('Usage: node server/backup.mjs create|restore SOURCE DESTINATION');
 const key=keyFrom(process.env.ONEBYONE_BACKUP_KEY);
 if(action==='create')await createBackup(resolve(source),resolve(destination),key);
 else await restoreBackup(resolve(source),resolve(destination),key);
 console.log('Verified '+action+' completed.');
}
