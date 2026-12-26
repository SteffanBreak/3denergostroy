// Offline room-round regression. The parent page acts as a synthetic atlas host.
const fs=require('node:fs'),http=require('node:http'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process');
const source=fs.readFileSync('office-map.html','utf8');
const anchor='new ResizeObserver(draw).observe(canvas);update();';
const mode=process.argv[2]||'test',capture=mode!=='test';
const sizes={desktop:[1280,850],mobile:[390,780],list:[390,780],small:[320,600],dark:[1024,740],tablet:[768,800]};
if(capture&&!Object.hasOwn(sizes,mode))throw Error('Unknown capture mode');
async function runSurvey(role,shot){
 const check=(v,msg)=>{if(!v)throw Error(msg)};
 const get=s=>root.querySelector(s),text=(p,t)=>[...p.querySelectorAll('button')].find(b=>b.textContent.trim()===t);
 const set=(input,value)=>{input.value=value;for(const type of ['input','change'])input.dispatchEvent(new Event(type,{bubbles:true}))};
 const survey=()=>get('.room-survey[open]'),field=k=>survey().querySelector('[data-survey="'+k+'"]');
 const row=id=>survey().querySelector('[data-place="'+id+'"]');
 const pick=id=>{check(row(id),'missing place '+id);row(id).click()};
 const by=status=>survey().querySelector('input[name=survey-status][value='+status+']');
 const save=()=>survey().querySelector('.survey-next');
 const flush=()=>new Promise(resolve=>setTimeout(resolve,0));
 const fit=()=>{
  const dlg=survey();
  check(dlg.scrollWidth<=dlg.clientWidth+1&&dlg.getBoundingClientRect().right<=innerWidth+1,'dialog overflow '+innerWidth);
  for(const box of dlg.querySelectorAll('.survey-detail,.survey-list,.survey-form,.survey-content')){
   check(box.scrollWidth<=box.clientWidth+1,'overflow '+box.className+' '+innerWidth);
  }
 };
 const desks=r=>seats().filter(o=>o.room===r.id&&!isStand(o));
 if(!shot){
  const openReview=()=>{reviewQueue();text(get('.review-dialog[open]'),'Обход кабинета').click()};
  for(const n of [5,3]){
   changeFloor(n);openReview();
   check(siteById.get(field('room').value)?.floor===n,'survey unexpectedly changed floor '+n);
   survey().close();
  }
  changeFloor(4);openReview();
  check(!field('room').value&&!survey().querySelector('[data-place]'),'empty floor selected another floor');
  survey().querySelector('.survey-drawing').click();
  const drawing=get('dialog.drawing-check[open]');
  check(drawing?.querySelector('[data-check=object]').value.startsWith('4-'),'wrong drawing on empty floor');
  drawing.close();
  changeFloor(5);
  const target=desks(fieldRoom).at(-1);
  choose(target);openReview();
  check(row(target.id)?.getAttribute('aria-current')==='true','lost selected object in survey');
  survey().close();
 }
 const room=roomSites.find(r=>desks(r).length>=3&&desks(r).length<=8&&seats().some(o=>isStand(o)&&o.room===r.id))||fieldRoom;
 const [a,b]=desks(room),where=room.id,aid=a.id,bid=b.id;
 a.profile.employee='Тестовый сотрудник';a.profile.extensionNumber='1234';a.profile.computerNumber='ПК-ОБХОД';
 const phone=a.profile.devices.find(d=>d.type==='phone')||device('phone',501);
 if(!a.profile.devices.includes(phone))a.profile.devices.push(phone);
 const pc=a.profile.devices.find(isComputer)||device('tower',502);if(!a.profile.devices.includes(pc))a.profile.devices.push(pc);
 pc.number='ПК-ОБХОД';pc.asset='TEST-008';pc.serial='SN-TEST-8';
 const outlet=sites.find(o=>movableOutlet(o)&&o.floor===room.floor);
 const port=createPort(outlet,'TEST-LAN','Сеть');
 Object.assign(port,{switchName:'SW-TEST',switchPort:'17',to:{seat:a.id,unit:diskUnit(phone),pc:diskUnit(pc),jack:'LAN'}});
 const pid='printer-'+room.floor+'-99123',standId='printer-'+room.floor+'-99124';
 restorePrinters({printers:[{id:pid,customName:'Общий принтер'},{id:standId,stand:true,profile:{...standProfile(),devices:[device('printer',1)]}}].map(p=>({...p,x:a.x,y:a.y,floor:room.floor,publicRoom:where}))});
 const expected=seats().filter(o=>o.room===where).length+2;
 const other=roomSites.find(r=>r!==room&&desks(r).length);
 if(shot==='dark'){themeChoice.value='dark';savePreferences()}
 choose(room);
 const entry=text(get('.inspector'),'Обход кабинета');
 check(entry,'no room survey from room card');entry.click();
 check(survey()&&field('room').value===where,'wrong room');
 check(survey().querySelectorAll('[data-place]').length===expected&&row(pid)&&row(standId),'room scope and printers');
 check([...field('room').options].some(o=>o.value===other.id),'other rooms');
 set(field('room'),other.id);check(!row(aid),'room switch');set(field('room'),where);
 survey().querySelector('.atlas-top button').click();reviewQueue();
 const again=text(get('.review-dialog[open]'),'Обход кабинета');
 check(again,'no room survey from review queue');again.click();
 set(field('room'),where);pick(aid);fit();
 check(survey().textContent.includes('Тестовый сотрудник')&&survey().textContent.includes('SW-TEST')&&survey().textContent.includes('TEST-008'),'desk information');
 if(role==='viewer'){
  check(!field('by')&&!save()&&!by('checked')&&!survey().querySelector('.survey-begin')&&!editing,'viewer can write');
  const fresh=snapshotLayout(committed.rev+1);
  fresh.profiles[aid].employee='Обновлённое место';
  fresh.profiles[aid].survey={status:'checked',date:surveyToday(),by:'ИТ А',note:'Уточнено'};
  pendingLayout=fresh;acceptPending();
  check(survey().textContent.includes('Обновлённое место')&&row(aid).dataset.result==='checked','stale place after live update');
  const scope=survey().querySelector('.survey-queue select');
  set(scope,'checked');pick(aid);
  const updated=structuredClone(fresh);updated.rev++;delete updated.profiles[aid].survey;
  pendingLayout=updated;acceptPending();
  check(scope.value==='checked'&&!row(aid)&&!survey().querySelector('.survey-open'),'filtered stale place after live update');
  set(scope,'');pick(aid);
  const replacement=structuredClone(updated);replacement.rev++;replacement.profiles[aid].uid='replacement';
  pendingLayout=replacement;acceptPending();
  check(!survey().querySelector('[aria-current=true]')&&!survey().querySelector('.survey-open'),'new place with reused ID opened silently');
  return;
 }
 survey().querySelector('.survey-begin').click();
 if(role==='local'){
  check(editLogin.open&&!editing,'local password bypass');editLogin.close();await flush();
  check(!editing&&!save(),'cancelled local login started editing');return;
 }
 check(editing&&field('by')&&save(),'admin edit');
 const overview=survey().querySelector('.survey-facts');
 check(overview.textContent.includes('SW-TEST')&&overview.textContent.includes('17')&&overview.textContent.includes(pc.number),'PC and switch in place overview');
 check(overview.getBoundingClientRect().top<field('by').getBoundingClientRect().top,'place identity before input');
 if(innerWidth<=700)check(survey().querySelector('.survey-room-name').innerText.includes(room.label),'room visible in mobile detail');
 set(field('by'),'ИТ · Тест');by('issue').click();
 if(!shot){
  save().click();await flush();check(!parent.attempts&&document.activeElement===field('note'),'issue requires a note');
  check(surveyStatus(a)==='pending','incomplete issue counted');
  check(survey().querySelector('.survey-message').textContent.includes('расхождение'),'explain missing note');
  by('checked').click();set(field('date'),'2099-01-01');save().click();
  check(!parent.attempts&&surveyStatus(a)==='pending','future check accepted');
  set(field('date'),field('date').max);by('issue').click();
 }
 set(field('note'),'Сверить маркировку патч-панели');
 await flush();fit();
 check(dirty,'missing draft');
 if(shot){
  if(shot==='list')survey().querySelector('.survey-back').click();
  return;
 }
 const actual=preferences.design;
 for(const design of Object.keys(designs)){selectDesign(design);fit()}
 selectDesign(actual);
 const saveRect=save().getBoundingClientRect();
 check(saveRect.bottom<=innerHeight&&saveRect.top>=0,'save button below screen');
 const first=save();first.click();first.click();await parent.saved();await flush();
 check(parent.attempts===1&&editing&&dirty&&field('note').value.includes('маркировку')&&by('issue').checked,'failed save lost draft');
 check(survey().textContent.includes('TEST-CONFLICT'),'missing failure reason');
 survey().requestClose();await flush();check(!survey()&&editing&&dirty,'Esc discarded an unsaved survey');
 openRoomSurvey(room,aid);check(field('note').value.includes('маркировку')&&by('issue').checked,'conflict draft lost on Esc');
 save().click();await parent.saved();await flush();
 check(editing&&!dirty&&survey()&&!by('issue').checked&&field('by').value==='ИТ · Тест','advance without losing inspector');
 const record=committed.profiles[aid].survey;
 check(record.status==='issue'&&record.date&&record.note.includes('маркировку')&&record.by==='ИТ · Тест','survey not saved');
 check(!checks[where]?.date&&!siteById.get(aid).profile.devices.some(d=>d.checkedOn)&&!siteById.get(outlet.id).ports.find(p=>p.id===port.id).verified,'unrelated audit changed');
 check(!JSON.stringify(staffPlans()).includes('маркировку'),'survey in employee data');
 pick(bid);by('checked').click();save().click();await parent.saved();await flush();
 check(committed.profiles[bid].survey.status==='checked','checked status');
 pick(pid);by('checked').click();pick(standId);by('issue').click();set(field('note'),'Сверить расходники');pick(aid);
 check(by('issue').checked&&field('note').value===record.note,'wrong row after switching');
 survey().querySelector('.survey-reconcile').click();check(get('dialog[open]').textContent.includes('Связать запись ПК'),'legacy PC action');
 get('dialog[open]').close();get('.survey-return').click();
 check(field('note').value===record.note,'return lost place');
 survey().querySelector('.survey-wire').click();
 check(selectedObject()?.id===outlet.id&&get('.port-focus'),'jump to exact port');
 get('.survey-return').click();check(field('note').value===record.note,'return from port');
 let resultFilter=survey().querySelector('.survey-queue select');
 const shortcut=target=>target.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyS',key:'s',ctrlKey:true,bubbles:true,cancelable:true}));
 if(innerWidth<=700){
  const attempts=parent.attempts;survey().querySelector('.survey-back').click();
  shortcut(resultFilter);await flush();
  check(attempts===parent.attempts,'mobile list saved an invisible form');
 }
 set(resultFilter,'issue');check(row(aid)&&!row(bid)&&row(standId),'filter issues');
 pick(aid);survey().querySelector('.survey-network').click();
 check(selectedObject()?.id===aid&&seatView.index===2,'network tab');
 get('.survey-return').click();resultFilter=survey().querySelector('.survey-queue select');
 check(resultFilter.value==='issue'&&row(aid)&&!row(bid),'filter lost on card return');
 by('checked').click();shortcut(field('note'));await parent.saved();await flush();
 check(resultFilter.value==='issue'&&row(standId)?.getAttribute('aria-current')==='true'&&!row(aid),'advance in filtered queue');
 by('checked').click();save().click();await parent.saved();await flush();
 check(!editing&&resultFilter.value==='issue'&&!survey().querySelector('[data-place],.survey-open')&&survey().textContent.includes('Конец списка'),'last filtered item reset selection');
 set(resultFilter,'');pick(standId);survey().querySelector('.survey-begin').click();by('issue').click();
 pick(aid);
 const last=Array.from(survey().querySelectorAll('[data-place]')).at(-1).dataset.place;
 pick(last);save().click();await parent.saved();await flush();
 check(!editing&&survey()&&!save()&&survey().textContent.includes('Конец списка'),'round completion');
 survey().querySelector('.atlas-top button').click();
 const empty=roomSites.find(r=>!seats().some(s=>s.room===r.id)&&!floorPrinters().some(p=>p.publicRoom===r.id));
 choose(empty);text(get('.inspector'),'Обход кабинета').click();
 check(!survey().querySelector('[data-place]')&&survey().textContent.includes('пока нет'),'empty room');
 const layout=JSON.parse(JSON.stringify(snapshotLayout(10)));applyLayout(layout);
 check(siteById.get(pid).survey.status==='checked'&&siteById.get(standId).profile.survey.status==='issue','printer and stand round trip');
 if(innerWidth!==1100)return;
 survey().close();startEditing();
 // Make room for a second desk through the normal placement algorithm.
 const sparse=snapshotLayout(committed.rev);
 sparse.removed=[...originalSeats.keys()].filter(id=>id!==aid);sparse.rows=[];sparse.printers=[];
 applyLayout(sparse);editLevel='full';choose(siteById.get(aid));
 const source=selectedObject();
 check(surveyStatus(source)==='checked','source missing survey before copy');
 text(get('.inspector'),'Копировать стол и комплект').click();
 const copy=selectedObject();
 check(copy&&copy.id!==aid&&copy.profile.uid&&copy.profile.devices.length===source.profile.devices.length,'desk was not duplicated');
 check(!copy.profile.survey&&!copy.profile.employee&&surveyStatus(copy)==='pending','copy inherited survey or employee');
 copy.profile.survey=structuredClone(source.profile.survey);
 const position=[copy.x,copy.y];
 for(const [x,y] of [[.06,0],[0,.06],[-.06,0],[0,-.06]]){
  moveDesk(copy,copy.x+x,copy.y+y);
  if(copy.x!==position[0]||copy.y!==position[1])break;
 }
 check((copy.x!==position[0]||copy.y!==position[1])&&surveyStatus(copy)==='checked','moving the same desk lost its survey');
 deleteSelectedObject();choose(siteById.get(where));get('[data-edit=empty]').click();
 const emptyDesk=selectedObject();
 check(emptyDesk.id===copy.id&&emptyDesk.profile.uid!==copy.profile.uid&&!emptyDesk.profile.survey,'reused ID inherited survey');
 moveEmployee(source);
 const move=get('.employee-move[open]'),dest=[...move.querySelectorAll('select')].at(-1);
 set(dest,emptyDesk.id);for(const box of move.querySelectorAll('[type=checkbox]'))box.checked=false;
 text(move,'Перенести сотрудника').click();accept.click();
 check(emptyDesk.profile.employee&&surveyStatus(emptyDesk)==='pending'&&surveyStatus(source)==='checked','survey followed employee');
 openRoomSurvey(room,emptyDesk.id);set(field('by'),'ИТ Б');by('issue').click();
 set(field('note'),'Проверить розетку');set(field('date'),'2099-12-31');
 pick(aid);pick(emptyDesk.id);
 check(by('issue').checked&&field('note').value==='Проверить розетку'&&field('date').value==='2099-12-31','invalid draft lost during row change');
 survey().requestClose();await flush();
 check(editing&&!survey(),'Esc did not leave the map draft open');
 openRoomSurvey(room,emptyDesk.id);
 check(by('issue').checked&&field('date').value==='2099-12-31','invalid draft lost on Esc');
 const attempts=parent.attempts;shortcut(field('note'));await flush();
 check(parent.attempts===attempts,'Ctrl+S committed a future date');
 pick(aid);save().click();await parent.saved();await flush();
 pick(emptyDesk.id);if(!editing)survey().querySelector('.survey-begin').click();
 check(by('issue').checked&&field('note').value==='Проверить розетку'&&field('date').value==='2099-12-31','save of another place erased invalid input');
}
function trial(cases){
 const frame=document.querySelector('iframe');
 window.onmessage=e=>{
  if(e.source!==frame.contentWindow||e.data?.type!=='atlas-save')return;
  ++window.attempts;
  e.ports[0].postMessage(window.attempts===1?{error:'TEST-CONFLICT'}:{ok:true,layout:e.data.layout});
 };
 window.saved=async()=>{
  for(let i=0;i<120;i++){
   if(!frame.contentDocument.querySelector('.room-survey[open] .survey-next')?.disabled)return;
   await new Promise(r=>setTimeout(r,20));
  }
  throw Error('save did not finish');
 };
 window.done=error=>{
  if(document.title.startsWith('FAIL'))return;
  if(error){document.title='FAIL '+frame.width+' '+error;return}
  const next=cases.shift();if(!next){document.title='PASS';return}
  const [role,w,h]=next;window.attempts=0;frame.width=w;frame.height=h;
  frame.src='/'+role+'?width='+w;
 };
 window.done();
}
const cases=capture?[['admin',...sizes[mode]]]:[['viewer',768,800],['admin',1100,760],['admin',390,780],['admin',320,600],['local',1100,760]];
const wrapper='<!doctype html><title>Running</title><style>*{margin:0;border:0}body{overflow:hidden}</style><iframe></iframe><script>('+trial.toString()+')('+JSON.stringify(cases)+')</script>';
const server=http.createServer((req,res)=>{
 const role=req.url.slice(1).split('?')[0];
 res.setHeader('Content-Type','text/html;charset=utf-8');
 if(!role)return res.end(wrapper);
 if(!['admin','viewer','local'].includes(role))return res.end();
 const data={role,layout:{rev:1,rows:[]},origin:'http://127.0.0.1:'+server.address().port};
 const inject=role==='local'?'':'<script type="application/json" id="atlas-host-state">'+JSON.stringify(data)+'</script>';
 const probe='window.onerror=msg=>parent.done(msg);window.onunhandledrejection=e=>parent.done(String(e.reason));('+runSurvey.toString()+')('+JSON.stringify(role)+','+JSON.stringify(capture?mode:'')+').then(()=>parent.done(),e=>parent.done(e.message+" "+e.stack))';
 res.end(source.replace('<head>','<head>'+inject).replace(anchor,()=>anchor+'\n'+probe));
});
server.listen(0,'127.0.0.1',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-survey-')),png=path.join(dir,mode+'.png'),profile=path.join(dir,'profile');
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
  if(capture)console.log(png);
  fs.rmSync(capture?profile:dir,{recursive:true,force:true,maxRetries:3});
  process.exitCode=title==='PASS'?0:1;
 });
});
