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
 const click=h=>{
  const r=canvas.getBoundingClientRect(),e={pointerId:71,pointerType:'mouse',button:0,clientX:r.left+h.x,clientY:r.top+h.y};
  canvas.onpointermove(e);paint();
  check(canvas.classList.contains('over')&&!tip.hidden,'No pointer feedback '+h.o.id);
  hoverRoom(null);drag={id:71,moved:false};canvas.onpointerup(e);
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
 // A printer on a desk opens the corresponding device on that desk.
 const owner=seats().find(o=>o.profile.devices.some(d=>d.type==='printer'));
 Object.assign(state,{floor:owner.floor,mode:'model',marks:false,rooms:false,desks:false,zoom:5,selection:null,overhead:true});
 centerOn(owner);paint();
 const printer=deskSurfaces.find(s=>s.o===owner).printers[0],face=printer.faces[0];
 const x=(face[0][0]+face[2][0])/2,y=(face[0][1]+face[2][1])/2;
 hoverRoom(nearest(x,y),x,y);
 check(!tip.hidden&&tip.textContent===(isStand(owner)?'Принтер на тумбе ':'Принтер на столе ')+owner.id,'Unclear desk printer target');
 click({x,y,o:owner});check(selectedUnit===printer.id,'Desk printer not opened');
 return {frames,labels,errors};
}
require('./browser-probe.cjs')(inspect);
