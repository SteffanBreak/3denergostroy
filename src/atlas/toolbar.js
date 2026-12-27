// Local SVG symbols keep the exported map self-contained.
const paths={
 undo:'M8 5 3 10l5 5M4 10h10a6 6 0 0 1 0 12',redo:'M16 5l5 5-5 5M20 10H10a6 6 0 0 0 0 12',
 save:'M4 3h13l4 4v14H4zM8 3v6h8V3M8 21v-7h9v7',
 trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
 more:'M4 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M11 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M18 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0',back:'M20 12H4m7-7-7 7 7 7',
 building:'M4 21V4l10-2v19M14 9h6v12M2 21h20M8 7h2M8 11h2M8 15h2',
 route:'M7 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M22 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M7 6h10a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h10',
 cube:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10',
 floor:'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
 desk_monitor:'M2 4h20v13H2zM12 17v4m-5 0h10',desk_keyboard:'M2 6h20v12H2zM5 10h1m3 0h1m3 0h1m3 0h1M6 14h12',
 desk_mouse:'M6 10a6 6 0 0 1 12 0v5a6 6 0 0 1-12 0zM12 4v6',desk_phone:'M3 5q-1 9 10 15l4 1 4-4-5-3-3 2q-4-2-6-6l2-2-3-5z',
 desk_mobile:'M7 2h10q1 0 1 1v18q0 1-1 1H7q-1 0-1-1V3q0-1 1-1zM10 19h4',desk_laptop:'M4 4h16v12H4zM4 16l-3 4h22l-3-4',
 desk_headphones:'M3 15v-3a9 9 0 0 1 18 0v3M3 13h4v8H3zm14 0h4v8h-4z',desk_printer:'M7 9V3h10v6M7 17H3V9h18v8h-4M7 14h10v7H7z',
 room:'M4 21h16M6 21V3h12v18M14 12h1',
 menu:'M3 5h18v14H3zM9 5v14',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0zm-2 5 6 6',
 theme:'M20.7 14a9 9 0 0 1-10.9-11 9.3 9.3 0 1 0 10.9 11Z',
 sun:'M17 12a5 5 0 1 0-10 0 5 5 0 0 0 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4.2 4.2l1.5 1.5m12.6 12.6 1.5 1.5m0-15.6-1.5 1.5M5.7 18.3l-1.5 1.5',
 prefs:'M3 6h4m4 0h10M3 12h11m4 0h3M3 18h4m4 0h10M7 4h4v4H7zM14 10h4v4h-4zM7 16h4v4H7z',
 edit:'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',download:'M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4',
 user:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
 in:'M5 12h14M12 5v14',out:'M5 12h14',left:'M3 5v6h6M3 11a9 9 0 1 1 3 8',
 right:'M21 5v6h-6m6 0a9 9 0 1 0-3 8',reverse:'M3 8h18l-5-5M21 16H3l5 5',
 top:'M3 5h18v14H3zM9 5v14M9 13h12',fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M8 8h8v8H8z',
 facilities:'M8 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0M3 13v-2a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M5 13v8M7 13v8M12 3v18M20 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0M17 9h2l2 8h-6zM18 17v4',
 lift:'M3 2h18v20H3zM8 16V8l-3 3m11-3v8l3-3',reset:'M3 11l9-8 9 8M5 10v11h14V10M10 21v-7h4v7',
 full:'M14 3h7v7M21 3l-8 8M3 14v7h7M3 21l8-8',close:'M6 6l12 12M18 6 6 18'
};
function symbol(key){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 const p=document.createElementNS(svg.namespaceURI,'path');
 for(const [k,v] of Object.entries({d:paths[key],fill:'none',stroke:'currentColor','stroke-width':1.7,'stroke-linecap':'round','stroke-linejoin':'round'}))p.setAttribute(k,v);
 svg.append(p);return svg;
}
function icon(b,key,label,show=false){
 b.title=label;b.setAttribute('aria-label',label);b.replaceChildren(symbol(key));
 if(show)b.append(dom('span',' '+label));else b.classList.add('icon');
 return b;
}
const head=el('.head'),stage=el('.stage'),bar=el('.head .group'),spotlight=el('.field'),query=spotlight.querySelector('input');
routeToggle.prepend(symbol('route'));routeToggle.title='Маршрут между кабинетами, местами и принтерами';
for(const [mode,key,label] of [['model','cube','3D · показать этаж'],['plan','top','Показать чертёж этажа']]){
 const b=el('[data-mode='+mode+']');b.prepend(symbol(key));b.title=label;
}
const brand=dom('span','Энергострой');
brand.append(dom('small','Атлас офиса'));el('h2').lastChild.replaceWith(brand);
head.insertBefore(spotlight,bar);spotlight.prepend(icon(spotlight.querySelector('button'),'search','Найти'));
spotlight.append(dom('kbd',/Mac|iPhone|iPad/.test(navigator.platform)?'⌘ K':'Ctrl K'));query.removeAttribute('list');query.autocomplete='off';
query.placeholder='Кабинет, сотрудник, техника или порт';
query.setAttribute('aria-label',query.placeholder);
const suggestions=dom('div',null,'results');suggestions.hidden=true;spotlight.append(suggestions);
suggestions.id='atlas-results';suggestions.setAttribute('aria-label','Результаты поиска');suggestions.setAttribute('role','listbox');
query.setAttribute('role','combobox');query.setAttribute('aria-autocomplete','list');
query.setAttribute('aria-keyshortcuts','Control+K Meta+K');
query.setAttribute('aria-controls',suggestions.id);query.setAttribute('aria-expanded','false');
const clearSearch=action('×',()=>{query.value='';query.focus();query.oninput()},'clear-search');
clearSearch.hidden=true;clearSearch.title='Очистить поиск';clearSearch.setAttribute('aria-label',clearSearch.title);spotlight.insertBefore(clearSearch,suggestions);
new MutationObserver(()=>{query.setAttribute('aria-expanded',String(!suggestions.hidden));if(suggestions.hidden)query.removeAttribute('aria-activedescendant')}).observe(suggestions,{attributes:true,attributeFilter:['hidden']});
spotlight.addEventListener('focusout',e=>{if(e.relatedTarget&&!spotlight.contains(e.relatedTarget))suggestions.hidden=true});
icon(appearanceToggle,'prefs','Настройки оформления');
icon(el('[data-edit=start]'),'edit','Редактировать',true);
icon(el('[data-edit=download]'),'download','Скачать карту',true);
const themeButton=icon(action('',()=>{themeChoice.value=themeChoice.value==='dark'?'light':'dark';savePreferences()},'theme-toggle'),'theme','Сменить тему');
function syncThemeButton(){
 const dark=themeChoice.value==='dark';
 themeButton.replaceChildren(symbol(dark?'sun':'theme'));
 themeButton.setAttribute('aria-pressed',String(dark));
 themeButton.title=dark?'Включить светлую тему':'Включить тёмную тему';
}
bar.prepend(themeButton);syncThemeButton();
head.append(appearancePanel);
appearanceToggle.setAttribute('aria-controls',appearancePanel.id);
appearanceToggle.setAttribute('aria-expanded','false');
appearancePanel.setAttribute('role','group');appearancePanel.setAttribute('aria-label','Оформление карты');
const appearanceTitle=dom('div',null,'appearance-title');
appearanceTitle.append(dom('strong','Оформление карты'),icon(action('',()=>{appearanceToggle.click();appearanceToggle.focus()}),'close','Закрыть настройки'));
appearancePanel.addEventListener('focusout',e=>{
 if(e.relatedTarget&&!appearancePanel.hidden&&!appearancePanel.contains(e.relatedTarget)&&!appearanceToggle.contains(e.relatedTarget))appearanceToggle.click();
});
let closeProfile=()=>{};
if(hosted){
 const role=hosted.role==='admin'?'Администратор':'Наблюдатель';
 const menu=dom('div',null,'profile-menu');menu.hidden=true;menu.id='atlas-profile';
 const profile=icon(action('',()=>{
   if(!appearancePanel.hidden)appearanceToggle.click();
   menu.hidden=!menu.hidden;profile.setAttribute('aria-expanded',String(!menu.hidden));
 },'profile-toggle'),'user','Профиль');
 profile.title='Профиль · '+role;profile.setAttribute('aria-controls',menu.id);
 profile.setAttribute('aria-expanded','false');
 profile.setAttribute('aria-label','Профиль · '+role);
 menu.append(dom('strong',role),action('Выйти',()=>parent.postMessage({type:'atlas-logout'},hosted.origin)));
 bar.append(profile,menu);
 closeProfile=(focus=false)=>{
  if(menu.hidden)return;
  menu.hidden=true;profile.setAttribute('aria-expanded','false');
  if(focus)profile.focus();
 };
 const outside=e=>{if(!profile.contains(e.target)&&!menu.contains(e.target))closeProfile()};
 document.addEventListener('click',outside);document.addEventListener('focusin',outside);
}
const defaults={chosen:'#007aff',opacity:76,blur:24,size:14,scene:'soft',still:false,simple:false};
const controls={};
for(const [key,label,type,min,max] of [
 ['chosen','Акцент','color'],['opacity','Непрозрачность, %','range',55,100],['blur','Размытие, пикс.','range',0,48],
 ['size','Размер текста, пикс.','range',12,17],['scene','Фон сцены','select'],['still','Отключить анимацию','checkbox'],['simple','Упрощённый режим','checkbox']
]){
 const row=dom('label',label),c=controls[key]=dom(type==='select'?'select':'input');
 if(type==='select')c.append(new Option('Сетка','grid'),new Option('Градиент','soft'),new Option('Однотонный','plain'));
 else c.type=type;
 if(min!=null){c.min=min;c.max=max}
 row.append(c);appearancePanel.append(row);c.oninput=savePreferences;
}
function loadStyle(values){
 for(const [key,c] of Object.entries(controls))c[c.type==='checkbox'?'checked':'value']=values[key]??defaults[key];
 applyStyle();
}
function applyStyle(){
 for(const [key,c] of Object.entries(controls))preferences[key]=c.type==='checkbox'?c.checked:c.value;
 for(const [key,unit] of Object.entries({chosen:'',opacity:'%',blur:'px',size:'px'}))root.style.setProperty('--'+key,preferences[key]+unit);
 root.dataset.scene=preferences.scene;
 for(const key of ['simple','still'])root.classList.toggle(key,preferences[key]);
}
const designs={
 office:{name:'Офис',theme:'light',chosen:'#1758b6',opacity:100,scene:'plain'},
 ios:{name:'iOS 27',theme:'light',chosen:'#007aff',opacity:76,scene:'soft'},
 glass:{name:'Glass Edition',theme:'dark',chosen:'#2dd4bf',opacity:84,scene:'grid'},
 liquid:{name:'Liquid Glass',theme:'dark',chosen:'#2563eb',opacity:76,blur:40,scene:'soft'}
};
const designPicker=dom('fieldset',null,'design-picker');
designPicker.append(dom('legend','Дизайн интерфейса'));
appearancePanel.prepend(appearanceTitle,designPicker);
function selectDesign(key){
 preferences.design=key;root.dataset.skin=key;root.dataset.design=key==='office'?'ios':key;
 for(const button of designPicker.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.style===key));
}
for(const [key,design] of Object.entries(designs)){
 const button=action(design.name,()=>{
   if(key===preferences.design)return;
   const {chosen,opacity,scene,blur}=preferences;
   preferences.styles[preferences.design]={theme:themeChoice.value,chosen,opacity,scene,blur};
   const next=preferences.styles[key]||design;
   selectDesign(key);
   themeChoice.value=next.theme||design.theme;
   loadStyle({...preferences,blur:defaults.blur,...next});savePreferences();
 });
 button.dataset.style=key;designPicker.append(button);
}
preferences.styles=preferences.styles&&typeof preferences.styles==='object'?preferences.styles:{};
const initialDesign=Object.hasOwn(designs,preferences.design)?preferences.design:'office';
selectDesign(initialDesign);loadStyle(initialDesign==='office'?{...designs.office,...preferences}:preferences);
appearancePanel.append(action('Вернуть стандартные настройки',()=>{
 preferences.styles={};selectDesign('office');themeChoice.value='light';firstPerson.checked=false;glowInput.value=swatches[0][1];syncSwatches();loadStyle({...defaults,...designs.office});savePreferences();if(deskVisit)leaveDesk();draw();
}));
const nav=dom('nav',null,'nav'),smallScreen=matchMedia('(max-width:1000px)');
el('.workarea').prepend(nav);stage.append(el('.modes'));const floorButtons=el('.floors');el('.toolbar').remove();
const section=name=>dom('div',name,'nav-title'),navHead=section('');
const compact=()=>root.classList.toggle('compact',smallScreen.matches);
compact();smallScreen.addEventListener('change',compact);
navHead.append(dom('span','Этаж'),icon(action('',()=>root.classList.toggle('compact')),'menu','Свернуть или развернуть навигацию'));
const filter=dom('input'),rooms=dom('div',null,'rooms'),roomHeading=section('Помещения');
const roomCount=dom('span','','room-count'),roomSearch=dom('label',null,'room-filter');
roomCount.setAttribute('role','status');roomHeading.append(roomCount);
filter.type='search';filter.placeholder='Номер или отдел';filter.setAttribute('aria-label','Поиск помещений на всех этажах');
filter.title=filter.getAttribute('aria-label');roomSearch.append(symbol('search'),filter);
rooms.setAttribute('role','group');rooms.setAttribute('aria-label','Список помещений');
const outletLegend=dom('div',null,'outlet-legend');
for(const [symbol,label,color] of [['■','Стена','#14b8a6'],['●','Потолок','#ad83ff'],['◆','Не указано','#899ab0']]){
  const item=dom('span'),key=dom('b',symbol);key.style.color=color;
  item.append(key,' '+label);outletLegend.append(item);
}
el('.layers').append(outletLegend);
const surveyLegend=dom('div',null,'survey-legend');
surveyLegend.hidden=true;
for(const {mark,label,color} of Object.values(surveyPalette)){
  const item=dom('span'),symbol=dom('b',mark);symbol.style.background=color;
  item.append(symbol,label);surveyLegend.append(item);
}
surveyLegend.append(dom('small','На этаже показано, сколько объектов проверено в каждом кабинете. Приблизьте карту, чтобы увидеть отметки мест.'));
el('.layers input[value=surveyProgress]').closest('label').after(surveyLegend);
nav.append(navHead,floorButtons,section('Отображение'),el('.layers'),roomHeading,roomSearch,rooms);
for(const b of nav.querySelectorAll('[data-floor]')){
 const n=Number(b.dataset.floor);icon(b,n?'floor':'building',n?n+' этаж':'Здание целиком',true);
 b.lastChild.textContent=n?String(n):'Все';
 if(n){const t=document.createElementNS('http://www.w3.org/2000/svg','text');t.textContent=n;t.setAttribute('x','12');t.setAttribute('y','17');t.setAttribute('text-anchor','middle');t.setAttribute('fill','currentColor');t.setAttribute('font-size','15');b.firstChild.replaceChildren(t)}
 b.addEventListener('click',()=>{filter.value='';listRooms();if(smallScreen.matches)compact()});
}
// The room list has one Tab stop. Keep native summary buttons for rooms with two zones.
filter.setAttribute('aria-keyshortcuts','ArrowDown ArrowUp');
rooms.setAttribute('aria-description','Стрелки вверх и вниз перемещают по списку, вправо и влево открывают и закрывают группы.');
const expandedRooms=new Set();
let roomListKey,roomFilterActive=false;
function roomChoices(){
 return [...rooms.querySelectorAll('summary,button')].filter(b=>b.tagName==='SUMMARY'||!b.closest('details:not([open])'));
}
function roomTabStop(item){
 const old=rooms.querySelector('[tabindex="0"]');
 if(old)old.tabIndex=-1;
 if(item)item.tabIndex=0;
}
rooms.addEventListener('focusin',e=>{if(e.target.matches('button,summary'))roomTabStop(e.target)});
filter.onkeydown=e=>{
 if(e.isComposing||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||!['ArrowDown','ArrowUp'].includes(e.key))return;
 const row=roomChoices().at(e.key==='ArrowDown'?0:-1);
 if(row){e.preventDefault();row.focus()}
};
rooms.onkeydown=e=>{
 if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
 const row=e.target.closest('button,summary');
 if(!row)return;
 const group=row.closest('details');
 if(group&&(e.key==='ArrowRight'||e.key==='ArrowLeft')){
  e.preventDefault();
  if(e.key==='ArrowLeft'){group.open=false;group.querySelector('summary').focus()}
  else if(!group.open)group.open=true;
  else if(row.tagName==='SUMMARY')group.querySelector('button').focus();
  return;
 }
 const items=roomChoices(),i=items.indexOf(row);
 const next={Home:0,End:items.length-1,ArrowDown:i+1,ArrowUp:i-1}[e.key];
 if(Number.isInteger(next)){e.preventDefault();(next<0?filter:items[next])?.focus()}
};
function listRooms(){
 const key=JSON.stringify(roomSites.map(r=>[checks[r.id]?.hint,checks[r.id]?.department]))+'|'+JSON.stringify([state.floor,state.selection,filter.value]);
 if(key===roomListKey)return;
 roomListKey=key;
 const focused=rooms.contains(document.activeElement)?document.activeElement:null;
 const previous=focused?.dataset.roomKey;
 // Searching expands matching groups temporarily, independently of the browsing state.
 if(!roomFilterActive)for(const group of rooms.querySelectorAll('details')){
  if(group.open)expandedRooms.add(group.dataset.pair);else expandedRooms.delete(group.dataset.pair);
 }
 roomFilterActive=!!filter.value.trim();
 rooms.replaceChildren();
 const across=!!filter.value.trim()||!state.floor;
 const items=roomSites.filter(o=>(across||o.floor===state.floor)&&matchesRoom(o,filter.value))
   .sort((a,b)=>a.floor-b.floor||a.label.localeCompare(b.label,'ru',{numeric:true}));
 const requested=floorSearch(filter.value).floor;
 roomCount.textContent=(requested!==null?requested+' этаж · ':across?'Все этажи · ':'')+items.length;
 const target=selectedObject(),here=target?.kind==='room'?target:target&&locationRoom(target);
 for(const o of items){
  const peers=roomSites.filter(r=>r.floor===o.floor&&r.label===o.label);
  let parent=rooms;
  if(peers.length>1){
    const key=o.floor+'-'+o.label;
    parent=rooms.querySelector('[data-pair="'+key+'"]');
    if(!parent){parent=dom('details',null,'room-pair');parent.dataset.pair=key;
      parent.append(dom('summary',(o.label==='323'?'Коридор ':'Кабинет ')+o.label+' · '+peers.length+' зоны'));rooms.append(parent)}
    parent.querySelector('summary').dataset.roomKey='pair-'+key;
    parent.open=roomFilterActive||expandedRooms.has(key)||peers.includes(here);
  }
  const b=icon(action('',()=>{if(smallScreen.matches)compact();showRoomOnMap(o);focusMapResult()}),'room',peers.length>1?roomHint(o):roomTitle(o),true);
  b.dataset.roomKey=o.id;
  const detail=roomDepartment(o);
  if(detail){
    b.lastChild.append(dom('small',detail.replace(/^Отдел кадров, /,'Кадры · ')));b.title+=' · '+detail;b.setAttribute('aria-label',b.title);
  }
  if(o===here)b.setAttribute('aria-current','location');
  b.setAttribute('aria-pressed',String(o.id===state.selection));parent.append(b);
 }
 if(!items.length)rooms.append(dom('span','Помещений не найдено'),action('Сбросить поиск',()=>{filter.value='';filter.oninput();filter.focus()}));
 const active=rooms.querySelector('[aria-current]');
 for(const row of rooms.querySelectorAll('summary,button'))row.tabIndex=-1;
 const choices=roomChoices(),stop=choices.find(r=>r.dataset.roomKey===previous)||active||choices[0];
 roomTabStop(stop);
 if(focused)stop?.focus();
 if(!focused&&active&&!filter.value&&rooms.scrollHeight>rooms.clientHeight){
  const outer=rooms.getBoundingClientRect(),row=active.getBoundingClientRect();
  if(row.top<outer.top||row.bottom>outer.bottom)rooms.scrollTop+=row.top-outer.top-(outer.height-row.height)/2;
 }
}
filter.oninput=()=>{listRooms();rooms.scrollTop=0};
// Keep one floor selector. On phones the closed drawer lends it to the map.
const quick=dom('div',null,'quick'),footer=dom('div',null,'map-footer');
floorButtons.setAttribute('role','group');
floorButtons.onkeydown=e=>{
 const buttons=[...floorButtons.children],i=buttons.indexOf(e.target);
 if(i<0||e.altKey||e.ctrlKey||e.metaKey)return;
 const next={Home:0,End:buttons.length-1,ArrowLeft:i-1,ArrowUp:i-1,ArrowRight:i+1,ArrowDown:i+1}[e.key];
 if(Number.isInteger(next)){e.preventDefault();buttons[(next+buttons.length)%buttons.length].focus()}
};
el('.bottom').before(footer);footer.append(el('.bottom'),quick,el('.route-bar'));
el('.bottom').prepend(el('.caption'));
const dock=el('.tools');
for(const [key,title] of Object.entries({in:'Приблизить',out:'Отдалить',left:'Повернуть влево',right:'Повернуть вправо',reverse:'Вид с другой стороны',top:'Вид сверху',fit:'Вписать в экран',lift:'Перейти к лифту',reset:'Сбросить камеру',full:'Полноэкранный режим'})){
 let b=el('[data-tool='+key+']');
 if(key==='reset')b=action('',()=>{beginMove();leaveDesk(false);state.angle=state.mode==='survey'?photoZones.get(state.zone).angle:state.mode==='room'?-1.94:-.25;state.elevation=.69;state.overhead=false;recenter();update();save()});
 if(key==='full')b=action('',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await root.requestFullscreen()}catch{status('Браузер не разрешил полноэкранный режим.')}});
  dock.append(icon(b,key,title));
  if(key==='top'){b.classList.remove('icon');b.append(dom('span','Сверху'));b.title='Вид сверху / вернуться к объёмному виду'}
  if(['left','right','reverse','reset','lift','full'].includes(key)){
   b.classList.remove('icon');b.classList.add('camera-extra');b.append(dom('span',title));
  }
 }
