let removedOutlets=new Set();
function snapshotLayout(rev){
  const profiles={},outlets={},ports={};
  for(const s of seats()){
    if(JSON.stringify(s.profile)!==JSON.stringify(profileFor(s.id)))profiles[s.id]=s.profile;
  }
  for(const [id,base] of outletOrigins){
    const o=siteById.get(id);
    if(JSON.stringify(o.ports)!==JSON.stringify(o.planPorts||[]))ports[id]=structuredClone(o.ports);
    if(o.x!==base[0]||o.y!==base[1]||(o.angle||0)!==base[2]||o.tag||o.customName||o.use||o.mount||Number.isFinite(o.height))outlets[id]=[o.x,o.y,o.angle||0,o.tag||'',o.customName||'',o.use||'',o.mount||'',o.height??null];
  }
  return {stock:structuredClone(stock),checks:structuredClone(checks),rev,rows:snapshotRows(),removedFurniture:[...removedFurniture],removedOutlets:[...removedOutlets],printers:structuredClone(floorPrinters()),profiles:structuredClone(profiles),outlets,ports,
    removed:[...originalSeats.keys()].filter(id=>!siteById.has(id))};
}
function restoreDetails(layout){
  checks=structuredClone(layout.checks||{});
  for(const s of seats()){
    const p=readProfile(layout.profiles?.[s.id],s.profile);if(p)s.profile=p;
  }
  for(const [id,origin] of outletOrigins){
    const o=siteById.get(id),saved=layout.outlets?.[id];
    const pos=Array.isArray(saved)&&saved.slice(0,3).length===3&&saved.slice(0,3).every(Number.isFinite)?saved:origin;
    [o.x,o.y,o.angle]=pos;o.tag=typeof pos[3]==='string'?pos[3]:'';
    o.customName=typeof pos[4]==='string'?pos[4]:'';o.use=outletUses.includes(pos[5])?pos[5]:'';
    o.mount=Object.hasOwn(mountNames,pos[6])?pos[6]:'';
    o.height=Number.isFinite(pos[7])&&pos[7]>=0&&pos[7]<=10?pos[7]:null;
    loadPorts(o,layout.ports?.[id]??o.planPorts);
  }
}
function dragOutlet(o,x,y){
  if(o.kind!=='block'||mountKind(o)!=='wall'){
    if(inside([x,y],floors.get(o.floor).boundary)){o.x=x;o.y=y}return;
  }
  const ring=survey.boundary;
  let closest=null;
  for(let i=0;i<ring.length;i++){
    const [ax,ay]=ring[i],[bx,by]=ring[(i+1)%ring.length],dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy);
    const t=clamp(((x-ax)*dx+(y-ay)*dy)/(len*len),0,1);
    const px=ax+t*dx,py=ay+t*dy,dist=Math.hypot(x-px,y-py);
    if(!closest||dist<closest.dist)closest={dist,x:round(px-.08*dy/len),y:round(py+.08*dx/len),angle:round(Math.atan2(dy,dx)*180/Math.PI)};
  }
  o.x=closest.x;o.y=closest.y;o.angle=closest.angle;
}
function blockMesh(){
  const mesh=[];
  for(const {id} of survey.blocks){
    if(removedOutlets.has(id))continue;
    const b=siteById.get(id);centredBox(mesh,b.x,b.y,.31,.043,Math.max(0,mountHeight(b)-.045),.091,b.angle,'socket513');
  }
  return mesh;
}
const floorPrinters=()=>sites.filter(o=>o.kind==='printer');
const placeButton=el('[data-edit=printer]'),standButton=el('[data-edit=stand]');
const isStand=o=>!!(o?.stand||o?.kind==='seat'&&originalSeats.get(o.id)?.stand);
const standProfile=()=>({...standardDesk,width:1.04,depth:.56,height:.64,finish:'pale',chair:false,devices:[]});
let placingPrinter=false;
function printerMode(active){
  placingPrinter=active;
  placeButton.setAttribute('aria-pressed',String(active==='printer'));
  standButton.setAttribute('aria-pressed',String(active==='stand'));
  for(const [button,type,name] of [[placeButton,'printer','Принтер на карте'],[standButton,'stand','Тумба']]){
    button.replaceChildren(symbol(active===type?'close':'in'),active===type?'Отменить установку':name);
  }
  canvas.style.cursor=active?'crosshair':'';
  status(active?'Нажмите на свободное место на плане или в 3D.':'');
}
placeButton.onclick=()=>printerMode(editing&&state.floor&&placingPrinter!=='printer'?'printer':false);
standButton.onclick=()=>printerMode(editing&&state.floor&&placingPrinter!=='stand'?'stand':false);
function cancelPlacement(){if(placingPrinter)printerMode(false)}
function printerFits(x,y,stand=false,moving=null,room=null){
  const floor=floors.get(room?.floor||state.floor);
  if(!floor)return false;
  const zone=room?floor.boundary:state.mode==='survey'?photoZones.get(state.zone).boundary:state.mode==='room'?survey.boundary:floor.boundary;
  const [w,d]=printerHalfSize(moving||{stand});
  const ring=corners(x,y,0,-w,-d,w,d);
  if(room&&(!ring.every(p=>containsRoomPoint(room,p))||unambiguousRoomAt(floor.n,x,y)!==room))return false;
  const overlaps=outline=>!outline.every(p=>p[0]<x-w)&&!outline.every(p=>p[0]>x+w)&&
    !outline.every(p=>p[1]<y-d)&&!outline.every(p=>p[1]>y+d)&&overlapDepth(ring,outline)>.001;
  const blocked=([a,b,c,e])=>overlaps([[a,b],[c,b],[c,e],[a,e]]);
  if(!ring.every(p=>inside(p,zone)&&inside(p,floor.boundary))||
    blocked(floor.arch.lift.shaft)||floor.arch.stairs.some(blocked)||
    floor.visibleDoors.some(door=>doorZones(door).some(overlaps)))return false;
  const obstacle=m=>m.z<.93&&m.z+m.h>.05&&furnitureVisible(m)&&overlaps(m.corners);
  if(geometry.get(floor.n).solids.some(obstacle)||floorFurniture.get(floor.n).some(obstacle))return false;
  if(room&&floor.n===5&&blockMesh().some(obstacle))return false;
  for(const s of seats())if(s.floor===floor.n){
    if(stationFootprint(s).some(overlaps)||room&&stationMesh(s).some(obstacle))return false;
  }
  return !floorPrinters().some(p=>p!==moving&&p.floor===floor.n&&printerMesh(p).some(obstacle));
}
function freePrinterSpot(room,moving){
  // Search on the destination floor without changing the current view or draft.
  for(let radius=0;radius<=4.5;radius+=.25){
    const steps=Math.max(1,Math.ceil(2*Math.PI*radius/.25));
    for(let i=0;i<steps;i++){
      const a=2*Math.PI*i/steps,x=round(room.x+radius*Math.cos(a)),y=round(room.y+radius*Math.sin(a));
      if(printerFits(x,y,false,moving,room))return {x,y};
    }
  }
}
function nextPrinterId(floor){
  let n=1;
  while(siteById.has('printer-'+floor+'-'+n))n++;
  return 'printer-'+floor+'-'+n;
}
function printerHalfSize(o){
  if(!o.stand)return [.27,.24];
  const p=o.profile||standProfile();return [p.width/2,p.depth/2];
}
function floorPoint(sx,sy){
  const {p,k,tilt,cs,sn}=camera(),[ox,oy]=p(0,0);
  const u=(sx-ox)/k,v=(sy-oy)/(k*tilt);
  return {x:round(cs*u+sn*v),y:round(-sn*u+cs*v)};
}
function placePrinter(sx,sy){
  const {x,y}=floorPoint(sx,sy);
  const stand=placingPrinter==='stand';
  if(!printerFits(x,y,stand)){status('Выберите свободное место внутри этажа, вдали от дверей и лестниц.');return}
  const printer=addSite({kind:'printer',floor:state.floor,id:nextPrinterId(state.floor),
    uid:newId(),x,y,angle:0,customName:'',model:'',ip:'',...(stand?{stand:true,profile:standProfile()}:{})});
  invalidateFloor();printerMode(false);choose(printer);refreshTerms();
  el('.printer-card input')?.focus({preventScroll:true});
}
function restorePrinters(layout){
  if(!Array.isArray(layout.printers))return;
  for(const item of layout.printers){
    if(!item||!floors.has(item.floor)||typeof item.id!=='string'||!/^printer-[345]-[1-9]\d*$/.test(item.id)
      ||siteById.has(item.id)||![item.x,item.y].every(Number.isFinite)
      ||!inside([item.x,item.y],floors.get(item.floor).boundary))continue;
    const {id,floor,x,y}=item;
    const printer=addSite({kind:'printer',id,floor,x,y,angle:0});
    if(item.stand===true){printer.stand=true;printer.profile=readProfile(item.profile,standProfile())||standProfile()}
    for(const key of ['customName','model','cartridges',...recordKeys])printer[key]=typeof item[key]==='string'?item[key]:'';
    for(const key of ['checkedOn','checkedBy'])if(typeof item[key]==='string'&&item[key])printer[key]=item[key];
    if(!printer.stand&&item.survey)printer.survey=readSurvey(item.survey);
    if(siteById.get(item.publicRoom)?.kind==='room'&&siteById.get(item.publicRoom).floor===floor)printer.publicRoom=item.publicRoom;
  }
}
function printerRoom(panel,o){
 if(o.kind!=='printer')return;
 const room=locationRoom(o);
 if(!editing){if(room)panel.append(action('Кабинет '+roomLabel(room),()=>choose(room,true)));return}
 const pick=dom('select');pick.add(new Option('Кабинет не указан',''));
 for(const r of roomSites.filter(r=>r.floor===o.floor))pick.add(new Option(roomLabel(r),r.id));
 pick.value=room?.id||'';pick.oninput=()=>{
  o.publicRoom=pick.value;
  if(o.floor===4){invalidateFloor();draw()}
 };
 field(panel,'Кабинет принтера',pick);
 if(!isStand(o))panel.append(dom('small','Поле меняет только подпись. Для смены места выберите «Перенести принтер».','panelnote'));
}
function standFull(o){return o.profile.devices.filter(d=>d.type==='printer').length>=Math.floor(o.profile.width/.42)}
function standCard(panel,o){
  printerRoom(panel,o);
  const form=dom('div',null,'seat-form');
  const printers=o.profile.devices.filter(d=>d.type==='printer');
  function refresh(){stationMeshes.delete(o);refreshTerms();renderInspector()}
  for(const d of printers){
    const type=deviceLabel(o,d);
    const box=dom('details',null,'seat-printer');
    box.append(dom('summary',[type,d.name].filter(Boolean).join(' · ')));
    box.open=printers.length===1||selectedUnit===d.id;
    const fields=dom('div',null,'seat-fields');
    for(const [key,label] of [['name','Название'],['model','Модель'],['ip','IP']]){
      if(editing){
        const input=dom('input');input.value=d[key]||'';input.maxLength=200;
        input.oninput=()=>{d[key]=input.value};
        input.onchange=()=>{box.firstChild.textContent=[type,d.name].filter(Boolean).join(' · ');refreshTerms()};
        field(fields,label,input).classList.add('wide');
      }else if(d[key])fields.append(dom('span',label),dom('b',d[key]));
    }
    if(editing)fields.append(action('Перенести принтер',()=>relocatePrinter(o,d),'wide'));
    if(hosted)fields.append(action('QR-код устройства',()=>showCode('device',d.uid||legacyId(o,d)),'wide'));
    inventoryFields(fields,d,'printer');
    if(editing)fold(fields,'Подключить к розетке',body=>connectionForm(body,{seat:o,unit:diskUnit(d)}));
    if(editing)fields.append(action('На склад',()=>storeDevice(o,d)),action('Убрать '+type.toLowerCase(),()=>askAtlas('Убрать устройство и подключения?',()=>{
      freeLinks(o,diskUnit(d));
      o.profile.devices.splice(o.profile.devices.indexOf(d),1);refresh();
    }),'remove'));
    box.append(fields);form.append(box);
  }
  if(!printers.length)form.append(dom('p','Тумба пуста.','panelnote'));
  if(editing){
    for(const type of ['Принтер','МФУ'])form.append(action('+ '+type,()=>{
      if(standFull(o)){
        status('На тумбе больше нет места.');return;
      }
      const count=o.profile.devices.length;
      addDevice(o,'printer');
      if(o.profile.devices.length>count)o.profile.devices.at(-1).printerKind=type;
      refresh();
    }));
    if(editLevel==='full')form.append(action('Удалить тумбу',requestDelete,'remove'));
  }
  panel.append(form);networkSummary(panel,o);
}
function printerCard(panel,o){
  if(editing)panel.append(action('Перенести принтер',()=>relocatePrinter(o)),action('Передать на склад',()=>storeDevice(o,o)));
  if(hosted)panel.append(action('QR-код устройства',()=>showCode('device',o.uid||legacyId(o,o))));
  printerRoom(panel,o);
  const box=dom('div',null,'seat-fields printer-card');
  for(const [key,label] of [['customName','Название'],['model','Модель'],['ip','IP']]){
    if(editing){
      const input=dom('input');input.value=o[key];input.maxLength=200;
      input.oninput=()=>{o[key]=input.value};
      input.onchange=()=>{refreshTerms();caption();draw()};
      field(box,label,input).classList.add('wide');
    }else box.append(dom('span',label,'wide'),dom('b',o[key]||'Не указано','wide'));
  }
  inventoryFields(box,o,'printer');
  if(editing)fold(box,'Подключить к розетке',body=>connectionForm(body,{seat:o,unit:'printer'}));
  if(editing&&editLevel==="full")box.append(action('Удалить принтер',requestDelete,'remove'));
  panel.append(box);networkSummary(panel,o);
}
function printerMesh(o){
  if(o.stand)return stationMesh(o);
  const mesh=[];
  const part=(u,v,w,d,z,h,color)=>centredBox(mesh,o.x+u,o.y+v,w,d,z,h,0,color);
  part(0,0,.52,.46,0,.08,'graphite');
  part(0,0,.54,.48,.08,.65,'pale513');
  part(0,.242,.43,.012,.38,.025,'steel513');
  part(0,0,.53,.47,.73,.12,'steel513');
  part(0,.2,.34,.085,.76,.05,'graphite');
  part(0,-.04,.51,.38,.85,.07,'pale513');
  part(.16,.19,.13,.08,.85,.03,'display513');
  return mesh;
}
function printerMarks(cam){
  for(const o of floorPrinters()){
    if(o.floor!==state.floor||state.mode==='survey'&&zoneFor(o)?.key!==state.zone||state.mode==='room'&&!belongsToSurvey(o))continue;
    const plan=state.mode==='plan',selected=state.selection===o.id;
    const [x,y]=cam.p(o.x,o.y,plan?0:.46);
    const width=o.stand?o.profile.width:.54,depth=o.stand?o.profile.depth:.48;
    const ring=corners(o.x,o.y,0,-width/2,-depth/2,width/2,depth/2);
    if(plan||selected)polygon(ring.map(p=>cam.p(...p,plan?0:o.stand?o.profile.height:.93)),plan?'#08776f':'#16849244','#075fdf',2);
    hits.push({o,x,y,w:Math.max(16,cam.k*width),h:Math.max(16,cam.k*(plan?depth:depth*cam.tilt+.92*cam.rise))});
    const progress=showSurveySpots()?surveyPalette[surveyStatus(o)]:null;
    if(routing&&(o.id===routeStart?.id||o.id===routeDesk))continue;
    if(editing||state.equipment||selected||cam.k<30||progress){
      const pos=cam.p(o.x,o.y,plan?0:1),title=o.customName||objectCode(o);
      sceneLabels.push({o,x:pos[0],y:pos[1],dy:-12,text:progress?progress.mark+' '+title:title,tone:progress?.color});
    }
  }
}
function registerSeat(room,id,x,y,angle,template){
  return addSite({id,label:id,kind:'seat',room:room.id,floor:room.floor,x,y,angle,profile:profileFor(id,template)});
}
// Chrome can share file: storage between different HTML documents. A downloaded
// snapshot must not silently open the later state of its source (or vice versa).
const embedded=document.getElementById('office-layout-seed');
const layoutKey='office-atlas.workstations.v1'+(embedded?':copy:'+(embedded.dataset.copy||location.pathname):'');
let committed={rev:0,rows:[]},editing=false,editLevel='basic',activeRoom='',foundPC=null;
let stock=[],seatView={},surveyReturn=null,lastDrawingEdit='';
const editUndo=[],editRedo=[];
let editActionBefore=null,restoringEditState=false,editLevelRevision=0;
const HISTORY_LIMIT=100;
function captureEditState(){
  const {floor,mode,zone,zoom,angle,elevation,overhead,panX,panY}=state;
  return {layout:structuredClone(snapshotLayout(committed.rev)),selection:state.selection,activeRoom,originalDraft,editLevel,editLevelRevision,
    view:{floor,mode,zone,zoom,angle,elevation,overhead,panX,panY},unit:selectedUnit,port:selectedJack,tab:{...seatView}};
}
function historyKey(snapshot){return JSON.stringify(snapshot.layout)}
// Preserve every draft update while treating one uninterrupted field edit as one undo step.
const typingHistory=new WeakMap();
let editingField=null;
function beginEditAction(field=null){
  if(!editing||restoringEditState||editActionBefore)return;
  editingField=field;editActionBefore=captureEditState();
}
function finishEditAction(){
  const before=editActionBefore,field=editingField;editActionBefore=editingField=null;
  if(!before||!editing||restoringEditState)return;
  const current=historyKey(captureEditState());
  if(historyKey(before)===current)return;
  const start=field&&typingHistory.get(field);
  if(start&&editUndo.at(-1)===start){
    if(historyKey(start)===current){editUndo.pop();typingHistory.delete(field)}
  }else{
    editUndo.push(before);if(editUndo.length>HISTORY_LIMIT)editUndo.shift();
    if(field)typingHistory.set(field,before);
  }
  editRedo.length=0;updateEditHistoryUI();trackDraft();
}
function updateEditHistoryUI(){
  const undo=el('[data-edit=undo]'),redo=el('[data-edit=redo]');
  if(undo)undo.disabled=!editing||!editUndo.length;
  if(redo)redo.disabled=!editing||!editRedo.length;
}
function restoreEditState(snapshot,{syncDraft=true}={}){
  restoringEditState=true;
  try{
    applyLayout(snapshot.layout);activeRoom=snapshot.activeRoom;originalDraft=snapshot.originalDraft||null;
    if(snapshot.selection?.startsWith('chair:')){
      const desk=siteById.get(snapshot.selection.slice(6));
      if(desk?.profile.chair)deskChair(desk);
    }
    // A transfer can switch floors or detailed room views. Undo the context with the selection.
    cancelPlacement();
    if(snapshot.view)Object.assign(state,snapshot.view);
    // Undo the wizard's automatic switch only until the user picks a mode.
    if(snapshot.editLevelRevision===editLevelRevision&&snapshot.editLevel!==editLevel)setEditLevel(snapshot.editLevel);
    state.selection=siteById.has(snapshot.selection)?snapshot.selection:null;
    selectedUnit=snapshot.unit||0;selectedJack=snapshot.port;seatView=snapshot.tab||{};lastObject=state.selection;
    foundPC=null;invalidateFloor();refreshTerms();update();
    if(syncDraft)trackDraft();
  }finally{restoringEditState=false}
}
function undoEdit(){
  // A toolbar click may still have a change event queued by the field losing focus.
  finishEditAction();
  if(!editing||!editUndo.length)return;
  editRedo.push(captureEditState());restoreEditState(editUndo.pop());updateEditHistoryUI();status('Последнее действие отменено.');revealJack();
}
function redoEdit(){
  finishEditAction();
  if(!editing||!editRedo.length)return;
  editUndo.push(captureEditState());restoreEditState(editRedo.pop());updateEditHistoryUI();status('Действие повторено.');revealJack();
}
const gridsByFloor=new Map();
let floorCache=null;
const furnitureObjects=new Map();
let removedFurniture=new Set();
const furnitureVisible=s=>!removedFurniture.has(s.furnitureId);
function invalidateFloor(){
  gridsByFloor.clear();floorCache=null;
}
function applyLayout(layout){
  stock=structuredClone(layout.stock||[]);
  for(const [id,o] of siteById)if(o.chairOf)siteById.delete(id);
  removedFurniture=new Set(Array.isArray(layout.removedFurniture)?layout.removedFurniture.filter(id=>typeof id==='string'):[]);
  removedOutlets=new Set(Array.isArray(layout.removedOutlets)?layout.removedOutlets.filter(id=>outletOrigins.has(id)):[]);
  invalidateFloor();
  for(let i=sites.length-1;i>=0;i--){
    if(sites[i].kind==='seat'||sites[i].kind==='printer'){siteById.delete(sites[i].id);sites.splice(i,1)}
  }
  for(const s of originalSeats.values())if(!layout.removed?.includes(s.id))registerSeat(s.roomId?siteById.get(s.roomId):fieldRoom,s.id,s.x,s.y,s.angle);
  for(const [roomID,id,x,y,angle] of layout.rows){
    const room=siteById.get(roomID);
    if(!room||room.kind!=='room'||!(photoSeats.get(id)?.roomId===room.id||new RegExp('^'+room.label+'-(0[1-9]|[1-9][0-9])$').test(id)))continue;
    if(![x,y,angle].every(Number.isFinite)||!inside([x,y],floors.get(room.floor).boundary))continue;
    const s=siteById.get(id);
    if(s?.kind==='seat'&&s.room===roomID)Object.assign(s,{x,y,angle});
    else if(!s)registerSeat(room,id,x,y,angle);
  }
  restorePrinters(layout);
  restoreDetails(layout);
}
function snapshotRows(){
  return seats().filter(s=>{
    const base=originalSeats.get(s.id);
    return !base||base.x!==s.x||base.y!==s.y||base.angle!==s.angle;
  }).map(s=>[s.room,s.id,s.x,s.y,s.angle]);
}
// File metadata only. The Firestore layout and previous unversioned copies stay compatible.
function layoutCopy(layout){
  const {atlasCopy,...snapshot}=layout;
  const bytes=new TextEncoder().encode(JSON.stringify(snapshot)).length;
  return {...snapshot,atlasCopy:{schema:1,model:hosted?.version||'локальный файл',bytes}};
}
function validLayout(data){
  if(data?.atlasCopy!==undefined){
    const {atlasCopy,...snapshot}=data;
    if(atlasCopy?.schema!==1||typeof atlasCopy.model!=='string'||
       atlasCopy.bytes!==new TextEncoder().encode(JSON.stringify(snapshot)).length)return false;
  }
  const id=v=>typeof v==='string'&&v.length>0;
  const list=(items,key)=>Array.isArray(items)&&items.every(item=>id(key(item)))&&new Set(items.map(key)).size===items.length;
  const dict=v=>v===undefined||v!==null&&typeof v==='object'&&!Array.isArray(v);
  return data&&Number.isSafeInteger(data.rev)&&data.rev>=0&&list(data.rows,r=>r?.[1])
    &&data.rows.every(r=>Array.isArray(r)&&r.length===5&&id(r[0])&&r.slice(2).every(Number.isFinite))
    &&[data.removed,data.removedOutlets,data.removedFurniture].every(v=>v===undefined||list(v,x=>x))
    &&(data.stock===undefined||list(data.stock,d=>d?.uid)&&data.stock.every(d=>Object.hasOwn(catalog,d.type)))
    &&(data.printers===undefined||list(data.printers,p=>p?.id))
    &&[data.profiles,data.outlets,data.ports,data.checks].every(dict)
    &&Object.values(data.ports||{}).every(Array.isArray);
}
let incompatibleLayout='',offerDraftDownload=false;
function readLocal(){
  if(hosted)return null;
  try{
    const current=localStorage.getItem(layoutKey);
    if(current){const data=JSON.parse(current);return validLayout(data)?data:null}
    if(embedded)return null;
    // The former private-host page stored the map in its outer Sites widget.
    // Read that exact page's layout until an explicit save. Keep the old copy.
    const key='codex:visualization-widget-state-v2:'+JSON.stringify([location.pathname,location.search]);
    const old=JSON.parse(localStorage.getItem(key))?.privateContent;
    return old?.edition==='office-room-513-v1'&&validLayout(old.layout)?old.layout:null;
  }catch{return null}
}
function adoptLayout(data){
  if(editing||!validLayout(data)||data.rev<=committed.rev)return;
  committed=data;applyLayout(data);incompatibleLayout=missingLayoutObjects(data);refreshTerms();
  el('.room-survey[open]')?.refreshLayout();
  el('.survey-issues[open]')?.refreshLayout();
  el('.drawing-check[open]')?.refreshLayout();
  el('.review-dialog[open]')?.refreshLayout();
  if(routing){if(tour.open)tour.close();refreshRoute()}
}
applyLayout(committed);
