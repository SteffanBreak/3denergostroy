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
 assign(other.id);verify(dst,a,b);move(a);verify(src,b,a);
 check(printer().publicRoom===other.id,'Explicit manual override overwritten');
 deleteSelectedObject();check(reference(a)&&reference(b),'References after deletion');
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
