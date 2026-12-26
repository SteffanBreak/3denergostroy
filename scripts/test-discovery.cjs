// The same office, landmark or resource must lead to the same place from any floor.
'use strict';
require('./browser-probe.cjs')(function discovery(){
 const errors=[],check=(ok,label)=>{if(!ok)errors.push(label)};
 const search=value=>{
  query.value=value;query.dispatchEvent(new Event('input',{bubbles:true}));
  return [...suggestions.querySelectorAll('[role=option]')];
 };
 const narrow=value=>{filter.value=value;filter.dispatchEvent(new Event('input'));return [...rooms.querySelectorAll('button')]};
 const initial=JSON.stringify(snapshotLayout(1));
 changeFloor(4);
 query.focus();query.click();
 check(!suggestions.hidden&&suggestions.querySelectorAll('[role=option]').length>=3,'Empty search offers actions');
 const key=key=>query.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
 key('Enter');check(!suggestions.hidden&&!state.selection,'Empty Enter must not select a destination');
 key('ArrowDown');key('Enter');
 check(query.value==='Кабинет'&&suggestions.querySelectorAll('[data-room]').length>50,'Browse across floors');
 clearSearch.click();key('ArrowDown');
 check(!suggestions.hidden&&suggestions.querySelector('[aria-selected=true]'),'ArrowDown reopens suggestions');
 const printers=seats().flatMap(s=>s.profile.devices.filter(d=>d.type==='printer')).length+floorPrinters().length;
 for(const word of ['принтеры','МФУ','принтер']){
  const found=search(word);
  check(printers>0&&found.length===printers,'Printer destinations for '+word+' ('+found.length+' of '+printers+')');
  if(word==='МФУ')check(found[0]?.textContent.includes('МФУ'),'Named MFP must precede generic printers');
 }
 const fifth=search('принтеры на 5 этаже');
 check(fifth.length&&fifth.length<printers&&fifth.every(b=>b.textContent.includes('5 этаж')),'Printers on requested floor');
 for(const [q,labels] of [['5 этаж кабинет 503','503'],['этаж 5, 511','512'],['3 этаж 313','313,313'],['на 3-м этаже 323','323,323'],['3 этаж 513','']]){
  const found=search(q);
  check(found.filter(b=>b.dataset.room).map(b=>b.dataset.room).join()===labels,'Wrong map results for '+q);
  const buttons=narrow(q);
  check(buttons.filter(b=>b.dataset.roomKey).length===(labels?labels.split(',').length:0),'Wrong sidebar results for '+q);
  if(!labels){
   check(!found.length&&buttons.length===1&&buttons[0].textContent==='Сбросить поиск','Other floors leaked into '+q);
   buttons[0].click();check(!filter.value,'Clear unmatched floor search');
  }
 }
 check(search('лифт на 4 этаже').length===1&&search('4 этаж лифт')[0]?.textContent.includes('4 этаж'),'lift by floor');
 check(search('5 этаж').length===roomSites.filter(r=>r.floor===5).length,'floor search should offer rooms');
 narrow('');
 const wc=roomSites.filter(r=>wetRooms.has(r.label)&&wetRooms.get(r.label).kind!=='Душевая').length;
 for(const word of ['туалет','WC','санузел']){
  check(search(word).filter(b=>b.dataset.room).length===wc,'Map facilities '+word);
  check(narrow(word).length===wc,'Room filter facilities '+word);
 }
 const hr=['303','304','306','312','500'];
 for(const [q,labels] of [['каб. №511',['512']],['коридор 323',['323','323']],['бухгалтерия',['301','302']],['кадры',hr],['отдел кадров',hr],['душевая',['322','421']]]){
  const found=search(q).map(b=>b.dataset.room).filter(Boolean).sort().join();
  check(found===labels.join(),'Map '+q+' → '+found);
  check(narrow(q).length===labels.length,'Room list '+q);
 }
 check(search('лифт').length===plans.length,'Lift on each floor');
 narrow('');changeFloor(4);
 search('кабинет 301').find(b=>b.dataset.room==='301')?.click();
 check(state.mode==='model'&&state.floor===3&&selectedObject()?.label==='301','Open on floor from search');
 check(rooms.querySelector('[aria-pressed=true]')?.textContent.includes('301'),'Active left row');
 changeFloor(5);
 const destination=roomSites.find(r=>r.label==='301');
 narrow('каб. 301')[0]?.click();
 check(state.mode==='model'&&state.selection===destination.id,'Same destination from another floor');
 narrow('');changeFloor(5);
 check(search('лифт')[0]?.textContent.includes('5'),'Current lift first');
 clearSearch.click();
 check(suggestions.hidden&&query.value==='','Clear hides list');
 check(JSON.stringify(snapshotLayout(1))===initial,'Search mutated the layout');
 const existing=siteById.get('303-Ф91');
 choose(existing,true);
 const two=[...root.querySelectorAll('.seat-printer>summary')].map(x=>x.textContent);
 check(two.length===2&&two[0].includes('МФУ 1')&&two[1].includes('МФУ 2'),'Printer names on the same stand');
 const names=search('МФУ').filter(b=>b.textContent.includes(existing.id)).map(b=>b.querySelector('span').textContent);
 check(names.length===2&&names.every(n=>two.includes(n)),'MFP search and inspector disagree');
 // Added stands share the printer collection with freestanding devices.
 const stand=addSite({id:'printer-4-1',kind:'printer',floor:4,x:0,y:0,stand:true,profile:standProfile()});
 check(search('принтеры').length===printers,'Empty stand listed as a printer');
 stand.profile.devices.push(device('printer',1),device('printer',2));
 check(search('принтеры').length===printers+2,'Each device on a stand needs a destination');
 // The explicit device type overrides a shared stand name in both directions.
 const [multi,single]=stand.profile.devices;
 Object.assign(multi,{name:'QA-ONE',printerKind:'МФУ'});
 Object.assign(single,{name:'QA-TWO',printerKind:'Принтер'});
 const printerResult=name=>search('МФУ').find(b=>b.textContent.includes(name));
 const group=b=>b?.closest('[role=group]')?.getAttribute('aria-label');
 const mfp=printerResult(multi.name);
 check(group(mfp)==='Принтеры и МФУ'&&mfp.querySelector('span').textContent.startsWith('МФУ'),'MFP type missing from search');
 stand.customName='Тумба МФУ';
 const plain=printerResult(single.name);
 check(group(plain)==='Другие принтеры'&&plain.querySelector('span').textContent.startsWith('Принтер'),'Stand name overrides explicit printer type');
 plain.click();
 routeToggle.click();routeToggle.click();
 check(selectedObject()===stand&&selectedUnit===single.id&&el('.seat-printer[open] summary')?.textContent.includes(single.name),'Restore a freestanding printer card after routing');
 // Focus the physical object, even when the same detailed scene is already
 // panned away or greatly magnified. Search must not undo a manual orbit.
 const at=id=>siteById.get(id),desk=at('513-03'),jack=at('513-Б1');
 const near=addSite({kind:'printer',id:'printer-5-1',floor:5,x:fieldRoom.x,y:fieldRoom.y,customName:'QA-PRINT-513'});
 const visible=o=>{
  paint();const z=state.mode==='plan'?0:o.kind==='seat'?o.profile.height:o.kind==='printer'?.46:movableOutlet(o)?mountHeight(o):.04;
  const [x,y]=camera().p(o.x,o.y,z),label=hits.find(h=>h.o===o&&h.sceneLabel);
  check(Math.min(x,y,canvas.clientWidth-x,canvas.clientHeight-y)>3,'Offscreen '+o.id);
  check(label&&nearest(label.x,label.y)?.o===o,'No selectable label '+o.id);
 };
 const frames=()=>JSON.stringify([state.floor,state.mode,state.zone,state.selection,state.zoom,state.angle,state.elevation,state.panX,state.panY,state.overhead,cleanView,root.classList.contains('folded')]);
 for(const [w,h] of [[366,284],[650,642]]){
  for(const item of [stage,canvas]){
   item.style.setProperty('width',w+'px','important');item.style.setProperty('height',h+'px','important');
   item.style.setProperty('flex','none','important');
  }
  for(const id of ['3-r17','3-r24','3-r6','3-r21']){
   const o=at(id);changeFloor(5);setMode('room');
   search(o.label).find(b=>b.textContent.includes(roomHint(o)))?.click();
   check(state.mode==='model'&&selectedObject()===o,'Wrong section '+id);visible(o);
  }
  changeFloor(5);setMode('room');
  for(const o of [desk,jack,near]){
   if(!cleanView)cleanButton.click();
   Object.assign(state,{zoom:8,panX:900,panY:-800,angle:1.27,elevation:.41,overhead:false});
   const prev=frames(),index=visitIndex;
   search(o.id)[0]?.click();
   check(selectedObject()===o&&!cleanView&&state.mode==='room'&&state.angle===1.27&&state.elevation===.41,'Detail search '+o.id);
   visible(o);
   restoreVisit(index);check(frames()===prev,'Previous camera '+o.id);
  }
  if(cleanView)cleanButton.click();
  const outlet=at('3-m115');visitZone(zoneFor(outlet));
  Object.assign(state,{zoom:8,panX:-800,panY:900,angle:-2.41,elevation:.54});
  goToPort(outlet,outlet.ports[0].id);
  check(state.mode==='survey'&&state.angle===-2.41&&el('.port-focus'),'Port focus in detailed zone');visible(outlet);
  for(const fromMenu of [true,false]){
   changeFloor(5);setMode('plan');showRoomOnMap(fieldRoom);foldPanel();
   Object.assign(state,{panX:12,panY:-7,angle:.91,elevation:.56,zoom:2.4});
   const prev=frames(),index=visitIndex;
   if(fromMenu){roomTour.value='model-513';roomTour.onchange()}
   else [...root.querySelectorAll('.inspector .room-actions button')].find(b=>b.textContent.includes('модель')).click();
   check(state.mode==='room'&&visitIndex===index+1,'Missing detail visit '+fromMenu);
   restoreVisit(index);
   check(frames()===prev&&!reopen.hidden&&!cameraTween,'Restore drawing and folded card '+fromMenu);
  }
 }
 // Simulate the phone inspector and its taller folded canvas. The on-screen
 // anchor must not drift on either transition, even after a manual rotation.
 const css=dom('style','#office-atlas.folded canvas.map{height:333px!important}#office-atlas:not(.folded) canvas.map{height:240px!important}');
 root.append(css);canvas.style.removeProperty('height');canvas.style.setProperty('width','296px','important');
 setMode('room');Object.assign(state,{zoom:8,angle:2.29,elevation:.38});
 search(jack.id)[0]?.click();
 for(let trial=0;trial<2;trial++){
  el('.panelhead .jump').click();
  const [x,y]=camera().p(jack.x,jack.y,mountHeight(jack));
  check(canvas.clientHeight===333&&Math.hypot(x-148,y-166.5)<1,'Anchor moved when folding the phone card');
  reopen.click();const [u,v]=camera().p(jack.x,jack.y,mountHeight(jack));
  check(canvas.clientHeight===240&&Math.hypot(u-148,v-120)<1,'Anchor moved when opening the phone card');
 }
 css.remove();
 return {errors,rooms:roomSites.length,wc,printers};
});
