// Responsive IT map checks and optional screenshots. Only the loopback fixture supplies data.
const fs=require('node:fs'),http=require('node:http'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process');
const source=fs.readFileSync('office-map.html','utf8');
const {injectProbe}=require('./browser-fixture.cjs');
const mode=process.argv[2]||'test',capture=mode!=='test';
const sizes={wide:[1440,900],mobile:[390,780],menu:[390,780],small:[320,568],camera:[390,780],dark:[1024,740],tablet:[768,800],landscape:[844,390],search:[390,780],results:[1280,800],panel:[1024,768],route:[390,780],fifth:[320,640],glass:[375,812],liquid:[390,780],ios:[375,812],phone:[375,812],tiny:[568,320],liquidSmall:[844,390],liquidTablet:[768,800],short:[690,380],menuClosed:[390,780]};
if(capture&&!Object.hasOwn(sizes,mode))throw Error('Unknown capture mode');
async function runInterface(role,shot){
 const check=(v,msg)=>{if(!v)throw Error(msg)};
 const box=e=>e.getBoundingClientRect(),visible=e=>e?.checkVisibility()&&box(e).width&&box(e).height;
 const fits=(e,label)=>{
  check(visible(e),'not visible '+label);
  const r=box(e);
  check(r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1,'clipped '+label+' '+JSON.stringify(r));
  check(e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'covered '+label);
 };
 const key=(e,k,other={})=>e.dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true,...other}));
 const search=value=>{query.focus();query.value=value;query.dispatchEvent(new Event('input',{bubbles:true}))};
 const floorsOnMap=()=>[...root.querySelectorAll('[data-floor]')].filter(visible);
 const modes=el('.modes');
 const details=()=>versionButton.closest('details');
 const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
 root.classList.add('still');
 if(shot==='dark'){themeChoice.value='dark';savePreferences()}
 const skin=shot.startsWith('liquid')?'liquid':shot;
 if(Object.hasOwn(designs,skin))designPicker.querySelector('[data-style='+skin+']').click();
 changeFloor(3);
 if(shot){
  if(shot==='menu'){navToggle.click();if(details())details().open=true}
  if(shot==='camera')cameraMore.click();
  if(shot==='menuClosed')navToggle.click();
  if(shot==='search')search('313');
  if(shot==='results')search('кабинет 30');
  if(shot==='route')routeToggle.click();
  if(shot==='panel')choose(roomSites.find(r=>r.label==='301'));
  if(shot==='fifth')changeFloor(5);
  await tick();
  const room=rooms.querySelector('button'),floor=floorsOnMap()[0];
  const metrics={width:innerWidth,head:Math.round(box(head).height),modes:Math.round(box(modes).height),floorRows:new Set(floorsOnMap().map(e=>box(e).top)).size,firstRoom:room&&Math.round(box(room).top),commands:[...nav.querySelectorAll('.nav-command')].filter(visible).length,freeHeight:Math.round(Math.min(box(dock).top,floor&&floor.closest('.quick')&&box(floor).top>box(modes).bottom?box(floor.parentElement).top:Infinity)-box(modes).bottom)};
  parent.document.body.dataset.metrics=JSON.stringify(metrics);
  return;
 }
 const verify=()=>{
  check(document.documentElement.scrollWidth<=innerWidth+1,'page wider than viewport');
  check(root.querySelectorAll('[data-floor]').length===plans.length+1,'duplicate floor buttons');
  check(floorsOnMap().length===plans.length+1,'hidden floor selector');
  for(const b of floorsOnMap())fits(b,b.title);
  for(const e of [navToggle,query,el('[data-mode=model]'),el('[data-mode=plan]'),roomTour,cameraMore,routeToggle])fits(e,e.className||e.textContent);
  check(Math.abs(box(roomTour).top-box(el('[data-mode=model]')).top)<8,'room selector wrapped');
  check(box(roomTour).width>=90,'room selector unreadable');
  if(innerWidth<=700){
   const floorLine=innerHeight<=500&&innerWidth>=540?modes:routeToggle;
   check(Math.abs(box(floorsOnMap()[0]).top-box(floorLine).top)<12,'second row below map');
   check(box(dock).top-box(modes).bottom>=Math.min(220,innerHeight*.3),'map crowded');
  }
  check(floorsOnMap().filter(b=>b.getAttribute('aria-pressed')==='true').length===1,'active floor');
 };
 await tick();verify();
 for(const style of Object.keys(designs)){
  selectDesign(style);
  try{verify()}catch(e){throw Error(style+' '+e.message)}
 }
 selectDesign('office');
 const profileButton=el('.profile-toggle'),themeButton=el('.theme-toggle');
 check(!!profileButton===(role!=='local'),'unexpected profile control');
 if(profileButton){
  profileButton.click();await tick();
  check(profileButton.getAttribute('aria-expanded')==='true','profile button state');
  const exit=el('.profile-menu button');
  fits(exit,'exit in profile');
  key(exit,'Escape');await tick();
  check(profileButton.getAttribute('aria-expanded')==='false'&&document.activeElement===profileButton,'close profile and return focus');
 }
 check(themeButton?.getAttribute('aria-pressed')===String(root.dataset.theme==='dark'),'theme state before click');
 const light=root.dataset.theme==='light';
 themeButton.click();
 check(themeButton.getAttribute('aria-pressed')===String(light)&&light===(root.dataset.theme==='dark'),'theme state after click');
 themeButton.click();appearanceToggle.click();
 key(appearanceToggle,'Escape');await tick();
 check(appearancePanel.hidden&&document.activeElement===appearanceToggle,'return to appearance button');
 if(innerWidth>=1200)check(box(routeToggle).top<=box(modes).top+20,'route far from map modes');
 if(root.classList.contains('compact'))navToggle.click();
 await tick();
 check(new Set(floorsOnMap().map(e=>box(e).top)).size===1,'expanded floor menu needs one row');
 check(returnButton.isConnected&&!Array.from(nav.querySelectorAll('.nav-title')).some(t=>t.textContent==='Отображение'),'orphaned navigation');
 check(!details().open&&!visible(versionButton)&&details().contains(explore),'secondary tools not grouped');
 check(!visible(explore)&&explore.textContent.includes('Бета'),'beta status');
 for(const k of ['people','network','inventory','stock','review'])check(visible(el('[data-command='+k+']')),'missing command '+k);
 if(innerHeight>=750)fits(filter,'room filter');
 if(innerWidth>=1000&&innerHeight>=750){
  const rows=[...rooms.querySelectorAll('button')].filter(b=>visible(b)&&box(b).bottom<=box(nav).bottom);
  for(const row of rows){
   const label=box(row.querySelector('span'));
   check(label.top>=box(row).top&&label.bottom<=box(row).bottom,'room description overlaps next row');
  }
  check(box(el('[data-command=people] span')).height<25,'shortcut wrapped mid-word');
  check(rows.length>=5,'fewer than five rooms on a laptop');
  rooms.lastElementChild.scrollIntoView({block:'end'});
  fits(filter,'room search after scrolling');fits(navToggle,'floor menu after scrolling');
  rooms.scrollTop=0;
 }
 layerBox.open=true;
 const roomSwitch=el('.layers input[value=rooms]');
 if(!roomSwitch.checked)roomSwitch.click();
 cleanButton.click();roomSwitch.click();roomSwitch.click();
 check(roomSwitch.checked&&!cleanView,'enabling room labels must exit clean view');
 el('.layers input[value=people]').click();
 const resetLayers=el('.reset-layers');
 check(!!resetLayers,'missing layer reset');resetLayers.click();
 check(!state.people&&state.rooms&&!state.marks,'layer reset');
 layerBox.open=false;nav.scrollTop=0;
 details().querySelector('summary').click();
 check(visible(explore)&&visible(versionButton)&&visible(el('[data-command=help]')),'secondary tools lost');
 check(Boolean(el('[data-command=publish]'))===(role!=='viewer'),'role-specific command');
 details().open=false;
 const level5=floorButtons.querySelector('[data-floor="5"]');
 const level4=floorButtons.querySelector('[data-floor="4"]');
 level4.focus();key(level4,'ArrowRight');check(document.activeElement===level5,'focus next floor');
 level5.click();await tick();verify();
 check(state.floor===5&&[...roomTour.options].some(o=>o.value==='model-513'),'detailed 513 missing');
 roomTour.value='model-513';roomTour.onchange();check(state.mode==='room','open detailed room');
 check(el('[data-mode=model]').getAttribute('aria-pressed')==='true','3D mode for detailed room');
 if(innerWidth===390&&role==='admin'){
  // A pair of pointermove events represents one two-finger pan. At
  // either zoom limit the first event must not permanently rescale it.
  foldPanel();for(const a of canvas.getAnimations())a.finish();
  const r=box(canvas),cx=r.left+r.width/2,cy=r.top+r.height/2;
  const finger=(type,id,x)=>canvas.dispatchEvent(new PointerEvent(type,{
   pointerType:'touch',pointerId:id,clientX:cx+x,clientY:cy,button:0,bubbles:true
  }));
  const issues=[];
  canvas.setPointerCapture=()=>{}; // Synthetic pointers have no native capture.
  try{
   for(const zoom of [.55,1,8]){
    Object.assign(state,{zoom,panX:21,panY:-9});
    finger('pointerdown',1,-40);finger('pointerdown',2,40);
    for(const dx of [16,-16,0]){
     finger('pointermove',2,40+dx);finger('pointermove',1,-40+dx);
     if(Math.abs(state.zoom-zoom)>.001||Math.abs(state.panX-21-dx)>.01||Math.abs(state.panY+9)>.01)issues.push('pan at '+zoom);
    }
    finger('pointerup',1,-40);finger('lostpointercapture',1,-40);
    const x=state.panX;finger('pointermove',2,56);
    check(Math.abs(state.panX-x-16)<.01,'remaining touch cannot pan');
    finger('pointercancel',2,56);
    check(!contacts.size&&!pinch&&!drag,'stale touch after cancel');
   }
  }finally{delete canvas.setPointerCapture;recenter()}
  // A card can open under the released finger. Only a tap still over
  // the canvas may generate a compatibility click (including double tap).
  const release=(clientX,clientY)=>canvas.dispatchEvent(new TouchEvent('touchend',{
   cancelable:true,changedTouches:[new Touch({identifier:1,target:canvas,clientX,clientY})]
  }));
  const b=box(level5);
  if(release(b.left+b.width/2,b.top+b.height/2))issues.push('tap through map controls');
  check(document.elementFromPoint(cx,cy)===canvas,'map covered by '+document.elementFromPoint(cx,cy)?.className);
  if(!release(cx,cy))issues.push('normal map tap suppressed');
  check(!issues.length,issues.join(', '));
 }
 changeFloor(3);await tick();
 cameraMore.click();check(visible(cleanButton)&&visible(el('[data-tool=left]')),'camera options hidden');
 fits(cleanButton,'hide labels');cleanButton.click();check(cleanView,'toggle labels');
 if(!visible(cleanButton))cameraMore.click();cleanButton.click();
 if(!visible(cleanButton))cameraMore.click();key(cameraMore,'Escape');
 check(!visible(cleanButton)&&document.activeElement===cameraMore,'camera close and focus');
 routeToggle.click();await tick();fits(routeToggle,'route close');check(routing,'open route');
 key(routeToggle,'Escape');await tick();check(!routing,'close route');verify();
 key(document.body,'k',{code:'KeyK',metaKey:true});check(document.activeElement===query,'search shortcut');
 check(!suggestions.hidden&&suggestions.querySelectorAll('[role=option]').length>=3,'empty search on keyboard focus');
 search('кабинет 30');
 const roomsFound=[...suggestions.querySelectorAll('[data-room]')];
 check(roomsFound.length>=5&&roomsFound[0].dataset.room==='301'&&roomsFound[1].dataset.room==='302','natural room order');
 search('313');
 check(query.getAttribute('role')==='combobox'&&suggestions.getAttribute('role')==='listbox','search semantics');
 const choices=suggestions.querySelectorAll('[role=option]');
 check(choices.length>=2&&choices[0].textContent!==choices[1].textContent,'distinct room names');
 key(query,'ArrowDown');key(query,'ArrowDown');
 check(query.getAttribute('aria-activedescendant')===choices[1].id&&choices[1].getAttribute('aria-selected')==='true','active result');
 key(query,'Escape');await tick();check(suggestions.hidden&&!query.hasAttribute('aria-activedescendant'),'dismiss results');
 search('313');spotlight.querySelector('button').click();
 check(!el('.status select')&&!suggestions.hidden,'single list for ambiguous matches');
 key(query,'ArrowDown');
 const expected=suggestions.querySelector('[aria-selected=true]').textContent;
 spotlight.querySelector('button').focus();spotlight.querySelector('button').click();
 check(suggestions.hidden&&expected.includes(roomHint(selectedObject()))&&selectedObject()?.label==='313','respect active search result');
 check(visitIndex>0&&returnButton.isConnected,'back action after search');
 const desk=seats().find(o=>!isStand(o)),pc=desk.profile.devices.find(isComputer)||device('tower',920);
 if(!desk.profile.devices.includes(pc))desk.profile.devices.push(pc);
 pc.serial='QA-4174';desk.profile.employee='Тестовый сотрудник';
 search('QA-4174');check(suggestions.textContent.includes(pc.serial)&&suggestions.textContent.includes('Тестовый сотрудник'),'relevant device result');
 desk.profile.extensionNumber='2457';
 const mobile='+7 (000) 000-14-55';
 desk.profile.devices.push(Object.assign(device('phone',921),{number:'2458'}),Object.assign(device('mobile',922),{number:mobile}));
 const phones=[['2457','2457'],['2458','2458'],['доб. 2458','2458'],['70000001455',mobile],['1455',mobile]];
 for(const [term,number] of phones){
  search(term);check(suggestions.textContent.includes(number),'map phone '+term);
 }
 clearSearch.click();
 peopleList();
 const people=el('dialog[open]'),q=people.querySelector('input');
 for(const [term,number] of phones){
  q.value=term;q.dispatchEvent(new Event('input'));
  check(people.querySelector('.atlas-list button')?.textContent.includes(number),'people phone '+term);
  check(people.scrollWidth<=people.clientWidth+1,'people overflow');
 }
 people.close();
 const record=Object.assign(device('tower',923),{ticket:'Z'.repeat(81)});
 stockCard(record);
 const view=el('dialog[open]');
 check(view.scrollWidth<=view.clientWidth+1,'read-only ticket overflow');
 view.close();
 if(role==='admin'){
  startEditing();
  if(innerWidth===390){
   // After capture loss the matching pointerup can land off the map.
   canvas.setPointerCapture=()=>{};
   try{
    canvas.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',pointerId:3,bubbles:true}));
    check(editActionBefore,'missing edit snapshot');
    canvas.dispatchEvent(new PointerEvent('lostpointercapture',{pointerType:'touch',pointerId:3,bubbles:true}));
    check(!editActionBefore&&!dirty&&!editUndo.length&&!drag&&!contacts.size,'unfinished edit after capture loss');
   }finally{delete canvas.setPointerCapture}
  }
  stockCard(record);
  const card=el('dialog[open]'),ticket=card.querySelector('[data-record=ticket]');
  for(const id of [' № 123 ','T'.repeat(81)]){
   ticket.value=id;ticket.dispatchEvent(new Event('input',{bubbles:true}));
   check(card.scrollWidth<=card.clientWidth+1,'ticket overflow');
  }
  card.close();endEdit();
 }
 search('nothing-matches-test-qa');check(!suggestions.hidden&&suggestions.textContent.includes('Совпадений нет'),'empty search');
 clearSearch.click();check(!query.value&&suggestions.hidden,'clear search');
 search('513');key(query,'Enter');check(state.floor===5,'keyboard navigation');
 if(innerWidth>1000)check(visible(el('[data-command=inventory]')),'inspector hides first command');
 key(document.body,'F1');await tick();
 const entry=el('dialog[open] .guide-actions');
 check(entry&&!!entry.querySelector('.quick-add')===(role!=='viewer'),'guide permissions');
 const via=entry.querySelector('.quick-route');check(via,'shortcut to route');
 via.click();await tick();
 check(routing&&!root.querySelector('dialog[open]'),'route from help');
 routeToggle.click();await tick();
 check(selectedObject()?.label==='513','restore selection after help');
 guide();await tick();
 if(role!=='viewer'){
  el('dialog[open] .quick-add').click();await tick();
  if(role==='local'){
   check(editLogin.open&&!editing,'guide needs local password');
   const reveal=editLogin.querySelector('input[type=checkbox]');
   check(reveal&&editPassword.type==='password'&&!reveal.checked,'password initially concealed');
   editPassword.value='EXAMPLE';reveal.click();
   check(editPassword.type==='text'&&editPassword.value==='EXAMPLE','local password reveal');
   editPassword.dispatchEvent(new KeyboardEvent('keydown',{key:'A',modifierCapsLock:true}));
   check(visible(editLogin.querySelector('.caps-note')),'Caps Lock warning');
   check(editLogin.scrollWidth<=editLogin.clientWidth+1,'login width');
   // A close event may still be queued when the same dialog is reopened.
   const previous=editForm.onsubmit(new Event('submit',{cancelable:true}));
   editLogin.close();el('dialog[open] .quick-add').click();
   check(editLogin.open&&!editing,'could not reopen guide login');
   check(editPassword.type==='password'&&!editPassword.value&&!reveal.checked&&capsEdit.hidden,
    'previous password visible on immediate reopen');
   check(!loginSubmit.disabled&&!loginSubmit.hasAttribute('aria-busy'),'reopened form busy');
   editPassword.value='SECOND';
   editLogin.dispatchEvent(new Event('close'));
   await previous;
   check(editLogin.open&&editPassword.value==='SECOND'&&!loginError.textContent&&!editing,
    'late close or answer changed the reopened form');
   editLogin.close();await tick();
   check(el('dialog[open] .guide-actions')&&!editing,'cancel login should preserve guide');
  }else{
   const creation=el('dialog.new-seat[open]');
   check(editing&&creation,'create from guide');
   creation.close();endEdit();update();
   guide();await tick();
  }
 }
 const help=root.querySelector('dialog[open] .help-steps');
 check(help&&help.textContent.includes('Обход кабинета')&&help.textContent.includes('Сверка с чертежом'),'survey and drawing missing from help');
 check(help.closest('dialog').scrollWidth<=help.closest('dialog').clientWidth+1,'help too wide');
 help.closest('dialog').querySelector('.quick-compare').click();
 check(!root.querySelector('dialog[open] .help-steps')&&root.querySelector('.drawing-check[open] [data-check=object]').value===selectedObject().id,'lost selection from help');
 el('.drawing-check[open]').close();
 changeFloor(3);
 // A card can change the map width without changing the viewport. Floating
 // controls must still be clickable, especially on short landscape screens.
 showRoomOnMap(roomSites.find(r=>r.label==='301'));await tick();
 if(visible(reopen))reopen.click();
 await tick();appearanceToggle.click();await tick();
 const dismiss=el('.appearance-title button');
 fits(dismiss,'appearance above the open card');dismiss.click();
 if(innerWidth>700){
  fits(roomTour,'room selection with card');fits(routeToggle,'route with card');
  const roomBox=box(roomTour),viaBox=box(routeToggle);
  check(roomBox.bottom<=viaBox.top||viaBox.bottom<=roomBox.top||roomBox.right<=viaBox.left||viaBox.right<=roomBox.left,'room and route overlap');
 }
 el('.room-journey .room-primary').click();await tick();
 check(routing&&routeLegs.length===1&&routeStart.lobby,'route from the card');
 fits(walkButton,'start journey');fits(routeToggle,'leave journey');fits(cameraMore,'camera on journey');
 routeToggle.click();await tick();
 showRoomOnMap(siteById.get('3-r24'));await tick();
 check(el('.room-caution')&&!el('.room-journey'),'route through an unconfirmed door');
 changeFloor(3);
 if(role==='admin'&&innerWidth<=700){
  check(!selectedObject(),'expected a clear map');
  el('[data-edit=start]').click();await tick();
  check(!visible(el('.inspector')),'empty object list covers the editor');
  fits(navToggle,'menu in edit mode');fits(reopen,'object list toggle');
  reopen.click();await tick();check(visible(el('.inspector')),'could not reopen empty list');
  check(nav.inert&&el('.scene-column').inert,'keyboard lands on controls behind mobile panel');
  el('.panelhead .jump').click();await tick();
  check(!nav.inert&&!el('.scene-column').inert&&document.activeElement===reopen,'focus not restored on return to map');
  endEdit();update();
 }
 openDrawingCheck(null,'4-green-405');
 const drawing=el('.drawing-check[open]'),input=k=>drawing.querySelector('[data-check="'+k+'"]');
 const begin=input('begin');
 check(!!input('sheet-floor')===(role!=='viewer'),'worksheet permissions');
 check(!input('finding')&&!!begin===(role!=='viewer'),'start field review with correct permissions');
 if(!begin)return;
 begin.scrollIntoView({block:'center'});fits(begin,'enable finding');
 begin.click();
 if(role==='local'){
  check(editLogin.open&&!editing&&!input('finding'),'local login required');
  check(editPassword.type==='password'&&!editPassword.value&&!editLogin.querySelector('input[type=checkbox]').checked&&editLogin.querySelector('.caps-note').hidden,'local login reset');
  editLogin.close();await tick();
  check(drawing.open&&!editing&&input('object').value==='4-green-405','cancel login preserves context');
 }else{
  check(editing&&drawing.open&&input('object').value==='4-green-405'&&input('reviewer')===document.activeElement,'edit finding in context');
  check(!dirty&&!editUndo.length,'starting field review changed the draft');
  const sheet=input('sheet-floor').closest('details');sheet.open=true;
  check(drawing.scrollWidth<=drawing.clientWidth+1,'worksheet overflow');
  sheet.open=false;
  const notes=input('finding');
  notes.focus();notes.scrollIntoView({block:'center'});
  key(notes,'s',{code:'KeyS',ctrlKey:true});await tick();
  check(document.activeElement===notes&&!drawing.querySelector('.save-guidance'),'shortcut displaced the field note');
  check(drawing.querySelector('.drawing-finding [role=status]').textContent.includes('черновик'),'missing save feedback at field');
  fits(notes,'finding after save shortcut');
 }
}
function trial(cases){
 const frame=document.querySelector('iframe');
 window.done=error=>{
  if(document.title.startsWith('FAIL'))return;
  if(error){document.title='FAIL '+frame.width+' '+error;return}
  const next=cases.shift();if(!next){document.title='PASS';return}
  const [role,w,h]=next;frame.width=w;frame.height=h;frame.src='/'+role+'?width='+w;
 };
 window.done();
}
const cases=capture?[['admin',...sizes[mode]]]:[['admin',1440,900],['admin',1024,768],['viewer',768,800],['admin',844,390],['admin',568,320],['admin',390,780],['admin',375,812],['admin',360,740],['admin',320,568],['local',1280,800]];

