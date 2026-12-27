function reviewQueue(){
 const dlg=toolDialog('Проверка данных');dlg.classList.add('review-dialog');
 dlg.refreshLayout=()=>{
  const index=[...dlg.querySelectorAll('button')].indexOf(document.activeElement),scroll=dlg.scrollTop;
  dlg.replaceChildren(dlg.querySelector('.atlas-top'));
  fillReviewQueue(dlg);
  if(index>=0)dlg.querySelectorAll('button')[index]?.focus({preventScroll:true});
  dlg.scrollTop=scroll;
 };
 fillReviewQueue(dlg);
}
function fillReviewQueue(dlg){
 const rows=inventoryList();
 const compare=action('Сверка с чертежом',()=>{dlg.close();openDrawingCheck()},'drawing-start');
 const tools=dom('div',null,'review-actions');
 tools.append(action('Обход кабинета',()=>{dlg.close();compact();openRoomSurvey()},'primary-action survey-start'),compare);dlg.append(tools);
 dlg.append(dom('p','Выберите строку, чтобы открыть соответствующий список. Одно устройство может попасть в несколько списков.'));
 const group=title=>{dlg.append(dom('h4',title));const box=dom('div',null,'audit-rows');dlg.append(box);return box};
 function item(box,title,n,open){
  const b=action('',()=>{dlg.close();compact();open()});b.append(dom('span',title),dom('b',String(n)));box.append(b);
 }
 const equipment=group('Техника'),portGroup=group('Подключения'),places=group('Сотрудники и кабинеты');
 const devices=rows.filter(r=>!r.legacy);
 const inventory=(type='',quality='')=>()=>registry({values:['','',type,quality,'1','','']});
 item(equipment,'ПК без подтверждённого устройства',rows.length-devices.length,inventory('legacyPC'));
 item(equipment,'Совпадающие номера или адреса',rows.filter(r=>r.issues.some(v=>v.startsWith('Повтор'))).length,inventory('','dup'));
 item(equipment,'Устройства без сверки за 90 дней',devices.filter(r=>deviceOverdue(r.d)).length,inventory('','deviceStale'));
 item(equipment,'Принтеры и МФУ',devices.filter(r=>r.type==='printer').length,inventory('printer'));
 const ports=[...outletOrigins.keys()].filter(id=>!removedOutlets.has(id)).flatMap(id=>siteById.get(id).ports);
 for(const [key,title,match] of [['conflict','Повтор порта коммутатора',switchConflict],['unknown','Порты без даты проверки',p=>!p.verified],['occupied','Занятые порты без устройства',p=>!p.to&&p.availability==='Занят, устройство неизвестно']]){
  item(portGroup,title,ports.filter(match).length,()=>networkList({values:['',key]}));
 }
 item(places,'Расхождения обхода',unresolvedSurveys().length,surveyIssues);
 const pending=drawingPending();
 item(places,'Проверить на месте по чертежам',pending.length,()=>{
  const first=pending.find(q=>Number(q.id[0])===state.floor)||pending[0]||drawingIssues[0];
  openDrawingCheck(null,editing&&dirty&&lastDrawingEdit||first.id);
 });
 places.lastChild.classList.add('field-review');
 item(places,'Места без имени сотрудника',seats().filter(s=>!isStand(s)&&!s.profile.employee?.trim()).length,()=>peopleList({values:['','empty']}));
 const rooms=roomSites.filter(r=>checks[r.id]?.stage!=='Проверен');
 item(places,'Кабинеты без отметки об обследовании',rooms.length,()=>roomReview(rooms,'Обследование кабинетов'));
 const routes=action('Проверить маршруты от лифта',()=>{
  const missing=plans.flatMap(f=>{
   const lift=liftLobby(f),grid=routeGrid(f),trees=new Map();
   return roomSites.filter(r=>r.floor===f.n&&!floorRoute(f,lift,r,grid,trees)?.points.length);
  });
  dlg.close();roomReview(missing,'Кабинеты без маршрута от лифта');
 });
 places.append(routes);
 const blocked=doorObstructions();
  item(places,'Предметы у дверных проёмов',blocked.length,()=>{
    const dlg=toolDialog('Свободный проход');dlg.append(dom('p','Проверяются створки и полоса 35 см с обеих сторон проёма. Учитываются и кресла. Для нормативной оценки нужен обмер на месте.'));
    const list=dom('div',null,'atlas-list');dlg.append(list);
    for(const {o,i} of blocked)list.append(action(o.floor+' этаж · '+(o.kind==='seat'?objectTitle(o):o.label)+' · дверь '+(i+1),()=>{dlg.close();choose(o,true)}));
    if(!blocked.length)list.append(dom('p','В проверенных проёмах пересечений нет.'));
  });
  if(!hosted||hosted.role==='admin')places.append(action('Сверить компьютеры с Active Directory',()=>{
  dlg.close();adCheck(toolDialog('Сверка с Active Directory'));
 }));
}
function roomReview(rooms,title){
 const dlg=toolDialog(title),list=dom('div',null,'atlas-list');
 dlg.append(dom('p',rooms.length?'Выберите кабинет для проверки. Всего '+rooms.length+'.':'Все кабинеты прошли эту проверку.'),list);
 for(const r of rooms)list.append(action(r.floor+' этаж · '+roomLabel(r),()=>{dlg.close();compact();choose(r,true)}));
}
function deviceOverdue(d){
 const date=Date.parse(d.checkedOn);
 return !(date>=Date.now()-90*86400000&&date<=Date.now()+86400000);
}
Object.assign(paths,{
 inventory:'M3 4h18v16H3z M3 9h18 M3 14h18 M10 9v11',
 people:'M15 20v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0 M16 4a3.5 3.5 0 0 1 0 7 M17 14q5 0 5 6',
 network:'M8 3h8v6H8z M12 9v4 M5 17v-4h14v4 M2 17h6v4H2z M16 17h6v4h-6z',
 stock:'M3 7l9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10 M8 5l9 4',
 review:'M9 4H5v17h14V4h-4 M9 2h6v4H9z M8 13l3 3 5-6',
 publish:'M4 5h7q1 0 1 2 0-2 2-2h6v14h-6q-2 0-2 2 0-2-2-2H4z M12 7v13',
 history:'M3 11a9 9 0 1 1 2 7 M3 5v6h6 M12 7v6l4 2',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2c-1 1-2 1-2 3 M12 17v.1'
});
const shortcuts=dom('div',null,'nav-shortcuts');
shortcuts.setAttribute('role','group');shortcuts.setAttribute('aria-label','Инструменты');
layerBox.after(shortcuts);
function navCommand(key,title,run,parent=shortcuts){
 const b=action('',()=>{if(smallScreen.matches)compact();run()},'nav-command');
 const label={inventory:'Техника',people:'Сотрудники',network:'Порты',review:'Проверка'}[key]||title;
 b.dataset.command=key;b.title=title;b.setAttribute('aria-label',title);
 b.append(symbol(key),dom('span',label));parent.append(b);return b;
}
navCommand('inventory','Реестр техники',()=>registry());
navCommand('people','Сотрудники и места',()=>peopleList());
navCommand('network','Порты и линии',()=>networkList());
navCommand('stock','Склад',stockList);
navCommand('review','Проверка данных',reviewQueue);
const moreTools=dom('details',null,'atlas-card more-tools'),moreTitle=dom('summary','Ещё');
moreTitle.prepend(symbol('more'));moreTitle.title='Справка, версии и бета-функции';moreTools.append(moreTitle);shortcuts.append(moreTools);
// Keep one expanded section. The results list can then scroll under the search.
for(const [box,other] of [[layerBox,moreTools],[moreTools,layerBox]]){
 box.addEventListener('toggle',()=>{if(box.open)other.open=false});
 box.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&box.open){e.preventDefault();e.stopPropagation();box.open=false;box.querySelector('summary').focus()}
 });
}
navCommand('help','Как пользоваться',guide,moreTools);
if(!hosted||hosted.role==='admin')navCommand('publish','Справочник сотрудников',staffDialog,moreTools);
moreTools.append(versionButton,explore);
versionButton.prepend(symbol('history'));versionButton.classList.add('nav-command');versionButton.onclick=()=>{compact();versions()};
const helpButton=icon(action('',guide,'help-button'),'help','Помощь');
helpButton.title='Как пользоваться картой (F1)';helpButton.setAttribute('aria-keyshortcuts','F1');
helpButton.append(dom('span','Помощь'));bar.prepend(helpButton);
const draftState=dom('span','','draft-state');draftState.setAttribute('role','status');el('.save-actions').prepend(draftState);
el('[data-edit=commit]').prepend(symbol('save'));
el('.status').setAttribute('role','status');
el('.edit-level').setAttribute('aria-label','Что можно редактировать');
roomTour.setAttribute('aria-label','Выбрать кабинет или подробную модель');
nav.setAttribute('aria-label','Этажи и инструменты');
const navToggle=navHead.querySelector('button');
// The browser restores dialog focus to the opener. In the drawer that command
// is hidden before showModal(), so anchor the return to the persistent Menu button.
nav.addEventListener('click',e=>{
 if(smallScreen.matches&&e.target.closest('.nav-command'))navToggle.focus({preventScroll:true});
},true);
const phoneScreen=matchMedia('(max-width:700px)');
phoneScreen.addEventListener('change',syncPanelFocus);
smallScreen.addEventListener('change',syncMenu);
const editingBar=el('.edit-actions');
function showLayoutTools(open){
 editingBar.classList.toggle('show-edit-tools',open);
 expandTools.setAttribute('aria-expanded',String(open));expandTools.textContent=open?'Скрыть':'Действия';
 if(!open)el('.placement-tools').scrollTop=0;
}
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||e.defaultPrevented||!editingBar.classList.contains('show-edit-tools')||root.querySelector('dialog[open]'))return;
 if(editingBar.contains(e.target)){e.preventDefault();e.stopPropagation();showLayoutTools(false);expandTools.focus()}
},true);
document.addEventListener('pointerdown',e=>{
 if(!phoneScreen.matches&&editingBar.classList.contains('show-edit-tools')&&!editingBar.contains(e.target)&&!root.querySelector('dialog[open]'))showLayoutTools(false);
});
const expandTools=action('Действия',()=>showLayoutTools(!editingBar.classList.contains('show-edit-tools')),'expand-tools');
expandTools.setAttribute('aria-expanded','false');expandTools.setAttribute('aria-controls','atlas-placement-tools');
editingBar.querySelector('.new-workplace').after(expandTools);
const createWorkplace=el('.new-workplace');
createWorkplace.onclick=newWorkplace;createWorkplace.title='Добавить рабочее место';createWorkplace.setAttribute('aria-label',createWorkplace.title);
createWorkplace.replaceChildren(symbol('in'),dom('span','Рабочее место'),dom('span','Место','short-label'));
for(const [name,key] of [['undo','undo'],['redo','redo'],['rotate-left','left'],['rotate','right'],['empty','in'],['add','in'],['stand','in'],['printer','in']]){
 const button=el('[data-edit='+name+']');
 button.replaceChildren(symbol(key),dom('span',button.textContent));
 if(name==='undo'||name==='redo')button.setAttribute('aria-label',button.title);
}
editingBar.addEventListener('click',e=>{
 if(smallScreen.matches&&editingBar.classList.contains('show-edit-tools')&&e.target.closest('[data-edit=add],[data-edit=empty],[data-edit=stand],[data-edit=printer]')){
  expandTools.click();if(placingPrinter)foldPanel();
 }
});
function adaptSearch(){
 const prompt=phoneScreen.matches?'Кабинет, имя, ПК, порт':'Кабинет, сотрудник, техника, порт';
 query.placeholder=routing&&(pickingStart||pickingEnd)?(pickingStart?'Откуда':'Куда')+(phoneScreen.matches?' · кабинет, имя':' · кабинет, имя, место'):prompt;
 query.setAttribute('aria-label',query.placeholder);
}
adaptSearch();phoneScreen.addEventListener('change',adaptSearch);
const sideRoute=matchMedia('(min-width:540px) and (max-width:700px) and (max-height:500px)');
sideRoute.addEventListener('change',syncMenu);
function syncMenu(){
 const expanded=!root.classList.contains('compact');
 const floorFocus=floorButtons.contains(document.activeElement)?document.activeElement:null;
 syncPanelFocus();
 const onMap=phoneScreen.matches&&!expanded;
 if(!expanded){moreTools.open=false;layerBox.open=false;nav.scrollTop=0}
 if(onMap&&floorButtons.parentElement!==quick)quick.append(floorButtons);
 if(!onMap&&floorButtons.previousElementSibling!==navHead)navHead.after(floorButtons);
 if(onMap&&routing&&!sideRoute.matches&&quick.parentElement!==stage)stage.append(quick);
 if((!routing||sideRoute.matches)&&quick.parentElement!==footer)el('.route-bar').before(quick);
 // Moving the real floor selector between parents drops focus in Chrome.
 if(floorFocus&&document.activeElement===document.body)floorFocus.focus({preventScroll:true});
 navToggle.setAttribute('aria-expanded',String(expanded));
 const dismiss=expanded&&smallScreen.matches;
 if(navToggle.classList.contains('dismiss-menu')!==dismiss){
  navToggle.classList.toggle('dismiss-menu',dismiss);navToggle.replaceChildren(symbol(dismiss?'close':'menu'));
 }
 navToggle.title=dismiss?'Закрыть меню':expanded?'Свернуть меню':'Этажи и инструменты';
 navToggle.setAttribute('aria-label',navToggle.title);
}
new MutationObserver(syncMenu).observe(root,{attributes:true,attributeFilter:['class']});
new MutationObserver(syncMenu).observe(routeToggle,{attributes:true,attributeFilter:['aria-pressed']});
phoneScreen.addEventListener('change',syncMenu);syncMenu();
document.addEventListener('keydown',e=>{
 if(e.defaultPrevented||root.querySelector('dialog[open]'))return;
 if(e.key==='F1'){e.preventDefault();guide()}
},true);
updateVersion();
if(hosted){
 const channel=new MessageChannel();
 channel.port1.onmessage=e=>{
  if(e.data?.type==='atlas-latest'&&validLayout(e.data.layout)){
   pendingLayout=e.data.layout;
   if(editing)status('Есть новая версия. При сохранении независимые изменения объединятся.');
   else acceptPending();
  }
 };
 parent.postMessage({type:'atlas-subscribe'},hosted.origin,[channel.port2]);
 window.addEventListener('message',e=>{
  if(e.source!==parent||e.origin!==hosted.origin)return;
  if(e.data?.type==='atlas-offline')status('Не удалось проверить обновления. Проверьте соединение.');
  if(e.data?.type==='atlas-storage-error')status('Черновик не помещается в хранилище вкладки. Скачайте копию.');
 });
 if(hosted.role==='admin'&&validLayout(hosted.draft?.layout)){
  const recovery=toolDialog('Остался черновик этой вкладки');
  const error=dom('p',null,'restore-warning'),buttons=dom('div',null,'restore-actions');
  const download=action('Скачать JSON',()=>exportFile({layout:layoutCopy(hosted.draft.layout)}));
  error.setAttribute('role','alert');error.hidden=true;
  const resume=action('Продолжить правку',()=>{
   try{loadDraft(hosted.draft.layout,hosted.draft.base);recovery.close()}
   catch(e){
    error.textContent=e.message+' Скачайте JSON до выхода или начала новых правок.';
    error.hidden=false;status(e.message);
    resume.classList.remove('primary-action');download.classList.add('primary-action');download.focus();
   }
  },'primary-action');
  buttons.append(resume,download);
  recovery.append(dom('p','Версия '+(hosted.draft.base?.rev??'—')+' · на сервере '+committed.rev),error,buttons);
 }
}else window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
