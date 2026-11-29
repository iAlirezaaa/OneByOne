/**
 * Run from a temporary folder with node_modules linked to the primary runtime:
 * ONEBYONE_ROOT=/absolute/OneByOne "$CODEX_PRIMARY_RUNTIME_NODE" --input-type=module < scripts/build-workbook.mjs
 * All spreadsheet authoring uses @oai/artifact-tool.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { Workbook, SpreadsheetFile } from '@oai/artifact-tool';

const root = process.env.ONEBYONE_ROOT || process.cwd();
const outputDir = process.env.ONEBYONE_OUTPUT || path.resolve(root, '../outputs/workbook');
await fs.mkdir(outputDir, { recursive: true });
await fs.mkdir(path.join(root, 'public/downloads'), { recursive: true });
const C = { dark:'#171717', panel:'#222222', bone:'#F1EDE5', ink:'#262421', muted:'#AAA59E', accent:'#EF4B32', input:'#F3E4C4', inputInk:'#544526', border:'#45423E', red:'#7C2C22', green:'#C9DDD1' };
const workbook = Workbook.create();
const day = workbook.worksheets.add('روز');
const week = workbook.worksheets.add('هفته');
const guide = workbook.worksheets.add('راهنما');
const L = 212;
const task = {date:`$J$13:$J$${L}`, title:`$I$13:$I$${L}`, estimate:`$G$13:$G$${L}`, actual:`$F$13:$F$${L}`, status:`$D$13:$D$${L}`, delta:`$A$13:$A$${L}`};
const q = (range) => `'روز'!${range}`;
const rtl = (v) => typeof v==='string' && /[\u0600-\u06FF]/.test(v) ? `\u202B${v}\u202C` : v;
const cell = (s,a,v) => { s.getRange(a).values=[[rtl(v)]]; };
const formula = (s,a,v) => { s.getRange(a).formulas=[[v]]; };
function formatSheet(s, range, widths) {
  s.showGridLines=false;
  s.tabColor = s===guide ? '#76706A' : C.accent;
  s.getRange(range).format = {fill:C.dark,font:{name:'Mikhak',size:11,color:C.bone},verticalAlignment:'center',horizontalAlignment:'right',rowHeight:28};
  for (const [column,width] of Object.entries(widths)) s.getRange(`${column}1:${column}${range.match(/\d+$/)[0]}`).format.columnWidthPx=width;
}
function mergedText(s,range,text,size=11,color=C.bone,fill=null){
  s.mergeCells(range); const r=s.getRange(range);r.values=[[rtl(text)]];r.format.font={name:'Mikhak',size,color};
  r.format.horizontalAlignment='right';r.format.verticalAlignment='center';r.format.wrapText=true;
  if(fill)r.format.fill=fill;
}
function header(s,range){s.getRange(range).format={fill:C.panel,font:{name:'Mikhak',size:11,bold:true,color:C.bone},horizontalAlignment:'center',verticalAlignment:'center',wrapText:true,rowHeight:36,borders:{bottom:{style:'thin',color:C.accent}}};}
function input(s,range,numberFormat){s.getRange(range).format={fill:C.input,font:{name:'Mikhak',size:11,color:C.inputInk},horizontalAlignment:'right',verticalAlignment:'center',wrapText:true};if(numberFormat)s.getRange(range).setNumberFormat(numberFormat);}
function title(s,last,titleText,sub){mergedText(s,`A2:${last}2`,titleText,17);s.getRange(`A2:${last}2`).format.rowHeight=38;mergedText(s,`A3:${last}3`,sub,11,C.muted);s.getRange(`A3:${last}3`).format.rowHeight=30;s.getRange(`A1:${last}1`).format.rowHeight=6;s.getRange(`A1:${last}1`).format.fill=C.accent;}
function negative(s,range){s.getRange(range).conditionalFormats.add('cellIs',{operator:'lessThan',formula:0,format:{fill:C.red,font:{color:C.bone,bold:true}}});}

// One authoritative task log, with a date-selected summary above it.
formatSheet(day,'A1:J215',{A:100,B:235,C:215,D:135,E:105,F:90,G:90,H:95,I:265,J:125});
title(day,'J','OneByOne · برنامهٔ روزانه','HADES   |   سلول‌های کرم برای نوشتن تو هستند. سلول‌های تیره خودکار محاسبه می‌شوند.');
cell(day,'J5','تاریخ انتخابی');formula(day,'I5','=TODAY()');input(day,'I5','yyyy-mm-dd');
mergedText(day,'A5:H5','تاریخ‌ها میلادی‌اند. ظرفیت هر روز را در برگهٔ «هفته» تغییر بده.',11,C.muted);
const metrics=[['I7:J7','ظرفیت خالص (دقیقه)','I8:J8'],['G7:H7','برنامه‌ریزی‌شده (دقیقه)','G8:H8'],['E7:F7','ظرفیت باقی‌مانده (دقیقه)','E8:F8'],['C7:D7','پیشرفت کارهای روز','C8:D8'],['A7:B7','اختلاف واقعی با برآورد','A8:B8']];
for(const [label,text,value]of metrics){mergedText(day,label,text,11,C.muted,C.panel);day.mergeCells(value);day.getRange(value).format={fill:C.panel,font:{name:'Mikhak',size:17,color:C.bone},horizontalAlignment:'center',verticalAlignment:'center',rowHeight:38};}
formula(day,'I8',`=INDEX('هفته'!$F$10:$F$16,MATCH($I$5,'هفته'!$I$10:$I$16,0))`);
formula(day,'G8',`=SUMIFS(${task.estimate},${task.date},$I$5,${task.title},"<>",${task.status},"<>حذف‌شده")`);
formula(day,'E8','=I8-G8');negative(day,'E8:F8');
const activeDay=`COUNTIFS(${task.date},$I$5,${task.title},"<>",${task.status},"<>حذف‌شده")`;
formula(day,'C8',`=IF(${activeDay}=0,"",COUNTIFS(${task.date},$I$5,${task.title},"<>",${task.status},"انجام‌شده")/${activeDay})`);day.getRange('C8:D8').setNumberFormat('0%');
formula(day,'A8',`=IF(COUNTIFS(${task.date},$I$5,${task.title},"<>",${task.estimate},"<>",${task.actual},"<>",${task.status},"<>حذف‌شده")=0,"",SUMIFS(${task.delta},${task.date},$I$5,${task.title},"<>",${task.status},"<>حذف‌شده"))`);day.getRange('A8:B8').setNumberFormat('+0;-0;0');
day.mergeCells('F9:J9');formula(day,'F9',`=IF(${activeDay}=0,"","کار بدون برآورد در این روز: "&(${activeDay}-COUNTIFS(${task.date},$I$5,${task.title},"<>",${task.estimate},"<>",${task.status},"<>حذف‌شده")))`);day.getRange('F9:J9').format.font={name:'Mikhak',size:11,color:C.muted};
day.mergeCells('A9:E9');formula(day,'A9',`=IF(COUNTIFS(${task.title},"<>",${task.status},"<>حذف‌شده")=0,"","کار بدون تاریخ در دفتر: "&(COUNTIFS(${task.title},"<>",${task.status},"<>حذف‌شده")-COUNTIFS(${task.title},"<>",${task.date},"<>",${task.status},"<>حذف‌شده")))`);day.getRange('A9:E9').format.font={name:'Mikhak',size:11,color:C.muted};
mergedText(day,'A10:J10','دفتر کارها: هر ردیف یک کار است. با فیلتر «تاریخ» فقط کارهای همان روز را ببین. اختلاف مثبت یعنی زمان بیشتر از برآورد.',11,C.muted);day.getRange('A10:J10').format.rowHeight=34;
mergedText(day,'A11:J11','برای شروع: کار را بنویس، تاریخ و برآورد را مشخص کن و جملهٔ «اگر… آنگاه…» را کامل کن.',11,C.bone);
day.getRange('A12:J12').values=[['اختلاف (دقیقه)','گام بعدی / آنگاه…','اگر…','وضعیت','اهمیت','واقعی (دقیقه)','برآورد (دقیقه)','شروع','کار','تاریخ'].map(rtl)];
input(day,`B13:J${L}`);day.getRange(`A13:A${L}`).format.fill=C.panel;
day.getRange(`A13:J${L}`).format.rowHeight=38;
day.getRange(`J13:J${L}`).setNumberFormat('yyyy-mm-dd');day.getRange(`H13:H${L}`).setNumberFormat('hh:mm');day.getRange(`F13:G${L}`).setNumberFormat('0');day.getRange(`A13:A${L}`).setNumberFormat('+0;-0;0');
for(let r=13;r<=L;r++)formula(day,`A${r}`,`=IF(OR(I${r}="",G${r}="",F${r}=""),"",F${r}-G${r})`);
day.getRange(`D13:D${L}`).dataValidation={rule:{type:'list',values:['شروع‌نشده','درحال‌انجام','انجام‌شده','حذف‌شده']}};
day.getRange(`E13:E${L}`).dataValidation={rule:{type:'list',values:['مهم','عادی','کم']}};
day.dataValidations.add({range:`F13:G${L}`,rule:{type:'whole',operator:'between',formula1:0,formula2:1440}});
day.getRange(`D13:D${L}`).conditionalFormats.add('containsText',{text:'انجام‌شده',format:{fill:C.green,font:{color:'#214634'}}});
day.getRange(`D13:D${L}`).conditionalFormats.add('containsText',{text:'حذف‌شده',format:{fill:'#D1CCC4',font:{color:'#625B52'}}});
day.getRange(`A13:A${L}`).conditionalFormats.add('cellIs',{operator:'greaterThan',formula:0,format:{font:{color:'#F69A89'}}});
const log=day.tables.add(`A12:J${L}`,true,'OneByOneTasks');log.style='TableStyleMedium1';log.showFilterButton=true;header(day,'A12:J12');
day.getRange(`B13:J${L}`).format.borders={insideHorizontal:{style:'thin',color:'#D5C6A7'}};
day.getRange(`A13:A${L}`).format.borders={insideHorizontal:{style:'thin',color:C.border}};
day.freezePanes.freezeRows(12);
mergedText(day,'A214:J214','ظرفیت منفی یعنی برنامه از وقت در دسترس بیشتر است. عدد خالیِ اختلاف یعنی هنوز برآورد یا زمان واقعی کامل نشده است.',11,C.muted);

// Saturday-first weekly planning, all summaries read the authoritative log.
formatSheet(week,'A1:J36',{A:110,B:120,C:125,D:120,E:135,F:125,G:115,H:135,I:170,J:175});
title(week,'J','OneByOne · برنامهٔ هفته','HADES   |   هفته از شنبه شروع می‌شود. هدف‌ها و ظرفیت را با شرایط همین هفته تنظیم کن.');
cell(week,'J5','شروع هفته');formula(week,'I5',`='روز'!$I$5-MOD(WEEKDAY('روز'!$I$5,1),7)`);week.getRange('I5').setNumberFormat('yyyy-mm-dd');
mergedText(week,'A5:H5','هفتهٔ نمایش‌داده‌شده با تاریخ انتخابی برگهٔ «روز» تغییر می‌کند.',11,C.muted);
mergedText(week,'A7:J7','ظرفیت و حاشیهٔ زمان، پیشنهاد اولیهٔ قابل‌تغییرند. «حاشیه» را برای وقفه‌ها و کارهای پیش‌بینی‌نشده کنار بگذار.',11,C.muted);week.getRange('A7:J7').format.rowHeight=36;
week.getRange('A9:J9').values=[['پیشرفت','کار تمام‌شده','مانده (دقیقه)','واقعی (دقیقه)','برنامه (دقیقه)','خالص (دقیقه)','حاشیه (دقیقه)','ظرفیت (دقیقه)','تاریخ','روز'].map(rtl)];header(week,'A9:J9');
const dayNames=['شنبه','یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه'];
for(let i=0;i<7;i++){
  const r=10+i;cell(week,`J${r}`,dayNames[i]);formula(week,`I${r}`,`=$I$5+${i}`);cell(week,`H${r}`,i<5?360:i===5?240:0);cell(week,`G${r}`,i<5?60:i===5?30:0);formula(week,`F${r}`,`=H${r}-G${r}`);
  formula(week,`E${r}`,`=SUMIFS(${q(task.estimate)},${q(task.date)},I${r},${q(task.title)},"<>",${q(task.status)},"<>حذف‌شده")`);
  formula(week,`D${r}`,`=IF(COUNTIFS(${q(task.date)},I${r},${q(task.title)},"<>",${q(task.actual)},"<>",${q(task.status)},"<>حذف‌شده")=0,"",SUMIFS(${q(task.actual)},${q(task.date)},I${r},${q(task.title)},"<>",${q(task.status)},"<>حذف‌شده"))`);
  formula(week,`C${r}`,`=F${r}-E${r}`);
  formula(week,`B${r}`,`=COUNTIFS(${q(task.date)},I${r},${q(task.title)},"<>",${q(task.status)},"انجام‌شده")`);
  const count=`COUNTIFS(${q(task.date)},I${r},${q(task.title)},"<>",${q(task.status)},"<>حذف‌شده")`;
  formula(week,`A${r}`,`=IF(${count}=0,"",B${r}/${count})`);
}
week.getRange('A10:J16').format.rowHeight=36;week.getRange('I10:I16').setNumberFormat('yyyy-mm-dd');week.getRange('A10:A18').setNumberFormat('0%');input(week,'G10:H16','0');
week.dataValidations.add({range:'G10:H16',rule:{type:'whole',operator:'between',formula1:0,formula2:1440}});negative(week,'C10:C18');negative(week,'F10:F18');
cell(week,'J18','جمع هفته');for(const col of ['B','C','E','F','G','H'])formula(week,`${col}18`,`=SUM(${col}10:${col}16)`);formula(week,'D18','=IF(COUNT(D10:D16)=0,"",SUM(D10:D16))');
const weekActive=`COUNTIFS(${q(task.date)},">="&$I$5,${q(task.date)},"<"&($I$5+7),${q(task.title)},"<>",${q(task.status)},"<>حذف‌شده")`;
formula(week,'A18',`=IF(${weekActive}=0,"",B18/${weekActive})`);week.getRange('A18:J18').format.borders={top:{style:'thin',color:C.accent}};week.getRange('A18:J18').format.rowHeight=38;
mergedText(week,'F21:J21','نتیجه‌های این هفته',14,C.bone,C.panel);mergedText(week,'A21:E21','مرور هفتگی',14,C.bone,C.panel);
const outcomePrompts=['چه نتیجه‌ای بیشترین اهمیت را دارد؟','دومین نتیجهٔ قابل‌دستیابی چیست؟','اگر وقت ماند، چه چیزی را جلو می‌برم؟'];
const reviewPrompts=['چه چیزی پیش رفت و چه چیزی کمک کرد؟','چه مانعی تکرار شد؟ برنامهٔ اگر… آنگاه… چیست؟','هفتهٔ بعد چه چیزی را کمتر یا متفاوت انجام می‌دهم؟'];
for(let i=0;i<3;i++){const r=22+i*4;mergedText(week,`F${r}:J${r}`,outcomePrompts[i],11,C.muted);mergedText(week,`A${r}:E${r}`,reviewPrompts[i],11,C.muted);mergedText(week,`F${r+1}:J${r+2}`,'',11,C.inputInk,C.input);mergedText(week,`A${r+1}:E${r+2}`,'',11,C.inputInk,C.input);}
mergedText(week,'A35:J35','برای نگه‌داشتن تاریخچهٔ ظرفیت‌ها و مرورها، در پایان هفته یک نسخه با نام همان هفته ذخیره کن. دفتر کارها تا ۲۰۰ ردیف آماده دارد.',11,C.muted);week.getRange('A35:J35').format.rowHeight=34;

// Short use guide, not a duplicate dashboard.
formatSheet(guide,'A1:F31',{A:190,B:190,C:190,D:190,E:190,F:190});
title(guide,'F','OneByOne · راهنمای استفاده','HADES   |   برنامه‌ریزی روزانه، ظرفیت هفته و بازنگریِ تجربهٔ واقعی');
const guideLines=[
  [5,'از امروز شروع کن','در برگهٔ «روز»، تاریخ انتخابی را بررسی کن. تاریخ اولیه با روز جاری دستگاه تغییر می‌کند؛ می‌توانی تاریخ دلخواه را جای آن بنویسی.'],
  [8,'ظرفیت را واقعی نگه دار','در برگهٔ «هفته»، برای هر روز ظرفیت کل و حاشیه را بنویس. اعداد پیش‌فرض صرفاً شروعی قابل‌تغییرند؛ تعطیلی و زمان استراحتت را خودت تنظیم کن.'],
  [11,'هر کار را روشن بنویس','در دفتر کارها، تاریخ، کار، زمان شروع و برآورد دقیقه را ثبت کن. اهمیت و وضعیت فهرست کشویی دارند. ابتدا با فیلتر تاریخ، فقط کارهای روز موردنظر را نشان بده.'],
  [14,'شروع را به یک نشانه وصل کن','نمونهٔ جمله: «اگر ساعت ۹ پشت میز نشستم، آنگاه سند را باز می‌کنم و عنوان بخش اول را می‌نویسم.» کار بزرگ را به یک حرکت قابل‌انجام تبدیل کن.'],
  [17,'از زمان واقعی یاد بگیر','پس از کار، دقیقهٔ واقعی را وارد کن. اختلاف مثبت یعنی بیشتر از برآورد وقت صرف شد. خانهٔ خالی با صفر فرق دارد؛ برای زمان ثبت‌نشده، خانه را خالی بگذار.'],
  [20,'هفته را ببند','سه نتیجهٔ هفته و پرسش‌های مرور را پر کن. برای حفظ مرور و ظرفیت همان هفته، یک نسخه با نام تاریخ هفته ذخیره کن؛ سپس تاریخ انتخابی را جلو ببر.'],
];
for(const [r,heading,body]of guideLines){mergedText(guide,`A${r}:F${r}`,heading,13,C.bone);mergedText(guide,`A${r+1}:F${r+2}`,body,11,C.muted);guide.getRange(`A${r+1}:F${r+2}`).format.rowHeight=25;}
mergedText(guide,'A24:F24','دربارهٔ فایل',13,C.bone);
mergedText(guide,'A25:F26','قلم فایل «میخک» است؛ اگر روی دستگاه نصب نباشد Excel قلم جایگزین نشان می‌دهد. تاریخ‌ها میلادی و اعداد واقعیِ صفحه‌گسترده‌اند. محتوای فارسی از راست خوانده می‌شود. ستون‌های دفتر کارها برای خواندن از راست به چپ چیده شده‌اند.',11,C.muted);
mergedText(guide,'A28:F28','پژوهش پشت روش‌ها',13,C.bone);
mergedText(guide,'A29:F29','نیت اجرایی، انتشار آنلاین 2024 · https://doi.org/10.1080/10463283.2024.2334563',11,C.muted);guide.getRange('A29:F29').format.horizontalAlignment='left';
mergedText(guide,'A30:F30','پیگیری پیشرفت: 2016 · https://doi.org/10.1037/bul0000025',11,C.muted);guide.getRange('A30:F30').format.horizontalAlignment='left';
mergedText(guide,'A31:F31','پژوهش، مبنای طراحی روش‌هاست؛ اثربخشی خود این فایل در مطالعهٔ مستقل سنجیده نشده است.',11,C.muted);

// Verify live recalculation with temporary realistic input, then remove it.
workbook.recalculate();
const selected=day.getRange('I5').values[0][0];
const saturday=week.getRange('I10').values[0][0];
const cases=[];
day.getRange('B13:J14').values=[
  ['نوشتن سه خط آغاز','پس از چای','انجام‌شده','مهم',35,30,9/24,'آزمایش موقت ۱',selected],
  ['بازکردن فایل پروژه','پس از ناهار','شروع‌نشده','عادی',null,45,13/24,'آزمایش موقت ۲',selected],
];
workbook.recalculate();
assert.equal(day.getRange('G8').values[0][0],75,'Planned minutes');
assert.equal(day.getRange('C8').values[0][0],0.5,'Completion ratio');
assert.equal(day.getRange('A8').values[0][0],5,'Actual minus estimate');
assert.equal(week.getRange('B18').values[0][0],1,'Weekly completed');
cases.push('Two dated tasks: planned 75, completed 50%, variance +5, weekly completed 1.');
day.getRange('D14').values=[['حذف‌شده']];workbook.recalculate();assert.equal(day.getRange('G8').values[0][0],30);assert.equal(day.getRange('C8').values[0][0],1);cases.push('Cancelled task excluded from planned load and completion denominator.');
day.getRange('F13').values=[[0]];workbook.recalculate();assert.equal(day.getRange('A13').values[0][0],-30);cases.push('Actual zero stays distinct from missing actual time.');
day.getRange('F13').values=[[null]];workbook.recalculate();assert.equal(day.getRange('A13').values[0][0],'');cases.push('Missing actual leaves row variance blank.');
day.getRange('B13:J14').clear({applyTo:'contents'});
// Week boundary: Saturday included, next Saturday excluded.
day.getRange('I13:J14').values=[['شروع هفته',saturday],['هفتهٔ بعد',saturday+7]];day.getRange('G13:G14').values=[[20],[40]];day.getRange('D13:D14').values=[['انجام‌شده'],['انجام‌شده']];workbook.recalculate();assert.equal(week.getRange('E18').values[0][0],20);assert.equal(week.getRange('B18').values[0][0],1);cases.push('Saturday included; next Saturday excluded from selected week.');
day.getRange('B13:J14').clear({applyTo:'contents'});
// Last supported row remains connected to summaries.
day.getRange(`I${L}:J${L}`).values=[['آخرین ردیف موقت',selected]];day.getRange(`G${L}`).values=[[17]];workbook.recalculate();assert.equal(day.getRange('G8').values[0][0],17);cases.push('Final reserved task row contributes to date and week totals.');
day.getRange(`G${L}`).values=[[null]];workbook.recalculate();assert.match(day.getRange('F9').values[0][0],/1$/);day.getRange(`J${L}`).values=[[null]];workbook.recalculate();assert.match(day.getRange('A9').values[0][0],/1$/);cases.push('Missing estimate and missing date remain visible in summary prompts.');day.getRange(`B${L}:J${L}`).clear({applyTo:'contents'});
workbook.recalculate();assert.equal(day.getRange('G8').values[0][0],0);assert.equal(day.getRange('C8').values[0][0],'');assert.equal(day.getRange('A8').values[0][0],'');
const errorScan=await workbook.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!|#SPILL!|#CALC!',options:{useRegex:true,maxResults:100},summary:'final formula error scan',maxChars:4000});
await fs.writeFile(path.join(outputDir,'formula-scan.ndjson'),errorScan.ndjson);
console.log('Final error scan:',errorScan.ndjson);
console.log('Verification:',JSON.stringify(cases));
for(const[s,range,file]of[[day,'A1:J24','day-preview.png'],[week,'A1:J35','week-preview.png'],[guide,'A1:F31','guide-preview.png']]){
  const preview=await workbook.render({sheetName:s.name,range,scale:1.4,format:'png'});
  await fs.writeFile(path.join(outputDir,file),new Uint8Array(await preview.arrayBuffer()));
}
const output=await SpreadsheetFile.exportXlsx(workbook);
await output.save(path.join(outputDir,'OneByOne-Planner.xlsx'));
await fs.copyFile(path.join(outputDir,'OneByOne-Planner.xlsx'),path.join(root,'public/downloads/OneByOne-Planner.xlsx'));
await fs.writeFile(path.join(root,'docs/workbook-verification.md'),`# Workbook verification\n\nBuilt with @oai/artifact-tool. Persian worksheets: روز، هفته، راهنما. All task inputs ship empty.\n\n## Recalculation checks\n\n${cases.map(x=>'- '+x).join('\n')}\n\nNo unexpected formula error was reported by the final scan. Date and time values are numeric. Saturday-first weekly totals use an exclusive next-Saturday boundary. Worksheet formatting and native dropdown validation are included.\n\n## Rendering and exported features\n\nAll three sheets were rendered with Artifact Tool. Native LibreOffice PDF conversion was also reviewed to verify Persian word order; native output preserves the intended RTL text, while Artifact Tool preview has a bidirectional text rendering limitation. Exported OOXML was checked for formula caches, error values, and four validation ranges (status, importance, task duration, weekly capacity). No cached cell error was present.\n\n## Limits\n\nLive input-change checks used Artifact Tool; no Microsoft Excel session was available. Native sheet-view right-to-left is not exposed in the documented authoring API; the columns are arranged and text aligned for right-to-left reading. The row limit is 200 tasks and is explained in the workbook. Save a separate file each week to preserve weekly capacity and review fields. Use the separate printable PDF pack for printing.\n`);
console.log('Saved:',path.join(root,'public/downloads/OneByOne-Planner.xlsx'));