const wrapper='<!doctype html><title>Running</title><style>*{margin:0;border:0}body{overflow:hidden}</style><iframe></iframe><script>('+trial.toString()+')('+JSON.stringify(cases)+')</script>';
const server=http.createServer((req,res)=>{
 const role=req.url.slice(1).split('?')[0];
 res.setHeader('Content-Type','text/html;charset=utf-8');
 if(!role)return res.end(wrapper);
 if(!['admin','viewer','local'].includes(role))return res.end();
 const data={role,tickets:true,layout:{rev:1,rows:[]},origin:'http://127.0.0.1:'+server.address().port};
 const inject=role==='local'?'':'<script type="application/json" id="atlas-host-state">'+JSON.stringify(data)+'</script>';
 const probe='window.onerror=msg=>parent.done(msg);window.onunhandledrejection=e=>parent.done(String(e.reason));('+runInterface.toString()+')('+JSON.stringify(role)+','+JSON.stringify(capture?mode:'')+').then(()=>parent.done(),e=>parent.done(e.message+" "+e.stack))';
 res.end(injectProbe(source.replace('<head>','<head>'+inject),probe));
});
server.listen(0,'127.0.0.1',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-interface-')),png=path.join(dir,mode+'.png'),profile=path.join(dir,'profile');
 const exe=require('./browser-path.cjs');
 const args=['--headless=new','--disable-background-networking','--disable-gpu','--no-first-run','--no-default-browser-check','--user-data-dir='+profile,'--window-size='+(sizes[mode]||[1280,900]).join(','),'--virtual-time-budget=12000','--dump-dom'];
 if(capture)args.push('--screenshot='+png);
 const proc=spawn(exe,[...args,'http://127.0.0.1:'+server.address().port+'/'],{windowsHide:true,stdio:['ignore','pipe','pipe']});
 let out='',err='';proc.stdout.on('data',v=>out+=v);proc.stderr.on('data',v=>err+=v);
 proc.on('error',e=>console.error(e.message));
 const timer=setTimeout(()=>proc.kill(),45000);
 proc.on('close',()=>{
  clearTimeout(timer);server.close();
  const title=out.match(/<title>([^<]*)<\/title>/)?.[1];console.log(title||'No browser output '+err.slice(-400));
  if(capture){console.log(out.match(/data-metrics="([^"]*)"/)?.[1]?.replaceAll('&quot;','"'));console.log(png)}
  fs.rmSync(capture?profile:dir,{recursive:true,force:true,maxRetries:3});
  process.exitCode=title==='PASS'?0:1;
 });
});
