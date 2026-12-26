// Floor 4 has a furniture plan, no photo survey. Keep it separate from inventory.
'use strict';
const run=require('./browser-probe.cjs');
function inspect(){
 const errors=[],check=(ok,msg)=>{if(!ok&&errors.length<15)errors.push(msg)};
 const f=floors.get(4),grid=routeGrid(f),rooms=roomSites.filter(o=>o.floor===4);
 const lift=liftLobby(f),stairs=f.arch.stairs.map(stairLanding),baseline=snapshotLayout(3);
 // Independently mapped corners where the old routes crossed the source sheet.
 const rects=[[319,474,394,511],[422,688,550,744],[692,1591,791,1629],[1241,1758,1340,1796],
  [562,689,648,745],[879,707,960,747]];
 const outlines=rects.map(([x,y,u,v])=>[[x,y],[u,y],[u,v],[x,v]].map(p=>drawingPixel(f,p)));
 function hits(a,b,r){
  return inside(a,r)||inside(b,r)||r.some((p,i)=>crosses(a,b,p,r[(i+1)%r.length]));
 }
 const traced=typeof planFurniture==='function'?planFurniture(f):[];
 const all=[...outlines,...traced.flatMap(o=>o.paths)];
 let count=0,blocked=0,clipped=0;
 const route=(a,b)=>{
  count++;
  const leg=floorRoute(f,a,b,grid);
  if(!leg){blocked++;return}
  if(leg.points.some((p,i)=>i&&all.some(r=>hits(leg.points[i-1],p,r)))){
   check(false,'Path through furniture '+(a.label||'landing')+' → '+(b.label||'landing'));clipped++;
  }
 };
 for(const r of rooms){
  route(lift,r);
  for(const other of [...rooms,lift,...stairs])if(r!==other)route(r,other);
  for(const s of stairs)route(s,r);
 }
 check(count===1050&&!blocked&&!clipped,'Floor 4 routes');
 const desks=traced.filter(o=>o.kind==='desk');
 check(desks.length===56&&traced.length===86,'Drawing layer incomplete');
 if(!traced.length)return {errors,count,blocked,clipped};
 check(!planFurniture(floors.get(3)).length&&!planFurniture(floors.get(5)).length,'Unexpected room on another floor');
 const published=directoryData(staffPlans()).find(p=>p.floor===4);
 const publicRooms=published.places.filter(p=>p.kind==='room');
 let staffTrips=0;
 for(const a of publicRooms)for(const b of publicRooms)if(a!==b){
  const path=between(published,a.path,b.path);
  check(path.length>1&&!path.some((p,i)=>i&&all.some(r=>hits(path[i-1],p,r))),'Public route '+a.room+' → '+b.room);
  staffTrips++;
 }
 check(staffTrips===870,'Published rooms');
 function segment(a,b,c,d,w){
  const h=Math.hypot(c-a,d-b)/2;
  return corners((a+c)/2,(b+d)/2,Math.atan2(d-b,c-a)*180/Math.PI,-h,-w/2,h,w/2);
 }
 const obstacles=[...f.arch.lines.map(l=>segment(...l)),
  ...f.arch.columns.map(([x,y,w,d])=>corners(x,y,0,-w/2,-d/2,w/2,d/2)),
  ...f.visibleDoors.map(d=>segment(...d[0],...openDoorTip(d),.045))];
 const scene=walkScene(f);
 check(!seats().some(s=>s.floor===4)&&!floorPrinters().some(s=>s.floor===4),'Drawing promoted to inventory');
 for(const o of traced){
  check(o.room&&siteById.get(o.room)?.floor===4,'Unassigned furnishing');
  check(o.solids.length>0&&o.paths.length>0,'Empty volume on plan');
  check(!o.id&&!o.solids.some(s=>s.furnitureId),'Editable drawing ghost');
  check(scene.groups.some(g=>g.x===o.x&&g.y===o.y&&g.parts.length===o.solids.length),'Missing walk mesh');
  for(const path of o.paths){
   for(const [i,poly] of obstacles.entries()){
    const depth=overlapDepth(path,poly);
    check(depth<.001,'Furniture '+traced.indexOf(o)+' in '+o.room+' overlaps obstacle '+i+' by '+Math.round(depth*1000)+' mm');
   }
   for(const d of f.visibleDoors)check(!hits(d[0],openDoorTip(d),path),'Door collision '+o.room);
   const middle=path[0].map((n,i)=>(n+path[2][i])/2);
   check(!grid.free[grid.index(...middle)],'Unblocked furniture '+o.room);
  }
 }
 check(JSON.stringify(snapshotLayout(3))===JSON.stringify(baseline),'Viewing a plan changed the layout');
 const room=rooms.find(r=>r.label==='409');
 const reference=()=>planFurniture(f).filter(o=>o.room===room.id);
 check(reference().filter(o=>o.kind==='desk').length===9,'409 footprint count');
 changeFloor(4);choose(room);
 check(el('.inspector').textContent.includes('чертеж')&&el('.caption').textContent.includes('чертеж'),'Unmarked source');
 const fields=()=>Object.fromEntries([...el('.inspector').querySelectorAll('.seat-summary dt')].map(t=>[t.textContent,t.nextElementSibling.textContent]));
 check(fields()['Места в учёте']==='0'&&fields()['Столы по чертежу']==='9','Census vs drawing');
 openRoomSurvey(room);
 const queue=el('.room-survey[open]'),jump=queue.querySelector('.survey-drawing');
 check(jump&&queue.innerText.includes('9'),'Empty room gave no way to compare 9 desks');
 if(jump){
  jump.click();
  const preview=el('.drawing-check[open]'),chip=preview?.querySelector('.drawing-legend')?.children[3];
  check(preview?.querySelector('[data-check=object]')?.value===room.id,'Drawing opened a different room');
  check(chip&&!chip.hidden&&chip.textContent==='Мебель по чертежу','Missing reference legend');
  preview?.close();
 }else queue.close();
 registerSeat(room,'409-01',room.x,room.y,0,'empty');invalidateFloor();
 check(!reference().length&&planFurniture(f).length>0,'Custom office should take priority only in its own room');
 renderInspector();
 check(fields()['Места в учёте']==='1'&&fields()['Столы по чертежу']==='9','Original reference count lost after survey');
 applyLayout(baseline);
 check(reference().length>0,'Did not restore drawing after rollback');
 checks[room.id]={stage:'Проверен'};
 check(!reference().length,'Verified empty room should stay empty');
 return {errors,count,blocked,clipped,staffTrips,desks:desks.length,fixtures:traced.length-desks.length};
}
run(inspect);
