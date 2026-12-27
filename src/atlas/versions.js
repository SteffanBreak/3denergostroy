function trackDraft(){
 if(!editing)return;
 const data=snapshotLayout(committed.rev);
 dirty=JSON.stringify(data)!==baseline;
 if(hosted)parent.postMessage({type:'atlas-draft',layout:dirty?data:null,original:originalDraft},hosted.origin);
 updateVersion();
}
function clearDraft(){
 dirty=false;originalDraft=null;
 if(hosted)parent.postMessage({type:'atlas-draft',layout:null},hosted.origin);
 updateVersion();
}
function updateVersion(){
 draftState.classList.toggle('has-changes',dirty);
 draftState.textContent=dirty?'Не сохранено':'Без изменений';
 versionButton.replaceChildren(symbol('history'),dom('span',hosted?'История · '+committed.rev:'Версии и копии'));
 versionButton.title=(dirty?'Есть несохранённые изменения. ':'')+(hosted?.version||'Локальный файл');
}
function acceptPending(){
 if(editing||!pendingLayout||deskVisit||tour.open)return;
 const value=pendingLayout;pendingLayout=null;
 if(value.rev<=committed.rev)return;
 adoptLayout(value);if(!siteById.has(state.selection))state.selection=null;
 parent.postMessage({type:'atlas-adopt',layout:value},hosted.origin);update();updateVersion();status('Карта обновлена · версия '+value.rev);
}
// Rebuilding a layout can skip references that no longer exist in this model.
// Inspect the applied state before accepting a restore or writing an older model back.
function missingLayoutObjects(data){
 const lost=new Set();
 function profile(id,raw,actual){
  if(!actual||!readProfile(raw,actual)||raw.devices.length!==actual.devices.length||
     raw.devices.some((d,i)=>d.id!==actual.devices[i].id||d.type!==actual.devices[i].type||
       d.uid&&d.uid!==actual.devices[i].uid)||raw.uid&&raw.uid!==actual.uid)lost.add(id);
 }
 for(const [room,id,x,y,a] of data.rows){
  const seat=siteById.get(id);
  if(seat?.kind!=='seat'||seat.room!==room||seat.x!==x||seat.y!==y||seat.angle!==a)lost.add(id);
 }
 for(const [id,p] of Object.entries(data.profiles||{}))profile(id,p,siteById.get(id)?.profile);
 for(const p of data.printers||[]){
  const actual=siteById.get(p.id);
  if(actual?.kind!=='printer'||p.floor!==actual.floor||p.publicRoom&&p.publicRoom!==actual.publicRoom)lost.add(p.id);
  if(p.profile)profile(p.id,p.profile,actual?.profile);
 }
 for(const id of data.removed||[])if(!originalSeats.has(id)||siteById.has(id))lost.add(id);
 for(const id of data.removedOutlets||[])if(!removedOutlets.has(id))lost.add(id);
 for(const [id,pos] of Object.entries(data.outlets||{})){
  const o=siteById.get(id);
  if(!outletOrigins.has(id)||!Array.isArray(pos)||pos[0]!==o.x||pos[1]!==o.y||pos[2]!==o.angle)lost.add(id);
 }
 for(const [id,ports] of Object.entries(data.ports||{})){
  const saved=siteById.get(id)?.ports;
  if(!outletOrigins.has(id)||saved?.length!==ports.length){lost.add(id);continue}
  for(const [i,p] of ports.entries()){
   const dest=saved[i].to,t=p.to;
   if(saved[i].id!==p.id||t&&(!dest||t.seat!==dest.seat||!sameUnit(siteById.get(t.seat),t.unit,dest.unit)||
      (t.pc||'')!==(dest.pc||'')))lost.add(id);
  }
 }
 return [...lost].slice(0,6).join(', ');
}
// Check the fully restored model too. Implicit factory devices are absent from layout.profiles.
function inventoryConflict(){
 const owners=new Map(),network=new Set(),jacks=new Set();
 for(const place of [...seats(),...floorPrinters(),{id:'Склад',profile:{devices:stock}}]){
  const devices=place.profile?.devices||[];
  for(const d of place.kind==='printer'?[place,...devices]:devices){
   const uid=d.uid||legacyId(place,d);
   if(owners.has(uid))return 'Один ID устройства указан дважды — '+owners.get(uid)+' и '+place.id+'.';
   owners.set(uid,place.id);
  }
 }
 for(const id of outletOrigins.keys()){
  for(const p of siteById.get(id).ports){
   if(!p.to)continue;
   const {seat,unit,pc,jack}=p.to,place=siteById.get(seat);
   for(const key of [unit,pc].filter(Boolean)){
    const d=unitDevice(place,key);
    const endpoint=JSON.stringify([seat,d?diskUnit(d):key]);
    if(p.kind==='Сеть'){
     if(network.has(endpoint))return 'У одного устройства две сетевые линии. Проверьте '+seat+' и '+id+'.';
     network.add(endpoint);
    }
    if(key===unit&&jack?.trim()){
     const plug=JSON.stringify([endpoint,portKey(jack)]);
     if(jacks.has(plug))return 'Повтор разъёма «'+jack+'». Проверьте '+seat+' и '+id+'.';
     jacks.add(plug);
    }
   }
  }
 }
 return '';
}
// An unopened recovery belongs to this tab until it is resumed or explicitly replaced.
let pendingRecovery=hosted?.role==='admin'&&hosted.draft?.layout!=null;
function recoverDraft(startFresh=false){
 const {layout,base}=hosted.draft,known=validLayout(layout);
 const dialog=toolDialog('Остался черновик этой вкладки');
 dialog.dataset.recovery='';
 const error=dom('p',null,'restore-warning'),buttons=dom('div',null,'restore-actions');
 const download=action('Скачать JSON',()=>exportFile({layout:known?layoutCopy(layout):layout}));
 error.setAttribute('role','alert');error.hidden=true;
 const resume=action('Продолжить правку',()=>{
  try{
   loadDraft(layout,base);
   pendingRecovery=false;dialog.close();
  }catch(e){warn(e.message);status(e.message)}
 },'primary-action');
 function warn(message){
  error.textContent=message+' Скачайте JSON до выхода или начала новых правок.';
  error.hidden=false;resume.classList.remove('primary-action');
  download.classList.add('primary-action');
  // On first load the sandbox needs keyboard or pointer input before it may focus.
  if(known)download.focus();
 }
 if(known)buttons.append(resume);
 buttons.append(download);
 if(startFresh)buttons.append(action('Начать с текущей карты',()=>{
  askAtlas('Черновик этой вкладки будет заменён. Если его нужно сохранить, вернитесь и скачайте JSON.',()=>{
   pendingRecovery=false;dialog.close();startEditing();
  },{title:'Отказаться от прежнего черновика?',confirm:'Начать заново',cancel:'К черновику',danger:true});
 }));
 dialog.append(dom('p','Версия '+(base?.rev??'—')+' · на сервере '+committed.rev),error,buttons);
 if(!known)warn('Карта не распознала формат прежнего черновика.');
 return dialog;
}
function loadDraft(data,base){
 if(!validLayout(data)||!validLayout(base))throw Error('Неверный формат копии.');
 const wasEditing=editing,previous=captureEditState();
 if(!editing)startEditing();
 let problem='';
 try{
  beginEditAction();applyLayout(data);
  const lost=missingLayoutObjects(data);
  problem=lost?'Проверьте объекты '+lost+'.':inventoryConflict();
  if(problem)throw Error();
  originalDraft=base;refreshTerms();update();finishEditAction();trackDraft();
 }catch{
  // A failed import must not send a deletion for the draft still held by the host.
  editActionBefore=editingField=null;editing=wasEditing;
  restoreEditState(previous,{syncDraft:false});
  throw Error('Копия несовместима с картой. Черновик не изменён.'+(problem?' '+problem:''));
 }
 status('Открыт черновик. Проверьте карту и нажмите «Сохранить».');
}
function compareDirectory(data){
 if(!Array.isArray(data?.computers)||!data.computers.every(h=>h&&typeof h.name==='string'&&h.name.trim()&&typeof h.seat==='string'&&['ok','unavailable'].includes(h.status)))throw Error('format');
 const local=new Map(),external=new Map(),rows=[];
 const add=(map,k,v)=>{if(!map.has(k))map.set(k,[]);map.get(k).push(v)};
 for(const s of seats().filter(s=>!isStand(s))){
  for(const name of [s.profile.computerNumber,...s.profile.devices.filter(isComputer).map(d=>d.number)]){
   if(name?.trim())add(local,portKey(name),s);
  }
 }
 for(const h of data.computers)add(external,portKey(h.name),h);
 for(const h of data.computers){
  const k=portKey(h.name),matches=local.get(k)||[],s=siteById.get(h.seat.trim());
  const known=s?.kind==='seat'&&!isStand(s);
  const reason=external.get(k).length>1?'Повтор имени в выгрузке':matches.length>1?'Повтор имени на карте':!known?'Нет такого места на карте':!matches.length?'Имя не внесено на карту':matches[0]!==s?'Указаны разные места':h.status==='unavailable'?'AD не подтвердил запись ПК':'';
  rows.push({name:h.name,reason,detail:'AD · '+(h.seat||'место не указано')+' / Карта · '+(matches.map(o=>o.id).join(', ')||'нет совпадения'),seat:matches[0]||(known?s:null),host:reason?null:{...h,name:h.name.trim(),seat:s.id}});
 }
 for(const [name,places] of local)if(!external.has(name))for(const s of places)rows.push({name,reason:'Нет в этой выгрузке',detail:'Карта · '+s.id,seat:s});
 return rows;
}
function adCheck(parent){
 const directory=dom('input');directory.type='file';directory.accept='.json';
 field(parent,'Выгрузка Active Directory в формате JSON',directory);
 const info=dom('div');parent.append(dom('p','Сравнение выполняется в этой вкладке. Сначала проверьте расхождения. Имена, адреса и расположение техники на карте не изменятся.'),info);
 directory.onchange=async()=>{
  info.replaceChildren();
  try{
   const file=directory.files[0];if(!file)return;if(file.size>2000000)throw Error();
   const data=JSON.parse(await file.text());if(directory.files[0]!==file)return;
   const rows=compareDirectory(data),matched=rows.filter(r=>r.host).map(r=>r.host);
   const date=Date.parse(data.updatedAt);
   info.append(dom('p','Дата выгрузки · '+(Number.isFinite(date)?new Date(date).toLocaleString('ru'):'не указана')),
    dom('p','Совпали имя и место · '+matched.length+' / Требуют сверки · '+(rows.length-matched.length)));
   const list=dom('div',null,'atlas-list'),q=dom('input'),only=dom('input'),label=dom('label');
   q.type='search';only.type='checkbox';only.checked=matched.length!==rows.length;
   label.append(only,document.createTextNode(' Только расхождения'));field(info,'Поиск по имени, месту или причине',q);info.append(label,list);
   function refresh(){
    list.replaceChildren();
    for(const r of rows.filter(r=>(!only.checked||r.reason)&&portKey([r.name,r.reason,r.detail].join(' ')).includes(portKey(q.value)))){
     const line=r.seat?action('',()=>{parent.closest('dialog').close();choose(r.seat,true)}):dom('div');
     line.append(dom('b',r.name+' · '+(r.reason||'Совпадение')),dom('small',r.detail));list.append(line);
    }
    if(!list.children.length)list.append(dom('p','Подходящих записей нет.'));
   }
   q.oninput=only.onchange=refresh;refresh();
   const apply=action('Показать совпадения в карточках',()=>{
    hosts.splice(0,hosts.length,...matched);refreshTerms();update();
    apply.disabled=true;info.append(dom('p','В этой вкладке показаны только совпавшие записи. После перезагрузки вернутся исходные сведения. Статус учётной записи не показывает доступность ПК.'));
   });
   apply.disabled=!matched.length;info.append(apply);
  }catch{info.textContent='Не удалось прочитать выгрузку. Проверьте формат JSON и размер файла до 2 МБ.'}
 };
}
// Compare saved records, not just object IDs. An omitted override returns a built-in
// object to the model. An omitted custom seat or stock entry disappears entirely.
function restoreChanges(current,copy){
 const changes=[];
 const ordered=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
  ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
 function compare(title,before,after,added,removed){
  const groups=new Map();
  for(const id of new Set([...before.keys(),...after.keys()])){
   if(before.has(id)&&after.has(id)&&ordered(before.get(id))===ordered(after.get(id)))continue;
   const kind=!before.has(id)?added:!after.has(id)?removed:'Изменятся';
   const label=typeof kind==='function'?kind(id):kind;
   if(!groups.has(label))groups.set(label,[]);
   groups.get(label).push(id);
  }
  for(const [label,ids] of groups)changes.push({label,title,ids});
 }
 const rows=l=>new Map(l.rows.map(r=>[r[1],r]));
 compare('места',rows(current),rows(copy),id=>originalSeats.has(id)?'Изменятся':'Добавятся',
  id=>originalSeats.has(id)?'Вернутся к плану':'Исчезнут');
 for(const [key,title,field] of [['printers','принтеры и тумбы','id'],['stock','записи склада','uid']]){
  const records=l=>new Map((l[key]||[]).map(d=>[d[field],d]));
  compare(title,records(current),records(copy),'Добавятся','Исчезнут');
 }
 for(const [key,title] of Object.entries({profiles:'карточки мест',checks:'обследования',ports:'порты',outlets:'розетки'})){
  compare(title,new Map(Object.entries(current[key]||{})),new Map(Object.entries(copy[key]||{})),'Появятся правки','Сбросятся правки');
 }
 for(const [key,title] of Object.entries({removed:'места',removedOutlets:'розетки',removedFurniture:'мебель'})){
  const deleted=l=>new Map((l[key]||[]).map(id=>[id,true]));
  compare(title,deleted(current),deleted(copy),'Исчезнут','Вернутся');
 }
 return changes;
}
function versions(){
 const dlg=toolDialog('Версии и восстановление');
 dlg.append(dom('p','Модель · '+(hosted?.version||'локальный файл')),dom('p','Расстановка · '+committed.rev+(dirty?' · есть несохранённые изменения':'')));
 if(hosted&&hosted.role!=='admin')return;
 if(!hosted)dlg.append(dom('p','Правки сохраняются в этом браузере. Для переноса на другое устройство скачайте HTML-карту или копию JSON.'));
 adCheck(detailsBox(dlg,'Сверка с Active Directory'));
 if(incompatibleLayout)dlg.append(dom('p','Сохранение остановлено. Эта модель не загрузила объекты '+incompatibleLayout+'. Скачайте исходную расстановку.'));
 dlg.append(action('Скачать копию JSON',()=>exportFile({layout:layoutCopy(editing&&!incompatibleLayout?snapshotLayout(committed.rev):committed)})));
 if(!editing){dlg.append(dom('p','Для восстановления включите редактирование.'));return}
 dlg.append(dom('h4','Восстановление всей карты'),dom('p','Сначала сравните записи. При замене в черновик попадёт вся карта из копии, включая склад и подключения.'));
 const note=dom('div',null,'restore-summary');note.tabIndex=-1;
 const current=snapshotLayout(committed.rev);
 let request=0;
 function showCopy(layout,description){
  if(!validLayout(layout)){note.textContent='Копия неполна или несовместима с этой версией карты.';return}
  note.replaceChildren(dom('p',description));
  const changes=restoreChanges(current,layout);
  if(!changes.length){
   note.append(dom('p','Копия совпадает с текущей картой. Заменять черновик не нужно.'));
   revealComparison();return;
  }
  const total=changes.reduce((n,group)=>n+group.ids.length,0);
  note.append(dom('b','Изменений в записях · '+total));
  if(dirty)note.append(dom('p','Несохранённые правки будут заменены. Скачайте текущий черновик перед восстановлением.','restore-warning'),
   action('Скачать текущий черновик',()=>exportFile({layout:layoutCopy(current)})));
  if(layout.atlasCopy&&layout.atlasCopy.model!==(hosted?.version||'локальный файл'))
   note.append(dom('p','Копия сделана в другой версии модели. Проверьте объекты после открытия.','restore-warning'));
  if(pendingLayout?.rev>committed.rev)note.append(dom('p','Есть более новая версия карты · '+pendingLayout.rev+'. При сохранении будут учтены изменения коллеги.','restore-warning'));
  const box=detailsBox(note,'Список изменений',true);
  const items=new Map([...(layout.stock||[]),...current.stock].map(d=>[d.uid,d]));
  function describe(id,title){
   const obj=siteById.get(id);
   let name;
   if(title==='записи склада'){
    const d=items.get(id);name=d&&(d.name||d.model||catalog[d.type]?.name);
   }else if(id.startsWith('drawing:'))name=drawingIssues.find(q=>q.id===id.slice(8))?.title;
   else if(obj?.kind==='room')name=roomTitle(obj);
   else if(obj?.kind==='printer'||outletOrigins.has(id))name=obj&&objectTitle(obj);
   return name&&!name.includes(id)?name+' · '+id:name||id;
  }
  for(const {label,title,ids} of changes){
   const long=ids.length>6,row=dom(long?'details':'div',null,'restore-row');
   const lines=dom('div',null,'restore-records');
   lines.textContent=ids.map(id=>describe(id,title)).join('\n');
   row.append(dom(long?'summary':'b',label+' · '+title+' ('+ids.length+')'),lines);
   box.append(row);
  }
  const error=dom('p',null,'restore-warning');error.setAttribute('role','alert');error.hidden=true;error.tabIndex=-1;
  const target=hosted?'Общая карта изменится после сохранения.':'Карта в этом браузере изменится после сохранения.';
  note.append(error,action('Открыть как черновик',()=>{
   askAtlas('Изменений в записях · '+total+'. '+target+' До сохранения можно отменить замену.',()=>{
    try{
     if(JSON.stringify(snapshotLayout(committed.rev))!==JSON.stringify(current))throw Error('Черновик изменился. Откройте сравнение заново.');
     loadDraft(layout,committed);dlg.close();
    }catch(e){error.textContent=e.message;error.hidden=false;error.focus();status(e.message)}
   },{title:'Заменить черновик целиком?',confirm:'Заменить черновик',cancel:'К сравнению',danger:true});
  },'primary-action'));
  revealComparison();
 }
 function revealComparison(){
  note.focus({preventScroll:true});note.scrollIntoView({block:'start'});
 }
 if(hosted){
  const n=numberField(dlg,'Номер предыдущей версии',Math.max(1,committed.rev-1));
  n.oninput=()=>{request++;note.replaceChildren()};
  dlg.append(action('Проверить версию',async()=>{
   const id=++request,rev=n.valueAsNumber;
   if(!Number.isInteger(rev)||rev<1||rev>=committed.rev){note.textContent='Укажите существующую версию до текущей.';return}
   note.textContent='Сравниваем версии…';
   try{
    const r=await hostRequest('atlas-history',{rev,current});
    if(request===id)showCopy(r.layout,'Версия '+rev+' · заменена '+new Date(r.date).toLocaleString('ru')+' · автор изменения (UID) '+r.author);
   }catch{if(request===id)note.textContent='Копия недоступна. История начинается с первого сохранения после установки обновления.'}
  }));
 }
 const file=dom('input');file.type='file';file.accept='.json';
 field(dlg,'Восстановить из своей копии JSON',file);
 file.onchange=async()=>{
  const id=++request;
  note.textContent='Проверяем копию…';
  try{
   const f=file.files[0];if(!f||f.size>900000)throw Error();
   const data=JSON.parse(await f.text());if(!validLayout(data))throw Error();
   const description=data.atlasCopy?'модель '+data.atlasCopy.model:'старая копия без версии модели';
   if(request===id)showCopy(data,'JSON · версия '+data.rev+' · '+description);
  }catch{if(request===id)note.textContent='Проверьте размер, формат и целостность копии. Черновик не изменён.'}
 };
 dlg.append(note);
}
