// The neutral floor model must be usable before an operator enters their own desk positions.
'use strict';
const run=require('./browser-probe.cjs');

function checks(){
 const errors=[],counts={};
 // Compare the actual bodies of tables, extensions and storage units with walls and columns.
 // Distances are in metres. The millimetre value helps locate an overlap in the model.
 const check=(ok,msg)=>{if(!ok)errors.push(msg)};
 function issue(k,a,b,depth){
  if(!Number.isFinite(depth)||depth<.001)return;
  counts[k]=(counts[k]||0)+1;
  errors.push([k,a,b,Math.round(depth*1000)].join(' '));
 }
 function segment(a,b,c,d,width){
  const dx=c-a,dy=d-b,len=Math.hypot(dx,dy);
  return corners((a+c)/2,(b+d)/2,Math.atan2(dy,dx)*180/Math.PI,-len/2,-width/2,len/2,width/2);
 }
 for (const f of plans){
  const tables=seats().filter(s=>s.floor===f.n);
  const walls=f.arch.lines.map(([a,b,c,d,w])=>segment(a,b,c,d,w));
  const columns=f.arch.columns.map(([x,y,w,d])=>corners(x,y,0,-w/2,-d/2,w/2,d/2));
  const doors=f.visibleDoors.map(a=>segment(...a[0],...openDoorTip(a),.045));
  const fixtures=[...furnitureObjects.values()].filter(o=>o.floor===f.n&&!o.chairOf&&!removedFurniture.has(o.id));
  const footprints=fixtures.map(o=>[o.id,o.solids.filter(m=>m.z<=1.3&&m.h+m.z>.1).map(m=>m.corners)]);
  for(const s of tables){
   const polys=deskFootprint(s);
   if(s.profile.chair){
    const chair=chairOutline(s.x,s.y,s.angle,s.profile);
    for(const other of tables)if(s!==other){
     issue('chair-desk',s.id,other.id,Math.max(...deskFootprint(other).map(p=>overlapDepth(p,chair))));
     if(other.profile.chair&&s.id<other.id)issue('chair-chair',s.id,other.id,overlapDepth(chair,chairOutline(other.x,other.y,other.angle,other.profile)));
    }
    for(const [i,b] of walls.entries())issue('chair-wall',s.id,i,overlapDepth(chair,b));
    for(const [i,b] of columns.entries())issue('chair-col',s.id,i,overlapDepth(chair,b));
    for(const [i,b] of doors.entries())issue('chair-door',s.id,i,overlapDepth(chair,b));
   }
   const depth=other=>Math.max(...polys.flatMap(a=>other.map(b=>overlapDepth(a,b))));
   for(const other of tables) if(s.id<other.id)issue('overlap',s.id,other.id,depth(deskFootprint(other)));
   for(const [i,b] of walls.entries())issue('wall',s.id,i,depth([b]));
   for(const [i,b] of columns.entries())issue('column',s.id,i,depth([b]));
   for(const [i,b] of doors.entries())issue('door',s.id,i,depth([b]));
   for(const [id,paths] of footprints)issue('fixture',s.id,id,depth(paths));
   if(!fits(siteById.get(s.room),s.x,s.y,s.angle,[s.x,s.y],false,s.profile))issue('fit',s.id,'table',1);
   for(const one of s.profile.devices)for(const other of s.profile.devices)if(one.id<other.id&&surfaceOf(one.type)===surfaceOf(other.type)){
    const ring=d=>{const [w,h]=footprint(d);return corners(d.u,d.v,0,-w/2,-h/2,w/2,h/2)};
    issue('device',s.id,one.type+'+'+other.type,overlapDepth(ring(one),ring(other)));
   }
  }
  for(const [id,paths] of footprints){
   for (const [name,others] of footprints)if(id<name)issue('fixture-pair',id,name,Math.max(...paths.flatMap(p=>others.map(o=>overlapDepth(p,o)))));
   for (const s of tables)if(s.profile.chair)issue('chair-fixture',s.id,id,Math.max(...paths.map(p=>overlapDepth(p,chairOutline(s.x,s.y,s.angle,s.profile)))));
   const depth=b=>Math.max(...paths.map(a=>overlapDepth(a,b)));
   for(const [i,b] of walls.entries())issue('fixed-wall',id,i,depth(b));
   for(const [i,b] of columns.entries())issue('fixed-column',id,i,depth(b));
   for(const [i,b] of doors.entries())issue('fixed-door',id,i,depth(b));
  }
 }
 check(seats().length===123,'Base furniture coverage');
 const cabinet=furnitureObjects.get('fixture-3-304-3'),archive=floors.get(3).arch.doors[3];
 check(cabinet.x<archive[0][0]&&cabinet.y>archive[2][1],'304 cabinet belongs on the office side, right of archive entry');
 const glazed=architecturalSegments(floors.get(5)).filter(s=>s[5]==='window');
 for(const y of [1.884,10.915]){
  for(const x of [1.2,4.2])check(glazed.some(([a,b,c,d])=>distanceToSegment(x,y,a,b,c,d)<.02),'Missing glass in 505 at '+x+','+y);
  check(!glazed.some(([a,b,c,d])=>distanceToSegment(2.6,y,a,b,c,d)<.2),'Glazing across the door in 505');
 }
 check(doorReferences['3-d36']?.[1].includes('313'),'313 entrance reference');
 check(doorReferences['5-d39']?.[2].includes('петл'),'505 swing uncertainty');
 check(photoReferences['302']?.[1].includes('6273'),'302 sign reference');
 check(doorObstructions().length===0,'Unexpected object near a doorway');
 const r311=siteById.get('3-r25'),r312=siteById.get('3-r26');
 check(containsRoomPoint(r311,[21.15,23.30])&&!containsRoomPoint(r312,[21.15,23.30]),'311 entry mislabeled 312');
 check(containsRoomPoint(r312,[23.75,23.30])&&!containsRoomPoint(r311,[23.75,23.30]),'312 entry mislabeled 311');
 const grid=routeGrid(floors.get(3));
 check(!grid.free[grid.index(21.98,23.60)]&&!grid.free[grid.index(23.07,23.60)],'Walkable enclosure between 311 and 312');
 // Samples from the other shaft returns and pillar surrounds on the three
 // sheets. Check the geometry itself, so a desk can't mask a missing wall.
 for(const [n,points] of [
  [3,[[22.03,28.27],[28.79,28.54],[10.07,24.08],[6.16,13.48],[25.16,14.63],[10.70,11.28]]],
  [4,[[21.91,22.89],[22.98,23.65],[24.51,23.48],[10.06,24.07],[5.94,13.56],[10.57,.69],[11,4.55],[25.64,14.43]]],
  [5,[[21.90,22.84],[22.89,23.45],[25.24,23.54],[10.06,24.07],[6,13.54],[25.62,14.43]]]
 ]){
  const f=floors.get(n),grid=routeGrid(f);
  for(const [x,y] of points){
   check(f.arch.lines.some(([a,b,c,d])=>distanceToSegment(x,y,a,b,c,d)<.055),'Missing shaft edge '+[n,x,y]);
   check(!grid.free[grid.index(x,y)],'Walkable shaft edge '+[n,x,y]);
  }
 }
 for(const s of seats().filter(s=>s.room===r311.id||s.room===r312.id)){
  check(containsRoomPoint(siteById.get(s.room),[s.x,s.y]),'Seat outside room '+s.id);
 }
 const old=siteById.get('509-Ф91'),explicit=[old.room,old.id,18.6,28.4,90];
 applyLayout({rows:[explicit]});
 check(JSON.stringify(snapshotRows().find(row=>row[1]===old.id))===JSON.stringify(explicit),'Manual location overwritten by defaults');
 applyLayout({rows:[]});
 // A 3D visit must not instantiate every full-size drawing in the atlas.
 setMode('model');
 for(const floor of [3,4,5])changeFloor(floor);
 counts.sheetsIn3D=pictures.size;
 check(!pictures.size,'3D opened drawing sheets without a request');
 setMode('plan');
 const sheet=pictures.get(5);
 check(sheet&&pictures.size===1,'Open exactly one requested drawing');
 setMode('model');changeFloor(4);openDrawingCheck();
 check(pictures.size===2&&pictures.has(4),'Drawing comparison loads its own floor');
 el('dialog.drawing-check[open]').close();
 changeFloor(5);setMode('plan');
 check(pictures.get(5)===sheet&&pictures.size===2,'Repeated drawing should reuse the same image');
 return {counts,errors};
}
run(checks);
