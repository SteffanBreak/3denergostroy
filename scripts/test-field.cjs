// Check source-only locations, field notes, privacy and separation from inventory.
'use strict';
const run=require('./browser-probe.cjs');
function inspect(){
 const errors=[],check=(ok,msg)=>{if(!ok)errors.push(msg)};
 const dialog=()=>root.querySelector('dialog.drawing-check[open]');
 const get=k=>dialog()?.querySelector('[data-check="'+k+'"]');
 const set=(node,value)=>{node.value=value;for(const t of ['input','change'])node.dispatchEvent(new Event(t,{bubbles:true}))};
 const start=()=>{
  reviewQueue();
  const btn=root.querySelector('.review-dialog[open] .field-review');
  if(!btn){check(false,'Missing review of uncertain drawing locations');return false}
  btn.click();return true;
 };
 const base=snapshotLayout(1),before=JSON.stringify(directoryData(staffPlans()));
 if(!start())return {errors};
 check(get('kind').value==='field'&&!get('finding'),'field view is read-only');
 let count=0,green=0;
 for(const f of plans){
  set(get('floor'),f.n);
  const options=[...get('object').options];
  check(options.length&&options.every(o=>o.value.startsWith(f.n+'-')),'wrong floor');
  for(const [i,o] of options.entries()){
   check(o.textContent.startsWith('№'+(i+1)+' · '),'Paper reference '+o.value);
   count++;set(get('object'),o.value);
   check(!!dialog().querySelector('.drawing-alert').textContent,'no question '+o.value);
   if(o.value.startsWith('4-green-')){
    green++;
    check(!get('model')&&!get('plan')&&!siteById.has(o.value)&&!outletOrigins.has(o.value),'green square promoted to inventory');
    const [x,y]=drawingIssues.find(it=>it.id===o.value).pixel;
    const point=drawingPixel(f,[x,y]),[l,t,r,b]=f.bounds;
    check(Math.abs((point[0]-l)/(r-l)*2436-x)<.1&&Math.abs((point[1]-t)/(b-t)*2096-y)<.1,'pixel projection');
   }
  }
 }
 check(green===7&&count>=20,'field coverage '+green+' / '+count);
 set(get('floor'),3);set(get('object'),'3-m122');
 check(dialog().textContent.includes('8-07,08'),'unsigned label in 303');
 // Changing the type on a known object must not jump to the first question
 // on that floor. The user may also choose another related question.
 const selectSource=(type,id)=>{
  set(get('floor'),id[0]);set(get('kind'),type);set(get('object'),id);
  check(get('object').value===id,'source missing '+id);
 };
 const links=()=>[...dialog().querySelectorAll('[data-question]')];
 for(const [type,id,question] of [['door','5-d39','5-d39'],['room','3-r17','3-r24'],
   ['door','3-d14','3-r5'],['door','5-d35','5-r23'],['room','4-r6','4-green-405'],
   ['room','3-r25','3-m71'],['outlet','513-Б3','5-r5'],['outlet','5-m49','5-m41'],
   ['outlet','3-m132','3-m130'],['outlet','3-m70','3-m71']]){
  selectSource(type,id);
  check(links().some(link=>link.dataset.question===question),'no question link '+id);
  set(get('kind'),'field');check(get('object').value===question,'unrelated question on '+id);
 }
 selectSource('room','5-r5');
 check(links().length===2,'513 and separate space must remain distinct');
 links().find(link=>link.dataset.question==='5-m41')?.click();
 check(get('kind').value==='field'&&get('object').value==='5-m41'&&!links().length,'choose adjacent room question');
 selectSource('room','3-r2');check(!links().length,'unrelated source has question');
 selectSource('door','3-d40');
 const peer=()=>dialog().querySelector('[data-check=paired]');
 const finding=()=>dialog().querySelector('.drawing-info').innerText;
 check(peer()?.textContent.includes('№11')&&finding().includes('39 см')&&finding().includes('126 см'),'Small leaf mistaken for a 39 cm passage');
 peer()?.click();
 check(get('object').value==='3-d10'&&peer()?.textContent.includes('№41')&&finding().includes('126 см'),'Reverse paired leaf link');
 selectSource('door','3-d24');check(!peer(),'Adjacent stall must not become a double door');
 selectSource('door','5-d39');check(!peer(),'Single glass door linked to second leaf');
 dialog().close();
 const panel=dom('div'),heading=dom('h3');
 doorCard(panel,heading,siteById.get('4-d48'));
 check(heading.textContent.includes('Створка №49')&&panel.textContent.includes('№25')&&panel.textContent.includes('106 см'),'Door card lost full span');
 check(JSON.stringify(base)===JSON.stringify(snapshotLayout(1)),'review changed inventory');
 startEditing();start();set(get('floor'),4);set(get('object'),'4-green-405');
 const id=get('object').value;
 check(id==='4-green-405','405 item missing');
 set(get('outcome'),'checked');
 check(!checks['drawing:'+id]?.status||checks['drawing:'+id].status==='pending','unchecked confirmation');
 get('next').click();
 check(get('object').value===id&&document.activeElement===get('reviewer'),'incomplete question skipped');
 set(get('object'),id);
 set(get('outcome'),'checked');
 set(get('reviewer'),'Служебная отметка');set(get('finding'),'Внутреннее наблюдение');
 check(checks['drawing:'+id]?.status==='checked','result lost when completing the fields in visual order');
 const date=get('date'),past='2024-02-29';
 check(date?.type==='date'&&date.value===surveyToday()&&date.max===surveyToday(),'actual inspection date missing');
 if(date){
  for(const invalid of ['','2099-01-01']){
   set(date,invalid);get('next').click();
   check(get('object').value===id&&document.activeElement===date&&checks['drawing:'+id].status==='pending','invalid inspection date accepted');
  }
  set(date,past);
 }
 set(get('outcome'),'issue');
 finishEditAction();
 check(dirty&&checks['drawing:'+id]?.status==='issue','draft result');
 get('next').click();
 check(get('object').value!==id&&!get('finding').value,'finding leaked to next location');
 set(get('object'),id);
 check(get('finding').value==='Внутреннее наблюдение'&&get('outcome').value==='issue','stored result');
 check(get('date')?.value===past,'date lost on return to the question');
 set(get('finding'),'Уточнение с бумажного листа');
 check(checks['drawing:'+id]?.date===past,'correcting a note replaced the inspection date');
 set(get('finding'),'Внутреннее наблюдение');
 set(get('outcome'),'checked');finishEditAction();
 dialog().close();undoEdit();
 check(checks['drawing:'+id]?.status==='issue','undo status');
 redoEdit();check(checks['drawing:'+id]?.status==='checked','redo status');
 const saved=snapshotLayout(2);applyLayout(JSON.parse(JSON.stringify(saved)));
 check(checks['drawing:'+id]?.by==='Служебная отметка'&&checks['drawing:'+id].date===past,'round trip');
 check(layoutCopy(saved).checks['drawing:'+id].date===past,'backup lost the inspection date');
 check(before===JSON.stringify(directoryData(staffPlans())),'field notes changed employee publication');
 check(JSON.stringify(saved.ports)===JSON.stringify(base.ports)&&JSON.stringify(saved.outlets)===JSON.stringify(base.outlets),'field notes changed outlets');
 endEdit();start();set(get('floor'),4);set(get('object'),id);
 check(!get('finding')&&dialog().textContent.includes('Внутреннее наблюдение'),'viewer must see but cannot edit result');
 // The printable question number must not change when checked rows are omitted.
 const initial=exportFile;
 let file;
 exportFile=p=>{file=p.csv};
 const download=k=>{file='';get(k)?.click();return file};
 const sheet=download('sheet-floor'),all=download('sheet-all'),todo=download('sheet-open');
 check(sheet.startsWith('\ufeff')&&sheet.split('\r\n').length===10&&sheet.includes('"4";"3";"drawing:4-green-405"'),'Floor worksheet');
 check(all.split('\r\n').length===24&&all.includes('Служебная отметка')&&all.includes(past)&&all.includes('Внутреннее наблюдение'),'Whole worksheet');
 check(todo.split('\r\n').length===23&&!todo.includes('4-green-405')&&todo.includes('"4";"4";"drawing:4-green-400"'),'Incomplete worksheet');
 check(!all.includes('data:image')&&!all.includes('profile')&&!all.includes('3-r5-Ф'),'No unrelated data');
 const beforeCSV=checks['drawing:'+id];
 checks['drawing:'+id]={...beforeCSV,status:'issue',note:'=1+2; "Вход"'};
 const outstanding=download('sheet-open');
 check(outstanding.includes('Есть расхождение')&&outstanding.includes('"\'=1+2; ""Вход"""'),'Exported issue and spreadsheet quoting');
 checks['drawing:'+id]=beforeCSV;exportFile=initial;
 const updated=snapshotLayout(committed.rev+1);
 updated.checks['drawing:'+id]={by:'Второй оператор',status:'issue',note:'Проверить ещё раз',date:surveyToday()};
 adoptLayout(updated);
 check(get('object').value===id&&dialog().textContent.includes('Проверить ещё раз'),'open drawing was not refreshed');
 dialog().close();reviewQueue();
 const total=()=>root.querySelector('.review-dialog[open] .field-review b')?.textContent;
 const closed=snapshotLayout(committed.rev+1);
 closed.checks['drawing:'+id].status='checked';
 adoptLayout(closed);
 check(total()===String(count-1),'open review queue was not refreshed');
 const bad=snapshotLayout(committed.rev+1);
 bad.checks['drawing:'+id].note='   ';
 adoptLayout(bad);
 check(total()===String(count),'import without observation must not close a question');
 root.querySelector('.review-dialog[open]').close();start();
 for(const q of drawingIssues)checks['drawing:'+q.id]={status:'checked',by:'Тест',note:'Проверено',date:surveyToday()};
 checks['drawing:4-green-412'].status='issue';
 set(get('floor'),3);set(get('floor'),4);
 check(get('object').value==='4-green-412'&&get('next').disabled,'last outstanding result must stay selected');
 checks['drawing:4-green-412'].status='checked';
 set(get('floor'),5);
 check(get('next').disabled&&dialog().textContent.includes('0 из '+count),'all checked');
 check(get('sheet-open')?.disabled,'No empty follow-up download');
 return {errors,count,green};
}
run(inspect);
