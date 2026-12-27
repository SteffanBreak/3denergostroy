const confirmBox=dom('dialog'),question=dom('p');root.append(confirmBox);
const accept=action('Подтвердить',()=>{}),decline=action('Отмена',()=>confirmBox.close());
const confirmTitle=dom('h3'),confirmActions=dom('div',null,'editor-buttons');
confirmTitle.id='atlas-confirm-title';confirmTitle.hidden=true;
confirmBox.append(question,decline,accept);
question.id='atlas-confirm-message';confirmBox.setAttribute('aria-labelledby',question.id);
confirmBox.querySelector('button').autofocus=true;
let cursor=-1;
function startSuggestions(){
 cursor=-1;suggestions.replaceChildren();suggestions.scrollTop=0;query.removeAttribute('aria-activedescendant');suggestions.hidden=false;
}
function resultOption(group,button){
 button.id='atlas-result-'+suggestions.childElementCount+'-'+group.childElementCount;
 button.setAttribute('role','option');button.setAttribute('aria-selected','false');button.tabIndex=-1;group.append(button);
}
function suggestCategories(){
 startSuggestions();
 const group=dom('div',null,'result-group search-start'),name=routing?'Выбрать точку':'Поиск по всем этажам';
 group.setAttribute('role','group');group.setAttribute('aria-label',name);group.append(dom('b',name));suggestions.append(group);
 function offer(key,title,detail,run){
  const button=action('',()=>{suggestions.hidden=true;run()});
  button.append(symbol(key),dom('span',title),dom('small',detail));resultOption(group,button);
 }
 function preset(word){query.value=word;query.focus();query.oninput();query.select()}
 offer('room','Кабинеты','По номеру, названию или отделу',()=>preset('Кабинет'));
 if(!routing){
  offer('people','Сотрудники и места','По имени, добавочному номеру или компьютеру',()=>{query.blur();el('[data-command=people]').click()});
 }
 offer('desk_printer','Принтеры и МФУ','Показать устройства на карте',()=>preset('Принтеры'));
 if(!routing||pickingStart)offer('lift','Лифты','Выбрать этаж',()=>preset('Лифт'));
 offer('facilities','Санузлы','Туалеты и кабины на всех этажах',()=>preset('WC'));
}
function showResults(items,open,q){
 const choosing=routing&&(pickingStart||pickingEnd);
 if(choosing)items=items.filter(({o})=>['room','seat','printer'].includes(o.kind)||(pickingStart&&o.kind==='lift'));
 const phone=phoneMatcher(q);
 startSuggestions();
 const groups=new Map();
 for(const r of items){
  const group=r.otherPrinter?'Другие принтеры':r.print?'Принтеры и МФУ':r.o.kind==='lift'?'Лифты':r.o.kind==='stock'?'Склад':r.port?'Порты':r.pc?'Компьютеры':r.d?'Оборудование':r.o.kind==='room'?'Кабинеты':isStand(r.o)?'Тумбы':r.o.kind==='seat'?'Рабочие места':'Объекты';
  if(!groups.has(group))groups.set(group,[]);groups.get(group).push(r);
 }
 if(!items.length){
  const empty=dom('p',choosing?'Совпадений нет. Для маршрута найдите кабинет, сотрудника, место или принтер.':'Совпадений нет. Попробуйте часть фамилии, номер кабинета или имя ПК.');
  empty.setAttribute('role','status');suggestions.append(empty);
 }
 for(const [name,rows] of groups){
  if(name==='Кабинеты'){
   const number=q.replace(/^(?:каб(?:инет)?\.?|помещение)\s*/,'');
   const direct=r=>normalizeSearch(r.o.label).startsWith(number);
   rows.sort((a,b)=>Number(direct(b))-Number(direct(a))||a.o.label.localeCompare(b.o.label,'ru',{numeric:true}));
  }
  const group=dom('div',null,'result-group'),heading=dom('b',name+' · '+rows.length);
  group.setAttribute('role','group');group.setAttribute('aria-label',name);group.append(heading);
  suggestions.append(group);
  for(const row of rows){
   const {o,d,pc,port}=row,b=action('',()=>{suggestions.hidden=true;open(row);query.blur();focusMapResult()});
   const room=o.kind==='room'?o:locationRoom(o),p=o.profile;
   const title=port?[port.switchName,port.switchPort,port.label].filter(Boolean).join(' · '):
    d?deviceTitle(o,d):pc?.name||(o.kind==='lift'?'Лифт':o.kind==='room'?roomTitle(o):movableOutlet(o)?outletTitle(o):p?.employee||objectTitle(o)||o.label);
   const details=[o.floor&&o.floor+' этаж',o!==room&&room&&(row.print?roomTitle(room):roomLabel(room)),room&&roomDepartment(room),
    o.kind==='stock'?'Склад':!['room','lift'].includes(o.kind)&&(movableOutlet(o)?outletTitle(o):objectTitle(o)),row.nearby&&('рядом '+o.nearbyTag+' без значка'),p?.employee,d?.number,d?.asset,d?.ip];
   // Show why a device or port matched, even when its name doesn't contain the query.
   const fields=port?[[port.panel,port.patch].filter(Boolean).join(' '),port.vlan&&'VLAN '+port.vlan]:d?searchValues(d):
    p?searchValues(p):[o.asset,o.serial,o.model,o.ip,o.mac];
   const match=fields.find(v=>normalizeSearch(v).includes(q))||(!d&&phone(p?.extensionNumber)&&p.extensionNumber);
   if(match)details.unshift(match);
   const sub=[...new Set(details.filter(v=>v&&v!==title))].join(' · ');
   for(const [tag,text] of [['span',title],['small',sub]])if(text){
    const line=dom(tag),i=text.toLowerCase().replace(/ё/g,'е').indexOf(q);
    if(i<0)line.textContent=text;else line.append(text.slice(0,i),dom('mark',text.slice(i,i+q.length)),text.slice(i+q.length));
    b.append(line);
   }
   if(o.kind==='room')b.dataset.room=o.label;
   if(movableOutlet(o))b.dataset.outlet=o.id;
   resultOption(group,b);
  }
 }
}
query.oninput=()=>{clearSearch.hidden=!query.value;suggestions.hidden=true;if(query.value.trim())suggestObjects(query.value)};
function showSearch(){
 if(!suggestions.hidden)return;
 if(query.value.trim())query.oninput();else suggestCategories();
}
query.onfocus=showSearch;query.onclick=showSearch;
function highlightResult(buttons,index){
 cursor=index;query.setAttribute('aria-activedescendant',buttons[index].id);
 buttons.forEach((b,i)=>b.setAttribute('aria-selected',String(i===index)));
 buttons[index].scrollIntoView({block:'nearest'});
}
function submitSearch(e){
 e.preventDefault();query.focus();
 showSearch();
 const buttons=suggestions.querySelectorAll('button');
 if(suggestions.hidden||!buttons.length||(!query.value.trim()&&cursor<0))return;
 // A number can describe multiple rooms, outlets or switch assignments.
 const first=buttons[0].dataset,next=buttons[1]?.dataset;
 if(cursor<0&&((first.room&&first.room===next?.room)||(first.outlet&&next?.outlet))){highlightResult(buttons,0);return}
 buttons[Math.max(0,cursor)].click();
}
const searchButton=spotlight.querySelector('button');searchButton.type='button';searchButton.onclick=submitSearch;
spotlight.onsubmit=submitSearch;
spotlight.onkeydown=e=>{
 if(e.target!==query||e.isComposing)return;
 if(suggestions.hidden&&['ArrowUp','ArrowDown'].includes(e.key))showSearch();
 const buttons=suggestions.querySelectorAll('button');
 if(!suggestions.hidden&&buttons.length&&['ArrowUp','ArrowDown'].includes(e.key)){
  e.preventDefault();
  const delta=e.key==='ArrowDown'?1:-1;
  highlightResult(buttons,cursor<0?(delta>0?0:buttons.length-1):(cursor+delta+buttons.length)%buttons.length);
 }else if(e.key==='Enter')submitSearch(e);
};
document.addEventListener('keydown',e=>{
 const dialog=e.target.closest?.('dialog');
 if(dialog){
  if((e.ctrlKey||e.metaKey)&&e.code==='KeyS'){
   e.preventDefault();if(e.repeat)return;
   if(dialog.applyDraft){dialog.applyDraft();return}
   let note=dialog.querySelector('.save-guidance');
   if(!note){note=dom('p','','save-guidance');note.setAttribute('role','status');const top=dialog.querySelector('.atlas-top');if(top)top.after(note);else dialog.prepend(note)}
   note.textContent=editing?'Завершите действие в этом окне, затем сохраните карту.':'Для сохранения изменений откройте режим редактирования.';
   note.scrollIntoView({block:'nearest'});
  }
  return;
 }
 if(e.key==='Escape'&&!appearancePanel.hidden){e.preventDefault();appearanceToggle.click();appearanceToggle.focus();return}
 if(e.key==='Escape'&&el('.profile-menu:not([hidden])')){e.preventDefault();closeProfile(true);return}
 if(e.key==='Escape'&&!cameraList.hidden){e.preventDefault();showCamera(false);cameraMore.focus();return}
 if(e.key==='Escape'&&!suggestions.hidden){e.preventDefault();suggestions.hidden=true;query.focus();suggestions.hidden=true;return}
 if(e.key==='Escape'&&routing){e.preventDefault();routeToggle.click();routeToggle.focus();return}
 if(e.key==='Escape'&&smallScreen.matches&&!root.classList.contains('compact')){e.preventDefault();compact();navToggle.focus();return}
 if(e.key==='Escape'&&placingPrinter&&!e.defaultPrevented&&!root.querySelector('dialog[open]')){e.preventDefault();cancelPlacement();return}
 const field=e.target.closest?.('input,textarea,select,[contenteditable=true]');
 if(editing&&(e.ctrlKey||e.metaKey)&&e.code==='KeyS'&&!root.querySelector('dialog[open]')){
  e.preventDefault();if(!e.repeat){document.activeElement?.blur();el('[data-edit=commit]').click()}return;
 }
 if(e.key==='Escape'&&!e.defaultPrevented&&!field&&!root.querySelector('dialog[open]')&&suggestions.hidden&&appearancePanel.hidden&&(el('.profile-menu')?.hidden??true)&&visitIndex){e.preventDefault();goBack();return}
 if(editing&&!field&&!confirmBox.open&&(e.ctrlKey||e.metaKey)){
  const key=e.code==='KeyZ'?'z':e.code==='KeyY'?'y':e.key.toLowerCase();
  if(key==='z'){e.preventDefault();e.shiftKey?redoEdit():undoEdit();return}
  if(key==='y'){e.preventDefault();redoEdit();return}
 }
 if(editing&&editLevel==="full"&&!field&&!confirmBox.open&&!e.defaultPrevented&&!e.repeat&&
   !e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&(e.key==='Delete'||e.key==='Backspace')&&
   (e.target===canvas||e.target===document.body||e.target===document)){
  const selected=selectedObject();
  if(selected&&(selected.kind==='seat'||selected.kind==='printer'||selected.kind==='furniture'||movableOutlet(selected))){e.preventDefault();el('[data-edit=delete]').click();return}
 }
 if((e.ctrlKey||e.metaKey)&&e.code==='KeyK'){e.preventDefault();query.focus();query.select();showSearch()}
});
for(const type of ['click','input','change'])document.addEventListener(type,e=>{
 if(!editing||restoringEditState||!root.contains(e.target))return;
 if(e.target.closest('[data-edit=undo],[data-edit=redo]'))return;
 if(type==='click'&&!e.target.closest('button,input,select,textarea,[role=button]'))return;
 const field=type!=='click'&&e.target.type==='text'&&e.target.closest('.inspector')?e.target:null;
 const equipment=field?.closest('[data-equipment-card]');
 if(equipment)selectedUnit=Number(equipment.dataset.equipmentCard);
 beginEditAction(field);
 setTimeout(finishEditAction,0);
},true);
document.addEventListener('focusout',e=>typingHistory.delete(e.target),true);
document.addEventListener('pointerdown',e=>{if(editing&&(e.target===canvas||e.target.closest?.('.device-layout button')))beginEditAction()},true);
for(const type of ['pointerup','pointercancel'])document.addEventListener(type,e=>{
 if(editing&&(e.target===canvas||e.target.closest?.('.device-layout button')))setTimeout(finishEditAction,0);
},true);
document.addEventListener('pointerdown',e=>{
 if(!spotlight.contains(e.target))suggestions.hidden=true;
 if(smallScreen.matches&&!root.classList.contains('compact')&&!nav.contains(e.target)&&!e.target.closest?.('dialog'))compact();
 if(!appearancePanel.hidden&&!appearancePanel.contains(e.target)&&!appearanceToggle.contains(e.target))appearanceToggle.click();
});
const tip=dom('span',null,'tip');tip.hidden=true;stage.append(tip);
let hovered=null,hoverFloor=null,hoverPrinter=null;
function hoverRoom(hit,x,y){
 const o=!placingPrinter&&(sceneLabels||hit?.o?.kind==='room')?hit?.o:null;
 const floor=hit?.floor,printer=hit?.printer?.id;
 canvas.classList.toggle('over',!!hit);
 if(hovered!==o||hoverFloor!==floor||hoverPrinter!==printer){
  hovered=o;hoverFloor=floor;hoverPrinter=printer;draw();
  tip.hidden=!o;
  if(o){
   tip.textContent=printer?(isStand(o)?'Принтер на тумбе ':'Принтер на столе ')+o.id:
     o.kind==='room'?roomTitle(o):o.kind==='lift'?'Лифт':objectTitle(o);
   tip.style.maxWidth=canvas.clientWidth-8+'px';tip.style.overflowWrap='anywhere';
  }
 }
 if(!o)return;
 const w=tip.offsetWidth,h=tip.offsetHeight;
 tip.style.left=clamp(x+12,2,canvas.clientWidth-w-2)+'px';
 tip.style.top=clamp(y>h+24?y-h-24:y+24,2,canvas.clientHeight-h-2)+'px';
}
canvas.addEventListener('pointerleave',()=>hoverRoom(null));
canvas.addEventListener('pointerdown',()=>hoverRoom(null));
canvas.addEventListener('wheel',()=>hoverRoom(null),{passive:true});
