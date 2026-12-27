// A real printer must replace the furniture drawn at its physical location.
// Exercise the same drop, cancel, undo and public projection as the map.
'use strict';
const run=require('./browser-probe.cjs');
function inspect(){
 const errors=[],check=(v,msg)=>{if(!v)errors.push(msg)};
 const f=floors.get(4),room=n=>roomSites.find(o=>o.floor===4&&o.label===n);
 const src=room('409'),dst=room('404'),other=room('407');
 const desk=r=>planFurniture(f).find(o=>o.room===r.id&&o.kind==='desk');
 const a=desk(src),b=desk(dst),reference=o=>planFurniture(f).includes(o);
 changeFloor(4);startEditing();editLevel='full';choose(src);
 printerMode('printer');placePrinter(...camera().p(a.x,a.y));
 let id=selectedObject()?.id;
 const printer=()=>siteById.get(id);
 if(printer()?.kind!=='printer')return {errors:['Place printer in 409']};
 printer().publicTitle='QA';
 const picker=()=>[...el('.inspector').querySelectorAll('select')].find(s=>[...s.options].some(o=>o.value===src.id));
 const assign=value=>{const s=picker();s.value=value;s.oninput()};
 const move=(to,cancel=false)=>{
  beginEditAction();
  const o=printer(),cam=camera(),r=canvas.getBoundingClientRect();
  const [x,y]=cam.p(o.x,o.y),[u,v]=cam.p(to.x,to.y);
  drag={id:71,x,y,seat:o,sx:o.x,sy:o.y,angle:o.angle,cam};
  const e={pointerId:71,button:0,clientX:r.left+u,clientY:r.top+v};
  canvas.onpointermove(e);
  if(cancel)canvas.onpointercancel(e);else canvas.onpointerup(e);
  finishEditAction();
 };
 const verify=(r,empty,used)=>{
  const o=printer(),scene=walkScene(f),grid=routeGrid(f);
  const drawn=p=>scene.groups.some(g=>g.x===p.x&&g.y===p.y&&g.parts.length===p.solids.length);
  check(containsRoomPoint(r,[o.x,o.y]),'Position '+r.label);
  check(reference(empty)&&!reference(used)&&drawn(empty)&&!drawn(used),'Reference layer '+r.label);
  check(!grid.free[grid.index(o.x,o.y)]&&!grid.free[grid.index(empty.x,empty.y)],'Obstacles '+r.label);
 };
 verify(src,b,a);move(b);verify(dst,a,b);
 check(!printer().publicRoom,'Invented room for unassigned printer');
 move(a);assign(src.id);move(b,true);verify(src,b,a);
 check(printer().publicRoom===src.id,'Cancelled room change');
 move(b);verify(dst,a,b);
 check(printer().publicRoom===dst.id&&picker().value===dst.id,'Stale assigned room');
 const published=directoryData(staffPlans()).find(p=>p.floor===4).places.find(o=>o.title==='QA');
 check(published?.room==='404'&&published.path.length&&containsRoomPoint(dst,published.point),'Offline printer location');
 undoEdit();verify(src,b,a);check(printer().publicRoom===src.id,'Undo assignment');
 redoEdit();verify(dst,a,b);check(printer().publicRoom===dst.id,'Redo assignment');
 const socket=sites.find(o=>movableOutlet(o)&&o.floor===4),line=createPort(socket,'QA-99','Сеть');
 line.to={seat:id,unit:'printer',jack:'LAN'};
 const link=()=>siteById.get(socket.id).ports.find(p=>p.id===line.id).to;
 const prior=printer().moves||'';
 move(a);
 if(!confirmBox.open)return {errors:['cross-room drag kept an old physical cable without confirmation']};
 check(question.textContent.includes('QA-99')&&question.textContent.includes('справочник'),'drag warning');
 decline.click();finishEditAction();verify(dst,a,b);
 check(printer().moves===prior&&link()?.seat===id,'cancel drag lost wiring or added history');
 move(a);accept.click();finishEditAction();verify(src,b,a);
 check(!link()&&printer().moves!==prior&&printer().publicRoom===src.id,'drag lost moves or kept cable');
 undoEdit();verify(dst,a,b);check(link()?.seat===id&&printer().moves===prior,'undo drag lost wiring or history');
 redoEdit();verify(src,b,a);check(!link(),'redo drag silently rewired');
 move(b);assign(other.id);verify(dst,a,b);move(a);verify(src,b,a);
 check(printer().publicRoom===other.id,'Explicit manual override overwritten');
 deleteSelectedObject();check(reference(a)&&reference(b),'References after deletion');
 // Dragging a loaded stand moves each mounted printer even with a manual directory label.
 const standAt=r=>freePrinterSpot(r,{stand:true,profile:standProfile()});
 const left=standAt(src),right=standAt(dst);
 if(!left||!right)return {errors:['Missing stand positions in 409 or 404']};
 printerMode('stand');placePrinter(...camera().p(left.x,left.y));id=selectedObject()?.id;
 if(!printer()?.stand)return {errors:['Cannot place a printer stand in 409']};
 const devices=()=>printer().profile.devices;
 for(let i=1;i<=2;i++){
  addDevice(printer(),'printer');
  const d=devices().at(-1);Object.assign(d,{uid:'qa-mounted-'+i,publicTitle:'Аппарат '+i,moves:'Приём '+i});
  const p=createPort(siteById.get(socket.id),'STAND-'+i,'Сеть');
  p.to={seat:id,unit:diskUnit(d),jack:'LAN'};
 }
 assign(other.id);
 const cables=()=>linksTo(printer()).map(({p})=>p.to.unit).sort().join();
 const logs=n=>devices().length===2&&devices().every((d,i)=>d.uid==='qa-mounted-'+(i+1)&&d.moves.startsWith('Приём '+(i+1))&&d.moves.split('\n').length===n);
 const atRoom=r=>unambiguousRoomAt(4,printer().x,printer().y)===r;
 check(cables()==='d:1,d:2'&&logs(1),'changing a label alone detached stand devices');
 const nearby=[[.8,0],[-.8,0],[0,.8],[0,-.8]].map(([x,y])=>({x:left.x+x,y:left.y+y}))
  .find(p=>printerFits(p.x,p.y,true,printer(),src));
 if(!nearby)return {errors:['Missing same-room stand adjustment in 409']};
 move(nearby);
 check(!confirmBox.open&&Math.hypot(printer().x-nearby.x,printer().y-nearby.y)<.01&&cables()==='d:1,d:2'&&logs(1),'small adjustment treated as a room transfer');
 move(right);
 if(!confirmBox.open)return {errors:['moving a loaded stand bypassed the cable confirmation']};
 check(['STAND-1','STAND-2','справочник'].every(v=>question.textContent.includes(v)),'incomplete cable warning on stand');
 decline.click();finishEditAction();
 check(atRoom(src)&&cables()==='d:1,d:2'&&logs(1),'cancel changed a mounted printer or cable');
 move(right);accept.click();finishEditAction();
 check(atRoom(dst)&&printer().publicRoom===other.id&&!cables()&&logs(2),'stand drag lost the manual room, history or retained cables');
 check(devices().every(d=>d.moves.includes('409')&&d.moves.includes('404')&&!d.moves.includes('407')),'stand history used a public label as the physical room');
 undoEdit();check(atRoom(src)&&logs(1)&&cables()==='d:1,d:2','undo did not restore both mounted printers');
 redoEdit();check(atRoom(dst)&&logs(2)&&!cables(),'redo rewired a mounted printer');
 assign(dst.id);move(left);
 check(!confirmBox.open&&atRoom(src)&&printer().publicRoom===src.id&&logs(3),'unwired stand did not follow matching room');
 assign('');move(right);
 check(atRoom(dst)&&!printer().publicRoom&&logs(4),'unassigned stand invented a room or skipped history');
 deleteSelectedObject();
 // The room assignment follows the same rule on the surveyed floors.
 for(const n of [3,5]){
  changeFloor(n);
  const spots=[];
  for(const r of roomSites.filter(o=>o.floor===n&&!wetRooms.has(o.label))){
   const x=Math.round(r.x*10)/10,y=Math.round(r.y*10)/10;
   if(!containsRoomPoint(r,[x,y])||!printerFits(x,y))continue;
   spots.push({x,y,room:r.id});
   if(spots.length===2)break;
  }
  if(spots.length!==2){check(false,'Missing printer test positions on floor '+n);continue}
  const [start,end]=spots;
  printerMode('printer');placePrinter(...camera().p(start.x,start.y));id=selectedObject()?.id;
  if(printer()?.kind!=='printer'){check(false,'Cannot place printer on '+n);continue}
  printer().publicRoom=start.room;
  move(end);
  check(containsRoomPoint(siteById.get(end.room),[printer().x,printer().y]),'Move on floor '+n);
  check(printer().publicRoom===end.room,'Old public room on floor '+n);
  deleteSelectedObject();
 }
 return {errors};
}
run(inspect);

