// Offline browser checks for navigation, public projections and printer placement.
'use strict';
const run=require('./browser-probe.cjs');

function checks(){
 const errors=[];
 const check=(ok,label)=>{if(!ok)errors.push(label)};
 const published=directoryData(staffPlans());
 const room=(label,data=published)=>data.flatMap(f=>f.places).find(p=>p.kind==='room'&&p.room===label);
 const missing=published.flatMap(f=>f.places.filter(p=>p.kind==='room'&&!p.path.length).map(p=>p.roomId));
 check(missing.length===1&&missing[0]==='3-r24','Only the unverified corner of 313 may be disconnected');
 for(const [from,to,max] of [['302','303',16],['405','403',10]]){
  const floor=published.find(f=>f.floor===Number(from[0]));
  const path=between(floor,room(from).path,room(to).path);
  check(path.length>=2&&measureLeg({points:path}).length<=max,'Detour '+from+' to '+to);
 }
 // A publication with no links must still route using its known segments.
 const old=structuredClone(published);
 for(const f of old){delete f.links;delete f.via}
 const legacy=directoryData(old);
 const path=between(legacy[0],room('301',legacy).path,room('302',legacy).path);
 check(path.length>1,'Legacy paths missing');
 const root=document.createElement('div');document.body.append(root);
 showDirectory(root,published,'Test',{room:room('513').roomId});
 const info=root.querySelector('.way-info'),drawing=root.querySelector('svg');
 const line=drawing.querySelector('polyline');
 const pins=[...drawing.querySelectorAll('.way-pin')].filter(pin=>pin.querySelector('text').textContent!=='513');
 for(const pin of pins){
  const box=pin.querySelector('rect'),inverse=pin.transform.baseVal.consolidate().matrix.inverse();
  for(let d=0;d<line.getTotalLength();d+=.05){
   if(!box.isPointInFill(line.getPointAtLength(d).matrixTransform(inverse)))continue;
   check(false,'Room label covers route to 513');break;
  }
 }
 function from(id){const pick=info.querySelector('select');pick.value=id;pick.onchange()}
 function framed(label){
  const line=drawing.querySelector('polyline'),box=drawing.viewBox.baseVal;
  check(line&&[...line.points].every(p=>p.x>=box.x&&p.x<=box.x+box.width&&p.y>=box.y&&p.y<=box.y+box.height),label);
 }
 from(room('301').roomId);
 check(info.textContent.includes('Поднимитесь на 5 этаж')&&info.textContent.includes('до лифта'),'Departure guidance');
 framed('Departure leg outside frame');
 info.querySelector('.way-legs button:last-child').click();
 check(!/Поднимитесь|Спуститесь|до лифта/.test(info.textContent)&&/от лифта/i.test(info.querySelector('span:last-of-type').textContent),'Repeated transfer on arrival');
 framed('Arrival leg outside frame');
 from(room('512').roomId);
 const nearWidth=drawing.viewBox.baseVal.width;
 framed('Same-floor route outside frame');
 root.querySelector('.way-map .way-buttons').lastElementChild.click();
 check(nearWidth<drawing.viewBox.baseVal.width,'Local route should be framed more tightly than the whole floor');
 from('3-r24');
 check(!drawing.querySelector('polyline')&&info.textContent.includes('не подтверждён'),'Unverified entrance');
 root.remove();

 state.floor=4;state.mode='model';
 const floor=floors.get(4),target=roomSites.find(r=>r.label==='410'),grid=routeGrid(floor);
 check(!printerFits(floor.liftTarget.x,floor.liftTarget.y),'Printer inside lift');
 const [a,,b]=floor.visibleDoors[0];
 check(!printerFits((a[0]+b[0])/2,(a[1]+b[1])/2,true),'Stand in doorway');
 check(!printerFits(...openDoorTip(floor.visibleDoors[0])),'Printer on open leaf');
 const spot=grid.nearby(target,3).find(({p:[x,y],distance,i})=>
  distance>1&&grid.wide[i]&&corners(x,y,0,-.7,-.5,.7,.5).every(p=>containsRoomPoint(target,p)));
 const [x,y]=spot.p;
 check(printerFits(x,y,true),'Valid stand placement');
 editing=true;registerSeat(target,'test-desk',x,y,0,'empty');
 check(!routeGrid(floor).free[spot.i],'Route grid stale after adding a desk in edit mode');
 editing=false;
 for(const stand of [false,true]){
  const id='printer-4-1';
  const profile=stand?{...standProfile(),devices:[{...device('printer',1),publicTitle:'Test'}]}:undefined;
  applyLayout({rows:[],printers:[{id,floor:4,x,y,stand,profile,publicTitle:'Test'}]});
  check(!printerFits(x,y),'Printer overlap');
  const p=staffPlans().find(f=>f.floor===4).places.find(p=>p.kind==='printer');
  check(p?.path.length>1&&!p.toRoom&&Math.hypot(p.path.at(-1)[0]-x,p.path.at(-1)[1]-y)<1,'Direct approach '+(stand?'stand':'printer'));
 }
 applyLayout({rows:[]});
 // Fill every workstation, printer, device and known patch port. A narrow
 // fixture wouldn't exercise UTF-8 limits, read-back or a full publication.
 const day=surveyToday(),internal='Только для ИТ';
 let people=0,devices=0,printers=0,ports=0,edges=0,directions=0,connected=0;
 for(const s of seats()){
  const p=s.profile;
  if(!isStand(s)){
   people++;
   Object.assign(p,{employee:internal+' '+people,employeeCode:'USER-'+people,publicTitle:'Коллега '+people,publicPhone:String(2000+people)});
  }
  p.survey={by:internal,date:day,status:'checked',note:'Выполнена проверка оборудования'};
  for(const d of p.devices){
   devices++;
   Object.assign(d,{uid:'unit-'+devices,asset:'IT-'+devices,serial:'SN-'+devices,life:'В эксплуатации',checkedOn:day,checkedBy:internal,notes:'Для внутреннего тестирования оборудования'});
   if(d.type==='printer')d.publicTitle='Принтер '+(++printers);
  }
 }
 for(const id of outletOrigins.keys())for(const p of siteById.get(id).ports){
  Object.assign(p,{switchName:'SW-'+(1+Math.floor(ports/48)),switchPort:'GE1/0/'+(ports%48+1),vlan:'110',condition:'Исправен',verified:day});
  ports++;
 }
 const layout=snapshotLayout(42),size=o=>new TextEncoder().encode(JSON.stringify(o)).length;
 const layoutBytes=size(layout);
 check(people===103&&devices===354&&printers===21&&ports===388,'Incomplete load test');
 check(layoutBytes<=750000,'Layout size exceeds host limit');
 const start=performance.now(),full=directoryData(staffPlans()),time=Math.round(performance.now()-start);
 const bytes=size(full),publicText=JSON.stringify(full);
 check(bytes<=750000,'Directory size exceeds host limit');
 check(![internal,'GE1/0/','USER-','SN-','unit-'].some(s=>publicText.includes(s)),'Technical data in publication');
 check(full.flatMap(f=>f.places).length===roomSites.length+people+printers,'Missing public destinations');
 for(const data of full){
  const grid=routeGrid(floors.get(data.floor));
  const cells=[...new Set([...data.places.flatMap(p=>p.path),...data.via].map(p=>grid.index(...p)))];
  const pass=(a,b)=>{edges++;return grid.free[a]&&grid.free[b]&&grid.clearLine(a,b,grid.free)};
  for(const p of data.places){
   const path=p.path.map(xy=>grid.index(...xy));
   check(!!path.length===(p.roomId!=='3-r24'),'Unexpected reachability '+p.title);
   check(path.every((b,i)=>!i||pass(path[i-1],b)),'Blocked public path '+p.title);
  }
  check(data.links.length<=4096,'Too many links on floor '+data.floor);
  check(data.links.every(([a,b])=>pass(cells[a],cells[b])),
   'Invalid public segment on floor '+data.floor);
  // Cover all choices in the employee "From" selector, including the
  // turns to desks and printers which may not share a path from the lift.
  for(const room of data.places.filter(p=>p.kind==='room')){
   const trees=new Map(),at=p=>grid.index(...p.at(-1));
   for(const place of data.places){
    if(room===place)continue;
    directions++;
    const path=between(data,room.path,place.path),id=room.room+' → '+place.title;
    check(!!path.length===!!(room.path.length&&place.path.length),'Connectivity '+id);
    if(!path.length)continue;
    connected++;
    const i=at(room.path),j=at(place.path);
    check(grid.index(...path[0])===i&&at(path)===j,'Endpoints '+id);
    const route=cells=>cells[i]&&cells[j]&&traceRoute(floors.get(data.floor),grid,cells,[{i}],[{i:j}],trees);
    const ref=route(grid.wide)||route(grid.free);
    check(!!ref,'Missing reference '+id);
    if(!ref)continue;
    const length=measureLeg({points:path}).length,reference=measureLeg(ref).length;
    check(length<=reference*1.5||length<=reference+3,'Directory detour '+id);
   }
  }
 }
 applyLayout(JSON.parse(JSON.stringify(layout)));
 const restored=snapshotLayout(42);
 check(!missingLayoutObjects(layout)&&size(restored)<=750000,'Cannot restore full layout');
 check(JSON.stringify(restored.ports)===JSON.stringify(layout.ports),'Port settings changed on reload');
 for(const [id,before] of Object.entries(layout.profiles)){
  const after=restored.profiles[id];
  check(after?.survey?.status==='checked'&&after?.employeeCode===before.employeeCode&&
   before.devices.every((d,i)=>['uid','asset','serial','checkedOn','checkedBy','notes'].every(k=>after.devices[i]?.[k]===d[k])),'Device data changed on reload '+id);
 }
 check(JSON.stringify(directoryData(staffPlans()))===publicText,'Publication changed on reload');
 check(directions===5622&&connected===5315,'Missing room or destination in full directory');
 return {errors,people,devices,printers,ports,layoutBytes,bytes,edges,time,directions,connected,links:full.map(f=>f.links.length)};
}

run(checks);
