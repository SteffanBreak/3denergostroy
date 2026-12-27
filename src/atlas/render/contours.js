// Partition floor space from the room labels, with closed doors as boundaries.
// The architecture is static, so build and trace each floor only once.
const roomContours=new Map();
function roomAtOverview(sx,sy){
  if(!state.floor||!state.rooms||!['plan','model'].includes(state.mode)||state.zoom>1.6)return null;
  const f=floors.get(state.floor),{x,y}=floorPoint(sx,sy);
  const candidates=f.targets.filter(o=>o.kind==='room'&&Math.hypot(x-o.x,y-o.y)<5);
  if(candidates.some(o=>!roomContours.has(o.id)))traceRooms(f);
  const wet=candidates.find(o=>wetRooms.has(o.label)&&inside([x,y],wetRooms.get(o.label).ring));if(wet)return wet;
  return candidates.find(o=>!wetRooms.has(o.label)&&containsRoomPoint(o,[x,y]));
}
function traceRooms(f){
  const [left,top,right,bottom]=f.bounds,step=.075;
  const width=Math.ceil((right-left)/step)+2,height=Math.ceil((bottom-top)/step)+2;
  const cells=new Int16Array(width*height),queue=[];
  const index=(x,y)=>Math.round((y-top)/step)*width+Math.round((x-left)/step);
  const point=i=>[left+(i%width-.5)*step,top+(Math.floor(i/width)-.5)*step];
  function barrier([a,b],[c,d],radius){
    const count=Math.max(1,Math.ceil(Math.hypot(c-a,d-b)/(step*.45)));
    const reach=Math.ceil(radius/step);
    for(let j=0;j<=count;j++){
      const mid=index(a+(c-a)*j/count,b+(d-b)*j/count);
      for(let dy=-reach;dy<=reach;dy++)for(let dx=-reach;dx<=reach;dx++){
        if(dx*dx+dy*dy<=reach*reach)cells[mid+dy*width+dx]=-1;
      }
    }
  }
  for(const [x,y,u,v,w] of f.arch.lines)barrier([x,y],[u,v],w/2);
  for(const [hinge,,closed] of f.arch.doors)barrier(hinge,closed,.07);
  f.boundary.forEach((p,i)=>barrier(p,f.boundary[(i+1)%f.boundary.length],.07));
  const rooms=f.targets.filter(o=>o.kind==='room');
  rooms.forEach((o,n)=>{
    const seed=index(o.x,o.y);
    for(let r=0;r<=10;r++)for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){
      const i=seed+y*width+x;
      if(cells[i]!==0||!inside(point(i),f.boundary))continue;
      cells[i]=n+1;queue.push(i);return;
    }
  });
  const borders=rooms.map(()=>new Map());
  for(let head=0;head<queue.length;head++){
    const i=queue[head],owner=cells[i];
    for(const next of [i-1,i+1,i-width,i+width]){
      if(cells[next]===0){cells[next]=owner;queue.push(next)}
    }
  }
  for(const i of queue){
    const owner=cells[i],edges=borders[owner-1];
    const edge=(a,b)=>{
      if(!edges.has(a))edges.set(a,[]);
      edges.get(a).push(b);
    };
    if(cells[i-width]!==owner)edge(i,i+1);
    if(cells[i+1]!==owner)edge(i+1,i+width+1);
    if(cells[i+width]!==owner)edge(i+width+1,i+width);
    if(cells[i-1]!==owner)edge(i+width,i);
  }
  borders.forEach((edges,n)=>{
    const loops=[];
    while(edges.size){
      const start=edges.keys().next().value,ring=[];
      let i=start,previous=0;
      do{
        const list=edges.get(i);
        if(!list)break;
        const next=list.pop();
        if(!list.length)edges.delete(i);
        if(next-i!==previous)ring.push(point(i));
        previous=next-i;i=next;
      }while(i!==start);
      if(ring.length>=3)loops.push(ring);
    }
    // Smooth only the displayed outline, within one raster cell. Keep the
    // original architectural barriers for navigation and collision checks.
    function simplify(points){
      let max=step*1.05,split=-1;
      for(let j=1;j<points.length-1;j++){
        const d=distanceToSegment(...points[j],...points[0],...points.at(-1));
        if(d>max){max=d;split=j}
      }
      if(split<0)return [points[0],points.at(-1)];
      return [...simplify(points.slice(0,split+1)).slice(0,-1),...simplify(points.slice(split))];
    }
    roomContours.set(rooms[n].id,loops.map(r=>simplify([...r,r[0]]).slice(0,-1)).filter(r=>r.length>=3));
  });
}
function roomRings(o){
  const wet=wetRooms.get(o.label);if(wet)return [wet.ring];
  if(!roomContours.has(o.id))traceRooms(floors.get(o.floor));
  const rings=roomContours.get(o.id)||[];
  if(rings.length)return rings;
  const zone=roomZones.get(o.id),fallback=o===fieldRoom?survey.boundary:zone?.roomIds.length===1?zone.boundary:null;
  return fallback?[fallback]:[];
}
function containsRoomPoint(o,point){return roomRings(o).reduce((yes,ring)=>inside(point,ring)?!yes:yes,false)}
function outlineRoom(cam){
  const selected=selectedObject(),o=selected?.kind==='room'?selected:hovered;
  if(o?.kind!=='room'||o.floor!==state.floor)return;
  const rings=roomRings(o);
  const color=glowInput.value,active=o===selected;
  ctx.save();ctx.lineJoin='round';ctx.beginPath();
  for(const ring of rings){
    ring.forEach(([x,y],i)=>{
      const p=cam.p(x,y,state.mode==='plan'?0:.05);
      if(i)ctx.lineTo(...p);else ctx.moveTo(...p);
    });
    ctx.closePath();
  }
  ctx.fillStyle=color+(active?'1c':'12');ctx.fill('evenodd');
  ctx.strokeStyle='#14354fc9';ctx.lineWidth=active?3.5:2.5;ctx.stroke();
  ctx.strokeStyle=color;ctx.lineWidth=active?1.8:1.2;ctx.stroke();
  ctx.restore();
}
const motion=()=>!preferences.still&&!preferences.simple&&!matchMedia('(prefers-reduced-motion:reduce)').matches;
function transitionScene(){
 cameraTween=null;hoverRoom(null);
 if(motion()&&!editing)canvas.animate([{opacity:.55,scale:'.985'},{opacity:1,scale:'1'}],{duration:200,easing:'ease-out'});
}
