const transport=el('.route-transport'),walkButton=el('.route-walk');
const tour=el('.walk-dialog'),screen=el('.walk-screen'),view=screen.getContext('2d');
const pauseWalk=el('.walk-pause'),walkInfo=el('.walk-info'),walkProgress=el('.walk-progress');
transport.onchange=refreshRoute;

function stairLanding([x,y,u,v,,,direction]){
  return {x:direction<0?u+.4:x-.4,y:(y+v)/2};
}
function measureLeg(leg){
  const distances=[0];
  for(let i=1;i<leg.points.length;i++){
    const [x,y]=leg.points[i-1],[u,v]=leg.points[i];
    distances.push(distances.at(-1)+Math.hypot(u-x,v-y));
  }
  return {...leg,distances,length:distances.at(-1)};
}
function planJourney(first,last,from,to){
  function section(f,start,end){
    const leg=floorRoute(f,start,end,routeGrid(f));
    return leg&&measureLeg(leg);
  }
  if(first===last){
    const direct=section(first,from,to);
    return direct?[direct]:[];
  }
  const connections=transport.value==='lift'
    ? [[liftLobby(first),liftLobby(last)]]
    : first.arch.stairs.map((flight,i)=>[stairLanding(flight),stairLanding(last.arch.stairs[i])]);
  let best=[],shortest=Infinity;
  for(const [entry,exit] of connections){
    const a=section(first,from,entry),b=section(last,exit,to);
    if(a&&b&&a.length+b.length<shortest){best=[a,b];shortest=a.length+b.length}
  }
  return best;
}

