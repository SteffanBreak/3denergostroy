function doorClearance([a,,b]){
  const len=Math.hypot(a[0]-b[0],a[1]-b[1]);
  return corners((a[0]+b[0])/2,(a[1]+b[1])/2,Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI,-len*.44,-.35,len*.44,.35);
}
function blocksDoor(door,paths,previous){
  // During a drag, permit an existing obstruction to move out in small
  // steps. No individual part may advance further into a door or its leaf.
  return doorZones(door).some((zone,i)=>paths.some((poly,j)=>{
    const depth=overlapDepth(poly,zone);
    return depth>(i?.001:.015)&&(!previous||depth>overlapDepth(previous[j],zone)+.00001);
  }));
}
function doorObstructions(){
 const results=[];
 for(const f of plans){
  const objects=[...seats(),...floorPrinters(),...furnitureObjects.values()]
    .filter(o=>o.floor===f.n&&!removedFurniture.has(o.id))
    .map(o=>[o,o.kind==='seat'?stationFootprint(o):o.kind==='printer'?printerMesh(o).map(m=>m.corners):o.solids.filter(m=>m.z<2.04).map(m=>m.corners)]);
  for(const [i,door] of f.arch.doors.entries()){
   if(!f.visibleDoors.includes(door))continue;
   for(const [o,polys] of objects)if(blocksDoor(door,polys))results.push({o,i});
  }
 }
 return results;
}
function deskFootprint(desk,x=desk.x,y=desk.y,angle=desk.angle){
  return [tableOutline(x,y,angle,desk.profile),extensionOutline(x,y,angle,desk.profile)].filter(Boolean);
}
function stationFootprint(desk,x=desk.x,y=desk.y,angle=desk.angle,chair=desk.profile.chair){
  const parts=deskFootprint(desk,x,y,angle);
  if(chair)parts.push(chairOutline(x,y,angle,desk.profile,desk.id));
  return parts;
}
function overlapDepth(a,b){
  let depth=Infinity;
  for(const ring of [a,b])for(let i=0;i<2;i++){
    const [x,y]=ring[i],[u,v]=ring[i+1],length=Math.hypot(u-x,v-y);
    const project=p=>(p[0]*(v-y)-p[1]*(u-x))/length;
    const pa=a.map(project),pb=b.map(project);
    depth=Math.min(depth,Math.max(...pa)-Math.min(...pb),Math.max(...pb)-Math.min(...pa));
    if(depth<=.00001)return 0;
  }
  return depth;
}
function deskObstacles(desk){
  const floor=desk.floor;
  const height=Math.max(desk.profile.height,...stationMesh(desk).map(s=>s.z+s.h));
  const solidFootprints=solids=>solids
    .filter(s=>furnitureVisible(s)&&s.z<height&&s.z+s.h>0&&s.mat!==palette.sill)
    .map(s=>s.corners);
  const fixed=solidFootprints([...geometry.get(floor).solids,...floorFurniture.get(floor),
    ...(floor===5?blockMesh():[])]);
  const nearby=seats().filter(other=>other!==desk&&other.floor===floor);
  const workstations=nearby.flatMap(other=>[...stationFootprint(other),...solidFootprints(stationMesh(other))]);
  const printers=floorPrinters().filter(other=>other.floor===floor).flatMap(other=>solidFootprints(printerMesh(other)));
  return [...fixed,...workstations,...printers];
}
function canDropDesk(desk,x,y,obstacles){
  const room=siteById.get(desk.room);
  if(!fits(room,x,y,desk.angle,[x,y],desk.profile.chair,desk.profile))return false;
  const zone=roomZones.get(room.id);
  if(room!==fieldRoom&&zone?.roomIds.length!==1){
    if(!roomContours.has(room.id))traceRooms(floors.get(room.floor));
    const rings=roomContours.get(room.id);
    if(!rings?.filter(ring=>inside([x,y],ring)).length)return false;
  }
  return !stationFootprint(desk,x,y).some(a=>obstacles.some(b=>overlapDepth(a,b)>0));
}
function moveDesk(desk,x,y){
  const room=siteById.get(desk.room),margin=desk.profile.width+desk.profile.depth;
  const left=Math.min(x,desk.x)-margin,right=Math.max(x,desk.x)+margin;
  const top=Math.min(y,desk.y)-margin,bottom=Math.max(y,desk.y)+margin;
  const obstacles=deskObstacles(desk).filter(ring=>![
    ring.every(p=>p[0]<left),ring.every(p=>p[0]>right),
    ring.every(p=>p[1]<top),ring.every(p=>p[1]>bottom)
  ].some(Boolean));
  function tryMove(goalX,goalY){
    const from=[desk.x,desk.y],dx=goalX-from[0],dy=goalY-from[1];
    if(Math.hypot(dx,dy)<.00001)return true;
    const previous=stationFootprint(desk);
    const limits=obstacles.map(b=>Math.max(...previous.map(a=>overlapDepth(a,b))));
    const allowed=(u,v)=>fits(room,u,v,desk.angle,from,desk.profile.chair,desk.profile,previous)
      &&stationFootprint(desk,u,v).every(a=>obstacles.every((b,i)=>overlapDepth(a,b)<=limits[i]+.00001));
    if(allowed(goalX,goalY)){desk.x=goalX;desk.y=goalY;return true}
    let low=0,high=1;
    for(let i=0;i<10;i++){
      const t=(low+high)/2;
      if(allowed(from[0]+dx*t,from[1]+dy*t))low=t;else high=t;
    }
    desk.x=from[0]+dx*low;desk.y=from[1]+dy*low;
    return false;
  }
  const startX=desk.x,startY=desk.y;
  const steps=Math.max(1,Math.ceil(Math.hypot(x-startX,y-startY)/.10));
  for(let i=1;i<=steps;i++){
    const u=startX+(x-startX)*i/steps,v=startY+(y-startY)*i/steps;
    if(tryMove(u,v))continue;
    const oldX=desk.x,oldY=desk.y;
    tryMove(u,desk.y);tryMove(desk.x,v);
    if(Math.hypot(desk.x-oldX,desk.y-oldY)<.00001)break;
  }
}
function addDesk(template,copy=null,room=selectRoom()){
  if(!editing||!room)return;
  const existing=seats().filter(s=>s.floor===room.floor);
  let id;
  for(let n=1;n<=99;n++){
    const candidate=room.label+'-'+String(n).padStart(2,'0');
    if(!siteById.has(candidate)&&!originalSeats.has(candidate)){id=candidate;break}
  }
  if(!id){status('Для этого номера кабинета заняты все 99 номеров мест.');return}
  const profile=copy||profileFor(id,template),probe={id,room:room.id,floor:room.floor,x:room.x,y:room.y,angle:0,profile};
  const obstacles=deskObstacles(probe).map(r=>({r,x:r.reduce((n,p)=>n+p[0],0)/4,y:r.reduce((n,p)=>n+p[1],0)/4,radius:Math.hypot(r[2][0]-r[0][0],r[2][1]-r[0][1])/2}));
  // Start at the room label, then try nearby points before more distant ones.
  for(let radius=0;radius<=4.5;radius+=.35){
    const steps=Math.max(1,Math.ceil(2*Math.PI*radius/.35));
    for(let i=0;i<steps;i++){
      const a=2*Math.PI*i/steps,x=round(room.x+radius*Math.cos(a)),y=round(room.y+radius*Math.sin(a));
      if(existing.some(s=>Math.hypot(s.x-x,s.y-y)<1.45))continue;
      for(const angle of [0,90,180,270]){
        if(!containsRoomPoint(room,[x,y])||!fits(room,x,y,angle,[room.x,room.y],profile.chair,profile))continue;
        const rings=stationFootprint({x,y,angle,profile});
        const radius=Math.hypot(profile.width,profile.depth)+.7;
        if(obstacles.some(o=>Math.abs(x-o.x)<radius+o.radius&&Math.abs(y-o.y)<radius+o.radius&&rings.some(r=>overlapDepth(r,o.r)>.001)))continue;
        const s=registerSeat(room,id,x,y,angle,template);if(copy)s.profile=copy;
        s.profile.uid=newId();
        for(const d of s.profile.devices)d.uid=newId();
        state.rooms=true;refreshTerms();choose(s,true);
        status('Добавлено место '+id+'. Проверьте положение на карте.');return s;
      }
    }
  }
  status('Свободная точка рядом с меткой кабинета не найдена. Сдвиньте существующие места и попробуйте ещё раз.');
}
function round(n){return Math.round(n*1000)/1000}
function endEdit(){
  showLayoutTools(false);ghostMove=false;ghostButton.setAttribute('aria-pressed','false');
  lastDrawingEdit='';offerDraftDownload=false;clearDraft();
  invalidateFloor();
  printerMode(false);editing=false;drag=null;foundPC=null;editUndo.length=0;editRedo.length=0;editActionBefore=null;updateEditHistoryUI();
  if(!siteById.has(state.selection))state.selection=state.mode==='room'?fieldRoom.id:null;
  refreshTerms();update();
}
function downloadMap(layout){
  const copy=document.implementation.createHTMLDocument('Энергострой');
  copy.documentElement.lang='ru';copy.body.style.margin='0';
  const encoding=copy.createElement('meta');encoding.setAttribute('charset','utf-8');copy.head.prepend(encoding);
  const viewport=copy.createElement('meta');viewport.name='viewport';viewport.content='width=device-width,initial-scale=1';copy.head.append(viewport);
  copy.body.append(initialShell.cloneNode(true));
  for(const id of ['office-geometry','office-directory-data'])copy.body.append(document.getElementById(id).cloneNode(true));
  const seed=copy.createElement('script');seed.type='application/json';seed.id='office-layout-seed';seed.dataset.copy=newId();seed.textContent=JSON.stringify(layout).replace(/</g,'\\u003c');
  const script=copy.createElement('script');script.textContent='('+officeAtlas.toString()+')();';copy.body.append(seed,script);
  const url=URL.createObjectURL(new Blob(['<!doctype html>\n',copy.documentElement.outerHTML],{type:'text/html;charset=utf-8'}));
  const link=dom('a');link.href=url;link.download='office-layout.html';root.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
el('[data-edit=download]').onclick=()=>{
  downloadMap(editing?snapshotLayout(Date.now()):committed);
};
el('.edit-room').onchange=e=>{
  if(!editing)return;activeRoom=e.target.value;
  if(activeRoom)choose(siteById.get(activeRoom),true);else{state.selection=null;update()}
};
function setEditLevel(level){
  editLevel=level;el('.edit-level').value=level;showLayoutTools(false);
}
el('.edit-level').onchange=e=>{editLevelRevision++;setEditLevel(e.target.value);update()};
function workplaceRooms(select,floor){
 select.replaceChildren(new Option('Выберите кабинет',''));
 const options=roomSites.filter(r=>r.floor===floor).sort((a,b)=>a.label.localeCompare(b.label,'ru',{numeric:true}));
 for(const r of options){
  const name=[roomTitle(r).replace(/^Кабинет /,''),roomDepartment(r)].filter(Boolean).join(' · ');
  select.add(new Option(name,r.id));
 }
}
function newWorkplace(){
 if(!editing)return;
 const current=selectRoom(),dlg=dom('dialog',null,'new-seat'),body=dom('div',null,'editor-body');
 dlg.setAttribute('aria-label','Новое рабочее место');
 const floor=dom('select'),room=dom('select'),choices=dom('fieldset'),feedback=dom('p',null,'editor-feedback');
 feedback.setAttribute('role','status');room.dataset.newRoom='';
 for(const f of plans)floor.add(new Option(f.n+' этаж',String(f.n)));
 floor.value=String(current?.floor||state.floor||plans[0].n);
 const locations=dom('div',null,'editor-locations');
 field(locations,'Этаж',floor);field(locations,'Кабинет',room);
 choices.append(dom('legend','Что добавить'));
 for(const [value,title,info] of [
  ['ready','Готовое место','Стол, кресло, системный блок, монитор, клавиатура, мышь и телефон.'],
  ['empty','Пустой стол','Без кресла и техники.']
 ]){
  const label=dom('label'),option=dom('input');option.type='radio';option.name='desk-template';option.value=value;option.checked=value==='ready';
  label.append(option,dom('b',title),dom('small',info));choices.append(label);
 }
 const footer=dom('div',null,'editor-buttons');
 const add=action('Добавить место',()=>{
  const target=siteById.get(room.value);
  if(!editing||!target||target.kind!=='room'||target.floor!==Number(floor.value))return;
  const place=addDesk(choices.querySelector(':checked').value,null,target);
  if(!place){feedback.textContent=el('.status').textContent;feedback.scrollIntoView({block:'nearest'});return}
  dlg.close();setEditLevel('full');update();
  el('.inspector [data-record=employee]')?.focus({preventScroll:true});
 },'editor-primary');
 add.dataset.create='';footer.append(action('Отмена',()=>dlg.close()),add);
 function refresh(){
  workplaceRooms(room,Number(floor.value));
  if(current?.floor===Number(floor.value))room.value=current.id;
  room.onchange();
 }
 room.onchange=()=>{add.disabled=!room.value;feedback.textContent=''};
 floor.onchange=refresh;refresh();
 body.append(locations,choices,dom('p','Включится режим «Расстановка». Положение можно изменить до сохранения.','panelnote'),feedback);
 dlg.append(dom('h3','Новое рабочее место'),body,footer);dlg.onclose=()=>dlg.remove();root.append(dlg);dlg.showModal();
 (room.value?choices.querySelector(':checked'):room).focus();
}
const editLogin=dom('dialog'),editForm=dom('form'),editPassword=dom('input');
const loginError=dom('p','','panelnote'),loginSubmit=dom('button','Войти');
editLogin.className='edit-login';loginSubmit.className='login-submit';
const revealEdit=dom('input'),revealLabel=dom('label',null,'show-password'),capsEdit=dom('span','Включён Caps Lock','caps-note');
revealEdit.type='checkbox';revealLabel.append(revealEdit,document.createTextNode('Показать пароль'));
revealEdit.onchange=()=>{editPassword.type=revealEdit.checked?'text':'password'};
capsEdit.hidden=true;capsEdit.setAttribute('role','status');
editPassword.onkeydown=editPassword.onkeyup=e=>{capsEdit.hidden=!e.getModifierState?.('CapsLock')};
editPassword.onblur=()=>{capsEdit.hidden=true};
editPassword.oninput=()=>{loginError.textContent='';editPassword.removeAttribute('aria-invalid')};
editLogin.setAttribute('aria-label','Вход в редактор');
editForm.append(dom('h3','Вход в редактор'),dom('p','Вы открыли локальную копию. После сохранения скачайте карту, чтобы перенести правки на другой компьютер.','local-note'));
editPassword.type='password';editPassword.required=true;editPassword.autocomplete='current-password';
loginError.setAttribute('role','alert');
field(editForm,'Пароль администратора',editPassword);
editForm.append(revealLabel,capsEdit,loginError,loginSubmit,action('Отмена',()=>editLogin.close()));
editLogin.append(editForm);root.append(editLogin);
// Dialog close events and an old submission can arrive after a new opening.
let loginRound=null;
function finishEditLogin(){
  loginSubmit.disabled=false;loginSubmit.removeAttribute('aria-busy');loginSubmit.textContent='Войти';
}
function resetEditLogin(){
  loginRound=null;finishEditLogin();
  editForm.reset();editPassword.value='';revealEdit.checked=false;revealEdit.onchange();
  capsEdit.hidden=true;loginError.textContent='';editPassword.removeAttribute('aria-invalid');
}
function openEditLogin(ready){
  if(hosted||editing||editLogin.open)return;
  resetEditLogin();loginRound={ready};
  editLogin.showModal();editPassword.focus();
}
editLogin.onclose=()=>{if(!editLogin.open)resetEditLogin()};
editForm.onsubmit=async e=>{
  e.preventDefault();
  if(hosted||!editLogin.open||!loginRound||loginSubmit.disabled)return;
  const round=loginRound;
  loginError.textContent='';loginSubmit.disabled=true;
  loginSubmit.setAttribute('aria-busy','true');loginSubmit.textContent='Входим…';
  let digest;
  try{
    const bytes=new TextEncoder().encode(editPassword.value);
    digest=await crypto.subtle.digest('SHA-256',bytes);
  }catch{
    if(round===loginRound&&editLogin.open)loginError.textContent='Не удалось проверить пароль. Откройте карту через localhost или HTTPS.';
    return;
  }finally{
    if(round===loginRound)finishEditLogin();
  }
  if(round!==loginRound||!editLogin.open)return;
  const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  if(hash!=='8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918'){
    loginError.textContent='Неверный пароль. Проверьте раскладку клавиатуры.';editPassword.setAttribute('aria-invalid','true');editPassword.focus();editPassword.select();return;
  }
  editLogin.close();resetEditLogin();startEditing();round.ready?.();
};
el('[data-edit=start]').onclick=()=>{
  if(hosted){
    if(hosted.role!=='admin')return;
    if(pendingRecovery)return recoverDraft(true);
    startEditing();return;
  }
  openEditLogin();
};
// Keep the active question and any local reference photo while the normal
// editor login is on top. Cancelling must leave the dialog read-only.
function editFromDialog(dialog,resume){
 if(editing||!dialog.open||hosted&&hosted.role!=='admin')return;
 const ready=()=>{if(dialog.open&&editing)resume()};
 if(!hosted)return openEditLogin(ready);
 el('[data-edit=start]').click();
 const recovery=el('dialog[data-recovery][open]');
 if(recovery)recovery.addEventListener('close',ready,{once:true});
 else ready();
}
function startEditing(){
  suggestions.hidden=true;
  if(deskVisit){const desk=deskVisit.desk;leaveDesk();state.floor=desk.floor;state.selection=desk.id;if((state.mode==='survey'&&zoneFor(desk)?.key!==state.zone)||(state.mode==='room'&&!belongsToSurvey(desk)))state.mode='model'}
  root.classList.remove('folded');reopen.hidden=true;adoptLayout(readLocal());editUndo.length=0;editRedo.length=0;editActionBefore=null;setEditLevel('basic');editing=true;
  if(!state.floor)changeFloor(5);
  baseline=JSON.stringify(snapshotLayout(committed.rev));
  if(movableOutlet(selectedObject()))state.marks=true;
  status('');update();updateEditHistoryUI();
  revealJack();
  if(smallScreen.matches&&!selectedObject())foldPanel();
}
el('[data-edit=cancel]').onclick=()=>{
  if(!editing)return;
  finishEditAction();
  if(dirty){
    askAtlas('Если выйти без сохранения, все изменения этого сеанса будут потеряны.',discard,
      {title:'Сохранить изменения?',confirm:'Выйти без сохранения',cancel:'Продолжить правку',danger:true,save:true});
    return;
  }
  discard();
  function discard(){
    const changed=dirty;
    applyLayout(committed);endEdit();adoptLayout(readLocal());update();save();
    status(changed?'Изменения отменены.':'');acceptPending();
  }
};
el('[data-edit=add]').onclick=()=>addDesk('ready');
el('[data-edit=empty]').onclick=()=>addDesk('empty');
function deleteSelectedObject(){
  const o=selectedObject();
  if(!editing||!o||!(o.kind==='seat'||o.kind==='printer'||o.kind==='furniture'||movableOutlet(o)))return;
  beginEditAction();
  if(o.kind==='seat'){
    freeLinks(o);const index=sites.indexOf(o);if(index>=0)sites.splice(index,1);siteById.delete(o.id);state.selection=null;
  }else if(o.kind==='printer'){
    freeLinks(o);
    const index=sites.indexOf(o);if(index>=0)sites.splice(index,1);siteById.delete(o.id);state.selection=null;
  }else if(o.kind==='furniture'){
    if(o.chairOf){
      const desk=siteById.get(o.chairOf);
      desk.profile.chair=false;stationMeshes.delete(desk);siteById.delete(o.id);
    }else removedFurniture.add(o.id);
    state.selection=null;
  }else{
    for(const p of o.ports)p.to=null;
    removedOutlets.add(o.id);state.selection=null;
  }
  foundPC=null;selectedUnit=0;invalidateFloor();refreshTerms();update();
  finishEditAction();
  status((o.kind==='seat'&&!isStand(o)?'Рабочее место «'+o.id+'»':o.label||objectTitle(o)||'Объект')+' удалено из черновика. Чтобы вернуть объект, отмените последнее действие.');
}
function requestDelete(){
 const o=selectedObject();if(!editing||editLevel!=='full'||!o)return;
 const count=o.profile?.devices?.length||0;
 const name=o.kind==='furniture'?o.label:objectTitle(o);
 const lines=[name];
 if(o.profile?.employee)lines.push('С этого места будут удалены данные сотрудника «'+o.profile.employee+'».');
 if(count)lines.push('Устройств к удалению: '+count+'. Чтобы сохранить технику, сначала передайте её на склад.');
 if(o.kind==='printer'&&!isStand(o)){
  lines.push('Запись принтера, история и QR-код будут удалены. Чтобы сохранить их, выберите «Передать на склад».');
  if(o.publicTitle?.trim())lines.push('После сохранения обновите справочник сотрудников.');
 }
 const links=movableOutlet(o)?o.ports.filter(p=>p.to).length:linksTo(o).length;
 if(links)lines.push('Будут отключены кабели: '+links+'.');
 lines.push('Изменение можно отменить до сохранения.');
 askAtlas(lines.join('\n'),()=>{if(selectedObject()===o)deleteSelectedObject()},
   {title:o.kind==='seat'&&!isStand(o)?'Удалить рабочее место?':'Удалить объект?',confirm:'Удалить',danger:true});
}
el('[data-edit=delete]').onclick=requestDelete;
el('[data-edit=undo]').onclick=undoEdit;
el('[data-edit=redo]').onclick=redoEdit;
el('[data-edit=rotate-left]').onclick=()=>rotateDesk(-90);
el('[data-edit=rotate]').onclick=()=>rotateDesk(90);
function rotateDesk(delta){
  const s=siteById.get(state.selection);if(!editing||s?.kind!=='seat')return;
  const angle=(s.angle+delta+360)%360;
  if(!fits(siteById.get(s.room),s.x,s.y,angle,[s.x,s.y],s.profile.chair,s.profile)){status('Для поворота отодвиньте место от стены.');return}
  const before=stationFootprint(s),after=stationFootprint(s,s.x,s.y,angle);
  if(deskObstacles(s).some(b=>Math.max(...after.map(a=>overlapDepth(a,b)))>
    Math.max(...before.map(a=>overlapDepth(a,b)))+.00001)){
    status('Мебель или другой объект мешает повороту.');return;
  }
  s.angle=angle;status('');draw();
}
