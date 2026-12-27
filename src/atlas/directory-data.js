function staffFields(parent,record,person){
 if(!editing)return;
 const box=detailsBox(parent,'Справочник сотрудников'+(record.publicTitle?' · включено':''));
 box.append(dom('small','Заполняйте только для публикации. Пустое название скрывает запись. После сохранения обновите справочник.'));
 dataField(box,record,'publicTitle',person?'Имя для сотрудников':'Название общего принтера');
 if(!person){
  const type=dataField(box,record,'printerKind','Тип устройства',['Принтер','МФУ']);
  type.options[0].text='По названию или модели';
  box.append(dom('small','Для публикации подходят устройства в эксплуатации или без указанного состояния.'));
 }
 if(person){
  dataField(box,record,'publicPhone','Добавочный номер (2–8 цифр)');
  box.append(action('Подставить имя и добавочный',()=>{
   record.publicTitle=record.employee||'';
   record.publicPhone=record.extensionNumber||record.devices.find(d=>d.type==='phone')?.number||'';
   for(const k of ['publicTitle','publicPhone'])box.querySelector('[data-record='+k+']').value=record[k];
   box.firstChild.textContent='Справочник сотрудников'+(record.publicTitle?' · включено':'');
  }));
 }
 box.oninput=()=>{box.firstChild.textContent='Справочник сотрудников'+(record.publicTitle?.trim()?' · включено':'')};
}
function roomHint(r){
 if(!r)return '';
 const custom=String(checks[r.id]?.hint||'').trim();
 if(custom)return custom;
 if(r.sign)return 'Рядом с входом 510';
 if(['502','504'].includes(r.label))return 'Вход через 503';
 const peers=roomSites.filter(o=>o.floor===r.floor&&o.label===r.label);
 return ({'3-r17':'У стеклянной перегородки','3-r24':'Угловая часть','3-r6':'У кабинета 304','3-r21':'У кабинета 310'})[r.id]||
  (peers.length>1?'Зона '+(1+peers.indexOf(r)):'');
}
function roomLabel(r){return r?[r.label,doorNote(r),wetRooms.get(r.label)?.kind,roomHint(r)].filter(Boolean).join(' · '):''}
function roomTitle(r){return (wetRooms.has(r.label)?'':r.floor===3&&r.label==='323'?'Коридор ':'Кабинет ')+roomLabel(r)}
function locationRoom(o){const r=siteById.get(o.room||o.publicRoom);return r?.kind==='room'&&r.floor===o.floor?r:undefined}
function extensionOf(p){return p.extensionNumber?.trim()||p.devices.find(d=>d.type==='phone'&&d.number?.trim())?.number.trim()||''}
function isComputer(d){return d.type==='tower'||d.type==='laptop'}
function legacyComputer(s){return !!(s.profile.computerNumber?.trim()||s.profile.ip?.trim()||linksTo(s,'seat:pc').length)}
function reconcilePC(s){
 const p=s.profile,dlg=toolDialog('Связать запись ПК с устройством'),pick=dom('select'),note=dom('p');
 dlg.append(dom('p',objectTitle(s)+' · '+[p.computerNumber,p.ip].filter(Boolean).join(' · ')));
 pick.add(new Option('Выберите подтверждённое устройство',''));
 for(const d of p.devices.filter(isComputer))pick.add(new Option([deviceTitle(s,d),d.number,d.asset,d.serial].filter(Boolean).join(' · '),String(d.id)));
 pick.add(new Option('Добавить системный блок','tower'));pick.add(new Option('Добавить ноутбук','laptop'));
 field(dlg,'Куда перенести имя, IP и подключения',pick);
 dlg.append(dom('p','Выбирайте новый объект, только если компьютера ещё нет в комплекте. После переноса все данные ПК будут в одной карточке.'),note);
 note.setAttribute('role','status');
 dlg.append(action('Сверить и перенести',()=>{
  if(!editing||!pick.value||siteById.get(s.id)!==s)return;
  const existing=p.devices.find(d=>String(d.id)===pick.value);
  const number=p.computerNumber?.trim()||'',ip=p.ip?.trim()||'';
  const differs=(a,b)=>a&&b&&portKey(a)!==portKey(b);
  if(existing&&(differs(number,existing.number)||differs(ip,existing.ip))){note.textContent='Имя или IP отличаются. Сверьте обе записи вручную. Ничего не изменено.';return}
  if(number&&inventoryList().some(r=>!r.legacy&&r.d!==existing&&isComputer(r.d)&&portKey(r.d.number||'')===portKey(number))){note.textContent='Это имя уже есть у другого устройства. Найдите его в реестре и проверьте место.';return}
  const cables=linksTo(s).filter(({p})=>p.to.unit==='seat:pc'||number&&p.to.unit===adUnit(number));
  const occupied=existing?linksTo(s,diskUnit(existing)).filter(x=>!cables.some(c=>c.p===x.p)):[];
  const paths=[...cables,...occupied];
  if(paths.filter(x=>x.p.kind==='Сеть').length>1){note.textContent='У ПК окажется две сетевые линии. Проверьте прямое подключение и выход PC телефона.';return}
  const jacks=paths.filter(x=>!x.p.to.pc).map(x=>portKey(x.p.to.jack||'')).filter(Boolean);
  if(new Set(jacks).size!==jacks.length){note.textContent='Два подключения используют один разъём. Сначала сверьте кабели.';return}
  askAtlas('Перенести запись в «'+pick.selectedOptions[0].text+'»? Привязок к переносу: '+cables.length+'. Исходные поля места будут очищены в черновике.',()=>{
   let d=existing;
   if(!d){const n=p.devices.length;addDevice(s,pick.value);if(p.devices.length===n){note.textContent='Освободите место для устройства.';return}d=p.devices.at(-1)}
   d.uid=d.uid||legacyId(s,d);d.number=number||d.number;d.ip=ip||d.ip;
   for(const c of cables)c.p.to.unit=diskUnit(d);
   recordMove(d,'Запись ПК места',objectTitle(s));
   p.computerNumber='';p.ip='';selectedUnit=d.id;seatView={};
   dlg.close();stationMeshes.delete(s);invalidateFloor();linkChanged('ПК привязан. Проверьте карточку и сохраните изменения.');
  });
 }));
}
function editorStart(panel){
 const intro=dom('div',null,'start-tasks'),staff=seats().filter(s=>!isStand(s));
 const named=staff.filter(s=>s.profile.employee?.trim());
 const add=(key,icon,label,detail,run)=>{
  const button=action('',run);button.dataset.task=key;
  const name=dom('span',label);name.append(dom('small',detail));
  button.append(symbol(icon),name);intro.append(button);
 };
 intro.append(dom('h4','Частые действия'));
 if(named.length<staff.length)add('assign','user','Назначить сотрудника','Выбрать место без указанного имени',()=>peopleList(null,'assign'));
 if(named.length)add('move','people','Переселить сотрудника','Перенос или обмен местами с выбором техники',()=>peopleList(null,'move'));
 add('inventory','desk_monitor','Найти устройство','По номеру, имени ПК, IP или владельцу',()=>registry(null));
 add('network','network','Проверить подключение','Найти розетку, коммутатор или порт',()=>networkList(null));
 panel.append(intro);
 const tip=dom('p',editLevel==='full'?'Сначала выберите предмет. Для перемещения перетащите его или укажите положение в карточке.':'В режиме «Данные» мебель закреплена. Для перемещения и удаления выберите «Расстановка».','start-tip');
 panel.append(tip);
}
function peopleList(saved=lastLists.people,task=''){
 if(!editing)task='';
 const assign=task==='assign',move=task==='move';
 const title=assign?'Выберите место для сотрудника':move?'Кого переселить':'Сотрудники и места';
 const dlg=toolDialog(title),q=dom('input'),scope=dom('select'),list=dom('div',null,'atlas-list people-choices'),count=dom('p');
 q.type='search';field(dlg,'Сотрудник, отдел, кабинет, телефон или ПК',q);
 const places=seats().filter(s=>!isStand(s)),hasNames=places.some(s=>s.profile.employee?.trim());
 for(const [k,t] of [['named','С сотрудником'],['all','Все места'],['empty','Без имени'],['private','Имя для справочника не задано']])scope.add(new Option(t,k));
 scope.value=assign?'empty':move||hasNames?'named':'all';
 if(!task)field(dlg,'Показать',scope);
 if(assign)dlg.append(dom('p','Здесь показаны места без имени. Перед назначением проверьте, кто за ними работает.','panelnote'));
 count.setAttribute('role','status');dlg.append(count,list);
 const controls=[q,scope];
 function refresh(){
  if(!task)lastLists.people={values:controls.map(c=>c.value)};
  const phone=phoneMatcher(q.value),words=normalizeSearch(q.value).split(' ');
  const rows=places.map(o=>{
   const p=o.profile,r=locationRoom(o),name=p.employee?.trim(),pc=[p.computerNumber,...p.devices.filter(isComputer).map(d=>d.number)].filter(Boolean).join(', ');
   const numbers=[...new Set([p.extensionNumber,...p.devices.filter(isPhone).map(d=>d.number)].map(n=>n?.trim()).filter(Boolean))];
   const sub=[o.floor+' этаж',r&&roomTitle(r),r&&roomDepartment(r),name&&objectTitle(o),p.employeeCode,...numbers,pc].filter(Boolean).join(' · ');
   const text=normalizeSearch([name,sub,objectTitle(o)].join(' '));
   return {o,p,name,sub,numbers,text};
  }).filter(r=>(scope.value==='all'||(scope.value==='empty'?!r.name:r.name&&(scope.value!=='private'||!r.p.publicTitle)))&&
   (r.numbers.some(phone)||words.every(w=>r.text.includes(w))||(locationRoom(r.o)&&matchesRoom(locationRoom(r.o),q.value))));
  rows.sort((a,b)=>a.o.floor-b.o.floor||a.o.id.localeCompare(b.o.id,'ru',{numeric:true}));
  count.textContent=rows.length?'Найдено мест · '+rows.length:task?'Совпадений нет. Измените запрос.':'Нет подходящих мест. Измените поиск или выберите «Все места».';
  list.replaceChildren(...rows.map(r=>{
   const b=action('',()=>listJump(dlg,'people',controls,list,b,()=>{
    choose(r.o,true);el('.seat-tabs button')?.click();
    if(move&&editing)moveEmployee(r.o);
    if(assign&&editing)el('.inspector [data-record=employee]')?.focus();
   }));
   b.append(dom('b',r.name||objectTitle(r.o)),dom('small',r.sub));return b;
  }));
 }
 q.oninput=scope.oninput=refresh;restoreList(saved,controls,list,refresh);
}
// Missing status and class are common in older layouts. Keep the original
// record intact when it is temporarily absent from the public directory.
function availablePrinter(d){return !d.life?.trim()||d.life.trim()==='В эксплуатации'}
function publicationEditor(){
 const dlg=toolDialog('Подготовка справочника'),q=dom('input'),list=dom('div',null,'share-list'),note=dom('p');
 dlg.classList.add('wide-tools','share-editor');q.type='search';q.placeholder='Кабинет, имя или принтер';
 const filters=dom('div',null,'share-filters'),scope=dom('select'),empty=dom('div',null,'share-empty'),bar=dom('div',null,'share-bar');
 const entries=[];
 const alert=dom('p',null,'share-error');alert.id='share-error';alert.setAttribute('role','alert');
 dlg.append(dom('p','Отметьте разрешённые записи. Проверьте, что увидят сотрудники. Снимите отметку, чтобы убрать запись при следующей публикации. После проверки сохраните карту.'),filters);
 field(filters,'Поиск',q);field(filters,'Показать',scope);
 for(const [value,label] of [['all','Все записи'],['on','Выбранные'],['off','Без отметки']])scope.add(new Option(label,value));
 empty.append(dom('p','Совпадений нет. Можно изменить запрос или показать все записи.'),action('Сбросить фильтры',()=>{reset();q.focus()}));
 function add(o,d,person){
  const r=locationRoom(o),source=person?d.employee:(d.name||d.model);
  const kind=person?'Сотрудник':d===o?printerKind(o):deviceLabel(o,d);
  const excluded=!person&&!availablePrinter(d);
  const caption=[kind,o.floor+' этаж',roomLabel(r),objectTitle(o),source,excluded&&d.life+' · не войдёт в публикацию'].filter(Boolean).join(' · ');
  const row=dom('div',null,'share-row'),on=dom('input'),title=dom('input'),phone=dom('input');
  on.type='checkbox';on.checked=!!d.publicTitle?.trim();on.setAttribute('aria-label','Показывать · '+caption);
  title.value=d.publicTitle||(person?source||'':'');title.placeholder=person?'Открытое имя':'Понятное название принтера';title.maxLength=90;
  phone.value=person?(on.checked?d.publicPhone||'':extensionOf(d)):'';phone.placeholder='Не показывать номер';phone.maxLength=8;
  const label=dom('label');label.append(on,document.createTextNode(caption));row.append(label);
  field(row,person?'Имя для сотрудников':'Название для сотрудников',title);
  const type=person?null:dom('select');
  if(person){phone.inputMode='numeric';field(row,'Добавочный',phone)}
  else{
   for(const name of ['Принтер','МФУ'])type.add(new Option(name,name));
   type.value=printerKind(o,d);type.disabled=!on.checked;
   field(row,'Тип устройства',type);
  }
  on.onchange=()=>{
   title.disabled=phone.disabled=!on.checked;
   if(type)type.disabled=!on.checked;
   clearError();refresh();
   if(row.hidden){
    const next=entries.slice(entries.findIndex(e=>e.on===on)+1).find(e=>!e.row.hidden);
    (next?.on||entries.findLast(e=>!e.row.hidden)?.on||scope).focus();
   }
  };
  title.disabled=phone.disabled=!on.checked;
  title.oninput=phone.oninput=clearError;
  entries.push({row,caption,on,title,phone,type,initialType:type?.value,d,person,excluded});list.append(row);
 }
 for(const o of [...seats(),...floorPrinters()]){
  if(o.kind==='seat'&&!isStand(o)&&(o.profile.employee||o.profile.publicTitle))add(o,o.profile,true);
  for(const d of o.profile?.devices||[o])if(d.type==='printer'||d.kind==='printer')add(o,d,false);
 }
 function refresh(){
  const words=normalizeSearch(q.value).split(' ');
  let shown=0,checked=0,hidden=0;
  for(const e of entries){
   const text=normalizeSearch([e.caption,e.title.value,e.phone.value].join(' '));
   if(e.on.checked){checked++;if(e.excluded)hidden++}
   e.row.hidden=(scope.value!=='all'&&e.on.checked!==(scope.value==='on'))||!words.every(w=>text.includes(w));
   if(!e.row.hidden)shown++;
  }
  note.textContent='Выбрано '+checked+' из '+entries.length+(hidden?' · Не войдут '+hidden:'')+(shown!==entries.length?' · В списке '+shown:'');
  empty.hidden=!!shown||!entries.length;
 }
 function reset(){q.value='';scope.value='all';refresh()}
 function clearError(){
  const invalid=list.querySelector('[aria-invalid=true]');
  invalid?.removeAttribute('aria-invalid');invalid?.removeAttribute('aria-describedby');alert.remove();
 }
 const snapshot=()=>JSON.stringify(entries.map(e=>[e.on.checked,e.title.value,e.phone.value,e.type?.value])),initial=snapshot();
 const close=()=>{if(snapshot()===initial)dlg.close();else askAtlas('Закрыть без применения изменений справочника?',()=>dlg.close())};
 dlg.querySelector('.atlas-top button').onclick=close;dlg.oncancel=e=>{e.preventDefault();close()};
 note.setAttribute('role','status');
 q.oninput=scope.onchange=()=>{refresh();list.scrollTop=0};
 refresh();const apply=action('Применить к черновику',()=>{
  if(!editing)return;
  clearError();
  const bad=entries.find(e=>e.on.checked&&(!e.title.value.trim()||e.title.value.trim().length>90||e.phone.value.trim()&&!/^\d{2,8}$/.test(e.phone.value.trim())));
  if(bad){
   if(bad.row.hidden)reset();
   const label=bad.title.value.trim(),invalid=!label||label.length>90?bad.title:bad.phone;
   bad.row.append(alert);
   alert.textContent=invalid===bad.phone?'Укажите от 2 до 8 цифр или оставьте поле пустым.':
    bad.person?'Укажите имя длиной до 90 знаков.':'Укажите название принтера длиной до 90 знаков.';
   invalid.setAttribute('aria-invalid','true');invalid.setAttribute('aria-describedby',alert.id);
   bad.row.scrollIntoView({block:'center'});invalid.focus({preventScroll:true});return;
  }
  for(const e of entries){
   if(!e.on.checked&&!e.d.publicTitle)continue;
   // Renaming an old MFP must not turn it into a print-only device.
   if(e.type&&e.on.checked&&(e.type.value!==e.initialType||e.title.value.trim()!==e.d.publicTitle))e.d.printerKind=e.type.value;
   e.d.publicTitle=e.on.checked?e.title.value.trim():'';
   if(e.person)e.d.publicPhone=e.on.checked?e.phone.value.trim():'';
  }
  dlg.close();renderInspector();status('Состав подготовлен. Сохраните карту, затем откройте справочник для проверки и публикации.');
 },'primary-action');
 dlg.applyDraft=()=>apply.click();
 if(!entries.length){
  filters.hidden=bar.hidden=true;apply.disabled=true;
  list.append(dom('p','Пока нет записей. Заполните ФИО в карточке места или добавьте принтер.'));
 }
 bar.append(note,apply);dlg.append(list,empty,bar);q.focus();
}
function publicationChanges(dlg,old,next){
 const rows=plans=>plans.flatMap(f=>f.places.map(p=>JSON.stringify([f.floor,p.roomId,p.kind,p.title,p.room,p.hint,p.department,p.phone,p.sign,p.printerKind].map(v=>String(v||'').trim().slice(0,90)))));
 const diff=(a,b)=>{const rest=b.slice();return a.filter(x=>{const i=rest.indexOf(x);if(i<0)return true;rest.splice(i,1);return false})};
 const a=rows(old),b=rows(next),added=diff(b,a),removed=diff(a,b);
 const changed=[];
 for(let i=added.length-1;i>=0;i--){
  const [floor,id,kind]=JSON.parse(added[i]);
  if(kind!=='room'||!id)continue;
  const j=removed.findIndex(item=>{
   const [f,key,k]=JSON.parse(item);
   return k==='room'&&key===id&&floor===f;
  });
  if(j>=0)changed.push([removed.splice(j,1)[0],added.splice(i,1)[0]]);
 }
 const box=detailsBox(dlg,'Изменения записей · добавится '+added.length+' · изменится '+changed.length+' · исчезнет '+removed.length,!!(removed.length||changed.length));
 const description=item=>{
  const [floor,,kind,title,room,hint,department,phone,sign,printer]=JSON.parse(item);
  return [floor+' этаж',title,printer,kind!=='room'&&room,doorNote({sign}),hint,department,phone].filter(Boolean).join(' · ');
 };
 for(const [before,after] of changed.reverse())box.append(dom('p',description(before)+' → '+description(after)));
 for(const [sign,items] of [['−',removed],['+',added]])for(const item of items)box.append(dom('p',sign+' '+description(item)));
}
function staffPlans(excluded){
 return plans.map(f=>{
  const lift=liftLobby(f),grid=routeGrid(f),places=[],trees=new Map();
  const point=({x,y})=>[x,y];
  function add(kind,title,o,room,phone='',printer){
   if(printer&&!availablePrinter(printer)){
    if(title?.trim())excluded?.push([f.n+' этаж',title,printer.life].join(' · '));
    return;
   }
   if(!title?.trim())return;
   if(phone&&!/^\d{2,8}$/.test(phone))throw Error('Проверьте добавочный номер в справочнике: '+title);
   let path=floorRoute(f,lift,o,grid,trees)?.points||[],toRoom=false;
   if(!path.length&&room&&room!==o){
    path=floorRoute(f,lift,room,grid,trees)?.points||[];toRoom=!!path.length;
   }
   places.push({kind,title,phone,...(printer?{printerKind:printerKind(o,printer)}:{}),roomId:room?.id||"",...(room?.sign?{sign:room.sign}:{}),hint:roomHint(room),room:String(room?.label||''),department:checks[room?.id]?.department||'',point:point(o),path,toRoom});
  }
  for(const r of roomSites.filter(r=>r.floor===f.n))add('room',wetRooms.has(r.label)?roomTitle(r):(r.floor===3&&r.label==='323'?'Коридор ':'Кабинет ')+r.label,r,r);
  for(const s of [...seats(),...floorPrinters()].filter(s=>s.floor===f.n)){
   const room=locationRoom(s),p=s.profile;
   if(s.kind==='printer'&&!s.stand)add('printer',s.publicTitle,s,room,'',s);
   if(!p)continue;
   if(!isStand(s)&&s.kind==='seat')add('person',p.publicTitle,s,room,p.publicPhone?.trim());
   for(const d of p.devices)if(d.type==='printer')add('printer',d.publicTitle,s,room,'',d);
  }
  const {via,links}=staffConnections(f,grid,places);
  return {floor:f.n,outline:f.boundary.map(([x,y])=>[x,y]),walls:f.arch.lines.map(a=>a.slice(0,4)),lift:point(lift),places,links,via};
 });
}
// Export only verified segments between public destinations. The employee
// browser receives neither the obstacle grid nor the furniture records.
function staffConnections(f,grid,places){
 const nodes=new Map(),via=[],links=[],seen=new Set(),limit=4096;
 function index(p){
  const cell=grid.index(...p);
  if(!nodes.has(cell))nodes.set(cell,nodes.size);
  return nodes.get(cell);
 }
 function link(a,b){
  const i=Math.max(a,b),j=Math.min(a,b),key=i+','+j;
  if(i!==j&&!seen.has(key)){seen.add(key);links.push([i,j])}
 }
 // Keep the original indices first so older clients can ignore extra turns.
 for(const place of places)for(const p of place.path)index(p);
 const base=[...nodes.keys()];
 const endpoints=places.filter(p=>p.path.length),lastCell=p=>grid.index(...p.path.at(-1));
 const rooms=endpoints.filter(p=>p.kind==='room').map(lastCell);
 const other=new Set(endpoints.filter(p=>p.kind!=='room').map(lastCell));
 // Every room can be a starting point. Include the last turns to published
 // desks and printers too, so a trip across a room needn't return to its door.
 // Reuse one search per origin and never include private assets in the graph.
 for(let i=0;i<rooms.length&&links.length<limit;i++){
  const trees=new Map();
  for(const goal of [...rooms.slice(0,i),...other]){
   if(links.length>=limit)break;
   if(goal===rooms[i])continue;
   const route=traceRoute(f,grid,grid.free,[{i:rooms[i]}],[{i:goal}],trees);
   if(!route||links.length+route.points.length-1>limit)continue;
   let previous;
   for(const p of route.points){
    const id=index(p);
    if(id===base.length+via.length)via.push(p);
    if(previous!==undefined)link(previous,id);
    previous=id;
   }
  }
 }
 // Add shortcuts between known lift-path points, with a bounded edge count.
 for(let i=1;i<base.length&&links.length<limit;i++)for(let j=0;j<i&&links.length<limit;j++){
  if(grid.clearLine(base[i],base[j],grid.free))link(i,j);
 }
 return {links,via};
}
