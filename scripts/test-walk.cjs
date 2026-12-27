// Isolated browser smoke test. Optional captures use a temporary profile and synthetic data.
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process');
const source=fs.readFileSync('office-map.html','utf8');
const {injectProbe,withProfile}=require('./browser-fixture.cjs');
const mode=process.argv[2]||'test';
const exe=require('./browser-path.cjs');
function run(mode){
 const check=(v,m)=>{if(!v)throw Error(m)};
 update();
 if(mode==='workplace'||mode==='layers'){exerciseWorkplace(mode);return}
 if(mode==='buttons'){exerciseControls();return}
 if(mode==='network'||mode==='network-mobile'){exerciseNetwork();return}
 if(mode.startsWith('drawing')){exerciseDrawing(mode);return}
 if(mode.startsWith('survey-')){exerciseSurveyLayer(mode);return}
 if(mode==='cards'){exerciseCards();return}
 if(mode.startsWith('route')||mode.startsWith('focus')||mode==='ports'||mode==='rooms'){
  const tap=(x,y)=>{const r=canvas.getBoundingClientRect();drag={id:71,moved:false};canvas.onpointerup({pointerId:71,button:0,clientX:r.left+x,clientY:r.top+y})};
  selectDesign('ios');changeFloor(3);state.rooms=true;draw();
  for(const key of Object.keys(designs)){
   selectDesign(key);
   check(getComputedStyle(rooms).overflowY==='visible','nested scroll '+key);
  }
  selectDesign('ios');
  if(mode==='ports'){networkList();return}
  if(mode==='rooms'){if(root.classList.contains('compact'))navToggle.click();rooms.scrollIntoView({block:'start'});return}
  paint();
  const a=roomSites.find(o=>o.label==='301'),b=fieldRoom;
  const marker=hits.find(h=>h.o===a);check(marker,'room badge');
  tap(marker.x,marker.y);check(state.selection===a.id&&state.zoom>1,'tap room zoom');
  if(mode.startsWith('focus'))return;
  paint();
  const zoom=state.zoom;
  const blank=[[1,1],[1,canvas.clientHeight-1],[canvas.clientWidth-1,1]].find(p=>!nearest(...p)&&!deskUnder(...p));
  check(blank,'blank area');tap(...blank);check(!state.selection&&state.zoom===zoom,'blank clears without reset');
  changeFloor(0);state.rooms=true;paint();
  const stacked=hits.find(h=>h.o?.kind==='room');check(stacked,'stacked labels');
  tap(stacked.x,stacked.y);check(state.floor===stacked.o.floor&&state.zoom>1,'building to room');
  changeFloor(3);routeToggle.click();
  paint();const first=hits.find(h=>h.o?.kind==='room');check(first,'visible start');tap(first.x,first.y);
  check(routeStart===first.o&&pickingEnd,'select room on map');
  el('.route-clear').click();
  const pick=(select,id)=>{select.value=id;select.onchange()};
  pick(originSelect,a.id);pick(destinationSelect,b.id);
  check(routeLegs.length===2&&!pickingEnd&&!pickingStart,'two room legs');
  check(Object.values(guidedView(routeLegs[1],routeLegs[1].length)).every(Number.isFinite),'arrival pose');
  el('.route-legs button:last-child').click();check(state.floor===5,'second leg');
  el('.route-swap').click();check(routeStart===b&&routeDesk===a.id&&routeLegs.length===2,'reverse');
  const desk=seats().find(s=>s.room===b.id&&!isStand(s));
  choose(desk);check(!routing&&state.selection===desk.id,'ordinary selection ends route');
  routeToggle.click();pick(originSelect,a.id);pick(destinationSelect,roomSites.find(o=>o.label==='302').id);
  check(routeLegs.length===1,'same floor rooms');
  routeToggle.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  check(!routing&&!routeLegs.length&&routePanel.hidden,'escape');
  routeToggle.click();pick(originSelect,a.id);pick(destinationSelect,b.id);
  if(mode.endsWith('mobile'))picker.open=true;
  const r=routeToggle.getBoundingClientRect();
  check(r.width&&r.y>=0&&r.bottom<=innerHeight&&routeToggle.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'route exit covered');
  check(canvas.clientHeight>=160,'map too small');
  for(const animation of walkButton.getAnimations())animation.finish();
  const walkStyle=getComputedStyle(walkButton);
  check(!walkButton.disabled&&walkStyle.color!==walkStyle.backgroundColor&&walkStyle.backgroundColor!=='rgba(0, 0, 0, 0)','walk contrast');
  return;
 }
 if(mode.startsWith('map'))return;
 if(mode==='review'){reviewQueue();return}
 if(mode==='menu-mobile'){navToggle.click();return}
 if(mode==='dark'){themeChoice.value='dark';savePreferences();registry();return}
 if(mode.startsWith('admin-')){
  startEditing();choose(seats().find(s=>s.room===fieldRoom.id&&!isStand(s)),true);
  if(mode==='admin-full-mobile'){
   const c=el('.edit-level');c.value='full';c.dispatchEvent(new Event('change'));
   const visible=b=>{const r=b.getBoundingClientRect();return r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
   check(visible(el('.panelhead .jump'))&&visible(el('[data-edit=commit]')),'card or save covered');
   el('.panelhead .jump').click();check(visible(reopen),'cannot reopen card');
   expandTools.click();check(visible(el('[data-edit=empty]')),'cannot add desk');expandTools.click();
   reopen.click();check(visible(el('.seat-tabs button')),'tabs covered');
   el('.seat-tabs').children[2].click();check(seatView.index===2,'phone network tab');
   el('.seat-tabs').children[0].click();
  }
  if(mode==='admin-tools')el('.seat-tabs').children[1].click();
  return;
 }
 if(mode.startsWith('registry')){
  startEditing();registry();
  const dlg=root.querySelector('dialog[open]'),table=dlg.querySelector('table');
  check(table.rows.length>1&&dlg.scrollWidth<=dlg.clientWidth+1,'registry width');
  return;
 }
 if(mode==='admin'){startEditing();choose(seats().find(s=>s.room===fieldRoom.id&&!isStand(s)),true);return}
 if(mode.startsWith('staff')){
  const data=staffPlans();
  document.head.querySelectorAll('style').forEach(n=>n.remove());
  document.body.replaceChildren();
  const main=document.createElement('main');main.id='workspace';document.body.append(main);
  const view=document.createElement('div');main.append(view);
  for(const name of ['site','directory']){
   const link=document.createElement('link');link.rel='stylesheet';link.href='/'+name+'.css';document.head.append(link);
  }
  import('/directory.mjs').then(({showDirectory})=>{
   const third=data.find(f=>f.floor===3),twins=third.places.filter(p=>p.room==='313');
   third.places.push({...twins[0],kind:'person',title:'Только первая зона'});
   showDirectory(view,data,'Тестовый просмотр',{room:twins[1].roomId});
   const info=view.querySelector('.way-info');
   check(info.textContent.includes(twins[1].hint)&&!info.textContent.includes('Только первая зона'),'room link isolation');
   info.querySelector('button').click();
   const q=view.querySelector('input');q.value='513';q.dispatchEvent(new Event('input'));
   view.querySelector('.way-list button').click();
   const from=info.querySelector('select');from.value='3';from.onchange();
   check(info.textContent.includes('Поднимитесь на 5 этаж'),'change floor at lift');
   from.value=third.places.find(p=>p.room==='301').roomId;from.onchange();
   check(view.querySelector('polyline')&&info.querySelectorAll('.way-legs button').length===2,'employee room route');
   info.querySelector('.way-legs button:last-child').click();check(view.querySelector('polyline'),'arrival leg');
   const same=info.querySelector('select');same.value=data.find(f=>f.floor===5).places.find(p=>p.room==='500').roomId;same.onchange();
   check(view.querySelector('polyline')&&!info.querySelector('.way-legs'),'same floor employee route');
   view.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
   check(!view.querySelector('polyline'),'employee escape');
   const svg=view.querySelector('svg'),zoom=view.querySelector('.way-map .way-buttons').children;
   zoom[2].click();const full=svg.getAttribute('viewBox');zoom[1].click();check(full!==svg.getAttribute('viewBox'),'zoom in');
   zoom[0].click();check(full===svg.getAttribute('viewBox'),'zoom out');
   info.querySelector('button').click();
   check(q.value==='513'&&!view.classList.contains('has-place'),'return to search');
   q.value='no-match';q.dispatchEvent(new Event('input'));
   view.querySelector('aside small button').click();check(!q.value&&view.querySelector('.way-list button'),'empty results recovery');
   q.value='513';q.dispatchEvent(new Event('input'));
   view.querySelector('.way-list button').click();
   requestAnimationFrame(()=>{document.title=view.querySelector('polyline')&&document.documentElement.scrollWidth<=innerWidth?'DIRECTORY_OK':'FAIL route or width'});
  });return;
 }
 const sceneRoom=/^walk-(\d{3})$/.exec(mode)?.[1];
 if(sceneRoom){const r=roomSites.find(o=>o.label===sceneRoom);check(r,'walk room '+sceneRoom);changeFloor(r.floor);choose(r,true,null,true)}
 preferences.simple=mode!=='gpu'&&!sceneRoom;
 explore.click();
 check(tour.open&&player&&explore.textContent.includes('Бета'),'start');
 check(!tour.querySelector('.walk-avatar'),'old picker');
 if(mode==='gpu'||sceneRoom)check(!world.hidden,'WebGL renderer unavailable');
 if(sceneRoom){check(!stairHint.hidden&&stairHint.textContent.includes(sceneRoom),'WebGL room number');check(!player.third&&player.scene.floor.n===Number(sceneRoom[0]),'room walk in first person');showExplore();return}
 if(mode==='test'||mode==='mobile'){
  // Space activates the focused button. Jumping belongs to the scene.
  const press=(target,key,code,mods={})=>target.dispatchEvent(new KeyboardEvent('keydown',{key,code,bubbles:true,cancelable:true,...mods}));
  check(tour.querySelector('.walk-help').getBoundingClientRect().width>0,'no first-walk gesture hint');
  cameraButton.focus();
  check(press(cameraButton,' ','Space')&&!held.has('Space')&&!player.jumpQueued,'camera button stole Space for jump');
  check(press(cameraButton,'v','KeyV',{ctrlKey:true})&&!player.third,'browser shortcut changed camera');
  screen.focus();
  check(!press(screen,' ','Space')&&held.has('Space')&&player.jumpQueued,'scene Space');
  stopControls();
  const requestLock=screen.requestPointerLock,angle=player.angle;
  let locks=0;
  try{
   screen.requestPointerLock=()=>{locks++};
   screen.onpointerdown({pointerType:'mouse',button:0,pointerId:71,clientX:40,clientY:50});
   screen.onpointermove({pointerId:71,clientX:62,clientY:50});
   check(!locks&&player.angle!==angle,'ordinary drag should look without locking the cursor');
  }finally{screen.requestPointerLock=requestLock;stopControls()}
  const exitLock=document.exitPointerLock;
  let released=false;
  try{
   Object.defineProperty(document,'pointerLockElement',{value:screen,configurable:true});
   document.exitPointerLock=()=>{released=true};
   check(!press(screen,'Escape','Escape')&&released&&tour.open,'Escape closed walk with locked cursor');
  }finally{delete document.pointerLockElement;document.exitPointerLock=exitLock}
  const guide=el('.walk-guide');
  press(screen,'w','KeyW');
  check(held.has('KeyW')&&!press(screen,'F1','F1')&&guide?.open&&!held.size&&!freeFrame,'F1 did not pause movement');
  check(guide.textContent.includes(matchMedia('(pointer:coarse)').matches?'круг':'WASD'),'guide input methods');
  guide.querySelector('.walk-resume').click();
  check(tour.open&&!guide.open&&document.activeElement===screen,'resume exploration');
  const f=player.scene.floor;
  enterFloor(f,{...liftLobby(f),floor:f.n});
  check(!press(screen,'e','KeyE')&&!liftMenu.hidden&&document.activeElement===liftMenu.firstElementChild,'lift focus');
  check(!press(document.activeElement,'Escape','Escape')&&liftMenu.hidden&&tour.open&&document.activeElement===screen,'Escape left the lift and walk');
  openLift();
  check(!tour.dispatchEvent(new Event('cancel',{cancelable:true}))&&liftMenu.hidden&&tour.open,'mobile back in lift');
 }
 if(mode==='mobile'){
  check(innerWidth===390,'viewport');
  for(const node of [walkBar,posture,pad,el('.walk-exit')]){
   const r=node.getBoundingClientRect();
   check(r.width>0&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,'clipped '+node.className);
  }
  // Exercise the real CSS viewport of the mobile fixture in both orientations.
  const exit=el('.walk-exit'),resize=(w,h)=>{
   frameElement.width=w;frameElement.height=h;frameElement.getBoundingClientRect();
   check(innerWidth===w&&innerHeight===h,'mobile size '+w);
   if(player)resizeExplore();
  };
  const faults=[],guideButton=tour.querySelector('.walk-guide-button'),guide=el('.walk-guide');
  const sizes=[[320,420],[420,320],[320,568],[360,640],[390,780],[480,300],[568,320],[640,360],[768,820]];
  function reachableButton(e,name){
   const b=e.getBoundingClientRect();
   if(!b.width||b.left<0||b.top<0||b.bottom>innerHeight||b.right>innerWidth||
      !e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))faults.push(name+' '+innerWidth);
  }
  const f=player.scene.floor;
  enterFloor(f);showWalkHint();
  for(const [w,h] of sizes){
   resize(w,h);
   const h1=el('.walk-help'),b=h1.getBoundingClientRect(),p=pad.getBoundingClientRect();
   check(b.width>0&&b.top>=0&&h1.scrollWidth<=h1.clientWidth+1&&(b.left>=p.right||b.bottom<=p.top),'clipped controls hint '+w);
   reachableButton(guideButton,'controls');
   guideButton.click();
   check(guide.open&&guide.scrollWidth<=guide.clientWidth+1,'walk guide too wide '+w);
   reachableButton(guide.querySelector('.walk-resume'),'resume');
   guide.querySelector('.walk-resume').click();
  }
  enterFloor(f,{...liftLobby(f),floor:f.n});liftUse.click();
  for(const [w,h] of sizes){
   resize(w,h);
   for(const node of [level,cameraButton,pad,runButton,jumpButton,squat,exit,guideButton,...liftMenu.children])reachableButton(node,node.className||node.textContent);
   const p=pad.getBoundingClientRect(),l=transit.getBoundingClientRect();
   if(Math.min(p.right,l.right)>Math.max(p.left,l.left)&&Math.min(p.bottom,l.bottom)>Math.max(p.top,l.top))faults.push('lift overlaps pad '+w);
  }
  check(stairHint.hidden,'room number in lift');
  liftMenu.lastElementChild.click();
  enterFloor(floors.get(3),siteById.get('3-r24'));
  for(const [w,h] of sizes){
   resize(w,h);
   for(const third of [false,true]){
    player.third=third;showExplore();
    const p=stairHint.getBoundingClientRect();
    check(p.width>0&&p.x>=0&&p.right<=w&&p.bottom<=h&&stairHint.textContent.includes('313'),'room hint '+w);
    for(const node of [level,cameraButton,...(faceButton.hidden?[]:[faceButton]),runButton,jumpButton,squat,exit,guideButton])reachableButton(node,node.textContent);
    for(const node of [walkBar,posture,pad,exit,guideButton,transit]){
     const b=node.getBoundingClientRect();
     if(Math.min(p.right,b.right)>Math.max(p.left,b.left)&&Math.min(p.bottom,b.bottom)>Math.max(p.top,b.top))faults.push('hint overlaps '+node.className+' '+w);
    }
   }
  }
  // Native dialog close events can arrive after a new session opens.
  exit.click();explore.click();tour.dispatchEvent(new Event('close'));
  if(!tour.open||!player||!tour.classList.contains('exploring'))faults.push('reopened exploration lost');
  exit.click();routeToggle.click();
  originSelect.value='lift:3';originSelect.onchange();
  destinationSelect.value=roomSites.find(o=>o.label==='301').id;destinationSelect.onchange();
  const scheduled=new Set(),request=window.requestAnimationFrame,cancel=window.cancelAnimationFrame;
  window.requestAnimationFrame=fn=>{const id=request(fn);if(fn===walkTick)scheduled.add(id);return id};
  window.cancelAnimationFrame=id=>{scheduled.delete(id);cancel(id)};
  try{
   for(let i=0;i<4;i++){
    walkButton.click();tour.dispatchEvent(new Event('close'));
    if(!tour.open||!walkScenes.length||player||scheduled.size!==1)faults.push('reopened tour '+i);
    if(!stairHint.hidden||guideButton.getClientRects().length||guide.open)faults.push('walk controls in guided tour');
    reachableButton(pauseWalk,'pause');reachableButton(exit,'exit');
    exit.click();
   }
   tour.dispatchEvent(new Event('close'));
   if(scheduled.size||freeFrame||walkScenes.length||player)faults.push('leaked animation');
  }finally{window.requestAnimationFrame=request;window.cancelAnimationFrame=cancel}
  check(!faults.length,faults.join(', '));
  routeToggle.click();resize(390,780);explore.click();
 }
 if(mode==='test'){
  // Context events are dispatched by the canvas itself. An idle player
  // needs a frame both to paint the fallback and to resume WebGL.
  const lost=new Event('webglcontextlost',{cancelable:true});
  world.dispatchEvent(lost);
  check(lost.defaultPrevented&&renderer===null&&world.hidden&&freeFrame,'WebGL loss');
  stopControls();
  world.dispatchEvent(new Event('webglcontextrestored'));
  check(renderer===undefined&&freeFrame,'WebGL restoration');
  stopControls();
  for(const n of [3,4,5]){
   level.value=n;level.onchange();check(player.scene.floor.n===n,'floor');
   const f=player.scene.floor;
   check(player.scene.faces.every(face=>face.points.flat().every(Number.isFinite)),'finite wall geometry');
   for(const [a,,b] of f.visibleDoors){
    const x=(a[0]+b[0])/2,y=(a[1]+b[1])/2;
    check(player.scene.faces.some(face=>face.points.every(p=>p[2]===2.06)&&inside([x,y],face.points)),'missing lintel');
   }
   check(!player.third,'default first person');switchCamera();check(player.third,'optional third person');switchCamera();
   held.add('KeyW');held.add('ShiftLeft');lastTick=100;stepExplore(140);
   check(player.sprint,'run');stopControls();
   player.facing=true;player.stride=1;player.phase=1;player.crouch=1;showExplore();
   player.crouch=0;player.air=.25;showExplore();
   check(screen.width&&screen.height,'screen');
  }
  const [a,,b]=player.scene.floor.arch.doors[0],angle=Math.atan2(b[1]-a[1],b[0]-a[0])+Math.PI/2;
  for(const d of [-.6,-.12,0,.12,.6]){
   Object.assign(player,{x:(a[0]+b[0])/2+d*Math.cos(angle),y:(a[1]+b[1])/2+d*Math.sin(angle),angle,air:0,third:true});
   showExplore();
  }
  tour.close();check(!tour.open,'exit');
 }else if(mode!=='back'&&mode!=='gpu'){
  player.facing=true;player.phase=.95;player.stride=.7;
  if(mode==='crouch')player.crouch=1;
  showExplore();
 }
}
const probe='try{('+run.toString()+')('+JSON.stringify(mode)+');document.title="PASS"}catch(e){document.title="FAIL "+e.message+" "+e.stack}';
const tests=mode.startsWith('drawing')||mode.startsWith('survey-')||['buttons','cards','workplace','layers','network','network-mobile'].includes(mode)?fs.readFileSync('scripts/controls.fixture.js','utf8'):'';
const page=injectProbe(source,tests+'\n'+probe);
const narrow='<!doctype html><style>*{margin:0;border:0}</style><iframe src="/phone" width="390" height="780" onload="document.title=this.contentDocument.title"></iframe>';
const server=http.createServer((req,res)=>{
 if(['/site.css','/directory.css','/directory.mjs'].includes(req.url)){
  res.setHeader('Content-Type',req.url.endsWith('css')?'text/css':'text/javascript');return res.end(fs.readFileSync('firebase-host/public'+req.url));
 }
 const phone=mode==='staff-mobile'?narrow.replace('onload="document.title=this.contentDocument.title"','onload="setInterval(()=>document.title=this.contentDocument.title,50)"'):narrow;
 res.setHeader('Content-Type','text/html;charset=utf-8');res.end(req.url==='/'&&(mode==='mobile'||mode.endsWith('-mobile'))?phone:['/','/phone'].includes(req.url)?page:'')
});
server.listen(0,'127.0.0.1',()=>{
 const png=process.argv.includes('--screenshot')?path.join(fs.mkdtempSync(path.join(os.tmpdir(),'atlas-shot-')),'walk.png'):null;
 const args=['--headless=new','--disable-background-networking','--no-first-run','--no-default-browser-check','--window-size='+(mode==='mobile'?'420,820':'1000,720'),'--virtual-time-budget=1500','--dump-dom'];
 if(png)args.push('--screenshot='+png);
 if(mode.endsWith('-mobile'))args.push('--window-size=390,844');
 if(['admin','admin-tools','staff','buttons','map-wide','drawing','drawing-door','survey-layer','survey-room'].includes(mode)||mode.startsWith('drawing-field')&&!mode.endsWith('-mobile'))args.push('--window-size=1440,900');
 if(mode==='gpu'||mode.startsWith('walk-'))args.push('--enable-unsafe-swiftshader','--use-angle=swiftshader');
 else args.push('--disable-gpu');
 const proc=withProfile('walk',dir=>spawn(exe,[...args,'--user-data-dir='+dir,'http://127.0.0.1:'+server.address().port+'/'],{windowsHide:true,stdio:['ignore','pipe','ignore']}));
 let out='';proc.stdout.on('data',v=>out+=v);
 const timer=setTimeout(()=>proc.kill(),45000);
 proc.on('close',()=>{clearTimeout(timer);server.close();const title=out.match(/<title>([^<]*)<\/title>/)?.[1];console.log(title||'No browser output');if(png)console.log(png);process.exitCode=title===(mode.startsWith('staff')?'DIRECTORY_OK':'PASS')?0:1});
});
