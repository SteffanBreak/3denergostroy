// Offline browser checks for navigation, public projections and printer placement.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url'),{spawnSync}=require('node:child_process');

function checks(){
 const errors=[];
 const check=(ok,label)=>{if(!ok)errors.push(label)};
 const published=directoryData(staffPlans());
 const room=(label,data=published)=>data.flatMap(f=>f.places).find(p=>p.kind==='room'&&p.room===label);
 const missing=published.flatMap(f=>f.places.filter(p=>p.kind==='room'&&!p.path.length).map(p=>p.roomId));
 check(missing.length===1&&missing[0]==='3-r24','Only the unverified corner of 313 may be disconnected');
 for(const [from,to,max] of [['302','303',16],['405','403',10]]){
  const floor=published.find(f=>f.floor===Number(from[0]));
  const path=between(floor,room(from).path,room(to).path);
  check(path.length>=2&&measureLeg({points:path}).length<=max,'Detour '+from+' to '+to);
 }
 // A publication with no links must still route using its known segments.
 const old=structuredClone(published);
 for(const f of old){delete f.links;delete f.via}
 const legacy=directoryData(old);
 const path=between(legacy[0],room('301',legacy).path,room('302',legacy).path);
 check(path.length>1,'Legacy paths missing');
 const root=document.createElement('div');document.body.append(root);
 showDirectory(root,published,'Test',{room:room('513').roomId});
 const info=root.querySelector('.way-info'),drawing=root.querySelector('svg');
 const line=drawing.querySelector('polyline');
 const pins=[...drawing.querySelectorAll('.way-pin')].filter(pin=>pin.querySelector('text').textContent!=='513');
 for(const pin of pins){
  const box=pin.querySelector('rect'),inverse=pin.transform.baseVal.consolidate().matrix.inverse();
  for(let d=0;d<line.getTotalLength();d+=.05){
   if(!box.isPointInFill(line.getPointAtLength(d).matrixTransform(inverse)))continue;
   check(false,'Room label covers route to 513');break;
  }
 }
 function from(id){const pick=info.querySelector('select');pick.value=id;pick.onchange()}
 function framed(label){
  const line=drawing.querySelector('polyline'),box=drawing.viewBox.baseVal;
  check(line&&[...line.points].every(p=>p.x>=box.x&&p.x<=box.x+box.width&&p.y>=box.y&&p.y<=box.y+box.height),label);
 }
 from(room('301').roomId);
 check(info.textContent.includes('Поднимитесь на 5 этаж')&&info.textContent.includes('до лифта'),'Departure guidance');
 framed('Departure leg outside frame');
 info.querySelector('.way-legs button:last-child').click();
 check(!/Поднимитесь|Спуститесь|до лифта/.test(info.textContent)&&/от лифта/i.test(info.querySelector('span:last-of-type').textContent),'Repeated transfer on arrival');
 framed('Arrival leg outside frame');
 from(room('512').roomId);
 const nearWidth=drawing.viewBox.baseVal.width;
 framed('Same-floor route outside frame');
 root.querySelector('.way-map .way-buttons').lastElementChild.click();
 check(nearWidth<drawing.viewBox.baseVal.width,'Local route should be framed more tightly than the whole floor');
 from('3-r24');
 check(!drawing.querySelector('polyline')&&info.textContent.includes('не подтверждён'),'Unverified entrance');
 root.remove();

 state.floor=4;state.mode='model';
 const floor=floors.get(4),target=roomSites.find(r=>r.label==='410'),grid=routeGrid(floor);
 check(!printerFits(floor.liftTarget.x,floor.liftTarget.y),'Printer inside lift');
 const [a,,b]=floor.visibleDoors[0];
 check(!printerFits((a[0]+b[0])/2,(a[1]+b[1])/2,true),'Stand in doorway');
 check(!printerFits(...openDoorTip(floor.visibleDoors[0])),'Printer on open leaf');
 const spot=grid.nearby(target,3).find(({p:[x,y],distance,i})=>
  distance>1&&grid.wide[i]&&corners(x,y,0,-.7,-.5,.7,.5).every(p=>containsRoomPoint(target,p)));
 const [x,y]=spot.p;
 check(printerFits(x,y,true),'Valid stand placement');
 editing=true;registerSeat(target,'test-desk',x,y,0,'empty');
 check(!routeGrid(floor).free[spot.i],'Route grid stale after adding a desk in edit mode');
 editing=false;
 for(const stand of [false,true]){
  const id='printer-4-1';
  const profile=stand?{...standProfile(),devices:[{...device('printer',1),publicTitle:'Test'}]}:undefined;
  applyLayout({rows:[],printers:[{id,floor:4,x,y,stand,profile,publicTitle:'Test'}]});
  check(!printerFits(x,y),'Printer overlap');
  const p=staffPlans().find(f=>f.floor===4).places.find(p=>p.kind==='printer');
  check(p?.path.length>1&&!p.toRoom&&Math.hypot(p.path.at(-1)[0]-x,p.path.at(-1)[1]-y)<1,'Direct approach '+(stand?'stand':'printer'));
 }
 applyLayout({rows:[]});
 for(const s of seats()){
  if(!isStand(s))s.profile.publicTitle='Sample contact';
  for(const d of s.profile.devices)if(d.type==='printer')d.publicTitle='Sample printer';
 }
 const start=performance.now(),full=directoryData(staffPlans()),time=Math.round(performance.now()-start);
 const bytes=new TextEncoder().encode(JSON.stringify(full)).length;
 check(bytes<750000,'Directory size exceeds host limit');
 for(const data of full){
  const grid=routeGrid(floors.get(data.floor));
  const cells=[...new Set([...data.places.flatMap(p=>p.path),...data.via].map(p=>grid.index(...p)))];
  check(data.links.length<=4096,'Too many links on floor '+data.floor);
  check(data.links.every(([a,b])=>grid.free[cells[a]]&&grid.free[cells[b]]&&grid.clearLine(cells[a],cells[b],grid.free)),
   'Invalid public segment on floor '+data.floor);
 }
 return {errors,bytes,time,links:full.map(f=>f.links.length)};
}

const exe=process.env.ATLAS_BROWSER||path.join(process.env.ProgramFiles||'','Google','Chrome','Application','chrome.exe');
const read=name=>fs.readFileSync(name,'utf8');
const src=read('office-map.html'),directory=read('firebase-host/public/directory.mjs').replaceAll('export function','function');
const anchor='new ResizeObserver(draw).observe(canvas);update();';
const guard='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:">';
const probe=`(()=>{try{${directory}
 document.title='TEST_'+encodeURIComponent(JSON.stringify((${checks.toString()})()));
}catch(e){document.title='TEST_'+encodeURIComponent(JSON.stringify({errors:[e.stack]}))}})();`;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-wayfinding-'));
try{
 const file=path.join(dir,'test.html');
 fs.writeFileSync(file,src.replace('<head>','<head>'+guard).replace(anchor,()=>anchor+probe));
 const run=spawnSync(exe,['--headless=new','--disable-background-networking','--disable-gpu','--no-first-run','--no-default-browser-check',
  '--user-data-dir='+path.join(dir,'profile'),'--dump-dom',pathToFileURL(file).href],{encoding:'utf8',timeout:60000,maxBuffer:16*1024*1024});
 if(run.error)throw run.error;
 const result=run.stdout.match(/<title>TEST_([^<]+)<\/title>/)?.[1];
 if(!result)throw Error('Browser did not complete navigation checks');
 const report=JSON.parse(decodeURIComponent(result));console.log(report);
 if(report.errors.length)process.exitCode=1;
}finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:180})}
