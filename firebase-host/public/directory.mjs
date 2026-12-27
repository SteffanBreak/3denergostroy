// The only projection accepted by the employee client. Never spread source objects.
export function directoryData(input){
 const number=n=>{if(!Number.isFinite(n))throw Error('Ошибка координат схемы');return Math.round(n*100)/100};
 const xy=([x,y])=>[number(x),number(y)];
 const label=s=>typeof s==='string'?s.trim().slice(0,90):'';
 return input.map(f=>({
  floor:number(f.floor),outline:f.outline.map(xy),lift:xy(f.lift),
  via:(f.via||[]).map(xy),
  links:(f.links||[]).filter(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(i=>Number.isSafeInteger(i)&&i>=0)).map(([i,j])=>[i,j]),
  walls:f.walls.map(([a,b,c,d])=>[...xy([a,b]),...xy([c,d])]),
  places:f.places.map((p,index)=>({
   // Before explicit IDs, the export listed every room in floor-plan order.
   roomId:typeof p.roomId==='string'&&new RegExp('^'+f.floor+'-r[0-9]+$').test(p.roomId)?p.roomId:
    p.kind==='room'?f.floor+'-r'+f.places.slice(0,index).filter(x=>x.kind==='room').length:'',
   hint:label(p.hint),
   ...(typeof p.sign==='string'&&/^\d{3}$/.test(p.sign)&&p.sign!==p.room?{sign:p.sign}:{}),
   kind:['person','printer','room'].includes(p.kind)?p.kind:'room',
   ...(p.kind==='printer'&&['Принтер','МФУ'].includes(p.printerKind)?{printerKind:p.printerKind}:{}),
   title:label(p.title),room:label(p.room),department:label(p.department),
   phone:p.kind==='person'&&/^\d{2,8}$/.test(p.phone)?String(p.phone):'',
   point:xy(p.point),path:p.path.map(xy),toRoom:p.toRoom===true
  }))
 }));
}
// Older publications only have paths to the lift. Shared vertices still
// allow turns, but never draw a shortcut across an unverified wall.
function between(f,a,b){
 if(!a.length||!b.length)return [];
 const nodes=new Map();
 function node(p){
  const k=p.join();
  if(!nodes.has(k))nodes.set(k,{p,edges:new Set(),distance:Infinity});
  return nodes.get(k);
 }
 function link(u,v){if(u&&v){u.edges.add(v);v.edges.add(u)}}
 for(const place of f.places){
  let prev;
  for(const p of place.path){const v=node(p);link(prev,v);prev=v}
 }
 // Optional room-to-room turns follow the original lift-path vertices.
 for(const p of f.via||[])node(p);
 const points=[...nodes.values()];
 for(const [i,j] of f.links)link(points[i],points[j]);
 const start=node(a.at(-1)),goal=node(b.at(-1)),pending=new Set(points);
 start.distance=0;
 while(pending.size){
  let u;
  for(const v of pending)if(!u||v.distance<u.distance)u=v;
  if(!Number.isFinite(u.distance))break;
  if(u===goal){const path=[];for(let v=u;v;v=v.prev)path.push(v.p);return path.reverse()}
  pending.delete(u);
  for(const v of u.edges){
   const d=u.distance+Math.hypot(u.p[0]-v.p[0],u.p[1]-v.p[1]);
   if(d<v.distance){v.distance=d;v.prev=u}
  }
 }
 return [];
}
export function showDirectory(root,input,stamp,options={}){
 let floors;
 try{
  floors=directoryData(input);
  const ids=floors.flatMap(f=>f.places.filter(p=>p.kind==='room').map(p=>p.roomId));
  if(!floors.some(f=>f.places.length)||floors.some(f=>f.outline.length<3)||
     new Set(floors.map(f=>f.floor)).size!==floors.length||new Set(ids).size!==ids.length)throw Error();
 }catch{throw Error('Не удалось открыть справочник. Попросите ИТ проверить публикацию.')}
 const make=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e};
 const button=(t,fn)=>{const b=make('button',t);b.onclick=fn;return b};
 const svg=(t,attrs)=>{const n=document.createElementNS('http://www.w3.org/2000/svg',t);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n};
 const kinds={room:'Кабинеты',person:'Коллеги',printer:'Принтеры'};
 const all=floors.flatMap(f=>f.places.map(p=>({...p,f})));
 for(const p of all){
  const rooms=all.filter(r=>r.f===p.f&&r.kind==='room'&&r.room===p.room);
  if(!p.roomId&&rooms.length===1)p.roomId=rooms[0].roomId;
  if(rooms.length>1&&!p.hint&&p.roomId){
   const i=rooms.findIndex(r=>r.roomId===p.roomId);
   if(i>=0)p.hint=({'3-r17':'У стеклянной перегородки','3-r24':'Угловая часть'})[p.roomId]||'Зона '+(i+1);
  }
 }
 const available=Object.entries(kinds).filter(([k])=>all.some(p=>p.kind===k));
 const roomURL=p=>options.origin&&p.roomId?options.origin+'/#room='+encodeURIComponent(p.roomId):'';
 const norm=s=>s.trim().toLocaleLowerCase('ru').replaceAll('ё','е')
  .replace(/(^|\s)каб(?:инет)?\.?\s*№?\s*(?=\d)/g,'$1кабинет ')
  .replace(/№\s*(?=\d)/g,' ').replace(/(\d)\s*\/\s*(?=\d)/g,'$1 ').replace(/\s+/g,' ').trim();
 // Following a route on another floor must not change the search filter.
 let floor=floors[0],selected=null,category='',limit=null,scale=1,center=null,startFloor=null,origin=null,routing=false;
 let feedback=null;
 const sidebar=make('aside'),map=make('section',null,'way-map'),search=make('input'),tabs=make('div',null,'way-kinds'),levels=make('div',null,'way-levels');
 const list=make('div',null,'way-list'),count=make('small'),info=make('div',null,'way-info'),controls=make('div',null,'way-buttons');
 const drawing=svg('svg',{role:'group',tabindex:0,'aria-label':'Схема этажа. Стрелки перемещают увеличенную схему. Все объекты доступны в списке.'});
 const heading=make('div',null,'way-heading'),field=make('div',null,'way-search');
 const showMap=button('Схема',()=>{
  root.classList.add('has-place');render();focusCard();
 });
 showMap.className='way-show-map';heading.append(make('h2','Найти в офисе'),showMap);
 search.type='search';search.placeholder='Кабинет, отдел, имя, телефон';
 search.enterKeyHint='search';search.setAttribute('aria-keyshortcuts','Control+K Meta+K');
 for(const [el,label] of [[levels,'Фильтр по этажу'],[tabs,'Что искать'],[list,'Результаты поиска. Для выбора используйте стрелки вверх и вниз.'],[controls,'Масштаб схемы']]){
  el.setAttribute('role','group');el.setAttribute('aria-label',label);
 }
 count.setAttribute('role','status');info.setAttribute('role','region');
 if(!all.some(p=>p.kind==='person'))search.placeholder=all.some(p=>p.kind==='printer')?'Кабинет, ориентир или принтер':'Номер кабинета или ориентир';
 search.setAttribute('aria-label',search.placeholder);
 field.append(search);count.className='way-count';
 sidebar.append(heading,field,levels,tabs,count,list,make('small',stamp,'way-stamp'));
 tabs.hidden=available.length<2;
 map.append(info,drawing,controls);root.replaceChildren(sidebar,map);root.classList.add('directory');
 // A QR near a lift suggests a start. It never determines the destination filter.
 const lifts=floors.filter(f=>[3,4,5].includes(f.floor));
 const resume=options.resume;
 const suggested=!options.room&&lifts.find(f=>String(f.floor)===(resume?resume.lift:options.lift));
 let lift=null,prompt=null;
 function forgetLift(){
  lift=null;prompt?.panel.remove();prompt=null;search.removeAttribute('aria-description');
 }
 function setLift(n){
  lift=n;prompt.picker.value=String(n);
  search.setAttribute('aria-description','Маршрут от лифта на '+n+'-м этаже.');
 }
 if(suggested){
  const panel=make('div',null,'way-lift'),label=make('span','Вы у лифта?'),picker=make('select');
  floor=suggested;
  panel.setAttribute('role','group');panel.setAttribute('aria-label','Точка отправления');
  picker.setAttribute('aria-label','Этаж лифта');
  for(const f of lifts)picker.add(new Option(f.floor+' этаж',f.floor));
  picker.value=String(suggested.floor);
  function updateStart(){
   if(selected&&routing){
    startFloor=lift;origin=null;floor=selected.f;scale=1;center=null;render(true);
   }else if(!selected&&!limit&&!search.value){
    floor=prompt?lifts.find(f=>String(f.floor)===picker.value):floors[0];
    scale=1;center=null;render();
   }
  }
  function confirmLift(){
   panel.classList.add('is-set');label.textContent='От лифта';accept.remove();cancel.textContent='Сбросить';
   setLift(Number(picker.value));
  }
  const accept=button('Да, к поиску',()=>{confirmLift();updateStart();search.focus()});
  const cancel=button('Пропустить',()=>{
   forgetLift();updateStart();search.focus();
  });
  function describe(){accept.setAttribute('aria-label','Да, к поиску от лифта на '+picker.value+'-м этаже')}
  picker.onchange=()=>{
   if(lift)setLift(Number(picker.value));
   else describe();
   updateStart();
  };
  describe();
  panel.append(label,picker,accept,cancel);field.before(panel);
  prompt={panel,picker,accept,cancel};
  if(resume?.confirmed)confirmLift();
 }
 function focusCard(){
  info.scrollTop=0;info.tabIndex=-1;info.focus({preventScroll:true});
  // A QR link or pin can select a result far below the first visible row.
  const active=list.querySelector('[aria-pressed=true]');
  if(!active||!list.clientHeight)return;
  const row=active.getBoundingClientRect(),bounds=list.getBoundingClientRect();
  if(row.top<bounds.top||row.bottom>bounds.bottom)list.scrollTop+=row.top-bounds.top-Math.max(0,(bounds.height-row.height)/2);
 }
 // After rotation, keep keyboard focus on the equivalent visible control.
 function transferFocus({target,relatedTarget}){
  if(relatedTarget||!target.isConnected||target.getClientRects().length)return;
  const panel=sidebar.contains(target)?map:sidebar;
  if(!panel.offsetWidth)return;
  let next=panel===sidebar?showMap:target===showMap?drawing:info;
  if(target.closest('.way-map-levels,.way-levels')){
   const group=panel.querySelector('.way-map-levels,.way-levels');
   if(group?.offsetWidth)next=[...group.children].find(b=>b.textContent===target.textContent)||next;
  }
  next.focus({preventScroll:true});
 }
 sidebar.addEventListener('focusout',transferFocus);map.addEventListener('focusout',transferFocus);
 function select(p,focus=false){
  const refine=routing&&(selected===p||
   selected?.kind==='room'&&p.kind!=='room'&&p.roomId===selected.roomId&&p.f===selected.f);
  if(selected!==p)feedback=null;
  if(prompt&&!lift)forgetLift();
  if(lift||refine)focus=false;
  // Keep the current leg on a repeated tap or a more specific destination in this room.
  if(!refine){floor=p.f;origin=null;startFloor=lift}
  selected=p;scale=focus?3:1;center=focus?p.point:null;routing=!focus;
  root.classList.add('has-place');render(!focus);
  root.scrollTop=0;focusCard();
 }
 function clear(keepMap=false){
  if(keepMap){
   const box=drawing.viewBox.baseVal;
   center=[box.x+box.width/2,box.y+box.height/2];
  }else{
   if(selected)floor=selected.f;
   center=null;scale=1;root.classList.remove('has-place');
  }
  selected=origin=startFloor=feedback=null;routing=false;render();
 }
 function closeRoute(){routing=false;origin=startFloor=center=null;floor=selected.f;scale=1;render();focusCard()}
 function back(){
  clear();
  root.classList.remove('has-place');search.focus({preventScroll:true});root.scrollTop=0;
 }
 const roomNumber=p=>p.sign?p.room+' / '+p.sign:p.room;
 const subtitle=(p,phone=true)=>[p.f.floor+' этаж',p.kind!=='room'&&p.room&&'каб. '+p.room,
  p.sign&&'На двери '+p.sign,p.hint,p.toRoom&&p.path.length&&'Только до кабинета',
  p.printerKind,p.department,phone&&p.phone&&'доб. '+p.phone].filter(Boolean).join(' · ');
 const collator=new Intl.Collator('ru',{numeric:true});
 // Browse by floor and number before shared facilities. Explicit searches use relevance.
 const browseGroup=p=>p.kind!=='room'?2:/^кабинет\s/i.test(p.title)?0:1;
 const entries=all.slice().sort((a,b)=>browseGroup(a)-browseGroup(b)||
  (a.kind==='room'?a.f.floor-b.f.floor||collator.compare(a.room,b.room):collator.compare(a.title,b.title))
 ).map(p=>{
  // Category aliases are search terms only. Never change a published title or description.
  // Older publications retain the public name only. Never assume that every printer scans.
  const printer=p.kind==='printer'&&(p.printerKind||(/мфу|mfp/i.test(p.title)?'МФУ':'Принтер'));
  const aliases=printer?'принтеры'+(printer==='МФУ'?' мфу mfp':' обычный'):p.kind!=='room'?'':/душев/i.test(p.title)?'душевые':
   /туалет|санузел|зона с кабинами/i.test(p.title)?'WC туалеты санузел санузлы':'';
  return {p,printer,text:norm([p.title,p.room,subtitle(p),aliases].join(' '))};
 });
 let chooseZone=false;
 function copy(label,value){
  const b=button(label,async()=>{
   try{await navigator.clipboard.writeText(value);b.textContent='Скопировано';setTimeout(()=>b.textContent=label,1500)}
   catch{const box=make('textarea');box.value=value;box.readOnly=true;box.setAttribute('aria-label','Скопируйте текст');b.after(box);box.select();box.onblur=()=>box.remove()}
  });return b;
 }
 root.onkeydown=e=>{
  if(e.isComposing)return;
  if(e.key==='Escape'&&prompt&&(prompt.panel.contains(e.target)||!lift&&e.target===search&&!search.value)){
   e.preventDefault();prompt.cancel.click();return;
  }
  if(e.key==='Escape'&&search.value&&(e.target===search||list.contains(e.target))){
   e.preventDefault();search.value='';search.oninput();search.focus();return;
  }
  if(e.key==='Escape'&&routing&&selected){e.preventDefault();closeRoute();return}
  if(e.key==='Escape'&&root.classList.contains('has-place')){e.preventDefault();back();return}
  if((e.ctrlKey||e.metaKey)&&e.code==='KeyK'){e.preventDefault();back();search.select()}
 };
 list.onkeydown=e=>{
  if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
  e.preventDefault();
  const b=e.target.closest('button');
  (e.key==='Home'?list.firstElementChild:e.key==='End'?list.lastElementChild:e.key==='ArrowDown'?b?.nextElementSibling:b?.previousElementSibling||search)?.focus();
 };
 list.addEventListener('focusin',e=>{
  const b=e.target.closest('button');
  if(!b)return;
  const old=list.querySelector('[tabindex="0"]');
  if(old)old.tabIndex=-1;
  b.tabIndex=0;
 });
 let arrangePins=()=>{},matches=new Set(),printers=new Set();
 function results(){
  // Keep the floor out of the room number, door sign and extension ranking.
  const phrase=norm(search.value);
  const level=phrase.match(/(?:^|[ ,]+)(?:(?:на )?(\d{1,2})(?:[-‑][йм])? этаже?|этаж (\d{1,2}))(?:$|[ ,]+)/);
  const requested=level?Number(level[1]||level[2]):null;
  const query=level?phrase.replace(level[0],' ').trim():phrase,words=query.split(' ');
  const number=query.match(/^(?:(?:кабинет|коридор) )?(\d+[а-яa-z]?)(?: |$)/)?.[1];
  const exact=p=>number&&(norm(p.room)===number||p.sign===number);
  const rank=p=>exact(p)?(p.kind==='room'?3:1):p.phone&&p.phone===query?2:0;
  const kind=words.some(w=>w==='мфу'||w==='mfp')?'МФУ':words.includes('обычный')&&words.includes('принтер')?'Принтер':'';
  const found=entries.filter(({text,printer})=>(!kind||printer===kind)&&words.every(w=>text.includes(w))).map(entry=>entry.p);
  const onFloor=level?found.filter(p=>p.f.floor===requested):found;
  const rows=onFloor.filter(p=>(!limit||p.f===limit)&&(!category||category===p.kind));
  if(query)rows.sort((a,b)=>rank(b)-rank(a)||collator.compare(a.title,b.title));
  matches=new Set(query?rows.map(p=>p.roomId).filter(Boolean):[]);
  printers=new Set(category==='printer'||query&&rows.every(p=>p.kind==='printer')?rows:[]);
  chooseZone=!!number&&rows.filter(p=>p.kind==='room'&&exact(p)).length>1;
  count.textContent=rows.length?'Найдено · '+rows.length:
   !found.length?'Ничего не найдено. Измените запрос.':
   !onFloor.length?'На '+requested+'-м этаже совпадений нет.':'Есть совпадения за пределами фильтров.';
  if(chooseZone)count.textContent+=' · Выберите зону по ориентиру';
  if(!rows.length)count.append(button(found.length?'Показать все совпадения':'Сбросить поиск и фильтры',()=>{
   if(!found.length)search.value='';
   else if(!onFloor.length)search.value=query;
   category='';limit=null;clear();search.focus();
  }));
  const active=rows.includes(selected)?selected:rows[0];
  list.replaceChildren(...rows.map(p=>{
   const b=button(p.title,()=>select(p));b.dataset.kind=p.kind;b.tabIndex=p===active?0:-1;
   b.append(make('small',subtitle(p)+(p.path.length?'':' · Проход не подтверждён')));
   b.setAttribute('aria-pressed',p===selected);return b;
  }));
  if(!selected&&phrase&&rows.length&&!root.classList.contains('has-place'))floor=rows[0].f;
 }
 search.oninput=()=>{
  list.scrollTop=0;
  if(selected)results();
  else{scale=1;center=null;render()}
 };
 search.onkeydown=e=>{
  if(e.isComposing||!['Enter','ArrowDown'].includes(e.key))return;
  e.preventDefault();
  if(e.key==='ArrowDown'||chooseZone)list.firstElementChild?.focus();
  else list.firstElementChild?.click();
 };
 function choices(parent,options,current,fn){
  parent.replaceChildren(...options.map(([value,text])=>{
   const b=button(text,()=>{
    const active=b.matches(':focus');
    fn(value);
    // Rendering recreates the buttons and, for a route, the whole group.
    const group=parent===levels||parent===tabs?parent:info.querySelector('.'+parent.className);
    if(active)group?.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
   });
   b.setAttribute('aria-pressed',current===value);return b;
  }));
 }
 function fitLeg(path){
  const points=path.slice();
  if(origin?.f===floor)points.push(origin.point);
  if(selected.f===floor)points.push(selected.point);
  if(!origin||origin.f!==selected.f)points.push(floor.lift,[floor.lift[0],floor.lift[1]+1.9]);
  const low=(a,i)=>Math.min(...a.map(p=>p[i]));
  const span=(a,i)=>Math.max(...a.map(p=>p[i]))-low(a,i);
  scale=Math.max(1,Math.min(3,...[0,1].map(i=>(span(floor.outline,i)+4)/(span(points,i)+6))));
  center=scale>1?[0,1].map(i=>low(points,i)+span(points,i)/2):null;
 }
 function frame(){
  const focus=selected?.f===floor?selected:origin;
  const pts=focus&&scale>1?[focus.point]:floor.outline;
  const xs=floor.outline.map(p=>p[0]),ys=floor.outline.map(p=>p[1]);
  const w=(Math.max(...xs)-Math.min(...xs)+4)/scale,h=(Math.max(...ys)-Math.min(...ys)+4)/scale;
  const [x,y]=center||(pts.length===1?pts[0]:[(Math.max(...xs)+Math.min(...xs))/2,(Math.max(...ys)+Math.min(...ys))/2]);
  drawing.setAttribute('viewBox',[x-w/2,y-h/2,w,h].join(' '));
  controls.dataset.zoom=Math.round(scale*100)+' %';
  drawing.style.touchAction='none';
  arrangePins();
 }
 const contacts=new Map();
 let drag=null,moved=false,zoomPerPixel=1;
 function gesture(){
  const [a,b=a]=contacts.values();
  if(!a)return null;
  return [(a[0]+b[0])/2,(a[1]+b[1])/2,Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))];
 }
 function beginGesture(){
  drag=gesture();
  // Fingers move in separate events. A temporary zoom limit must not change the baseline.
  if(drag)zoomPerPixel=scale/drag[2];
 }
 drawing.onpointerdown=e=>{
  if(!contacts.size)moved=false;
  contacts.set(e.pointerId,[e.clientX,e.clientY]);beginGesture();
 };
 drawing.onpointermove=e=>{
  if(!contacts.has(e.pointerId)||!drag)return;
  contacts.set(e.pointerId,[e.clientX,e.clientY]);
  const [x,y,d]=gesture(),[u,v,old]=drag;
  if(!moved&&Math.hypot(x-u,y-v,d-old)<4)return;
  moved=true;drawing.setPointerCapture(e.pointerId);
  // Keep the map point under the old midpoint beneath the moving fingers, even off centre.
  const inverse=drawing.getScreenCTM().inverse(),box=drawing.viewBox.baseVal;
  const anchor=new DOMPoint(u,v).matrixTransform(inverse),at=new DOMPoint(x,y).matrixTransform(inverse);
  const next=Math.max(1,Math.min(8,zoomPerPixel*d));
  center=next===1?null:[anchor.x+(box.x+box.width/2-at.x)*scale/next,anchor.y+(box.y+box.height/2-at.y)*scale/next];
  scale=next;drag=[x,y,d];frame();
 };
 drawing.addEventListener('click',e=>{if(moved)e.stopPropagation();else if(!e.target.closest('.way-pin'))clear(true)},true);
 drawing.onpointerup=drawing.onpointercancel=drawing.onlostpointercapture=e=>{
  // Transferring implicit touch capture from an SVG child also bubbles a loss event.
  if(e.type==='lostpointercapture'&&drawing.hasPointerCapture(e.pointerId))return;
  if(contacts.delete(e.pointerId))beginGesture();
 };
 function zoom(factor){
  scale=factor?Math.max(1,Math.min(8,scale*factor)):1;
  if(scale===1)center=null;
  frame();
 }
 function movePin(e){
  const pin=e.target,items=[...drawing.querySelectorAll('.way-pin[tabindex]')];
  if(e.key==='Enter'||e.key===' '){pin.onclick();return true}
  let next=e.key==='Home'?items[0]:e.key==='End'?items.at(-1):null;
  if(!next){
   const direction={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
   if(!direction)return false;
   const [dx,dy]=direction,{e:x,f:y}=pin.getScreenCTM();
   let best=Infinity;
   for(const item of items){
    const m=item.getScreenCTM(),u=m.e-x,v=m.f-y,along=u*dx+v*dy;
    // Prefer the next label in the same row or column over a diagonal jump.
    const cost=along+2*Math.abs(u*dy-v*dx);
    if(along>1&&cost<best){next=item;best=cost}
   }
  }
  next?.focus({preventScroll:true});return true;
 }
 drawing.addEventListener('focusin',e=>{
  if(!e.target.matches('.way-pin'))return;
  const old=drawing.querySelector('.way-pin[tabindex="0"]');
  if(old)old.tabIndex=-1;
  e.target.tabIndex=0;
 });
 for(const [text,factor] of [['− Уменьшить',.5],['+ Приблизить',2],['Весь этаж',0]]){
  const b=button(text,()=>zoom(factor));b.title=text;controls.append(b);
 }
 drawing.onkeydown=e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.target.matches('.way-pin')&&movePin(e)){e.preventDefault();return}
  const {x,y,width:w,height:h}=drawing.viewBox.baseVal;
  if(['+','=','-','0'].includes(e.key)){
   // Centre a keyboard zoom on the focused label, not the middle of the floor.
   if(e.target.matches('.way-pin')){
    const m=e.target.transform.baseVal.getItem(0).matrix;
    center=[m.e,m.f];
   }
   zoom(e.key==='0'?0:e.key==='-'?0.5:2);
  }
  else if(scale>1&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
   center=[x+w/2+w*((e.key==='ArrowRight')-(e.key==='ArrowLeft'))/5,y+h/2+h*((e.key==='ArrowDown')-(e.key==='ArrowUp'))/5];frame();
  }else return;
  e.preventDefault();
 };
 const floorOptions=floors.map(f=>[f,f.floor+' этаж']);
 function render(fit=false){
  choices(tabs,[['','Все'],...available],category,k=>{category=k;list.scrollTop=0;render()});
  choices(levels,[[null,'Все этажи'],...floorOptions],limit,f=>{limit=f;selected=null;floor=f||floor;list.scrollTop=0;clear()});
  results();
  const top=make('div',null,'way-place'),title=make('div',null,'way-title');
  const backButton=button('← К поиску',back);backButton.className='way-back';backButton.title='К поиску';
  if(root.classList.contains('has-place'))top.append(backButton);
  title.append(make('strong',selected?.title||floor.floor+' этаж'));
  info.setAttribute('aria-label',selected?[selected.title,subtitle(selected)].join(' · '):'Схема, '+floor.floor+' этаж');
  top.append(title);info.replaceChildren(top);
  let path=[];
  if(selected){
   if(selected.kind!=='room')top.classList.add('way-contact');
   title.append(make('small',subtitle(selected,false)));
   const actions=make('div',null,'way-actions');
   if(selected.phone){const a=make('a','Набрать '+selected.phone);a.href='tel:'+selected.phone;actions.append(a)}
   const more=make('details',null,'way-more'),summary=make('summary','Ещё');
   summary.title='Ссылка и обратная связь';
   more.append(summary);top.append(actions);actions.append(more);
   if(!routing){
    const go=button('Маршрут · Бета',()=>{
     routing=true;startFloor=lift;scale=1;center=null;render(true);info.querySelector('select').focus();
    });
    go.className='way-go';info.append(go);
   }
   else{
    const route=make('div',null,'way-route'),label=make('label','Откуда идти'),close=button('Закрыть маршрут',closeRoute);
    close.title='Закрыть маршрут';close.className='way-close';
    const from=make('select'),steps=make('span',null,'way-steps'),dest=selected.f.floor;
    steps.setAttribute('role','status');
    from.setAttribute('aria-label','Откуда идти');
    for(const f of floors)from.add(new Option('От лифта '+f.floor+' этажа',f.floor));
    for(const p of all.filter(p=>p.kind==='room'&&p!==selected).sort((a,b)=>a.title.localeCompare(b.title,'ru',{numeric:true}))){
     const name=browseGroup(p)===0?'Из каб. '+p.room:p.title;
     from.add(new Option(name+' · '+subtitle(p),p.roomId));
    }
    from.value=origin?.roomId||String(startFloor||dest);
    from.title=from.selectedOptions[0]?.text||'Откуда идти';
    from.onchange=()=>{
     origin=all.find(p=>p.kind==='room'&&p.roomId===from.value)||null;
     startFloor=origin?.f.floor||Number(from.value);
     if(lift){
      if(origin||!lifts.some(f=>f.floor===startFloor))forgetLift();
      else setLift(startFloor);
     }
     floor=origin?.f||selected.f;scale=1;center=null;render(true);
     info.querySelector('select')?.focus({preventScroll:true});
    };
    const n=startFloor||dest,cross=origin&&n!==dest;
    if(selected.path.length&&(!origin||origin.path.length)){
     path=!origin?selected.path:cross?(floor===origin.f?origin.path.slice().reverse():selected.path):between(floor,origin.path,selected.path);
    }
    label.append(from);
    const caption=make('div',null,'way-caption');
    caption.append(make('div','Маршрут'),make('div','Старт'),make('small','Бета'));
    route.append(caption,label);info.append(route);
    if(cross&&path.length)choicesForLegs();
    route.append(close);
    function choicesForLegs(){
     const legs=make('div',null,'way-legs');
     choices(legs,[[origin.f,n+' этаж'],[selected.f,dest+' этаж']],floor,f=>{floor=f;scale=1;center=null;render(true)});
     legs.setAttribute('role','group');legs.setAttribute('aria-label','Участок маршрута');route.append(legs);
    }
    const transfer=(n<dest?'Поднимитесь':'Спуститесь')+' на '+dest+' этаж.';
    if(!path.length){
     // Without a confirmed first leg there is no floor switch. Show the destination.
     floor=selected.f;
     steps.classList.add('way-warning');
     steps.textContent=origin&&selected.path.length&&!origin.path.length
      ?'Проход от выбранной точки не подтверждён. Выберите другую точку отправления.'
      :'Проход по плану не подтверждён. Уточните путь на месте.';
    }
    else if(cross&&floor===origin.f)steps.textContent='Дойдите до лифта. '+transfer;
    else{
     const change=n!==dest&&!origin?transfer+' ':'';
     const walk=path.length===1?(selected.toRoom?'Вы у кабинета.':'Вы у цели.'):(origin&&!cross?'Идите по линии':'Идите от лифта по линии')+
      (selected.sign?' до двери '+selected.sign:selected.room?' до '+selected.room:'')+'.';
     steps.textContent=change+walk+(selected.toRoom?' Дальше уточните на месте.':'');
    }
    if(fit&&path.length)fitLeg(path);
    info.append(steps);
   }
   if(selected.kind==='room')for(const p of all.filter(p=>p.f===selected.f&&p.roomId&&p.roomId===selected.roomId&&p.kind!=='room'))more.append(button(p.title,()=>select(p)));
   const url=roomURL(selected);
   if(url)more.append(copy('Ссылка на кабинет',url));
   // A change of route redraws this card. Keep its unsent note on the same destination only.
   if(!feedback){
    feedback=make('details');feedback.append(make('summary','Сообщить об ошибке'));
    const note=make('textarea');note.placeholder='Что нужно исправить?';note.setAttribute('aria-label',note.placeholder);
    const output=make('div');
    const refresh=()=>output.replaceChildren(copy('Скопировать для ИТ',[selected.title,subtitle(selected),url,note.value].filter(Boolean).join('\n')));
    note.oninput=refresh;refresh();feedback.append(make('small','Скопируйте описание и отправьте его в вашу службу поддержки. Автоматической отправки нет.'),note,output);
   }
   more.append(feedback);more.open=feedback.open;
  }else{
   const picker=make('div',null,'way-map-levels');
   picker.setAttribute('role','group');picker.setAttribute('aria-label','Этаж схемы');
   choices(picker,floorOptions,floor,f=>{floor=f;if(limit)limit=f;scale=1;center=null;render()});
   top.append(picker,make('small','Выберите кабинет. Приблизьте схему, чтобы увидеть больше номеров.'));
  }
  drawing.replaceChildren(svg('polygon',{points:floor.outline.join(' '),fill:'#fff',stroke:'#8099b4','stroke-width':.13}),
   svg('path',{d:floor.walls.map(([x,y,u,v])=>'M'+x+' '+y+'L'+u+' '+v).join(''),stroke:'#9aaec4','stroke-width':.12}));
  const arrow=svg('path',{class:'way-direction',d:'M10 0 -7 -8 -4 0 -7 8Z',fill:'#008365',stroke:'#fff','stroke-width':1.5,'stroke-linejoin':'round','pointer-events':'none'});
  if(path.length){
   const style={'stroke-linejoin':'round','stroke-linecap':'round','vector-effect':'non-scaling-stroke',fill:'none'};
   drawing.append(svg('path',{d:'M'+path.join('L'),stroke:'#fff','stroke-width':8,...style}),
    svg('polyline',{points:path.join(' '),stroke:'#008365','stroke-width':4.5,...style}),arrow);
  }
  // A secondary label must not hide a turn. Test the padded rectangle on
  // each coordinate axis and on the perpendicular to each route segment.
  function coversRoute(x,y,w,h){
   return path.some(([u,v],i)=>{
    if(!i)return false;
    const [a,b]=path[i-1],dx=u-a,dy=v-b;
    return Math.min(a,u)<=x+w&&Math.max(a,u)>=x-w&&Math.min(b,v)<=y+h&&Math.max(b,v)>=y-h&&
     Math.abs(dx*(y-b)-dy*(x-a))<=Math.abs(dx)*h+Math.abs(dy)*w;
   });
  }
  const pins=[],[lx,ly]=floor.lift;
  function pin(p,point,name,priority,style){
   const [x,y]=point,g=svg('g',{transform:'translate('+point+')'});
   const rect=svg('rect',{'vector-effect':'non-scaling-stroke','stroke-width':1.2});
   const text=svg('text',{'text-anchor':'middle','font-weight':600});text.textContent=name;
   const label=svg('title',{});label.textContent=p?[p.title,p.hint].filter(Boolean).join(' · '):name;
   g.append(label,rect,text);
   if(p){
    g.setAttribute('role','button');g.setAttribute('aria-label',label.textContent);
    g.onclick=()=>select(p,true);
   }
   if(p?.kind==='printer'&&p!==selected){
    g.append(svg('path',{d:'M7 9V3h10v6M7 17H3V9h18v8h-4M7 14h10v7H7z',stroke:'#fff','stroke-width':2,fill:'none'}));
   }
   const anchor=p?.point||floor.lift;
   const line=anchor!==point?svg('line',{x1:anchor[0],y1:anchor[1],x2:x,y2:y,stroke:p?'#748da5':'#00745e','stroke-width':.11}):null;
   if(line)drawing.append(line);
   drawing.append(g);
   pins.push({x,y,priority,style,g,rect,text,name,p,line,icon:g.querySelector('path')});
  }
  for(const p of all)if(p.f===floor&&p!==selected&&(p.kind==='room'||printers.has(p))){
   const [x,y]=p.point,pt=Math.abs(x-lx)<1.6&&Math.abs(y-ly)<1?[x+2.1,y]:p.point;
   const start=p===origin&&routing,highlight=matches.has(p.roomId)&&!selected;
   const priority=start?1:p.kind==='printer'?3:highlight?4:5+browseGroup(p);
   pin(p,pt,roomNumber(p)||'П',priority,start?'start':p.kind==='printer'?'printer':highlight?'match':'room');
  }
  drawing.append(svg('circle',{cx:lx,cy:ly,r:.25,fill:'#00745e'}));
  pin(null,[lx,ly+1.9],'Лифт',2,'lift');
  if(selected?.f===floor)pin(selected,selected.point,roomNumber(selected)||'Здесь',0,'target');
  pins.sort((a,b)=>a.priority-b.priority);
  // Keep the published coordinates. Resolve collisions in screen pixels at
  // each scale, including pinch gestures and rotation after the initial mount.
  arrangePins=()=>{
   const box=drawing.viewBox.baseVal,w=drawing.clientWidth,h=drawing.clientHeight;
   if(!w||!h)return;
   const k=Math.min(w/box.width,h/box.height),placed=[];
   const cx=box.x+box.width/2,cy=box.y+box.height/2;
   const font=Math.min(15,Math.max(11,Math.round(10+k*.2)));
   const focused=drawing.querySelector('.way-pin:focus');
   let first=null;
   const overlaps=(sx,sy,rw,rh)=>placed.some(b=>Math.abs(sx-b.sx)<rw+b.rw+2&&Math.abs(sy-b.sy)<rh+b.rh+2);
   for(const pin of pins){
    const {priority,style,g,rect,text,name,p,line,icon}=pin;
    let {x,y}=pin;
    const size=font+(priority<3?1:0),extra=icon?17:0;
    const rw=(name.length*size*.6+12+extra)/2,rh=(size+10)/2;
    // The lift dot stays fixed. Its caption can move to the other side of a nearby destination.
    if(style==='lift'){
     const dx=(rw+10)/k,dy=(rh+10)/k;
     const at=[[x,y],[lx-dx,ly],[lx+dx,ly],[lx,ly-dy],[lx,ly+dy]].find(([u,v])=>
      Math.abs(u-cx)*k+rw<=w/2&&Math.abs(v-cy)*k+rh<=h/2&&
      !overlaps((u-cx)*k,(v-cy)*k,rw,rh)&&!coversRoute(u,v,(rw+5)/k,(rh+5)/k));
     if(at)[x,y]=at;
     line.setAttribute('x2',x);line.setAttribute('y2',y);
    }
    const sx=(x-cx)*k,sy=(y-cy)*k;
    const outside=Math.abs(sx)+rw>w/2||Math.abs(sy)+rh>h/2;
    const hidden=priority>2&&(outside||coversRoute(x,y,(rw+5)/k,(rh+5)/k))||overlaps(sx,sy,rw,rh);
    g.style.display=hidden?'none':'';
    if(line)line.style.display=g.style.display;
    g.setAttribute('class',(p&&!hidden?'way-pin ':'')+'way-tag way-tag-'+style);
    if(p){
     if(outside||hidden)g.removeAttribute('tabindex');
     else{g.tabIndex=-1;first=first||g}
    }
    if(hidden)continue;
    placed.push({sx,sy,rw,rh});
    g.setAttribute('transform','translate('+x+','+y+') scale('+(1/k)+')');
    rect.setAttribute('x',-rw);rect.setAttribute('y',-rh);
    rect.setAttribute('width',rw*2);rect.setAttribute('height',rh*2);rect.setAttribute('rx',6);
    text.setAttribute('font-size',size);text.setAttribute('y',size*.35);text.setAttribute('x',extra/2);
    if(icon)icon.setAttribute('transform','translate('+(-rw+4)+',-8) scale(.67)');
   }
   if(focused&&!focused.hasAttribute('tabindex'))drawing.focus({preventScroll:true});
   if(first)(drawing.querySelector('.way-pin[tabindex]:focus')||first).tabIndex=0;
   // Orient one arrow on a visible segment with enough room, clear of labels.
   let longest=20;
   arrow.style.display='none';
   for(let i=1;i<path.length;i++){
    const [a,b]=path[i-1],[u,v]=path[i],length=k*Math.hypot(u-a,v-b);
    if(length<=longest)continue;
    const x=(a+u)/2,y=(b+v)/2,sx=(x-cx)*k,sy=(y-cy)*k;
    if(Math.abs(sx)+11>w/2||Math.abs(sy)+11>h/2||placed.some(p=>Math.abs(sx-p.sx)<p.rw+11&&Math.abs(sy-p.sy)<p.rh+11))continue;
    longest=length;arrow.style.display='';
    arrow.setAttribute('transform','translate('+x+','+y+') rotate('+(Math.atan2(v-b,u-a)*180/Math.PI)+') scale('+(1/k)+')');
   }
  };
  frame();
  if(fit&&startFloor){
   // Keep the latest instructions visible without moving the map or the page.
   const steps=info.querySelector('.way-steps');
   info.scrollTop+=steps.getBoundingClientRect().bottom-info.getBoundingClientRect().bottom;
  }
 }
 // Keep only the active view's choices in memory. Contacts and printers have no
 // public ID, so an ambiguous or missing destination must be selected again.
 const placeKey=p=>p.kind==='room'?p.roomId:JSON.stringify([p.kind,p.f.floor,p.roomId,p.title,p.printerKind]);
 function snapshot(){
  const active=document.activeElement,note=feedback?.querySelector('textarea');
  const key=selected&&placeKey(selected);
  return {
   query:search.value,limit:limit?.floor,category,floor:floor.floor,map:root.classList.contains('has-place'),
   lift:prompt?.picker.value,confirmed:!!lift,routing,startFloor,origin:origin?.roomId,key,
   ambiguous:key&&all.filter(p=>placeKey(p)===key).length>1,
   note:note?.value,more:info.querySelector('.way-more')?.open,editing:feedback?.open,
   focus:active===search?'search':active===note?'note':active?.closest('.way-route')?'route':root.contains(active)?'view':'',
   cursor:active===search||active===note?[active.selectionStart,active.selectionEnd]:null,
   listTop:list.scrollTop,infoTop:info.scrollTop
  };
 }
 function restore(){
  const level=n=>floors.find(f=>f.floor===n);
  search.value=resume.query;
  limit=level(resume.limit)||null;
  category=available.some(([key])=>key===resume.category)?resume.category:'';
  floor=level(resume.floor)||limit||floor;
  const candidates=resume.key&&!resume.ambiguous?all.filter(p=>placeKey(p)===resume.key):[];
  if(candidates.length===1){
   selected=candidates[0];
   origin=all.find(p=>p.kind==='room'&&p.roomId===resume.origin)||null;
   startFloor=origin?.f.floor||level(resume.startFloor)?.floor||null;
   routing=resume.routing&&(!resume.origin||!!origin)&&(!resume.startFloor||!!startFloor);
   if(!routing){origin=startFloor=null}
   if(floor!==origin?.f)floor=selected.f;
  }
  root.classList.toggle('has-place',!!selected||resume.map&&!resume.key);
  render(routing);
  if(selected){
   info.querySelector('.way-more').open=resume.more;
   feedback.open=resume.editing;
   const note=feedback.querySelector('textarea');
   note.value=resume.note||'';note.oninput();
  }
 }
 function restoreFocus(){
  list.scrollTop=resume.listTop;
  if(!resume.focus)return;
  const control=resume.focus==='search'?search:resume.focus==='note'?feedback?.querySelector('textarea'):
   resume.focus==='route'?info.querySelector('select'):null;
  if(control?.offsetWidth){
   control.focus({preventScroll:true});
   if(resume.cursor)control.setSelectionRange(...resume.cursor);
  }else if(root.classList.contains('has-place'))focusCard();
  else search.focus({preventScroll:true});
  if(selected)info.scrollTop=resume.infoTop;
 }
 const observer=new ResizeObserver(()=>arrangePins());
 observer.observe(drawing);
 const target=all.find(p=>p.kind==='room'&&p.roomId===options.room);
 // The host mounts the employee view after this function returns.
 if(!root.isConnected)queueMicrotask(()=>{
  arrangePins();
  const focused=document.activeElement;
  if(!root.isConnected||(focused!==document.body&&!focused?.closest('[hidden]')))return;
  if(resume)restoreFocus();
  else if(target)focusCard();
  else if(prompt)prompt.accept.focus({preventScroll:true});
  else if(innerWidth>760&&!showMap.offsetWidth)search.focus({preventScroll:true});
 });
 if(resume)restore();
 else if(target)select(target);
 else{
  render();
  if(options.room){
   const warning=make('small','Ссылка устарела. Найдите кабинет по номеру.');
   warning.setAttribute('role','status');field.after(warning);
   search.addEventListener('input',()=>warning.remove(),{once:true});
  }
 }
 return {snapshot,disconnect:()=>observer.disconnect(),lostDestination:!!resume?.key&&!selected};
}
