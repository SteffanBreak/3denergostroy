// Isolated end-to-end shell test. The browser only talks to loopback.
const fs=require('node:fs'),http=require('node:http'),{spawn}=require('node:child_process'),zlib=require('node:zlib');
const read=p=>fs.readFileSync(p,'utf8'),pub=p=>read('firebase-host/public/'+p);
const {injectProbe,withProfile}=require('./browser-fixture.cjs');
const probe=`
(async()=>{
 try{
  if(hosted.role==='viewer'){
   if(!el('[data-edit=start]').hidden)throw Error('viewer edit control');
   let denied=false;
   try{await hostRequest('atlas-directory',{mode:'withdraw',rev:2})}catch{denied=true}
   if(!denied)throw Error('viewer publish');
   parent.postMessage({test:'VIEWER_OK'},hosted.origin);return;
  }
  // A draft left by an older model references a seat that no longer exists.
  const recovery=root.querySelector('dialog[open]');
  const resume=[...(recovery?.querySelectorAll('button')||[])].find(b=>b.textContent==='Продолжить правку');
  if(!resume)throw Error('missing draft recovery');
  await new Promise(resolve=>requestAnimationFrame(resolve));
  resume.focus();const focused=document.activeElement===resume;resume.click();
  if(!recovery.open||dirty||editing||!recovery.querySelector('[role=alert]')?.textContent.includes('599-01'))
    throw Error('failed draft recovery must retain the original download');
  const recoverFile=[...recovery.querySelectorAll('button')].find(b=>b.textContent==='Скачать JSON');
  if(!recoverFile?.offsetWidth||recoverFile.disabled||(focused&&document.activeElement!==recoverFile))throw Error('draft download unavailable');
  recoverFile.click();recovery.close();
  // Closing the recovery window is not a request to discard a saved draft.
  el('[data-edit=start]').click();
  const second=root.querySelector('dialog[open]');
  const fresh=[...(second?.querySelectorAll('button')||[])].find(b=>b.textContent==='Начать с текущей карты');
  if(editing||!fresh)throw Error('new edit replaced unopened draft');
  fresh.click();
  if(!confirmBox.open)throw Error('replace unopened draft without confirmation');
  decline.click();
  if(editing||!second.open)throw Error('cancel lost recovery');
  fresh.click();accept.click();
  if(!editing||second.open)throw Error('confirmed new edit missing');
  // Advance the 30-second warning while the real commit reply is still in flight.
  const schedule=window.setTimeout;
  window.setTimeout=(fn,ms,...args)=>schedule(fn,ms===30000?1:ms,...args);
  const s=seats().find(s=>!isStand(s));choose(s,true);
  const input=el('[data-record=employee]');input.value='TEST';input.dispatchEvent(new Event('input',{bubbles:true}));
  // A real key event captures the pre-edit state. Exercise draft transport explicitly too.
  trackDraft();if(!dirty)throw Error('dirty');
  input.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyS',key:'s',ctrlKey:true,bubbles:true,cancelable:true}));
  for(let i=0;i<80&&editing;i++)await new Promise(r=>setTimeout(r,40));
  if(editing||committed.rev!==2||siteById.get(s.id).profile.employee!=='TEST')throw Error('save '+el('.status').textContent);
  const old=await hostRequest('atlas-history',{rev:1});
  window.setTimeout=schedule;
  if(old.layout.rev!==1)throw Error('history');
  const layoutDraft=snapshotLayout(committed.rev),checkedRoom=fieldRoom.id;
  layoutDraft.checks[checkedRoom]={notes:'DRAFT'};
  const preview=await hostRequest('atlas-history',{rev:1,current:layoutDraft});
  if(!preview.changed.includes(checkedRoom)||!preview.changed.includes(s.id))throw Error('restore must compare with draft');
  registry();const list=root.querySelector('dialog[open]'),q=list.querySelector('input');
  q.value='TEST';q.dispatchEvent(new Event('input',{bubbles:true}));list.querySelector('.atlas-list button').click();
  goBack();
  for(let i=0;i<60&&!root.querySelector('dialog[open]');i++)await new Promise(r=>setTimeout(r,40));
  const back=root.querySelector('dialog[open]');
  if(back?.querySelector('input')?.value!=='TEST')throw Error('browser back');
  back.close();
  const find=t=>[...root.querySelectorAll('dialog[open] button')].find(b=>b.textContent.startsWith(t));
  const until=async(test,name)=>{for(let i=0;i<120;i++){if(test())return;await new Promise(r=>setTimeout(r,25))}throw Error(name)};
  choose(fieldRoom,true);el('.inspector button[title]')?.focus();
  [...el('.inspector').querySelectorAll('button')].find(b=>b.textContent.startsWith('QR-код и ссылка')).click();
  const qr=root.querySelector('dialog[open]');
  if(!qr.querySelector('img')||!qr.querySelector('input').value.endsWith('#room='+fieldRoom.id))throw Error('QR destination');
  qr.close();
  versions();find('Скачать копию JSON').click();find('Закрыть').click();
  registry();find('Скачать выборку CSV').click();find('Закрыть').click();
  await staffDialog();
  if(!find('Опубликовать').disabled||!find('Снять с публикации').disabled)throw Error('publication guards');
  const refreshHint=root.querySelector('dialog[open]').textContent;
  if(!refreshHint.includes('при возврате')||!refreshHint.includes('две минуты')||refreshHint.includes('страницы нужно обновить'))throw Error('obsolete publication refresh hint');
  if(el('dialog[open] .lift-codes'))throw Error('lift codes without a publication');
  find('Посмотреть глазами').click();
  await until(()=>!find('Опубликовать').disabled,'preview unlock');
  parent.postMessage({test:'CLOSE_PREVIEW'},hosted.origin);
  find('Опубликовать').click();if(!confirmBox.open)throw Error('publish confirmation');accept.click();
  await until(()=>find('Снять с публикации')&&!find('Снять с публикации').disabled,'publish refresh');
  if(!root.querySelector('dialog[open]').textContent.includes('Содержимое совпадает'))throw Error('same directory incorrectly marked stale');
  const lifts=el('dialog[open] .lift-codes');
  if(!lifts)throw Error('lift codes for published directory');
  lifts.click();
  const poster=el('dialog.lift-poster[open]'),floorSelect=poster.querySelector('select');
  for(const n of [3,4,5]){
   floorSelect.value=String(n);floorSelect.dispatchEvent(new Event('change'));
   const img=poster.querySelector('img'),url=poster.querySelector('input').value;
   if(!img?.src.startsWith('data:image/png;base64,')||url!==hosted.origin+'/#lift='+n)throw Error('lift QR '+n);
  }
  poster.querySelector('.save-sign').click();
  await until(()=>poster.querySelector('[role=status]').textContent.includes('Печать')||poster.querySelector('[role=status]').textContent.includes('Скачивание'),'prepare QR download');
  poster.close();
  const checkPlans=staffPlans(),draft=structuredClone(checkPlans);
  const checkStatus=plans=>hostRequest('atlas-directory',{mode:'status',rev:committed.rev,plans});
  if((await checkStatus(checkPlans)).changed!==false)throw Error('projection rounding');
  draft[0].places[0].title='Тестовая подпись';
  const rename=await checkStatus(draft);
  if(!rename.changed||rename.routeFloors.length)throw Error('renaming a room is not a route change');
  const labels=dom('section');
  publicationChanges(labels,rename.plans,draft);
  if(!labels.textContent.includes('изменится 1')||!labels.textContent.includes('Тестовая подпись'))throw Error('room rename marked as addition');
  draft[0].places[0].point[0]+=0.1;
  if(!(await checkStatus(draft)).routeFloors.includes(3))throw Error('route change at same revision');
  find('Закрыть').click();
  const invalid=siteById.get(s.id).profile;
  invalid.publicTitle='Тест';invalid.publicPhone='12-34';
  await staffDialog();
  if(!find('Снять с публикации')||find('Снять с публикации').disabled||find('Опубликовать'))throw Error('bad draft prevents withdrawal');
  invalid.publicTitle='';invalid.publicPhone='';
  find('Снять с публикации').click();accept.click();
  await until(()=>find('Снять с публикации')?.disabled&&find('Посмотреть глазами')&&!find('Посмотреть глазами').disabled,'withdraw refresh');
  if((await hostRequest('atlas-directory',{mode:'status'})).rev)throw Error('withdraw failed');
  find('Закрыть').click();
  const plans=staffPlans(),floor=plans.find(f=>f.floor===5),room=floor.places.find(p=>p.room==='513');
  floor.places.push({...room,kind:'person',title:'Тестовый контакт',phone:'1234'},{...room,kind:'printer',title:'Общий принтер'});
  await hostRequest('atlas-directory',{mode:'preview',rev:2,plans});
  await hostRequest('atlas-directory',{mode:'publish',rev:2,plans});
  const status=await hostRequest('atlas-directory',{mode:'status'});
  if(!status.stamp||!status.plans.length)throw Error('directory comparison');
  let blocked=false;
  try{await hostRequest('atlas-directory',{mode:'publish',rev:2,plans,stamp:'obsolete'})}catch{blocked=true}
  if(!blocked)throw Error('stale preview allowed');
  await staffDialog();
  const compare=root.querySelector('dialog[open]');
  if(!compare.textContent.includes('исчезнет 2'))throw Error('missing directory changes');
  compare.close();
  startEditing();
  const keep=snapshotLayout(committed.rev),unit=Object.keys(keep.profiles)[0];
  for(const bad of [
    {printers:[{kind:'printer',id:'printer-3-1',floor:3,x:-9999,y:-9999}]},
    {outlets:{gone:[1,1,0]}},
    {ports:{gone:[]}},
    {ports:{[[...outletOrigins.keys()][0]]:[{id:1,label:'TEST',kind:'Сеть',to:{seat:s.id,unit:'d:9999',jack:''}}]}},
    {profiles:{[unit]:{devices:[{type:'monitor',id:1,uid:'test'}]}}},
    {rows:[[checkedRoom,'wrong',1,1,0]]}
  ]){
    let rejected=false;
    try{loadDraft({...keep,...bad},committed)}catch{rejected=true}
    if(!rejected||JSON.stringify(snapshotLayout(committed.rev))!==JSON.stringify(keep))throw Error('lossy restore '+Object.keys(bad));
  }
  const copy=layoutCopy(keep);
  if(!validLayout(copy)||!copy.atlasCopy?.model||copy.atlasCopy.schema!==1)throw Error('copy manifest');
  const partial=structuredClone(copy);delete partial.profiles;
  if(validLayout(partial)||validLayout({...copy,atlasCopy:{schema:99}}))throw Error('incomplete or unsupported copy');
  loadDraft(copy,committed);
  loadDraft({rev:1,rows:[]},committed);
  if(!dirty)throw Error('legacy restore');
  undoEdit();
  if(dirty||siteById.get(s.id)?.profile.employee!=='TEST')throw Error('restore undo');
  if(await commitLayout()!==true||editing||committed.rev!==2)throw Error('no-op commit');
  startEditing();siteById.get(s.id).profile.notes='lost acknowledgement';trackDraft();
  if(await commitLayout()!==true||editing||committed.rev!==3)throw Error('lost response after commit');
  startEditing();siteById.get(s.id).profile.notes='retry';trackDraft();
  if(await commitLayout()!==false||!editing||!dirty||committed.rev!==3)throw Error('rejected save must retain draft');
  if(await commitLayout()!==true||editing||committed.rev!==4)throw Error('retry after refusal');
  startEditing();versions();
  const historyDialog=root.querySelector('dialog[open]');
  historyDialog.querySelector('input[type=number]').value='1';find('Проверить версию').click();
  await until(()=>!!find('Открыть как черновик'),'review history');
  if(!historyDialog.textContent.includes('4')||!historyDialog.textContent.includes(s.id))throw Error('compare with revision 4');
  const upload=[...historyDialog.querySelectorAll('input[type=file]')].at(-1);
  const transfer=new DataTransfer();
  transfer.items.add(new File([JSON.stringify({rev:1,rows:[]})],'legacy.json',{type:'application/json'}));
  upload.files=transfer.files;await upload.onchange();
  if(!historyDialog.open||!historyDialog.textContent.includes('старая копия')||!find('Открыть как черновик'))throw Error('legacy copy preview');
  find('Закрыть').click();
  siteById.get(s.id).profile.notes='parallel edit';trackDraft();
  if(!await commitLayout()||committed.rev!==6||checks['other-room']?.notes!=='concurrent'||
     siteById.get(s.id).profile.notes!=='parallel edit')throw Error('concurrent save after read');
  startEditing();siteById.get(s.id).profile.notes='preserve refused edit';trackDraft();
  if(await commitLayout()!==false||!editing||!dirty||committed.rev!==6||
     siteById.get(s.id).profile.notes!=='preserve refused edit')throw Error('permission denial must retain the draft');
  const record=device('tower',923);stockCard(record);
  const card=root.querySelector('dialog[open]'),ticket=card.querySelector('[data-record=ticket]');
  for(const [raw,valid] of [[' IT-002 ',true],['№ 123',true],['#ABC-99',true],['Z'.repeat(80),true],['Z'.repeat(81),false],['АБ-9',false],['https://tickets.invalid/#123',false],['',false]]){
   ticket.value=raw;ticket.dispatchEvent(new Event('input',{bubbles:true}));
   const open=[...card.querySelectorAll('button')].find(b=>b.textContent==='Открыть заявку'&&!b.hidden&&!b.disabled);
   if(Boolean(open)!==valid||record.ticket!==raw)throw Error('ticket state '+raw);
   if(raw&&!valid&&!card.querySelector('[role=status]')?.textContent.includes('80'))throw Error('ticket hint');
   open?.click();
  }
  card.close();
  applyLayout(committed);endEdit();
  parent.postMessage({test:'PASS'},hosted.origin);
 }catch(e){parent.postMessage({test:'FAIL '+e.message},hosted.origin)}
})();`;
new (require('node:vm').Script)(probe);
const model=injectProbe(read('office-map.html'),probe);
const prefix='projects/demo/databases/(default)/documents/atlas/layout';
let layout={name:prefix,updateTime:'2026-01-01T00:00:00Z',fields:{rev:{integerValue:'1'},json:{stringValue:'{"rev":1,"rows":[]}'}}},history;
let directory,technicalRequests=0,refused=false,denied=false;
// Runs in the signed-in shell. Only the published document and the employee's
// own role exist here. Simulate same-revision releases without touching the layout.
async function refreshStaff(tick){
 const real=window.fetch,el=sel=>document.querySelector(sel);
 const check=(ok,label)=>{if(!ok)throw Error('staff refresh '+label)};
 const wait=async(fn,label)=>{for(let i=0;i<100;i++){if(fn())return;await new Promise(r=>setTimeout(r,15))}check(false,label)};
 const next=await (await real('/mock/directory')).json(),plans=JSON.parse(next.fields.json.stringValue);
 const fifth=plans.find(f=>f.floor===5),contact=fifth.places.find(p=>p.kind==='person');
 const from=plans.find(f=>f.floor===3).places.find(p=>p.room==='301').roomId;
 const current=()=>el('#staff'),q=()=>el('#staff input[type=search]'),alert=()=>el('#staff-update')?.textContent||'';
 let reads=0,lookups=0,mode='',release,unexpected=false;
 const response=(body,status=200)=>new Response(JSON.stringify(body),{status});
 const publish=second=>{next.updateTime='2026-01-05T10:15:'+second+'Z';next.fields.json.stringValue=JSON.stringify(plans)};
 const signin=async()=>{
  const f=el('#login');f.username.value='staff@example.invalid';f.password.value='test';f.requestSubmit();
  await wait(()=>current()&&!f.querySelector('[aria-busy=true]'),'second sign-in');
 };
 window.fetch=async(url,options)=>{
  if(options?.headers?.Authorization!=='Bearer staff')return real(url,options);
  const path=new URL(url).pathname;
  if(path.endsWith('/atlasUsers/staff')){
   if(mode==='role-removed')return response({},404);
   return response({fields:{role:{stringValue:mode==='role-changed'?'viewer':'employee'}}});
  }
  if(!path.endsWith('/atlas/directory')){unexpected=true;return response({},403)}
  if(mode==='offline')throw new TypeError('no connection');
  if(mode==='busy')return response({},503);
  if(mode==='forbidden')return response({},403);
  if(mode==='withdrawn')return response({},404);
  if(mode==='slow')return new Promise(resolve=>{release=()=>resolve(response({},403))});
  if(new URL(url).searchParams.has('mask.fieldPaths')){
   lookups++;return response({updateTime:next.updateTime,fields:{rev:next.fields.rev}});
  }
  reads++;return response(next);
 };
 try{
  const click=label=>[...current().querySelectorAll('button')].find(b=>b.textContent===label).click();
  click('← К поиску');click('5 этаж');click('Коллеги');
  q().value='Тестовый';q().dispatchEvent(new Event('input'));q().focus();
  const old=current();await tick();
  check(lookups===1&&!reads&&current()===old,'unchanged publication downloaded or rebuilt');
  contact.phone='4321';publish(10);
  document.dispatchEvent(new Event('visibilitychange'));
  await wait(()=>current()!==old,'return to tab');
  check(q().value==='Тестовый'&&document.activeElement===q()&&el('.way-levels [aria-pressed=true]').textContent==='5 этаж'&&
   el('.way-kinds [aria-pressed=true]').textContent==='Коллеги'&&el('.way-lift.is-set select').value==='3'&&
   el('.way-list').textContent.includes('4321')&&reads===1,'lost query, filters, lift or new number');
  el('.way-list button').click();
  const start=()=>el('.way-route select');
  check(start().value==='3','confirmed lift after return');
  start().value=from;start().dispatchEvent(new Event('change'));el('.way-legs button:last-child').click();
  el('.way-more').open=true;el('.way-more details').open=true;
  const note=el('.way-more textarea');note.value='Проверить проход';note.dispatchEvent(new Event('input'));note.focus();
  contact.phone='5678';publish(11);await tick();
  check(el('.way-info a')?.getAttribute('href')==='tel:5678'&&start().value===from&&
    el('.way-legs button:last-child').getAttribute('aria-pressed')==='true'&&el('.way-more textarea')?.value===note.value&&
    document.activeElement===el('.way-more textarea'),'route, note or number lost on new release');
  for(const failure of ['offline','busy']){
   mode=failure;await tick();
   check(current()&&alert().includes('проверить')&&!alert().includes('снят')&&el('polyline'),'temporary issue mistaken for removal');
   mode='';await tick();check(!alert(),'reconnect');
  }
  fifth.places.splice(fifth.places.indexOf(contact),1);publish(12);await tick();
  check(q().value==='Тестовый'&&!el('.way-info a')&&!el('polyline')&&!el('.way-more textarea')&&!el('.way-lift')&&
    !el('.way-kinds').textContent.includes('Коллеги'),'removed destination, note or stale lift retained');
  mode='slow';const pending=tick();await wait(()=>!!release,'slow request');
  el('#logout').click();mode='';await signin();
  const replacement=current();release();await pending;
  check(current()===replacement,'previous session affected new login');
  for(const failure of ['withdrawn','role-changed','role-removed','forbidden']){
   mode=failure;await tick();
   check(!current()&&el('#workspace').hidden&&/снят/i.test(el('#notice').textContent)===(failure==='withdrawn')&&
    el('#notice').textContent.length>10,'wrong exit after '+failure);
   mode='';await signin();
  }
  check(!unexpected,'request for a technical document');
 }finally{window.fetch=real}
}
const mock=`<script>
const draftKey='atlas-draft:demo:admin',base={rev:1,rows:[]};
const originalDraft=JSON.stringify({base,layout:{...base,profiles:{'599-01':{devices:[]}}}});
sessionStorage.setItem(draftKey,originalDraft);
let preserved=false;
const real=fetch,opened=[];window.open=url=>opened.push(url);
const every=window.setInterval,timers=[];
window.setInterval=(fn,ms,...args)=>{if(ms===120000)timers.push(fn);return every(fn,ms,...args)};
const downloads=[],anchorClick=HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click=function(){if(this.download){downloads.push(this.download);return}return anchorClick.call(this)};
window.fetch=(url,options)=>real(String(url).replace(/^https:\\/\\/[^/]+/,'/mock'),options);
window.addEventListener('message',async e=>{
 if(e.data?.type==='atlas-export'&&e.data.layout?.profiles?.['599-01']){
  const confirm=window.confirm;let prompted=false;
  window.confirm=()=>{prompted=true;return false};
  document.getElementById('logout').click();
  window.confirm=confirm;
  preserved=prompted&&sessionStorage.getItem(draftKey)===originalDraft;
  if(!preserved){real('/result',{method:'POST',body:'FAIL logout discarded a stored draft'});return}
 }
 if(!e.data?.test)return;
 if(e.data.test==='CLOSE_PREVIEW'){document.querySelector('#preview button').click();return}
 if(e.data.test==='VIEWER_OK'){real('/result',{method:'POST',body:'PASS'});return}
 let result=e.data.test;
 if(result==='PASS')try{
  if(!preserved||!downloads.includes('atlas-1.json'))throw Error('draft lost during recovery');
  if(opened.join()!==['IT-002','123','ABC-99','Z'.repeat(80)].map(id=>'https://tickets.invalid/#/card/'+id).join())throw Error('ticket URLs');
  if(!downloads.includes('atlas.csv')||!downloads.includes('atlas-2.json')||!downloads.includes('atlas-lift-5.png'))throw Error('export controls');
  if(!document.querySelector('#preview svg'))throw Error('preview missing');
  document.querySelector('#preview button').click();document.getElementById('logout').click();
  const f=document.querySelector('form');
  if(f.username.value||f.password.value||f.password.type!=='password'||f.querySelector('details').open)throw Error('login details visible after logout');
  history.replaceState(null,'','#lift=3');
  f.username.value='staff@example.invalid';f.password.value='test';f.requestSubmit();
  for(let i=0;i<100&&!document.getElementById('staff');i++)await new Promise(r=>setTimeout(r,40));
  const view=document.getElementById('staff'),q=view.querySelector('input');
  const lift=view.querySelector('.way-lift');
  if(!lift||lift.querySelector('select').value!=='3')throw Error('lift link lost on sign in');
  lift.querySelector('button').click();
  q.value='513';q.dispatchEvent(new Event('input'));view.querySelector('.way-list button').click();
  if(!view.querySelector('.way-info').textContent.includes('513')||!view.querySelector('polyline')||document.querySelector('iframe').hasAttribute('srcdoc'))throw Error('staff navigation');
  if(view.querySelector('.way-info select').value!=='3')throw Error('route must start at the scanned lift');
  history.replaceState(null,'',location.pathname);
  q.value='1234';q.dispatchEvent(new Event('input'));view.querySelector('.way-list button').click();
  if(view.querySelector('a')?.getAttribute('href')!=='tel:1234')throw Error('extension');
  q.value='принтер';q.dispatchEvent(new Event('input'));view.querySelector('.way-list button').click();
  if(!view.querySelector('.way-info').textContent.includes('Общий принтер'))throw Error('printer');
  await (${refreshStaff})(async()=>{for(const tick of timers)await tick()});
  document.getElementById('logout').click();if(document.getElementById('staff'))throw Error('staff logout');
  f.username.value='bad-staff@example.invalid';f.password.value='test';f.requestSubmit();
  for(let i=0;i<100&&f.querySelector('button[type=submit]').disabled;i++)await new Promise(r=>setTimeout(r,40));
  const bad=document.getElementById('notice').textContent;
  if(!bad.includes('Попросите ИТ проверить публикацию')||bad.includes('private-fragment')||
     document.getElementById('staff')||!document.getElementById('workspace').hidden)throw Error('corrupt directory feedback');
  f.username.value='viewer';f.password.value='test';f.requestSubmit();return;
 }catch(err){result='FAIL '+err.message}
 real('/result',{method:'POST',body:result});
});
window.onload=async()=>{
 try{
  const f=document.querySelector('form'),reveal=document.getElementById('reveal'),reset=document.getElementById('resetPassword'),notice=document.getElementById('notice');
  if(!f.querySelector('#capsLock')?.hidden)throw Error('caps lock notice before typing');
  f.password.dispatchEvent(new KeyboardEvent('keydown',{key:'a',modifierCapsLock:true}));
  if(f.querySelector('#capsLock').hidden)throw Error('caps lock indicator');
  f.password.dispatchEvent(new Event('blur'));
  if(!f.querySelector('#capsLock').hidden)throw Error('caps lock indicator remains');
  f.username.value='wrong-format';f.password.value='example';f.requestSubmit();
  if(!notice.textContent.includes('рабочую почту')||f.username.getAttribute('aria-invalid')!=='true')throw Error('bad username hint');
  f.username.dispatchEvent(new Event('input',{bubbles:true}));
  if(notice.textContent||f.username.hasAttribute('aria-invalid'))throw Error('stale validation');
  f.username.value='offline@example.invalid';f.requestSubmit();
  for(let i=0;i<80&&f.querySelector('[aria-busy=true]');i++)await new Promise(r=>setTimeout(r,25));
  if(!notice.textContent.includes('соединение')||notice.textContent.includes('private-fragment'))throw Error('network message');
  reveal.click();if(f.password.type!=='text')throw Error('reveal');reveal.click();if(f.password.type!=='password')throw Error('hide password');
  f.username.value='admin';reset.click();if(!notice.textContent.includes('рабочую почту'))throw Error('shared password hint');
  f.username.value='staff@example.invalid';reset.click();
  for(let i=0;i<80&&reset.disabled;i++)await new Promise(r=>setTimeout(r,25));
  if(!notice.textContent.includes('придёт ссылка'))throw Error('reset mock');
  f.querySelector('details').open=true;reveal.click();
  f.username.value='admin';f.password.value='test';f.requestSubmit();
 }catch(e){real('/result',{method:'POST',body:'FAIL '+e.message})}
};
</script>`;
let finish;
const server=http.createServer(async(req,res)=>{
 const p=req.url.split('?')[0];let body='';for await(const chunk of req)body+=chunk;
 if(p==='/result'){res.end('ok');finish(technicalRequests?'FAIL technical request by employee':body);return}
 if(/^Bearer (bad-)?staff$/.test(req.headers.authorization)&&!p.endsWith('/directory')&&!p.endsWith('/atlasUsers/staff'))technicalRequests++;
 const send=(v,t='application/json')=>{res.setHeader('Content-Type',t);res.end(t==='application/json'?JSON.stringify(v):v)};
 if(p==='/')return send(pub('index.html').replace('</head>',mock+'</head>'),'text/html;charset=utf-8');
 if(['/site.js','/layout.mjs','/directory.mjs'].includes(p))return send(pub(p.slice(1)),'text/javascript');
 if(['/site.css','/directory.css'].includes(p))return send(pub(p.slice(1)),'text/css');
 if(p==='/project.json')return send({projectId:'demo',apiKey:'demo',ticketTemplate:'https://tickets.invalid/#/card/{id}'});
 if(p.includes('sendOobCode')){if(JSON.parse(body).requestType!=='PASSWORD_RESET')res.statusCode=400;return send({})}
 if(p.includes('signInWithPassword')&&body.includes('offline@')){res.statusCode=503;return send({details:'private-fragment'})}
 if(p.includes('signInWithPassword'))return send(body.includes('staff@')?{localId:'staff',idToken:body.includes('bad-staff@')?'bad-staff':'staff'}:{localId:'admin',idToken:'test'});
 if(p.endsWith('/atlasUsers/staff'))return send({fields:{role:{stringValue:'employee'}}});
 if(p.endsWith('/directory')){
  if(req.headers.authorization==='Bearer bad-staff')return send({fields:{json:{stringValue:'private-fragment'}}});
  if(req.method==='DELETE'){directory=undefined;return send({})}
  if(req.method==='PATCH')directory={...JSON.parse(body),updateTime:layout.updateTime};
  if(!directory)res.statusCode=404;
  return send(directory||{});
 }
 if(p.endsWith('/model'))return send({updateTime:layout.updateTime,fields:{gzip:{bytesValue:zlib.gzipSync(model).toString('base64')}}});
 if(p.endsWith('/layout'))return send(layout);
 if(p.endsWith('/history/1'))return send(history);
 if(p.endsWith('/documents:commit')){
  const [backup,save]=JSON.parse(body).writes;
  const rev=Number(layout.fields.rev.integerValue);
  if(backup.update.name!==prefix+'/history/'+rev||save.update.name!==prefix||save.currentDocument.updateTime!==layout.updateTime){res.statusCode=400;return send({})}
  if(rev===4){
    const live=JSON.parse(layout.fields.json.stringValue);live.rev++;
    live.checks['other-room']={notes:'concurrent'};
    layout={...layout,fields:{rev:{integerValue:'5'},json:{stringValue:JSON.stringify(live)}},updateTime:'2026-01-02T12:00:04Z'};
    res.statusCode=409;return send({});
  }
  if(rev===3&&!refused){refused=true;res.statusCode=409;return send({})}
  if(rev===6&&!denied){denied=true;res.statusCode=403;return send({})}
  if(rev===1){history=backup.update;history.fields.savedAt={timestampValue:layout.updateTime}}
  layout={...save.update,updateTime:'2026-01-02T12:00:0'+rev+'Z'};
  if(rev===1)await new Promise(r=>setTimeout(r,120));
  if(rev===2){res.destroy();return}
  return send({});
 }
 res.statusCode=404;send({});
});
server.listen(0,'127.0.0.1',()=>{
 const exe=require('./browser-path.cjs');
 const proc=withProfile('shell',dir=>spawn(exe,['--headless=new','--disable-gpu','--disable-background-networking','--no-first-run','--no-default-browser-check','--user-data-dir='+dir,'http://127.0.0.1:'+server.address().port+'/'],{windowsHide:true,stdio:'ignore'}));
 proc.once('error',()=>finish('Browser launch failed'));
 const timer=setTimeout(()=>finish('Timeout'),35000);
 finish=result=>{clearTimeout(timer);console.log(result);process.exitCode=result==='PASS'?0:1;proc.kill();server.close();server.closeAllConnections()};
});
