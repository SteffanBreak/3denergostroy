let frame=0,hits=[],deskSurfaces=[];
// Interpolate only the rendered view. Saving and hit targets use the final camera.
let cameraTween=null;
const viewKeys=['zoom','panX','panY','angle','elevation'];
function beginMove(){
  if(!motion()||editing||deskVisit)return;
  cameraTween={from:{...state},start:performance.now()};
}
function draw(){
  if(frame)return;
  frame=requestAnimationFrame(now=>{
    frame=0;
    const target=cameraTween&&{...state};
    if(cameraTween){
      const t=clamp((now-cameraTween.start)/220,0,1);
      if(t===1||deskVisit||editing)cameraTween=null;
      else for(const key of viewKeys)state[key]+=(cameraTween.from[key]-state[key])*(1-t)**3;
    }
    try{paint();if(!sceneLabels&&!deskVisit&&(hovered||selectedObject()?.kind==='room'))outlineRoom(camera())}
    finally{if(target)Object.assign(state,target)}
    if(cameraTween)draw();
  });
}
canvas.addEventListener('pointerdown',()=>{cameraTween=null},true);
canvas.addEventListener('wheel',()=>{cameraTween=null},{passive:true,capture:true});
function camera(){
  const w=canvas.clientWidth,h=canvas.clientHeight,plan=state.mode==='plan',all=!state.floor;
  const vertical=plan||(state.overhead&&!all);
  const angle=vertical?0:state.angle,cs=Math.cos(angle),sn=Math.sin(angle),tilt=vertical?1:state.elevation,rise=vertical?0:Math.sqrt(1-tilt*tilt);
  const project=(x,y,z)=>[(x-18)*cs-(y-12.8)*sn,((x-18)*sn+(y-12.8)*cs)*tilt-z*rise];
  const pts=[];
  if(state.mode==='room'){for(const [x,y] of survey.boundary)pts.push(project(x,y,-.16),project(x,y,2.48))}
  else if(state.mode==='survey'){for(const [x,y] of photoZones.get(state.zone).boundary)pts.push(project(x,y,-.14),project(x,y,2.05))}
  else if(plan){const [a,b,c,d]=floors.get(state.floor).bounds;pts.push(project(a,b,0),project(c,d,0))}
  else for(const f of (all?plans:[floors.get(state.floor)])){
    const z=all?(f.n-3)*13:0;
    for(const [x,y] of f.boundary)pts.push(project(x,y,z-.4),project(x,y,z+1.55));
  }
  const xx=pts.map(p=>p[0]),yy=pts.map(p=>p[1]),loX=Math.min(...xx),hiX=Math.max(...xx),loY=Math.min(...yy),hiY=Math.max(...yy);
  const topFree=routing&&innerWidth>700&&innerHeight<=540;
  const k=Math.min((w-(all?64:26))/(hiX-loX),Math.max(60,h-(topFree?88:144))/(hiY-loY))*state.zoom;
  const dx=w/2-(loX+hiX)*k/2+state.panX,dy=h/2-(topFree?25:0)-(loY+hiY)*k/2+state.panY;
  return {k,cs,sn,tilt,rise,p:(x,y,z=0)=>{const [u,v]=project(x,y,z);return [dx+u*k,dy+v*k]}};
}
function centerOn(o,z=0){state.panX=0;state.panY=0;const [x,y]=camera().p(o.x,o.y,z);state.panX=canvas.clientWidth/2-x;state.panY=canvas.clientHeight/2-y}
function polygon(points,fill,edge=null,width=.6){
  ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill()}if(edge){ctx.lineWidth=width;ctx.strokeStyle=edge;ctx.stroke()}
}
function stroke(a,b,color,w){ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke()}
function slab(f,cam,z){
  const p=cam.p,bot=f.boundary.map(([x,y])=>p(x,y,z-.36)),top=f.boundary.map(([x,y])=>p(x,y,z));
  ctx.save();ctx.shadowColor='#1b352b52';ctx.shadowBlur=9;ctx.shadowOffsetY=5;polygon(bot,'#74889d');ctx.restore();
  for(let i=0;i<top.length;i++){const j=(i+1)%top.length;polygon([bot[i],bot[j],top[j],top[i]],'#95a9ba')}
  const [x,y,u,v]=f.arch.lift.shaft;
  const hole=[[x,y],[u,y],[u,v],[x,v]].map(pt=>p(...pt,z));
  ctx.beginPath();
  for(const ring of [top,hole]){ring.forEach(([px,py],i)=>i?ctx.lineTo(px,py):ctx.moveTo(px,py));ctx.closePath()}
  ctx.fillStyle='#d3dfe9';ctx.fill('evenodd');ctx.strokeStyle='#8498ac';ctx.lineWidth=.6;ctx.stroke();
  const below=[[x,y],[u,y],[u,v],[x,v]].map(pt=>p(...pt,z-.36));
  for(let i=0;i<4;i++){const j=(i+1)%4;polygon([hole[i],hole[j],below[j],below[i]],'#657b78')}
}
const palette={wall:['#ffffff','#a2b3c2','#bbc9d5'],outer:['#e9f0e7','#93aa9c','#afc2b6'],glass:['#c4dedb','#8db4b4','#a8c9c7'],wood:['#edb570','#945c31','#c7a578'],leg:['#75847d','#596a61','#65766d'],column:['#e1e6d9','#9eafa3','#b5c3b8'],stair:['#d2dbd2','#879f93','#a9bab0']};
function beam(x1,y1,x2,y2,width,bottom,height,material){
  const dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy);if(!len)return null;
  const a=-dy*width/(2*len),b=dx*width/(2*len);
  return {corners:[[x1+a,y1+b],[x1-a,y1-b],[x2-a,y2-b],[x2+a,y2+b]],x:(x1+x2)/2,y:(y1+y2)/2,z:bottom,h:height,mat:palette[material]};
}
function prepare(f){
  const solids=[],shadows=[],a=f.arch;
  function add(x1,y1,x2,y2,width,bottom,height,material){
    const length=Math.hypot(x2-x1,y2-y1);
    if(length<.002||width<=0||height<=0)return;
    const count=Math.max(1,Math.ceil(length/1.3));
    for(let i=0;i<count;i++){
      const j=i/count,k=(i+1)/count;
      solids.push(beam(x1+(x2-x1)*j,y1+(y2-y1)*j,x1+(x2-x1)*k,y1+(y2-y1)*k,width,bottom,height,material));
    }
  }
  function rect(x1,y1,x2,y2,bottom,height,m){add(x1,(y1+y2)/2,x2,(y1+y2)/2,y2-y1,bottom,height,m)}
  function pier(x,y,w,d,h,m){rect(x-w/2,y-d/2,x+w/2,y+d/2,0,h,m)}
  for(const segment of architecturalSegments(f))wall(...segment);
  for(const [x,y,u,v] of a.lines)shadows.push([[x,y],[u,v]]);
  function wall(x,y,u,v,w,kind){
    if(kind==='window'){
      add(x,y,u,v,w,0,.44,'outer');
      add(x,y,u,v,.07,.44,.92,'glass');add(x,y,u,v,.1,1.33,.065,'frame');
      for(const t of [0,1])pier(x+(u-x)*t,y+(v-y)*t,.065,.065,1.39,'frame');
    }else{
      const h=kind==='thin'?.87:kind==='colored'?1.03:kind==='outer'?1.38:1.21;
      const m=kind==='colored'?'tinted':kind==='outer'?'outer':'wall';
      add(x,y,u,v,w,0,h,m);
    }
  }
  for(const [x,y,w,d] of a.columns)pier(x,y,w,d,1.55,'column');
  for(const door of f.visibleDoors){
    const [hinge,,closed]=door,[x,y]=hinge,[u,v]=openDoorTip(door);
    const h=Math.hypot(u-x,v-y)<.73?1.01:1.26;
    const finish=doorFinishes.get(door),material=finish?.material;
    solids.push({...beam(x,y,u,v,.052,.025,h,material||'door'),doorFinish:finish});
    add(x,y,u,v,.056,h+.025,.035,material||'edge');
    for(const jamb of doorJambs(door))pier(...jamb,.068,.068,h+.11,material||'jamb');
    add(x,y,...closed,.105,.007,.024,'sill');
  }
  for(const [x,y,u,v,topEnd,bottomStart,dir] of a.stairs){
    const step=(u-x)/10,riser=.095,half=10*riser;
    for(let j=0;j<10;j++){
      const topHeight=dir<0?half+(j+1)*riser:(j+1)*riser;
      const lowerHeight=dir<0?(10-j)*riser:half+(10-j)*riser;
      rect(x+j*step,y,x+(j+1)*step,topEnd,0,topHeight,'stair');
      rect(x+j*step,bottomStart,x+(j+1)*step,v,0,lowerHeight,'stair');
    }
    if(dir<0)rect(x-1.08,y,x,v,half-.14,.14,'stair');
    else rect(u,y,u+1.1,v,half-.14,.14,'stair');
  }
  const l=a.lift,[x,y,u,v]=l.shaft,[lo,hi]=l.entry,sw=.20;
  rect(x,y,x+sw,v,0,1.58,'shaft');rect(u-sw,y,u,v,0,1.58,'shaft');
  rect(x+sw,v-sw,u-sw,v,0,1.58,'shaft');
  rect(x+sw,y,lo,y+sw,0,1.58,'shaft');rect(hi,y,u-sw,y+sw,0,1.58,'shaft');
  const mid=(lo+hi)/2;
  rect(lo,y+.021,mid-.014,y+.072,.018,1.22,'liftDoor');
  rect(mid+.014,y+.021,hi,y+.072,.018,1.22,'liftDoor');
  rect(lo-.045,y-.01,lo+.014,y+sw,0,1.35,'frame');
  rect(hi-.014,y-.01,hi+.045,y+sw,0,1.35,'frame');
  rect(lo-.045,y-.008,hi+.045,y+sw,1.28,.07,'frame');
  const [cx,cy,cu,cv]=l.car;
  rect(cx,cy,cu,cv,.105,.055,'cab');
  for(const [p,q] of [[[cx,cy],[cu,cv]],[[cu,cy],[cx,cv]]])add(...p,...q,.023,.162,.013,'frame');
  for(const [i,[px,py,w,d]] of (f.n===4?[]:f.tables).entries()){
    const start=solids.length;
    rect(px,py,px+w,py+d,.68,.09,'wood');
    for(const off of [.12,.88])add(px+w*off,py+d*.12,px+w*off,py+d*.88,.08,0,.68,'leg');
    registerFurniture('table-'+f.n+'-'+i,f.n,'Стол',px+w/2,py+d/2,solids.slice(start));
  }
  return {solids:f.n===5?solids.concat(furniture513):solids,shadows};
}