// Subdivide long walls so depth sorting also works around corridor turns.
const startColor='#00965f',goalColor='#e24b16';
function architecturalSegments(f){
  const segments=[];
  for(const [x,y,u,v,w,kind] of f.arch.lines){
    const dx=u-x,dy=v-y,len=Math.hypot(dx,dy);
    const spans=[];
    if(len>.03&&kind!=='window')for(const [ax,ay,bx,by] of f.photoSurvey?.glass||[]){
      const dist=(px,py)=>Math.abs((px-x)*dy-(py-y)*dx)/len;
      if(dist(ax,ay)>.21||dist(bx,by)>.21)continue;
      const along=(px,py)=>((px-x)*dx+(py-y)*dy)/(len*len);
      const a=along(ax,ay),b=along(bx,by),lo=Math.max(0,Math.min(a,b)),hi=Math.min(1,Math.max(a,b));
      if((hi-lo)*len>.09)spans.push([lo,hi]);
    }
    const cuts=[...new Set([0,1,...spans.flat()])].sort((a,b)=>a-b);
    for(let i=1;i<cuts.length;i++){
      const lo=cuts[i-1],hi=cuts[i],mid=(lo+hi)/2;
      segments.push([x+dx*lo,y+dy*lo,x+dx*hi,y+dy*hi,w,spans.some(([a,b])=>a<=mid&&mid<=b)?'window':kind]);
    }

  }
  return segments;
}
function openDoorTip(door){return doorPoses.get(door).tip}
function doorZones(door){return doorPoses.get(door).zones}
function doorJambs(door){return doorPoses.get(door).jambs}
function placeDoorLeaves(f){
  // The drawing supplies the hinge, opening width and swing side. A door
  // onto an unmodelled exterior stays shut. Keep the PDF symbols intact.
  const leaves=f.visibleDoors.map(door=>{
    const [a,tip,b]=door,dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
    const x=(a[0]+b[0])/2,y=(a[1]+b[1])/2;
    const exterior=[-1,1].some(k=>!inside([x-k*.5*dy/len,y+k*.5*dx/len],f.boundary));
    const side=Math.sign(dx*(tip[1]-a[1])-dy*(tip[0]-a[0]))||1;
    const angle=Math.atan2(dy,dx);
    const pass=corners(x,y,angle*180/Math.PI,-.1,-.45,.1,.45);
    // Opposed leaves overlap slightly at their meeting edge on the plan.
    // The jambs are at the two hinges, with no post across the passage.
    const paired=f.visibleDoors.find(([p,,q])=>
      (p[0]-q[0])*dx+(p[1]-q[1])*dy>0&&
      distanceToSegment(...q,...a,...b)<.002&&distanceToSegment(...b,...p,...q)<.002);
    const jambs=paired?[a]:[a,b];
    function swing(degrees){
      const r=angle+side*degrees*Math.PI/180;
      const tip=degrees?[a[0]+len*Math.cos(r),a[1]+len*Math.sin(r)]:b;
      const leaf=corners(...a,r*180/Math.PI,-.012,-.0225,len+.012,.0225);
      doorPoses.set(door,{tip,jambs,paired,zones:[doorClearance(door),leaf]});
      return corners(...a,r*180/Math.PI,-.025,-.035,len+.025,.035);
    }
    return {a,len,pass,swing,exterior,leaf:swing(exterior?0:90)};
  });
  // At a tight junction open as far as possible without touching a
  // neighbouring leaf or blocking the centre of the adjacent passage.
  for(const d of leaves){
    if(d.exterior)continue;
    const near=leaves.filter(o=>o!==d&&Math.hypot(o.a[0]-d.a[0],o.a[1]-d.a[1])<d.len+o.len+.5);
    for(let degrees=85;degrees>=45;degrees-=5){
      if(!near.some(o=>overlapDepth(d.leaf,o.leaf)||overlapDepth(d.leaf,o.pass)))break;
      d.leaf=d.swing(degrees);
    }
  }
}
function walkScene(f){
  const faces=[];
  function side(a,b,base,top,color){
    const count=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/1.1);
    const at=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
    for(let i=0;i<count;i++){
      const p=at(i/count),q=at((i+1)/count);
      faces.push({points:[[...p,base],[...q,base],[...q,top],[...p,top]],color});
    }
  }
  function box(ring,base,top,color,lid,panels){
    ring.forEach((p,i)=>{
      const q=ring[(i+1)%ring.length];
      if(panels&&i%2)doorFace([[...p,base],[...q,base],[...q,top],[...p,top]],panels,color,
        (points,color)=>faces.push({points,color}));
      else side(p,q,base,top,color);
    });
    faces.push({points:ring.map(p=>[...p,top]),color:lid});
  }
  // Match the wall thickness used by collision detection. Overlap the
  // ends slightly at joins, retaining the actual opening between jambs.
  function partition(a,b,width,base,top,color,panels){
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(!len)return;
    const dx=(b[0]-a[0])*.012/len,dy=(b[1]-a[1])*.012/len;
    const ring=beam(a[0]-dx,a[1]-dy,b[0]+dx,b[1]+dy,width,base,top-base,'wall').corners;
    box(ring,base,top,color,color,panels);
    if(base>0)faces.push({points:ring.map(p=>[...p,base]).reverse(),color});
  }
  for(const [x,y,u,v,w,kind] of architecturalSegments(f)){
    const color=kind==='window'?'#9cc9e1':Math.abs(u-x)>Math.abs(v-y)?'#e0e6ea':'#c3d0db';
    const a=[x,y],b=[u,v],width=Math.max(.035,w);
    partition(a,b,width+.006,0,.1,'#667b8d');if(kind==='window'){
      partition(a,b,width,.1,.84,'#c7d4da');partition(a,b,.055,.84,2.39,color);
      partition(a,b,width,2.39,2.85,'#d7e1e6');
      for(const z of [.84,2.34])partition(a,b,width+.012,z,z+.055,'#f0f6ff');
    }else partition(a,b,width,.1,2.85,color);
  }
  for(const [x,y,w,d] of f.arch.columns)box(corners(x,y,0,-w/2,-d/2,w/2,d/2),0,2.85,'#98adbd','#cddbe3');
  for(const door of f.visibleDoors){
    const [a,,b]=door,finish=doorFinishes.get(door),mat=finish&&palette[finish.material];
    const frame=mat?.[1]||'#6e543d';
    partition(a,openDoorTip(door),.045,.02,2.035,mat?.[2]||'#b38963',finish?.panels);
    partition(a,b,.12,2.12,2.85,'#c3d0db');partition(a,b,.14,2.06,2.12,frame);
    for(const [x,y] of doorJambs(door))box(corners(x,y,0,-.035,-.035,.035,.035),0,2.06,frame,mat?.[0]||'#cfaf89');
  }
  const [x,y,u,v]=f.arch.lift.shaft,[lo,hi]=f.arch.lift.entry,mid=(lo+hi)/2;
  box([[x,y],[u,y],[u,v],[x,v]],0,2.85,'#788fa1','#aabcca');
  partition([lo,y-.035],[mid-.012,y-.035],.04,.02,2.12,'#b3c9d0');
  partition([mid+.012,y-.035],[hi,y-.035],.04,.02,2.12,'#9fb7c1');
  partition([lo-.055,y-.055],[hi+.055,y-.055],.06,2.12,2.20,'#566c76');
  for(const a of [lo,hi])box(corners(a,y-.055,0,-.035,-.03,.035,.03),0,2.12,'#566c76','#738c97');
  for(const [a,b,c,d,upper,lower,dir] of f.arch.stairs){
    for(const sign of [1,-1]){
      if(!floors.has(f.n+sign))continue;
      const north=(dir>0)===(sign>0),y0=north?b:lower,y1=north?upper:d;
      for(let i=0;i<10;i++){
        const l=a+(c-a)*i/10,r=a+(c-a)*(i+1)/10;
        const z=sign*(dir>0?i+.5:9.5-i)*.16;
        box([[l,y0],[r,y0],[r,y1],[l,y1]],z-.17,z,'#758b9c','#cad6de');
      }
    }
  }
  // Keep furniture in compact batches. Only project nearby visible parts.
  const groups=[];
  function addGroup(x,y,mesh,seat){
    const color=seat&&(seat.id===routeDesk?goalColor:seat.id===routeStart?.id?startColor:null);
    const parts=mesh.map(m=>{
      const top=m.z+m.h,ring=m.corners;
      const tint=color&&Math.abs(top-seat.profile.height)<.001?color:null;
      const bottom=ring.map(([x,y])=>[x,y,m.z]),lid=ring.map(([x,y])=>[x,y,top]);
      const panels=[{points:lid,color:tint||m.mat[0]}];
      for(let i=0;i<4;i++){
        const j=(i+1)%4;
        panels.push({points:[bottom[i],bottom[j],lid[j],lid[i]],color:tint||m.mat[1+i%2]});
      }
      const material=[palette.oak513,palette.pale513,palette.walnut].includes(m.mat)&&!tint?3:
        m.mat===palette.display513?5:m.mat===palette.mesh513?6:m.mat===palette.steel513?7:0;
      return {panels,material,size:Math.max(m.h,...[0,1].map(i=>Math.hypot(ring[i][0]-ring[i+1][0],ring[i][1]-ring[i+1][1])))};
    });
    const group={x,y,parts};groups.push(group);return group;
  }
  // Visual hardware only. Measure from the free end back towards the hinge.
  for(const door of f.visibleDoors)if(doorFinishes.has(door)){
    const [x,y]=openDoorTip(door),[a,b]=door[0],angle=Math.atan2(b-y,a-x);
    const c=Math.cos(angle),s=Math.sin(angle),turn=angle*180/Math.PI;
    for(const side of [-1,1]){
      const mesh=[];
      centredBox(mesh,x+.05*c-side*.04*s,y+.05*s+side*.04*c,.045,.036,1,.056,turn,'steel513');
      centredBox(mesh,x+.112*c-side*.067*s,y+.112*s+side*.067*c,.154,.026,1.012,.032,turn,'steel513');
      addGroup(x,y,mesh).handle={dx:(a-x)/2,dy:(b-y)/2,side};
    }
  }
  if(f.n===5)for(const m of [...furniture513.filter(s=>!s.furnitureId),...blockMesh()])addGroup(m.x,m.y,[m]);
  for(const o of planFurniture(f))addGroup(o.x,o.y,o.solids);
  for(const o of floorPrinters())if(o.floor===f.n)addGroup(o.x,o.y,printerMesh(o));
  for(const seat of seats())if(seat.floor===f.n)addGroup(seat.x,seat.y,stationMesh(seat),seat);
  for(const o of furnitureObjects.values())if(o.floor===f.n&&!removedFurniture.has(o.id))addGroup(o.x,o.y,o.solids);
  return {floor:f,faces,groups,walls:f.arch.lines,depths:new Float32Array(128)};
}
function positionAlong(leg,distance){
  const {points,distances}=leg;
  if(distance<=0)return points[0];
  if(distance>=leg.length)return points.at(-1);
  const i=distances.findIndex(d=>d>=distance);
  const t=(distance-distances[i-1])/(distances[i]-distances[i-1]);
  return points[i-1].map((value,j)=>value+(points[i][j]-value)*t);
}
function guidedView(leg,distance){
  const [x,y]=positionAlong(leg,distance);
  const ahead=positionAlong(leg,distance+1.35),behind=positionAlong(leg,distance-.35);
  const target=siteById.get(routeDesk);
  const turn=target.kind!=='room'&&leg.floor===target.floor?clamp(1-(leg.length-distance)/1.35,0,1):0;
  const direction=Math.atan2(ahead[1]-behind[1],ahead[0]-behind[0]);
  const delta=Math.atan2(target.y-y,target.x-x)-direction;
  const angle=direction+Math.atan2(Math.sin(delta),Math.cos(delta))*turn*turn*(3-2*turn);
  const eye=1.55+.025*Math.sin(distance*9);
  return {x,y,angle,eye,pitch:.16*(1-turn)+turn*Math.atan2(eye-(target.profile?.height??1.4),Math.hypot(target.x-x,target.y-y))};
}
function paintPerspective(scene,pose,focal,context,w,h){
  if(preferences.simple)return false;
  try{
    if(renderer===undefined)renderer=createWorld();
    if(!renderer)return false;
    const density=Math.min(context.canvas.width/w,1920/w,1440/h);
    renderer.drawScene(scene,pose,focal*density,Math.round(w*density),Math.round(h*density));
    context.drawImage(world,0,0,w,h);
    return true;
  }catch(error){
    renderer?.release();renderer=null;world.hidden=true;
    console.warn('Резервная отрисовка',error);return false;
  }
}
function renderWalk(leg,distance,scene,pose=guidedView(leg,distance)){
  const {faces,groups,walls,depths}=scene;
  const w=screen.width,h=screen.height,focal=leg?Math.min(w*.71,h*1.18):Math.min(w*.86,h*.92);
  if(leg){
    scene.trail=leg;
    if(paintPerspective(scene,pose,focal,view,w,h))return;
  }
  const {x,y,angle,eye,pitch}=pose;
  const c=Math.cos(angle),s=Math.sin(angle);
  const cameraPoint=([a,b,z])=>[(b-y)*c-(a-x)*s,(a-x)*c+(b-y)*s,eye-z];
  const cosPitch=Math.cos(pitch),sinPitch=Math.sin(pitch);
  const project=([right,depth,down])=>{
    const z=Math.max(.04,depth*cosPitch+down*sinPitch);
    return [w/2+right*focal/z,h/2+(down*cosPitch-depth*sinPitch)*focal/z];
  };
  view.fillStyle='#edf4fa';view.fillRect(0,0,w,h);
  const floorTone=view.createLinearGradient(0,h*.2,0,h);
  floorTone.addColorStop(0,'#a6b9c8');floorTone.addColorStop(1,'#576e80');
  view.fillStyle=floorTone;view.fillRect(0,h/2-focal*Math.tan(pitch),w,h+focal*Math.tan(pitch));
  // Project a metre grid on the floor, using the same camera as the furniture.
  view.beginPath();
  for(let k=-10;k<=10;k++){
    for(const axis of [0,1]){
      const u=Math.floor(axis?y:x)+k;
      const a=cameraPoint(axis?[x-12,u,0]:[u,y-12,0]);
      const b=cameraPoint(axis?[x+12,u,0]:[u,y+12,0]);
      if(a[1]<.1&&b[1]<.1)continue;
      if(a[1]<.1||b[1]<.1){
        const near=a[1]<.1?a:b,far=near===a?b:a;
        near[0]+=(far[0]-near[0])*(.1-near[1])/(far[1]-near[1]);near[1]=.1;
      }
      view.moveTo(...project(a));view.lineTo(...project(b));
    }
  }
  view.strokeStyle='#dceaf324';view.lineWidth=1;view.stroke();
  const visible=[];
  const inView=(a,b,r)=>{
    const dx=a-x,dy=b-y,depth=dx*c+dy*s;
    return depth>=-r&&depth<24+r&&Math.abs(dy*c-dx*s)<Math.max(0,depth)*w/(2*focal)+r*2;
  };
  // Conservative horizontal depth mask. Leave partial bins open at doorways.
  depths.fill(Infinity);
  const scale=depths.length*focal/w;
  for(const [a,b,u,v] of walls){
    const d1=(a-x)*c+(b-y)*s,d2=(u-x)*c+(v-y)*s;
    if(Math.min(d1,d2)<.04||Math.min(d1,d2)>18)continue;
    const l=depths.length/2+((b-y)*c-(a-x)*s)*scale/d1;
    const r=depths.length/2+((v-y)*c-(u-x)*s)*scale/d2;
    const stop=Math.min(depths.length,Math.floor(Math.max(l,r)));
    for(let i=Math.max(0,Math.ceil(Math.min(l,r)));i<stop;i++)depths[i]=Math.min(depths[i],Math.max(d1,d2));
  }
  function hidden(a,b,r){
    const depth=(a-x)*c+(b-y)*s;
    if(depth<=r)return false;
    const side=(b-y)*c-(a-x)*s;
    const mid=depths.length/2+side*scale/depth;
    const span=scale*r*(1+Math.abs(side)/depth)/(depth-r);
    const stop=Math.min(depths.length,Math.ceil(mid+span));
    for(let i=Math.max(0,Math.floor(mid-span));i<stop;i++)if(depths[i]>=depth-r)return false;
    return true;
  }
  function projectFace(face,structure=false,bias=0){
    const [a,b]=face.points[0];
    if(!structure&&(!inView(a,b,1.6)||hidden(a,b,1.6)))return;
    const vertices=face.points.map(cameraPoint),clipped=[];
    for(let i=0;i<vertices.length;i++){
      const a=vertices[i],b=vertices[(i+1)%vertices.length];
      const da=a[1]*cosPitch+a[2]*sinPitch,db=b[1]*cosPitch+b[2]*sinPitch;
      if(da>=.045)clipped.push(a);
      if((da>=.045)!==(db>=.045)){
        const t=(.045-da)/(db-da);
        clipped.push(a.map((v,j)=>v+(b[j]-v)*t));
      }
    }
    if(clipped.length<3)return;
    const poly=clipped.map(project);
    if(poly.every(p=>p[0]<0)||poly.every(p=>p[0]>w)||poly.every(p=>p[1]<0)||poly.every(p=>p[1]>h))return;
    visible.push({structure,poly,color:face.color,depth:clipped.reduce((sum,p)=>sum+p[1],0)/clipped.length-bias});
  }
  for(const face of faces)projectFace(face,true);
  for(const group of groups){
    if(!inView(group.x,group.y,2)||hidden(group.x,group.y,2))continue;
    const dist=Math.hypot(group.x-x,group.y-y);
    // Canvas sorts by face centres. Hide the far lever and keep the near
    // one in front of the centre of its leaf even from an oblique angle.
    let bias=0;
    if(group.handle){
      const {dx,dy,side}=group.handle;
      if(side*(dx*(y-group.y)-dy*(x-group.x))<0)continue;
      bias=Math.max(0,-dx*c-dy*s);
    }
    for(const {panels,size} of group.parts){
      if(size<dist*.014)continue;
      for(const face of panels){
        const [a,b]=face.points;
        if(face!==panels[0]&&(b[0]-a[0])*(y-a[1])>(b[1]-a[1])*(x-a[0]))continue;
        projectFace(face,false,bias);
      }
    }
  }
  visible.sort((a,b)=>b.depth-a.depth);
  // Paint the trail on the floor first so walls and furniture occlude it.
  for(let d=distance+.5;leg&&d<Math.min(leg.length,distance+5);d+=.38){
    const p=cameraPoint([...positionAlong(leg,d),.035]);
    if(p[1]<.15)continue;
    view.beginPath();view.arc(...project(p),focal*.055/p[1],0,Math.PI*2);
    view.fillStyle='#35ecff';view.fill();view.strokeStyle='#1267a9';view.stroke();
  }
  for(const {poly,color,depth,structure} of visible){
    view.beginPath();poly.forEach(p=>view.lineTo(...p));view.closePath();
    view.fillStyle=color;view.fill();
    if(structure){view.strokeStyle=color;view.lineWidth=1;view.stroke()}
    else if(depth<6){view.strokeStyle='#30485e22';view.lineWidth=.75;view.stroke()}
  }

  if(pose.showEmployee)drawWalker(pt=>project(cameraPoint(pt)),focal,pose.back);
}
let walkFrame=0,paused=false,elapsed=0,previousTime=0,walkScenes=[];
function walkTick(now){
  walkFrame=0;
  if(!tour.open||paused||!routeLegs.length||!walkScenes.length)return;
  elapsed+=Math.min((now-previousTime)/1000,.1);previousTime=now;
  const first=routeLegs[0],second=routeLegs[1],speed=1.35;
  const firstTime=first.length/speed,transfer=second?2.4:0;
  const total=firstTime+transfer+(second?.length||0)/speed;
  const crossing=second&&elapsed>=firstTime&&elapsed<firstTime+transfer;
  const index=second&&elapsed>=firstTime+transfer?1:0,leg=routeLegs[index];
  const distance=Math.min(leg.length,(elapsed-(index?firstTime+transfer:0))*speed);
  walkProgress.value=total?Math.min(1,elapsed/total):1;
  if(crossing){
    view.fillStyle='#102c43';view.fillRect(0,0,screen.width,screen.height);
    view.fillStyle='#fff';view.font='bold 44px sans-serif';view.textAlign='center';
    view.fillText((transport.value==='lift'?'Лифт':'Лестница')+' · '+first.floor+' → '+second.floor,screen.width/2,screen.height/2);
    walkInfo.textContent='Переход на '+second.floor+' этаж';
  }else{
    renderWalk(leg,distance,walkScenes[index]);
    const left=Math.ceil(leg.length-distance+(index?0:second?.length||0));
    const info='Этаж '+leg.floor+' · '+(elapsed>=total?'Вы у цели · ':'Осталось ≈ '+left+' м · ')+routeName(siteById.get(routeDesk));
    if(walkInfo.textContent!==info)walkInfo.textContent=info;
  }
  if(elapsed>=total){pauseWalk.disabled=true;return}
  walkFrame=requestAnimationFrame(walkTick);
}
walkButton.onclick=()=>{
  if(!routeLegs.length||tour.open)return;
  releaseWalk();
  screen.width=Math.min(1280,Math.max(640,Math.round(innerWidth*.92*Math.min(devicePixelRatio,2))));
  screen.height=Math.round(screen.width*9/16);
  walkScenes=routeLegs.map(leg=>walkScene(floors.get(leg.floor)));
  paused=false;elapsed=0;walkProgress.value=0;pauseWalk.disabled=false;pauseWalk.textContent='Пауза';
  tour.showModal();previousTime=performance.now();walkFrame=requestAnimationFrame(walkTick);
};
pauseWalk.onclick=()=>{
  paused=!paused;pauseWalk.textContent=paused?'Продолжить':'Пауза';
  cancelAnimationFrame(walkFrame);walkFrame=0;
  if(!paused){previousTime=performance.now();walkFrame=requestAnimationFrame(walkTick)}
};
const walkExit=el('.walk-exit');
walkExit.onclick=()=>tour.close();
// Dialog close events are queued. Dispose of the old session before a
// rapid reopen, and never let a late event clear the new scene.
tour.onclose=()=>{if(!tour.open)releaseWalk()};
function releaseWalk(){
  if(!player&&!walkScenes.length&&!tour.classList.contains('exploring'))return;
  cancelAnimationFrame(walkFrame);walkFrame=0;walkScenes=[];
  if(locked())document.exitPointerLock();
  if(walkGuide.open)walkGuide.close();
  walkExit.textContent='Вернуться к карте';
  screen.setAttribute('aria-label','Вид по ходу маршрута');
  stairHint.hidden=transit.hidden=liftMenu.hidden=true;liftUse.hidden=false;
  renderer?.release();world.hidden=true;
  stopControls();player=null;tour.classList.remove('exploring');
  tour.setAttribute('aria-label','Проход от первого лица');
}
const explore=action('Прогулка',()=>{if(smallScreen.matches)compact();startExplore()},'explore nav-command');
explore.append(dom('span','Бета','walk-beta'));
explore.title='Демонстрационная прогулка по офису. Для поиска пути используйте «Маршрут».';
explore.setAttribute('aria-label','Прогулка по офису · бета');
const walkBar=dom('div',null,'walk-bar'),level=dom('select'),cameraButton=action('',switchCamera);
level.setAttribute('aria-label','Этаж прогулки');
for(const f of plans)level.add(new Option(f.n+' этаж',f.n));
const faceButton=action('Лицом',()=>{
  player.facing=!player.facing;showExplore();
});
walkBar.append(dom('span','Бета','walk-beta'),level,cameraButton,faceButton);