const cameraList=dom('div',null,'camera-list');cameraList.id='atlas-camera';cameraList.hidden=true;
cameraList.setAttribute('role','group');cameraList.setAttribute('aria-label','Настройки вида');
const cameraMore=action('Вид',()=>showCamera(cameraList.hidden),'camera-more');
cameraMore.title='Надписи, повороты, лифт и полный экран';
cameraMore.setAttribute('aria-controls',cameraList.id);cameraMore.setAttribute('aria-expanded','false');
cameraList.append(cleanButton,...dock.querySelectorAll('.camera-extra'));dock.append(cameraMore,cameraList);
function fitCameraList(){
 if(cameraList.hidden)return;
 const room=dock.getBoundingClientRect().top-stage.getBoundingClientRect().top-8;
 cameraList.style.maxHeight=Math.max(60,room)+'px';
}
new ResizeObserver(fitCameraList).observe(stage);
function showCamera(open){
 cameraList.hidden=!open;dock.classList.toggle('more-camera',open);
 cameraMore.setAttribute('aria-expanded',String(open));
 if(open){fitCameraList();cameraList.scrollTop=0}
}
document.addEventListener('pointerdown',e=>{if(!cameraList.hidden&&!dock.contains(e.target))showCamera(false)});
dock.addEventListener('focusout',e=>{if(e.relatedTarget&&!dock.contains(e.relatedTarget))showCamera(false)});
const reopen=icon(action('',toggleMapCard),'menu','Карточка',true);
reopen.classList.add('details-toggle');reopen.hidden=true;stage.append(reopen);
for(const panel of root.querySelectorAll('.head,.nav,.inspector,.modes,.tools,.quick,.caption,.hint,.route-bar,.edit-actions,.survey-note,.status,.details-toggle,.desk-return'))panel.classList.add('macos-glass');
function syncPanelFocus(){
 // The header and save controls stay available above either overlay.
 const covered=phoneScreen.matches&&!el('.inspector').hidden&&!root.classList.contains('folded');
 const drawer=smallScreen.matches&&!root.classList.contains('compact');
 nav.inert=covered;el('.scene-column').inert=covered||drawer;
}
function focusMapResult(){
 // A search or explicit selection can open a modal, a folded card, or a visible inspector.
 if(routing||deskVisit||root.querySelector('dialog[open]'))return;
 if(!reopen.hidden){reopen.focus({preventScroll:true});return}
 const target=el('.inspector:not([hidden]) .port-focus')||el('.inspector:not([hidden]) .panelhead h3');
 if(target){target.tabIndex=-1;target.focus({preventScroll:true})}
}
function foldPanel(){root.classList.add('folded');reopen.hidden=false;syncPanelFocus()}
function toggleMapCard(){
 // Pan is measured in screen pixels. Keep the point under the centre fixed
 // when the card changes the drawing area, including after a manual orbit.
 const k=camera().k,folded=root.classList.toggle('folded');
 reopen.hidden=!folded;syncPanelFocus();
 if(!deskVisit&&!routing&&k>0){
  const scale=camera().k/k;
  state.panX*=scale;state.panY*=scale;draw();
 }
 if(folded)reopen.focus({preventScroll:true});else{revealJack();focusMapResult()}
}
function roomInfo(panel,o){
 const objects=[...seats(),...floorPrinters()].filter(s=>locationRoom(s)===o);
 const desks=objects.filter(s=>s.kind==='seat'&&!isStand(s)),stands=objects.filter(isStand);
 const pcs=hosts.filter(h=>hostRoom(h)===o);
 const facts=dom('dl',null,'seat-summary room-facts');
 const add=(label,value)=>{if(value)facts.append(dom('dt',label),dom('dd',value))};
 add('Этаж',String(o.floor));add('Название',roomDepartment(o));
 add('Сотрудники',[...new Set(desks.map(s=>s.profile.employee).filter(Boolean))].join(', '));
 add(o.floor===4?'Места в учёте':'Места',String(desks.length));
 if(stands.length)add('Тумбы',String(stands.length));
 add('ПК',[...new Set([...pcs.map(p=>p.name),...desks.flatMap(s=>[s.profile.computerNumber,...s.profile.devices.filter(isComputer).map(d=>d.number)])].filter(Boolean))].join(', '));
 const drawn=drawnDeskCount(o);
 if(drawn)add('Столы по чертежу',String(drawn));
 panel.append(facts);
 if(o.sign)panel.append(dom('p','На плане кабинет '+o.label+'. На двери рядом с 510 видна табличка '+o.sign+'. Для учёта сохранён номер с чертежа.','panelnote'));
 if(o.id==='3-r24')panel.append(dom('p','Вход в эту часть 313-го не обозначен на исходном чертеже. Нужна сверка на месте.','room-caution'));
 const actions=dom('div',null,'room-actions');
 if(!editing){
  if(o.id!=='3-r24'){
   const journey=dom('div',null,'room-actions room-journey');
   const label=dom('strong','Маршрут');
   label.prepend(symbol('route'));label.append(dom('span','Бета','walk-beta'));
   const from=action('От лифта',()=>fromLift(o),'room-primary');
   const onward=action('Отсюда',()=>{
    routeMode(true);clearMapSelection();showLeg(o.floor);setEndpoint(o,true);
   });
   from.title='Проложить маршрут от лифта до этого помещения';
   onward.title='Начать маршрут из этого помещения';
   for(const b of [from,onward])b.setAttribute('aria-label',b.textContent+' · '+b.title);
   journey.append(label,from,onward);panel.append(journey);
  }
 }else{
  const add=action('Место в этом кабинете',newWorkplace,'room-primary');
  add.prepend(symbol('in'));add.title='Добавить рабочее место в этот кабинет';actions.append(add);
 }
 if(state.mode==='model'||state.mode==='plan'){
  if(zoneFor(o)||belongsToSurvey(o)){
   const detail=action('Подробная модель',()=>showDetailedRoom(o));
   detail.prepend(symbol('cube'));actions.append(detail);
  }
  const all=action('Весь этаж',()=>changeFloor(o.floor));all.prepend(symbol('fit'));actions.append(all);
 }else actions.append(action('Показать на этаже',()=>showRoomOnMap(o)));
 panel.append(actions);
 roomCheck(panel,o);
 if(!objects.length)return;
 const list=dom('div',null,'room-objects');
 list.append(dom('h4','В помещении'));
 for(const s of objects.sort((a,b)=>Number(isStand(a))-Number(isStand(b))||a.id.localeCompare(b.id,'ru',{numeric:true}))){
  const row=action('',()=>choose(s,true)),p=s.profile;
  const title=dom('span',p?.employee||objectTitle(s));
  const names=p?.devices.map(d=>deviceTitle(s,d)).join(' · ');
  const info=[p?.employee&&objectTitle(s),names].filter(Boolean).join(' · ');
  row.append(symbol(s.kind==='printer'||isStand(s)?'desk_printer':'desk_monitor'),title);
  if(info)title.append(dom('small',info));
  list.append(row);
 }
 panel.append(list);
}
function computerInfo(panel,o){
 const pc=foundPC||hosts.find(h=>h.seat===o.id);
 const d=o.profile?.devices.find(d=>d.id===selectedUnit&&['tower','laptop'].includes(d.type));
 if(!pc&&!d&&!o.profile?.computerNumber)return;
 const facts=dom('dl',null,'seat-summary');
 for(const [label,value] of [['Компьютер',d?.name||pc?.name||d?.number||o.profile?.computerNumber],['Пользователь',o.profile?.employee],['Кабинет',roomLabel(o.kind==='room'?o:locationRoom(o))],['Инв. номер',d?.asset],['Серийный №',d?.serial],['ОС',pc?.os],['Статус оборудования',null],['Учётная запись',pc?.status==='ok'?(pc.enabled?'Включена':'Отключена'):null]])facts.append(dom('dt',label),dom('dd',value||'Не указано'));
 panel.append(facts);
}
