import {pick} from './world.js';

export function weekSummary(state,dates) {
  const days=dates.map(date=>({date,count:0,done:0,minutes:0}));
  const index=new Map(days.map(day=>[day.date,day]));
  for(const task of state.tasks){
    const day=index.get(task.date);
    if(day){day.count++;if(task.done)day.done++;}
  }
  for(const session of state.sessions){
    const day=index.get(session.date);
    if(day)day.minutes+=session.minutes;
  }
  return days;
}

export async function drawWeek(canvas,days,locale='fa'){
  const t=(fa,en,ru)=>pick(locale,fa,en,ru);
  const number=new Intl.NumberFormat(locale);
  const fa=value=>number.format(value);
  const dateLabel=(date,options)=>new Intl.DateTimeFormat(locale,{weekday:'short',month:'short',day:'numeric',...options}).format(new Date(date+'T12:00:00'));
  await document.fonts.load('36px Mikhak');
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#f1ede5';ctx.fillRect(0,0,960,760);
  const label=(value,x,y,size,color='#212221')=>{
    ctx.font=size+'px Mikhak';ctx.direction=locale==='fa'?'rtl':'ltr';ctx.textAlign='right';ctx.fillStyle=color;ctx.fillText(value,x,y);
  };
  label(t('هفتهٔ من در یکی‌یکی','My week in OneByOne','Моя неделя в OneByOne'),888,105,64);
  label(dateLabel(days[0].date,{weekday:undefined})+t(' تا ',' – ',' – ')+dateLabel(days[6].date,{weekday:undefined,year:'numeric'}),888,179,34);
  const sum=key=>days.reduce((total,d)=>total+d[key],0);
  label(fa(sum('done'))+t(' کار انجام‌شده از ',' completed out of ',' выполнено из ')+fa(sum('count'))+t(' کار',' tasks',' задач'),888,288,48);
  label(fa(sum('minutes'))+t(' دقیقه تمرکز ثبت‌شده',' minutes of focus',' мин концентрации'),888,359,48);
  const max=Math.max(1,...days.map(d=>d.done));
  days.forEach((day,i)=>{
    const x=locale==='fa'?828-i*122:96+i*122,height=100*day.done/max;
    ctx.fillStyle='#d5cec2';ctx.fillRect(x-54,538,58,3);
    ctx.fillStyle='#e44732';ctx.fillRect(x-54,538-height,58,height);
    label(fa(day.done),x-12,525-height,25);
    label(dateLabel(day.date,{month:undefined,day:undefined}),x+14,587,22);
  });
  label(t('کارهای انجام‌شده بر اساس روز برنامه','Completed tasks by scheduled day','Завершённые задачи по дням плана'),888,655,26);
  ctx.direction='ltr';ctx.textAlign='left';ctx.font='bold 30px sans-serif';ctx.fillStyle='#212221';ctx.fillText('onebyone. / HADES',56,708);
}