const pad=dom('div',null,'walk-pad'),knob=dom('span');
pad.append(knob);
const help=dom('div',null,'walk-help');
const walkGuide=dom('dialog',null,'walk-guide'),walkActions=dom('div',null,'walk-actions');
const controlsButton=action('Управление',showWalkGuide,'walk-guide-button');
controlsButton.setAttribute('aria-haspopup','dialog');
controlsButton.setAttribute('aria-keyshortcuts','F1');
walkExit.before(walkActions);
walkActions.append(controlsButton,walkExit);
walkGuide.setAttribute('aria-label','Управление прогулкой');
const walkKeys=dom('dl');
function describeWalk(touch){
  walkKeys.replaceChildren();
  for(const [label,detail] of [
    ['Идти',touch?'Тяните круг слева. Отпустите, чтобы остановиться.':'Нажимайте WASD (ЦФЫВ).'],
    ['Осмотреться',touch?'Проведите пальцем по сцене.':'Тяните мышью с зажатой левой кнопкой или нажимайте стрелки.'],
    [touch?'Бег':'Действия',touch?'Чтобы вернуться к шагу, нажмите «Бег» ещё раз.':'Удерживайте Shift для бега. Пробел — прыжок, C — присесть или встать.'],
    ['Камера',(touch?'Кнопка вида рядом с этажом меняет камеру.':'V меняет камеру.')+' В тесном месте временно включается вид от первого лица.'],
    ['Этаж',touch?'Выберите этаж вверху или нажмите «Лифт» у дверей лифта.':'Выберите этаж вверху или нажмите E у лифта.'],
    ['Выйти',touch?'Нажмите «К карте».':'Нажмите «К карте» или Esc. В меню лифта Esc отменяет выбор.']
  ])walkKeys.append(dom('dt',label),dom('dd',detail));
}
walkKeys.tabIndex=0;
const walkFooter=dom('div'),resumeWalk=action('Продолжить',closeWalkGuide,'walk-resume');
const mouseLook=action('Обзор без удержания мыши',()=>{closeWalkGuide();lockLook()},'walk-lock');
walkFooter.append(mouseLook,resumeWalk);
walkGuide.append(dom('h3','Управление прогулкой'),walkKeys,walkFooter);
root.append(walkGuide);
walkGuide.oncancel=e=>{e.preventDefault();closeWalkGuide()};
walkGuide.onkeydown=e=>{if(e.key==='F1'){e.preventDefault();if(!e.repeat)closeWalkGuide()}};
function closeWalkGuide(){
  walkGuide.close();
  if(tour.open&&player)(liftMenu.hidden?screen:liftMenu.firstElementChild).focus();
}
function showWalkGuide(){
  if(!player||walkGuide.open)return;
  if(locked())document.exitPointerLock();
  stopControls();
  describeWalk(matchMedia('(pointer:coarse)').matches);
  mouseLook.hidden=!screen.requestPointerLock||!matchMedia('(any-pointer:fine)').matches||!liftMenu.hidden;
  walkGuide.showModal();walkKeys.scrollTop=0;
}
function showWalkHint(){
  help.hidden=false;
  help.textContent=locked()?'Двигайте мышью для обзора · Esc — освободить курсор':
    matchMedia('(pointer:coarse)').matches?
    'Тяните круг, чтобы идти. Проведите по сцене для обзора.':
    'WASD — идти · Тяните мышью для обзора · F1 — управление · Esc — к карте';
}
const posture=dom('div',null,'walk-posture');
const squat=action('Присесть',toggleCrouch),runButton=action('Бег',()=>{
  player.running=!player.running;
  if(player.running)player.crouched=false;
  syncPosture();wake();
});
function toggleCrouch(){
  player.crouched=!player.crouched;
  if(player.crouched)player.running=false;
  syncPosture();wake();
}
function syncPosture(){
  squat.textContent=player.crouched?'Встать':'Присесть';
  runButton.setAttribute('aria-pressed',String(player.running));
}
const jumpButton=dom('button','Прыжок');
jumpButton.type='button';
jumpButton.style.touchAction='none';
function startJump(source){
  if(!player||!liftMenu.hidden)return;
  held.add(source);
  if(!player.air)player.jumpQueued=true;
  wake();
}
jumpButton.onpointerdown=e=>{
  if(e.button!==0)return;
  e.preventDefault();jumpButton.setPointerCapture(e.pointerId);startJump('TouchJump');
};
jumpButton.onlostpointercapture=()=>held.delete('TouchJump');
jumpButton.onclick=e=>{if(!e.detail&&player){player.jumpQueued=true;wake()}};
posture.append(runButton,jumpButton,squat);
tour.append(walkBar,pad,help,posture);
let player=null,look=null,stick=null,freeFrame=0,lastTick=0;
const held=new Set();
function stairAt(f,x,y){
  for(const [i,t] of f.arch.stairs.entries()){
    const [a,b,c,d,upper,lower,dir]=t;
    // Flights bypass the flat floor grid. Keep lateral clearance from the
    // side walls and the gap between the two flights here as well.
    const edge=.14;
    if(x<a-(dir>0?edge:0)||x>c+(dir<0?edge:0)||y<b+edge||y>d-edge)continue;
    const sign=y<=upper-edge?dir:y>=lower+edge?-dir:0;
    if(!sign||!floors.has(f.n+sign))return null;
    return {i,t,sign,progress:clamp(dir>0?(x-a)/(c-a):(c-x)/(c-a),0,1)};
  }
  return null;
}
function reachable(x,y){
  const f=player.scene.floor;
  const from=stairAt(f,player.x,player.y),to=stairAt(f,x,y);
  if(from||to){
    if(from&&to)return from.i===to.i&&from.sign===to.sign;
    const lane=from||to,[a,b,c,d,upper,lower,dir]=lane.t;
    const outsideX=from?x:player.x,outsideY=from?y:player.y;
    if((dir>0?outsideX>=a:outsideX<=c)||lane.progress>.15)return false;
    if((dir===lane.sign)?outsideY<b||outsideY>upper:outsideY<lower||outsideY>d)return false;
    if(to)return true;
    const idx=player.grid.index(x,y);
    return idx>=0&&!!player.grid.free[idx];
  }
  const grid=player.grid,i=grid.index(x,y);
  return i>=0&&grid.free[i]&&grid.clearLine(grid.index(player.x,player.y),i,grid.free);
}
