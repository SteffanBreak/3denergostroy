// One static triangle buffer per active floor. The original Canvas renderer
// remains available on devices without hardware acceleration.
const world=dom('canvas',null,'walk-world');
screen.before(world);
world.hidden=true;
let renderer;
function createWorld(){
  const gl=world.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'low-power',failIfMajorPerformanceCaveat:true});
  if(!gl)return null;
  const program=gl.createProgram();
  function shader(type,source){
    const sh=gl.createShader(type);
    gl.shaderSource(sh,source);gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(program,sh);gl.deleteShader(sh);
  }
  shader(gl.VERTEX_SHADER,`#version 300 es
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 tint;
    layout(location=2) in float surface;
    uniform vec3 eye;
    uniform vec4 rotation;
    uniform vec2 projection,offset;
    out vec3 pos;
    out vec3 color;
    flat out float material;
    void main(){
      vec3 v=position-eye;
      float front=dot(v.xy,rotation.xy);
      float depth=front*rotation.z-v.z*rotation.w;
      float up=front*rotation.w+v.z*rotation.z;
      gl_Position=vec4(dot(v.xy,vec2(-rotation.y,rotation.x))*projection.x,
                       up*projection.y,depth*1.001-.06,depth);
      gl_Position.xy+=offset*depth;
      pos=position;color=tint;material=surface;
    }`);
  shader(gl.FRAGMENT_SHADER,`#version 300 es
    precision highp float;
    in vec3 pos;
    in vec3 color;
    flat in float material;
    uniform sampler2D grainMap,shadowMap;
    out vec4 pixel;
    float seam(vec2 uv){
      vec2 w=max(fwidth(uv),vec2(.0001));
      vec2 a=abs(fract(uv+.5)-.5)/w;
      return (1.-smoothstep(.2,1.1,min(a.x,a.y)))*(1.-smoothstep(.08,.5,max(w.x,w.y)));
    }
    void main(){
      vec3 rgb=color;
      vec3 normal=normalize(cross(dFdx(pos),dFdy(pos)));
      vec2 uv=abs(normal.z)>.65?pos.xy:vec2(abs(normal.x)>.65?pos.y:pos.x,pos.z);
      float noise=texture(grainMap,uv*1.35).r-.5;
      float cloud=texture(grainMap,uv*.065).g-.5;
      float light=.95+.045*cos(pos.x*2.618)*cos(pos.y*2.618);
      if(material==1.){
        vec2 tile=pos.xy/.6;
        float variation=texture(grainMap,(floor(tile)+.5)/256.).r;
        float contact=texture(shadowMap,(pos.xy+5.)/48.).r;
        rgb=vec3(.62,.67,.71)*(.92+.07*variation+.08*noise+.12*cloud-.17*seam(tile));
        rgb*=light*(.58+.42*contact);
      }else if(material==2.){
        vec2 grid=uv/.6;
        vec2 d=abs(fract(grid)-.5);
        vec2 cell=mod(floor(grid),4.);
        float fixture=step(cell.x,.5)*step(cell.y,.5);
        float lamp=fixture*(1.-smoothstep(.42,.47,max(d.x,d.y)));
        rgb=mix(vec3(.83,.85,.86)*(1.+noise*.085-.18*seam(grid)),vec3(1.,.994,.945),lamp);
      }else if(material==3.){
        vec2 wood=vec2(uv.x*.19,uv.y*1.9+.034*sin(uv.x*5.+cloud*4.));
        float lines=texture(grainMap,wood).g-.5;
        rgb*=vec3(1.025,1.,.955)*(1.+lines*.38+cloud*.16+noise*.045);
      }else if(material==4.){
        float blinds=1.-smoothstep(.0,.075,abs(fract(uv.y*16.)-.5));
        rgb=mix(vec3(.56,.73,.85),vec3(.94,.98,1.),smoothstep(.7,2.4,pos.z));
        rgb+=.04*blinds+.06*cloud;
        if(pos.z<.85||pos.z>2.36)rgb=vec3(.83,.86,.88);
        else rgb*=1.-.33*seam(vec2(uv.x/.92,.5));
      }else if(material==5.){
        rgb=mix(vec3(.11,.18,.26),vec3(.26,.46,.58),smoothstep(.89,1.39,pos.z));
        rgb+=.07*max(0.,sin(uv.x*7.+uv.y*3.));
      }else if(material==6.){
        rgb*=1.+noise*.19-.08*seam(uv*115.);
      }else if(material==7.){
        rgb*=1.+.14*(texture(grainMap,uv*vec2(.02,1.8)).r-.5);
      }else if(material==8.){
        pixel=vec4(color,1.);return;
      }else{
        rgb*=1.+.055*noise+.07*cloud;
      }
      if(material!=2.&&material!=4.&&material!=5.&&material!=1.){
        rgb*=light*(.80+.20*smoothstep(0.,1.35,pos.z))*(.92+.10*abs(normal.z)+.06*normal.x);
      }
      pixel=vec4(rgb,1.);
    }`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
  const uniform=name=>gl.getUniformLocation(program,name);
  const eye=uniform('eye'),rotation=uniform('rotation'),projection=uniform('projection');
  // Tileable noise with mip levels, shared by all finishes and floors.
  const grain=gl.createTexture(),shadow=gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,grain);
  const bytes=new Uint8Array(256*256*2);
  let seed=3819;
  for(let i=0;i<bytes.length;i+=2){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    bytes[i]=seed>>>24;
    bytes[i+1]=Math.round(128+57*Math.sin(i/512*1.325+Math.sin((i%512)*Math.PI/256)*1.6)+.4*(bytes[i]-128));
  }
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,256,256,0,gl.RG,gl.UNSIGNED_BYTE,bytes);
  gl.generateMipmap(gl.TEXTURE_2D);gl.uniform1i(uniform('grainMap'),0);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,shadow);
  gl.uniform1i(uniform('shadowMap'),1);
  const offset=uniform('offset');
  function contactMap(scene){
    const map=document.createElement('canvas');map.width=map.height=1024;
    const c=map.getContext('2d');c.fillStyle='white';c.fillRect(0,0,1024,1024);
    const k=1024/48;c.setTransform(k,0,0,k,5*k,5*k);
    c.strokeStyle='#555';c.lineWidth=.25;c.beginPath();
    for(const [x,y,u,v] of scene.walls){c.moveTo(x,y);c.lineTo(u,v)}
    c.stroke();c.fillStyle='#777';
    for(const group of scene.groups)for(const part of group.parts){
      const points=part.panels[0].points;
      if(points[0][2]>.85||part.size<.25)continue;
      c.beginPath();for(const [x,y] of points)c.lineTo(x,y);c.fill();
    }
    const blurred=map.cloneNode();const out=blurred.getContext('2d');
    out.filter='blur(4px)';out.drawImage(map,0,0);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,blurred);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  let buffer,loaded;
  function release(){
    if(buffer)gl.deleteBuffer(buffer);
    buffer=null;loaded=null;world.hidden=true;
  }
  let count=0;
  function upload(scene){
    release();
    contactMap(scene);
    const data=[];
    function quad({points,color},material=0){
      const n=parseInt(color.slice(1),16);
      const r=(n>>16)/255,g=(n>>8&255)/255,b=(n&255)/255;
      for(const i of [0,1,2,0,2,3])data.push(...points[i],r,g,b,material);
    }
    // Tile the horizontal planes around each stairwell opening.
    const stairs=scene.floor.arch.stairs;
    const xs=[...new Set([-5,50,...stairs.flatMap(v=>[v[0],v[2]])])].sort((a,b)=>a-b);
    const ys=[...new Set([-5,45,...stairs.flatMap(v=>[v[1],v[3],v[4],v[5]])])].sort((a,b)=>a-b);
    for(let i=1;i<xs.length;i++)for(let j=1;j<ys.length;j++){
      const a=xs[i-1],b=ys[j-1],u=xs[i],v=ys[j];
      if(stairAt(scene.floor,(a+u)/2,(b+v)/2))continue;
      for(const z of [0,2.85])quad({points:[[a,b,z],[u,b,z],[u,v,z],[a,v,z]],color:z?'#dce4ec':'#8699a8'},z?2:1);
    }
    const materials={'#9cc9e1':4,'#6e543d':3,'#788fa1':7,'#758b9c':7};
    for(const wood of [palette.darkDoor,palette.lightDoor,palette.oak513])for(const color of wood)materials[color]=3;
    for(const face of scene.faces)quad(face,materials[face.color]||0);
    if(scene.trail){
      for(let d=.12;d<scene.trail.length;d+=.34){
        const [x,y]=positionAlong(scene.trail,d),[u,v]=positionAlong(scene.trail,d+.06);
        const angle=Math.atan2(v-y,u-x)*180/Math.PI;
        quad({points:corners(x,y,angle,-.09,-.052,.09,.052).map(pt=>[...pt,.012]),color:'#08cdef'},8);
      }
    }
    for(const group of scene.groups)for(const part of group.parts){
      for(const panel of part.panels)quad(panel,part.material);
    }
    buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    for(const [index,size,offset] of [[0,3,0],[1,3,12],[2,1,24]]){
      gl.enableVertexAttribArray(index);gl.vertexAttribPointer(index,size,gl.FLOAT,false,28,offset);
    }
    loaded=scene;count=data.length/7;
  }
  function drawScene(scene,pose,focal,width=screen.width,heightPx=screen.height){
    if(loaded!==scene)upload(scene);
    const {x,y,eye:height,angle,pitch}=pose;
    if(world.width!==width||world.height!==heightPx){
      world.width=width;world.height=heightPx;
    }
    gl.viewport(0,0,world.width,world.height);
    gl.uniform3f(eye,x,y,height);
    gl.uniform4f(rotation,Math.cos(angle),Math.sin(angle),Math.cos(pitch),Math.sin(pitch));
    gl.uniform2f(offset,2*(pose.offsetX||0),-2*(pose.offsetY||0));
    gl.uniform2f(projection,2*focal/world.width,2*focal/world.height);
    gl.clearColor(.78,.86,.92,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES,0,count);
    world.hidden=!player;
  }
  return {drawScene,release};
}
world.addEventListener('webglcontextlost',e=>{e.preventDefault();renderer=null;world.hidden=true;if(player)wake()});
world.addEventListener('webglcontextrestored',()=>{renderer=undefined;if(player)wake()});
const locked=()=>document.pointerLockElement===screen;
function lockLook(){
  if(!player||locked()||!screen.requestPointerLock)return;
  const fallback=()=>{
    if(!player||locked())return;
    help.hidden=false;help.textContent='Обзор без удержания недоступен. Тяните мышью по сцене.';
  };
  try{screen.requestPointerLock()?.catch(fallback)}catch{fallback()}
}
document.addEventListener('pointerlockchange',()=>{
  if(!player)return;
  stopControls();
  showWalkHint();
});
document.addEventListener('mousemove',e=>{
  if(!player||!locked())return;
  player.angle+=e.movementX*.0026;
  player.pitch=clamp(player.pitch+e.movementY*.0026,-.65,.8);
  wake();
});