Object.assign(palette,{shaft:['#789699','#315256','#4d7072'],liftDoor:['#d2e6e5','#588d94','#7daeb5'],cab:['#a6bbb6','#7a9790','#849d96'],frame:['#759895','#4a6766','#628280'],door:['#cf9d68','#a5683c','#be8151'],jamb:['#b3906a','#88694a','#9c7855'],edge:['#e0aa72','#a5784c','#ae8052'],sill:['#c4b59e','#ae9c85','#b7a78e'],tinted:['#c7e0e2','#7dabb4','#a7c6cd']});
// Furniture and field observations use the same metre coordinates as the floor.
Object.assign(palette,{
  oak513:['#edb372','#975d30','#bc8044'],pale513:['#fff1cf','#b18e60','#dec59e'],
  trim513:['#f6f1e9','#d7d3cb','#e5e1d7'],floor513:['#cedce5','#889aab','#adbfcd'],
  graphite:['#394246','#252c2e','#313739'],display513:['#5c7781','#2e474f','#455b65'],
  mesh513:['#4a5151','#303737','#3f4746'],steel513:['#bbc1bc','#8a9491','#a3aaa5'],
  pane513:['#d1e4e6','#a5c1c9','#b7d2d8'],blind513:['#f1f0e7','#deded2','#e6e6dc'],
  closet513:['#e7e4db','#c2c0b6','#d9d6cc'],socket513:['#2e3230','#171d1b','#222926']
});
// Finishes apply only to photographed leaves. Panel counts and tints
// are illustrative. No new surfaces enter the collision or route model.
Object.assign(palette,{
  darkDoor:['#795844','#432e26','#573d32'],lightDoor:['#e9cda6','#ad8055','#d2a471'],
  glassDoor:['#68757a','#343e44','#464f54'],blindDoor:['#eef1eb','#a3afad','#c2c8c0']
});
const doorFinishes=new WeakMap();
for(const [n,ids,material,panels] of [
  [3,[7],'lightDoor'],[3,[3],'darkDoor','frosted'],[3,[4,8,36,38,39],'darkDoor'],
  [5,[2,4,5,6,35,37,38],'oak513'],[5,[39],'glassDoor','smoked'],[5,[10],'blindDoor','blinds']
])for(const i of ids)doorFinishes.set(floors.get(n).arch.doors[i],{material,panels});

