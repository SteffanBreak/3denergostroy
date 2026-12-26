// Offline regression for the embedded plans, the 3D scene and both beta modes.
// No user layout, service or network is needed. Run from the repository root.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url'),{spawnSync}=require('node:child_process');

async function checks(){
 // The axes are metre coordinates. Check them against the WebP, allowing
 // half the wall width plus 3 px for antialiasing. A few symbols sit on the
 // jamb face rather than its axis. Allow an extra 12 cm and report those separately.
 async function drawing(f){
  const img=new Image();
  await new Promise((resolve,reject)=>{
   img.onload=resolve;img.onerror=()=>reject(Error('Plan image '+f.n));img.src=f.img;
  });
  const paper=document.createElement('canvas');
  paper.width=img.naturalWidth;paper.height=img.naturalHeight;
  const ctx=paper.getContext('2d');ctx.drawImage(img,0,0);
  const {data,width,height}=ctx.getImageData(0,0,paper.width,paper.height);
  const [left,top,right,bottom]=f.bounds,sx=width/(right-left),sy=height/(bottom-top);
  return ([x,y],[u,v],margin)=>{
   const dx=(u-x)*sx,dy=(v-y)*sy,length=Math.hypot(dx,dy);
   const count=Math.max(5,Math.ceil(length/3)),pad=Math.ceil(margin*sx)+3;let hits=0;
   for(let j=0;j<count;j++){
    const t=(j+.5)/count,a=(x-left)*sx+t*dx,b=(y-top)*sy+t*dy;
    for(let k=-pad;k<=pad;k++){
     const pos=4*(Math.floor(b-dx*k/length)*width+Math.floor(a+dy*k/length));
     const r=data[pos],g=data[pos+1],b0=data[pos+2],max=Math.max(r,g,b0);
     if(max<213&&max-Math.min(r,g,b0)<90){hits++;break}
    }
   }
   return hits/count>=.8;
  };
 }
 const errors=[],report={errors,floors:[],stairs:0,transfers:0,camera:0,clipped:0};
 const check=(ok,msg)=>{if(!ok&&errors.length<240)errors.push(msg)};
 const distance=([x,y],[u,v])=>Math.hypot(u-x,v-y);
 const at=([x,y],[u,v],t)=>[x+(u-x)*t,y+(v-y)*t];
 const outside={3:[0,1,14],4:[0,1,19],5:[]};
 // These three openings join unnumbered spaces marked for revision on the
 // fourth-floor drawing. They are passable locally, with no verified way in.
 const isolated={3:[],4:[39,40,41],5:[]};
 const source=JSON.parse(document.getElementById('office-geometry').textContent);
 const render=renderWalk;let pose;
 preferences.simple=true;
 // Sample the real camera and physics without drawing thousands of frames.
 renderWalk=(leg,distance,scene,p)=>{pose=p};
 tour.showModal();
 for(const f of plans){
  const n=f.n,raw=source.find(p=>p.n===n),grid=routeGrid(f),scene=walkScene(f);
  const ink=await drawing(raw);
  const N={n,offsetSymbols:[],blockedLift:0,lines:0,columns:0,doors:0,hidden:0,outside:0,open:0,connected:0,chairs:0,rooms:0,glass:0};
  report.floors.push(N);
  const solids=geometry.get(n).solids,doors=solids.filter(s=>s.doorFinish||s.mat===palette.door);
  const tops=scene.faces.filter(face=>face.points.every(p=>p[2]===2.035));
  // Match the projected leaf and both faces of its walk mesh, including
  // the inserts. Doors without a photo retain the standard finish.
  const finishes={
   3:[[[7],'#d2a471'],[[3,4,8,36,38,39],'#573d32']],
   5:[[[2,4,5,6,35,37,38],'#bc8044'],[[39],'#464f54'],[[10],'#c2c8c0']]
  };
  const inserts={'3-d3':'#acb8ae','5-d39':'#627987','5-d10':'#e3e7df'};
  const metal=scene.groups.flatMap(g=>g.parts.filter(p=>p.material===7).map(p=>p.panels[0].points));
  N.finishes=0;N.handles=0;
  for(const d of f.visibleDoors){
   const i=f.arch.doors.indexOf(d),id=n+'-d'+i,a=d[0],tip=openDoorTip(d),mid=at(a,tip,.5);
   const color=finishes[n]?.find(([ids])=>ids.includes(i))?.[1];
   const leaf=doors.find(s=>inside(mid,s.corners));
   check(leaf?.mat[2]===(color||palette.door[2]),'Model door finish '+id);
   check(tops.some(face=>face.color===(color||'#b38963')&&inside(mid,face.points)),'Walk door finish '+id);
   // Metallic levers sit near the free tip, one on each face. Project
   // along the actual open leaf, so a reversed hinge moves both handles.
   const len=distance(a,tip),u=(a[0]-tip[0])/len,v=(a[1]-tip[1])/len;
   const levers=metal.filter(r=>r.every(([x,y,z])=>z>.95&&z<1.12&&distance([x,y],tip)<.23)&&distance(r[1],r[2])>.12);
   for(const sign of [-1,1]){
    const side=levers.filter(r=>r.every(([x,y])=>{
     const dx=x-tip[0],dy=y-tip[1],along=u*dx+v*dy,across=sign*(u*dy-v*dx);
     return along>.01&&along<.21&&across>.0225&&across<.085;
    }));
    check(side.length===Number(!!color),'Lever side '+id+'/'+sign);
   }
   N.handles+=levers.length;
   if(!color||!leaf)continue;
   N.finishes++;
   const draw=polygon,paint=[];
   polygon=(points,fill)=>paint.push(fill);
   solid(leaf,{cs:.8,sn:.6,p:(x,y,z)=>[x*.8-y*.6,x*.6+y*.8-z]},0);
   polygon=draw;
   const sides=scene.faces.filter(({points:p})=>p[0][2]!==p[2][2]&&p.every(([x,y])=>distanceToSegment(x,y,...a,...tip)<.032));
   check(paint.includes(color)&&sides.filter(s=>s.color===color).length>=4,'Door sides '+id);
   const insert=inserts[id];
   if(!insert)continue;
   const panes=paint.filter(c=>c===insert).length;
   check(panes>=(id==='5-d10'?10:id==='3-d3'?2:1)&&sides.filter(s=>s.color===insert).length===panes*2,'Door panels '+id);
  }
  check(N.finishes===(finishes[n]||[]).flatMap(([ids])=>ids).length,'Hidden photo door '+n);
  const origin=grid.nearby(liftLobby(f),.5)[0],tree=routeTree(grid.width,grid.free,[origin]);
  const index=p=>grid.index(...p),free=p=>!!grid.free[index(p)];
  function place(x,y,angle=0,third=false){
   level.value=n;
   player={scene,grid,x,y,angle,third,pitch:0,air:0,vz:0,vx:0,vy:0,phase:0,stride:0,crouch:0,crouched:false};
  }
  function walk(points){
   if(!free(points[0]))return false;
   place(...points[0]);
   for(const [x,y] of points.slice(1)){
    if(!reachable(x,y))return false;
    player.x=x;player.y=y;
   }
   return true;
  }
  function sample(a,b,pass){
   const steps=Math.ceil(distance(a,b)/.025);
   for(let j=0;j<=steps;j++)if(!pass(at(a,b,j/steps)))return false;
   return true;
  }
  // Window at the west stair. The thin grid extension on sheet 3 and
  // the long duplicate wall on sheets 4 and 5 are not building partitions.
  const west=new Map(),sheet=(x,y)=>drawingPixel(f,[x,y]);
  const facade={3:114,4:130,5:113}[n],partition={3:173,4:183,5:149}[n];
  const facadeEnd=raw.arch.lines[facade].slice(2,4);
  west.set(facade-1,[...raw.arch.lines[facade-1].slice(0,2),...sheet(381.5,1144.5)]);
  west.set(facade,[...sheet(396,1144.5),...facadeEnd]);
  if(n===3)west.set(174,[...sheet(396,1124),...sheet(396,1144)]);
  else west.set(partition,[...sheet(396,n===4?1125:1122),...raw.arch.lines[partition].slice(2,4)]);
  const wallsAt=(x,y)=>f.arch.lines.filter(([a,b,c,d,w])=>distanceToSegment(...sheet(x,y),a,b,c,d)<w/2);
  check(!wallsAt(130,1126).length&&wallsAt(130,1145).some(l=>l[5]==='window'),'Wall in front of window '+n);
  check(wallsAt(550,n===4?1125:1122).some(l=>l[5]==='wall')&&wallsAt(392,1144).length,'Missing stair return '+n);
  for(const [i,line] of f.arch.lines.entries()){
   const [x,y,u,v,w]=line,a=[x,y],b=[u,v],src=west.get(i)||raw.arch.lines[i]||line;
   check(distance(a,src)<=.181&&distance(b,src.slice(2))<=.181,'Unexpected seam '+n+'/'+i);
   check(ink(src,src.slice(2),w/2),'Drawing partition '+n+'/'+i);
   check(w>0&&sample(a,b,p=>!free(p)),'Walkable wall '+n+'/'+i);
   check(scene.walls[i]===line,'Camera wall '+n+'/'+i);
   N.lines++;
  }
  const spans=architecturalSegments(f);
  const length=lines=>lines.reduce((m,s)=>m+distance(s,s.slice(2)),0);
  check(Math.abs(length(f.arch.lines)-length(spans))<1e-6,'Missing or duplicated partition '+n);
  for(const [x,y,u,v,w,type] of spans){
   if(type==='window')N.glass++;
   const point=at([x,y],[u,v],.5);
   const material=type==='window'?palette.glass:type==='colored'?palette.tinted:type==='outer'?palette.outer:palette.wall;
   check(solids.some(s=>s.mat===material&&inside(point,s.corners)),'Model partition '+n+' '+x+','+y);
   check(scene.faces.some(face=>face.points.every(p=>p[2]===.1)&&inside(point,face.points)),'Walk partition '+n+' '+x+','+y);
  }
  // A glass survey line may straddle an opening. It must not fill it in.
  const glass=spans.filter(s=>s[5]==='window');
  N.surveyGlass=0;N.glassAtDoors=[];
  for(const [i,[x,y,u,v]] of (f.photoSurvey?.glass||[]).entries()){
   const glazed=p=>glass.some(([a,b,c,d])=>distanceToSegment(...p,a,b,c,d)<=.21);
   const opening=p=>f.visibleDoors.some(([a,,b])=>distanceToSegment(...p,...a,...b)<=.21);
   if(!sample([x,y],[u,v],glazed))N.glassAtDoors.push(i);
   check(sample([x,y],[u,v],p=>glazed(p)||opening(p)),'Unmapped glass '+n+'/'+i);
   N.surveyGlass++;
  }
  for(const ref of source.find(p=>p.n===5).arch.columns){
   // Allow three pixels between sheets, including asymmetric wall hatching.
   const found=f.arch.columns.filter(p=>distance(p,ref)<.05);
   check(found.length===1,'Column grid '+n+' at '+ref.slice(0,2).join(','));
  }
  for(const [i,[x,y,w,d]] of f.arch.columns.entries()){
   if(i>=raw.arch.columns.length){
    const ring=corners(x,y,0,-w/2,-d/2,w/2,d/2);
    check(ring.every((p,j)=>ink(p,ring[(j+1)%4],.015)),'Missing support on drawing '+n+'/'+i);
   }
   check(!free([x,y])&&solids.some(s=>s.mat===palette.column&&inside([x,y],s.corners)),'Column '+n);
   N.columns++;
  }
  const [l,t,r,b]=f.arch.lift.shaft;
  check(!free([(l+r)/2,(t+b)/2])&&origin.distance<.25,'Lift '+n);
  const lobby=liftLobby(f),entry=[lobby.x,lobby.y];
  place(...origin.p);check(nearLift(),'Lift unavailable in lobby '+n);
  for(let i=0;i<grid.free.length;i++){
   if(!grid.free[i])continue;
   const p=grid.point(i);
   if(distance(p,entry)>=1.45||!scene.walls.some(([x,y,u,v])=>crosses(p,entry,[x,y],[u,v])))continue;
   place(...p);if(nearLift())N.blockedLift++;
  }
  check(!N.blockedLift,'Lift through partition '+n);
  for(const [i,d] of f.arch.doors.entries()){
   const [a,pdf,c]=d,name=n+'-d'+i,shown=f.visibleDoors.includes(d),length=distance(a,c);
   const x=(c[0]-a[0])/length,y=(c[1]-a[1])/length;
   const exterior=outside[n].includes(i),tip=shown?openDoorTip(d):a;
   N.doors++;
   const [pa,pt,pc]=raw.arch.doors[i];
   if(name==='5-d39'){
    check(distance(a,pc)<1e-6&&distance(c,pa)<1e-6&&tip[1]>a[1]&&pt[1]>a[1],'505 door 40 must hinge on the right from the hall (6345)');
    check(distance(pdf,[pa[0]+pc[0]-pt[0],pt[1]])<1e-6,'505 door 40 mirrored tip');
   }else check(distance(a,pa)<1e-6&&distance(c,pc)<1e-6&&distance(pdf,pt)<1e-6,'Unexpected door change '+name);
   if(!ink(pa,pt,0)){
    N.offsetSymbols.push(i);
    check(ink(pa,pt,.12),'Drawing door '+name);
   }
   check(distance(a,pdf)>0&&length>.3&&length<1.5,'Opening width '+name);
   if(name==='5-d35')check(a[1]>c[1]&&tip[0]<a[0],'East-facing 512 doorway hinge or swing changed');
   if(!shown)N.hidden++;
   else{
    check(Math.abs(distance(a,tip)-length)<1e-6,'Wrong leaf length '+name);
    const center=at(a,tip,.5);
    if(!doors.some(s=>inside(center,s.corners)))N.modelMismatch=(N.modelMismatch||0)+1;
    check(tops.some(face=>inside(center,face.points)),'Walk leaf '+name);
    check(sample(a,tip,p=>!free(p)),'Walkable leaf '+name);
    if(exterior){
     N.outside++;
     check(distance(tip,c)<1e-6,'Door opens outside model '+name);
    }else{
     const side=p=>x*(p[1]-a[1])-y*(p[0]-a[0]);
     check(side(tip)*side(pdf)>0,'Reversed door '+name);
     check(!scene.walls.some(([x,y,u,v])=>crosses(at(a,tip,.20),tip,[x,y],[u,v])),'Door through wall '+name);
    }
    for(const other of f.visibleDoors){
     if(other===d)continue;
     const b=other[0],q=openDoorTip(other);
     check(!crosses(a,tip,b,q)&&distanceToSegment(...tip,...b,...q)>.045,'Leaf overlap '+name);
    }
    for(const sign of [-1,1])for(const back of [.3,.9,1.4,1.9]){
     const theta=Math.atan2(tip[1]-a[1],tip[0]-a[0])+sign*Math.PI/2;
     const pos=[center[0]+Math.cos(theta)*back,center[1]+Math.sin(theta)*back];
     if(!free(pos))continue;
     place(...pos,theta,true);showExplore();report.camera++;
     if(crosses(pos,[pose.x,pose.y],a,tip))report.clipped++;
    }
   }
   // A straight 80 cm crossing in 5 cm steps must work in both directions.
   let open=false,connected=false;
   for(let w=.05;w<length;w+=.025){
    const path=Array.from({length:17},(_,j)=>[a[0]+x*w-y*(j-8)*.05,a[1]+y*w+x*(j-8)*.05]);
    if(!walk(path)||!walk(path.reverse()))continue;
    open=true;connected=tree.previous[index(path[0])]>=0;
    if(connected)break;
   }
   check(open===!exterior,'Local crossing '+name);
   check(connected===(!exterior&&!isolated[n].includes(i)),'Lobby access '+name);
   if(open)N.open++;if(connected)N.connected++;
  }
  // Opposed leaves overlap at the meeting edge. Only the two outside
  // hinges have a jamb. The two central ends must stay walkable.
  const paired={3:[[10,40],[15,41],[16,42]],4:[[5,6],[15,17],[16,46],[23,47],[24,48]],5:[[9,42],[13,43],[14,44]]};
  N.doubleDoors=paired[n].length;
  check(f.arch.doors.filter(d=>doorPoses.get(d)?.paired).length===2*N.doubleDoors,'Unexpected door pairs '+n);
  for(const pair of paired[n])for(const i of pair){
   const peer=f.arch.doors[pair.find(k=>k!==i)];
   check(doorPoses.get(f.arch.doors[i])?.paired===peer,'Unlinked secondary leaf '+n+'/'+i);
   const [hinge,,edge]=f.arch.doors[i];
   const planPost=p=>solids.some(s=>s.mat===palette.jamb&&inside(p,s.corners));
   const walkPost=p=>scene.faces.some(s=>s.color==='#cfaf89'&&inside(p,s.points));
   check(planPost(hinge)&&walkPost(hinge),'Missing hinge post '+n+'/'+i);
   check(!planPost(edge)&&!walkPost(edge)&&free(edge),'Post in double doorway '+n+'/'+i);
  }
  for(const seat of seats().filter(s=>s.floor===n&&s.profile.chair)){
   const outline=chairOutline(seat.x,seat.y,seat.angle,seat.profile);
   const shape=stationMesh(seat).filter(s=>s.chairOf===seat.id);
   const overlaps=p=>overlapDepth(p,outline)>.001;
   const outside=p=>!inside(p,outline)&&outline.every((a,j)=>distanceToSegment(...p,...a,...outline[(j+1)%4])>.001);
   if(!shape.length||shape.some(m=>m.corners.some(outside)))N.chairMismatch=(N.chairMismatch||0)+1;
   check(!f.visibleDoors.some(d=>overlaps(doorClearance(d))||overlaps(beam(...d[0],...openDoorTip(d),.045,0,2,'door').corners)),'Chair at door '+seat.id);
   check(!f.arch.lines.some(([x,y,u,v,w])=>overlaps(beam(x,y,u,v,w,0,2,'wall').corners)),'Chair at wall '+seat.id);
   check(!f.arch.columns.some(([x,y,w,h])=>overlaps(corners(x,y,0,-w/2,-h/2,w/2,h/2))),'Chair at column '+seat.id);
   check(!seats().some(o=>o.floor===n&&deskFootprint(o).some(overlaps)),'Chair at table '+seat.id);
   N.chairs++;
  }
  check(!N.chairMismatch,'Chair bounds '+n);
  check(!N.modelMismatch,'Model leaves '+n);
  // A nearby cell between chairs may be isolated. A visit must start
  // on an accessible side of the desk, in the room whenever possible.
  N.furnitureStarts=0;
  for(const o of seats().filter(s=>s.floor===n)){
   const room=locationRoom(o),lift=liftLobby(f);
   const leg=floorRoute(f,lift,o,grid);
   check(!!leg===(room.id!=='3-r24'),'Route to furniture '+o.id);
   enterFloor(f,o);
   const p=[player.x,player.y],canExit=tree.previous[index(p)]>=0;
   check(free(p)&&distance(p,[o.x,o.y])<=1.151,'Spawn away from furniture '+o.id);
   check(canExit===!!leg,'Trapped behind furniture '+o.id);
   // The glass office at the top of 505 has no separate room number.
   if(grid.nearby(o,1.15).some(t=>containsRoomPoint(room,t.p))){
    check(containsRoomPoint(room,p),'Spawn in another room '+o.id);
    if(leg)check(containsRoomPoint(room,leg.points.at(-1)),'Route ends outside assigned room '+o.id);
   }
   N.furnitureStarts++;
  }
  // Photograph-backed entrances, approached from the hall. The sign of
  // the offset is relative to each door's hinge-to-latch axis.
  const entries={3:[[4,1,306],[7,-1,303],[8,-1,304],[36,-1,313],[38,1,311],[39,1,312]],
   4:[],5:[[2,1,503],[4,-1,500],[5,-1,513],[6,-1,505],[35,-1,511],[37,-1,509],[38,1,510]]};
  const hint=()=>stairHint.hidden?'':stairHint.textContent;
  N.entryHints=0;N.roomHints=0;N.hiddenEntries=0;
  for(const [i,side,number] of entries[n]){
   const [a,,b]=f.arch.doors[i],mid=at(a,b,.5),dx=(b[0]-a[0])/distance(a,b),dy=(b[1]-a[1])/distance(a,b);
   const p=[mid[0]-side*dy*.65,mid[1]+side*dx*.65],angle=Math.atan2(mid[1]-p[1],mid[0]-p[0]);
   check(free(p)&&doorReferences[n+'-d'+i],'Entry approach '+n+'/'+i);
   for(const third of [false,true]){
    place(...p,angle,third);showExplore();
    check(hint().includes(number)&&(number!==511||hint().includes(512)),'Entry hint '+n+'/'+i);
    player.angle+=Math.PI;showExplore();
    check(!hint().includes(number),'Entry behind camera '+n+'/'+i);
   }
   place(...p,angle);showExplore();const title=hint();
   for(let j=0;j<grid.free.length;j++){
    if(!grid.free[j])continue;
    const q=grid.point(j);
    if(distance(q,mid)>2)continue;
    const wall=scene.walls.some(([x,y,u,v])=>crosses(q,mid,[x,y],[u,v]));
    const other=f.visibleDoors.some(([u,,v])=>u!==a&&crosses(q,mid,u,v));
    if(!wall&&!other)continue;
    const seen=walkLocation({scene,grid,x:q[0],y:q[1],angle:Math.atan2(mid[1]-q[1],mid[0]-q[0])});
    check(seen!==title,'Door sign past partition or another entrance '+n+'/'+i);
    N.hiddenEntries++;
   }
   N.entryHints++;
  }
  // Unlabelled revision area by 415 and the space below 513.
  if(n===4||n===5){
   const [x,y]=n===4?[27.7,19]:[32,12];
   place(x,y);showExplore();
   check(free([x,y])&&!hint(),'Room number in unlabelled area '+n);
  }
  for(const room of roomSites.filter(o=>o.floor===n)){
   const choices=grid.nearby(room,3),spawn=choices.find(o=>grid.wide[o.i])||choices[0];
   place(...spawn.p);showExplore();
   const hall=[315,323,324,426,427,428,429,524,525,526,527].includes(Number(room.label));
   if(hall)check(!/\d{3}/.test(hint()),'Number in hall '+room.id);
   else{
    check(hint().includes(room.label),'Room hint '+room.id);
    if(room.id==='3-r17')check(hint().includes('стекл'),'Glass 313');
    if(room.id==='3-r24')check(hint().includes('углов'),'Corner 313');
    if(room.id==='5-r23')check(hint().includes(511),'Sign 511');
    N.roomHints++;
   }
   // A footprint at head height cannot sit between the player and camera.
   if(['3-r5','3-r26','5-r25'].includes(room.id)){
    const tall=scene.groups.flatMap(g=>g.parts.map(m=>m.panels[0].points)).filter(r=>r[0][2]>=1.5);
    for(let i=0;i<16;i++){
     place(...spawn.p,i*Math.PI/8,true);showExplore();
     const camera=[pose.x,pose.y];
     check(!tall.some(r=>inside(camera,r)||r.some((a,j)=>crosses(spawn.p,camera,a,r[(j+1)%4]))),'Camera through cabinet '+room.id+'/'+i);
    }
   }
   check(containsRoomPoint(room,[room.x,room.y]),'Label outside contour '+room.id);
   const leg=floorRoute(f,liftLobby(f),room,grid);
   check(!!leg===(room.id!=='3-r24'),'Unexpected room access '+room.id);
   if(!leg)continue;
   for(let i=1;i<leg.points.length;i++){
    const a=leg.points[i-1],b=leg.points[i];
    check(sample(a,b,free)&&grid.clearLine(index(a),index(b),grid.free),'Unwalkable route '+room.id);
   }
   N.rooms++;
  }
  for(const [i,stairs] of f.arch.stairs.entries()){
   const [a,b,c,d,north,south,dir]=stairs;
   for(const sign of [-1,1]){
    const goal=n+sign,valid=floors.has(goal),name=n+'/'+i+'/'+goal;
    const y=dir===sign?(b+north)/2:(south+d)/2;
    // A lateral step on a flight must not take the camera into a side wall.
    if(valid)for(const edge of dir===sign?[b,north]:[south,d]){
     const x=(a+c)/2,sy=Math.sign(edge-y);
     place(x,y);
     while(Math.abs(player.y-edge)>.02&&reachable(x,player.y+.02*sy))player.y+=.02*sy;
     check(Math.abs(player.y-edge)>.10,'Stair edge '+name+' '+edge);
    }
    place(stairLanding(stairs).x,y,dir>0?0:Math.PI);
    held.add('KeyW');lastTick=1;
    let switched=false,returned=false,wrongHint=false;
    for(let step=0;step<145;step++){
     stepExplore(lastTick+32);cancelAnimationFrame(freeFrame);freeFrame=0;
     const f2=player.scene.floor,lane=stairAt(f2,player.x,player.y);
     if(f2!==f)switched=true;
     if(switched&&!lane){returned=true;break}
     if(valid&&lane&&(stairHint.hidden||!stairHint.textContent.includes('на '+goal+' этаж')))wrongHint=true;
    }
    held.clear();
    check(valid?returned&&player.scene.floor.n===goal:!switched,'Stair transition '+name);
    check(!wrongHint,'Stair hint '+name);
    if(valid)report.stairs++;
   }
  }
 }
 check(report.floors.map(f=>f.surveyGlass).join('/')==='35/0/11','Missing glass surveys');
 check(report.floors.reduce((n,f)=>n+f.furnitureStarts,0)===123,'Incomplete furniture starts');
 check(report.clipped===0,'Third-person camera through leaves');
 check(report.stairs===8&&report.camera>700,'Missing movement cases');
 check(report.floors.map(f=>[f.lines,f.columns,f.doors,f.hidden,f.chairs,f.rooms].join('/')).join(' ')==='279/41/43/7/59/26 293/41/49/4/0/30 274/41/45/6/44/27','Geometry coverage');
 // A low foreground desk hides the shoes, never the head. Moving the
 // same desk behind or beside the player must restore the whole figure.
 player={x:0,y:0,angle:0,height:0,crouch:0,air:0,phase:0,stride:0,scene:{groups:[]}};
 const focal=screen.height*.7,back=2.5;
 const project=([x,y,z])=>[screen.width/2+focal*y/(back+x),screen.height*.22+focal*(2.15-z)/(back+x)];
 const opaque=p=>view.getImageData(...project(p).map(Math.round),1,1).data[3]>200;
 for(const [x,y,hidden] of [[-.85,0,[-1,1]],[.85,0,[]],[-.85,1.4,[]],[-.85,.65,[1]]]){
  const points=corners(x,y,0,-.35,-.65,.35,.65).map(p=>[...p,.75]);
  player.scene.groups=[{x,y,parts:[{panels:[{points}]}]}];
  view.clearRect(0,0,screen.width,screen.height);
  drawWalker(project,focal,back);
  check(opaque([0,0,1.6])&&opaque([0,0,1.2]),'Desk hid upper body');
  for(const side of [-1,1])check(opaque([0,side*.105,.095])!==hidden.includes(side),'Shoe occlusion '+x+'/'+y);
 }
 renderWalk=render;player=null;tour.close();
 check(!doorObstructions().length,'Object blocking an original opening');
 // A trial resize clones the profile. The preview and model still belong to the same station.
 const original=siteById.get('500-Ф12'),trial={...original,profile:{...original.profile}};
 check(JSON.stringify(stationFootprint(original))===JSON.stringify(stationFootprint(trial)),'Trial chair moved without its desk');
 const before=state.mode,drawPolygon=polygon,polygons=[];
 state.mode='plan';polygon=p=>polygons.push(p);
 collectDeskSurface(original,{p:(x,y)=>[x,y]});
 polygon=drawPolygon;state.mode=before;
 const outline=stationFootprint(original).at(-1);
 check(polygons.some(r=>JSON.stringify(r)===JSON.stringify(outline)),'Chair is selectable but not drawn on plan');
 for(const f of plans)for(const g of plans){
  if(g===f)continue;
  const dest=roomSites.find(o=>o.floor===g.n&&o.id!=='3-r24');
  routeMode(true);transport.value='lift';
  originSelect.value='lift:'+f.n;originSelect.onchange();
  destinationSelect.value=dest.id;destinationSelect.onchange();
  check(routeLegs.length===2&&!routeLegs[0].length&&routeLegs[1].length>0,'Lift departure '+f.n+'-'+g.n);
  check(!walkButton.disabled,'Lift transfer disabled '+f.n+'-'+g.n);
  if(!walkButton.disabled){
   walkButton.click();cancelAnimationFrame(walkFrame);
   walkTick(previousTime+16);cancelAnimationFrame(walkFrame);
   check(tour.open&&walkInfo.textContent.includes('Переход на '+g.n+' этаж'),'Lift animation');
   elapsed=2.41;walkTick(previousTime+16);cancelAnimationFrame(walkFrame);
   check(walkInfo.textContent.includes('Этаж '+g.n),'Arrival animation');
   tour.close();
  }
  report.transfers++;
 }
 routeMode(false);
 const chair=siteById.get('302-Ф05');
 const moved=[chair.room,chair.id,26.45,6.07,0];
 applyLayout({rows:[moved]});
 const saved=siteById.get(chair.id);
 check(saved.x===moved[2]&&saved.y===moved[3]&&saved.angle===moved[4],'Saved position was overwritten');
 check(doorObstructions().some(hit=>hit.i===5&&hit.o===saved),'Moved chair blocking a doorway not reported');
 moveDesk(saved,26.45,5.68);
 check(saved.y<5.8&&!doorObstructions().some(hit=>hit.o===saved),'Unable to clear a legacy doorway obstruction');
 const nearColumn=siteById.get('500-Ф12');
 check(!canDropDesk(nearColumn,34.19,4.10,deskObstacles(nearColumn)),'Chair can be dragged through a column');
 return report;
}

