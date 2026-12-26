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
  .replace(/(^|\s)каб(?:инет)?\.?\s*№?\s*(?=\d)/g,'$1кабинет ').replace(/\s+/g,' ');
 // Following a route on another floor must not change the search filter.
 let floor=floors[0],selected=null,category='',limit=null,scale=1,center=null,startFloor=null,origin=null,routing=false;
 let feedback=null;
 const sidebar=make('aside'),map=make('section',null,'way-map'),search=make('input'),tabs=make('div',null,'way-buttons'),levels=make('div',null,'way-buttons');
 const list=make('div',null,'way-list'),count=make('small'),info=make('div',null,'way-info'),controls=make('div',null,'way-buttons');
 const drawing=svg('svg',{role:'group','aria-label':'Схема этажа. Все объекты доступны также в списке.'});
 search.type='search';search.placeholder='Кабинет, отдел, имя, телефон';
 count.setAttribute('role','status');info.setAttribute('aria-live','polite');
 if(!all.some(p=>p.kind==='person'))search.placeholder=all.some(p=>p.kind==='printer')?'Кабинет, ориентир или принтер':'Номер кабинета или ориентир';
 search.setAttribute('aria-label',search.placeholder);
 sidebar.append(make('h2','Найти в офисе'),search,tabs,count,list,make('small',stamp));
 tabs.hidden=available.length<2;
 sidebar.insertBefore(levels,tabs);map.append(info,drawing,controls);root.replaceChildren(sidebar,map);root.classList.add('directory');
 function focusCard(){
  info.scrollTop=0;info.tabIndex=-1;info.focus({preventScroll:true});
 }
 function select(p,focus=false){
  if(selected!==p)feedback=null;
  selected=p;floor=p.f;scale=focus?3:1;center=focus?p.point:null;origin=null;startFloor=null;routing=!focus;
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
  list.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
 }
 const roomNumber=p=>p.sign?p.room+' / '+p.sign:p.room;
 const subtitle=p=>[p.f.floor+' этаж',p.kind!=='room'&&p.room&&'каб. '+p.room,p.sign&&'На двери '+p.sign,p.hint,p.department,p.phone&&'доб. '+p.phone].filter(Boolean).join(' · ');
 const collator=new Intl.Collator('ru',{numeric:true});
 // Browse by floor and number before shared facilities. Explicit searches use relevance.
 const browseGroup=p=>p.kind!=='room'?2:/^кабинет\s/i.test(p.title)?0:1;
 const entries=all.slice().sort((a,b)=>browseGroup(a)-browseGroup(b)||
  (a.kind==='room'?a.f.floor-b.f.floor||collator.compare(a.room,b.room):collator.compare(a.title,b.title))
 ).map(p=>{
  const wc=p.kind==='room'&&/(?:туалет|санузел)/i.test(p.title);
  return {p,text:norm([p.title,p.room,subtitle(p),wc?'WC туалет санузел':''].join(' '))};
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
 function results(){
  const query=norm(search.value),words=query.split(' ');
  const number=query.match(/^(?:(?:кабинет|коридор) )?(\d+[а-яa-z]?)(?: |$)/)?.[1];
  const exact=p=>number&&(norm(p.room)===number||p.sign===number);
  const rank=p=>exact(p)?(p.kind==='room'?3:1):p.phone&&p.phone===query?2:0;
  const rows=entries.filter(({p,text})=>(!limit||p.f===limit)&&(!category||category===p.kind)&&words.every(w=>text.includes(w)))
   .map(entry=>entry.p);
  if(query)rows.sort((a,b)=>rank(b)-rank(a)||collator.compare(a.title,b.title));
  chooseZone=!!number&&rows.filter(p=>p.kind==='room'&&exact(p)).length>1;
  count.textContent=rows.length?'Найдено · '+rows.length:'Ничего не найдено. Проверьте этаж или измените поиск.';
  if(chooseZone)count.textContent+=' · Выберите зону по ориентиру';
  if(!rows.length)count.append(button('Сбросить поиск и фильтры',()=>{search.value='';category='';limit=null;clear();search.focus()}));
  list.replaceChildren(...rows.map(p=>{const b=button(p.title,()=>select(p));b.append(make('small',subtitle(p)+(p.path.length?'':' · Проход не подтверждён')));b.setAttribute('aria-pressed',p===selected);return b}));
 }
 search.oninput=()=>{list.scrollTop=0;results()};
 search.onkeydown=e=>{
  if(e.isComposing||!['Enter','ArrowDown'].includes(e.key))return;
  e.preventDefault();
  if(e.key==='ArrowDown'||chooseZone)list.firstElementChild?.focus();
  else list.firstElementChild?.click();
 };
 function choices(parent,options,current,fn){
  parent.replaceChildren(...options.map(([value,text])=>{
   const b=button(text,()=>{
    const active=document.activeElement===b;
    fn(value);
    // Rendering recreates the buttons and, for a route, the whole group.
    const group=parent===levels||parent===tabs?parent:info.querySelector('.way-legs');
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
  drawing.style.touchAction='none';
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
 for(const [text,factor] of [['− Уменьшить',.5],['+ Приблизить',2],['Весь этаж',0]])controls.append(button(text,()=>{scale=factor?Math.max(1,Math.min(8,scale*factor)):1;if(scale===1)center=null;frame()}));
 function render(fit=false){
  choices(tabs,[['','Все'],...available],category,k=>{category=k;render()});
  choices(levels,[[null,'Все этажи'],...floors.map(f=>[f,f.floor+' этаж'])],limit,f=>{limit=f;selected=null;floor=f||floor;clear()});
  results();info.replaceChildren(make('strong',selected?.title||floor.floor+' этаж'));
  let path=[];
  if(selected){
   info.append(make('span',subtitle(selected)));
   if(selected.phone){const a=make('a','Набрать '+selected.phone);a.href='tel:'+selected.phone;info.append(a)}
   if(!routing)info.append(button('Маршрут · Бета',()=>{
    routing=true;scale=1;center=null;render(true);info.querySelector('select').focus();
   }));
   else{
    const from=make('select'),steps=make('span',null,'way-steps'),dest=selected.f.floor;
    from.setAttribute('aria-label','Откуда идти');
    for(const f of floors)from.add(new Option('От лифта '+f.floor+' этажа',f.floor));
    for(const p of all.filter(p=>p.kind==='room'&&p!==selected).sort((a,b)=>a.title.localeCompare(b.title,'ru',{numeric:true}))){
     from.add(new Option('Из каб. '+p.room+' · '+subtitle(p),p.roomId));
    }
    from.value=origin?.roomId||String(startFloor||dest);
    from.onchange=()=>{
     origin=all.find(p=>p.kind==='room'&&p.roomId===from.value)||null;
     startFloor=origin?.f.floor||Number(from.value);floor=origin?.f||selected.f;scale=1;center=null;render(true);
     info.querySelector('select')?.focus({preventScroll:true});
    };
    const n=startFloor||dest,cross=origin&&n!==dest;
    if(selected.path.length&&(!origin||origin.path.length)){
     path=!origin?selected.path:cross?(floor===origin.f?origin.path.slice().reverse():selected.path):between(floor,origin.path,selected.path);
    }
    info.append(make('strong','Маршрут · Бета'),button('Закрыть маршрут',closeRoute),from);
    if(cross&&path.length)choicesForLegs();
    function choicesForLegs(){
     const legs=make('div',null,'way-legs');
     choices(legs,[[origin.f,n+' этаж'],[selected.f,dest+' этаж']],floor,f=>{floor=f;scale=1;center=null;render(true)});
     info.append(legs);
    }
    const transfer=(n<dest?'Поднимитесь':'Спуститесь')+' на '+dest+' этаж.';
    if(!path.length)steps.textContent='Проход по плану не подтверждён. Уточните путь на месте.';
    else if(cross&&floor===origin.f)steps.textContent='Дойдите по синей линии до лифта. '+transfer;
    else{
     const change=n!==dest&&!origin?transfer+' ':'';
     const walk=path.length===1?'Вы у цели.':n===dest?'Идите по синей линии.':'Идите от лифта по синей линии.';
     steps.textContent=change+walk+(selected.toRoom?' Последний участок от кабинета уточните на месте.':'');
    }
    if(fit&&path.length)fitLeg(path);
    info.append(steps);
   }
   if(selected.kind==='room')for(const p of all.filter(p=>p.f===floor&&p.roomId&&p.roomId===selected.roomId&&p.kind!=='room'))info.append(button(p.title,()=>select(p)));
   const url=roomURL(selected);
   info.prepend(button('← К поиску',back));
   if(url)info.append(copy('Ссылка на кабинет',url));
   // A change of route redraws this card. Keep its unsent note on the same destination only.
   if(!feedback){
    feedback=make('details');feedback.append(make('summary','Сообщить об ошибке'));
    const note=make('textarea');note.placeholder='Что нужно исправить?';note.setAttribute('aria-label',note.placeholder);
    const output=make('div');
    const refresh=()=>output.replaceChildren(copy('Скопировать для ИТ',[selected.title,subtitle(selected),url,note.value].filter(Boolean).join('\n')));
    note.oninput=refresh;refresh();feedback.append(make('small','Скопируйте описание и отправьте его в вашу службу поддержки. Автоматической отправки нет.'),note,output);
   }
   info.append(feedback);
  }else{
   if(root.classList.contains('has-place'))info.prepend(button('← К поиску',back));
   info.append(make('span','Выберите кабинет на схеме или найдите его в списке.'));
  }
  drawing.replaceChildren(svg('polygon',{points:floor.outline.join(' '),fill:'#e4edf5',stroke:'#697e93','stroke-width':.12}),
   svg('path',{d:floor.walls.map(([x,y,u,v])=>'M'+x+' '+y+'L'+u+' '+v).join(''),stroke:'#8c9dad','stroke-width':.13}));
  if(path.length)drawing.append(svg('polyline',{points:path.join(' '),stroke:'#1265df','stroke-width':.31,'stroke-linejoin':'round',fill:'none'}));
  const pinWidth=name=>Math.max(1.7,name.length*.49+.45);
  // A secondary label must not hide a turn. Test the padded rectangle on
  // each coordinate axis and on the perpendicular to each route segment.
  function coversRoute([x,y],name){
   const w=pinWidth(name)/2+.2,h=.79;
   return path.some(([u,v],i)=>{
    if(!i)return false;
    const [a,b]=path[i-1],dx=u-a,dy=v-b;
    return Math.min(a,u)<=x+w&&Math.max(a,u)>=x-w&&Math.min(b,v)<=y+h&&Math.max(b,v)>=y-h&&
     Math.abs(dx*(y-b)-dy*(x-a))<=Math.abs(dx)*h+Math.abs(dy)*w;
   });
  }
  function pin(point,name,color,fn){
   const g=svg('g',{transform:'translate('+point+')'}),w=pinWidth(name);
   g.append(svg('rect',{x:-w/2,y:-.59,width:w,height:1.18,rx:.24,fill:color,stroke:'#fff','stroke-width':.07}));
   const t=svg('text',{'text-anchor':'middle',y:.26,'font-size':.76,'font-weight':650,fill:'white'});t.textContent=name;g.append(t);
   if(fn){g.setAttribute('class','way-pin');g.onclick=fn;const t=svg('title',{});t.textContent=name;g.append(t)}drawing.append(g);
  }
  for(const p of all)if(p.f===floor&&p!==selected&&(p.kind==='room'||p.kind==='printer'&&category==='printer')){
   const [x,y]=p.point,[lx,ly]=floor.lift;
   const pt=Math.abs(x-lx)<1.6&&Math.abs(y-ly)<1?[x+2.1,y]:p.point;
   const name=p.kind==='room'?roomNumber(p):'П';
   if(p!==origin&&coversRoute(pt,name))continue;
   if(pt!==p.point)drawing.append(svg('line',{x1:x,y1:y,x2:pt[0],y2:pt[1],stroke:'#61788a','stroke-width':.08}));
   pin(pt,name,routing&&p===origin?'#00755f':'#39516b',()=>select(p,true));
  }
  const [lx,ly]=floor.lift;
  drawing.append(svg('line',{x1:lx,y1:ly,x2:lx,y2:ly+1.9,stroke:'#00755f','stroke-width':.12}),svg('circle',{cx:lx,cy:ly,r:.25,fill:'#00755f'}));
  pin([lx,ly+1.9],'Лифт','#00755f');
  if(selected?.f===floor)pin(selected.point,roomNumber(selected)||'Здесь','#1058c8',()=>select(selected,true));
  frame();
  if(fit&&startFloor){
   // Keep the latest instructions visible without moving the map or the page.
   const steps=info.querySelector('.way-steps');
   info.scrollTop+=steps.getBoundingClientRect().bottom-info.getBoundingClientRect().bottom;
  }
 }
 const target=all.find(p=>p.kind==='room'&&p.roomId===options.room);
 // The host mounts the employee view after this function returns.
 if(!root.isConnected)queueMicrotask(()=>{
  const focused=document.activeElement;
  if(!root.isConnected||(focused!==document.body&&!focused?.closest('[hidden]')))return;
  if(target)focusCard();
  else if(innerWidth>760)search.focus({preventScroll:true});
 });
 if(target)select(target);
 else{
  render();
  if(options.room){
   const warning=make('small','Ссылка устарела. Найдите кабинет по номеру.');
   warning.setAttribute('role','status');search.after(warning);
   search.addEventListener('input',()=>warning.remove(),{once:true});
  }
 }
}