// Tile each long face once, in projected 2D or in world 3D. Adjacent
// rectangles share edges so glass and frames never fight for depth.
function doorFace([a,b,,d],panels,frame,emit){
  const point=(u,v)=>a.map((x,j)=>x+(b[j]-x)*u+(d[j]-x)*v);
  const tile=(x,y,r,t,color)=>emit([point(x,y),point(r,y),point(r,t),point(x,t)],color);
  const frosted=panels==='frosted',blinds=panels==='blinds';
  const w=frosted?.12:.065,h=w/2,count=frosted?4:blinds?24:1;
  const pane=frosted?'#acb8ae':blinds?'#e3e7df':'#627987';
  tile(0,0,w,1,frame);tile(1-w,0,1,1,frame);
  tile(w,0,1-w,h,frame);tile(w,1-h,1-w,1,frame);
  const step=(1-2*h)/count;
  for(let i=0;i<count;i++){
    const y=h+i*step,top=y+step;
    const edge=i===count-1?top:top-(blinds?.008:.038);
    tile(w,y,1-w,edge,pane);
    if(edge<top)tile(w,edge,1-w,top,blinds?'#acb7b6':frame);
  }
}
function lineBox(into,x,y,u,v,w,z,h,material){
  const b=beam(x,y,u,v,w,z,h,material);if(b)into.push(b);
}
function centredBox(into,x,y,width,depth,z,h,angle,m){
  const a=angle*Math.PI/180,dx=Math.cos(a)*width/2,dy=Math.sin(a)*width/2;
  lineBox(into,x-dx,y-dy,x+dx,y+dy,depth,z,h,m);
}
function makeFurniture(r,station=null){
  const mesh=[];
  function desk(x,y,angle,finish,index){
    const phi=angle*Math.PI/180,C=Math.cos(phi),S=Math.sin(phi),m=finish==='walnut'?'walnut':finish==='oak'?'oak513':'pale513';
    function box(u,v,w,d,z,h,mat,turn=0){
      centredBox(mesh,x+C*u-S*v,y+S*u+C*v,w,d,z,h,angle+turn,mat);
    }
    const {width:w,depth:d,height}=station.profile,lift=height-standardDesk.height;
    box(0,0,w,d,height-.05,.05,m);
    const deck=mesh[mesh.length-1];
    const extension=deskExtension(station.profile);
    if(extension){
      const {u,v,w:sw,d:sd}=extension;
      box(u,v,sw,sd,height-.05,.05,m);
      box(u,v+sd/2-.055,sw-.06,.045,0,height-.05,m);
    }
    for(const sign of [-1,1])box(sign*(w/2-.065),0,.045,d-.07,0,height-.05,m);
    box(0,-d*.31,w-.13,.036,(height-.05)*.40,(height-.05)*.53,m);
    for(const item of station.profile.devices){
      const a=item.turn*Math.PI/180,c=Math.cos(a),sn=Math.sin(a);
      const below=!!catalog[item.type].under,firstPart=mesh.length;
      function part(u,v,w,d,z,h,material){
        box(item.u+c*u-sn*v,item.v+sn*u+c*v,w,d,z+(below?0:lift),h,material,item.turn);
      }
      switch(item.type){
        case 'monitor':
          part(0,0,.24,.16,.77,.028,'graphite');part(0,0,.046,.04,.798,.18,'steel513');
          part(0,-.017,.54,.045,.947,.325,'graphite');part(0,.007,.507,.009,.965,.29,'display513');break;
        case 'keyboard':
          part(0,0,.43,.145,.77,.025,'graphite');
          for(let j=-1;j<=1;j++)part(0,j*.028,.37,.013,.795,.004,'mesh513');
          break;
        case 'mouse':
          part(0,0,.066,.098,.77,.032,'graphite');part(0,-.018,.008,.02,.802,.006,'steel513');break;
        case 'phone':
          part(0,0,.19,.16,.77,.04,'graphite');part(-.054,0,.04,.16,.81,.035,'mesh513');
          part(.025,-.036,.074,.044,.81,.006,'display513');break;
        case 'mobile':
          part(0,0,.078,.155,.77,.009,'graphite');part(0,0,.067,.137,.779,.002,'display513');break;
        case 'laptop':
          part(0,0,.36,.245,.77,.018,'steel513');part(0,-.025,.285,.105,.788,.005,'graphite');
          part(0,.073,.091,.043,.788,.004,'mesh513');part(0,-.116,.36,.018,.788,.212,'graphite');
          part(0,-.104,.328,.006,.802,.183,'display513');break;
        case 'printer':
          part(0,0,.40,.34,.77,.15,'steel513');part(0,-.024,.38,.27,.92,.029,'pale513');
          part(0,.169,.25,.016,.83,.042,'graphite');part(0,.132,.21,.080,.821,.007,'pale513');
          part(.131,-.084,.077,.038,.949,.012,'display513');break;
        case 'headphones':
          for(let i=0;i<9;i++){
            const a=Math.PI+i*Math.PI/9,b=a+Math.PI/9;
            const u1=.092*Math.cos(a),v1=.069*Math.sin(a),u2=.092*Math.cos(b),v2=.069*Math.sin(b);
            const phi=Math.atan2(v2-v1,u2-u1)*180/Math.PI;
            const u=(u1+u2)/2,v=(v1+v2)/2;
            box(item.u+c*u-sn*v,item.v+sn*u+c*v,Math.hypot(u2-u1,v2-v1)+.005,.018,.802+lift,.017,'graphite',item.turn+phi);
          }
          for(const sign of [-1,1])part(sign*.087,.023,.045,.084,.77,.045,'mesh513');
          break;
        case 'ups':
          part(0,0,.16,.32,.015,.28,'graphite');part(0,.161,.131,.012,.07,.18,'mesh513');
          part(0,.17,.066,.008,.185,.035,'display513');break;
        case 'tower':
          part(0,0,.27,.44,.06,.53,'graphite');part(0,.223,.19,.012,.40,.036,'mesh513');break;
      }
      for(let i=firstPart;i<mesh.length;i++){mesh[i].deck=deck;mesh[i].below=below}
    }
    if(station.profile.chair){
      const start=mesh.length;
      // Align the backrest and the 54 cm base with the 2D collision footprint.
      const [side,inset]=chairShift(x,y,angle,station.profile,station.id);
      const offset=(d-standardDesk.depth)/2+inset-.045;
      const chair=(u,v,...rest)=>box(u+side,v+offset,...rest);
      chair(0,.74,.46,.44,.43,.087,'mesh513');chair(0,.94,.43,.07,.50,.53,'graphite');
      chair(0,.902,.38,.012,.58,.38,'mesh513');chair(0,.73,.065,.065,.12,.34,'steel513');
      chair(0,.73,.54,.055,.095,.045,'graphite');chair(0,.73,.055,.50,.095,.045,'graphite');
      for(const sign of [-1,1]){
        chair(sign*.238,.705,.04,.25,.635,.045,'graphite');chair(sign*.22,.72,.035,.05,.49,.155,'steel513');
      }
      for(const part of mesh.slice(start))part.chairOf=station.id;
    }
    if(photoSeats.get(station.id)?.divider)box(0,-d/2+.02,w-.02,.037,height,.33,'closet513');
    if(index===2){
      box(-w/2-.225,.02,.38,.56,0,.43,'oak513');box(-w/2-.225,.03,.40,.58,.43,.027,'oak513');
    }
  }
  if(station){
    const i=survey.seats.findIndex(s=>s.id===station.id);
    desk(station.x,station.y,station.angle,station.profile.finish,i);return mesh;
  }
  // Built-in wardrobe with sliding panels; the back is against the inner wall.
  centredBox(mesh,33.15,10.64,1.38,.44,.025,2.11,0,'closet513');
  for(const k of [-1,1])centredBox(mesh,33.15+k*.34,10.407,.665,.040,.065,2.02,0,'pale513');
  centredBox(mesh,33.15,10.382,.025,.035,.07,2.01,0,'steel513');
  centredBox(mesh,33.15,10.385,1.38,.045,.035,.035,0,'steel513');
  centredBox(mesh,33.15,10.395,1.38,.07,2.075,.045,0,'trim513');
  registerFurniture('cabinet-513',5,'Шкаф',33.15,10.64,mesh.slice());
  // Radiators follow the three actual facade bays, including its curved portion.
  for(const [a,b] of r.windows){
    const mid=(a+b)/2,xx=facadeX(mid)-.16,phi=Math.atan2(1,facadeX(mid+.1)*5-facadeX(mid-.1)*5)*180/Math.PI;
    centredBox(mesh,xx,mid,.68,.11,.16,.46,phi,'trim513');
    const rad=phi*Math.PI/180;
    for(let i=0;i<8;i++){
      const u=(i-3.5)*.081;centredBox(mesh,xx+Math.cos(rad)*u-.05,mid+Math.sin(rad)*u,.047,.10,.17,.45,phi,'blind513');
    }
  }

  return mesh;
}
function facadeX(y){
  const p=survey.boundary.slice(1,7);
  for(let i=1;i<p.length;i++){
    const a=p[i-1],b=p[i];
    if(y<=b[1])return a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]);
  }
  return p[p.length-1][0];
}
Object.assign(palette,{walnut:['#72574b','#503c35','#674d40'],redFile:['#b86b64','#924b44','#aa5c51'],blueFile:['#727da3','#515d86','#667197'],greenFile:['#78977e','#4c755b','#658870']});
const photoFurniture=new Map(surveyedZones.map(z=>[z.key,roomFixtures(z)]));
const floorFurniture=new Map(plans.map(f=>[f.n,surveyedZones.filter(z=>z.floor===f.n).flatMap(z=>photoFurniture.get(z.key))]));
// The orange 4th-floor outlines are a planning reference, not audited
// workstations. The older 39 bounding boxes miss L-shaped tops and chairs.
// Each item stores room, type, rectangles in source pixels and an optional
// chair centre and back rotation. Furniture behind 415 stays on paper.
Object.assign(palette,{
 planTop:['#f1e6ce','#a19580','#c9bda4'],
 planBody:['#e5e8e9','#97a7ae','#b7c4c8']
});
const planFurniture4=[
 ['407','desk',[[60,272,159,309],[122,309,159,347]],[89,331,180]],
 ['407','desk',[[225,260,299,297],[262,297,299,359]],[239,331,270]],
 ['407','desk',[[299,260,373,297],[299,297,336,359]],[359,331,90]],
 ['407','desk',[[61,427,160,464],[61,389,98,427]],[131,403,0]],
 ['407','desk',[[61,464,160,501],[122,501,160,538]],[89,523,180]],
 ['407','desk',[[319,474,394,511],[319,412,357,474]],[379,440,90]],
 ['406','desk',[[509,245,583,282],[546,182,583,245]],[524,212,270]],
 ['406','desk',[[583,245,657,282],[583,182,620,245]],[641,212,90]],
 ['406','desk',[[425,360,523,398],[486,323,523,360]],[453,337,0]],
 ['406','desk',[[425,398,523,435],[486,435,523,447]],[453,457,180]],
 ['406','desk',[[691,315,766,352],[691,352,729,414]],[751,385,90]],
 ['406','desk',[[523,489,622,526],[584,526,622,564]],[551,548,180]],
 ['405','desk',[[868,188,942,226],[905,226,942,288]],[880,261,235]],
 ['405','desk',[[994,233,1081,277]],[1033,209,0]],
 ['405','desk',[[1189,234,1276,278]],[1228,209,0]],
 ['405','desk',[[796,348,896,386],[796,311,834,348]],[868,323,35]],
 ['405','desk',[[796,386,896,423],[796,423,834,460]],[868,448,145]],
 ['405','desk',[[1181,330,1274,367],[1181,367,1225,417]],[1249,393,90]],
 ['405','desk',[[956,471,1000,558]],[933,520,270]],
 ['405','desk',[[1000,471,1044,558]],[1067,519,90]],
 ['404','desk',[[1545,316,1696,372],[1545,242,1582,316]],[1636,297,0]],
 ['408','desk',[[110,595,154,682],[110,682,147,707]],[96,635,270]],
 ['408','desk',[[154,595,197,682],[160,682,197,707]],[211,635,90]],
 ['409','desk',[[107,816,185,854],[147,755,185,816]],[109,784,328]],
 ['409','desk',[[228,816,306,854],[268,755,306,816]],[241,784,328]],
 ['409','desk',[[461,816,538,854],[461,755,498,816]],[530,780,30]],
 ['409','desk',[[300,900,400,937],[362,937,400,977]],[342,973,231]],
 ['409','desk',[[425,897,511,934],[474,934,511,975]],[443,968,231]],
 ['409','desk',[[65,959,165,996],[127,996,165,1036]],[95,1024,231]],
 ['409','desk',[[207,1043,284,1080],[247,1080,284,1130]],[213,1105,215]],
 ['409','desk',[[284,1031,387,1068],[284,1068,321,1130]],[367,1104,130]],
 ['409','desk',[[451,1018,551,1056],[451,1056,488,1121]],[521,1082,130]],
 ['410','desk',[[593,900,667,938],[593,838,629,900]],[654,866,55]],
 ['410','desk',[[610,958,710,996],[672,996,710,1033]],[638,1020,215]],
 ['412','desk',[[403,1535,533,1573],[403,1523,440,1535]],[474,1510,35]],
 ['412','desk',[[403,1573,533,1610],[403,1610,440,1623]],[474,1635,145]],
 ['412','desk',[[692,1591,791,1629],[692,1629,729,1691]],[764,1654,145]],
 ['412','desk',[[403,1683,502,1720],[403,1720,440,1758]],[474,1745,145]],
 ['412','desk',[[552,1683,651,1720],[552,1720,589,1782]],[623,1745,145]],
 ['414','desk',[[1241,1758,1340,1796],[1241,1694,1278,1758]],[1308,1737,0]],
 ['414','desk',[[1371,1766,1470,1804],[1433,1702,1470,1766]],[1399,1739,0]],
 ['414','desk',[[1077,1810,1176,1844],[1077,1844,1114,1887]],[1145,1867,180]],
 ['414','desk',[[1367,1894,1470,1931],[1367,1850,1404,1894]],[1434,1868,90]],
 ['414','desk',[[1371,1931,1470,1968],[1433,1968,1470,2012]],[1410,1994,180]],
 ['414','desk',[[1093,1909,1193,1947],[1093,1947,1130,2012]],[1157,1973,180]],
 ['414','desk',[[1232,1910,1331,1947],[1294,1947,1331,2012]],[1272,1968,180]],
 ['415','desk',[[1933,1769,2009,1801],[1933,1706,1965,1769]],[1987,1747,90]],
 ['415','desk',[[2109,1754,2204,1786],[2172,1710,2204,1754]],[2144,1726,0]],
 ['415','desk',[[2109,1786,2204,1817],[2109,1817,2141,1862]],[2163,1837,180]],
 ['415','desk',[[1589,1800,1665,1832],[1633,1832,1665,1895]],[1610,1852,180]],
 ['415','desk',[[1665,1800,1741,1832],[1665,1832,1697,1895]],[1720,1852,180]],
 ['415','desk',[[2012,1924,2107,1956],[2075,1956,2107,2000]],[2055,1975,180]],
 ['415','desk',[[2107,1987,2183,2019],[2107,1924,2139,1987]],[2159,1965,90]],
 ['415','desk',[[1554,1943,1649,1975],[1617,1975,1649,2019]],[1590,1999,180]],
 ['415','desk',[[1649,1943,1743,1975],[1649,1975,1680,2019]],[1701,1992,180]],
 ['415','desk',[[1858,1945,1953,1976],[1858,1976,1890,2020]],[1913,1996,180]],
 ['429','plotter',[[422,688,550,744]]],
 ['429','plotter',[[562,689,648,745]]],
 ['429','scanner',[[879,707,960,747]]],
 ['415','printer',[[2060,1814,2108,1870]]],
 ['415','table',[[1780,1973,1843,2005],[1788,1937,1838,1973],[1794,1918,1832,1937],[1802,1910,1824,1918]]],
 ['415','table',[[1851,1696,1927,1726]]],
 ['414','table',[[1245,1866,1319,1910]]],
 ['409','table',[[91,915,177,958],[177,915,202,952]]],
 ['404','cabinet',[[1753,241,1774,347]]],
 ['404','cabinet',[[1659,241,1696,267]]],
 ['405','cabinet',[[791,551,842,577]]],
 ['405','cabinet',[[1238,478,1275,577]]],
 ['406','cabinet',[[744,467,781,517]]],
 ['406','cabinet',[[683,519,709,569]]],
 ['407','cabinet',[[373,511,411,561]]],
 ['407','cabinet',[[230,553,281,579]]],
 ['408','cabinet',[[255,588,279,687]]],
 ['409','cabinet',[[306,755,343,804]]],
 ['409','cabinet',[[423,755,461,804]]],
 ['409','cabinet',[[563,900,587,974]]],
 ['409','cabinet',[[538,1096,587,1121]]],
 ['409','cabinet',[[65,1051,97,1100]]],
 ['409','cabinet',[[400,909,424,933]]],
 ['410','cabinet',[[759,755,796,804]]],
 ['410','cabinet',[[772,804,796,854]]],
 ['412','cabinet',[[645,1473,744,1498]]],
 ['412','cabinet',[[744,1473,794,1511]]],
 ['414','cabinet',[[1117,1694,1163,1807]]],
 ['414','cabinet',[[1200,1999,1250,2024]]],
 ['415','cabinet',[[2040,1696,2085,1724]]]
].map(([label,kind,rects,chair])=>{
 const f=floors.get(4),solids=[],paths=[];
 const room=roomSites.find(r=>r.floor===4&&r.label===label).id;
 for(const [i,[l,t,r,b]] of rects.entries()){
  const [a,v]=drawingPixel(f,[l,t]),[u,d]=drawingPixel(f,[r,b]);
  const x=(a+u)/2,y=(v+d)/2,w=u-a,h=d-v;
  paths.push([[a,v],[u,v],[u,d],[a,d]]);
  if(kind==='desk'||kind==='table'){
   centredBox(solids,x,y,w,h,.705,.055,0,'planTop');
   if(i&&kind==='table')continue;
   const deck=solids.at(-1);
   for(const sign of [-1,1]){
    centredBox(solids,x+(w>=h?sign*(w/2-.08):0),y+(w<h?sign*(h/2-.08):0),
     w>=h?.05:w*.72,w<h?.05:h*.72,0,.705,0,'leg');
    Object.assign(solids.at(-1),{below:true,deck});
   }
  }else if(kind==='cabinet'){
   centredBox(solids,x,y,w,h,0,1.58,0,'planBody');
   centredBox(solids,x,y,w,h,1.58,.04,0,'planTop');
  }else{
   centredBox(solids,x,y,w*.88,h*.76,0,.71,0,'leg');
   centredBox(solids,x,y,w,h,.71,.28,0,'planBody');
   centredBox(solids,x,y,w*.78,h*.58,.99,.04,0,'graphite');
  }
 }
 if(chair){
  const [cx,cy,angle]=chair,[x,y]=drawingPixel(f,[cx,cy]);
  paths.push(corners(x,y,angle,-.226,-.226,.226,.226));
  solids.push(...makeRoomFixture(['visitor',x,y,.43,angle+180]));
 }
 return {kind,room,x:solids[0].x,y:solids[0].y,solids,paths};
});
function drawnDeskCount(room){
 return room?.floor===4?planFurniture4.filter(p=>p.room===room.id&&p.kind==='desk').length:0;
}
function unambiguousRoomAt(floor,x,y){
 const found=roomSites.filter(r=>r.floor===floor&&containsRoomPoint(r,[x,y]));
 return found.length===1?found[0]:null;
}
function planFurniture(f){
 if(f.n!==4)return [];
 // Inventory and a completed room check both take priority over the sheet.
 const occupied=new Set();
 for(const o of [...seats(),...floorPrinters()]){
  if(o.floor!==4)continue;
  // A directory label can refer to a different office than the physical object.
  const listed=locationRoom(o);
  const room=listed&&containsRoomPoint(listed,[o.x,o.y])?listed:unambiguousRoomAt(o.floor,o.x,o.y)||listed;
  if(room)occupied.add(room.id);
 }
 return planFurniture4.filter(o=>!occupied.has(o.room)&&checks[o.room]?.stage!=='Проверен');
}
const furniture513=makeFurniture(survey);
const stationMeshes=new WeakMap();
function stationMesh(s){
  const old=stationMeshes.get(s);
  if(old&&old.x===s.x&&old.y===s.y&&old.angle===s.angle)return old.mesh;
  const mesh=makeFurniture(null,s);
  stationMeshes.set(s,{x:s.x,y:s.y,angle:s.angle,mesh});return mesh;
}
