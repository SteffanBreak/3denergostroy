// Real inventory, wiring, transfer and restore handlers in an offline, disposable map.
require('./browser-probe.cjs')(function inventoryChecks(){
 const check=(v,msg)=>{if(!v)throw Error(msg)};
 const by=(parent,name)=>[...parent.querySelectorAll('button')].find(b=>b.textContent.trim()===name);
 const set=(e,value)=>{e.value=value;for(const type of ['input','change'])e.dispatchEvent(new Event(type,{bubbles:true}))};
 const confirm=()=>{check(confirmBox.open,'missing confirmation');accept.click()};
 const at=id=>siteById.get(id);
 const devices=uid=>inventoryList().filter(r=>r.values[16]===uid);
 const unique=(uid,id)=>{
  const rows=devices(uid);
  check(rows.length===1&&(id==='stock'?rows[0].o.kind==='stock':rows[0].o.id===id),'wrong owner for '+uid+' at '+id);
  return rows[0].d;
 };
 startEditing();
 const [a,b]=seats().filter(s=>s.room===fieldRoom.id&&!isStand(s));
 const outlet=sites.find(o=>movableOutlet(o)&&o.floor===a.floor);
 const equipment=(type,id)=>Object.assign(device(type,id),{uid:'qa-'+type,asset:'QA-'+type,serial:'SN-'+type,life:'В эксплуатации'});
 const phone=equipment('phone',1),pc=equipment('tower',2),printer=equipment('printer',3);
 Object.assign(pc,{number:'TEST-PC',ip:'192.0.2.41'});
 Object.assign(printer,{name:'Тестовый МФУ',model:'TEST-MFP',cartridges:'TEST-A',service:'2026-03-03 · TEST-A',checkedOn:'2026-03-03',checkedBy:'ИТ'});
 a.profile.devices=[phone,pc,printer];b.profile.devices=[];
 const wire=(label,kind,seat,unit,jack)=>{
  const port=createPort(outlet,label,kind);
  Object.assign(port,{switchName:'TEST-SW',switchPort:label,to:{seat:seat.id,unit,jack}});
  return port;
 };
 const line=wire('1','Сеть',a,diskUnit(phone),'LAN');line.to.pc=diskUnit(pc);
 const printLine=wire('2','Сеть',a,diskUnit(printer),'LAN');
 // A legacy PC and the PC behind the IP phone use different jack names.
 const old=wire('3','Сеть',a,'seat:pc','Ethernet');
 a.profile.computerNumber=pc.number;
 function reconcile(){
  reconcilePC(a);const dialog=el('dialog.atlas-tools[open]');
  set(dialog.querySelector('select'),String(pc.id));by(dialog,'Сверить и перенести').click();return dialog;
 }
 const conflict=reconcile();
 check(!confirmBox.open&&old.to.unit==='seat:pc'&&line.to.pc===diskUnit(pc)&&conflict.querySelector('[role=status]').textContent,'second network path allowed during PC reconciliation');
 conflict.close();
 // The same socket label is allowed on the phone and the PC behind it.
 old.kind='Электропитание';old.to.jack='1';line.to.jack='1';
 reconcile();confirm();
 check(!legacyComputer(a)&&old.to.unit===diskUnit(pc)&&linksTo(a,diskUnit(pc)).length===2,'phone and power links');
 old.to=null;
 const form=dom('div');connectionForm(form,{seat:a,unit:diskUnit(pc),outlet,port:old});
 set(form.querySelector('input'),' 1 ');by(form,'Привязать').click();
 check(old.to?.unit===diskUnit(pc)&&old.to.jack==='1','phone jack wrongly blocks an independent PC socket');
 const archive=snapshotLayout(8);
 const serial=printer.serial;printer.serial=' '+pc.serial.toLowerCase()+' ';
 check(devices(pc.uid)[0].issues.includes('Повтор: серийный №')&&devices(printer.uid)[0].issues.includes('Повтор: серийный №'),'duplicate serial not reported');
 printer.serial=serial;
 const duplicate={...pc,uid:'qa-clone',number:' test-pc ',serial:'distinct',asset:' qa-tower '};
 stock.push(duplicate);
 for(const id of [pc.uid,duplicate.uid]){
  const issues=devices(id)[0].issues;
  check(issues.includes('Повтор: имя ПК')&&issues.includes('Повтор: инв. №')&&issues.includes('Повтор: IP'),'duplicate desk/stock name, number or IP');
 }
 stock.pop();
 const exportBefore=exportFile;let csv='';exportFile=payload=>csv=payload.csv;
 registry();const report=el('dialog.atlas-tools[open]');set(report.querySelector('input[type=search]'),pc.number);
 by(report,'Все столбцы CSV…').click();confirm();report.close();exportFile=exportBefore;
 check(csv.includes(pc.uid)&&csv.includes(pc.asset)&&csv.includes('TEST-SW')&&!csv.includes(printer.uid),'CSV lost device, line or filter');
 function move(d,source,target){
  choose(source,true);const card=el('[data-equipment-card="'+d.id+'"]');
  const submit=by(card,'Перенести без кабелей'),picker=submit.closest('details').querySelector('select');
  set(picker,target.id);submit.click();confirm();
  return unique(d.uid,target.id);
 }
 const moved=move(pc,a,b);
 check(line.to.unit===diskUnit(phone)&&!line.to.pc&&!old.to&&printLine.to.unit===diskUnit(printer),'moving PC disconnected the wrong cable');
 check(moved.ip===pc.ip&&moved.number===pc.number&&moved.moves.includes(b.id),'PC identity or history lost');
 const movedPrinter=move(printer,a,b);
 check(!printLine.to&&line.to.unit===diskUnit(phone)&&movedPrinter.service===printer.service,'printer transfer or unrelated phone');
 const pid='printer-'+a.floor+'-98111',fid='printer-'+a.floor+'-98112';
 restorePrinters({printers:[
  {id:pid,uid:'qa-stand',stand:true,profile:standProfile(),floor:a.floor,x:a.x,y:a.y,publicRoom:a.room},
  {id:fid,uid:'qa-floor',model:'TEST FLOOR',floor:b.floor,x:b.x,y:b.y,publicRoom:b.room}
 ]});
 wire('5','Сеть',at(fid),'printer','LAN');
 const stand=at(pid);stand.profile.width=.72;
 function receive(s,d){
  storeDevice(s,d);confirm();const item=unique(d.uid,'stock');
  check(item.life==='Резерв'&&item.moves.includes('Склад'),'reserve or history missing');
  return item;
 }
 function issue(item,target){
  stockCard(item);const dlg=el('dialog.atlas-tools[open]'),go=by(dlg,'Выдать на место');
  const picker=[...dlg.querySelectorAll('select')].at(-1),life=dlg.querySelector('[data-record=life]');
  if(item.type!=='printer')check(![...picker.options].some(o=>o.value===pid),'a PC offered to a printer stand');
  set(picker,target.id);
  check(picker.value===target.id,'missing destination '+target.id);
  for(const state of ['Списано','В ремонте']){
   set(life,state);go.click();check(!confirmBox.open&&stock.includes(item),'invalid issue '+state);
  }
  set(life,'Резерв');go.click();confirm();
  const issued=unique(item.uid,target.id);
  check(issued.life==='В эксплуатации'&&issued.asset===item.asset&&issued.serial===item.serial,'issue lost identifiers');
  return issued;
 }
 issue(receive(b,moved),a);
 const stored=receive(b,movedPrinter);
 const fromStock=issue(stored,stand);
 const spareId=reserveSpare();
 function reserveSpare(){
  check(fromStock.checkedOn===printer.checkedOn&&fromStock.moves.split('\n').length===3,'printer audit or history');
  const port=wire('4','Сеть',stand,diskUnit(fromStock),'LAN');
  const again=receive(stand,fromStock);
  check(!port.to,'return from stand retained old network cable');
  const back=issue(again,stand);
  check(back&&back.service===printer.service&&back.cartridges===printer.cartridges,'return to the same stand after repair');
  port.to={seat:pid,unit:diskUnit(back),jack:'LAN'};
  stockList();const intake=el('dialog.atlas-tools[open]');
  set(intake.querySelector('select'),'printer');by(intake,'+ Принять на склад').click();
  const receipt=[...root.querySelectorAll('dialog.atlas-tools[open]')].at(-1);
  set(receipt.querySelector('[data-record=asset]'),'QA-RESERVE');by(receipt,'Подтвердить приём').click();
  const ticket=[...root.querySelectorAll('dialog.atlas-tools[open]')].at(-1);
  const spare=stock.at(-1),dest=[...ticket.querySelectorAll('select')].at(-1);
  const spareId=spare.uid;
  check(spare.life==='Резерв'&&spareId!==back.uid&&spare.moves.includes('Поступление'),'stock intake lost identity');
  check([...dest.options].find(o=>o.value===pid)?.disabled,'full stand selectable');
  set(dest,pid);by(ticket,'Выдать на место').click();
  check(!confirmBox.open&&stock.includes(spare)&&stand.profile.devices.length===1,'issued to full stand');
  set(ticket.querySelector('[data-record=life]'),'Списано');ticket.close();intake.close();
  return spareId;
 }
 const snapshot=snapshotLayout(9),copy=JSON.parse(JSON.stringify(layoutCopy(snapshot)));
 check(validLayout(copy),'invalid exported JSON');
 finishEditAction();loadDraft(archive,committed);
 const restored=unique(pc.uid,a.id);
 check(linksTo(at(a.id),diskUnit(restored)).length===2&&unique(printer.uid,a.id).serial===printer.serial,'history lost PC or printer');
 loadDraft(copy,committed);
 check(unique(pc.uid,a.id).moves.includes('Склад')&&linksTo(at(a.id),diskUnit(phone)).length===1,'copy lost stock history or unrelated cable');
 check(linksTo(at(pid)).length===1&&unique(printer.uid,pid).moves.split('\n').length===5,'JSON lost stand wiring or movement history');
 check(unique('qa-floor',fid).model==='TEST FLOOR'&&linksTo(at(fid),'printer').length===1,'JSON lost standalone printer or cable');
 check(unique(spareId,'stock').life==='Списано'&&unique(spareId,'stock').asset==='QA-RESERVE','JSON lost retired item');
 undoEdit();check(linksTo(at(a.id),diskUnit(unique(pc.uid,a.id))).length===2,'undo restore lost original links');
 redoEdit();check(unique(pc.uid,a.id).moves.includes('Склад'),'redo restore lost stock history');
 function reject(change,reason,message){
  const before=JSON.stringify(snapshotLayout(10)),bad=structuredClone(snapshot);
  change(bad);let rejected=false;
  try{loadDraft(layoutCopy(bad),committed)}catch(e){rejected=e.message.includes('Черновик не изменён')&&e.message.includes(reason)}
  check(rejected&&JSON.stringify(snapshotLayout(10))===before,message);
 }
 reject(data=>data.stock.push(structuredClone(unique(pc.uid,a.id))),'Один ID','backup can duplicate a device between desk and warehouse');
 reject(data=>{
  const base=seats().find(s=>!data.profiles[s.id]&&s.profile.devices.some(d=>!d.uid));
  const d=base.profile.devices.find(d=>!d.uid);
  data.stock.push({...d,uid:legacyId(base,d)});
 },'Один ID','backup duplicates default equipment via a missing explicit profile');
 reject(data=>{data.ports[outlet.id].find(p=>p.id===printLine.id).to={seat:a.id,unit:diskUnit(phone),jack:'WAN'}},'две сетевые линии','backup accepts two network paths to one device');
 reject(data=>{
  const p=data.ports[outlet.id].find(p=>p.id===printLine.id);
  p.kind='Электропитание';p.to={seat:a.id,unit:diskUnit(phone),jack:' 1 '};
 },'Повтор разъёма','backup accepts repeated jack names');
 reject(data=>{data.printers.find(p=>p.id===fid).uid=printer.uid},'Один ID','backup duplicates standalone printer and device on stand');
 // Returning a wired standalone printer must not also retire it or a neighbour's cable.
 const floor=at(fid),metadata={asset:'IN-005',serial:'SER-005',life:'В эксплуатации',customName:'МФУ QA',
  publicTitle:'Общий принтер',service:'2026-05-01 · TEST',moves:'Поставка',cartridges:'TEST',checkedOn:'2026-05-02'};
 Object.assign(floor,metadata);choose(floor,true);
 const send=by(el('.inspector'),'Передать на склад');check(send,'missing floor printer stock action');
 send.click();check(confirmBox.open&&question.textContent.includes('справочник')&&question.textContent.includes('5'),'no warning before return');
 decline.click();finishEditAction();check(linksTo(floor).length===1&&unique(floor.uid,fid)===floor,'decline changed floor printer');
 send.click();confirm();finishEditAction();
 const stocked=unique('qa-floor','stock');
 check(!at(fid)&&!linksTo(floor).length&&linksTo(at(pid)).length===1,'stocking left an old port or disconnected another printer');
 check(stocked.type==='printer'&&stocked.life==='Резерв'&&stocked.model===floor.model&&stocked.name===floor.customName&&!stocked.publicTitle,'invalid warehouse record');
 undoEdit();check(unique('qa-floor',fid).publicTitle===floor.publicTitle&&linksTo(at(fid)).length===1,'undo warehouse lost publication or cable');
 redoEdit();
 const warehouse=JSON.parse(JSON.stringify(layoutCopy(snapshotLayout(10))));
 loadDraft(warehouse,committed);const item=unique('qa-floor','stock');
 stockCard(item);
 const ticket=el('dialog.atlas-tools[open]'),install=by(ticket,'Вернуть на карту');
 check(install,'cannot issue printer onto the floor');
 check(!ticket.querySelector('[data-record=publicTitle]')&&ticket.textContent.includes('справочник'),'warehouse offers a public title that will be silently discarded');
 for(const state of ['Списано','В ремонте']){
  set(ticket.querySelector('[data-record=life]'),state);install.click();
  check(install.disabled&&!el('dialog[data-printer-move][open]')&&stock.includes(item),'warehouse block bypassed: '+state);
 }
 set(ticket.querySelector('[data-record=life]'),'Резерв');finishEditAction();install.click();
 const installDialog=el('dialog[data-printer-move][open]'),[level,dest]=installDialog.querySelectorAll('select');
 set(level,a.floor);check([...dest.options].find(o=>o.value===pid)?.disabled,'full stand not blocked on floor issue');
 set(level,4);const next=roomSites.find(r=>r.floor===4&&r.label==='404');set(dest,next.id);
 by(installDialog,'Установить').click();confirm();finishEditAction();
 const installed=selectedObject();
 check(installed.kind==='printer'&&installed.publicRoom===next.id&&installed.floor===4&&unique('qa-floor',installed.id)===installed,'wrong location after stock issue');
 check(installed.life==='В эксплуатации'&&installed.moves.split('\n').length===3&&installed.moves.includes('Склад')&&!linksTo(installed).length,'wrong status, port or movement log');
 const exported=JSON.parse(JSON.stringify(layoutCopy(snapshotLayout(11))));
 undoEdit();check(unique('qa-floor','stock').life==='Резерв','undo issue');redoEdit();
 loadDraft(exported,committed);
 const returned=unique('qa-floor',installed.id);
 for(const key of ['asset','serial','customName','service','cartridges','checkedOn','life'])check(returned[key]===metadata[key],'lost on warehouse roundtrip: '+key);
 check(!inventoryConflict()&&returned.model===floor.model&&linksTo(at(pid)).length===1&&!linksTo(returned).length,'warehouse restore lost physical port or model');
 return {errors:[]};
});
