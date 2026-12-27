function previewedDesk(){return drag?.preview?drag.seat:null}
function paintDeskPreview(cam){
  const desk=previewedDesk();
  if(!desk||desk.floor!==state.floor)return;
  const {x,y,valid}=drag.preview,plan=state.mode==='plan';
  const color=valid?'#2dd4bf':'#fb7185';
  if(!plan){
    ctx.save();ctx.globalAlpha=.38;
    paintSolids(makeFurniture(null,{...desk,x,y}),cam,0);
    ctx.restore();
  }
  for(const ring of stationFootprint(desk,x,y)){
    const points=ring.map(p=>cam.p(...p,plan?0:desk.profile.height+.025));
    polygon(points,color+'42','#13202d',5);
    polygon(points,null,color,2.5);
  }
}
function highlightDesk(cam){
  const desk=selectedObject();if(desk?.kind!=='seat'||desk.floor!==state.floor||desk===previewedDesk())return;
  const z=state.mode==='plan'?0:desk.profile.height+.025;
  const points=tableOutline(desk.x,desk.y,desk.angle,desk.profile).map(([x,y])=>cam.p(x,y,z));
  const color=glowInput.value;
  ctx.save();ctx.shadowColor=color;ctx.shadowBlur=8;
  polygon(points,color+'35','#13202d',5);polygon(points,null,color,2.5);ctx.restore();
}
function furnitureMarks(cam){
  if(!editing)return;
  const plan=state.mode==='plan';
  for(const o of furnitureObjects.values()){
    if(o.floor!==state.floor||removedFurniture.has(o.id))continue;
    if(state.mode==='survey'&&zoneFor(o)?.key!==state.zone)continue;
    if(state.mode==='room'&&!inside([o.x,o.y],survey.boundary))continue;
    const active=state.selection===o.id;
    if(plan||active)for(const s of o.solids){
      const points=s.corners.map(p=>cam.p(...p,plan?0:s.z+s.h));
      if(plan)(o.label==='Стул'?chairFaces:fixtureFaces).push({o,points});
      polygon(points,active?'#2dd4bf45':'#54718440',active?'#2dd4bf':'#45627d',active?2:1);
    }
    const [x,y]=cam.p(o.x,o.y,plan?0:Math.max(...o.solids.map(s=>s.z+s.h))+.08);
    sceneLabels.push({o,x,y,text:o.label});
  }
}
function furnitureInRoom(o,room){
  const zone=roomZones.get(room.id);
  if(room===fieldRoom)return inside([o.x,o.y],survey.boundary);
  if(zone?.roomIds.length===1)return inside([o.x,o.y],zone.boundary);
  if(!roomContours.has(room.id))traceRooms(floors.get(room.floor));
  return !!roomContours.get(room.id)?.some(ring=>inside([o.x,o.y],ring));
}
function paintMapDetails(cam){
  if(cleanView){if(routing){paintRoute(cam);drawSceneLabels(cam)}return}
  furnitureMarks(cam);
  if(editing)for(const face of chairFaces)if(face.o.id===state.selection)polygon(face.points,'#19dce844',glowInput.value,1.5);
  highlightDesk(cam);
  printerMarks(cam);
  paintOutlets(cam);
  paintRoute(cam);
  if(hovered?.kind==='room'||selectedObject()?.kind==='room')outlineRoom(cam);
  drawSceneLabels(cam);
  paintDeskPreview(cam);
}
// A single backing layer keeps labels, routes and hover independent of the model.
function floorModel(f,cam,dpr){
  const {width,height}=canvas;
  const pad=Math.round(Math.min(160*dpr,width*.2,height*.25));
  if(editing||cameraTween||drag?.orbit||(width+2*pad)*(height+2*pad)>6000000){
    model(f,cam,0);return;
  }
  const key=[f.n,width,height,dpr,state.zoom,state.angle,state.elevation,state.overhead,routing].join('/');
  let dx=0,dy=0;
  if(floorCache?.key===key){
    dx=Math.round((state.panX-floorCache.x)*dpr);
    dy=Math.round((state.panY-floorCache.y)*dpr);
  }
  if(floorCache?.key!==key||Math.abs(dx)>pad||Math.abs(dy)>pad){
    // Overscan a small margin so short pans only move an existing bitmap.
    const image=floorCache?.image||document.createElement('canvas'),main=ctx;
    if(image.width!==width+2*pad||image.height!==height+2*pad){
      image.width=width+2*pad;image.height=height+2*pad;
    }
    try{
      ctx=image.getContext('2d');ctx.resetTransform();ctx.clearRect(0,0,image.width,image.height);
      ctx.setTransform(dpr,0,0,dpr,pad,pad);renderMargin=pad/dpr;
      model(f,cam,0);
    }finally{ctx=main;renderMargin=0}
    floorCache={key,image,x:state.panX,y:state.panY};dx=dy=0;
  }
  ctx.save();ctx.resetTransform();ctx.drawImage(floorCache.image,dx-pad,dy-pad);ctx.restore();
}
function paint(){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const dpr=Math.min(window.devicePixelRatio||1,preferences.simple?1:2);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
  sceneLabels=deskVisit||cleanView&&!routing?null:[];
  sceneBlocks.length=fixtureFaces.length=0;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);hits=[];deskSurfaces=[];chairFaces.length=0;if(deskVisit){paintDeskView(w,h);return}const cam=camera();
  if(state.mode==='survey'){drawPhotoRoom(cam);paintMapDetails(cam);return}
  if(state.mode==='room'){drawRoom(cam);paintMapDetails(cam);return}
  if(!state.floor){
    for(const f of plans){
      const z=(f.n-3)*13;model(f,cam,z);
      if(cleanView)continue;
      const hull=f.boundary.map(([x,y])=>cam.p(x,y,z)),left=hull.reduce((a,b)=>a[0]<b[0]?a:b);
      const x=clamp(left[0]-15,29,w-29),y=left[1];
      // Earlier floors can be hidden behind the next slab in the cutaway.
      const above=plans.filter(g=>g.n>f.n).map(g=>g.boundary.map(p=>cam.p(...p,(g.n-3)*13-.36)));
      sceneLabels.push({floor:f.n,x,y,text:f.n+' этаж'});
      if(state.rooms)for(const o of f.targets.filter(t=>t.kind==='room')){
        const [x,y]=cam.p(o.x,o.y,z+.2);
        if(!above.some(r=>inside([x,y],r)))sceneLabels.push({o,x,y,text:roomNumber(o)});
      }
    }
    if(sceneLabels)drawSceneLabels(cam);
  }else{
    const f=floors.get(state.floor);if(state.mode==='plan')paintPlan(f,cam);else floorModel(f,cam,dpr);overlays(f,cam);if(state.mode==='model'||routing||editing||state.rooms||state.marks||state.desks||state.computers||state.equipment||state.surveyProgress||state.people||state.incomplete)surveyMarks(cam,false);paintMapDetails(cam);
  }
}
function deskPrinterHit(point){
  for(let i=deskSurfaces.length-1;i>=0;i--){
    const {o,printers}=deskSurfaces[i];
    const printer=printers.find(p=>p.faces.some(f=>inside(point,f)));
    if(printer&&canEditDesk(o))return {o,printer};
  }
}
// Match the visible layer first. Grow only its free margin to a 24 px
// target; a nearby label must never steal the centre of a smaller symbol.
function nearest(x,y){
  const picking=routing&&(pickingStart||pickingEnd);
  let best,rank=0,distance=Infinity;
  for(const h of hits){
    if(picking&&!h.floor&&!['room','seat','printer'].includes(h.o?.kind)&&!(pickingStart&&h.o?.kind==='lift'))continue;
    const dx=Math.abs(h.x-x),dy=Math.abs(h.y-y);
    if(dx>Math.max(12,h.w/2)||dy>Math.max(12,h.h/2))continue;
    const d=dx*dx+dy*dy,direct=dx<=h.w/2&&dy<=h.h/2;
    if(h.sceneLabel&&direct)return h;
    const priority=h.marker&&d<=h.marker*h.marker?3:direct?2:1;
    if(priority>rank||priority===rank&&d<distance){best=h;rank=priority;distance=d}
  }
  if(rank===3)return best;
  const chair=chairUnder(x,y);
  if(chair)return {o:chair,chair:true};
  if(rank>1)return best;
  const point=[x,y],printer=deskPrinterHit(point);
  if(printer)return picking?{o:printer.o}:printer;
  const fixture=editing&&fixtureFaces.findLast(f=>inside(point,f.points));
  if(fixture)return {o:fixture.o};
  const seat=deskUnder(x,y);
  if(seat)return {o:seat};
  if(best)return best;
  const room=!editing&&(picking?pickingEnd:!state.selection)&&roomAtOverview(x,y);
  if(room)return {o:room};
}
function canEditDesk(o){
  return true;
}
function dragTarget(x,y){
  if(!editing||editLevel!=='full')return null;
  const o=nearest(x,y)?.o;
  return o&&o.id===state.selection&&(o.kind==='seat'||o.kind==='printer'||movableOutlet(o))?o:null;
}
function deskUnder(x,y){
  const point=[x,y];
  if(routing&&!editing){
    const seat=deskSurfaces.findLast(s=>inside(point,s.polys[0]));
    if(seat)return seat.o;
  }
  return deskSurfaces.findLast(s=>s.polys.some(p=>inside(point,p)))?.o;
}
let drag=null;
function local(e){const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
canvas.oncontextmenu=e=>e.preventDefault();
function objectActions(o){
 const title=o.kind==='room'?roomTitle(o):objectTitle(o);
 const dlg=toolDialog(title);
 const command=(name,fn)=>dlg.append(action(name,()=>{dlg.close();fn()}));
 command('Показать на карте',()=>choose(o,true));
 const copy=copyButton(title,'название');copy.textContent='Копировать название';dlg.append(copy);
 if(o.room&&siteById.has(o.room))command('Перейти в кабинет',()=>choose(siteById.get(o.room),true));
 if(o.kind==='seat'&&!isStand(o)){
  for(const [i,t] of [[1,'Открыть технику'],[2,'Открыть подключения']])command(t,()=>{choose(o);el('.seat-tabs')?.children[i].click()});
  if(editing&&o.profile.employee?.trim())command('Переселить сотрудника',()=>moveEmployee(o));
  if(hosted)command('QR-код места',()=>showCode('seat',o.profile.uid||o.id));
 }
 if(o.kind==='printer'&&!isStand(o)){
  if(editing){
   command('Перенести принтер',()=>relocatePrinter(o));
   command('Передать на склад',()=>storeDevice(o,o));
  }
  if(hosted)command('QR-код устройства',()=>showCode('device',o.uid||legacyId(o,o)));
 }
 if(editing&&editLevel==='full'&&(o.kind==='seat'||o.kind==='printer'||movableOutlet(o)))command('Удалить объект…',()=>{choose(o);requestDelete()});
}
// Two contacts control the camera, never a selected desk or outlet.
const contacts=new Map();
let pinch=null;
function measurePinch(){
  const [[ax,ay],[bx,by]]=contacts.values();
  return {x:(ax+bx)/2,y:(ay+by)/2,distance:Math.max(8,Math.hypot(ax-bx,ay-by))};
}
function finishContact(e){
  if(!contacts.delete(e.pointerId)||!pinch)return false;
  if(contacts.size===1){
    const [id,[x,y]]=contacts.entries().next().value;
    drag={id,x,y,px:state.panX,py:state.panY,moved:true};
  }
  pinch=null;
  return true;
}
canvas.onpointerdown=e=>{
  if(e.pointerType==='touch'){
    if(contacts.size>=2||(drag&&!contacts.has(drag.id)))return;
    contacts.set(e.pointerId,local(e));
    if(contacts.size===2){
      canvas.setPointerCapture(e.pointerId);
      if(drag?.seat){
        Object.assign(drag.seat,{x:drag.sx,y:drag.sy,angle:drag.angle});
        update();
      }
      // A pan arrives one pointer at a time. Always compare with the start
      // so clamping an intermediate distance cannot change the final zoom.
      drag=null;pinch={...measurePinch(),zoom:state.zoom,panX:state.panX,panY:state.panY};return;
    }
  }else if(contacts.size)return;
  if((e.button!==0&&e.button!==2)||drag)return;
  const orbit=state.mode!=='plan'&&(e.button===2||e.shiftKey);
  const [x,y]=local(e),seat=e.button===0&&!orbit&&editing&&!placingPrinter&&state.floor?dragTarget(x,y):null;
  drag={x,y,px:state.panX,py:state.panY,moved:false,id:e.pointerId,seat,orbit,azimuth:state.angle,elevation:state.elevation};
  if(seat){
    drag.sx=seat.x;drag.sy=seat.y;drag.angle=seat.angle;drag.cam=camera();state.selection=seat.id;
    if(seat.kind==='seat'){
      activeRoom=seat.room;
      if(ghostMove)drag.dropObstacles=deskObstacles(seat);
    }
    foundPC=null;status('');update();
  }
  canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove=e=>{
  const [x,y]=local(e);
  if(e.pointerType==='touch'){
    if(!contacts.has(e.pointerId))return;
    contacts.set(e.pointerId,[x,y]);
    if(pinch){
      const next=measurePinch();
      zoomAt(next.distance/pinch.distance,pinch.x,pinch.y,pinch);
      state.panX+=next.x-pinch.x;state.panY+=next.y-pinch.y;
      return;
    }
  }
  if(!drag){
    hoverRoom(nearest(x,y),x,y);
    canvas.classList.toggle('move-seat',editing&&!!dragTarget(x,y));return;
  }
  if(drag.id!==e.pointerId)return;
  const dx=x-drag.x,dy=y-drag.y;
  if(Math.hypot(dx,dy)>4)drag.moved=true;
  if(!drag.moved)return;
  if(drag.orbit){
    if(state.overhead){state.overhead=false;update()}
    state.angle=drag.azimuth+dx*.009;state.elevation=clamp(drag.elevation+dy*.004,.25,.96);
  }else if(drag.seat&&editing){
    const s=drag.seat,{k,cs,sn,tilt}=drag.cam;
    const snap=n=>gridSnap.checked&&s.kind==='seat'?Math.round(n*10)/10:round(n);
    const wx=snap(drag.sx+(cs*dx+sn*dy/tilt)/k),wy=snap(drag.sy+(-sn*dx+cs*dy/tilt)/k);
    if(s.kind==='printer'){
      if(printerFits(wx,wy,s.stand,s)){s.x=wx;s.y=wy;invalidateFloor();status('')}
      else status('Для перемещения нужно свободное место вдали от дверей и лестниц.');
    }else if(movableOutlet(s)){dragOutlet(s,wx,wy);status('')}
    else if(drag.dropObstacles){
      drag.preview={x:wx,y:wy,valid:canDropDesk(s,wx,wy,drag.dropObstacles)};
    }else moveDesk(s,wx,wy);
  }else{state.panX=drag.px+dx;state.panY=drag.py+dy}
  draw();
};
canvas.onpointerup=e=>{
  if(finishContact(e))return;
  if(!drag||drag.id!==e.pointerId)return;
  const previous=drag;drag=null;
  if(e.button===2){
    if(!previous.moved&&!routing&&!placingPrinter){
      const o=nearest(...local(e))?.o;
      if(o&&(o.kind==='room'||o.kind==='seat'||o.kind==='printer'||movableOutlet(o)))objectActions(o);
    }else if(previous.moved&&!editing)save();
    return;
  }
  if(!previous.moved&&!previous.orbit&&placingPrinter&&editing){
    placePrinter(...local(e));return;
  }
  if(!previous.moved&&!previous.orbit&&routing&&!pickingStart&&!pickingEnd)routeMode(false);
  if(!previous.moved&&!previous.orbit&&!routing){
    const picked=nearest(...local(e));
    if(picked?.chair){state.selection=picked.o.id;root.classList.remove('folded');reopen.hidden=true;update();return}
    if(movableOutlet(picked?.o)||picked?.o?.kind==='printer'||editing&&picked?.o?.kind==='furniture'){choose(picked.o);return}
    if(picked?.printer){
      choose(picked.o);selectedUnit=picked.printer.id;renderInspector();
      el('.seat-printer[open],.seat-more[open]')?.scrollIntoView({block:'nearest'});
      return;
    }
  }
  if(!previous.moved&&!previous.seat&&!previous.orbit){
    const xy=local(e),hit=nearest(...xy);
    if(lastRoomTap&&performance.now()-lastRoomFocus<360&&selectedObject()?.kind==='room'&&Math.hypot(xy[0]-lastRoomTap[0],xy[1]-lastRoomTap[1])<6)return;
    if(hit?.floor){changeFloor(hit.floor);return}
    if(routing&&(pickingStart||pickingEnd)){
      if(pickingStart&&hit?.o?.kind==='lift'){setEndpoint(lobbyPoint(hit.o.floor),true);return}
      if(hit?.o){handleRouteDesk(hit.o);return}
      if(pickingStart&&state.floor)handleRoutePoint(...xy);
      return;
    }
    const o=hit?.o;
    if(!o){clearMapSelection();return}
    if(o.kind==='room'){
      if(performance.now()-lastRoomFocus<380&&o===selectedObject())return;
      lastRoomFocus=performance.now();lastRoomTap=xy;choose(o,true,null,true);return;
    }
    if(canEditDesk(o))choose(o,o.kind==='lift');
  }else if(previous.moved&&previous.seat){
    if(previous.preview?.valid)Object.assign(previous.seat,{x:previous.preview.x,y:previous.preview.y});
    if(previous.preview)draw();
    if(previous.seat.kind==='printer')finishPrinterDrop(previous.seat,previous.sx,previous.sy);
    for(const input of root.querySelectorAll('[data-coordinate]'))input.value=previous.seat[input.dataset.coordinate];
  }else if(previous.moved&&!editing)save();
};
// A card can open on pointerup under the finger. Suppress the ensuing
// compatibility click only if it would land outside the original canvas.
canvas.addEventListener('touchend',e=>{
  const p=e.changedTouches[0];
  if(e.cancelable&&p&&document.elementFromPoint(p.clientX,p.clientY)!==canvas)e.preventDefault();
},{passive:false});
canvas.onlostpointercapture=canvas.onpointercancel=e=>{
  if(finishContact(e))return;
  if(!drag||drag.id!==e.pointerId)return;
  if(drag.seat){drag.seat.x=drag.sx;drag.seat.y=drag.sy;drag.seat.angle=drag.angle;draw()}drag=null;
  if(editing&&e.type==='lostpointercapture')finishEditAction();
};
let wheelSave;canvas.addEventListener('wheel',e=>{e.preventDefault();zoomAt(Math.exp(-clamp(e.deltaY,-120,120)*.0024),...local(e));clearTimeout(wheelSave);wheelSave=setTimeout(save,250)},{passive:false});
function update(){
  if(state.floor&&state.mode==='plan')loadPlan(floors.get(state.floor));
  el('.route-bar').hidden=editing;
  if(editing&&routing)routeMode(false);
  if(routing){syncRouteTools();routeDirections()}
  for(const b of routePanel.querySelectorAll('[data-leg]'))b.setAttribute('aria-pressed',String(+b.dataset.leg===state.floor));
  for(const b of root.querySelectorAll('button[data-floor]'))b.setAttribute('aria-pressed',String(Number(b.dataset.floor)===state.floor));
  for(const b of root.querySelectorAll('[data-mode]')){b.disabled=!state.floor&&b.dataset.mode==='plan';b.setAttribute('aria-pressed',String(b.dataset.mode===(state.mode==='plan'?'plan':'model')))}
  el('.compare-option').hidden=state.mode!=='plan';
  for(const c of root.querySelectorAll('.bottom input,.layers input')){c.checked=c.value==='quietPorts'?!!state.marks&&!state.quietPorts:!!state[c.value];c.disabled=!state.floor}
  const zone=state.mode==='survey'?photoZones.get(state.zone):null;
  const menuKey=state.floor+'|'+roomSites.map(roomLabel).join('|');
  if(roomTour.dataset.rooms!==menuKey){
    const placeholder=new Option(state.floor?'Помещения':'Все помещения','');
    placeholder.disabled=true;roomTour.replaceChildren(placeholder);
    if(state.floor)roomTour.append(new Option('Показать весь этаж','overview'));
    if(state.floor===fieldRoom.floor)roomTour.append(new Option(fieldRoom.label+' · Подробная модель','model-513'));
    for(const f of plans.filter(f=>!state.floor||state.floor===f.n)){
      const group=dom('optgroup');group.label='Помещения · '+f.n+' этаж';
      for(const o of roomSites.filter(o=>o.floor===f.n).sort((a,b)=>a.label.localeCompare(b.label,'ru',{numeric:true}))){
        group.append(new Option(roomTitle(o),'room:'+o.id));
      }
      roomTour.append(group);
    }
    roomTour.hidden=false;roomTour.dataset.rooms=menuKey;
  }
  roomTour.value=state.mode==='room'?'model-513':selectedObject()?.kind==='room'?'room:'+state.selection:'';
  const note=el('.survey-note');note.hidden=!zone;note.textContent=zone?.note||'';
  const roomView=state.mode==='room'||!!zone;
  el('[data-tool=reverse]').hidden=state.mode==='plan';
  topView.hidden=!state.floor||state.mode==='plan';topView.setAttribute('aria-pressed',String(!topView.hidden&&state.overhead===true));
  const topLabel=topView.querySelector('span');if(topLabel)topLabel.textContent=state.overhead?'Объём':'Сверху';
  for(const b of root.querySelectorAll('[data-tool=left],[data-tool=right]'))b.hidden=state.mode==='plan'||(!topView.hidden&&state.overhead===true);
  el('.layers input[value=rooms]').parentElement.hidden=roomView;
  const deskSwitch=el('.layers input[value=desks]');
  deskSwitch.checked=roomView?state.rooms:state.desks;
  el('.layers input[value=marks]').parentElement.lastChild.textContent='Розетки на карте';
  outletLegend.hidden=!state.floor||!(state.marks||state.connections);
  surveyLegend.hidden=!state.floor||!state.surveyProgress;
  if(!editing&&!selectedObject()){root.classList.remove('folded');reopen.hidden=true}
  updateLayerSummary();listRooms();editUI();caption();renderInspector();draw();
}
function loadPlan(f){
  if(pictures.has(f.n))return;
  const im=new Image();pictures.set(f.n,im);im.decoding='async';
  im.onload=()=>{if(state.mode==='plan'&&state.floor===f.n)draw()};
  im.src=f.img;
}
if(embedded)try{adoptLayout(JSON.parse(embedded.textContent))}catch{}
adoptLayout(readLocal());restore(host?.widgetState);
if(hosted)adoptLayout(hosted.layout);
window.addEventListener('openai:set_globals',e=>{if(e.detail?.globals?.widgetState){restore(e.detail.globals.widgetState);update()}});
