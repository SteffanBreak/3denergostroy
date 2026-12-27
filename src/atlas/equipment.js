// Inventory and network cards. Keep the offline HTML self-contained.
function newId(){return crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')}
function missing(d,type){return !['mouse','keyboard','headphones'].includes(type)&&(!d.asset?.trim()||!d.serial?.trim())}
function detailsBox(parent,title,open=false){
 const box=dom('details',null,'atlas-card');box.open=open;box.append(dom('summary',title));parent.append(box);return box;
}
function dataField(parent,d,key,label,options){
 if(!editing){if(d[key]){const line=dom('div',label+' · '+d[key],'wide');if(['number','ip','mac','serial','asset','switchPort','switchName','patch','vlan'].includes(key))line.append(copyButton(d[key],label));parent.append(line)}return}
 const input=dom(Array.isArray(options)?'select':'input');
 if(Array.isArray(options))for(const v of ['',...options])input.add(new Option(v||'Не указано',v));
 else input.type=options||'text';
 input.maxLength=200;input.value=d[key]||'';input.dataset.record=key;
 input.oninput=()=>{d[key]=input.value;draw()};
 input.onchange=()=>{refreshTerms();draw()};
 field(parent,label,input).classList.add('wide');
 return input;
}
function inventoryFields(parent,d,type){
 const set=(k,l,t)=>dataField(parent,d,k,l,t);
 if(!editing&&d.uid)parent.append(dom('small','ID · '+d.uid,'wide'));
 if(d.moves){const log=detailsBox(parent,'История перемещений');const lines=dom('p',d.moves);lines.style.whiteSpace='pre-wrap';log.append(lines)}
 set('life','Состояние',['В эксплуатации','Резерв','В ремонте','Списано',...(d.life==='На складе'?['На складе']:[])]);
 if(d.life==='На складе')parent.append(dom('small','Старое обозначение места хранения. Уточните состояние устройства.'));
 set('asset','Инвентарный №');set('serial','Серийный №');
 if(['tower','laptop','printer','phone'].includes(type))set('mac','MAC-адрес');
 if(type==='monitor')set('diagonal','Диагональ, дюймы');
 if(type==='ups'){set('power','Мощность, ВА');set('battery','Замена АКБ','date')}
 if(type==='printer'){
  if(!stock.includes(d))staffFields(parent,d,false);
  set('cartridges','Совместимые картриджи');
  const history=detailsBox(parent,'История замен картриджей');
  const entries=dom('p',d.service||'Нет записей');entries.style.whiteSpace='pre-wrap';history.append(entries);
  if(editing){
   const date=dom('input'),model=dom('input');date.type='date';date.valueAsDate=new Date();model.maxLength=120;
   field(history,'Дата замены',date);field(history,'Установленный картридж',model);
   history.append(action('Записать замену',()=>{
    if(!date.value||!model.value.trim()){status('Укажите дату и картридж.');return}
    d.service=[d.service,date.value+' · '+model.value.trim()].filter(Boolean).join('\n');
    entries.textContent=d.service;model.value='';
   }));
  }
 }
 set('owner','Ответственный');
 const ticket=set('ticket','Номер заявки');
 if(hosted?.tickets&&(ticket||d.ticket)){
  const hint=dom('small',null,'wide');hint.setAttribute('role','status');
  let id;
  const open=action('Открыть заявку',()=>window.parent.postMessage({type:'atlas-ticket',id},hosted.origin));
  function refresh(){
   const value=d.ticket?.trim()||'';
   id=value.replace(/^[№#]\s*/,'');
   open.hidden=open.disabled=!/^[\w.-]{1,80}$/.test(id);
   hint.textContent=value&&open.hidden?'Для перехода нужен номер до 80 знаков. Подойдут латинские буквы, цифры, точка, дефис и подчёркивание.':'';
   hint.hidden=!hint.textContent;
  }
  parent.append(hint,open);
  ticket?.addEventListener('input',refresh);refresh();
 }
 set('notes','Примечание');
 if(editing||d.checkedOn||d.checkedBy){
  const audit=detailsBox(parent,'Сверка устройства · '+(d.checkedOn||'нет даты'));
  dataField(audit,d,'checkedOn','Дата фактической сверки','date');
  dataField(audit,d,'checkedBy','Кто проверил');
  if(editing){
   const date=audit.querySelector('[data-record=checkedOn]'),now=new Date();
   date.max=new Date(now-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
   date.addEventListener('input',()=>{if(date.value>date.max)date.value=d.checkedOn='';audit.firstChild.textContent='Сверка устройства · '+(date.value||'нет даты')});
   audit.append(action('Сверено сегодня',()=>{date.value=date.max;date.dispatchEvent(new Event('input',{bubbles:true}))}));
  }
 }
}
function networkFields(parent,p){
 const box=detailsBox(parent,'Линия и проверка');
 netKeys.forEach((k,i)=>{if(k!=='availability'||!p.to)dataField(box,p,k,netLabels[i],k==='availability'?['Свободен','Занят, устройство неизвестно']:k==='condition'?['Исправен','Неисправен','Не проверен']:k==='verified'?'date':undefined)});
 box.append(dom('small',p.to?'Есть привязка устройства':'Без привязки. Занятость указывайте только после проверки.'));
 const warning=dom('p');warning.setAttribute('role','status');box.append(warning);
 const check=()=>warning.textContent=switchConflict(p)?'Этот порт коммутатора указан у нескольких розеток. Проверьте подключения в «Порты и линии».':'';
 box.addEventListener('input',check);check();if(warning.textContent)box.open=true;
}
function roomCheck(panel,o){
 const checksRow=dom('div',null,'room-actions room-checks');panel.append(checksRow);
 checksRow.append(action('Обход кабинета',()=>openRoomSurvey(o),'survey-start'));
 const box=detailsBox(panel,'Обследование · '+(checks[o.id]?.stage||'Не обследован'));
 box.append(action('Сверить с чертежом',()=>openDrawingCheck(o),'drawing-start'));
 const entry=checks[o.id]||{};
 dataField(box,entry,'department','Отдел для справочника сотрудников');
 dataField(box,entry,'hint','Ориентир в справочнике (до 90 знаков)');
 if(editing){const hint=box.querySelector('[data-record=hint]');hint.maxLength=90;hint.placeholder=roomHint(o);hint.onchange=()=>{roomListKey=null;listRooms();refreshTerms()}}
 if(hosted)checksRow.append(action('QR-код и ссылка',()=>showCode('room',o.id)));
 dataField(box,entry,'stage','Статус',['Не обследован','Частично заполнен','Проверен']);
 dataField(box,entry,'date','Дата обхода','date');dataField(box,entry,'notes','Что осталось проверить');
 box.oninput=e=>{
  checks[o.id]=entry;box.firstChild.textContent='Обследование · '+(entry.stage||'Не обследован');
  if(e.target.dataset.record==='department'){roomListKey=null;listRooms()}
  if(o.floor===4&&e.target.dataset.record==='stage'){invalidateFloor();caption();draw()}
 };
}
function deskDiagram(parent,s){
 const p=s.profile,box=detailsBox(parent,'Расстановка на столе',true);box.classList.add('desk-arranger');
 box.append(dom('small','Передний край стола внизу. Нажмите на устройство, чтобы открыть карточку, или перетащите его.'));
 const stage=dom('div',null,'device-layout');stage.setAttribute('role','group');stage.setAttribute('aria-label','Стол, вид сверху');stage.style.aspectRatio=p.width+'/'+p.depth;box.append(stage);
 for(const d of p.devices.filter(d=>!catalog[d.type].under)){
  const [w,h]=footprint(d),title=deviceTitle(s,d),b=action(catalog[d.type].name,()=>{const card=parent.querySelector('[data-equipment-card="'+d.id+'"]');if(card){selectedUnit=d.id;card.open=true;card.querySelector('summary')?.focus()}});b.title=title;b.setAttribute('aria-label',title);b.dataset.device=d.type;b.replaceChildren(symbol('desk_'+d.type));
   if(d.type==='monitor'){const peers=p.devices.filter(o=>o.type===d.type);if(peers.length>1)b.append(dom('span',String(1+peers.indexOf(d))))}
  const place=(u,v)=>{b.style.left=(50+(u-w/2)*100/p.width)+'%';b.style.top=(50+(v-h/2)*100/p.depth)+'%'};
  Object.assign(b.style,{width:w*100/p.width+'%',height:h*100/p.depth+'%'});place(d.u,d.v);stage.append(b);
  let start,trial,dragged=false;
  b.onpointerdown=e=>{if(e.button!==0)return;dragged=false;b.setPointerCapture(e.pointerId);start=[e.clientX,e.clientY];trial={...d}};
  b.onpointermove=e=>{if(!start)return;if(Math.hypot(e.clientX-start[0],e.clientY-start[1])<4&&!dragged)return;dragged=true;const r=stage.getBoundingClientRect();
   moveDevice(trial,d.u+(e.clientX-start[0])*p.width/r.width,d.v+(e.clientY-start[1])*p.depth/r.height,p);
   place(trial.u,trial.v);b.style.outline=overlapsDevice(trial,p.devices.filter(o=>o!==d))?'2px solid #af3528':''};
  b.onpointercancel=()=>{start=null;place(d.u,d.v);b.style.outline=''};
  b.onpointerup=()=>{if(!start)return;start=null;b.style.outline='';if(!dragged)return;
   if(overlapsDevice(trial,p.devices.filter(o=>o!==d))){place(d.u,d.v);status('Здесь уже стоит устройство.');return}
   Object.assign(d,{u:trial.u,v:trial.v});selectedUnit=d.id;stationMeshes.delete(s);invalidateFloor();linkChanged('Расстановка обновлена.')};
 }
 box.append(action('Расставить автоматически',()=>{
   const next=arrangeEquipment(p,p.devices);if(!next){status('Для комплекта не хватает места. Увеличьте размеры стола.');return}
   applyArrangement(p.devices,next);stationMeshes.delete(s);invalidateFloor();linkChanged('Комплект расставлен. Можно отменить изменение.');
 }));
}
function focusEquipment(id){
 const summary=el('.inspector [data-equipment-card="'+id+'"] summary');
 if(!summary)return;
 summary.parentElement.open=true;
 summary.focus({preventScroll:true});
 summary.scrollIntoView({block:'center',inline:'nearest'});
}
function transferControls(card,s,d){
 const key=diskUnit(d),box=detailsBox(card,'Перенести за другой стол');
 box.classList.add('equipment-transfer');
 const query=dom('input'),dest=dom('select'),hint=dom('small');
 query.type='search';query.placeholder='Номер или сотрудник';
 field(box,'Поиск места',query);field(box,'Новое место',dest);
 hint.setAttribute('role','status');box.append(hint);
 const submit=action('Перенести без кабелей',()=>{
  const target=siteById.get(dest.value);
  if(!editing||!target||target===s||isStand(target))return;
  const cables=linksTo(s,key).map(({o,p})=>objectTitle(o)+' · '+p.label);
  const preview=[deviceTitle(s,d)+(d.asset?' · '+d.asset:''),objectTitle(s)+' → '+objectTitle(target),
   cables.length?'Отключатся соединения: '+cables.join(', ')+'.':'Привязанных кабелей нет.'];
  if(target.profile.employee)preview.push('За столом: '+target.profile.employee+'.');
  askAtlas(preview.join('\n'),()=>{
   if(!editing||!s.profile.devices.includes(d)||siteById.get(target.id)!==target)return;
   const items=target.profile.devices,n=items.length;
   addDevice(target,d.type);
   if(items.length===n){hint.textContent=el('.status').textContent;return}
   const spot=items.at(-1),{id,u,v,turn}=spot;
   freeLinks(s,key);s.profile.devices.splice(s.profile.devices.indexOf(d),1);
   Object.assign(spot,d,{id,u,v,turn,uid:d.uid||legacyId(s,d)});
   recordMove(spot,objectTitle(s),objectTitle(target));
   stationMeshes.delete(s);stationMeshes.delete(target);invalidateFloor();refreshTerms();choose(target,true);selectedUnit=id;renderInspector();
   status('Устройство перенесено на '+target.id+'. '+(cables.length?'Проверьте подключение. ':'')+'Сохраните изменения.');
   focusEquipment(id);
  },{title:'Перенести устройство?',confirm:'Перенести'});
 },'editor-primary');
 box.append(submit);
 const candidates=seats().filter(x=>x!==s&&!isStand(x)).map(o=>({
   id:o.id,title:[o.floor+' этаж',roomLabel(siteById.get(o.room)),objectTitle(o),o.profile.employee].filter(Boolean).join(' · ')
 }));
 const normalize=v=>v.toLocaleLowerCase('ru').replace(/ё/g,'е');
 function sync(){
  submit.disabled=!dest.value;
  hint.textContent=dest.value?dest.selectedOptions[0].text:dest.disabled?'Места не найдены. Измените запрос.':'Выберите рабочее место.';
 }
 query.oninput=()=>{
  const words=normalize(query.value).split(/\s+/).filter(Boolean);
  dest.replaceChildren(new Option('Выберите место',''));
  for(const item of candidates)if(words.every(w=>normalize(item.title).includes(w)))dest.add(new Option(item.title,item.id));
  dest.disabled=dest.length===1;
  if(dest.length===2)dest.selectedIndex=1;
  sync();
 };
 dest.onchange=sync;query.oninput();
 card.append(action('Передать на склад',()=>storeDevice(s,d),'to-stock'));
}
function equipmentCards(panel,s,overview){
 const p=s.profile;
 const brief=[s.floor+' этаж',roomLabel(locationRoom(s)),objectTitle(s),p.employee,extensionOf(p),p.computerNumber,p.ip,...p.devices.filter(isComputer).map(d=>[d.number,d.ip,d.asset].filter(Boolean).join(' · '))].filter(Boolean).join(' / ');
 const summary=dom('div','Данные для заявки ');summary.append(copyButton(brief,'сведения о месте'));overview.append(summary);
 for(const h of hosts.filter(h=>h.seat===s.id))overview.append(dom('p',['AD',h.name,h.dns,h.os,h.status==='ok'?(h.enabled?'Запись включена':'Запись отключена'):'Нет данных',h.ping&&(h.ping==='reply'?'Ответил на ping':'Доступность не подтверждена'),h.checkedAt&&new Date(h.checkedAt).toLocaleString('ru')].filter(Boolean).join(' · ')));
 if(hosted)overview.append(action('QR-код рабочего места',()=>showCode('seat',s.profile.uid||s.id)));
 const box=detailsBox(panel,'Устройства и подключения',true);
 if(editing){
  const picker=dom('select');
  for(const [k,v] of Object.entries(catalog))picker.add(new Option(v.name,k));
  const add=action('+ Добавить устройство',()=>{
   const n=p.devices.length;addDevice(s,picker.value);
   if(p.devices.length===n){feedback.textContent=el('.status').textContent;return}
   stationMeshes.delete(s);invalidateFloor();linkChanged('Устройство добавлено. Укажите модель и номера.');
   focusEquipment(selectedUnit);
  },'editor-primary');
  const group=dom('div',null,'add-equipment'),feedback=dom('small',null,'editor-feedback');
  feedback.setAttribute('role','status');add.dataset.addDevice='';
  picker.onchange=()=>{feedback.textContent=''};
  field(group,'Тип устройства',picker);
  group.append(add,feedback);box.append(group);
 }
 if(editing&&!isStand(s))deskDiagram(box,s);
 for(const under of [false,true]){
  const list=p.devices.filter(d=>!!catalog[d.type].under===under);
  if(!list.length)continue;
  box.append(dom('h4',under?'Под столом':'На столе'));
  for(const d of list){
   const card=detailsBox(box,deviceTitle(s,d)+(d.asset?' · '+d.asset:''),d.id===selectedUnit);
   card.dataset.equipmentCard=String(d.id);
   if(editing){
    transferControls(card,s,d);
    card.addEventListener('input',e=>{
     if(['name','asset'].includes(e.target.dataset.record))card.firstChild.textContent=deviceTitle(s,d)+(d.asset?' · '+d.asset:'');
    });
   }
   if(hosted)card.append(action('QR-код устройства',()=>showCode('device',d.uid||legacyId(s,d))));
   const pc=['tower','laptop'].includes(d.type);
   if(d.type==='printer'){dataField(card,d,'name','Название');dataField(card,d,'model','Модель')}
   else dataField(card,d,'name','Модель');
   if(pc||['phone','mobile'].includes(d.type))dataField(card,d,'number',pc?'Имя ПК в домене':d.type==='mobile'?'Рабочий мобильный номер':'Внутренний номер');
   if(pc||['phone','printer'].includes(d.type))dataField(card,d,'ip','IP-адрес');
   inventoryFields(card,d,d.type);
   const key=diskUnit(d);
   for(const {o,p:port} of linksTo(s,key)){
    card.append(action([objectTitle(o),port.label,port.panel,port.patch,port.switchName,port.switchPort,port.vlan&&'VLAN '+port.vlan].filter(Boolean).join(' → '),()=>goToPort(o,port.id)));
    if(port.to.pc)card.append(dom('small',connectionPath(s,port.to)));
    if(port.kind==='Сеть'&&port.switchName&&port.switchPort){
     const copy=copyButton(port.switchName+' / '+port.switchPort,'коммутатор и порт');
     copy.dataset.switchCopy='';card.append(dom('small','Коммутатор и порт '),copy);
    }
    if(editing&&sameUnit(s,port.to.unit,key))card.append(disconnectButton(port));
   }
   if(!editing)continue;
   fold(card,'Подключить к порту',body=>connectionForm(body,{seat:s,unit:key}));
   const pos=detailsBox(card,under?'Положение под столом':'Положение на столе');
   const u=numberField(pos,'X от центра, см',d.u*100),v=numberField(pos,'Y от центра, см',d.v*100);
   const turn=dom('select');for(const a of [0,90,180,270])turn.add(new Option(a+'°',a));turn.value=d.turn;field(pos,'Поворот',turn);
   pos.append(action('Применить',()=>{
    const test={...d,turn:+turn.value};
    if(!deviceFits(test,p)||![u.valueAsNumber,v.valueAsNumber].every(Number.isFinite)){status('Проверьте координаты и размеры.');return}
    moveDevice(test,+u.value/100,+v.value/100,p);if(overlapsDevice(test,p.devices.filter(o=>o!==d))){status("Здесь уже стоит устройство.");return}Object.assign(d,test);stationMeshes.delete(s);invalidateFloor();linkChanged('Положение устройства обновлено.');
   }));
   card.append(action('Убрать устройство',()=>{
    const links=linksTo(s,key).length;
    const preview=[deviceTitle(s,d)+(d.asset?' · '+d.asset:''),objectTitle(s),
     'Запись об устройстве будет удалена. Для хранения техники и её истории выберите «Передать на склад».'];
    if(links)preview.push('Будут отключены соединения: '+links+'.');
    askAtlas(preview.join('\n'),()=>{
     if(!editing||!p.devices.includes(d))return;
     freeLinks(s,key);p.devices.splice(p.devices.indexOf(d),1);selectedUnit=0;
     stationMeshes.delete(s);invalidateFloor();linkChanged('Устройство убрано. Можно отменить последнее действие.');
     el('.seat-tabs').children[1].click();el('.seat-tabs').children[1].focus();
    },{title:'Убрать устройство?',confirm:'Убрать',danger:true});
   },'remove'));
  }
 }
}
function numberField(parent,title,val){
 const input=dom('input');input.type='number';input.step='any';input.value=round(val);field(parent,title,input);return input;
}
function deskTools(panel,s){
 const box=detailsBox(panel,'Размеры, положение и копирование');
 const p=s.profile,w=numberField(box,'Ширина, см',p.width*100),d=numberField(box,'Глубина, см',p.depth*100),h=numberField(box,'Высота, см',p.height*100);
 box.append(action('Изменить размеры',()=>{
  const next={...p,width:+w.value/100,depth:+d.value/100,height:+h.value/100};
  if(![next.width,next.depth,next.height].every(n=>Number.isFinite(n)&&n>=.25&&n<=4)||next.devices.some(item=>!deviceFits(item,next))){status('Размеры от 25 до 400 см. Проверьте, помещается ли техника.');return}
  if(!fits(siteById.get(s.room),s.x,s.y,s.angle,[s.x,s.y],p.chair,next,null,s.id)){status('Стол выходит за границы кабинета.');return}
  const before=stationFootprint(s),after=stationFootprint({...s,profile:next});
  if(deskObstacles(s).some(b=>Math.max(...after.map(a=>overlapDepth(a,b)))>Math.max(...before.map(a=>overlapDepth(a,b)))+.001)){status('Увеличению стола мешает мебель.');return}
  const trial=next.devices.map(item=>{const d={...item};moveDevice(d,d.u,d.v,next);return d});
   const layout=trial.some(d=>overlapsDevice(d,trial))?arrangeEquipment(next,trial):trial;
   if(!layout){status('Размер слишком мал для этого комплекта.');return}
   Object.assign(p,next);applyArrangement(p.devices,layout);
  stationMeshes.delete(s);invalidateFloor();linkChanged('Размеры изменены.');
 }));
 positionFields(box,s);
 const align=detailsBox(box,'Выровнять несколько столов');
 align.append(dom('small','Выберите соседние места. Текущий стол останется на месте.'));
 const others=seats().filter(o=>o!==s&&o.room===s.room&&!isStand(o)).map(o=>{
  const c=dom('input');c.type='checkbox';field(align,objectTitle(o),c);return {o,c};
 });
 for(const [key,title] of [['x','По X'],['y','По Y']])align.append(action(title,()=>{
  const group=others.filter(t=>t.c.checked).map(t=>t.o);
  if(!group.length){status('Выберите соседние места.');return}
  const old=group.map(o=>o[key]);group.forEach(o=>o[key]=s[key]);
  if(group.some(o=>!canDropDesk(o,o.x,o.y,deskObstacles(o)))){
   group.forEach((o,i)=>o[key]=old[i]);status('Не хватает места для выравнивания. Положение сохранено.');return;
  }
  invalidateFloor();draw();status('Выровнено мест: '+group.length);
 }));
 box.append(action('Копировать стол и комплект',()=>{
  const copy={...inventoryRecord(),...dimensions(p),chair:p.chair,finish:p.finish,extension:structuredClone(p.extension),devices:p.devices.map((item,i)=>({...device(item.type,i+1),uid:newId(),u:item.u,v:item.v,turn:item.turn}))};
  addDesk('empty',copy);
 }));
 box.append(dom('small','Копируются размеры и расположение техники без персональных данных, номеров и подключений.'));
}