// An existing floor printer has a QR identity even in pre-UID backups.
// Exercise the inspector, context actions and real confirmation handlers.
run(function relocation(){
 const check=(v,msg)=>{if(!v)throw Error(msg)};
 const by=(p,t)=>[...p.querySelectorAll('button')].find(b=>b.textContent.trim()===t);
 const set=(e,v)=>{e.value=String(v);e.dispatchEvent(new Event('change',{bubbles:true}))};
 const src=roomSites.find(o=>o.floor===4&&o.label==='409'),spot=planFurniture(floors.get(4)).find(o=>o.room===src.id&&o.kind==='desk');
 const id='printer-4-901',standId='printer-4-902',uid='base/'+id+'/'+id;
 const data={model:'QA MFP',asset:'QA'.repeat(100),serial:'QA-SN',customName:'Копир',printerKind:'МФУ',life:'Резерв',
   cartridges:'QA-01',service:'QA-01 · май',owner:'ИТ',checkedOn:'2025-05-10',checkedBy:'QA',ticket:'660',
   survey:{status:'checked',date:'2025-05-10',by:'QA',note:'OK'},publicTitle:'Копир для сотрудников'};
 const stand=()=>siteById.get(standId);
 changeFloor(4);startEditing();
 restorePrinters({printers:[
  {id,...data,floor:4,x:spot.x,y:spot.y,publicRoom:src.id,moves:'Приём'},
  {id:standId,uid:'qa-stand-p',floor:4,x:src.x,y:src.y,stand:true,publicRoom:src.id,profile:standProfile()}
 ]});
 const outlet=sites.find(o=>movableOutlet(o)&&o.floor===4);
 const cable=createPort(outlet,'QA-77','Сеть');cable.to={seat:id,unit:'printer',jack:'LAN'};
 const wire=()=>siteById.get(outlet.id).ports.find(p=>p.id===cable.id).to;
 const before=JSON.stringify(snapshotLayout(3)),seating=JSON.stringify(snapshotRows());
 const printer=()=>{
  const rows=inventoryList().filter(r=>r.values[16]===uid);
  check(rows.length===1,'QR identity missing or duplicated');return rows[0].d;
 };
 const checkData=(d,n)=>{
  for(const [k,v] of Object.entries(data)){
   const key=k==='customName'&&d.type==='printer'?'name':k;
   check(JSON.stringify(d[key])===JSON.stringify(v),'lost printer field '+key);
  }
  check(d.moves.split('\n').length===n&&d.moves.startsWith('Приём'),'incomplete movement history');
  check(JSON.stringify(snapshotRows())===seating,'desk coordinates changed');
  check(!inventoryConflict(),'inventory or port conflict');
 };
 function open(parent){
  const button=by(parent,'Перенести принтер');
  check(button,'floor printer transfer not available');button.click();
  const dialog=el('dialog[data-printer-move][open]');
  check(dialog,'missing floor/room picker');
  check(dialog.scrollWidth<=dialog.clientWidth+1,'long printer asset overflows the dialog');
  const [floor,dest]=dialog.querySelectorAll('select'),go=by(dialog,'Перенести');
  check(go.disabled,'missing destination can be submitted');
  return {dialog,floor,dest,go};
 }
 choose(printer());
 check(by(el('.inspector'),'Передать на склад'),'missing warehouse option');
 const first=open(el('.inspector'));set(first.floor,5);
 check([...first.dest.options].every(o=>!o.value||siteById.get(o.value)?.floor===5),'destination on wrong floor');
 const shape=roomRings(fieldRoom),{x,y}=fieldRoom;
 roomContours.set(fieldRoom.id,[[[x,y],[x+.1,y],[x+.1,y+.1],[x,y+.1]]]);
 set(first.dest,fieldRoom.id);first.go.click();
 check(!confirmBox.open&&first.dialog.querySelector('[role=status]').textContent.includes('не найдено')&&wire()?.seat===id,'occupied room accepted');
 roomContours.set(fieldRoom.id,shape);first.go.click();
 check(confirmBox.open&&question.textContent.includes('QA-77')&&question.textContent.includes('справочник'),'no wiring/publication warning');
 decline.click();first.dialog.close();finishEditAction();
 check(before===JSON.stringify(snapshotLayout(3))&&!editUndo.length,'cancel altered printer or wiring');
 objectActions(printer());
 const other=open(el('dialog.atlas-tools[open]'));set(other.floor,5);set(other.dest,fieldRoom.id);other.go.click();accept.click();finishEditAction();
 const moved=printer();checkData(moved,2);
 check(!wire()&&moved.uid===uid&&moved.floor===5&&moved.publicRoom===fieldRoom.id&&moved.id.startsWith('printer-5-'),'wrong destination or cable remained');
 check(selectedObject()===moved&&editLevel==='full'&&state.floor===5,'destination is not selected for adjustment');
 const [w,h]=printerHalfSize(moved);
 check(corners(moved.x,moved.y,0,-w,-h,w,h).every(p=>containsRoomPoint(fieldRoom,p))&&printerFits(moved.x,moved.y,false,moved),'printer does not fit room');
 check(moved.moves.includes('409')&&moved.moves.includes('513'),'origin/destination missing from log');
 undoEdit();
 check(wire()?.seat===id&&selectedObject()===printer()&&state.floor===4&&editLevel!=='full','undo lost context or original port');
 redoEdit();checkData(printer(),2);check(!wire()&&state.floor===5,'redo cable or floor');
 const transfer=open(el('.inspector'));set(transfer.floor,4);set(transfer.dest,standId);transfer.go.click();
 check(confirmBox.open,'stand was not offered');accept.click();finishEditAction();
 check(selectedObject()===stand()&&stand().profile.devices.includes(printer())&&!wire(),'stand assignment');
 checkData(printer(),3);
 const copy=JSON.parse(JSON.stringify(layoutCopy(snapshotLayout(4))));
 loadDraft(copy,committed);checkData(printer(),3);
 const back=open(el('.inspector'));set(back.floor,4);set(back.dest,src.id);back.go.click();
 check(confirmBox.open,'stand to floor confirmation');accept.click();finishEditAction();
 checkData(printer(),4);
 check(!stand().profile.devices.length&&printer().publicRoom===src.id&&printer().kind==='printer','stand to standalone return');
 return {errors:[]};
});
