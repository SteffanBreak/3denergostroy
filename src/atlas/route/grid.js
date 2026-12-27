const routePanel=el('.route-controls'),routeToggle=el('.route-toggle');
const routeStartButton=el('.route-start'),routeMessage=el('.route-message');
let routing=false,pickingStart=false,pickingEnd=false,routeStart=null,routeDesk=null,routeLegs=[];

function distanceToSegment(x,y,a,b,c,d){
  const dx=c-a,dy=d-b;
  const t=clamp(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1),0,1);
  return Math.hypot(x-a-t*dx,y-b-t*dy);
}

function routeGrid(f){
  // The review panel can run before a dragged or newly added desk is saved.
  if(!editing&&gridsByFloor.has(f.n))return gridsByFloor.get(f.n);
  const step=.12,[left,top,right,bottom]=f.bounds;
  const width=Math.ceil((right-left)/step),height=Math.ceil((bottom-top)/step);
  const free=new Uint8Array(width*height);
  const point=i=>[left+(i%width+.5)*step,top+(Math.floor(i/width)+.5)*step];
  // Rasterize the boundary one row at a time, including concave sections.
  for(let row=0;row<height;row++){
    const y=top+(row+.5)*step,cuts=[];
    f.boundary.forEach(([a,b],i)=>{
      const [c,d]=f.boundary[(i+1)%f.boundary.length];
      if((b>y)!==(d>y))cuts.push(a+(c-a)*(y-b)/(d-b));
    });
    cuts.sort((a,b)=>a-b);
    const index=x=>row*width+clamp(Math.ceil((x-left)/step-.5),0,width);
    for(let i=1;i<cuts.length;i+=2)free.fill(1,index(cuts[i-1]),index(cuts[i]));
  }
  const walls=f.arch.lines;
  function block(x1,y1,x2,y2,contains){
    const fromX=Math.max(0,Math.floor((x1-left)/step)),toX=Math.min(width-1,Math.floor((x2-left)/step));
    const fromY=Math.max(0,Math.floor((y1-top)/step)),toY=Math.min(height-1,Math.floor((y2-top)/step));
    for(let row=fromY;row<=toY;row++)for(let col=fromX;col<=toX;col++){
      const i=row*width+col;
      if(free[i]&&contains(...point(i)))free[i]=0;
    }
  }
  for(const [a,b,c,d,w] of walls){
    const pad=w/2+.12;
    block(Math.min(a,c)-pad,Math.min(b,d)-pad,Math.max(a,c)+pad,Math.max(b,d)+pad,
      (x,y)=>distanceToSegment(x,y,a,b,c,d)<pad);
  }
  const rectangle=(a,b,c,d)=>block(a,b,c,d,(x,y)=>x>=a&&x<=c&&y>=b&&y<=d);
  // A leaf can lie entirely between two rows of centres. Cover the full
  // cell, the 45 mm leaf, its 12 mm end cap and rounding to centimetres.
  const leafPad=step*Math.SQRT1_2+.045/2+.012+.008;
  for(const door of f.visibleDoors){const a=door[0],b=openDoorTip(door),pad=leafPad;
    block(Math.min(a[0],b[0])-pad,Math.min(a[1],b[1])-pad,Math.max(a[0],b[0])+pad,Math.max(a[1],b[1])+pad,(x,y)=>distanceToSegment(x,y,...a,...b)<pad);
  }
  for(const [x,y,w,d] of f.arch.columns)rectangle(x-w/2-.12,y-d/2-.12,x+w/2+.12,y+d/2+.12);
  const [a,b,c,d]=f.arch.lift.shaft;
  rectangle(a,b,c,d);
  for(const [x,y,u,v] of f.arch.stairs)rectangle(x,y,u,v);
  for(const o of floorPrinters())if(o.floor===f.n){
    const [w,d]=printerHalfSize(o);
    rectangle(o.x-w-.1,o.y-d-.1,o.x+w+.1,o.y+d+.1);
  }
  for(const o of planFurniture(f))o.paths.forEach(obstacle);
  // Use the same footprints as the map for cupboards, meeting tables and seats.
  for(const zone of surveyedZones.filter(z=>z.floor===f.n)){
    for(const [i,[kind,x,y,w,angle]] of zone.fixtures.entries()){
      if(kind==='board'||removedFurniture.has('fixture-'+zone.floor+'-'+zone.key+'-'+i))continue;
      const d=kind==='meeting'?.71:kind==='cabinet'?.43:kind==='visitor'?.42:.36;
      obstacle(corners(x,y,angle,-w/2,-d/2,w/2,d/2));
    }
  }
  for(const o of furnitureObjects.values()){
    if(o.floor!==f.n||removedFurniture.has(o.id)||o.id.startsWith('fixture-')||o.chairOf)continue;
    for(const m of o.solids)if(m.z<1.6&&m.z+m.h>.10)obstacle(m.corners);
  }
  function obstacle(outline){
    if(!outline)return;
    const xs=outline.map(p=>p[0]),ys=outline.map(p=>p[1]),pad=.09;
    block(Math.min(...xs)-pad,Math.min(...ys)-pad,Math.max(...xs)+pad,Math.max(...ys)+pad,
      (x,y)=>inside([x,y],outline)||outline.some(([u,v],i)=>distanceToSegment(x,y,u,v,...outline[(i+1)%outline.length])<pad));
  }
  for(const seat of seats().filter(s=>s.floor===f.n)){
    stationFootprint(seat).forEach(obstacle);
  }
  function nearby(target,radius){
    const candidates=[];
    const cx=Math.floor((target.x-left)/step),cy=Math.floor((target.y-top)/step),r=Math.ceil(radius/step);
    for(let row=Math.max(0,cy-r);row<=Math.min(height-1,cy+r);row++)
    for(let col=Math.max(0,cx-r);col<=Math.min(width-1,cx+r);col++){
      const i=row*width+col;if(!free[i])continue;
      const p=point(i),distance=Math.hypot(p[0]-target.x,p[1]-target.y);
      if(distance<=radius)candidates.push({i,distance,p});
    }
    const {x,y}=target;
    const local=walls.filter(([a,b,c,d])=>Math.min(a,c)<=x+radius&&Math.max(a,c)>=x-radius&&Math.min(b,d)<=y+radius&&Math.max(b,d)>=y-radius);
    return candidates.sort((a,b)=>a.distance-b.distance).filter(({p})=>!local.some(([a,b,c,d])=>crosses([x,y],p,[a,b],[c,d])));
  }
  // Check every crossed cell, including both neighbours at a diagonal corner.
  function clearLine(a,b,passable){
    let i=a;
    const dx=b%width-a%width,dy=Math.floor(b/width)-Math.floor(a/width);
    const sx=Math.sign(dx),sy=Math.sign(dy)*width;
    let u=1,v=1;
    while(i!==b){
      const diff=u*Math.abs(dy)-v*Math.abs(dx);
      if(!diff&&(!passable[i+sx]||!passable[i+sy]))return false;
      if(diff<=0){i+=sx;u+=2}
      if(diff>=0){i+=sy;v+=2}
      if(!passable[i])return false;
    }
    return true;
  }
  // Prefer a margin on all sides. Retain the original cells for tight doorways.
  const wide=new Uint8Array(free.length);
  for(let i=width;i<free.length-width;i++){
    if(i%width&&i%width!==width-1&&free[i]&&free[i-1]&&free[i+1]&&free[i-width]&&free[i+width]&&
      free[i-width-1]&&free[i-width+1]&&free[i+width-1]&&free[i+width+1])wide[i]=1;
  }
  function index(x,y){
    const col=Math.floor((x-left)/step),row=Math.floor((y-top)/step);
    return col<0||row<0||col>=width||row>=height?-1:row*width+col;
  }
  const grid={free,wide,width,point,nearby,clearLine,index};
  if(!editing)gridsByFloor.set(f.n,grid);
  return grid;
}

