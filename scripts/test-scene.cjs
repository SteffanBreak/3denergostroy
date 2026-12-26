// Exercise the captions actually painted by the map, including their click area.
// The offline fixture has no saved layout or employee directory.
'use strict';
function inspect(){
 const errors=[],check=(ok,msg)=>{if(!ok&&errors.length<16)errors.push(msg)};
 const at=id=>siteById.get(id),drawText=ctx.fillText;
 let drawn=[],labels=0,frames=0;
 ctx.fillText=function(text,x,y,...args){drawn.push({text,x,y});return drawText.call(this,text,x,y,...args)};
 function view(floor,mode,zoom,anchor,selection,marks=false,desks=true){
  Object.assign(state,{floor,mode,marks,desks,rooms:true,zoom,selection,panX:0,panY:0,
   angle:mode==='room'?-1.94:-.25,elevation:.69,overhead:mode==='model'&&!anchor,quietPorts:false});
  if(anchor)centerOn(at(anchor));
  drawn=[];paint();frames++;
  const badges=drawn.map(t=>hits.find(h=>h.w>=20&&Math.abs(h.x-t.x)<.1&&Math.abs(h.y-t.y)<2));
  const id=h=>h?.o?.id||h?.floor;
  check(badges.every(Boolean),'Caption missing its target');
  const visible=badges.filter(Boolean),dots=hits.filter(h=>h.marker);
  check(visible.length>0,'No visible labels '+mode);
  if(selection)check(visible.some(h=>h.o===at(selection)),'Lost selected label '+selection);
  for(const [i,a] of visible.entries()){
   labels++;
   check(Math.min(a.x,canvas.clientWidth-a.x)>=a.w/2&&Math.min(a.y,canvas.clientHeight-a.y)>=a.h/2,'Clipped '+id(a));
   for(const b of visible.slice(i+1)){
    check(Math.abs(a.x-b.x)>=(a.w+b.w)/2||Math.abs(a.y-b.y)>=(a.h+b.h)/2,'Overlap '+id(a)+' / '+id(b));
   }
   check(!dots.some(d=>Math.abs(a.x-d.x)<(a.w+d.w)/2&&Math.abs(a.y-d.y)<(a.h+d.h)/2),'Covered port '+id(a));
   for(const [x,y] of [[0,0],[-.39,0],[.39,0],[0,-.36],[0,.36]]){
    check(id(nearest(a.x+x*a.w,a.y+y*a.h))===id(a),'Wrong target '+id(a));
   }
  }
  for(const d of dots)check(nearest(d.x,d.y)?.o===d.o,'Lost port '+id(d));
  return visible;
 }
 const tap=({x,y})=>{
  const r=canvas.getBoundingClientRect();
  drag={id:71,moved:false};canvas.onpointerup({pointerId:71,button:0,clientX:r.left+x,clientY:r.top+y});
 };
 const checkLine=(badges,points,desc)=>{
  for(let i=1;i<points.length;i++){
   const [x,y]=points[i-1],[u,v]=points[i],n=Math.max(1,Math.ceil(Math.hypot(u-x,v-y)/2));
   for(let j=0;j<=n;j++)check(!badges.some(h=>Math.abs(h.x-x-(u-x)*j/n)<h.w/2+3&&Math.abs(h.y-y-(v-y)*j/n)<h.h/2+3),desc);
  }
 };
 const click=h=>{
  const r=canvas.getBoundingClientRect(),e={pointerId:71,pointerType:'mouse',button:0,clientX:r.left+h.x,clientY:r.top+h.y};
  canvas.onpointermove(e);paint();
  check(canvas.classList.contains('over')&&!tip.hidden,'No pointer feedback '+h.o.id);
  hoverRoom(null);tap(h);
  check(selectedObject()===h.o,'Click selected '+state.selection+' instead of '+h.o.id);
  cameraTween=null;foldPanel();
 };
 foldPanel();
 for(const width of [366,998]){
  // Keep the detached test viewport and the floating controls in one coordinate system.
  for(const e of [stage,canvas]){
   e.style.setProperty('width',width+'px','important');e.style.setProperty('height','640px','important');
   e.style.setProperty('flex','none','important');
  }
  view(3,'model',1);
  view(5,'model',1);
  const plan=view(3,'plan',1);
  check(plan.some(h=>h.o?.kind==='room'),'Plan lacks room numbers');
  for(const mode of ['model','plan']){
   view(3,mode,2,'3-m115',null,true);
   view(5,mode,2.25,'513-03','513-03',true);
   view(3,mode,3,'3-m115','3-m115',true);
  }
  const detail=view(5,'room',1);
  check(detail.filter(h=>h.o?.kind==='seat').length===5,'Missing places in 513');
  const place=detail.find(h=>h.o===at('513-01'));check(place,'No 513-01 target');if(place)click(place);
  const stacked=view(0,'model',1);
  check(stacked.filter(h=>h.floor).length===3,'Missing floor selector');
  const above=plans.filter(f=>f.n>3).map(f=>[f.n,f.boundary.map(p=>camera().p(...p,(f.n-3)*13-.36))]);
  check(!stacked.some(h=>h.o&&above.some(([n,ring])=>n>h.o.floor&&inside(camera().p(h.o.x,h.o.y,(h.o.floor-3)*13+.2),ring))),'Hidden lower floor label');
  // Selected port beside the canvas edge and a cluster in the middle of a plan.
  view(3,'plan',1,'','3-m58',true);
  Object.assign(state,{floor:3,mode:'model',zoom:2,angle:-1.42,marks:true,desks:true,selection:'3-m44'});
  centerOn(at('3-m115'));paint();
  check(hits.some(h=>h.o===at('3-m44')&&h.outletLabel),'Selected port lost at the edge');
  view(3,'model',4,'306-Ф01',null,false,false);
  state.rooms=false;paint();
  const desk=deskSurfaces.find(s=>s.o===at('306-Ф01')),p=desk.polys[0];
  const point={o:desk.o,x:(p[0][0]+p[2][0])/2,y:(p[0][1]+p[2][1])/2};
  click(point);
 }
 // Both inventory overlays also work alone, with rooms and desks hidden.
 const probe=at('513-03'),originalName=probe.profile.employee;
 Object.assign(state,{floor:5,mode:'plan',zoom:5,selection:null,marks:false,rooms:false,desks:false,
  computers:false,equipment:false,surveyProgress:false,incomplete:false,people:true});
 probe.profile.employee='QA';centerOn(probe);drawn=[];paint();
 check(drawn.some(t=>t.text==='QA')&&hits.some(h=>h.o===probe),'People layer disappeared without room labels');
 probe.profile.employee=originalName;state.people=false;state.incomplete=true;drawn=[];paint();
 check(drawn.some(t=>t.text.includes('! Заполнить'))&&hits.some(h=>h.o===probe),'Incomplete layer disappeared without room labels');
 state.incomplete=false;
 // A printer on a desk opens the corresponding device on that desk.
 const owner=seats().find(o=>o.profile.devices.some(d=>d.type==='printer'));
 Object.assign(state,{floor:owner.floor,mode:'model',marks:false,rooms:false,desks:false,zoom:5,selection:null,overhead:true});
 centerOn(owner);paint();
 const printer=deskSurfaces.find(s=>s.o===owner).printers[0],face=printer.faces[0];
 const x=(face[0][0]+face[2][0])/2,y=(face[0][1]+face[2][1])/2;
 hoverRoom(nearest(x,y),x,y);
 check(!tip.hidden&&tip.textContent===(isStand(owner)?'Принтер на тумбе ':'Принтер на столе ')+owner.id,'Unclear desk printer target');
 click({x,y,o:owner});check(selectedUnit===printer.id,'Desk printer not opened');
 // Both editor levels need legible labels; only layout mode can grab a selection.
 changeFloor(3);startEditing();foldPanel();
 const before=JSON.stringify(snapshotLayout(committed.rev));
 for(const width of [366,726]){
  for(const e of [stage,canvas])e.style.setProperty('width',width+'px','important');
  for(const level of ['basic','full']){
   const picker=el('.edit-level');picker.value=level;picker.dispatchEvent(new Event('change'));
   view(3,'model',1,null,null,false,false);view(5,'plan',1,null,null,false,false);
   for(const mode of ['model','plan']){
    const q=view(3,mode,3,'3-m115','3-m115',true);
    const dot=hits.find(h=>h.marker&&h.o===at('3-m115'));
    check((dragTarget(dot.x,dot.y)===dot.o)===(level==='full'),'Outlet capture '+level);
    check(q.some(h=>h.o===dot.o),'Missing outlet label');
    const detail=view(5,mode,4,'513-03','513-03',false,false);
    const desk=detail.find(h=>h.o===at('513-03'));
    if(desk)check((dragTarget(desk.x,desk.y)===desk.o)===(level==='full'),'Desk capture '+level);
    const fixture=view(5,mode,5,'cabinet-513','cabinet-513').find(h=>h.o===at('cabinet-513'));
    if(fixture)click(fixture);
    // A hidden label must not remove a cabinet's actual clickable faces.
    view(5,mode,7,'cabinet-513',null,false,false);
    const body=fixtureFaces.filter(f=>f.o===at('cabinet-513')).map(({o,points:[a,,b]})=>({o,x:(a[0]+b[0])/2,y:(a[1]+b[1])/2}))
     .find(p=>!hits.some(h=>Math.abs(p.x-h.x)<=h.w/2&&Math.abs(p.y-h.y)<=h.h/2));
    check(body&&nearest(body.x,body.y)?.o===body.o,'No cabinet body in '+mode);
    if(body)click(body);
   }
  }
 }
 const seat=at('513-03');
 view(5,'plan',5,seat.id,seat.id);
 const [a1,,a2]=chairOutline(seat.x,seat.y,seat.angle,seat.profile,seat.id);
 const [cx,cy]=camera().p((a1[0]+a2[0])/2,(a1[1]+a2[1])/2);
 check(!dragTarget(cx,cy)&&nearest(cx,cy)?.o?.chairOf===seat.id,'Chair captured by selected desk');
 tap({x:cx,y:cy});check(selectedObject()?.chairOf===seat.id,'Chair click');foldPanel();
 check(!dirty&&!editUndo.length&&before===JSON.stringify(snapshotLayout(committed.rev)),'Labels changed the layout');
 // Synthetic patch lead with the port layer off. Its endpoint and line stay visible.
 const jack=at('5-m43'),port=jack.ports[0];
 state.connections=true;port.to={seat:seat.id,unit:'seat:pc',jack:'LAN'};
 for(const mode of ['model','plan']){
  const badges=view(5,mode,2.2,seat.id,seat.id,false,false);
  const dot=hits.find(h=>h.marker&&h.o===jack);
  check(dot&&badges.some(h=>h.o===jack),'Connected outlet '+mode);
  if(dot)checkLine(badges,[camera().p(seat.x,seat.y,mode==='plan'?0:seat.profile.height+.03),[dot.x,dot.y]],'Covered cable '+mode);
 }
 port.to=null;state.connections=false;
 endEdit();
 // Route endpoints and transfers share the same space as the floor labels.
 changeFloor(3);routeMode(true);showLeg(3);
 const a=roomSites.find(r=>r.label==='302'),b=roomSites.find(r=>r.label==='303');
 for(const width of [366,726]){
  for(const e of [stage,canvas])e.style.setProperty('width',width+'px','important');
  routeMode(true);showLeg(3);view(3,'model',1,null,null,false,false);
  const lift=hits.find(h=>h.o?.kind==='lift'&&h.sceneLabel);
  if(lift)tap(lift);
  check(routeStart?.lobby&&routeStart.floor===3&&pickingEnd,'Lift label should start from its lobby');
  routeMode(true);paint();
  const start=hits.find(h=>h.o===a);
  if(start)tap(start);
  check(routeStart===a&&pickingEnd,'Room not selectable as start');
  setEndpoint(b,false);check(routeLegs.length===1,'Local route');
  for(const mode of ['model','plan']){
   const endpoints=view(3,mode,1,null,null,false,false);
   for(const o of [a,b])check(endpoints.filter(h=>h.o===o).length===1,'Duplicate or missing endpoint '+o.id);
   check(drawn.some(t=>t.text.startsWith('Старт'))&&drawn.some(t=>t.text.startsWith('Цель')),'Missing endpoint caption');
   checkLine(endpoints,routeLegs[0].points.map(p=>camera().p(...p,.035)),'Covered path '+mode);
  }
 }
 routeMode(true);showLeg(3);const free=lobbyPoint(3);
 Object.assign(state,{rooms:false,marks:false,desks:false,mode:'plan',zoom:4});
 centerOn(free);paint();const [fx,fy]=camera().p(free.x,free.y);
 tap({x:fx,y:fy});check(pickingEnd&&routeStart&&!routeStart.id&&!routeStart.lobby,'Free floor point');
 for(const method of ['lift','stairs']){
  routeMode(true);transport.value=method;setEndpoint(a,true);setEndpoint(seat,false);
  for(const n of [3,5]){
   showLeg(n);drawn=[];paint();frames++;
   check(drawn.some(t=>t.text===(method==='lift'?'Лифт':'Лестница')),'Missing transfer on '+n);
   check(drawn.some(t=>t.text.startsWith(n===3?'Старт':'Цель')),'Missing route endpoint on '+n);
   checkLine(hits.filter(h=>h.sceneLabel),routeLegs.find(l=>l.floor===n).points.map(p=>camera().p(...p,.035)),'Covered transfer '+n);
  }
 }
 // A floor printer is selectable in either direction just like a desk.
 const r409=roomSites.find(o=>o.label==='409'),ref=planFurniture(floors.get(4)).find(o=>o.room===r409.id&&o.kind==='desk');
 const device=addSite({kind:'printer',floor:4,id:'printer-4-1',x:ref.x,y:ref.y,angle:0,customName:'QA'});
 for(const start of [true,false]){
  routeMode(true);showLeg(4);if(!start)setEndpoint(lobbyPoint(4),true);
  Object.assign(state,{mode:'plan',equipment:true,zoom:4});centerOn(device);paint();
  const marker=hits.find(h=>h.o===device&&!h.sceneLabel);if(marker)tap(marker);
  check(start?routeStart===device:routeDesk===device.id,'Printer as '+(start?'start':'end'));
  routeMode(false);
 }
 return {frames,labels,errors};
}
require('./browser-probe.cjs')(inspect);
