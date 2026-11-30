import { timeToMinutes } from './core.js';

export const taskFields = {
  title:'عنوان', next:'اولین قدم', trigger:'نشانهٔ شروع', date:'تاریخ',
  start:'ساعت شروع', estimate:'زمان تخمینی', actual:'زمان واقعی',
  priority:'اهمیت', energy:'انرژی', urgent:'فوریت', notes:'یادداشت',
  projectId:'پروژهٔ مرتبط', project:'نام پروژهٔ آزاد'
};

// Three-way merge: only fields changed by this form belong to the draft.
export function mergeTaskEdit(base, latest, draft, { done = [], remove = [], additions = [] } = {}) {
  if (!latest) return null;
  const task = { ...latest };
  const conflicts = [];
  const change = (label, before, current, value) => {
    if (current !== before && current !== value) conflicts.push([label, current, value]);
  };
  for (const [key, label] of Object.entries(taskFields)) {
    if (draft[key] === base[key]) continue;
    // For an already linked task, the free-text label is only a fallback.
    if (key === 'project' && draft.projectId) continue;
    change(label, base[key], latest[key], draft[key]);
    task[key] = draft[key];
  }
  // A project link and its saved display name describe one relationship.
  if (base.projectId !== draft.projectId && latest.projectId === base.projectId
      && latest.project !== base.project && !latest.projectId) {
    change(taskFields.project, base.project, latest.project, draft.project);
  }
  if (base.project !== draft.project && !draft.projectId && latest.projectId !== base.projectId) {
    change(taskFields.projectId, base.projectId, latest.projectId, draft.projectId);
    task.projectId = draft.projectId;
  }

  const current = new Map(latest.steps.map(s => [s.id, s]));
  const checked = new Set(done), removed = new Set(remove);
  for (const step of base.steps) {
    const now = current.get(step.id);
    if (removed.has(step.id)) {
      if (now) change('حذف قدم «'+step.title+'»', JSON.stringify(step), JSON.stringify(now), null);
      current.delete(step.id);
    } else if (checked.has(step.id) !== step.done) {
      if (!now) change('قدم «'+step.title+'»', step.done, null, checked.has(step.id));
      current.set(step.id, { ...(now || step), done: checked.has(step.id) });
    }
  }
  task.steps = [...current.values(), ...additions];
  return { task, conflicts };
}

export function scheduleError(task) {
  if (task.start && !task.date) return 'برای ساعت شروع، یک تاریخ هم انتخاب کن؛ یا ساعت را خالی بگذار.';
  if (task.start && timeToMinutes(task.start) + task.estimate > 1440)
    return 'این بازه از پایان روز عبور می‌کند. ساعت شروع یا زمان تخمینی را عوض کن.';
  return '';
}
