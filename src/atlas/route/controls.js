const originSelect=el('.route-origin'),destinationSelect=el('.route-destination'),picker=el('.route-fields');
const routeName=o=>o.kind==='room'?roomTitle(o).replace(/^Кабинет /,'Каб. '):['seat','printer'].includes(o.kind)?objectTitle(o):o.lobby?'Лифт · '+o.floor+' этаж':'Точка на плане';
const routeLift=el('.route-lift'),routeReset=el('.route-clear');
let routeReturn=null;
function syncRouteTools(){
 routeLift.hidden=!pickingStart||!state.floor;
 routeLift.textContent='От лифта · '+state.floor+' этаж';
 routeReset.hidden=!routing||(!routeStart&&!routeDesk)||!routeLift.hidden;
 adaptSearch();
}
function routeOptions(){
  const sorted=items=>items.slice().sort((a,b)=>a.floor-b.floor||(a.kind==='room'?a.label:routeName(a)).localeCompare(b.kind==='room'?b.label:routeName(b),'ru',{numeric:true}));
  for(const select of [originSelect,destinationSelect]){
    select.replaceChildren(new Option('Выберите точку',''));
    function group(label,items){
      if(!items.length)return;
      const g=dom('optgroup');g.label=label;
      for(const o of items)g.append(new Option(o.floor+' эт. · '+routeName(o)+(o.kind==='seat'&&siteById.has(o.room)?' · '+roomLabel(siteById.get(o.room)):''),o.id));
      select.append(g);
    }
    if(select===originSelect)for(const f of plans)select.add(new Option('Лифт · '+f.n+' этаж','lift:'+f.n));
    group('Помещения',sorted(roomSites));
    group('Рабочие места',sorted(seats().filter(o=>!isStand(o))));
    group('Тумбы и принтеры',sorted([...seats().filter(isStand),...floorPrinters()]));
  }
}
function clearMapSelection(){
  leaveDesk(false);state.selection=null;selectedUnit=0;foundPC=null;hovered=null;activeRoom='';
  if(editing)foldPanel();
  update();save();
}
function routeMode(open){
  if(open&&!routing)routeReturn=captureVisit();
  if(!open){routeReturn=null;suggestions.hidden=true}
  routing=open;pickingStart=open;pickingEnd=false;routeStart=null;routeDesk=null;routeLegs=[];
  routeToggle.setAttribute('aria-pressed',String(open));
  el('.route-heading strong').hidden=!open;
  if(open){
    routeToggle.replaceChildren(symbol('close'));
    query.value='';clearSearch.hidden=true;suggestions.hidden=true;
    if(cleanView)cleanButton.click();
    routeOptions();picker.open=false;routePanel.scrollTop=0;
  }else routeToggle.replaceChildren(symbol('route'),'Маршрут ',dom('span','Бета','walk-beta'));
  routeToggle.title=open?'Закрыть маршрут (Esc)':'Маршрут между кабинетами, местами и принтерами';
  routeToggle.setAttribute('aria-label',open?'Закрыть маршрут':'Маршрут · Бета');
  routePanel.hidden=!open;walkButton.disabled=true;syncRouteTools();
}
function closeJourney(){
  const view=routeReturn;routeMode(false);
  if(!view){update();return}
  Object.assign(state,view.camera);
  if(state.selection&&!selectedObject())state.selection=null;
  query.value=view.query;clearSearch.hidden=!query.value;filter.value=view.filter;
  activeRoom=view.room;foundPC=view.pc;selectedJack=view.port;
  if(cleanView!==view.cleanView)cleanButton.click();
  root.classList.remove('folded');reopen.hidden=true;
  update();
  if(view.unit||selectedObject()?.kind==='seat'){selectedUnit=view.unit;seatView=view.tab;renderInspector()}
  el('.inspector').scrollTop=view.scroll;
  if(view.folded&&selectedObject())foldPanel();
  save();
}
function showLeg(n){
  changeFloor(n);state.mode='model';state.overhead=true;state.rooms=true;recenter();update();save();
  fitRoute();
}
function fitRoute(){
  const leg=routeLegs.find(l=>l.floor===state.floor);
  if(!routing||!leg||!state.overhead||state.mode!=='model')return;
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const rect=canvas.getBoundingClientRect();
  const top=Math.max(48,el('.modes').getBoundingClientRect().bottom-rect.top)+40;
  const bottom=Math.min(h-48,el('.tools').getBoundingClientRect().top-rect.top)-34;
  const points=leg.points.slice();
  for(const o of [routeStart,siteById.get(routeDesk)])if(o?.floor===state.floor)points.push([o.x,o.y]);
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys);
  recenter();const k=camera().k;
  state.zoom=clamp(Math.min((w-70)/((r-l+3)*k),Math.max(60,bottom-top)/((b-t+3)*k)),1,5);
  centerOn({x:(l+r)/2,y:(t+b)/2});state.panY+=(top+bottom-h)/2;draw();
}
new ResizeObserver(fitRoute).observe(canvas);
function routeDirections(){
 if(!routing||pickingStart||pickingEnd||!routeLegs.length)return;
 const length=Math.round(routeLegs.reduce((sum,leg)=>sum+leg.length,0));
 const from=routeLegs[0].floor,to=routeLegs.at(-1).floor,byLift=transport.value==='lift';
 const action=state.floor===from?(byLift?'На лифте':'По лестнице')+' на '+to+' этаж':
  state.floor===to?(byLift?'От лифта':'От лестницы')+' до цели':'Выберите этап маршрута';
 routeMessage.textContent='≈ '+length+' м'+(from===to?' по этажу':' по этажам · '+action);
}
function refreshRoute(){
  routeLegs=[];
  if(!routing){walkButton.disabled=true;draw();return}
  const from=routeStart,to=siteById.get(routeDesk);
  syncRouteTools();
  originSelect.querySelector('[value="point"]')?.remove();
  if(from&&!from.id&&!from.lobby)originSelect.add(new Option('Точка на плане · '+from.floor+' этаж','point'));
  originSelect.value=from?.id||(from?.lobby?'lift:'+from.floor:from?'point':'');
  destinationSelect.value=to?.id||'';
  routeStartButton.setAttribute('aria-pressed',String(pickingStart));
  el('.route-end').setAttribute('aria-pressed',String(pickingEnd));
  el('.route-swap').disabled=!from?.id||!to;
  const legs=el('.route-legs');legs.replaceChildren();
  picker.querySelector('summary').textContent=from||to?(from?routeName(from):'Откуда')+' → '+(to?routeName(to):'Куда'):'Выбрать точки из списка';
  picker.querySelector('summary').title='Изменить точки и способ перехода между этажами';
  if(pickingStart)routeMessage.textContent='Откуда идём? Нажмите на карту или воспользуйтесь поиском.';
  else if(pickingEnd)routeMessage.textContent='Куда идём? Выберите точку на карте или найдите её в поиске.';
  else if(!from||!to)routeMessage.textContent='Укажите обе точки маршрута.';
  else if(from.id===to.id)routeMessage.textContent='Начало и конец совпадают. Выберите другую точку.';
  else{
    routeLegs=planJourney(floors.get(from.floor),floors.get(to.floor),from,to);
    if(routeLegs.length)routeDirections();
    else routeMessage.textContent='По плану нет подтверждённого прохода. Попробуйте другую точку.';
    if(routeLegs.length>1)for(const leg of routeLegs){
      const b=action(leg.floor+' этаж',()=>showLeg(leg.floor));b.dataset.leg=leg.floor;
      b.setAttribute('aria-pressed',String(leg.floor===state.floor));
      if(legs.childElementCount)legs.append(dom('span','→'));
      legs.append(b);
    }
  }
  // From a lift lobby the first leg can consist of the transfer point alone.
  walkButton.disabled=!routeLegs.some(l=>l.length>0);walkButton.hidden=walkButton.disabled;
  routePanel.classList.toggle('has-legs',routeLegs.length>1);
  routeMessage.classList.toggle('route-warning',!!from&&!!to&&!pickingStart&&!pickingEnd&&!routeLegs.length);
  fitRoute();draw();
}
function setEndpoint(o,start){
  if(start)routeStart=o;else routeDesk=o?.id||null;
  pickingStart=!routeStart;pickingEnd=!!routeStart&&!routeDesk;
  if(routeStart&&(!pickingEnd||routeStart.floor!==state.floor))showLeg(routeStart.floor);
  refreshRoute();picker.open=!routeLegs.length&&!!(routeStart&&routeDesk);routePanel.scrollTop=0;fitRoute();
}
function lobbyPoint(n){return {...liftLobby(floors.get(n)),floor:n,lobby:true}}
function fromLift(o){
  routeMode(true);clearMapSelection();routeStart=lobbyPoint(o.floor);setEndpoint(o,false);
}
function handleRouteDesk(o){setEndpoint(o,pickingStart)}
function handleRoutePoint(sx,sy){
  const {x,y}=floorPoint(sx,sy),f=floors.get(state.floor);
  if(!routeGrid(f).nearby({x,y},.19).length){
    routeMessage.textContent='Выберите свободную точку на полу, кабинет или стол.';return;
  }
  setEndpoint({x,y,floor:f.n},true);
}
function paintRoute(cam){
  const leg=routeLegs.find(l=>l.floor===state.floor);
  if(!routing||editing)return;
  const from=siteById.get(routeStart?.id),to=siteById.get(routeDesk);
  function endpoint(desk,color,label){
    if(!desk||desk.floor!==state.floor)return;
    const z=state.mode==='plan'||desk.kind==='room'?0:(desk.profile?.height??.9)+.035;
    ctx.save();
    for(const outline of desk.kind==='seat'||isStand(desk)?[tableOutline,extensionOutline]:[]){
      const ring=outline(desk.x,desk.y,desk.angle,desk.profile);
      if(!ring)continue;
      const poly=ring.map(([x,y])=>cam.p(x,y,z));
      polygon(poly,color+'a0','#fff',5);polygon(poly,null,color,3);
    }
    const [x,y]=cam.p(desk.x,desk.y,z);
    ctx.restore();
    const name=desk.kind==='room'?roomNumber(desk):desk.kind==='seat'&&!customName(desk)?desk.id:objectTitle(desk);
    reserveLine([x,y],[x,y]);
    sceneLabels.push({o:desk,x,y,text:label+' · '+name,route:true,tone:color,dy:label==='Старт'?-30:30});
  }
  function endpoints(){
    endpoint(from,startColor,'Старт');
    if(to!==from)endpoint(to,goalColor,'Цель');
  }
  if(!leg){endpoints();return}
  const points=leg.points.map(([x,y])=>cam.p(x,y,.035));
  for(let i=1;i<points.length;i++)reserveLine(points[i-1],points[i]);
  ctx.save();
  ctx.lineJoin='round';ctx.lineCap='round';
  for(const [color,width] of [['#fff',8],['#075fdf',4]]){
    ctx.beginPath();ctx.moveTo(...points[0]);points.slice(1).forEach(p=>ctx.lineTo(...p));
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  }
  for(let d=2;d<leg.length-.8;d+=3){
    const p=cam.p(...positionAlong(leg,d),.035),q=cam.p(...positionAlong(leg,d+.12),.035);
    ctx.save();ctx.translate(...p);ctx.rotate(Math.atan2(q[1]-p[1],q[0]-p[0]));
    polygon([[-5,-5],[5,0],[-5,5]],'#075fdf','#fff',1.4);ctx.restore();
  }
  const transferLabel=transport.value==='lift'?'Лифт':'Лестница';
  const marks=!leg.length&&routeLegs.length>1?[[points[0],transferLabel]]:
    [[points[0],leg.floor===routeStart.floor?'Старт':transferLabel],[points.at(-1),leg.floor===siteById.get(routeDesk)?.floor?'Цель':transferLabel]];
  for(const [point,label] of marks){
    ctx.beginPath();ctx.arc(...point,5,0,Math.PI*2);ctx.fillStyle='#075fdf';ctx.fill();
    reserveLine(point,point);
    if(label===transferLabel||(!from&&label==='Старт'))sceneLabels.push({x:point[0],y:point[1],text:label,route:true,dy:-22,tone:'#185ac6'});
  }
  ctx.restore();endpoints();
}
routeToggle.onclick=()=>{
  if(routing){closeJourney();return}
  leaveDesk();
  const target=selectedObject();
  routeMode(true);clearMapSelection();showLeg(state.floor||3);
  if(['room','seat','printer'].includes(target?.kind))setEndpoint(target,false);
  else refreshRoute();
};
routeLift.onclick=()=>{if(routing&&state.floor)setEndpoint(lobbyPoint(state.floor),true)};
originSelect.onchange=()=>{
  const v=originSelect.value;
  setEndpoint(v.startsWith('lift:')?lobbyPoint(Number(v.slice(5))):v==='point'?routeStart:siteById.get(v),true);
  if(!routeDesk)picker.open=true;
};
destinationSelect.onchange=()=>{setEndpoint(siteById.get(destinationSelect.value),false);if(!routeStart)picker.open=true};
routeStartButton.onclick=()=>{pickingStart=true;pickingEnd=false;picker.open=false;refreshRoute()};
el('.route-end').onclick=()=>{pickingEnd=true;pickingStart=false;picker.open=false;refreshRoute()};
el('.route-swap').onclick=()=>{const old=routeStart;routeStart=siteById.get(routeDesk);setEndpoint(old,false)};
routeReset.onclick=()=>{routeMode(true);refreshRoute()};