function floorRoute(f,from,to,grid,trees){
  const candidates=o=>{
    if(o.kind==='printer'){
      const [w,d]=printerHalfSize(o),reach=.36;
      return grid.nearby(o,Math.hypot(w,d)+reach).filter(({p:[x,y]})=>
        Math.hypot(Math.max(0,Math.abs(x-o.x)-w),Math.max(0,Math.abs(y-o.y)-d))<=reach);
    }
    const near=grid.nearby(o,o.kind==='seat'?1.15:.32);
    if(o.kind==='seat'){
      // An open entrance or an unpartitioned hall can put the shortest
      // endpoint outside the desk's room. Prefer its own side. An unsigned
      // glass office (505) may have no labelled contour around the desk.
      const room=locationRoom(o);
      const inside=room&&near.filter(q=>containsRoomPoint(room,q.p));
      if(inside?.length)return inside;
    }
    if(near.length||o.kind!=='room')return near;
    const more=grid.nearby(o,1.15);
    return more.filter(cell=>cell.distance<=more[0].distance+.18);
  };
  const starts=candidates(from),ends=candidates(to);
  for(const cells of [grid.wide,grid.free]){
    const origins=starts.filter(o=>cells[o.i]);
    if(from.kind!=='seat'&&from.kind!=='room'&&from.kind!=='printer')origins.splice(1);
    const path=traceRoute(f,grid,cells,origins,ends.filter(o=>cells[o.i]),trees);
    if(path)return path;
  }
  return null;
}
// For a single route stop at the first reachable goal. During publication
// keep the order of the full search from the lift, once per clearance.
function routeTree(width,free,origins,goals){
  const previous=new Int32Array(free.length).fill(-1),queue=new Int32Array(free.length);
  let count=0;
  const cols=[1,-1,0,0,1,1,-1,-1],rows=[0,0,width,-width,width,-width,width,-width];
  // Start and finish on accessible sides of desks instead of behind them.
  for(const {i} of origins){previous[i]=i;queue[count++]=i}
  for(let cursor=0;cursor<count;cursor++){
    const i=queue[cursor],col=i%width;
    if(goals?.has(i))return {previous,end:i};
    for(let k=0;k<8;k++){
      const dx=cols[k],dy=rows[k];
      if(col+dx<0||col+dx>=width)continue;
      const next=i+dx+dy;
      if(!free[next]||previous[next]!==-1)continue;
      if(dx&&dy&&(!free[i+dx]||!free[i+dy]))continue;
      previous[next]=i;queue[count++]=next;
    }
  }

  if(goals)return {previous};
  const rank=new Int32Array(free.length);
  for(let j=0;j<count;j++)rank[queue[j]]=j+1;
  return {previous,rank,start:origins[0].i};
}
function traceRoute(f,grid,free,origins,ends,trees){
  const {width,point}=grid;
  if(!origins.length||!ends.length)return null;
  let previous,end;
  if(trees&&origins.length===1){
    let tree=trees.get(free);
    if(tree?.start!==origins[0].i){
      tree=routeTree(width,free,origins);
      trees.set(free,tree);
    }
    previous=tree.previous;
    for(const {i} of ends)if(tree.rank[i]&&(end===undefined||tree.rank[i]<tree.rank[end]))end=i;
  }else{
    ({previous,end}=routeTree(width,free,origins,new Set(ends.map(o=>o.i))));
  }
  if(end===undefined)return null;
  const cells=[end];
  for(let i=end;i!==previous[i];){i=previous[i];cells.push(i)}
  cells.reverse();
  const points=[point(cells[0])];
  for(let i=0;i<cells.length-1;){
    let j=i+1;
    while(j+1<cells.length&&grid.clearLine(cells[i],cells[j+1],free))j++;
    points.push(point(cells[j]));i=j;
  }
  return {floor:f.n,points};
}

function liftLobby(f){
  const [left,right]=f.arch.lift.entry;
  return {x:(left+right)/2,y:f.arch.lift.shaft[1]-.5};
}
