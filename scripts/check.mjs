import { readFile, stat } from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const required=['public/index.html','public/assets/app.js','public/assets/core.js','public/assets/week-studio.js','public/assets/daily-guide.js','public/assets/rhythm.js','public/assets/compass.js','public/assets/integration.js','public/assets/transfer.js','public/assets/jalali.js','public/assets/world.js','public/assets/flow.js','public/assets/motion.js','public/assets/style.css','public/assets/methods.json','public/assets/fonts/Mikhak-Regular.woff2','public/assets/fonts/Mikhak-Medium.woff2','public/assets/fonts/Mikhak-OFL.txt','public/downloads/OneByOne-Planner.xlsx','public/downloads/OneByOne-Print-Planner.pdf','public/downloads/OneByOne-Obsidian.zip','public/sw.js','public/manifest.webmanifest'];
for(const p of required){const s=await stat(path.join(root,p));assert(s.size>0,`${p} is empty`);}
const app=await readFile(path.join(root,'public/assets/app.js'),'utf8');
const html=await readFile(path.join(root,'public/index.html'),'utf8');
assert(html.includes('lang="fa" dir="rtl"'));
assert(!/(?:src|href)="\/assets\//.test(html),'Absolute asset URL breaks GitHub repository hosting.');
for(const match of app.matchAll(/href="\.\/(downloads\/[^" ]+)"/g))await stat(path.join(root,'public',match[1]));
const worker=await readFile(path.join(root,'public/sw.js'),'utf8');
assert(worker.includes("'./assets/week-studio.js'"),'Week Studio must be available offline.');
assert(worker.includes('self.registration.scope'),'Service worker must isolate app scope.');
assert(worker.includes("'./assets/daily-guide.js'"),'Daily guide must be available offline.');
for(const f of ['public/assets/app.js','public/assets/core.js','public/assets/week-studio.js','public/assets/daily-guide.js','public/sw.js'])execFileSync(process.execPath,['--check',path.join(root,f)]);
assert(worker.includes("'./assets/rhythm.js'"),'Habit and mood tools must work offline.');
execFileSync(process.execPath,['--check',path.join(root,'public/assets/rhythm.js')]);
assert(worker.includes("'./assets/compass.js'"),'Compass must work offline.');
execFileSync(process.execPath,['--check',path.join(root,'public/assets/compass.js')]);
assert(worker.includes("'./assets/integration.js'"),'Integrated views must work offline.');
execFileSync(process.execPath,['--check',path.join(root,'public/assets/integration.js')]);
assert(worker.includes("'./assets/transfer.js'"),'Transfer must be available offline.');
execFileSync(process.execPath,['--check',path.join(root,'public/assets/transfer.js')]);
assert(worker.includes("'./assets/jalali.js'"),'Persian date picker must be available offline.');
execFileSync(process.execPath,['--check',path.join(root,'public/assets/jalali.js')]);
for(const f of ['flow.js','motion.js']){assert(worker.includes("'./assets/"+f+"'"));execFileSync(process.execPath,['--check',path.join(root,'public/assets',f)]);}
const methods=JSON.parse(await readFile(path.join(root,'public/assets/methods.json'),'utf8'));
assert(methods.length>=7);
for(const m of methods){assert(m.id&&m.nameFa&&m.cautionFa);assert(m.stepsFa.length===3);assert(m.citations.length);for(const c of m.citations)assert(new URL(c.url).protocol==='https:');}
console.log(`Verified ${required.length} required assets, ${methods.length} sourced methods, repository-relative links, and all download targets.`);

assert(worker.includes("'./assets/world.js'"));execFileSync(process.execPath,['--check',path.join(root,'public/assets/world.js')]);
