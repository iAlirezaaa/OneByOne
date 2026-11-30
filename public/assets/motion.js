// Motion communicates a state change; it never delays or commits a data mutation.
let lastRoute='',lastDate='';
export function animatePage(root,route,date,enabled){
 const changed=route!==lastRoute||(route==='today'&&date!==lastDate);
 lastRoute=route;lastDate=date;if(!changed||!enabled||typeof matchMedia!=='function'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const el=root.querySelector(route==='home'?'.landing':'#main');
 if(!el)return;
 el.classList.add(route==='home'?'flow-landing-enter':'flow-page-enter');
}
export function feedback(root,id,kind,enabled){
 if(!enabled||typeof matchMedia!=='function'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 for(const el of root.querySelectorAll('[data-task]')){
  if(el.dataset.task!==id)continue;
  el.classList.add(kind==='done'?'flow-task-done':'flow-task-change');
 }
 const chip=root.querySelector('#main .flow-priorities');
 if(chip&&kind==='done')chip.classList.add('flow-priority-updated');
}