const exe=require('./browser-path.cjs');
const src=fs.readFileSync('office-map.html','utf8');
const anchor='new ResizeObserver(draw).observe(canvas);update();';
const guard='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:">';
const probe=`(async()=>{try{
 document.title='TEST_'+encodeURIComponent(JSON.stringify(await (${checks.toString()})()));
}catch(e){document.title='TEST_'+encodeURIComponent(JSON.stringify({errors:[e.stack]}))}})();`;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-geometry-'));
try{
 const file=path.join(dir,'test.html');
 fs.writeFileSync(file,src.replace('<head>','<head>'+guard).replace(anchor,()=>anchor+probe));
 const run=spawnSync(exe,['--headless=new','--disable-background-networking','--disable-gpu','--no-first-run','--no-default-browser-check',
  '--user-data-dir='+path.join(dir,'profile'),'--dump-dom',pathToFileURL(file).href],{encoding:'utf8',timeout:60000,maxBuffer:16*1024*1024});
 if(run.error)throw run.error;
 const result=run.stdout.match(/<title>TEST_([^<]+)<\/title>/)?.[1];
 if(!result)throw Error('Browser did not complete geometry checks, exit '+run.status);
 const report=JSON.parse(decodeURIComponent(result));console.dir(report,{depth:4});
 if(report.errors.length)process.exitCode=1;
}finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:180})}
