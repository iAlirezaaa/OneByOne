import test from 'node:test';
import assert from 'node:assert/strict';
import {plannerNotifications,reconcilePlannerNotifications} from '../public/assets/task-reminders.js';

test('native task reminders schedule once, replace changed times and cancel completed or disabled reminders',async()=>{
 const state={settings:{plannerZone:'America/New_York'},tasks:[
  {id:'work',title:'Work',date:'2026-03-08',start:'03:30'},
  {id:'gap',title:'Missing hour',date:'2026-03-08',start:'02:30'}
 ]};
 const now=Date.parse('2026-03-08T05:00:00Z');
 const pending=new Map([[1,{id:1}]]);
 const calls=[];
 const plugin={
  async getPending(){return {notifications:[...pending.values()]};},
  async schedule({notifications}){calls.push('schedule');for(const item of notifications)pending.set(item.id,item);},
  async cancel({notifications}){calls.push('cancel');for(const {id} of notifications)pending.delete(id);}
 };
 const initial=plannerNotifications(state,{task:'Reminder'},now);
 assert.equal(initial.length,1);
 assert.equal(initial[0].schedule.at.toISOString(),'2026-03-08T07:30:00.000Z');
 await reconcilePlannerNotifications(plugin,initial);
 await reconcilePlannerNotifications(plugin,initial);
 assert.deepEqual(calls,['schedule']);
 state.tasks[0].start='04:30';
 await reconcilePlannerNotifications(plugin,plannerNotifications(state,{task:'Reminder'},now));
 assert.deepEqual(calls,['schedule','cancel','schedule']);
 assert.equal(pending.size,2);
 state.tasks[0].done=true;
 await reconcilePlannerNotifications(plugin,plannerNotifications(state,{task:'Reminder'},now));
 await reconcilePlannerNotifications(plugin,[]);
 assert.deepEqual([...pending.keys()],[1]);
});

test('habit reminders respect completion, archives, and the 7-day window',()=>{
 const now=Date.parse('2026-03-08T05:00:00Z');
 const habit={id:'read',title:'Read',reminderTime:'08:00',dates:[],values:{}};
 const state={settings:{plannerZone:'America/New_York'},tasks:[],habits:[habit]};
 const upcoming=()=>plannerNotifications(state,{habit:'Habit reminder'},now);
 const initial=upcoming();
 assert.equal(initial.length,7);
 assert.equal(initial[0].schedule.at.toISOString(),'2026-03-08T12:00:00.000Z');
 habit.dates=['2026-03-08'];
 assert.deepEqual(upcoming(),initial.slice(1));
 habit.reminderTime='09:00';
 assert.equal(upcoming()[0].schedule.at.toISOString(),'2026-03-09T13:00:00.000Z');
 habit.archived=true;
 assert.deepEqual(upcoming(),[]);
});
