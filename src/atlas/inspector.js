function moveEmployee(source){
  const employee=seat=>(seat.profile.employee||'').trim();
  if(!editing||!employee(source))return;
  const dialog=dom('dialog',null,'employee-move');
  dialog.setAttribute('aria-label','Переселение сотрудника');
  const name=employee(source);
  const mode=dom('select'),floor=dom('select'),query=dom('input'),target=dom('select');
  const message=dom('p',null,'editor-feedback');
  message.setAttribute('role','status');
  mode.add(new Option('Свободный стол','move'));
  mode.add(new Option('Обмен местами','swap'));
  query.type='search';query.placeholder='ПК, ФИО, кабинет или место';
  floor.add(new Option('Все',''));
  for(const plan of plans)floor.add(new Option(plan.n+' этаж',String(plan.n)));

  const eligible=place=>place?.kind==='seat'&&place!==source&&!isStand(place)&&
    Boolean(employee(place))===(mode.value==='swap');
  const computers=place=>[...new Set([
    place.profile.computerNumber,
    ...place.profile.devices.filter(d=>d.type==='tower'||d.type==='laptop').flatMap(d=>[d.name,d.number]),
    ...hosts.filter(h=>h.seat===place.id).map(h=>h.name)
  ].filter(Boolean))];

  const kit=detailsBox(dialog,'Техника с собой');
  kit.hidden=!source.profile.devices.length;
  const options=source.profile.devices.map(d=>{
    const c=dom('input');c.type='checkbox';c.style.width='auto';
    const label=dom('label');label.append(c,document.createTextNode(' '+[deviceTitle(source,d),d.asset,d.serial].filter(Boolean).join(' · ')));
    kit.append(label);return {d,c};
  });
  const buttons=dom('div',null,'editor-buttons employee-move-actions');
  const kitSummary=()=>{kit.firstChild.textContent='Техника с собой · '+options.filter(x=>x.c.checked).length+' из '+options.length};
  kit.onchange=kitSummary;kitSummary();
  let selectedEmployee='';
  const submit=action('Перенести сотрудника',()=>{
    const destination=siteById.get(target.value);
    if(!editing||siteById.get(source.id)!==source||employee(source)!==name||
      !eligible(destination)||employee(destination)!==selectedEmployee){
      message.textContent='Данные изменились. Закройте окно и повторите выбор.';return;
    }
    const moving=options.filter(x=>x.c.checked).map(x=>x.d);
    const cables=moving.flatMap(d=>linksTo(source,diskUnit(d)).map(({o,p})=>objectTitle(o)+' · '+p.label));
    const trial={profile:structuredClone(destination.profile)},beforeUnit=selectedUnit;
    for(const d of moving){
      const n=trial.profile.devices.length;addDevice(trial,d.type);selectedUnit=beforeUnit;
      const spot=trial.profile.devices[n];
      if(!spot||overlapsDevice(spot,trial.profile.devices)){
        message.textContent='Не хватает свободного места для «'+deviceTitle(source,d)+'». Измените комплект или размеры стола.';return;
      }
      const {id,u,v,turn}=spot;
      Object.assign(spot,d,{id,u,v,turn,uid:d.uid||legacyId(source,d)});
      recordMove(spot,objectTitle(source),objectTitle(destination));
    }
    const lines=[name+' · '+source.id+' → '+destination.id];
    const partial=!selectedEmployee&&[destination.profile.employeeCode,destination.profile.publicTitle].some(v=>v?.trim());
    if(selectedEmployee)lines.push(selectedEmployee+' · '+destination.id+' → '+source.id);
    if(partial){
      const remaining=[destination.profile.employeeCode&&'табельный № '+destination.profile.employeeCode,
        destination.profile.publicTitle&&'имя для справочника «'+destination.profile.publicTitle+'»'].filter(Boolean).join(' и ');
      lines.push('На месте '+destination.id+' нет ФИО, но есть '+remaining+'. Эти данные перейдут на '+source.id+'.');
    }
    lines.push(moving.length?'С собой: '+moving.map(d=>deviceTitle(source,d)).join(', ')+'.':'Вся техника останется на своих местах.');
    if(moving.length)lines.push('На новом месте останутся все устройства ('+destination.profile.devices.length+').');
    if(cables.length)lines.push('Отключатся соединения: '+[...new Set(cables)].join(', ')+'.');
    if(source.profile.publicPhone||destination.profile.publicPhone)lines.push('Добавочные номера для справочника будут сняты. Проверьте их перед публикацией.');
    askAtlas(lines.join('\n'),()=>{
    for(const d of moving)freeLinks(source,diskUnit(d));
    source.profile.devices=source.profile.devices.filter(d=>!moving.includes(d));
    destination.profile.devices=trial.profile.devices;
    stationMeshes.delete(source);stationMeshes.delete(destination);invalidateFloor();
    const previous=destination.profile.employee||'';
    destination.profile.employee=source.profile.employee;
    source.profile.employee=previous;
    [source.profile.publicTitle,destination.profile.publicTitle]=[destination.profile.publicTitle||'',source.profile.publicTitle||''];
    [source.profile.employeeCode,destination.profile.employeeCode]=[destination.profile.employeeCode||'',source.profile.employeeCode||''];
    source.profile.publicPhone=destination.profile.publicPhone='';
    refreshTerms();
    dialog.close();
    choose(destination,true);
    const actionText=previous?name+' и '+previous+' поменялись местами.':
      name+' · '+source.id+' → '+destination.id+'.';
    status(actionText+' Проверьте подключения и справочник перед сохранением.');
    },{title:partial?'Обменять данные мест?':selectedEmployee?'Поменять сотрудников местами?':'Переселить сотрудника?',
       confirm:partial||selectedEmployee?'Обменять':'Переселить'});
  },'editor-primary');
  buttons.append(action('Отмена',()=>dialog.close()),submit);
  const body=dom('div',null,'editor-body'),filters=dom('div',null,'editor-locations');
  const hint=dom('p',null,'panelnote');
  dialog.append(dom('h3','Переселение сотрудника'),body,buttons);
  body.append(dom('p',name+' · '+source.id,'move-origin'),filters);
  field(filters,'Действие',mode);field(filters,'Этаж',floor);
  field(body,'Поиск места',query);
  field(body,'Куда переселить',target);
  body.append(kit,hint);
  buttons.prepend(message);
  const normalize=value=>value.toLocaleLowerCase('ru').replace(/ё/g,'е');
  function selectPlace(){
    const place=siteById.get(target.value);
    submit.disabled=!place;
    if(!place)return;
    selectedEmployee=employee(place);
    message.textContent=selectedEmployee
      ? name+' → '+place.id+' · '+selectedEmployee+' → '+source.id
      : source.id+' → '+place.id;
  }
  function filterPlaces(){
    hint.textContent=mode.value==='swap'?'Обмен касается сотрудников. Техника второго сотрудника останется на его столе.':'Без отметок вся техника останется на исходном месте.';
    const words=normalize(query.value.trim()).split(/\s+/).filter(Boolean);
    const available=seats().filter(place=>eligible(place)&&(!floor.value||String(place.floor)===floor.value))
      .map(place=>({place,title:[
        place.floor+' этаж',objectTitle(place),siteById.get(place.room)?.label,
        employee(place),place.profile.employeeCode&&'№ '+place.profile.employeeCode,...computers(place)
      ].filter(Boolean).join(' · ')}))
      .filter(({title})=>words.every(word=>normalize(title).includes(word)));
    available.sort((a,b)=>a.place.floor-b.place.floor||a.place.id.localeCompare(b.place.id,'ru',{numeric:true}));
    target.replaceChildren(new Option('Выберите стол',''));
    for(const {place,title} of available)target.add(new Option(title,place.id));
    target.disabled=!available.length;submit.disabled=true;
    submit.textContent=mode.value==='swap'?'Поменять местами':'Перенести сотрудника';
    if(available.length===1){target.value=available[0].place.id;selectPlace()}
    else message.textContent=available.length?'Найдено мест: '+available.length:'Подходящих мест не найдено.';
  }
  mode.onchange=floor.onchange=query.oninput=filterPlaces;
  target.onchange=()=>{
    if(target.value)selectPlace();
    else{submit.disabled=true;message.textContent='Выберите стол.'}
  };
  dialog.onclose=()=>dialog.remove();
  filterPlaces();root.append(dialog);dialog.showModal();
}
function compactSeat(panel,seat,network){
  const profile=seat.profile,devices=profile.devices;
  const ofType=(...types)=>devices.filter(d=>types.includes(d.type));
  const pcs=ofType('tower','laptop'),phones=ofType('phone');
  if(!editing){panel.append(seatSummary(seat));return}

  const form=dom('div',null,'seat-form');panel.append(form);
  if(editLevel==='full'){
  const chair=dom('input');chair.type='checkbox';chair.checked=profile.chair;
  chair.onchange=()=>{profile.chair=chair.checked;stationMeshes.delete(seat);invalidateFloor();draw()};
  field(form,'Кресло у стола',chair);
  }
  function row(title,parent=form){
    const group=dom('div',null,'seat-fields');
    if(title)group.append(dom('strong',title));
    parent.append(group);return group;
  }
  function input(group,label,record,key,wide=false){
    const control=dom('input');control.maxLength=200;control.value=record[key]||'';
    control.autocomplete='off';control.dataset.record=key;
    control.oninput=()=>{record[key]=control.value};
    control.onchange=refreshTerms;
    if(wide)field(group,label,control).classList.add('wide');
    else field(group,label,control);
  }
  const pcGroup=row('Сотрудник');
  input(pcGroup,'ФИО',profile,'employee',true);
  dataField(pcGroup,profile,'employeeCode','Табельный номер');
  staffFields(form,profile,true);
  const move=action('Переселить сотрудника',()=>moveEmployee(seat),'wide move-person');
  move.prepend(symbol('reverse'));move.setAttribute('aria-haspopup','dialog');
  const employee=pcGroup.querySelector('[data-record=employee]');
  move.disabled=!employee.value.trim();
  let named=portKey(employee.value),displaced=null;
  const identityKeys=['employeeCode','publicTitle','publicPhone'];
  const publication=form.querySelector('[data-record=publicTitle]').closest('details');
  const resetNote=dom('small','','wide');resetNote.setAttribute('role','status');resetNote.hidden=true;
  employee.addEventListener('input',()=>{
    const next=portKey(employee.value);
    move.disabled=!next;
    // Native undo restores the text but cannot restore dependent fields on its own.
    if(next===named&&displaced&&identityKeys.every(key=>!profile[key])){
      for(const key of identityKeys){
        if(displaced[key]===undefined)delete profile[key];else profile[key]=displaced[key];
        form.querySelector('[data-record='+key+']').value=displaced[key]||'';
      }
      publication.firstChild.textContent='Справочник сотрудников'+(profile.publicTitle?' · включено':'');
      displaced=null;resetNote.hidden=true;
    }else if(next!==named&&(profile.publicTitle||profile.publicPhone||(named&&profile.employeeCode))){
      displaced=Object.fromEntries(identityKeys.map(key=>[key,profile[key]]));
      for(const key of identityKeys){
        profile[key]='';form.querySelector('[data-record='+key+']').value='';
      }
      publication.firstChild.textContent='Справочник сотрудников';
      resetNote.hidden=false;
      resetNote.textContent='Имя изменено. Проверьте табельный номер и заново выберите сведения для справочника. Ранее опубликованная запись останется до обновления справочника.';
    }
  });
  // Entering an ID before typing a new name is one edit. Subsequent replacements clear the ID.
  employee.addEventListener('change',()=>{named=portKey(employee.value);displaced=null});
  pcGroup.append(resetNote);
  pcGroup.append(move);
  if(legacyComputer(seat)){
    const legacy=row('ПК без привязки к устройству');input(legacy,'Имя ПК',profile,'computerNumber');input(legacy,'IP',profile,'ip');
    const reconcile=action('Связать ПК с устройством',()=>reconcilePC(seat),'wide');reconcile.dataset.reconcile='1';legacy.append(reconcile);
  }
  if(!phones.length||profile.extensionNumber||profile.phoneIp){
    const legacy=row('Телефон места');input(legacy,'Внутренний номер',profile,'extensionNumber');input(legacy,'IP',profile,'phoneIp');
  }
  if(legacyComputer(seat))fold(network,'Подключить ПК места',body=>connectionForm(body,{seat,unit:'seat:pc'}));
}
function seatSummary(seat){
  const summary=dom('dl',null,'seat-summary'),profile=seat.profile;
  function row(label,values){
    const unique=new Map();
    for(const value of values){
      const text=value?.trim();
      if(text)unique.set(text.toLowerCase(),text);
    }
    const dd=dom('dd');
    if(!unique.size)dd.textContent='Не указано';
    for(const text of unique.values()){const line=dom('div',text);line.append(copyButton(text,label));dd.append(line)}
    summary.append(dom('dt',label),dd);
  }
  const numbers=type=>profile.devices.filter(d=>d.type===type).map(d=>d.number);
  row('ФИО',[profile.employee]);
  if(profile.employeeCode)row('Табельный №',[profile.employeeCode]);
  row('Номер ПК',[profile.computerNumber,...numbers('tower'),...numbers('laptop'),...hosts.filter(h=>h.seat===seat.id).map(h=>h.name)]);
  row('Внутренний телефон',[profile.extensionNumber,...numbers('phone')]);
  if(numbers('mobile').some(Boolean))row('Рабочий мобильный',numbers('mobile'));
  row('IP ПК',[profile.ip,...profile.devices.filter(d=>['tower','laptop'].includes(d.type)).map(d=>d.ip)]);
  return summary;
}
function renderInspector(){
  draw();
  returnButton.hidden=!visitIndex;
  const o=selectedObject(),seat=o?.kind==='seat',outlet=movableOutlet(o);
  if(selectedJack&&(!outlet||selectedJack.outlet!==o.id||!o.ports.some(p=>p.id===selectedJack.id)))selectedJack=null;
  const panel=el('.inspector'),visible=editing||seat||outlet||o?.kind==='printer'||o?.kind==='room'||o?.kind==='door';
  if(!visible){root.classList.remove('folded');reopen.hidden=true}
  el('.workarea').classList.toggle('with-panel',!!visible);panel.hidden=!visible;syncPanelFocus();
  panel.classList.toggle('editing-card',editing);
  if(!visible)return;
  if(lastObject!==o?.id){
    lastObject=o?.id;selectedUnit=0;panel.scrollTop=0;
    panelTab=seat&&!editing&&linksTo(o).length?'links':'equipment';
  }
  const named=seat||outlet||o?.kind==='printer',base=named?objectCode(o):'Объекты этажа',name=named?customName(o):'';
  const head=dom('div',null,'panelhead'),identity=dom('div',null,'object-heading');
  const heading=dom('h3',name||base),code=dom('small',base);code.hidden=!name;
  identity.append(heading,code);head.append(identity);
  if(named){const more=icon(action('',()=>objectActions(o)),'more','Действия с объектом');head.append(more)}
  const collapse=action('×',()=>{if(editing){foldPanel();return}if(deskVisit){leaveDesk();return}state.selection=null;foundPC=null;update();save()});
  icon(collapse,'close',editing?'Свернуть карточку':'Закрыть карточку');head.append(collapse);
  const back=action('К карте',toggleMapCard,'jump');
  head.append(back);panel.replaceChildren(head);
  const feedback=dom('div',el('.status').textContent,'panel-feedback');
  feedback.hidden=!feedback.textContent;head.append(feedback);
  if(surveyReturn&&surveyReturn.targetId===o?.id){
   const {roomId,id,reviewer,scope,uid}=surveyReturn;
   panel.append(action('← К обходу кабинета',()=>{surveyReturn=null;renderInspector();openRoomSurvey(siteById.get(roomId),id,reviewer,scope,uid)},'survey-return'));
  }
  const context=dom('div',null,'inspector-context');
  if(visitIndex){
    const prev=action(visits[visitIndex-1]?.list?'К результатам':'Назад',goBack,'inspector-back');
    prev.prepend(symbol('back'));context.append(prev);
  }
  if(o?.room&&siteById.has(o.room))context.append(action('Этаж '+o.floor+'  /  Кабинет '+roomLabel(siteById.get(o.room)),()=>choose(siteById.get(o.room),true),'inspector-room'));
  if(context.childElementCount)panel.append(context);
  if(o?.kind==='door'){doorCard(panel,heading,o);return}
  if(seat&&!isStand(o)){
    const overview=dom('div'),equipment=dom('div'),network=dom('div');
    if(editing)objectNameField(overview,o,heading,code);
    compactSeat(overview,o,network);
    if(!editing)overview.prepend(action('От лифта · Бета',()=>fromLift(o),'from-lift'));
    if(editing&&editLevel==='full')deskTools(overview,o);
    equipmentCards(equipment,o,overview);networkSummary(network,o);
    seatSections(panel,o,overview,equipment,network);
    return;
  }
  if(o?.kind==='room'){
    heading.textContent=roomTitle(o);roomInfo(panel,o);computerInfo(panel,o);
  }
  if(isStand(o)){standCard(panel,o);return}
  if(o?.kind==='printer'){printerCard(panel,o);return}
  if(o?.kind==='furniture'&&editing){
    heading.textContent=o.label;
    if(editLevel!=='full'){panel.append(dom('p','Для удаления включите расстановку.'));return}
    panel.append(action('Удалить '+o.label.toLowerCase(),requestDelete,'remove'));return;
  }
  if(seat)return;
  if(editing){
    const objects=sites.filter(s=>s.floor===state.floor&&(state.mode!=='survey'||zoneFor(s)?.key===state.zone)&&(state.mode!=='room'||belongsToSurvey(s))&&(s.kind==='seat'||s.kind==='printer'||movableOutlet(s))&&!removedOutlets.has(s.id));
    const picker=dom('select');picker.setAttribute('aria-label','Выбрать объект');picker.add(new Option('Место, принтер или розетка',''));
    for(const s of objects)picker.add(new Option(movableOutlet(s)?outletTitle(s):objectTitle(s),s.id));
    picker.value=seat||outlet?o.id:'';picker.onchange=()=>{if(picker.value)choose(siteById.get(picker.value),true)};panel.append(picker);
  }
  if(!seat&&!outlet){if(editing&&o?.kind!=='room')editorStart(panel);return}
  if(editing)objectNameField(panel,o,heading,code);
  if(outlet){
    mountFields(panel,o);
    const room=drawingRoom(o);
    if(room)panel.append(action(roomTitle(room),()=>choose(room,true,null,true)));
    else if(o.planRoom)panel.append(dom('p','Отметка перемещена. Проверьте кабинет на карте.','panelnote'));
    if(o.kind==='block')panel.append(dom('p','Блок по обследованию. Соответствие метке чертежа требует проверки.','panelnote'));
    else if(o.planTag)panel.append(dom('p','По чертежу · '+(o.drawingLabel||o.planTag)+'. Фактическое подключение нужно проверить.','panelnote'));
    else panel.append(dom('p',o.kind==='x'?'Крест на чертеже. Назначение не указано.':'Номера разъёмов по чертежу не подтверждены.','panelnote'));
    panel.append(action('Сверить с чертежом',()=>openDrawingCheck(o),'drawing-start'));
    if(o.nearbyTag)panel.append(dom('p','Рядом подпись '+o.nearbyTag+' без отдельного значка. Положение и подключение не подтверждены.','panelnote'));
    if(editing||o.use){
      const use=dom('select');use.dataset.outletUse='';use.add(new Option('Не указано',''));
      for(const value of outletUses)use.add(new Option(value,value));
      use.value=o.use||'';use.disabled=!editing;use.onchange=()=>{if(editing)o.use=use.value};
      field(panel,'Назначение',use);
    }
    if(editing||o.tag){
      const tag=dom('input');tag.dataset.outletTag='';tag.value=o.tag||'';tag.readOnly=!editing;tag.maxLength=160;
      tag.oninput=()=>{if(editing)o.tag=tag.value};tag.onchange=refreshTerms;field(panel,'Маркировка на панели',tag);
    }
    outletPanel(panel,o);positionFields(panel,o);
    if(editing&&editLevel==="full")panel.append(dom('p',o.kind==='block'&&mountKind(o)==='wall'?'Перетащите метку на нужную стену. Блок развернётся вдоль стены.':'Перетащите отметку на модели или чертеже.','panelnote'));
    return;
  }
}
function status(message){
 el('.status').textContent=message;
 const note=el('.inspector .panel-feedback');
 if(note){note.textContent=message;note.hidden=!message}
}
let ghostMove=false;
const ghostButton=el('[data-edit=ghost]');
ghostButton.onclick=()=>{ghostMove=!ghostMove;ghostButton.setAttribute('aria-pressed',String(ghostMove));editUI()};
function selectRoom(){
  const selected=siteById.get(state.selection);
  if(state.mode==='room')return fieldRoom;
  if(selected?.kind==='seat')return siteById.get(selected.room);
  if(selected?.kind==='room')return selected;
  return state.mode==='survey'?siteById.get(photoZones.get(state.zone).roomIds[0]):siteById.get(activeRoom)?.floor===state.floor?siteById.get(activeRoom):null;
}
function editUI(){
  const room=selectRoom(),picker=el('.edit-room'),selected=siteById.get(state.selection);
  el('[data-edit=download]').hidden=!!hosted||(editing?!offerDraftDownload:!committed.rev);
  el('.access-mode').textContent=editing?'Редактирование':'Просмотр';
  el('[data-edit=start]').hidden=editing||!!hosted&&hosted.role!=='admin';el('.edit-actions').hidden=!editing;
  const remove=el('[data-edit=delete]');
  const deletable=selected&&(selected.kind==='seat'||selected.kind==='printer'||selected.kind==='furniture'||movableOutlet(selected));
  const removeLabel=selected?.kind==='seat'&&!isStand(selected)?'Удалить рабочее место':'Удалить объект';
  remove.title=removeLabel;remove.setAttribute('aria-label',removeLabel);
  remove.replaceChildren(symbol('trash'),'Удалить');
  updateEditHistoryUI();
  picker.parentElement.hidden=state.mode==='room'||(state.mode==='survey'&&photoZones.get(state.zone).roomIds.length===1)||!state.floor;
  const roomKey=state.floor+'|'+roomSites.map(r=>roomHint(r)+roomDepartment(r)).join('|');
  if(editing&&picker.dataset.floor!==roomKey){
    workplaceRooms(picker,state.floor);
    picker.dataset.floor=roomKey;
  }
  picker.value=room?.id||'';
  ghostButton.disabled=!state.floor;
  el('[data-edit=empty]').disabled=el('[data-edit=add]').disabled=!room||!state.floor;
  el('[data-edit=delete]').hidden=!editing||!deletable;
  el('[data-edit=rotate-left]').disabled=el('[data-edit=rotate]').disabled=selected?.kind!=='seat';
  placeButton.disabled=standButton.disabled=!state.floor;
  el('.hint').textContent='Нажмите на объект, чтобы открыть карточку. Двойной щелчок приблизит его.';
  const locked=editLevel!=='full';
  el('.placement-tools').hidden=locked;
  el('.new-workplace').hidden=!locked;
  expandTools.hidden=locked;
  if(locked){
    picker.parentElement.hidden=true;
    ghostMove=false;ghostButton.setAttribute('aria-pressed','false');
    showLayoutTools(false);
  }
  for(const key of ['ghost','stand','printer','rotate-left','rotate','delete','add','empty']){
   const b=el('[data-edit='+key+']');if(locked)b.hidden=true;else if(key!=='delete')b.hidden=false;
  }
  gridLabel.hidden=locked;
  if(locked||!editing||!state.floor)cancelPlacement();
  if(editing)el('.hint').textContent=locked?'Столы закреплены. Чтобы переместить стол, выберите «Расстановка».':'Выберите объект и перетащите его. Для отмены нажмите Ctrl+Z.';
  canvas.classList.toggle('editing',editing&&!locked);
}
el('.to-props').onclick=()=>el('.inspector').scrollIntoView({block:'start'});
function caption(){
  const o=siteById.get(state.selection),roomView=state.mode==='room';
  const base=state.mode==='survey'?photoZones.get(state.zone).title:roomView?'Кабинет 513':state.floor?'Этаж '+state.floor+' · '+(state.mode==='plan'?'Чертёж':'3D'):'Здание · этажи 3–5';
  const target=state.mode==='survey'&&o?.kind==='room'?'':o&&(o.kind==='seat'||o.kind==='printer'||movableOutlet(o))?objectTitle(o):o&&!(roomView&&o===fieldRoom)?(o.kind==='room'?roomTitle(o):o.label||kindName(o)):'';
  const pc=foundPC||(o?.kind==='seat'&&hosts.find(h=>h.seat===o.id));
  let info=pc?[pc.name,pc.status==='ok'?pc.os:'Запись AD недоступна',pc.dns,pc.status==='ok'?(pc.enabled?'Учётная запись включена':'Учётная запись отключена'):''].filter(Boolean).join(' · '):'';
  if(!pc&&o?.kind==='room')info=hosts.filter(h=>hostRoom(h)===o).map(h=>h.seat+' '+h.name).join(', ');
  if(state.connections&&o?.kind==='seat'&&!linksTo(o).length)info='Розетка не привязана';
  const sheet=state.mode==='model'&&state.floor===4&&planFurniture(floors.get(4)).length?'Светлая мебель по чертежу':'';
  el('.caption').textContent=[base,target,info,sheet].filter(Boolean).join('  /  ');
  el('.caption').hidden=!(target||info||roomView||state.mode==='survey'||sheet);
}
function inside([x,y],ring){
  let yes=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)yes=!yes;
  }
  return yes;
}
function corners(x,y,angle,u1,v1,u2,v2){
  const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  return [[u1,v1],[u2,v1],[u2,v2],[u1,v2]].map(([u,v])=>[x+u*c-v*s,y+u*s+v*c]);
}
function crosses(a,b,c,d){
  const side=([x,y],[u,v],[px,py])=>(u-x)*(py-y)-(v-y)*(px-x);
  return side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0;
}
function fits(room,x,y,angle,from,hasChair=true,desk=standardDesk,previous=null,stationId){
  const f=floors.get(room.floor),ring=room===fieldRoom?survey.boundary:roomZones.get(room.id)?.boundary||f.boundary;
  const paths=stationFootprint({id:stationId,profile:desk},x,y,angle,hasChair);
  if(paths.some(poly=>poly.some(p=>!inside(p,ring))))return false;
  if(f.visibleDoors.some(door=>blocksDoor(door,paths,previous)))return false;
  if(room===fieldRoom)return true;
  const cuts=(a,b)=>crosses(from,[x,y],a,b)||paths.some(poly=>inside(a,poly)||poly.some((p,i)=>crosses(p,poly[(i+1)%4],a,b)));
  return !f.arch.lines.some(([a,b,c,d])=>cuts([a,b],[c,d]))&&!f.arch.doors.some(([a,,b])=>cuts(a,b));
}
