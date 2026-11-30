import {cp,mkdir,rm,writeFile,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url)),out=resolve(root,'mobile/www');
const raw=process.env.ONEBYONE_API_ORIGIN||'';
let origin='';
if(raw){const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw new Error('ONEBYONE_API_ORIGIN must be an HTTPS origin');origin=u.origin;}
await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});
await cp(resolve(root,'public'),out,{recursive:true});
await writeFile(resolve(out,'assets/launch-config.js'),'export const launchConfig = '+JSON.stringify({native:true,apiOrigin:origin})+';\n');
console.log('Prepared native web assets: '+(origin?'configured pilot API':'offline-only')+'.');
