const kindName=o=>o.kind==='lift'?'Лифт':o.kind==='door'?'Дверная створка':o.kind==='room'?'Помещение '+o.label:o.kind==='x'?'Крест на чертеже':o.floor===3?'Отметка СКС':'Розетка по чертежу';
const state={floor:3,mode:'model',zone:null,selection:null,angle:innerWidth<701?-1.42:-.25,elevation:.69,zoom:1,panX:0,panY:0,rooms:true,marks:false,surveyProgress:false,desks:false,computers:false,equipment:false,connections:false,compare:false,overhead:false};
const host=window.openai;
function restore(raw){
  if(editing)return;
  adoptLayout(raw?.privateContent?.layout);
  const s=raw?.privateContent;if(s?.edition!=='office-room-513-v1'||![0,...plans.map(f=>f.n)].includes(s.floor))return;
  state.floor=s.floor;state.mode=s.floor===5&&s.mode==='room'?'room':s.floor&&s.mode==='plan'?'plan':'model';
  if(s.mode==='survey'&&photoZones.get(s.zone)?.floor===s.floor){state.zone=s.zone;state.mode='survey'}
  state.selection=siteById.get(s.selection)?.floor===s.floor?s.selection:null;
  for(const k of ['angle','panX','panY'])if(Number.isFinite(s[k]))state[k]=s[k];
  if(Number.isFinite(s.elevation))state.elevation=clamp(s.elevation,.25,.96);
  if(Number.isFinite(s.zoom))state.zoom=clamp(s.zoom,.55,8);
  for(const k of ['rooms','marks','surveyProgress','desks','computers','equipment','connections','compare','overhead'])if(typeof s[k]==='boolean')state[k]=s[k];
}
async function persistHost(layout){
  const payload={modelContent:{floor:state.floor,selection:state.selection},privateContent:{...state,edition:'office-room-513-v1',layout}};
  if(!host?.setWidgetState||new TextEncoder().encode(JSON.stringify(payload)).length>=16384)return Promise.reject();
  return Promise.resolve(host.setWidgetState(payload));
}
function save(){if(!editing&&host?.setWidgetState)persistHost(committed).catch(()=>{})}
function clamp(v,a,b){return Math.max(a,Math.min(b,v))}
function dom(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}
function recenter(){state.panX=0;state.panY=0;state.zoom=1}
function changeFloor(n){cancelPlacement();if(n!==state.floor)rememberVisit();transitionScene();leaveDesk();state.overhead=false;foundPC=null;activeRoom='';if(state.mode==='room'||state.mode==='survey'){state.mode='model';state.angle=-.25}const wasLift=siteById.get(state.selection)?.kind==='lift';state.floor=n;state.selection=n&&wasLift?floors.get(n).liftTarget.id:null;if(!n)state.mode='model';recenter();el('.status').textContent='';update();save()}
let deskVisit=null,flightFrame=0;
function leaveDesk(restoreView=true){
  if(!deskVisit)return;
  const previous=deskVisit.previous;
  renderer?.release();
  cancelAnimationFrame(flightFrame);deskVisit=null;delete root.dataset.atDesk;
  if(restoreView){Object.assign(state,previous.camera);foundPC=previous.pc;activeRoom=previous.room;update();save()}
}
function enterDesk(desk,pc){
  const previous=deskVisit?.previous||{camera:{...state},pc:foundPC,room:activeRoom};
  cancelAnimationFrame(flightFrame);
  const oldCamera=camera(),anchor=oldCamera.p(desk.x,desk.y,desk.profile.height);
  const still=document.createElement('canvas');still.width=canvas.width;still.height=canvas.height;
  still.getContext('2d').drawImage(canvas,0,0);
  deskVisit={previous,desk,still,progress:0,anchor:[anchor[0]/canvas.clientWidth,anchor[1]/canvas.clientHeight]};
  state.floor=desk.floor;state.selection=desk.id;state.mode='model';state.overhead=false;
  state.rooms=true;state.angle=-desk.angle*Math.PI/180;state.elevation=.32;recenter();
  foundPC=pc;root.dataset.atDesk='true';update();
  const start=performance.now(),duration=motion()?800:0;
  function tick(now){
    if(!deskVisit)return;
    const t=duration?clamp((now-start)/duration,0,1):1;
    deskVisit.progress=t*t*(3-2*t);draw();
    if(t<1)flightFrame=requestAnimationFrame(tick);else deskVisit.still=null;
  }
  flightFrame=requestAnimationFrame(tick);
}
function paintDeskView(w,h){
  const {desk,still,progress,anchor}=deskVisit,cs=Math.cos(state.angle),sn=Math.sin(state.angle);
  const tilt=state.elevation,rise=Math.sqrt(1-tilt*tilt),depth=Math.max(1.05,desk.profile.depth*.55+.70);
  const focal=Math.min(w*.66,h*1.1)*state.zoom;
  function eye(x,y,z){
    const dx=x-desk.x,dy=y-desk.y;
    const forward=depth-dx*sn-dy*cs,up=z-desk.profile.height-.54;
    return [dx*cs-dy*sn,up*rise+forward*tilt,forward*rise-up*tilt];
  }
  const cam={cs,sn,tilt,rise,p:(x,y,z)=>{
    const [u,v,d]=eye(x,y,z);return [w*.5+state.panX+u*focal/Math.max(.09,d),h*.49+state.panY-v*focal/Math.max(.09,d)];
  }};
  const seatedPose={x:desk.x+depth*sn,y:desk.y+depth*cs,eye:desk.profile.height+.54,
    angle:Math.atan2(-cs,-sn),pitch:Math.asin(tilt),offsetX:state.panX/w,offsetY:state.panY/h-.01};
  const scene=deskVisit.scene??=walkScene(floors.get(desk.floor));
  if(!paintPerspective(scene,seatedPose,focal,ctx,w,h)){
  // Clip wall faces at the eye plane before projecting them into the seated view.
  const horizon=h*.49+state.panY-focal*tilt/rise;
  const plaster=ctx.createLinearGradient(0,0,0,h);
  plaster.addColorStop(0,'#e1e7e5');plaster.addColorStop(1,'#bcc6c2');
  ctx.fillStyle=plaster;ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#b9b3a5';ctx.fillRect(0,Math.max(0,horizon),w,h);
  const zone=zoneFor(desk),ring=zone?.boundary||(belongsToSurvey(desk)?survey.boundary:null);
  const walls=ring?ring.map(([x,y],i)=>[x,y,...ring[(i+1)%ring.length]]):
    floors.get(desk.floor).arch.lines.filter(([x,y,u,v])=>Math.hypot((x+u)/2-desk.x,(y+v)/2-desk.y)<10);
  const faces=[];
  for(const [x,y,u,v] of walls){
    const face=[[x,y,0],[u,v,0],[u,v,2.65],[x,y,2.65]].map(pt=>eye(...pt)),clipped=[];
    for(let i=0;i<4;i++){
      const a=face[i],b=face[(i+1)%4];
      if(a[2]>=.14)clipped.push(a);
      if((a[2]>=.14)!==(b[2]>=.14)){
        const t=(.14-a[2])/(b[2]-a[2]);clipped.push(a.map((n,k)=>n+(b[k]-n)*t));
      }
    }
    if(clipped.length<3)continue;
    faces.push({depth:clipped.reduce((sum,pt)=>sum+pt[2],0)/clipped.length,
      points:clipped.map(([u,v,d])=>[w*.5+state.panX+u*focal/d,h*.49+state.panY-v*focal/d]),
      color:Math.abs(u-x)>Math.abs(v-y)?'#d8ded8':'#cbd6d1'});
  }
  faces.sort((a,b)=>b.depth-a.depth).forEach(f=>polygon(f.points,f.color,'#aeb9b1',1));
  const nearby=seats().filter(s=>s.room===desk.room&&Math.hypot(s.x-desk.x,s.y-desk.y)<7);
  const solids=nearby.flatMap(stationMesh).concat(floorPrinters().filter(o=>o.floor===desk.floor&&Math.hypot(o.x-desk.x,o.y-desk.y)<7).flatMap(printerMesh),photoFurniture.get(zoneFor(desk)?.key)||[]);
  const visible=solids.filter(s=>s.corners.every(([x,y])=>eye(x,y,s.z+s.h)[2]>.14));
  paintSolids(visible,cam,0);
  }
  if(still&&progress<1){
    const scale=1+progress*2.6,ax=clamp(anchor[0],0,1)*w,ay=clamp(anchor[1],0,1)*h;
    ctx.save();ctx.globalAlpha=1-progress;ctx.drawImage(still,(1-scale)*ax+progress*(w/2-ax),(1-scale)*ay+progress*(h/2-ay),w*scale,h*scale);ctx.restore();
  }
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&deskVisit){e.preventDefault();leaveDesk()}});
el('.desk-return').onclick=()=>leaveDesk();

