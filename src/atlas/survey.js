// The result belongs to the visited place, independently of device and port checks.
function surveyToday(){
 const date=new Date();
 return new Date(date-date.getTimezoneOffset()*60000).toISOString().slice(0,10);
}
function readSurvey(raw){
 const text=(v,n)=>typeof v==='string'?v.slice(0,n):'';
 const by=text(raw?.by,80),note=text(raw?.note,500);
 const date=typeof raw?.date==='string'&&/^\d{4}-\d\d-\d\d$/.test(raw.date)&&Number.isFinite(Date.parse(raw.date))&&new Date(raw.date).toISOString().slice(0,10)===raw.date&&raw.date<=surveyToday()?raw.date:'';
 const status=by.trim()&&date&&(raw?.status==='checked'||raw?.status==='issue'&&note.trim())?raw.status:'pending';
 return {status,date,by,note};
}
function surveyStatus(o){return (o.profile||o).survey?.status||'pending'}
function surveyUid(o){return o?.uid||o?.profile?.uid||''}
// Invalid form values stay with the exact object being edited, never a reused desk ID.
const unfinishedSurveys=new WeakMap();
function surveyObjects(room){
 if(!room)return [];
 const order=o=>isStand(o)||o.kind==='printer'?1:0;
 return [...seats(),...floorPrinters()].filter(o=>locationRoom(o)===room)
  .sort((a,b)=>order(a)-order(b)||a.id.localeCompare(b.id,'ru',{numeric:true}));
}
function surveyInventory(parent,o,open){
 const isDesk=o.kind==='seat'&&!isStand(o),p=o.profile;
 const items=p?.devices||[o],links=linksTo(o);
 const summary=dom('div',null,'survey-facts');
 if(isDesk){
  const name=p.employee?.trim()||'Сотрудник не указан',phone=extensionOf(p);
  summary.append(dom('strong',name),dom('span',phone?'Доб. '+phone:'Нет добавочного'));
 }
 if(isDesk&&legacyComputer(o)){
  const legacy=dom('div',null,'survey-legacy');
  legacy.append(dom('span',['ПК места',p.computerNumber,p.ip].filter(Boolean).join(' · ')));
  if(editing)legacy.append(action('Связать ПК с устройством',()=>open(o,'legacy'),'survey-reconcile'));
  else legacy.append(dom('span','Требуется сверка ПК'));
  summary.append(legacy);
 }
 const pcs=items.filter(isComputer).map(d=>d.number||d.asset||'Без имени');
 if(isDesk&&pcs.length&&!legacyComputer(o))summary.append(dom('span','ПК · '+pcs.join(', '),'survey-pcs'));
 const networkLinks=links.filter(({p})=>p.kind==='Сеть');
 for(const {o:socket,p:port} of networkLinks){
  const wire=dom('div',null,'survey-endpoint');
  const name=[port.label,port.switchName||'Коммутатор не указан',port.switchPort?'порт '+port.switchPort:'Порт не указан'].join(' → ');
  wire.append(action(name,()=>open(socket,'port',port.id)));
  if(port.switchPort)wire.append(copyButton(port.switchPort,'порт коммутатора'));
  summary.append(wire);
 }
 if(!networkLinks.length)summary.append(dom('small','Сеть · привязка не указана','survey-pcs'));
 parent.prepend(summary);
 const equipment=detailsBox(parent,'Техника · '+items.length,true);
 if(!items.length)equipment.append(dom('small','Устройства не внесены.'));
 for(const d of items){
  const name=d===o?o.model||'Принтер':deviceTitle(o,d);
  const button=action('',()=>open(o,'device',d.id),'survey-device');
  button.append(dom('b',name),dom('span',[d.number,d.model!==name&&d.model,d.asset&&'Инв. '+d.asset,d.serial&&'Сер. '+d.serial,d.ip].filter(Boolean).join(' · ')||'Открыть карточку'));
  equipment.append(button);
 }
 const network=detailsBox(parent,'Подключения · '+links.length,true);
 if(!links.length)network.append(dom('small','Нет привязок. Фактическое подключение нужно проверить.'));
 for(const {o:socket,p:port} of links){
  const b=action('',()=>open(socket,'port',port.id),'survey-wire');
  const line=[port.kind,objectTitle(socket),port.label,connectionPath(o,port.to)].filter(Boolean).join(' → ');
  const sw=port.kind==='Сеть'?[port.panel,port.patch,port.switchName||'Коммутатор не указан',port.switchPort&&'порт '+port.switchPort].filter(Boolean).join(' → '):'';
  b.append(dom('b',line),dom('span',[sw,port.verified?'Проверка порта · '+port.verified:'Нет даты проверки порта',switchConflict(port)&&'Повтор порта'].filter(Boolean).join(' · ')));
  network.append(b);
 }
 if(isDesk)network.append(action('Открыть сеть места',()=>open(o,'network'),'survey-network'));
}
function openRoomSurvey(room,chosenId='',reviewer='',initialScope='',returnUid){
 const allowed=!hosted||hosted.role==='admin';
 const selected=selectedObject(),current=room||(selected?.kind==='room'?selected:selected&&locationRoom(selected));
 const dlg=toolDialog('Обход кабинета');dlg.classList.add('room-survey');
 const roomName=dom('span',null,'survey-room-name');
 dlg.querySelector('h3').append(roomName);
 const toolbar=dom('div',null,'survey-tools'),picker=dom('select'),meter=dom('div',null,'survey-progress');
 picker.dataset.survey='room';picker.setAttribute('aria-label','Выбрать кабинет');
 function fillRooms(id){
  const occupied=new Set([...seats(),...floorPrinters()].map(locationRoom));
  const rooms=roomSites.filter(r=>r.id===id||occupied.has(r)||drawnDeskCount(r))
   .sort((a,b)=>a.floor-b.floor||roomLabel(a).localeCompare(roomLabel(b),'ru',{numeric:true}));
  picker.replaceChildren();
  const first=rooms.find(r=>occupied.has(r)&&(!state.floor||r.floor===state.floor));
  if(!id&&!first&&state.floor)picker.add(new Option(state.floor+' этаж · пока нет мест',''));
  for(const r of rooms){
   const source=!occupied.has(r)&&drawnDeskCount(r)?' · по чертежу':'';
   picker.add(new Option(r.floor+' этаж · '+roomLabel(r)+source,r.id));
  }
  picker.value=id||first?.id||'';
 }
 fillRooms(current?.id);
 const body=dom('div',null,'survey-body'),aside=dom('div',null,'survey-queue'),list=dom('div',null,'survey-list');
 const detail=dom('div',null,'survey-detail'),filter=dom('select');
 filter.setAttribute('aria-label','Фильтр по результату обхода');
 const names={pending:'Не проверено',checked:'Проверено',issue:'Есть расхождение'};
 filter.add(new Option('Все объекты',''));
 for(const [key,name] of Object.entries(names))filter.add(new Option(name,key));
 const notice=dom('div',null,'survey-message');notice.setAttribute('role','status');
 toolbar.append(picker,meter);aside.append(filter,list);body.append(aside,detail);dlg.append(toolbar,notice,body);
 let entries=[],active=null,saving=false;
 const matches=o=>!filter.value||surveyStatus(o)===filter.value;
 function refreshList(){
  const before=list.scrollTop;
  const count=k=>entries.filter(o=>surveyStatus(o)===k).length;
  const progress=dom('progress');progress.max=entries.length||1;progress.value=count('checked');
  const text='Проверено '+progress.value+' из '+entries.length;
  progress.setAttribute('aria-label',text);
  meter.replaceChildren(dom('b',text),dom('span','Расхождений · '+count('issue')),progress);
  list.replaceChildren();
  for(const shared of [false,true]){
   // Keep the current row available until its save is acknowledged, including on conflict.
   const group=entries.filter(o=>Boolean(isStand(o)||o.kind==='printer')===shared&&(o===active||matches(o)));
   if(!group.length)continue;
   const checked=group.filter(o=>surveyStatus(o)==='checked').length;
   list.append(dom('h4',(shared?'Тумбы и принтеры':'Рабочие места')+' · '+(filter.value?'':checked+' из ')+group.length));
   for(const o of group){
    const result=surveyStatus(o),b=action('',()=>view(o,true),'survey-place');
    b.dataset.place=o.id;b.dataset.result=result;b.setAttribute('aria-current',String(o===active));
    const caption=shared?customName(o)||o.model||o.profile?.devices.map(d=>d.name||d.model||d.printerKind).filter(Boolean).join(', '):o.profile.employee;
    b.append(dom('b',shared?objectCode(o):o.id),dom('small',names[result]+(matches(o)?'':' · черновик')));
    if(caption)b.append(dom('span',caption));
    list.append(b);
   }
  }
  if(!list.childElementCount){
   const selectedRoom=siteById.get(picker.value),count=drawnDeskCount(selectedRoom);
   if(!entries.length&&count){
    list.append(dom('p','В учёте пока нет рабочих мест или принтеров. Столов на чертеже — '+count+'.'),
     action('Сверить кабинет с чертежом',()=>{dlg.close();openDrawingCheck(selectedRoom)},'survey-drawing'));
   }else list.append(dom('p',entries.length?'Нет объектов с таким результатом.':'Здесь пока нет рабочих мест или принтеров. Выберите другой кабинет.'));
   const question=!picker.value&&drawingIssues.find(q=>Number(q.id[0])===state.floor);
   if(question)list.append(action('Проверить этаж по чертежу',()=>{
    dlg.close();openDrawingCheck(null,question.id);
   },'survey-drawing'));
  }
  list.scrollTop=before;
 }
 function showList(){
  dlg.classList.remove('at-place');
  const row=list.querySelector('[aria-current=true]')||filter;
  row.focus({preventScroll:true});row.scrollIntoView({block:'nearest'});
 }
 function open(target,tab,id){
  if(saving)return;
  if(siteById.get(target.id)!==target){dlg.refreshLayout();return}
  surveyReturn={roomId:picker.value,id:active.id,uid:surveyUid(active),targetId:target.id,reviewer,scope:filter.value};
  dlg.close();if(routing)routeMode(false);
  if(tab==='port'){goToPort(target,id);return}
  choose(target,editing);selectedUnit=id||0;renderInspector();
  if(tab==='legacy'){reconcilePC(target);return}
  if(tab==='network')el('.seat-tabs')?.children[2].click();
 }
 function start(){
  if(!allowed||editing)return;
  editFromDialog(dlg,()=>reload(active?.id,dlg.classList.contains('at-place'),filter.value));
 }
 function view(o,focus=false){
  active=o;dlg.applyDraft=null;refreshList();detail.replaceChildren();notice.textContent='';
  dlg.classList.toggle('at-place',!!o&&focus);
  if(!o){if(entries.length)detail.append(dom('p','Выберите объект в списке.'));return}
  const info=dom('div',null,'survey-content'),footer=dom('div',null,'survey-footer');
  const heading=dom('div',null,'survey-heading'),title=dom('h4',objectTitle(o));
  title.tabIndex=-1;
  heading.append(action('← Список',showList,'survey-back'),title,action('Карточка',()=>open(o),'survey-open'));
  detail.append(heading,info,footer);
  const saved=(o.profile||o).survey;
  const previous=saved?[names[saved.status],saved.by,saved.date,saved.note].filter(Boolean).join(' · '):'Обход ещё не проводился.';
  if(editing&&allowed){
   const form=dom('form',null,'survey-form'),choices=dom('fieldset');
   const by=dom('input'),date=dom('input'),note=dom('textarea');
   const who=dom('div',null,'survey-who');
   const draft=unfinishedSurveys.get(o);
   by.dataset.survey='by';by.value=draft?.by??(saved?.by||reviewer);by.placeholder='Имя или инициалы';by.maxLength=80;
   date.dataset.survey='date';date.type='date';date.max=surveyToday();date.value=draft?.date??(saved?.date||date.max);
   note.dataset.survey='note';note.rows=2;note.maxLength=500;note.value=draft?.note??(saved?.note||'');
   note.placeholder='Что нужно уточнить или исправить';
   choices.append(dom('legend','Результат обхода'));
   for(const key of ['checked','issue','pending']){
    const label=dom('label'),radio=dom('input');
    radio.type='radio';radio.name='survey-status';radio.value=key;radio.checked=(draft?.status||surveyStatus(o))===key;
    label.dataset.result=key;label.append(radio,dom('span',names[key]));choices.append(label);
   }
   field(who,'Кто проверил',by);field(who,'Дата',date);
   form.append(choices,who);field(form,'Примечание',note);
   info.append(form);
   const button=action('Сохранить и далее',saveCurrent,'primary-action survey-next');
   const hint=dom('small','Сохраняется весь черновик карты. Даты сверки техники и портов не меняются.');
   footer.append(hint,button);
   function write(){
    if(saving||!editing)return false;
    if(siteById.get(o.id)!==o){notice.textContent='Место изменилось. Обновите обход перед сохранением.';return false}
    const status=choices.querySelector('input:checked').value;
    const required=status!=='pending';
    date.required=by.required=required;note.required=status==='issue';
    by.setCustomValidity(required&&!by.value.trim()?'Укажите, кто проверил место.':'');
    note.setCustomValidity(note.required&&!note.value.trim()?'Опишите расхождение.':'');
    const raw={status,date:date.value,by:by.value,note:note.value},value=readSurvey(raw);
    if(status!==value.status||!date.validity.valid)unfinishedSurveys.set(o,raw);else unfinishedSurveys.delete(o);
    const changed=surveyStatus(o)!==value.status;
    (o.profile||o).survey=value;
    if(by.value.trim())reviewer=by.value.trim();
    const missing=!by.value.trim()?'Укажите, кто проверил место.':!value.date?'Проверьте дату обхода.':'Опишите расхождение в примечании.';
    notice.textContent=status!==value.status?missing+' Пока объект отмечен как непроверенный.':'';
    if(changed)refreshList();
    return true;
   }
   form.oninput=write;if(draft)write();
   // The hosted atlas runs in an iframe without native form submission.
   form.onsubmit=e=>{e.preventDefault();saveCurrent()};
   async function saveCurrent(){
    if(!write()||!form.reportValidity())return;
    finishEditAction();trackDraft();
    const scope=filter.value;
    const unfinished=[...seats(),...floorPrinters()].filter(item=>unfinishedSurveys.has(item));
    saving=true;dlg.setAttribute('aria-busy','true');
    const controls=[...dlg.querySelectorAll('button,input,select,textarea')].filter(b=>!b.disabled);
    controls.forEach(b=>b.disabled=true);button.textContent='Сохранение…';
    let ok=false;
    try{
     ok=await commitLayout()&&!editing;
     if(!ok)notice.textContent='Черновик не сохранён. '+(el('.status').textContent||'Попробуйте ещё раз.');
    }catch(err){notice.textContent='Не удалось сохранить. '+err.message}
    finally{
     saving=false;dlg.removeAttribute('aria-busy');controls.forEach(b=>b.disabled=false);button.textContent='Сохранить и далее';
    }
    if(!ok){button.focus();return}
    // A hosted save reconstructs the objects, including unfinished forms at other desks.
    for(const before of unfinished){
     const after=siteById.get(before.id);
     if(!after||surveyUid(before)!==surveyUid(after)||locationRoom(before)!==locationRoom(after))continue;
     const prior=(before.profile||before).survey,current=(after.profile||after).survey;
     if(current&&['status','by','date','note'].every(key=>current[key]===prior[key]))unfinishedSurveys.set(after,unfinishedSurveys.get(before));
    }
    fillRooms(picker.value);
    // A colleague may have checked, removed or added a later place during the save.
    const updated=surveyObjects(siteById.get(picker.value));
    const index=updated.findIndex(item=>item.id===o.id);
    const next=index<0?null:updated.slice(index+1).find(matches);
    if(next){
     startEditing();reload(next.id,true,scope);notice.textContent='Сохранено · '+objectCode(o);
    }else{
     reload(o.id,false,scope);showList();notice.textContent='Сохранено. Конец списка. Проверьте расхождения и пропущенные места.';
    }
   }
   dlg.applyDraft=()=>{
    if(!form.getClientRects().length){notice.textContent='Выберите объект в списке, чтобы сохранить результат.';return}
    if(!saving)saveCurrent();
   };
  }else{
   info.append(dom('p',previous,'survey-result'));
   if(allowed)footer.append(dom('small','Сверьте место, технику и подключения.'),action('Начать обход',start,'primary-action survey-begin'));
   else footer.append(dom('small','Только просмотр. Изменить результат может администратор.'));
  }
  surveyInventory(info,o,open);
  if(focus){
   title.focus({preventScroll:true});
   list.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'});
  }
 }
 function reload(id,focus=false,scope='',uid){
  const r=siteById.get(picker.value);
  roomName.textContent=r?' · '+roomLabel(r):'';
  entries=surveyObjects(r);
  filter.value=scope;
  const rows=entries.filter(matches),requested=entries.find(o=>o.id===id);
  const replaced=uid!==undefined&&uid!==surveyUid(requested);
  const pinned=uid!==undefined&&editing&&dirty;
  if(id&&(!requested||replaced||!matches(requested)&&!pinned)){
   view(null);showList();notice.textContent='Место изменилось или больше не входит в выборку. Выберите объект в списке.';return;
  }
  view(requested||rows.find(o=>surveyStatus(o)==='pending')||rows[0],focus);
 }
 dlg.refreshLayout=()=>{
  if(saving)return;
  fillRooms(picker.value);
  reload(active?.id,dlg.classList.contains('at-place'),filter.value,surveyUid(active));
  if(active)notice.textContent='Карта обновилась. Проверьте выбранное место.';
 };
 dlg.oncancel=e=>{if(saving)e.preventDefault()};
 picker.onchange=()=>reload();
 filter.onchange=()=>view(entries.find(matches));
 const initial=chosenId||(!room&&selected&&surveyObjects(current).includes(selected)?selected.id:'');
 reload(initial,!!initial,initialScope,returnUid);
}
