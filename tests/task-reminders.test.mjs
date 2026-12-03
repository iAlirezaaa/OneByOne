import test from 'node:test';
import assert from 'node:assert/strict';
import {taskNotifications,reconcileTaskNotifications} from '../public/assets/task-reminders.js';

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
 const initial=taskNotifications(state,'Reminder',now);
 assert.equal(initial.length,1);
 assert.equal(initial[0].schedule.at.toISOString(),'2026-03-08T07:30:00.000Z');
 await reconcileTaskNotifications(plugin,initial);
 await reconcileTaskNotifications(plugin,initial);
 assert.deepEqual(calls,['schedule']);
 state.tasks[0].start='04:30';
 await reconcileTaskNotifications(plugin,taskNotifications(state,'Reminder',now));
 assert.deepEqual(calls,['schedule','cancel','schedule']);
 assert.equal(pending.size,2);
 state.tasks[0].done=true;
 await reconcileTaskNotifications(plugin,taskNotifications(state,'Reminder',now));
 await reconcileTaskNotifications(plugin,[]);
 assert.deepEqual([...pending.keys()],[1]);
});
