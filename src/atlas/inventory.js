function legacyId(o,d){return 'base/'+o.id+'/'+d.id}
function overlapsDevice(d,items){
 const [w,h]=footprint(d);
 return items.some(other=>{
  if(other===d||surfaceOf(other.type)!==surfaceOf(d.type))return false;
  const [a,b]=footprint(other);
  return Math.abs(other.u-d.u)<(w+a)/2-.001&&Math.abs(other.v-d.v)<(h+b)/2-.001;
 });
}
function recordMove(d,from,to){
 d.moves=[d.moves,new Date().toISOString().slice(0,10)+' · '+from+' → '+to].filter(Boolean).join('\n');
}
function stockIssueProblem(d){
 return d.life==='В ремонте'?'Устройство в ремонте. После ремонта измените состояние.':
   d.life==='Списано'?'Устройство списано. Выдача недоступна.':'';
}
function deviceAt(s,d){
 if(!s)return stock.includes(d);
 return siteById.get(s.id)===s&&(s===d?s.kind==='printer'&&!isStand(s):s.profile?.devices.includes(d));
}
function cableNames(s,d){
 return s?linksTo(s,s===d?undefined:diskUnit(d)).map(({o,p})=>objectTitle(o)+' · '+p.label):[];
}
function detachDevice(s,d){
 if(!s){stock.splice(stock.indexOf(d),1);return}
 if(s===d){
  freeLinks(s);sites.splice(sites.indexOf(s),1);siteById.delete(s.id);
  if(state.selection===s.id)state.selection=null;
 }else{
  freeLinks(s,diskUnit(d));s.profile.devices.splice(s.profile.devices.indexOf(d),1);stationMeshes.delete(s);
 }
}
// Keep the printed QR identity separate from the floor-local or stand-local ID.
function printerRecord(s,d){
 return {...inventoryRecord(d),uid:d.uid||legacyId(s,d),printerKind:printerKind(s,d),name:d.customName||d.name||'',
  model:d.model||'',cartridges:d.cartridges||'',...(d.survey?{survey:readSurvey(d.survey)}:{})};
}
function printerLocation(o,room=locationRoom(o)||unambiguousRoomAt(o.floor,o.x,o.y)){
 return [o.floor+' этаж',room&&roomTitle(room),(o.kind==='seat'||isStand(o))&&objectTitle(o)].filter(Boolean).join(' · ');
}
function finishPrinterDrop(o,sx,sy){
 const {floor,x,y}=o,old=unambiguousRoomAt(floor,sx,sy),room=unambiguousRoomAt(floor,x,y);
 if(old===room)return;
 // Preserve an empty or deliberately different assignment, and never guess on a boundary.
 const follows=room&&old&&o.publicRoom===old.id;
 // A stand moves as a whole. Its cables and movement logs belong to the devices on it.
 const items=o.stand?o.profile.devices:[o],name=o.stand?'тумбы':'принтера';
 if(!items.length&&!follows)return;
 const from=printerLocation(o,old),to=printerLocation(o,room),links=cableNames(o,o);
 function apply(){
  if(!editing||siteById.get(o.id)!==o)return;
  Object.assign(o,{x,y});
  if(follows)o.publicRoom=room.id;
  freeLinks(o);
  for(const d of items)recordMove(d,from,to);
  invalidateFloor();refreshTerms();renderInspector();draw();
  status((follows?'Кабинет '+name+' изменён на '+roomLabel(room)+'.':'Проверьте кабинет '+name+'.')+
   (links.length?' Подключите кабели на новом месте.':'')+(items.some(d=>d.publicTitle?.trim())?' После сохранения обновите справочник сотрудников.':''));
 }
 if(!links.length){apply();return}
 // No draft change while the cable warning is open. Confirmation is a single undo step.
 Object.assign(o,{x:sx,y:sy});invalidateFloor();draw();
 askAtlas([from+' → '+to,'Отключатся кабели: '+links.join(', ')+'. Подключите их на новом месте.',
   'После сохранения обновите справочник сотрудников.'].join('\n'),apply,{title:o.stand?'Перенести тумбу с техникой?':'Перенести принтер?',confirm:'Перенести'});
}
function relocatePrinter(s,d=s){
 if(!editing||!deviceAt(s,d)||!s&&stockIssueProblem(d))return;
 const dlg=toolDialog(s?'Перенести принтер':'Вернуть на карту'),floor=dom('select'),dest=dom('select'),hint=dom('p');
 dlg.dataset.printerMove='';hint.setAttribute('role','status');
 dlg.querySelector('.atlas-top button').textContent='Отмена';
 const from=s?printerLocation(s):'Склад';
 const title=[d.customName||d.name||'Принтер',d.model,d.asset].filter(Boolean).join(' · ');
 const summary=dom('div',null,'wide');
 summary.append(dom('strong',title),dom('p','Сейчас · '+from));dlg.append(summary);
 for(const f of plans)floor.add(new Option(f.n+' этаж',f.n));
 floor.value=String(s?.floor||state.floor||plans[0].n);
 field(dlg,'Этаж',floor);field(dlg,'Кабинет или тумба',dest);dlg.append(hint);
 const submit=action(s?'Перенести':'Установить',()=>{
  const target=siteById.get(dest.value),onStand=isStand(target);
  if(!target||!valid())return;
  const moving=s===d?s:null,spot=onStand?null:freePrinterSpot(target,moving);
  if(!onStand&&!spot){hint.textContent='Свободное место рядом с номером кабинета не найдено. Выберите другую комнату или тумбу.';return}
  const to=onStand?printerLocation(target):printerLocation(target,target),links=cableNames(s,d);
  const lines=[title,from+' → '+to];
  if(links.length)lines.push('Отключатся кабели: '+links.join(', ')+'. На новом месте подключите их вручную.');
  else lines.push('Принтер будет без подключения к розеткам.');
  if(!s)lines.push('Состояние изменится на «В эксплуатации».');
  if(!onStand)lines.push('Включится «Расстановка». Проверьте положение на карте.');
  lines.push('До сохранения перенос можно отменить. После сохранения обновите справочник сотрудников.');
  askAtlas(lines.join('\n'),()=>{
   if(!valid()||siteById.get(dest.value)!==target)return;
   const fields=printerRecord(s,d);
   if(!s){fields.life='В эксплуатации';fields.publicTitle=''}
   let placed;
   if(onStand){
    const devices=target.profile.devices,count=devices.length;
    addDevice(target,'printer');
    if(devices.length===count){hint.textContent='Принтер не помещается. Выберите другую тумбу или кабинет.';return}
    placed=Object.assign(devices.at(-1),fields);
   }else{
    if(!printerFits(spot.x,spot.y,false,moving,target)){hint.textContent='Место занято. Выберите кабинет ещё раз.';return}
    const id=moving?.floor===target.floor?moving.id:nextPrinterId(target.floor);
    placed={...fields,customName:fields.name,name:'',kind:'printer',id,floor:target.floor,publicRoom:target.id,...spot,angle:0};
   }
   detachDevice(s,d);
   recordMove(placed,from,to);
   if(onStand)stationMeshes.delete(target);
   else{addSite(placed);activeRoom=target.id;setEditLevel('full')}
   root.querySelectorAll('dialog.atlas-tools[open]').forEach(x=>x.close());
   invalidateFloor();refreshTerms();
   if(onStand)showInventoryRecord(target,placed);else choose(placed,true);
   status('Принтер перенесён. Проверьте подключение, сохраните изменения и обновите справочник сотрудников.');
  },{title:s?'Перенести принтер?':'Выдать принтер со склада?',confirm:s?'Перенести':'Установить'});
 },'primary-action');
 dlg.append(submit);
 function valid(){
  const target=siteById.get(dest.value);
  return editing&&dlg.open&&deviceAt(s,d)&&(s||!stockIssueProblem(d))&&!dest.selectedOptions[0]?.disabled&&target&&target.floor===Number(floor.value)&&
    (isStand(target)?s!==target&&!standFull(target):target.kind==='room');
 }
 dest.onchange=()=>{
  submit.disabled=!valid();
  hint.textContent=submit.disabled?'Выберите кабинет для установки на пол или свободную тумбу.':
    isStand(siteById.get(dest.value))?'Принтер займёт свободное место на тумбе.':'Карта найдёт свободную точку в кабинете. Положение можно уточнить после переноса.';
 };
 floor.onchange=()=>{
  const n=Number(floor.value),rooms=dom('optgroup'),stands=dom('optgroup');
  rooms.label='На пол в кабинете';stands.label='На тумбу';
  const available=roomSites.filter(r=>r.floor===n&&!wetRooms.has(r.label)&&!(n===3&&r.label==='323'));
  for(const r of available.sort((a,b)=>a.label.localeCompare(b.label,'ru',{numeric:true}))){
   const current=s===d&&n===s.floor&&containsRoomPoint(r,[s.x,s.y]);
   const option=new Option([roomTitle(r),roomDepartment(r),current&&'текущее место'].filter(Boolean).join(' · '),r.id);
   option.disabled=current;rooms.append(option);
  }
  for(const o of [...seats(),...floorPrinters()].filter(o=>o.floor===n&&isStand(o)&&o!==s)){
   const full=standFull(o),option=new Option(printerLocation(o)+(full?' · нет места':''),o.id);
   option.disabled=full;stands.append(option);
  }
  dest.replaceChildren(new Option('Выберите место',''),rooms);
  if(stands.childElementCount)dest.append(stands);
  dest.onchange();
 };
 floor.onchange();floor.focus();
}
function storeDevice(s,d){
 if(!editing||!deviceAt(s,d))return;
 const links=cableNames(s,d),printer=s===d||d.type==='printer';
 const item=s===d?{...device('printer',1),...printerRecord(s,d)}:d;
 const life=['В ремонте','Списано'].includes(item.life)?item.life:'Резерв';
 const lines=['Принять на склад «'+(s===d?objectTitle(s):deviceTitle(s,d))+'»?'];
 if(links.length)lines.push('Отключатся кабели: '+links.join(', ')+'.');
 lines.push('Состояние на складе — «'+life+'». Номера и история сохранятся.');
 if(printer)lines.push('После сохранения обновите справочник сотрудников.'+(d.publicTitle?.trim()?' Название для публикации будет снято. При выдаче укажите его заново.':''));
 askAtlas(lines.join('\n'),()=>{
  if(!editing||!deviceAt(s,d))return;
  detachDevice(s,d);
  if(printer)item.printerKind=printerKind(s,d);
  item.uid=item.uid||legacyId(s,d);item.life=life;item.publicTitle='';
  recordMove(item,printer?printerLocation(s):objectTitle(s),'Склад');stock.push(item);
  selectedUnit=0;invalidateFloor();
  if(s===d){refreshTerms();update();status('Принтер на складе. Сохраните изменения и обновите справочник сотрудников.');return}
  linkChanged('На складе. Сохраните изменения.');
  if(!isStand(s))el('.seat-tabs')?.children[1].click();
 },{title:'Передать на склад?',confirm:'Передать'});
}
function stockCard(d,onReturn){
 const dlg=toolDialog('Склад · '+catalog[d.type].name);
 if(onReturn)dlg.addEventListener('close',()=>onReturn(d),{once:true});
 if(hosted)dlg.append(action('QR-код устройства',()=>showCode('device',d.uid)));
 const printer=d.type==='printer',install=editing&&printer&&action('Вернуть на карту',()=>relocatePrinter(null,d));
 const installNote=dom('p',null,'panelnote');
 if(install){installNote.setAttribute('role','status');dlg.append(install,installNote)}
 dataField(dlg,d,'name','Название / модель');
 if(d.type==='printer')dataField(dlg,d,'model','Модель принтера');
 if(d.type==='mobile')dataField(dlg,d,'number','Рабочий мобильный номер');
 if(['tower','laptop','phone','printer'].includes(d.type)){
  dataField(dlg,d,'number','Имя или номер');dataField(dlg,d,'ip','IP-адрес');
 }
 inventoryFields(dlg,d,d.type);
 if(!editing)return;
 const dest=dom('select'),query=dom('input'),hint=dom('p');
 query.type='search';query.placeholder='Кабинет, место или сотрудник';
 field(dlg,'Куда выдать',query);field(dlg,'Выдать со склада',dest);
 hint.setAttribute('role','status');hint.dataset.issueFeedback='';dlg.append(hint);
 const targets=printer?[...seats(),...floorPrinters().filter(isStand)]:seats().filter(s=>!isStand(s));
 const choices=targets.map(s=>({s,title:[objectTitle(s),s.profile.employee,s.floor+' этаж',roomLabel(locationRoom(s))].filter(Boolean).join(' · ')}));
 const blocked=s=>isStand(s)&&(!printer||standFull(s));
 const submit=action('Выдать на место',()=>{
  const s=siteById.get(dest.value);if(!sync())return;
  const title=[d.name||catalog[d.type].name,d.asset,d.serial].filter(Boolean).join(' · ');
  askAtlas('Выдать «'+title+'» на «'+objectTitle(s)+'» и отметить «В эксплуатации»?'+
   (printer?' Подключите принтер на новом месте. После сохранения обновите справочник сотрудников.':''),()=>{
   if(!editing||!stock.includes(d)||siteById.get(dest.value)!==s||!sync())return;
   const items=s.profile.devices,n=items.length;addDevice(s,d.type);
   if(items.length===n){hint.textContent=el('.status').textContent||'Для устройства не хватает места.';return}
   const spot=items.at(-1),{id,u,v,turn}=spot;
   Object.assign(spot,d,{id,u,v,turn,life:'В эксплуатации',publicTitle:''});
   recordMove(spot,'Склад',objectTitle(s));stock.splice(stock.indexOf(d),1);
   root.querySelectorAll('dialog.atlas-tools[open]').forEach(x=>x.close());
   stationMeshes.delete(s);invalidateFloor();refreshTerms();showInventoryRecord(s,spot);
   status('Устройство выдано. Проверьте подключения и сохраните изменения.');
  },{title:'Выдать устройство?',confirm:'Выдать'});
 },'primary-action');
 dlg.append(submit);
 function sync(){
  const target=siteById.get(dest.value);
  const problem=stockIssueProblem(d);
  if(install){
   install.disabled=!!problem;
   installNote.textContent=problem||'Выберите кабинет или тумбу. Для публикации после выдачи укажите название принтера и обновите справочник сотрудников.';
  }
  const reason=problem||(dest.length===1?'Места не найдены. Измените запрос.':
    dest.disabled||blocked(target)?'На тумбе нет места. Выберите другую.':
    !target?'Выберите место для выдачи.':'');
  hint.textContent=reason||dest.selectedOptions[0].text;submit.disabled=!!reason;
  submit.classList.toggle('primary-action',!reason);
  return !reason;
 }
 query.oninput=()=>{
  const words=normalizeSearch(query.value).split(' ').filter(Boolean);
  dest.replaceChildren(new Option(printer?'Выберите место или тумбу':'Выберите место',''));
  for(const {s,title} of choices){
   if(!words.every(w=>normalizeSearch(title).includes(w)))continue;
   const full=blocked(s),opt=new Option(title+(full?' · нет места':''),s.id);
   opt.disabled=full;dest.add(opt);
  }
  dest.disabled=![...dest.options].some(opt=>opt.value&&!opt.disabled);
  if(dest.length===2&&!dest.disabled)dest.selectedIndex=1;
  sync();
 };
 dest.oninput=dest.onchange=sync;
 dlg.querySelector('[data-record=life]').addEventListener('input',sync);
 query.oninput();
}
function showInventoryRecord(o,d,legacy=false){
 choose(o,true);selectedUnit=d.id||0;seatView={};renderInspector();
 if(legacy){el('[data-reconcile]')?.focus();return}
 if(o.kind==='seat'&&!isStand(o)){focusEquipment(d.id);return}
 const target=el('.inspector .seat-printer[open] summary')||el('.inspector .object-heading h3');
 if(target){
  if(target.tagName==='H3')target.tabIndex=-1;
  target.focus({preventScroll:true});target.scrollIntoView({block:'center'});
 }
}
function receiveStock(type,refresh){
 // Keep the form out of inventory, undo history and autosaved drafts until acceptance.
 const d=device(type,1),dlg=toolDialog('Приём на склад · '+catalog[type].name);
 dlg.querySelector('.atlas-top button').textContent='Отмена';
 const name=dataField(dlg,d,'name','Название / модель');
 dataField(dlg,d,'asset','Инвентарный №');dataField(dlg,d,'serial','Серийный №');
 function receive(){
  if(!editing||!dlg.open)return;
  d.uid=newId();d.life='Резерв';recordMove(d,'Поступление','Склад');
  stock.push(d);dlg.close();refresh();stockCard(d,refresh);
 }
 dlg.append(action('Подтвердить приём',()=>{
  if(!editing||!dlg.open)return;
  const fields=['asset','serial'];
  for(const key of fields)d[key]=d[key].trim();
  const existing=inventoryList().filter(row=>!row.legacy&&fields.some(key=>d[key]&&portKey(row.d[key]||'')===portKey(d[key])));
  if(existing.length){
   const lines=existing.map(r=>[r.values[2],r.values[4],r.d.asset,r.d.serial].filter(Boolean).join(' · '));
   askAtlas('Такие номера уже есть в реестре. Если это та же техника, отмените приём и откройте существующую запись.\n'+lines.join('\n'),
    receive,{title:'Создать отдельную запись?',confirm:'Создать отдельно',danger:true});
  }else if(!d.asset&&!d.serial){
   askAtlas('Инвентарный и серийный номера не указаны. Проверьте, что устройство ещё не принято на склад.',
    receive,{title:'Принять без номеров?',confirm:'Принять'});
  }else receive();
 },'primary-action'));
 name.focus();
}
function stockList(){
 const dlg=toolDialog('Склад'),q=dom('input'),list=dom('div',null,'atlas-list');
 q.type='search';field(dlg,'Найти по модели, номеру или типу',q);
 if(editing){
  const picker=dom('select');for(const [k,v] of Object.entries(catalog))picker.add(new Option(v.name,k));
  field(dlg,'Приём новой техники',picker);
  dlg.append(action('+ Принять на склад',()=>receiveStock(picker.value,refresh)));
 }else dlg.append(dom('p','Для приёма и выдачи включите редактирование.'));
 const filter=dom('select');for(const v of ['Все состояния','Резерв','В ремонте','Списано'])filter.add(new Option(v,v));
 field(dlg,'Состояние на складе',filter);filter.onchange=()=>refresh();dlg.append(list);
 function refresh(selected){
  if(!dlg.open)return;
  const rows=stock.filter(d=>filter.selectedIndex===0||d.life===filter.value).map(d=>({d,title:[catalog[d.type].name,d.name,d.model,d.asset,d.serial,d.number,d.life].filter(Boolean).join(' · ')}))
   .filter(r=>r.title.toLowerCase().includes(q.value.toLowerCase().trim()));
  list.replaceChildren(...rows.map(r=>action(r.title,()=>stockCard(r.d,refresh))));
  if(selected)(list.children[rows.findIndex(r=>r.d===selected)]||q).focus();
  if(!rows.length)list.append(dom('p',stock.length?'Совпадений нет. Проверьте поисковый запрос.':editing?'Склад пуст. Выберите тип и нажмите «Принять на склад».':'На складе пока нет техники.'));
 }
 q.dataset.stockSearch='';q.oninput=()=>refresh();
 refresh();q.focus();
}
function seatSections(panel,o,overview,equipment,network){
 const tabs=dom('div',null,'seat-tabs');
 const sections=[['Обзор',overview],['Техника · '+o.profile.devices.length,equipment],['Сеть',network]];
 const key=o.id+'|'+editing+'|'+editLevel+'|'+selectedUnit;
 if(seatView.key!==key)seatView={key,index:selectedUnit?1:0};
 function show(i){
  seatView.index=i;
  sections.forEach(([,section],j)=>{section.hidden=j!==i;tabs.children[j].setAttribute('aria-pressed',j===i)});
 }
 for(const [name,section] of sections){tabs.append(action(name,()=>show(sections.findIndex(pair=>pair[1]===section))));section.className='seat-section'}
 tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Разделы рабочего места');
 tabs.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  e.preventDefault();const i=e.key==='Home'?0:e.key==='End'?2:(seatView.index+(e.key==='ArrowRight'?1:2))%3;
  tabs.children[i].focus();show(i);
 };
 panel.append(tabs,overview,equipment,network);show(seatView.index);
}
function askAtlas(message,run,{title='',confirm='Подтвердить',cancel='Отмена',danger=false,save=false}={}){
 question.textContent=message;confirmTitle.textContent=title;confirmTitle.hidden=!title;
 confirmBox.classList.toggle('editor-confirm',!!title);
 confirmBox.setAttribute('aria-labelledby',title?confirmTitle.id:question.id);
 if(title)confirmBox.setAttribute('aria-describedby',question.id);else confirmBox.removeAttribute('aria-describedby');
 decline.textContent=cancel;accept.textContent=confirm;accept.className=title?(danger?'editor-danger':'editor-primary'):'';
 if(title){
  confirmActions.replaceChildren(decline,accept);confirmBox.replaceChildren(confirmTitle,question,confirmActions);
 }else confirmBox.replaceChildren(question,decline,accept);
 if(save){
  const commit=action('Сохранить и выйти',()=>{confirmBox.close();el('[data-edit=commit]').click()},'editor-primary');
  commit.dataset.saveExit='';confirmActions.append(commit);
 }
 accept.onclick=()=>{confirmBox.close();run()};confirmBox.showModal();
}