const transit=dom('div',null,'transit'),liftMenu=dom('div',null,'lift-menu');
const stairHint=dom('span',null,'stair-hint');tour.append(stairHint);stairHint.hidden=true;
const liftUse=action('Лифт · выбрать этаж (E)',openLift);
transit.append(liftUse,liftMenu);tour.append(transit);transit.hidden=liftMenu.hidden=true;
function nearLift(){
  if(!player)return false;
  const lobby=liftLobby(player.scene.floor),{x,y,grid}=player;
  return Math.hypot(x-lobby.x,y-lobby.y)<1.45&&
    grid.clearLine(grid.index(x,y),grid.index(lobby.x,lobby.y),grid.free);
}
function dismissLift(){
  liftMenu.hidden=true;liftUse.hidden=false;screen.focus();
}
function cancelWalkAction(e){
  if(!player)return;
  if(locked()){e.preventDefault();document.exitPointerLock()}
  else if(!liftMenu.hidden){e.preventDefault();dismissLift()}
}
tour.addEventListener('cancel',cancelWalkAction);
function openLift(){
  if(!nearLift())return;
  if(locked())document.exitPointerLock();
  stopControls();liftMenu.hidden=false;liftUse.hidden=true;liftMenu.replaceChildren();
  for(const f of plans){
    if(f.n===player.scene.floor.n)continue;
    liftMenu.append(action(f.n+' этаж',()=>{
      level.value=f.n;enterFloor(f,{...liftLobby(f),floor:f.n});
      dismissLift();
    }));
  }
  liftMenu.append(action('Отмена',dismissLift));
  liftMenu.firstElementChild.focus();
}
function arriveByStairs(lane){
  const p=player,next=floors.get(p.scene.floor.n+lane.sign);
  const t=next.arch.stairs[lane.i],[a,b,c,d,upper,lower,dir]=t;
  // Continue on the return flight at the same half-storey elevation.
  p.x=dir>0?c-.22:a+.22;
  p.y=dir===-lane.sign?(b+upper)/2:(lower+d)/2;
  p.scene=walkScene(next);p.grid=routeGrid(next);
  p.angle+=Math.PI;p.vx*=-1;p.vy*=-1;level.value=next.n;
}
function startExplore(){
  if(editing||tour.open)return;
  releaseWalk();
  liftMenu.hidden=true;liftUse.hidden=false;
  const f=floors.get(state.floor||plans[0].n);
  level.value=f.n;
  walkExit.textContent='К карте';
  screen.setAttribute('aria-label','Прогулка по офису. Управление — F1.');
  showWalkHint();
  tour.classList.add('exploring');
  tour.setAttribute('aria-label','Прогулка по офису · бета');
  tour.showModal();
  enterFloor(f,selectedObject());
  screen.focus();
}
function enterFloor(f,source){
  const grid=routeGrid(f),lobby=liftLobby(f);
  const origin=source?.floor===f.n?source:lobby;
  // A free patch behind a desk can be cut off by chairs. When possible
  // start exactly where the walk from the lift would end.
  const furniture=origin.kind==='seat'||origin.kind==='printer';
  let start=furniture&&floorRoute(f,lobby,origin,grid)?.points.at(-1);
  if(!start){
    const candidates=grid.nearby(origin,3);
    start=(candidates.find(o=>grid.wide[o.i])||candidates[0]||grid.nearby(lobby,2)[0])?.p;
  }
  if(!start){tour.close();status('Не удалось найти свободное место для старта.');return}
  stopControls();
  const [x,y]=start;
  player={x,y,grid,angle:0,pitch:.12,third:player?.third??false,phase:0,stride:0,air:0,vz:0,vx:0,vy:0,jumpQueued:false,crouch:player?.crouch||0,crouched:player?.crouched||false,running:player?.running||false,sprint:false,scene:walkScene(f)};
  syncPosture();
  let best=0;
  for(let i=0;i<32;i++){
    const angle=i*Math.PI/16;
    let d=.1;
    while(d<7&&reachable(x+Math.cos(angle)*d,y+Math.sin(angle)*d))d+=.1;
    if(d>best){best=d;player.angle=angle}
  }
  if(source?.kind==='seat')player.angle=Math.atan2(source.y-y,source.x-x);
  if(origin===lobby&&best>3){
    player.x+=Math.cos(player.angle)*1.8;
    player.y+=Math.sin(player.angle)*1.8;
  }
  walkInfo.textContent='Прогулка · бета';
  resizeExplore();
}
level.onchange=()=>{enterFloor(floors.get(Number(level.value)));dismissLift()};
function resizeExplore(){
  if(!player)return;
  const scale=Math.min(1.5,devicePixelRatio,1440/Math.max(screen.clientWidth,screen.clientHeight,1));
  screen.width=Math.max(1,Math.round(screen.clientWidth*scale));
  screen.height=Math.max(1,Math.round(screen.clientHeight*scale));
  showExplore();
}
window.addEventListener('resize',resizeExplore);
function switchCamera(){
  if(!player)return;
  player.third=!player.third;showExplore();
}
// Resolve static room outlines once. A label must be on the same side of
// the walls and closed thresholds as the player, even near a shared hall.
const walkPlaces=new WeakMap();
function indexWalkPlaces(f){
  // Door and room indices follow the drawing and the entrance photos.
  const entrance={'3-r0':4,'3-r3':7,'3-r2':8,'3-r17':36,'3-r25':38,'3-r26':39,
    '5-r3':2,'5-r0':4,'5-r5':5,'5-r6':6,'5-r23':35,'5-r26':37,'5-r25':38};
  const rooms=[],entries=[];
  const barriers=f.arch.lines.map(([a,b,c,d])=>[[a,b],[c,d]]);
  for(const [a,,b] of f.arch.doors)barriers.push([a,b]);
  const halls=[315,323,324,426,427,428,429,524,525,526,527];
  for(const room of roomSites){
    if(room.floor!==f.n||halls.includes(Number(room.label)))continue;
    const points=roomRings(room).flat();
    if(!points.length)continue;
    const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
    const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys);
    const walls=barriers.filter(([[x,y],[u,v]])=>Math.max(x,u)>=l&&Math.min(x,u)<=r&&Math.max(y,v)>=t&&Math.min(y,v)<=b);
    const note=room.id==='3-r17'?' · у стекла':room.id==='3-r24'?' · угловая часть':'';
    const title=(wetRooms.get(room.label)?.kind||'Каб.')+' '+room.label+note+(room.sign?' · на двери '+room.sign:'');
    rooms.push({room,l,r,t,b,walls,center:[room.x,room.y],title});
    const doorIndex=entrance[room.id];
    if(doorIndex===undefined)continue;
    const [a,,c]=f.arch.doors[doorIndex],x=(a[0]+c[0])/2,y=(a[1]+c[1])/2;
    const nx=a[1]-c[1],ny=c[0]-a[0],side=Math.sign((room.x-x)*nx+(room.y-y)*ny);
    const doors=f.visibleDoors.filter(([p,,q])=>p!==a&&distanceToSegment(x,y,...p,...q)<=2);
    const caption=room.sign?'Дверь '+room.sign+' · план '+room.label:'Вход в '+room.label+note;
    entries.push({x,y,mid:[x,y],doors,nx:nx*side,ny:ny*side,title:caption});
  }
  const places={rooms,entries};walkPlaces.set(f,places);return places;
}
function walkLocation({scene,grid,x,y,angle}){
  const i=grid.index(x,y);
  if(!grid.free[i])return '';
  const {rooms,entries}=walkPlaces.get(scene.floor)||indexWalkPlaces(scene.floor);
  for(const o of rooms){
    if(x<o.l||x>o.r||y<o.t||y>o.b)continue;
    const p=[x,y];
    if(containsRoomPoint(o.room,p)&&!o.walls.some(([a,b])=>crosses(p,o.center,a,b)))return o.title;
  }
  let best=.91,title='';
  for(const e of entries){
    const dx=e.x-x,dy=e.y-y,d2=dx*dx+dy*dy;
    if(d2>4||dx*e.nx+dy*e.ny<=0)continue;
    const facing=(dx*Math.cos(angle)+dy*Math.sin(angle))/Math.sqrt(d2);
    if(facing<=best)continue;
    const j=grid.index(e.x,e.y);
    if(!grid.free[j]||!grid.clearLine(i,j,grid.free))continue;
    if(e.doors.some(([a,,b])=>crosses([x,y],e.mid,a,b)))continue;
    best=facing;title=e.title;
  }
  return title;
}
function showExplore(){
  const p=player;
  transit.hidden=!nearLift();
  if(transit.hidden){liftMenu.hidden=true;liftUse.hidden=false}
  const lane=stairAt(p.scene.floor,p.x,p.y);
  const floor=p.scene.floor;
  const nearbyStairs=!lane&&floor.arch.stairs.find(t=>{
    const foot=stairLanding(t),grid=p.grid;
    return Math.hypot(p.x-foot.x,p.y-foot.y)<2.2&&
      grid.clearLine(grid.index(p.x,p.y),grid.index(foot.x,foot.y),grid.free);
  });
  // At the half-landing the destination floor is already loaded. On the
  // return flight the same staircase points back towards the departure.
  const flight=lane?.t||nearbyStairs;
  const returning=flight&&(p.vx||Math.cos(p.angle))*flight[6]<0;
  const direction=lane?(returning?-lane.sign:lane.sign):
    flight&&!returning?(p.y<(flight[4]+flight[5])/2?flight[6]:-flight[6]):0;
  const place=!direction&&!lane&&transit.hidden?walkLocation(p):'';
  stairHint.hidden=!direction&&!place;
  if(place&&stairHint.textContent!==place)stairHint.textContent=place;
  if(direction){
    const target=returning?floor.n:floor.n+direction;
    const text=floors.has(target)
      ? 'Лестница · '+(direction>0?'вверх':'вниз')+' на '+target+' этаж'
      : 'Крайний этаж · пройдите к соседнему маршу';
    if(stairHint.textContent!==text)stairHint.textContent=text;
  }
  p.height=(lane?lane.sign*lane.progress*1.6:0)+p.air;
  cameraButton.dataset.third=String(p.third);cameraButton.setAttribute('aria-pressed',String(p.third));
  const label=p.facing?'Спиной':'Лицом';
  if(faceButton.textContent!==label)faceButton.textContent=label;
  let back=0;
  if(p.third){
    const x=p.x,y=p.y,dx=-Math.cos(p.angle),dy=-Math.sin(p.angle);
    const [l,t,r,b]=floors.get(Number(level.value)).arch.lift.shaft;
    back=2.5;
    // Clip the whole camera ray against the padded wall, including end
    // caps and parallel approaches where a centre-line test misses it.
    function limit(a,b,u,v,width){
      const length=Math.hypot(u-a,v-b);if(!length)return;
      const c=(u-a)/length,s=(v-b)/length,pad=.075+width/2;
      let near=0,far=back;
      for(const [pos,dir,lo,hi] of [
        [(x-a)*c+(y-b)*s,dx*c+dy*s,-.075,length+.075],
        [(y-b)*c-(x-a)*s,dy*c-dx*s,-pad,pad]
      ]){
        if(Math.abs(dir)<1e-8){if(pos<lo||pos>hi)return;continue}
        const t=(lo-pos)/dir,q=(hi-pos)/dir;
        near=Math.max(near,Math.min(t,q));far=Math.min(far,Math.max(t,q));
        if(near>far)return;
      }
      back=near;
    }
    for(const [a,b,u,v,width] of p.scene.walls)limit(a,b,u,v,width);
    for(const [a,b,w,h] of p.scene.floor.arch.columns)limit(a-w/2,b,a+w/2,b,h);
    for(const box of cameraFurniture(p.scene).tall)limit(...box);
    for(const door of p.scene.floor.visibleDoors){
      limit(...door[0],...openDoorTip(door),.045);
      for(const [cx,cy] of doorJambs(door))limit(cx-.035,cy,cx+.035,cy,.07);
    }
    limit(l,t,r,t,0);limit(r,t,r,b,0);limit(r,b,l,b,0);limit(l,b,l,t,0);
  }
  // In narrow spaces a camera against the wall would clip through the head.
  // Separate thresholds avoid flickering between views at a doorway.
  const showEmployee=p.third&&back>=(p.nearWall?1.4:1.2);
  p.nearWall=p.third&&!showEmployee;
  if(!showEmployee)back=0;
  faceButton.hidden=!showEmployee;
  const cameraLabel=p.nearWall?'1-е лицо · авто':showEmployee?'3-е лицо':'1-е лицо';
  if(cameraButton.textContent!==cameraLabel){
    cameraButton.textContent=cameraLabel;
    const next=p.nearWall?'Оставить вид от первого лица':
      showEmployee?'Переключить на вид от первого лица':'Переключить на вид от третьего лица';
    cameraButton.setAttribute('aria-label',cameraLabel+'. '+next);
  }
  cameraButton.title=p.third&&!showEmployee?'У препятствия временно включён вид от первого лица':'Переключить камеру';
  const cx=p.x-back*Math.cos(p.angle),cy=p.y-back*Math.sin(p.angle);
  let eye=(showEmployee?2.45-.12*back:1.6)-.48*p.crouch;
  // Lower the camera smoothly under a lintel instead of switching views
  // every time the employee crosses an otherwise open doorway.
  const offset=p.height-(showEmployee ? .55*p.air : 0);
  for(const [a,,b] of p.scene.floor.visibleDoors){
    const distance=distanceToSegment(cx,cy,...a,...b);
    if(distance<1)eye=Math.min(eye,1.94-offset+Math.max(0,distance-.18)*1.6);
  }
  const pitch=p.pitch+(showEmployee?Math.atan2(eye-1.08+.48*p.crouch-.55*p.air,back)-.1:0);
  const pose={x:cx,y:cy,angle:p.angle,eye:eye+offset,pitch,back,showEmployee};
  if(!preferences.simple){
    try{
      if(renderer===undefined)renderer=createWorld();
      if(renderer){
        const w=screen.width,h=screen.height,focal=Math.min(w*.86,h*.92);
        renderer.drawScene(p.scene,pose,focal);
        view.clearRect(0,0,w,h);
        if(showEmployee)drawWalker(([x,y,z])=>{
          const front=(x-pose.x)*Math.cos(p.angle)+(y-pose.y)*Math.sin(p.angle);
          const right=(y-pose.y)*Math.cos(p.angle)-(x-pose.x)*Math.sin(p.angle);
          const depth=Math.max(.04,front*Math.cos(pitch)+(pose.eye-z)*Math.sin(pitch));
          return [w/2+right*focal/depth,h/2+((pose.eye-z)*Math.cos(pitch)-front*Math.sin(pitch))*focal/depth];
        },focal,back);
        return;
      }
    }catch(error){renderer?.release();renderer=null;world.hidden=true;console.warn('Режим Canvas',error)}
  }
  world.hidden=true;
  renderWalk(null,0,p.scene,pose);
}
// Cache bounds on the active scene, only when third person is used.
// Cabinets at head height constrain the camera just like partitions.
const cameraBounds=new WeakMap();
function cameraFurniture(scene){
  const cached=cameraBounds.get(scene.groups);
  if(cached)return cached;
  const tall=[];
  const groups=scene.groups.map(({x,y,parts})=>{
    let radius=0;
    for(const {panels} of parts){
      const ring=panels[0].points;
      for(const [a,b] of ring)radius=Math.max(radius,(a-x)**2+(b-y)**2);
      const [a,b,c,d]=ring;
      if(a[2]>=1.5)tall.push([(a[0]+b[0])/2,(a[1]+b[1])/2,(c[0]+d[0])/2,(c[1]+d[1])/2,Math.hypot(a[0]-b[0],a[1]-b[1])]);
    }
    return {x,y,parts,radius:Math.sqrt(radius)};
  });
  const bounds={groups,tall};
  cameraBounds.set(scene.groups,bounds);return bounds;
}
// The walker is drawn on the 2D layer in both renderers. Mask it only
// where a real furniture panel lies between the player and the camera.
function clipWalker(project,back){
  const p=player,c=Math.cos(p.angle),s=Math.sin(p.angle);
  const depth=([x,y])=>(p.x-x)*c+(p.y-y)*s;
  function cut(points,limit,sign){
    const out=[];
    let a=points.at(-1),u=depth(a)-limit;
    for(const b of points){
      const v=depth(b)-limit;
      if((u<0)!==(v<0))out.push(a.map((x,j)=>x+(b[j]-x)*u/(u-v)));
      if(v*sign>=0)out.push(b);
      a=b;u=v;
    }
    return out;
  }
  for(const g of cameraFurniture(p.scene).groups){
    const dx=p.x-g.x,dy=p.y-g.y,d=dx*c+dy*s;
    if(d+g.radius<=0||d-g.radius>=back||Math.abs(dx*s-dy*c)>g.radius+.5)continue;
    for(const {panels} of g.parts){
      let near=Infinity,far=-Infinity,left=Infinity,right=-Infinity;
      for(const [x,y] of panels[0].points){
        const d=(p.x-x)*c+(p.y-y)*s,u=(p.x-x)*s-(p.y-y)*c;
        near=Math.min(near,d);far=Math.max(far,d);left=Math.min(left,u);right=Math.max(right,u);
      }
      if(far<=0||near>=back||left>.5||right<-.5)continue;
      let mask=false;
      for(const {points} of panels){
        let ring=points;
        if(near<0)ring=cut(ring,0,1);
        if(far>back-.04&&ring.length)ring=cut(ring,back-.04,-1);
        if(ring.length<3)continue;
        const poly=ring.map(project);
        if(poly.every(([x,y])=>y>screen.height)||poly.every(([x,y])=>y<0))continue;
        // A box's front faces meet edge to edge, so clip once per box.
        let area=0,prev=poly.at(-1);
        for(const v of poly){area+=prev[0]*v[1]-v[0]*prev[1];prev=v}
        if(area<=0)continue;
        if(!mask){view.beginPath();view.rect(0,0,screen.width,screen.height);mask=true}
        view.moveTo(...poly[0]);
        for(let i=1;i<poly.length;i++)view.lineTo(...poly[i]);
        view.closePath();
      }
      if(mask)view.clip('evenodd');
    }
  }
}
// A single self-contained office worker, projected through the same camera as the floor.
// Both renderers use these joints. Feet stay at floor level when the knees bend.
function drawWalker(projectWorld,focal,back){
  const p=player,c=Math.cos(p.angle),s=Math.sin(p.angle),front=p.facing?-1:1;
  const crouch=p.crouch,step=Math.sin(p.phase)*p.stride,run=p.sprint&&!p.crouched?1:0;
  const bob=Math.abs(step)*(.025+.025*run),hip=.91-.37*crouch+bob;
  const lean=.12*crouch+.035*run*p.stride;
  const at=(u,v,z)=>projectWorld([p.x-s*u+c*v*front,p.y+c*u+s*v*front,z+p.height]);
  const scale=focal/Math.hypot(back,1.15);
  const shirt='#9dc4df',light='#d3e6f4',fold='#6893b6',pants='#303f56',skin='#c58863';
  function line(a,b,width,color){
    view.beginPath();view.moveTo(...a);view.lineTo(...b);view.lineWidth=width*scale;view.strokeStyle=color;view.stroke();
  }
  function path(d,color){view.fillStyle=color;view.fill(new Path2D(d))}
  function oval(x,y,rx,ry,color){view.fillStyle=color;view.beginPath();view.ellipse(x,y,rx,ry,0,0,Math.PI*2);view.fill()}
  function gradient(width,a,b,d){
    const g=view.createLinearGradient(-width,0,width,0);
    g.addColorStop(0,a);g.addColorStop(.38,b);g.addColorStop(1,d);return g;
  }
  view.save();view.lineCap='round';view.lineJoin='round';
  clipWalker(projectWorld,back);
  const shadow=at(0,0,-p.air+.012);
  oval(...shadow,.27*scale,.075*scale,'rgba(20,33,45,'+(.18/(1+3*p.air))+')');
  for(const side of [-1,1]){
    const swing=side*step,lift=Math.max(0,side*Math.cos(p.phase))*p.stride;
    const stride=swing*(.24+.09*run)*(1-.55*crouch);
    const ankle=.095+lift*(.11+.1*run)+.06*p.air;
    const knee=at(side*.105,.05+stride*.47+.29*crouch+.09*lift,(hip+ankle)/2+.05*lift);
    const shoe=at(side*.105,stride,ankle);
    line(at(side*.094,0,hip),knee,.178,side<0?'#384961':pants);
    line(knee,shoe,.139,side<0?pants:'#273449');
    const toe=at(side*.105,stride+.115,ankle-.029);
    line([shoe[0],shoe[1]+.019*scale],[toe[0],toe[1]+.019*scale],.117,'#a4a8aa');
    line(shoe,toe,.121,'#202938');
  }
  const neck=at(0,lean,hip+.55),waist=at(0,0,hip+.035);
  for(const side of [-1,1]){
    const swing=-side*step,arm=run*p.stride;
    const shoulder=at(side*.196,lean,hip+.462);
    const elbow=at(side*.253,lean-.035+swing*.15,hip+.205+.06*arm);
    const hand=at(side*.245,lean+.045+swing*.28+.15*arm+.12*crouch,hip-.035+.18*arm+.09*Math.max(0,swing));
    line(shoulder,elbow,.132,side<0?shirt:fold);
    line(elbow,hand,.106,side<0?'#93b7d4':'#7da5c4');
    const cuff=hand.map((v,i)=>v+.16*(elbow[i]-v));
    line(cuff,hand,.099,light);line(hand,[hand[0],hand[1]+.062*scale],.077,skin);
  }
  view.save();view.translate(...neck);view.scale(scale/100,Math.max(.15*scale,waist[1]-neck[1])/52);
  path('M-16 51 L16 51 L18 61 Q0 64 -18 61Z',pants);
  path('M-7 0 L-21 5 Q-25 7 -22 18 L-17 39 L-18 53 Q0 55 18 53 L17 39 L22 18 Q25 7 21 5 L7 0Z',gradient(22,fold,'#c2ddf0','#739cbf'));
  path('M-18 52 Q0 54 18 52 L18 55 Q0 57 -18 55Z','#302d32');
  path('M-6 -5 H6 V4 L0 8 L-6 4Z',skin);
  if(p.facing){
    path('M-8 0 L0 6 L8 0 L10 7 L4 12 L0 7 L-4 12 L-10 7Z',light);
    path('M-.5 8 H.5 V53 H-.5Z','#84a4bf');
    for(let i=14;i<51;i+=8)oval(0,i,.7,.7,'#f8fbff');
    path('M-8 1 L0 26 L8 1 L10 2 L1 29 H-1 L-10 2Z','#20577a');
    path('M-6 27 H6 V36 H-6Z','#f8fafc');
    path('M-6 27 H6 V29 H-6Z','#147b8b');
    path('M-5 30 H-1 V35 H-5Z M0 31 H5 V32 H0Z M0 33 H4 V34 H0Z','#6384a0');
    path('M-2 53 H2 V55 H-2Z','#aebbc4');
  }else{
    path('M-9 1 Q0 -3 9 1 L8 5 Q0 3 -8 5Z',light);
    path('M-21 14 Q0 16 21 14 Q0 18 -21 14 M-2 16 L0 34 L1 16Z','#87abc8');
    path('M-8 2 Q0 5 8 2 L8 3 Q0 6 -8 3Z','#245473');
  }
  view.restore();
  const head=at(0,lean+.015,hip+.69);
  line(neck,head,.113,skin);
  view.save();view.translate(...head);view.scale(scale/100,scale/100);
  for(const side of [-1,1])oval(side*10,1,1.9,3.2,skin);
  path('M-10 -6 Q0 -17 10 -6 L9 7 Q6 14 0 14 Q-6 14 -9 7Z',gradient(11,'#ba7856','#edb78c','#bf815f'));
  if(p.facing){
    path('M-11 0 Q-16 -14 -5 -15 Q5 -20 11 -10 L10 1 L7 -7 Q1 -5 -7 -6Z','#382f30');
    for(const side of [-1,1]){
      const x=side*4.4;oval(x,0,4.3,3.3,'#334052');oval(x,0,3.5,2.5,'#edd0b1');oval(x,.1,1,1.25,'#363138');
    }
    path('M-1 -1 H1 V0 H-1Z','#334052');
    path('M0 1 L-1.6 5 H1Z','#bf7957');
    path('M-3.6 7 Q0 9 3.6 7 Q0 11 -3.6 7','#804e43');
  }else{
    path('M-11 1 Q-15 -12 -6 -15 Q6 -19 11 -10 Q13 -4 10 3 L7 11 Q0 9 -7 11 L-10 3Z',gradient(12,'#302b2d','#51413b','#2c282c'));
    path('M-9 -6 Q-5 -14 5 -12 Q-3 -10 -9 -6','#615049');
  }
  view.restore();view.restore();
}
function stepExplore(now){
  freeFrame=0;
  if(!player||!tour.open)return;
  const p=player,dt=Math.min(.05,(now-lastTick)/1000);lastTick=now;
  const key=k=>Number(held.has(k));
  p.angle+=(key('ArrowRight')-key('ArrowLeft'))*dt*2;
  p.pitch=clamp(p.pitch+(key('ArrowDown')-key('ArrowUp'))*dt,-.45,.55);
  const forward=key('KeyW')-key('KeyS')-(stick?.y||0),side=key('KeyD')-key('KeyA')+(stick?.x||0);
  const target=Number(p.crouched);
  const delta=matchMedia('(prefers-reduced-motion: reduce)').matches?1:dt*5;
  p.crouch+=clamp(target-p.crouch,-delta,delta);
  const sprint=p.running||key('ShiftLeft')||key('ShiftRight');
  p.sprint=sprint;
  if(forward||side)p.facing=forward<0;
  const pace=p.crouched?.9:sprint?5:1.75;
  const length=Math.max(1,Math.hypot(forward,side));
  const ux=(Math.cos(p.angle)*forward-Math.sin(p.angle)*side)/length;
  const uy=(Math.sin(p.angle)*forward+Math.cos(p.angle)*side)/length;
  const jumping=p.jumpQueued||held.has('Space')||held.has('TouchJump');
  p.jumpQueued=false;
  if(!p.air){
    // Retain landing velocity only for consecutive hops.
    if(!jumping||!p.landed||p.crouched){
      p.vx=ux*pace;p.vy=uy*pace;
    }else if(ux||uy){
      p.vx+=ux*.55;p.vy+=uy*.55;
    }
    p.landed=false;
    if(jumping)p.vz=4.2;
  }
  if(p.air||p.vz>0){
    // Accelerate along the requested direction without cancelling lateral momentum.
    const gain=clamp(pace-(p.vx*ux+p.vy*uy),0,dt*9);
    p.vx+=ux*gain;p.vy+=uy*gain;
    const scale=Math.max(1,Math.hypot(p.vx,p.vy)/7.5);
    p.vx/=scale;p.vy/=scale;
    p.air=Math.max(0,p.air+p.vz*dt-8*dt*dt);
    p.vz-=16*dt;
    if(!p.air&&p.vz<=0){p.vz=0;p.landed=true}
  }
  const dx=p.vx*dt,dy=p.vy*dt;
  const x=p.x,y=p.y;
  const steps=Math.ceil(Math.hypot(dx,dy)/.06);
  for(let i=0;i<steps;i++){
    if(reachable(p.x+dx/steps,p.y))p.x+=dx/steps;else p.vx=0;
    if(reachable(p.x,p.y+dy/steps))p.y+=dy/steps;else p.vy=0;
    if(stairAt(p.scene.floor,p.x,p.y)?.progress>.965)break;
  }
  const distance=Math.hypot(p.x-x,p.y-y);
  const lane=stairAt(p.scene.floor,p.x,p.y);
  if(lane&&lane.progress>.965&&distance>0)arriveByStairs(lane);
  p.phase+=distance*5.4;
  const targetStride=distance>0?Math.min(1,distance/Math.max(.001,dt*1.4)):0;
  p.stride+=clamp(targetStride-p.stride,-dt*8,dt*8);
  showExplore();
  if(held.size||stick||p.air||p.vz||p.landed||p.crouch!==target||p.stride>0)freeFrame=requestAnimationFrame(stepExplore);
}
function wake(){
  if(!freeFrame){lastTick=performance.now();freeFrame=requestAnimationFrame(stepExplore)}
}
function stopControls(){
  if(player)Object.assign(player,{air:0,vz:0,vx:0,vy:0,landed:false,jumpQueued:false});
  held.clear();look=stick=null;knob.style.transform='';
  cancelAnimationFrame(freeFrame);freeFrame=0;
}
window.addEventListener('blur',stopControls);
tour.addEventListener('keydown',e=>{
  if(!player||walkGuide.open||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='F1'){e.preventDefault();if(!e.repeat)showWalkGuide();return}
  if(e.key==='Escape'){cancelWalkAction(e);return}
  if(e.target===level||!liftMenu.hidden)return;
  // Keep native button activation and scene shortcuts separate.
  if(e.code==='Space'&&e.target.closest?.('button'))return;
  if(e.code==='KeyE'&&nearLift()){e.preventDefault();openLift();return}
  if(e.code==='Space'){e.preventDefault();if(!e.repeat)startJump('Space');return}
  if(e.code==='KeyC'){e.preventDefault();if(!e.repeat)toggleCrouch();return}
  if(e.code==='KeyV'){e.preventDefault();if(!e.repeat)switchCamera();return}
  if(!['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','ShiftLeft','ShiftRight'].includes(e.code))return;
  if(!locked()&&!e.code.startsWith('Shift'))help.hidden=true;
  e.preventDefault();held.add(e.code);wake();
});
window.addEventListener('keyup',e=>held.delete(e.code));
screen.tabIndex=0;
screen.onpointerdown=e=>{
  if(!player||look||locked()||e.button!==0||!liftMenu.hidden)return;
  screen.focus();try{screen.setPointerCapture(e.pointerId)}catch{}look={id:e.pointerId,x:e.clientX,y:e.clientY};
};
screen.onpointermove=e=>{
  if(!player||locked()||look?.id!==e.pointerId)return;
  help.hidden=true;
  player.angle+=(e.clientX-look.x)*.006;
  player.pitch=clamp(player.pitch+(e.clientY-look.y)*.005,-.45,.55);
  look.x=e.clientX;look.y=e.clientY;wake();
};
screen.onlostpointercapture=()=>{look=null};
pad.onpointerdown=e=>{
  if(stick||!player||!liftMenu.hidden||e.button!==0)return;
  help.hidden=true;
  try{pad.setPointerCapture(e.pointerId)}catch{}stick={id:e.pointerId,x:0,y:0};pad.onpointermove(e);wake();
};
pad.onpointermove=e=>{
  if(stick?.id!==e.pointerId)return;
  const r=pad.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
  const length=Math.max(34,Math.hypot(x,y));
  stick.x=x/length;stick.y=y/length;
  knob.style.transform='translate('+stick.x*34+'px,'+stick.y*34+'px)';
};
pad.onlostpointercapture=()=>{stick=null;knob.style.transform=''};