function focusRoomOnFloor(o){
  const ring=roomRings(o).flat();
  if(!ring.length){state.zoom=3;centerOn(o);return}
  recenter();
  const w=canvas.clientWidth,h=canvas.clientHeight,cam=camera();
  const pts=ring.flatMap(([x,y])=>[cam.p(x,y),cam.p(x,y,state.mode==='plan'?0:1.4)]);
  const bounds=i=>[Math.min(...pts.map(p=>p[i])),Math.max(...pts.map(p=>p[i]))];
  const [l,r]=bounds(0),[t,b]=bounds(1);
  state.zoom=clamp(Math.min(w*.75/(r-l),Math.max(60,h-150)/(b-t)),1.6,8);
  state.panX=(w-l-r)*state.zoom/2;state.panY=(h-t-b)*state.zoom/2;
}
// Detail views can retain a close orbit from the previous selection. Leave
// enough context for the whole station and centre its visible surface, not
// the point on the floor directly below a desk or wall-mounted socket.
function focusMapObject(o){
  if(state.mode==='room'||state.mode==='survey'){
    if(o.kind==='room')return;
    const k=camera().k/state.zoom;
    const scale=Math.min(canvas.clientWidth/3,Math.max(60,canvas.clientHeight-144)/2);
    state.zoom=clamp(Math.min(Math.max(1.35,state.zoom),scale/k),.55,8);
  }else{
    if(o.kind==='lift'&&state.mode==='model')state.angle=Math.PI-.43;
    state.zoom=state.mode==='plan'?3.5:o.kind==='lift'?3:2.25;
  }
  const z=movableOutlet(o)?mountHeight(o):o.kind==='seat'?o.profile.height+.2:o.kind==='printer'?.65:o.kind==='lift'?1.1:0;
  centerOn(o,z);
}
let lastRoomFocus=-Infinity,lastRoomTap=null;
function choose(o,focus=false,pc=null,onFloor=false){
  cancelPlacement();
  if(routing&&!editing){
    if(!nextList&&(pickingStart||pickingEnd)&&['room','seat'].includes(o?.kind)){handleRouteDesk(o);return}
    routeMode(false);
  }
  if(smallScreen.matches)compact();
  if(o&&(nextList||o.id!==state.selection||focus))rememberVisit();
  root.classList.remove('folded');reopen.hidden=true;if(focus)transitionScene();
  if(focus&&o?.kind==='seat'&&!isStand(o)&&!editing&&!state.connections&&firstPerson.checked){enterDesk(o,pc);return}
  leaveDesk(false);
  foundPC=pc;
  if(!o)return;
  if(cleanView&&(focus||movableOutlet(o)))cleanButton.click();
  const zone=zoneFor(o);
  if(onFloor&&o.kind==='room'&&(state.mode==='room'||state.mode==='survey')){
    state.mode='model';state.zone=null;state.angle=innerWidth<701?-1.42:-.25;
  }
  if(state.mode==='survey'&&zone?.key!==state.zone){state.mode='model';state.zone=null;recenter()}
  if(state.floor!==o.floor){state.floor=o.floor;recenter()}
  if(state.mode==='room'&&!belongsToSurvey(o)){state.mode='model';state.angle=-.25;recenter()}
  if(!onFloor&&focus&&zone&&state.mode==='model'&&(o.kind==='room'||o.kind==='seat'))visitZone(zone,o.id);
  if(pc)foundPC=pc;
  if(!onFloor&&focus&&state.mode==='model'&&belongsToSurvey(o)){state.mode='room';state.angle=-1.94;recenter()}
  if(editing&&(o.kind==='room'||o.kind==='seat'))activeRoom=o.room||o.id;
  state.selection=o.id;selectedJack=null;
  if(o.kind==='room'||o.kind==='seat'&&(focus||state.mode==='room'||state.mode==='survey'))state.rooms=true;
  else if(movableOutlet(o))state.marks=true;
  if(focus)beginMove();
  el('.status').textContent='';update();
  if(onFloor&&['model','plan'].includes(state.mode)){
    if(smallScreen.matches&&!editing)foldPanel();
    focusRoomOnFloor(o);draw();
  }else if(focus)focusMapObject(o);
  save();
}
function showDetailedRoom(o){
  cancelPlacement();
  if(routing)routeMode(false);
  leaveDesk();
  // Capture the drawing, camera and card before changing the mode.
  rememberVisit();transitionScene();
  if(cleanView)cleanButton.click();
  if(o===fieldRoom){
    state.floor=o.floor;state.mode='room';state.zone=null;state.selection=o.id;
    state.angle=-1.94;state.overhead=false;state.rooms=true;recenter();
  }else visitZone(zoneFor(o),o.id);
  foundPC=null;activeRoom=o.id;
  if(smallScreen.matches&&!editing)foldPanel();
  status('');update();save();
}
function setMode(mode,focus=false){
  if(mode==='room'){showDetailedRoom(fieldRoom);return}
  cancelPlacement();leaveDesk();foundPC=null;
  if(!state.floor)return;
  const leavingRoom=state.mode==='room'||state.mode==='survey';
  state.mode=mode;state.overhead=false;recenter();if(leavingRoom){state.zone=null;state.angle=innerWidth<701?-1.42:-.25;focus=true}
  const o=siteById.get(state.selection);if(focus&&o){state.zoom=3.5;centerOn(o)}
  update();save();
}
const roomTour=el('.room-tour');
const topView=dom('button','Вид сверху');
topView.type='button';topView.hidden=true;topView.dataset.tool='top';
el('.tools').prepend(topView);
roomTour.onchange=()=>{
  const value=roomTour.value;
  if(value==='model-513'){setMode('room');return}
  if(value.startsWith('room:')){
    showRoomOnMap(siteById.get(value.slice(5)));return;
  }
  if(routing)routeMode(false);
  if(value&&value!=='overview')showDetailedRoom(siteById.get(photoZones.get(value).roomIds[0]));
  else changeFloor(state.floor);
};
for(const n of [0,...plans.map(f=>f.n)]){
  const b=dom('button',n?n+' этаж':'Здание');b.dataset.floor=n;b.onclick=()=>changeFloor(n);el('.floors').append(b);
}
let cleanView=false;
const cleanButton=root.querySelector('.clean-view');
cleanButton.onclick=()=>{
  cleanView=!cleanView;
  cleanButton.setAttribute('aria-pressed',String(cleanView));updateLayerSummary();
  floorCache=null;
  draw();
};
for(const b of root.querySelectorAll('[data-mode]'))b.onclick=()=>setMode(b.dataset.mode);
for(const [key,title] of [['surveyProgress','Обход кабинетов'],['people','Сотрудники'],['incomplete','Неполные карточки'],['quietPorts','Подписи розеток'],['desks','Рабочие места'],['computers','Компьютеры'],['equipment','Оборудование'],['connections','Связь с розеткой']]){
  const label=dom('label'),box=dom('input');box.type='checkbox';box.value=key;
  label.append(box,title);el('.layers').append(label);
}
for(const c of root.querySelectorAll('.bottom input,.layers input'))c.onchange=()=>{
  const key=c.value==='desks'&&['survey','room'].includes(state.mode)?'rooms':c.value;
  state[key]=key==='quietPorts'?!c.checked:c.checked;
  if(key==='quietPorts'&&c.checked)state.marks=true;
  if(cleanView&&c.checked&&key!=='compare')cleanButton.click();
  const o=siteById.get(state.selection);
  if(o&&((key==='rooms'&&o.kind==='room'&&!state.rooms)||(key==='marks'&&movableOutlet(o)&&!state.marks)))state.selection=state.mode==='room'?fieldRoom.id:null;
  update();save();
};
function zoomAt(factor,x=canvas.clientWidth/2,y=canvas.clientHeight/2,from=state){
  const old=from.zoom;state.zoom=clamp(old*factor,.55,8);const r=state.zoom/old;
  state.panX=(from.panX-(x-canvas.clientWidth/2))*r+(x-canvas.clientWidth/2);
  state.panY=(from.panY-(y-canvas.clientHeight/2))*r+(y-canvas.clientHeight/2);draw();
}
for(const b of root.querySelectorAll('[data-tool]'))b.onclick=()=>{
  beginMove();
  switch(b.dataset.tool){
    case 'top':state.overhead=!state.overhead;recenter();update();save();return;
    case 'lift': choose(floors.get(state.floor||5).liftTarget,true);return;
    case 'in': zoomAt(1.35);break;case 'out':zoomAt(1/1.35);break;
    case 'fit': recenter();break;
    case 'reverse':state.overhead=false;state.angle+=Math.PI;
      if(!deskVisit&&selectedObject()?.kind==='seat')centerOn(selectedObject());update();save();return;
    default:state.angle+=(b.dataset.tool==='left'?-1:1)*Math.PI/8;break;
  }
  draw();save();
};
function hostRoom(h){
 const seat=siteById.get(h.seat);
 if(seat)return locationRoom(seat);
 const rooms=roomSites.filter(r=>r.label===h.seat.split('-')[0]);
 return rooms.length===1?rooms[0]:null;
}
function roomForPC(name){
 const h=hosts.find(h=>h.name.toLowerCase()===name.toLowerCase());
 return h?(siteById.get(h.seat)||hostRoom(h)):null;
}
function customName(o){return (o.kind==='seat'?o.profile.name:o.customName||'').trim()}
function objectCode(o){
  if(isStand(o))return o.kind==='seat'?'Тумба '+o.id:'Тумба '+o.floor+'-'+o.id.split('-').at(-1);
  if(o.kind==='printer')return 'Принтер '+o.floor+'-'+o.id.split('-').at(-1);
  if(o.kind==='seat')return 'Рабочее место '+o.id;
  if(o.kind==='block')return 'Блок розеток '+o.id;
  if(o.symbol==='wifi')return 'Отметка у значка Wi-Fi '+o.planTag;
  if(o.kind==='t'&&!o.planTag)return (o.label||'Без номера')+' · '+o.id;
  return o.planTag?'Розетка СКС '+o.planTag:o.label||kindName(o)+' №'+o.number;
}
function objectTitle(o){return [customName(o),objectCode(o)].filter(Boolean).join(' · ')}
function outletTitle(o){
  const room=drawingRoom(o);
  return [objectTitle(o),room&&roomTitle(room),o.tag].filter(Boolean).join(' · ');
}
function byDrawing(o,p){return o.planPorts?.some(v=>v.id===p.id&&v.label===p.label&&v.kind===p.kind)}
// Printed labels use Cyrillic А. Accept a Latin A in the same position
// without changing the stored number or normalising other inventory fields.
function drawingKey(v){return portKey(v||'').replace(/(\d)а(?=\.)/g,'$1a').replace(/\s*,\s*/g,',')}
function exactOutletPort(o,p,q){
  const key=drawingKey(q);
  if(!key)return false;
  if(drawingKey(p.label)===key)return true;
  if(!o.drawingLabel||o.drawingLabel===o.planTag||!byDrawing(o,p))return false;
  const prefix=siteById.get(o.planRoom)?.label+'.';
  return p.label.startsWith(prefix)&&drawingKey(p.label.slice(prefix.length))===key;
}
function nearbyLabel(o,q){
  if(!o.nearbyTag)return false;
  const [first,last]=o.nearbyTag.split(',');
  return [o.nearbyTag,first,first.split('-')[0]+'-'+last].includes(drawingKey(q));
}
function objectNameField(panel,o,heading,code){
  const seat=o.kind==='seat',input=dom('input'),key=seat?'name':'customName',entry=seat?o.profile:o;
  input.dataset.objectName='';if(seat&&panelTab==='record')input.dataset.record='name';
  input.value=entry[key]||'';input.maxLength=200;input.placeholder=objectCode(o);
  const label=seat?'Название рабочего места':o.kind==='x'?'Название отметки':'Название розетки';
  field(panel,label,input);
  input.oninput=()=>{
    if(!editing)return;
    entry[key]=input.value;
    const name=customName(o);heading.textContent=name||objectCode(o);code.hidden=!name;
    const option=el('[aria-label="Выбрать объект"]')?.selectedOptions[0];if(option)option.textContent=movableOutlet(o)?outletTitle(o):objectTitle(o);
    caption();draw();
  };
  input.onchange=()=>{if(editing){entry[key]=input.value.trim();input.value=entry[key];refreshTerms()}};
}
function searchValues(record){
  const values=recordKeys.filter(k=>k!=='notes').map(k=>record[k]);
  values.push(record.computerNumber,record.extensionNumber,record.phoneIp);
  if(record.type==='printer')values.push(record.model,...record.cartridges.split(/[\n,;]+/));
  return values.filter(v=>typeof v==='string'&&v.trim()).map(v=>v.trim());
}
function refreshTerms(){
  if(!el('.field input')?.hasAttribute('list'))return;
  const terms=new Set(['Отдел кадров',...floorPrinters().flatMap(o=>[o.customName,o.ip,o.model,objectCode(o)]),...sites.filter(s=>!removedOutlets.has(s.id)).flatMap(s=>[s.label,s.sign]),...hosts.map(h=>h.name)].filter(Boolean));
  for(const s of seats())for(const record of [s.profile,...s.profile.devices]){
    if(record.employee)terms.add(record.employee);
    for(const value of searchValues(record))terms.add(value);
  }
  for(const o of sites.filter(movableOutlet)){
    if(removedOutlets.has(o.id))continue;
    if(o.nearbyTag)terms.add(o.nearbyTag);
    if(o.drawingLabel)terms.add(o.drawingLabel);if(o.planTag)terms.add(o.planTag);if(customName(o))terms.add(customName(o));if(o.tag?.trim())terms.add(o.tag.trim());
    for(const p of o.ports)terms.add(p.label);
  }
  el('datalist').replaceChildren(...[...terms].sort().map(term=>new Option(term,term)));
}
refreshTerms();
function normalizeSearch(value){return String(value||'').trim().toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ')}
function isPhone(d){return d.type==='phone'||d.type==='mobile'}
function phoneMatcher(value){
  const q=normalizeSearch(value).replace(/^(?:доб\.?|добавочный)\s*/,'');
  const digits=/^\+?[\d ()-]+$/.test(q)&&q.replace(/\D/g,'');
  return number=>!!(digits&&number&&number.replace(/\D/g,'').includes(digits));
}
// The sidebar, global search and room picker share names and landmarks.
// Keep the printed number as the key, even when the door carries another one.
function roomDepartment(o){
 const title=roomZones.get(o.id)?.title.split(' · ').slice(1).join(' · ');
 return checks[o.id]?.department?.trim()||(title!==roomHint(o)&&title)||'';
}
function floorSearch(value){
 const phrase=normalizeSearch(value);
 const level=phrase.match(/(?:^|[ ,]+)(?:(?:на )?(\d{1,2})(?:[-‑][йм])? этаже?|этаж (\d{1,2}))(?:$|[ ,]+)/);
 return level?{floor:Number(level[1]||level[2]),text:phrase.replace(level[0],' ').trim()}:{floor:null,text:phrase};
}
function matchesRoom(o,text){
 const search=floorSearch(text);
 if(search.floor!==null&&search.floor!==o.floor)return false;
 const q=search.text.replace(/^(?:каб(?:инет)?\.?|помещение)\s*(?=№?\s*\d)/,'').replace(/^№\s*/,'');
 if(!q)return true;
 if(/^\d+[а-яa-z]?$/.test(q))return [o.label,o.sign].some(n=>n&&normalizeSearch(n).includes(q));
 const kind=wetRooms.get(o.label)?.kind;
 const facilities=kind&&kind!=='Душевая'?'туалет туалеты санузел санузлы wc':'';
 const name=normalizeSearch([roomTitle(o),roomNumber(o),roomDepartment(o),facilities,o.floor+' этаж'].join(' '));
 return q.split(' ').every(word=>name.includes(word==='кадры'?'кадров':word));
}
function showRoomOnMap(o,pc=null){
 choose(o,true,pc,true);
}
function suggestObjects(value){
  const normalize=normalizeSearch,{floor:requested,text:q}=floorSearch(value);
  const show=rows=>showResults(requested===null?rows:rows.filter(r=>r.o.floor===requested),openResult,q);
  if(!q){
    if(requested!==null)show(roomSites.map(o=>({o})));
    return;
  }
  const network=exactNetworkQuery(q);
  const eq=(value)=>typeof value==='string'&&normalize(value)===q;
  const results=[];
  const roomQuery=q.match(/^(?:каб(?:инет)?\.?|помещение)\s*№?\s*(\d+[а-яa-z]?)$/i)?.[1];
  if(/^(лифт[ы]?|шахта)$/.test(q)){
    for(const f of plans)results.push({o:f.liftTarget});
    results.sort((a,b)=>Number(b.o.floor===state.floor)-Number(a.o.floor===state.floor));
    show(results);return;
  }
  if(/^(принтер[ы]?|мфу|печать)(?: (?:на )?([345])(?:[ -]?м)?(?: этаж[е]?)?)?$/.test(q)){
    const floor=requested??Number(q.match(/[345]/)?.[0]);
    for(const o of [...floorPrinters(),...seats()]){
      if(floor&&floor!==o.floor)continue;
      if(o.kind==='printer'&&!isStand(o))results.push({o,print:true});
      else for(const d of o.profile?.devices||[])if(d.type==='printer')results.push({o,d,print:true});
    }
    const priority=({o,d})=>q.startsWith('мфу')&&printerKind(o,d)!=='МФУ'?1:0;
    if(results.some(r=>!priority(r)))for(const r of results)r.otherPrinter=!!priority(r);
    results.sort((a,b)=>priority(a)-priority(b)||Number(b.o.floor===state.floor)-Number(a.o.floor===state.floor)||a.o.floor-b.o.floor||
      roomLabel(locationRoom(a.o)).localeCompare(roomLabel(locationRoom(b.o)),'ru',{numeric:true}));
    show(results);return;
  }
  for(const o of sites){
    if(removedOutlets.has(o.id))continue;
    const seat=o.kind==='seat',outlet=movableOutlet(o);
    if(outlet){
      const ports=o.ports.filter(p=>network?.ports?.has(p));
      if(ports.length){for(const port of ports)results.push({o,port});continue}
      if(nearbyLabel(o,q)){results.push({o,nearby:true});continue}
    }
    if((o.kind==='printer'&&[o.customName,o.ip,o.model,objectCode(o)].some(eq))||eq(o.label)||eq(o.id)||(outlet&&(eq(o.tag)||[o.drawingLabel,o.planTag].some(s=>s&&drawingKey(s)===drawingKey(q))))||((seat||outlet)&&eq(customName(o)))
      ||(o.kind==='room'&&(o.label===roomQuery||o.sign&&(eq(o.sign)||o.sign===roomQuery)))
      ||(seat&&(eq(o.profile.employee)||searchValues(o.profile).some(eq)||eq(o.profile.notes))))results.push({o});
    if(seat)for(const d of o.profile.devices){if(searchValues(d).some(eq)||eq(d.notes))results.push({o,d})}
  }
  for(const pc of hosts.filter(h=>eq(h.name))){
    const o=roomForPC(pc.name);if(o){
      const existing=results.find(r=>r.o===o);if(existing)existing.pc=pc;else results.push({o,pc});
    }
  }
  // A complete number such as 3-01 should not also find desk 513-01.
  // Keep exact names too, since a custom port can have the same name as a PC.
  if(network||results.some(r=>r.nearby)){
    const exact=network?.line&&network.ports.size?results.filter(r=>r.port):results;
    show(exact);return;
  }
  if(!results.length){
    const words=q.split(' ');
    const matches=value=>value&&words.every(word=>normalize(value).includes(word));
    for(const o of floorPrinters())if([o.customName,o.ip,o.model,objectCode(o)].some(matches))results.push({o});
    for(const o of roomSites)if(matchesRoom(o,q))results.push({o});
    for(const o of seats()){
      const d=o.profile.devices.find(d=>searchValues(d).some(matches));
      if(d||matches(o.profile.computerNumber)||matches(o.profile.employee)||matches(o.profile.name))results.push({o,d});
    }
    for(const pc of hosts.filter(h=>matches(h.name))){
      const o=roomForPC(pc.name);if(o&&!results.some(r=>r.o===o))results.push({o,pc});
    }
  }
  const phone=phoneMatcher(q),terms=q.split(' '),contains=values=>{const text=normalize(values.filter(Boolean).join(' '));return terms.every(w=>text.includes(w))};
  for(const o of [...seats(),...floorPrinters()]){
    const r=locationRoom(o),p=o.profile;
    const where=[o.floor+' этаж',roomLabel(r),checks[r?.id]?.department,objectTitle(o),p?.employee,p?.employeeCode,p?.extensionNumber,p?.computerNumber,p?.ip];
    if(!p)where.push(o.model,o.asset,o.serial,o.ip,o.mac,o.cartridges);
    if(contains(where)||phone(p?.extensionNumber)){if(!results.some(x=>x.o===o))results.push({o});continue}
    for(const d of p?.devices||[])if((contains([...where,catalog[d.type].name,...searchValues(d)])||isPhone(d)&&phone(d.number))&&!results.some(x=>x.o===o&&x.d===d))results.push({o,d});
  }
  for(const d of stock)if(contains(['склад',catalog[d.type].name,d.name,d.model,d.asset,d.serial,d.number,d.ip,d.mac]))results.push({o:{kind:'stock',label:'Склад',profile:{devices:stock}},d});
  for(const r of roomSites)if(checks[r.id]?.department&&contains([r.label,checks[r.id].department])&&!results.some(x=>x.o===r))results.push({o:r});
  for(const id of outletOrigins.keys()){
    if(removedOutlets.has(id))continue;
    const o=siteById.get(id);
    if(results.some(r=>r.o===o))continue;
    for(const p of o.ports){
      if((p.switchName||p.switchPort||p.panel||p.patch||p.vlan)&&contains([objectTitle(o),p.label,p.switchName,p.switchPort,p.panel,p.patch,p.vlan&&'VLAN '+p.vlan]))results.push({o,port:p});
    }
  }
  function openResult({o,d,pc,port}){
    suggestions.hidden=true;
    if(routing&&(pickingStart||pickingEnd)){
      query.value='';clearSearch.hidden=true;
      if(pickingStart&&o.kind==='lift')setEndpoint(lobbyPoint(o.floor),true);
      else if(['room','seat','printer'].includes(o.kind))handleRouteDesk(o);
      return;
    }
    if(o.kind==='stock'){stockCard(d);return}
    if(port){goToPort(o,port.id);return}
    if(o.kind==='room'){showRoomOnMap(o,pc);return}
    choose(o,true,pc);
    if(d){panelTab=surfaceOf(d.type);selectedUnit=d.id;renderInspector()}
    else if(pc&&o.kind==='seat'&&linksTo(o).length){
      const device=unitDevice(o,adUnit(pc.name));
      panelTab=device?surfaceOf(device.type):'links';selectedUnit=device?.id||0;renderInspector();
    }
  }
  show(results);
}
