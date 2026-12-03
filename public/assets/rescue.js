import {timeToMinutes, minutesToTime} from './core.js';

export function rescuePlan(tasks, date, now, budget, choices = {}) {
  const end = Math.min(1440, now + budget);
  const open = tasks.filter(task => task.date === date && !task.done);
  const fixed = open.filter(task => task.start && timeToMinutes(task.start) + Math.max(1,task.estimate) > now);
  const occupied = fixed.map(task => {
    const start = timeToMinutes(task.start);
    return [start, start + Math.max(1,task.estimate)];
  });
  const rank = {important:0, normal:1, low:2};
  const rows = open.filter(task => !fixed.includes(task)).sort((a,b) => rank[a.priority]-rank[b.priority]);
  const changes = rows.map(task => {
    const choice = choices[task.id] || {};
    const minutes = choice.minutes ?? Math.max(1,task.estimate);
    let start = now;
    for (const [left,right] of occupied.sort((a,b)=>a[0]-b[0])) {
      if (start + minutes <= left) break;
      if (start < right) start = right;
    }
    const fits = start + minutes <= end;
    const keep = choice.keep ?? fits;
    if (keep && fits) occupied.push([start,start+minutes]);
    return {task,minutes,keep,start:keep && fits ? minutesToTime(start) : '',invalid:keep && !fits};
  });
  return {fixed,changes};
}
export function applyRescue(state, changes, date, tomorrow) {
  const entries = changes.map(({task, keep, start, minutes}) => {
    const before = {date:task.date, start:task.start, estimate:task.estimate};
    const after = {date:keep ? date : tomorrow, start, estimate:keep ? minutes : task.estimate};
    Object.assign(task, after);
    return {id:task.id, before, after};
  });
  const first = changes.filter(row=>row.keep).sort((a,b)=>a.start.localeCompare(b.start))[0];
  state.lastRescue = {date, firstId:first?.task.id || '', entries};
}

export function undoRescue(state) {
  const tasks = new Map(state.tasks.map(task=>[task.id,task]));
  let skipped = 0;
  for (const {id,before,after} of state.lastRescue.entries) {
    const task = tasks.get(id);
    if (!task || !Object.keys(after).every(key=>task[key]===after[key])) {
      skipped++;
      continue;
    }
    Object.assign(task,before);
  }
  delete state.lastRescue;
  return skipped;
}
