import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const r=JSON.parse(await readFile(new URL('../docs/ROADMAP.tasks.json',import.meta.url),'utf8'));
assert.equal(r.schema,1);assert(Array.isArray(r.phases)&&r.phases.length>0);assert(Array.isArray(r.tasks)&&r.tasks.length>0);
const phases=new Map(r.phases.map((p,i)=>[p.id,i])),byId=new Map(r.tasks.map(t=>[t.id,t]));
assert.equal(phases.size,r.phases.length,'duplicate phases');assert.equal(byId.size,r.tasks.length,'duplicate task IDs');
for(const t of r.tasks){
 assert.match(t.id,/^R[0-5]-\d{2}$/);assert.equal(t.phase,t.id.split('-')[0]);assert(phases.has(t.phase));
 assert(['P0','P1','P2'].includes(t.priority));assert(['todo','in_progress','blocked','done'].includes(t.status));
 assert(typeof t.title==='string'&&t.title.trim().length>0);assert(typeof t.acceptance==='string'&&t.acceptance.trim().length>20);
 assert(typeof t.role==='string'&&t.role.length);assert(Array.isArray(t.dependsOn));assert.equal(new Set(t.dependsOn).size,t.dependsOn.length);assert(Array.isArray(t.evidence));
 for(const id of t.dependsOn){assert(byId.has(id),'unknown dependency '+id);assert.notEqual(id,t.id);assert(phases.get(byId.get(id).phase)<=phases.get(t.phase),'dependency on later phase '+id);}
 if(t.status==='done'){assert(t.evidence.some(s=>typeof s==='string'&&s.trim().length>0),'done without evidence '+t.id);assert(t.dependsOn.every(id=>byId.get(id).status==='done'),'done before dependency '+t.id);}
 if(t.status==='blocked')assert(typeof t.blocker==='string'&&t.blocker.trim().length,'blocked without explanation '+t.id);
}
const visiting=new Set(),visited=new Set();function walk(id){if(visited.has(id))return;assert(!visiting.has(id),'dependency cycle '+id);visiting.add(id);for(const d of byId.get(id).dependsOn)walk(d);visiting.delete(id);visited.add(id);}
for(const id of byId.keys())walk(id);
const done=r.tasks.filter(t=>t.status==='done').length,critical=r.tasks.filter(t=>t.priority==='P0'&&t.status!=='done').length;
console.log('Roadmap valid: '+r.tasks.length+' tasks, '+done+' verified complete, '+critical+' P0 remaining.');
if(process.argv.includes('--check'))process.exit(0);
const ready=r.tasks.filter(t=>t.status==='todo'&&t.dependsOn.every(id=>byId.get(id).status==='done')).sort((a,b)=>a.priority.localeCompare(b.priority)||phases.get(a.phase)-phases.get(b.phase)||a.id.localeCompare(b.id));
console.log('Ready tasks (owner-dependent steps require owner authorization):');
for(const t of ready.slice(0,12))console.log(t.id+' '+t.priority+' ['+t.role+'] '+t.title+'\n  Acceptance: '+t.acceptance);
