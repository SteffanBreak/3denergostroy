function roomShell(cam){
  const mesh=[],outline=survey.boundary;
  for(let i=0;i<outline.length;i++){
    const a=outline[i],b=outline[(i+1)%outline.length],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
    const near=(dy*cam.sn-dx*cam.cs)/len>.16;
    const h=near?.24:2.48;
    const facade=i>=1&&i<=5,entrance=i===outline.length-1;
    const breaks=[0,1];
    const ordinates=facade?survey.windows.flat():entrance?[5.933,6.77]:[];
    for(const yy of ordinates){const t=(yy-a[1])/dy;if(t>0&&t<1)breaks.push(t)}
    breaks.sort((a,b)=>a-b);
    for(let j=1;j<breaks.length;j++){
      const t0=breaks[j-1],t1=breaks[j],ym=a[1]+dy*(t0+t1)/2;
      if(entrance&&ym>5.93&&ym<6.77)continue;
      const window=facade&&survey.windows.some(([v,w])=>ym>=v&&ym<=w);
      const sections=Math.ceil((t1-t0)*len/.52);
      for(let k=0;k<sections;k++){
        const lo=t0+(t1-t0)*k/sections,hi=t0+(t1-t0)*(k+1)/sections;
        const seg=(w,z,hh,m)=>lineBox(mesh,a[0]+lo*dx,a[1]+lo*dy,a[0]+hi*dx,a[1]+hi*dy,w,z,hh,m);
        if(window&&!near){
          seg(.16,0,.82,'trim513');seg(.21,.80,.065,'pale513');
          seg(.055,.855,1.46,'pane513');seg(.08,1.46,.043,'trim513');seg(.080,1.91,.41,'blind513');
          seg(.18,2.32,.16,'trim513');
        }else{
          seg(.15,0,h,'trim513');
          if(!near){seg(.162,.05,.055,'pale513');if(!facade)seg(.164,.81,.205,'closet513')}
        }
      }
      if(window&&!near){
        for(const t of [t0,t1])centredBox(mesh,a[0]+t*dx,a[1]+t*dy,.035,.07,.85,1.47,0,'trim513');
      }
    }
  }
  const door=floors.get(5).arch.doors[5],a=door[0],b=openDoorTip(door),c=door[2];
  lineBox(mesh,...a,...b,.065,.015,cam.sn<-.25?.88:2.02,'oak513');
  for(const pt of [a,c])centredBox(mesh,...pt,.069,.09,0,cam.sn<-.25?.96:2.08,0,'oak513');
  return mesh;
}
function floorFinish(f,cam,z){
  const p=cam.p,outline=survey.boundary;
  ctx.save();polygon(outline.map(v=>p(...v,z+.025)),'#c6d5de');ctx.clip();
  const finishes=['#cbd9e2','#c6d4de','#d1dce4','#c4d2dd','#cbd7df','#c7d6e0'];
  for(let row=0;row<32;row++){
    const y=5.30+row*.19,shift=(row%3)*.53;
    for(let j=-1;j<6;j++){
      const x=30.2+shift+j*1.57;
      polygon([[x,y],[x+1.57,y],[x+1.57,y+.19],[x,y+.19]].map(v=>p(...v,z+.025)),finishes[(row*7+j+7)%finishes.length],'#8fa4b455',.45);
    }
  }
  for(const site of seats().filter(belongsToSurvey)){
    const [x,y]=p(site.x+.06,site.y+.07,z+.026);ctx.beginPath();ctx.ellipse(x,y,site.profile.width*.527*cam.k,site.profile.depth*.365*cam.k,-.12,0,Math.PI*2);ctx.fillStyle='#51483e23';ctx.fill();
  }
  ctx.restore();
}
// The desk top occludes floor equipment wherever their screen projections overlap.
function paintSolids(solids,cam,z){
  const depth=s=>(s.x*cam.sn+s.y*cam.cs)*cam.rise+(s.z+s.h*.5)*cam.tilt;
  const order=s=>{
    const own=depth(s);if(!s.deck)return own;
    const top=depth(s.deck);return s.below?Math.min(own,top-.001):Math.max(own,top+.001);
  };
  const w=canvas.clientWidth,h=canvas.clientHeight,visible=[];
  for(const s of solids){
    if(!furnitureVisible(s))continue;
    const [x,y]=cam.p(s.x,s.y,z+s.z+s.h*.5);
    const radius=cam.k*((s.radius??=Math.hypot(s.corners[0][0]-s.x,s.corners[0][1]-s.y))+s.h*.5);
    if(x+radius< -renderMargin||x-radius>w+renderMargin||y+radius< -renderMargin||y-radius>h+renderMargin)continue;
    s.sortKey=order(s);visible.push(s);
  }
  visible.sort((a,b)=>a.sortKey-b.sortKey||depth(a)-depth(b));
  for(const s of visible)solid(s,cam,z);
}
function registerFurniture(id,floor,label,x,y,solids){
  if(!solids.length)return;
  const o={id,kind:'furniture',floor,label,x,y,solids};
  furnitureObjects.set(id,o);siteById.set(id,o);
  for(const s of solids)s.furnitureId=id;
}
function makeRoomFixture([type,x,y,w,angle,color]){
  const mesh=[];
    const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    const box=(u,v,b,d,z,h,mat)=>centredBox(mesh,x+c*u-s*v,y+s*u+c*v,b,d,z,h,angle,mat);
    if(type==='board'){
      box(0,0,w,.04,1.03,.76,'steel513');box(0,-.023,w-.036,.008,1.05,.72,'trim513');
      return mesh;
    }
    if(type==='meeting'){
      box(0,0,w,.71,.72,.05,color||'walnut');
      for(const sign of [-1,1])box(sign*(w/2-.065),0,.045,.62,0,.72,color||'walnut');
      return mesh;
    }
    if(type==='visitor'){
      box(0,0,.43,.42,.42,.065,'mesh513');box(0,.195,.43,.05,.47,.38,'graphite');
      for(const u of [-.17,.17])for(const v of [-.15,.15])box(u,v,.035,.035,0,.42,'steel513');
      return mesh;
    }
    if(type==='cabinet'){
      box(0,0,w,.43,.02,1.83,'closet513');
      for(const u of [-w/4,w/4])box(u,-.225,w/2-.018,.024,.06,1.75,'pale513');
      return mesh;
    }
    if(type==='shelf'){
      for(const u of [-w/2+.025,w/2-.025])box(u,0,.05,.39,0,1.89,'oak513');
      for(let row=0;row<5;row++)box(0,0,w,.39,row*.46,.045,'oak513');
      return mesh;
    }
    const rows=type==='low'?2:4,h=rows*.405+.06;
    box(0,.15,w,.045,.08,h,'closet513');
    for(const u of [-w/2+.025,w/2-.025])box(u,0,.05,.34,.055,h,'pale513');
    const colors={red:'redFile',green:'greenFile',blue:'blueFile',dark:'graphite'};
    for(let row=0;row<rows;row++){
      const z=.09+row*.405;box(0,0,w,.34,z,.04,'pale513');
      const mat=colors[color]||['blueFile','greenFile','redFile','blueFile'][row];
      for(let j=0;j<Math.floor((w-.15)/.26);j++){
        const u=-w/2+.15+j*.26;box(u,0,.225,.235,z+.04,.29,mat);
        box(u,-.121,.125,.008,z+.15,.091,'pale513');
      }
    }
    box(0,0,w,.34,h+.045,.05,'pale513');
  return mesh;
}
function roomFixtures(zone){
  const labels={board:'Доска',meeting:'Стол',visitor:'Стул',cabinet:'Шкаф',shelf:'Стеллаж',low:'Тумба'};
  return zone.fixtures.flatMap((fixture,i)=>{
    const [type,x,y]=fixture,mesh=makeRoomFixture(fixture);
    registerFurniture('fixture-'+zone.floor+'-'+zone.key+'-'+i,zone.floor,labels[type]||'Стеллаж',x,y,mesh);
    return mesh;
  });
}
function nearRoomEdge(x,y,ring){
  let best=Infinity,edge=null;
  for(let i=0;i<ring.length;i++){
    const [ax,ay]=ring[i],[bx,by]=ring[(i+1)%ring.length],dx=bx-ax,dy=by-ay;
    const len=Math.hypot(dx,dy);if(!len)continue;
    const t=clamp(((x-ax)*dx+(y-ay)*dy)/(len*len),0,1);
    const gap=Math.hypot(x-ax-t*dx,y-ay-t*dy);
    if(gap<best){best=gap;edge=[dx/len,dy/len]}
  }
  return {gap:best,edge};
}
function drawPhotoRoom(cam){
  const zone=photoZones.get(state.zone),ring=zone.boundary;
  const p=cam.p,upper=ring.map(v=>p(...v,0)),base=ring.map(v=>p(...v,-.14));
  polygon(base,'#9caa9e');for(let i=0;i<ring.length;i++){const j=(i+1)%ring.length;polygon([upper[i],upper[j],base[j],base[i]],'#a0aa9e')}
  const tiled=zone.finish==='tile';
  ctx.save();polygon(upper,tiled?'#d6e2eb':'#cbd9e3');ctx.clip();
  const xs=ring.map(v=>v[0]),ys=ring.map(v=>v[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  if(tiled){
    for(let y=y0;y<y1;y+=.60)stroke(p(x0,y),p(x1,y),'#b3c5d2',.65);
    for(let x=x0;x<x1;x+=.60)stroke(p(x,y0),p(x,y1),'#b3c5d2',.65);
  }else for(let j=0;y0+j*.24<y1;j++){
    const y=y0+j*.24;stroke(p(x0,y),p(x1,y),'#b3c5d2',.65);
    for(let x=x0+(j%3)*.59;x<x1;x+=1.78)stroke(p(x,y),p(x,y+.24),'#b3c5d2',.65);
  }
  ctx.restore();
  if(!zone.shell)zone.shell=geometry.get(zone.floor).solids.flatMap(s=>{
    const {gap,edge}=nearRoomEdge(s.x,s.y,ring);
    return (gap<.30||inside([s.x,s.y],ring))?[{s,front:gap<.32?edge:null}]:[];
  });
  const solids=[];
  for(const {s,front} of zone.shell){
    if(front&&front[1]*cam.sn-front[0]*cam.cs>.14){
      if(s.z<.21)solids.push({...s,h:Math.min(s.h,.21-s.z)});
    }else solids.push(s);
  }
  solids.push(...photoFurniture.get(zone.key));
  for(const seat of seats())if(seat!==previewedDesk()&&zoneFor(seat)===zone)solids.push(...stationMesh(seat));
  for(const o of floorPrinters())if(zoneFor(o)===zone)solids.push(...printerMesh(o));
  paintSolids(solids,cam,0);
  surveyMarks(cam,true);
}
function drawRoom(cam){
  const p=cam.p,boundary=survey.boundary,top=boundary.map(pt=>p(...pt,0)),low=boundary.map(pt=>p(...pt,-.15));
  ctx.save();ctx.shadowBlur=13;ctx.shadowOffsetY=7;ctx.shadowColor='#29473c45';polygon(low,'#96a397');ctx.restore();
  for(let i=0;i<low.length;i++){const j=(i+1)%low.length;polygon([low[i],low[j],top[j],top[i]],'#9ba495')}
  floorFinish(floors.get(5),cam,0);
  const solids=[...roomShell(cam),...furniture513,...blockMesh(),...floorPrinters().filter(belongsToSurvey).flatMap(printerMesh),...seats().filter(s=>s!==previewedDesk()&&belongsToSurvey(s)).flatMap(stationMesh)];
  paintSolids(solids,cam,0);
  surveyMarks(cam,true);
}
function collectDeskSurface(o,cam){
  const plan=state.mode==='plan';
  const outline=tableOutline(o.x,o.y,o.angle,o.profile);
  const top=outline.map(pt=>cam.p(...pt,plan?0:o.profile.height));
  const bottom=outline.map(pt=>cam.p(...pt,0));
  const chair=chairOutline(o.x,o.y,o.angle,o.profile,o.id).map(pt=>cam.p(...pt,plan?0:.49));
  const polys=[top];
  const extension=extensionOutline(o.x,o.y,o.angle,o.profile);
  if(extension){
    const face=extension.map(pt=>cam.p(...pt,plan?0:o.profile.height));
    polys.push(face);
    if(plan||o.id===state.selection)polygon(face,plan?'#33857862':null,'#1c6154',1.6);
  }
  if(o.profile.chair){
    polys.push(chair);
    if(editing&&(cam.k>=18||o.id===state.selection))reserveHandle(chair);
    if(plan){
      polygon(chair,'#48636f36','#456476',1);
      stroke(chair[2],chair[3],'#324f62',1.8);
      if(editing)chairFaces.push({o:deskChair(o),points:chair});
    }
  }
  if(!plan){
    for(let i=0;i<4;i++){const j=(i+1)%4;polys.push([bottom[i],bottom[j],top[j],top[i]])}
  }
  const printers=[];
  for(const d of o.profile.devices.filter(d=>d.type==='printer')){
    const [w,h]=footprint(d);
    const ring=corners(o.x,o.y,o.angle,d.u-w/2,d.v-h/2,d.u+w/2,d.v+h/2);
    const top=ring.map(p=>cam.p(...p,plan?0:o.profile.height+.18));
    const base=ring.map(p=>cam.p(...p,plan?0:o.profile.height));
    const faces=[top];
    if(!plan)for(let i=0;i<4;i++){
      const j=(i+1)%4;faces.push([top[i],top[j],base[j],base[i]]);
    }
    printers.push({id:d.id,faces});
    if(editing&&(cam.k>=18||o.id===state.selection))reserveHandle(top);
  }
  deskSurfaces.push({o,polys,printers});
  if(plan||o.id===state.selection)polygon(top,plan?'#33857862':null,'#1c6154',1.6);
}
function mapName(name,maxWidth){
  const chars=Array.from(name);
  if(ctx.measureText(name).width<=maxWidth)return name;
  let text='';
  for(const c of chars){if(ctx.measureText(text+c+'…').width>maxWidth)break;text+=c}
  return text+'…';
}
const surveyPalette={
  checked:{mark:'✓',color:'#087354',label:'Проверено'},
  issue:{mark:'!',color:'#a33d0c',label:'Расхождения'},
  pending:{mark:'?',color:'#465d77',label:'Не проверено'}
};
function showSurveySpots(){
  return state.surveyProgress&&!routing&&(state.mode==='room'||state.mode==='survey'||state.zoom>=1.8);
}
function floorSurvey(n){
  const byRoom=new Map();
  for(const o of [...seats(),...floorPrinters()]){
    if(o.floor!==n)continue;
    const room=locationRoom(o);if(!room)continue;
    const count=byRoom.get(room.id)||{checked:0,issue:0,pending:0,total:0};
    count[surveyStatus(o)]++;count.total++;byRoom.set(room.id,count);
  }
  return byRoom;
}
function surveyMarks(cam,roomView){
  const selected=siteById.get(state.selection);
  const visible=seats().filter(s=>s!==previewedDesk()&&(state.mode==='survey'?zoneFor(s)?.key===state.zone:roomView?belongsToSurvey(s):s.floor===state.floor));
  visible.sort((a,b)=>(a.x-b.x)*cam.sn+(a.y-b.y)*cam.cs);
  for(const item of visible){
    const o=siteById.get(item.id),seat=o.kind==='seat',active=o===selected;
    const progress=showSurveySpots()?surveyPalette[surveyStatus(o)]:null;
    const showSeat=progress||routing&&(pickingStart||pickingEnd)||(roomView?state.rooms:state.desks||editing||active);
    const devices=seat?o.profile.devices:[];
    const computers=seat&&state.computers&&(o.profile.computerNumber||devices.some(d=>['tower','laptop'].includes(d.type))||hosts.some(h=>h.seat===o.id));
    const count=seat&&state.equipment?devices.filter(d=>!['tower','laptop'].includes(d.type)).length:0;
    const inventory=[state.people&&o.profile.employee?mapName(o.profile.employee,100):'',computers?mapName(o.profile.computerNumber||devices.find(d=>['tower','laptop'].includes(d.type))?.number||'ПК',96):'',count?'Обор. '+count:'',state.incomplete&&devices.some(d=>missing(d,d.type))?'! Заполнить':''].filter(Boolean).join(' · ');
    if(seat&&(state.mode!=='plan'||state.rooms||showSeat||inventory))collectDeskSurface(o,cam);
    if(routing&&routeLegs.length&&seat&&!showSeat&&!inventory)continue;
    if(cleanView)continue;
    if(!(seat?showSeat||inventory||(!roomView&&state.rooms)||active:state.marks))continue;
    let [x,y]=cam.p(o.x,o.y,state.mode==='plan'?0:seat?o.profile.height+.54:.34);
    if(active){
      if(y<5&&seat&&state.mode!=='plan')[x,y]=cam.p(o.x,o.y,o.profile.height);
    }else if(x<8||y<5||x>canvas.clientWidth-8||y>canvas.clientHeight-5)continue;
    if(!progress&&!roomView&&!editing&&!active&&!routing&&!state.desks&&!inventory&&(state.zoom<1.8||seat)){
      if(state.mode==='plan'){
        ctx.fillStyle='#205d52';ctx.fillRect(x-2.5,y-2.5,5,5);
      }
      if(state.mode==='plan')hits.push({x,y,w:7,h:7,o});
      continue;
    }
    // Distant labels can cover the neighbouring desk. Keep the surfaces clickable.
    if(routing&&seat&&!roomView&&state.zoom<1.65&&!inventory)continue;
    if(editing&&!roomView&&!active&&!inventory&&!progress&&!state.desks&&cam.k<18)continue;
    if(routing&&seat&&(o.id===routeStart?.id||o.id===routeDesk))continue;
    const yy=roomView?(seat?y-14:y+11):y;
    ctx.font='600 12px "Segoe UI",Arial';
    const name=customName(o),caption=inventory|| (name?mapName(name,active?126:82):seat?(state.mode==='survey'&&photoZones.get(state.zone).roomIds.length>1?item.id:item.id.slice(-2)):item.id.split('-')[1]);
    const text=progress?progress.mark+' '+caption:caption;
    const tone=progress?.color||(state.incomplete&&text.includes('! Заполнить')?'#995000':'');
    sceneLabels.push({o,x,y,dy:yy-y,text:name&&!inventory&&!progress?name:text,tone});
  }
}

const geometry=new Map(plans.map(f=>[f.n,prepare(f)]));
const chairFaces=[],fixtureFaces=[];
function chairUnder(x,y){
  if(!editing||!state.floor)return null;
  return chairFaces.findLast(f=>inside([x,y],f.points))?.o;
}
function deskChair(seat){
  const id='chair:'+seat.id;
  const [a,,b]=chairOutline(seat.x,seat.y,seat.angle,seat.profile,seat.id);
  const o={id,chairOf:seat.id,kind:'furniture',label:'Кресло у стола '+seat.id,floor:seat.floor,x:(a[0]+b[0])/2,y:(a[1]+b[1])/2};
  siteById.set(id,o);return o;
}
function solid(s,cam,z){
  const owner=editing&&state.floor&&(s.chairOf?siteById.get('chair:'+s.chairOf)||deskChair(siteById.get(s.chairOf)):furnitureObjects.get(s.furnitureId));
  const chair=owner&&(owner.chairOf||owner.label==='Стул');
  const cs=s.corners,p=cam.p,top=cs.map(([x,y])=>p(x,y,z+s.z+s.h)),low=cs.map(([x,y])=>p(x,y,z+s.z));
  for(let i=0;i<4;i++){
    const j=(i+1)%4,dx=cs[j][0]-cs[i][0],dy=cs[j][1]-cs[i][1];
    if(dy*cam.sn-dx*cam.cs<=0)continue;
    const face=[low[i],low[j],top[j],top[i]],color=Math.abs(dx)>Math.abs(dy)?s.mat[2]:s.mat[1];
    if(owner)(chair?chairFaces:fixtureFaces).push({o:owner,points:face});
    if(s.doorFinish?.panels&&i%2)doorFace(face,s.doorFinish.panels,color,polygon);
    else polygon(face,color);
  }
  polygon(top,s.mat[0]);
  if(owner)(chair?chairFaces:fixtureFaces).push({o:owner,points:top});
}
function model(f,cam,z){
  const p=cam.p,g=geometry.get(f.n);slab(f,cam,z);
  ctx.save();polygon(f.boundary.map(([x,y])=>p(x,y,z)),null);ctx.clip();
  for(const o of f.targets){const wet=o.kind==='room'&&wetRooms.get(o.label);
    if(wet)polygon(wet.ring.map(v=>p(...v,z+.012)),'#9ccfd0','#598a91',.8)}
  for(const [a,b] of g.shadows)stroke(p(a[0]+.14,a[1]+.19,z),p(b[0]+.14,b[1]+.19,z),'#40594c26',Math.max(1,cam.k*.32));
  for(const door of f.visibleDoors){
    const [hinge,,closed]=door,tip=openDoorTip(door);
    if(tip===closed)continue;
    const radius=Math.hypot(closed[0]-hinge[0],closed[1]-hinge[1]);
    const start=Math.atan2(closed[1]-hinge[1],closed[0]-hinge[0]),end=Math.atan2(tip[1]-hinge[1],tip[0]-hinge[0]);
    const sweep=Math.atan2(Math.sin(end-start),Math.cos(end-start));
    let prev=p(...closed,z+.035);
    for(let j=1;j<=5;j++){
      const a=start+sweep*j/5,cur=p(hinge[0]+radius*Math.cos(a),hinge[1]+radius*Math.sin(a),z+.035);
      stroke(prev,cur,'#83542a91',.8);prev=cur;
    }
  }
  if(f.n===5)floorFinish(f,cam,z);
  const [x,y,u,v]=f.arch.lift.shaft;
  polygon([[x,y],[u,y],[u,v],[x,v]].map(pt=>p(...pt,z-.34)),'#50676c');
  ctx.restore();
  paintSolids([...g.solids,...floorFurniture.get(f.n),...planFurniture(f).flatMap(o=>o.solids),...(f.n===5?blockMesh():[]),...floorPrinters().filter(o=>o.floor===f.n).flatMap(printerMesh),...seats().filter(s=>s!==previewedDesk()&&s.floor===f.n).flatMap(stationMesh)],cam,z);
}

function paintPlan(f,cam){
  const im=pictures.get(f.n),[l,t,r,b]=f.bounds,tl=cam.p(l,t),br=cam.p(r,b);
  ctx.fillStyle='#fff';ctx.fillRect(tl[0],tl[1],br[0]-tl[0],br[1]-tl[1]);
  if(im?.naturalWidth)ctx.drawImage(im,tl[0],tl[1],br[0]-tl[0],br[1]-tl[1]);
  if(state.compare){
    for(const [x,y,u,v,w,k] of f.arch.lines)stroke(cam.p(x,y),cam.p(u,v),k==='window'?'#2379b5b0':'#197f739d',Math.max(1,cam.k*w));
    for(const [a,b] of f.visibleDoors)stroke(cam.p(...a),cam.p(...b),'#cb7022e6',Math.max(2,cam.k*.065));
    const lift=f.arch.lift,[x,y,u,v]=lift.shaft,[left,right]=lift.entry,[cx,cy,cu,cv]=lift.car;
    const hull=[[left,y],[x,y],[x,v],[u,v],[u,y],[right,y]];
    for(let i=1;i<hull.length;i++)stroke(cam.p(...hull[i-1]),cam.p(...hull[i]),'#356f77c0',Math.max(2,cam.k*.15));
    polygon([[cx,cy],[cu,cy],[cu,cv],[cx,cv]].map(pt=>cam.p(...pt)),'#608b971b','#547f83',1.1);
    stroke(cam.p(left,y+.16),cam.p(right,y+.16),'#4d9bb0',2);
    for(const [x,y,w,d] of f.arch.columns)polygon([[x-w/2,y-d/2],[x+w/2,y-d/2],[x+w/2,y+d/2],[x-w/2,y+d/2]].map(pt=>cam.p(...pt)),'#3f817c99');
  }
}
// Only painted captions get hit areas. Protect paths and patch cables with
// short screen-space boxes so a diagonal line leaves space on both sides.
let sceneLabels=null;
const sceneBlocks=[];
// On tablets, opening a card covers part of the map without resizing the canvas.
new ResizeObserver(draw).observe(el('.inspector'));
function reserveHandle([a,,b]){
  sceneBlocks.push({x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,w:6,h:6});
}
function reserveLine([x,y],[u,v]){
  const n=Math.max(1,Math.ceil(Math.hypot(u-x,v-y)/16)),dx=(u-x)/n,dy=(v-y)/n;
  const w=Math.abs(dx)+10,h=Math.abs(dy)+10;
  for(let i=.5;i<n;i++)sceneBlocks.push({x:x+i*dx,y:y+i*dy,w,h});
}
// Dense drawings can exhaust all nearby positions. For essential captions
// only, look for the closest horizontal gap at an obstacle edge.
function freeCaption(cx,cy,w,h,boxes,width,height){
  const left=w/2+3,right=width-left,top=h/2+3,bottom=height-top;
  const rows=[clamp(cy,top,bottom),top,bottom];
  for(const b of boxes)rows.push(b.y-(b.h+h)/2-5,b.y+(b.h+h)/2+5);
  const sorted=boxes.slice().sort((a,b)=>(a.x-a.w/2)-(b.x-b.w/2));
  let best=null,distance=Infinity;
  for(const y of rows){
    if(y<top||y>bottom||Math.abs(y-cy)>=distance)continue;
    let start=left;
    const gap=end=>{
      if(start>end)return;
      const x=clamp(cx,start,end),d=Math.hypot(x-cx,y-cy);
      if(d<distance){best={x,y};distance=d}
    };
    for(const b of sorted){
      if(Math.abs(y-b.y)>=(b.h+h)/2+4)continue;
      const span=(b.w+w)/2+4;
      gap(Math.min(right,b.x-span));
      start=Math.max(start,b.x+span);if(start>right)break;
    }
    gap(right);
  }
  return best;
}
function drawSceneLabels(cam){
  const selected=selectedObject(),width=canvas.clientWidth,height=canvas.clientHeight;
  const bounds=canvas.getBoundingClientRect(),boxes=hits.filter(h=>h.marker).concat(sceneBlocks);
  const controls=[...stage.querySelectorAll('.tools,.modes,.details-toggle,.quick')];
  // The closed route button can float over the canvas. The open form has its own row or column.
  if(!routing||root.dataset.design==='liquid')controls.push(el('.route-bar'));
  if(root.classList.contains('compact'))controls.push(nav);
  if(smallScreen.matches&&!phoneScreen.matches&&!root.classList.contains('folded'))controls.push(el('.inspector'));
  for(const item of controls){
    const r=item.getBoundingClientRect();
    if(r.width&&r.height&&r.right>bounds.left&&r.bottom>bounds.top&&r.left<bounds.right&&r.top<bounds.bottom)
      boxes.push({x:r.left+r.width/2-bounds.left,y:r.top+r.height/2-bounds.top,w:r.width,h:r.height});
  }
  // Prefer the nearest free position. At room scale leave the actual
  // centres of desks and doors clear as well as the network markers.
  const targets=hits.filter(h=>!h.marker&&h.o?.kind!=='seat');
  for(const {o,polys:[p]} of deskSurfaces)targets.push({o,x:(p[0][0]+p[2][0])/2,y:(p[0][1]+p[2][1])/2});
  if(editing)for(const a of sceneLabels)if(a.o?.kind==='furniture')targets.push(a);
  const rank=a=>a.route?10:a.o&&a.o===selected?9:a.floor?8:a.o.kind==='lift'?7:a.active?6:a.tone?5:
    a.o.kind==='room'&&state.zoom<1.8?4:a.size?3:a.o.kind==='room'?2:isStand(a.o)||a.o.kind==='furniture'?0:1;
  sceneLabels.sort((a,b)=>rank(b)-rank(a));
  const placed=[],blue='#185ac6';
  ctx.save();ctx.font='600 12px "Segoe UI",Arial';
  for(const a of sceneLabels){
    const {o,floor,size=0}=a,active=o&&o===selected||a.active,seat=o?.kind==='seat',room=o?.kind==='room';
    const required=a.route||active||floor||o?.kind==='lift'||a.tone&&(state.mode==='room'||state.mode==='survey');
    if(a.x<0||a.x>width||a.y<0||a.y>height)continue;
    const label=a.short&&active&&(width<560||state.zoom<1.8||ctx.measureText(a.text).width>180)?a.short:a.text;
    const text=mapName(label,Math.max(30,Math.min(active?264:150,width-24)));
    const w=Math.max(26,Math.ceil(ctx.measureText(text).width)+12),h=a.route?22:seat||size?19:21;
    const gap=w/2+size+8,dy=size+16;
    const positions=size?[[0,-dy],[0,dy],[gap,0],[-gap,0]]:[[a.dx||0,a.dy||0]];
    if(room)positions.push([0,-7],[0,7],[-9,0],[9,0]);
    if(room&&state.floor&&cam.k>=13)positions.push([0,-15],[0,15],[-16,0],[16,0]);
    if(a.dx||a.dy)positions.push([0,0]);
    if(seat&&a.dy)positions.push([-15,-19],[15,-19],[0,-37]);
    if(!size&&required&&o?.kind!=='lift')positions.push([0,-dy],[0,dy],[gap,0],[-gap,0]);
    let hit,least=Infinity;
    for(const [dx,offset] of positions){
      const x=clamp(a.x+dx,w/2+3,width-w/2-3),y=clamp(a.y+offset,h/2+3,height-h/2-3);
      if(boxes.some(b=>Math.abs(x-b.x)<(w+b.w)/2+3&&Math.abs(y-b.y)<(h+b.h)/2+4))continue;
      let count=0;
      for(const t of targets)if(t.o!==o&&Math.abs(x-t.x)<w/2+2&&Math.abs(y-t.y)<h/2+2)count++;
      if(count>=least)continue;
      least=count;hit={o,floor,x,y,w,h,sceneLabel:true,outletLabel:!!size};
      if(!count||o?.kind==='lift')break;
    }
    if(!hit&&required){
      const gap=freeCaption(a.x,a.y,w,h,boxes,width,height);
      if(gap)hit={o,floor,...gap,w,h,sceneLabel:true,outletLabel:!!size};
    }
    if(hit&&(!least||required||room)){
      placed.push({a,hit,text,active,seat});boxes.push(hit);
      if(o||floor)hits.push(hit);
    }
  }
  if(hovered&&(hovered!==selected||hoverPrinter)){
    const surface=deskSurfaces.find(s=>s.o===hovered);
    const h=hits.find(h=>!h.sceneLabel&&h.o===hovered);
    const printer=surface?.printers.find(p=>p.id===hoverPrinter);
    if(surface)polygon(printer?.faces[0]||surface.polys[0],'#185ac620',blue,2);
    else if(hovered.kind==='furniture'){
      for(const face of [...fixtureFaces,...chairFaces])if(face.o.id===hovered.id)polygon(face.points,'#185ac620',blue,1.5);
    }else if(h){
      ctx.beginPath();ctx.arc(h.x,h.y,(h.marker||6)+4,0,2*Math.PI);
      ctx.lineWidth=3.5;ctx.strokeStyle='#fff';ctx.stroke();ctx.lineWidth=2;ctx.strokeStyle=blue;ctx.stroke();
    }
  }
  // Draw leaders before text to keep the captions legible.
  for(const {a,hit:{x,y,w,h},active} of placed){
    const dx=x-a.x,dy=y-a.y,d=Math.hypot(dx,dy);
    if(Math.abs(dx)<=w/2+1&&Math.abs(dy)<=h/2+1)continue;
    const inset=((a.size||0)+1)/d;
    stroke([a.x+dx*inset,a.y+dy*inset],[x,y],a.route?a.tone:active?blue:'#657f9d',a.route?2:1.2);
  }
  ctx.textAlign='center';ctx.textBaseline='middle';
  for(const {a,hit:{x,y,w,h,o,floor},text,active,seat} of placed){
    const focus=o?o===hovered&&!hoverPrinter:!!floor&&floor===hoverFloor;
    const solid=a.tone||(active||floor?blue:'');
    ctx.beginPath();ctx.roundRect(x-w/2,y-h/2,w,h,a.route?11:seat?9:5);
    ctx.shadowColor='#142e5025';ctx.shadowBlur=3;ctx.shadowOffsetY=1;
    ctx.fillStyle=solid||(focus?'#e9f2ff':'#fff');ctx.fill();ctx.shadowColor='transparent';
    ctx.strokeStyle=solid?'#fff':focus?blue:seat?'#90b5e9':'#b4c6d9';ctx.lineWidth=focus||active?2:1;ctx.stroke();
    ctx.fillStyle=solid?'#fff':focus||o?.kind==='lift'?blue:'#203952';ctx.fillText(text,x,y+.4);
  }
  ctx.restore();
}
function overlays(f,cam){
  if(cleanView)return;
  const selected=siteById.get(state.selection),onscreen=(x,y)=>x>=3&&y>=4&&x<canvas.clientWidth-3&&y<canvas.clientHeight-3;
  const survey=state.surveyProgress&&!routing&&!showSurveySpots()?floorSurvey(f.n):null;
  if(state.rooms||survey){
    const priority=o=>o===selected?3:survey?.get(o.id)?.issue?2:survey?.has(o.id)?1:0;
    const labels=f.targets.filter(o=>o.kind==='room'&&(state.rooms||survey?.has(o.id))).sort((a,b)=>priority(b)-priority(a));
    for(const o of labels){
      if(routing&&(o.id===routeStart?.id||o.id===routeDesk))continue;
      const [x,y]=cam.p(o.x,o.y,.04);if(!onscreen(x,y))continue;
      const count=survey?.get(o.id);
      const wet=wetRooms.get(o.label);
      const style=count?surveyPalette[count.issue?'issue':count.checked===count.total?'checked':'pending']:null;
      const text=count?roomNumber(o)+' '+style.mark+' '+count.checked+'/'+count.total:wet&&['Туалет','Санузел'].includes(wet.kind)?'WC '+o.label:roomNumber(o);
      sceneLabels.push({o,x,y,text,tone:style?.color});
    }
  }
  for(const o of f.targets.filter(t=>t.kind==='door')){
    const door=f.arch.doors[o.number-1],[a]=door,b=openDoorTip(door);
    const [x,y]=state.mode==='plan'?cam.p(o.x,o.y,0):cam.p((a[0]+b[0])/2,(a[1]+b[1])/2,.62);
    if(!onscreen(x,y))continue;
    hits.push({x,y,w:10,h:11,o});
    if(o===selected){ctx.beginPath();ctx.arc(x,y,8,0,2*Math.PI);ctx.lineWidth=2;ctx.strokeStyle='#ac5a25';ctx.stroke()}
  }
  const lift=f.liftTarget,[lx,ly]=cam.p(lift.x,lift.y,state.mode==='plan'?0:1.1);
  if(onscreen(lx,ly)&&!(routing&&routeLegs.length>1&&transport.value==='lift')){
    // Keep the shaft/cabin legible under magnification and preserve its clickable label.
    const side=state.zoom>1.55?Math.min(58,cam.k*1.42):0,top=state.zoom>1.55?-12:0;
    sceneLabels.push({o:lift,x:lx,y:ly,dx:side,dy:top,text:'Лифт'});
    hits.push({x:lx,y:ly,w:14,h:14,o:lift});
  }
}
