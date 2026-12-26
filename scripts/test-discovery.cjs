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
 // Added stands share the printer collection with freestanding devices.
 const stand=addSite({id:'printer-4-1',kind:'printer',floor:4,x:0,y:0,stand:true,profile:standProfile()});
 check(search('принтеры').length===printers,'Empty stand listed as a printer');
 stand.profile.devices.push(device('printer',1),device('printer',2));
 check(search('принтеры').length===printers+2,'Each device on a stand needs a destination');
 return {errors,rooms:roomSites.length,wc,printers};
});
