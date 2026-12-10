// The only projection accepted by the employee client. Never spread source objects.
export function directoryData(input){
 const number=n=>{if(!Number.isFinite(n))throw Error('Ошибка координат схемы');return Math.round(n*100)/100};
 const xy=([x,y])=>[number(x),number(y)];
 const label=s=>typeof s==='string'?s.trim().slice(0,90):'';
 return input.map(f=>({
  floor:number(f.floor),outline:f.outline.map(xy),lift:xy(f.lift),
  walls:f.walls.map(([a,b,c,d])=>[...xy([a,b]),...xy([c,d])]),
  places:f.places.map((p,index)=>({
   // Before explicit IDs, the export listed every room in floor-plan order.
   roomId:typeof p.roomId==='string'&&new RegExp('^'+f.floor+'-r[0-9]+$').test(p.roomId)?p.roomId:
    p.kind==='room'?f.floor+'-r'+f.places.slice(0,index).filter(x=>x.kind==='room').length:'',
   hint:label(p.hint),
   kind:['person','printer','room'].includes(p.kind)?p.kind:'room',
   title:label(p.title),room:label(p.room),department:label(p.department),
   phone:p.kind==='person'&&/^\d{2,8}$/.test(p.phone)?String(p.phone):'',
   point:xy(p.point),path:p.path.map(xy),toRoom:p.toRoom===true
  }))
 }));
}
export function showDirectory(root,input,stamp,options={}){
 const floors=directoryData(input);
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
 const norm=s=>s.toLocaleLowerCase('ru').replaceAll('ё','е');
 let floor=floors[0],selected=null,category='',limit=false,scale=1,center=null,startFloor=null;
 const sidebar=make('aside'),map=make('section',null,'way-map'),search=make('input'),tabs=make('div',null,'way-buttons'),levels=make('div',null,'way-buttons');
 const list=make('div',null,'way-list'),count=make('small'),info=make('div',null,'way-info'),controls=make('div',null,'way-buttons');
 const drawing=svg('svg',{role:'group','aria-label':'Схема этажа. Все объекты доступны также в списке.'});
 search.type='search';search.placeholder='Кабинет, отдел, имя или телефон';search.setAttribute('aria-label',search.placeholder);
 count.setAttribute('role','status');info.setAttribute('aria-live','polite');
 if(!all.some(p=>p.kind==='person'))search.placeholder=all.some(p=>p.kind==='printer')?'Кабинет, ориентир или принтер':'Номер кабинета или ориентир';
 search.setAttribute('aria-label',search.placeholder);
 sidebar.append(make('h2','Найти в офисе'),search,tabs,count,list,make('small',stamp));
 tabs.hidden=available.length<2;
 sidebar.insertBefore(levels,tabs);map.append(info,drawing,controls);root.replaceChildren(sidebar,map);root.classList.add('directory');
 function select(p){
  selected=p;floor=p.f;scale=1;center=null;
  if(innerWidth<761&&p.path.length){
   const points=[...p.path,p.point,floor.lift],range=(a,i)=>Math.max(...a.map(v=>v[i]))-Math.min(...a.map(v=>v[i]));
   scale=Math.max(1,Math.min(3,...[0,1].map(i=>(range(floor.outline,i)+4)/(range(points,i)+6))));
   center=[0,1].map(i=>Math.min(...points.map(v=>v[i]))+range(points,i)/2);
  }
  root.classList.add('has-place');render();
  if(innerWidth<761){root.scrollTop=0;info.tabIndex=-1;info.focus({preventScroll:true})}
 }
 function back(){
  root.classList.remove('has-place');search.focus({preventScroll:true});root.scrollTop=0;
  list.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
 }
 const subtitle=p=>[p.f.floor+' этаж',p.kind!=='room'&&p.room&&'каб. '+p.room,p.hint,p.department,p.phone&&'доб. '+p.phone].filter(Boolean).join(' · ');
 function copy(label,value){
  const b=button(label,async()=>{
   try{await navigator.clipboard.writeText(value);b.textContent='Скопировано';setTimeout(()=>b.textContent=label,1500)}
   catch{const box=make('textarea');box.value=value;box.readOnly=true;box.setAttribute('aria-label','Скопируйте текст');b.after(box);box.select();box.onblur=()=>box.remove()}
  });return b;
 }
 root.onkeydown=e=>{
  if(e.key==='Escape'&&selected&&root.classList.contains('has-place')){e.preventDefault();back();return}
  if((e.ctrlKey||e.metaKey)&&e.code==='KeyK'){e.preventDefault();back();search.select()}
 };
 list.onkeydown=e=>{
  if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
  e.preventDefault();
  const b=e.target.closest('button');
  (e.key==='Home'?list.firstElementChild:e.key==='End'?list.lastElementChild:e.key==='ArrowDown'?b?.nextElementSibling:b?.previousElementSibling||search)?.focus();
 };
 function results(){
  const words=norm(search.value.trim()).split(/\s+/);
  const rows=all.filter(p=>(!limit||p.f===floor)&&(!category||category===p.kind)&&words.every(w=>norm([p.title,p.room,subtitle(p)].join(' ')).includes(w)))
   .sort((a,b)=>Number(b.room===search.value)-Number(a.room===search.value)||a.title.localeCompare(b.title,'ru',{numeric:true}));
  count.textContent=rows.length?'Найдено · '+rows.length:'Ничего не найдено. Проверьте этаж или измените поиск.';
  if(!rows.length)count.append(button('Сбросить поиск и фильтры',()=>{search.value='';category='';limit=false;selected=null;center=null;scale=1;root.classList.remove('has-place');render();search.focus()}));
  list.replaceChildren(...rows.map(p=>{const b=button(p.title,()=>select(p));b.append(make('small',subtitle(p)));b.setAttribute('aria-pressed',p===selected);return b}));
 }
 search.oninput=results;
 search.onkeydown=e=>{if(e.key==='Enter')list.firstElementChild?.click();if(e.key==='ArrowDown'){e.preventDefault();list.firstElementChild?.focus()}};
 function choices(parent,options,current,fn){
  parent.replaceChildren(...options.map(([value,text])=>{const b=button(text,()=>fn(value));b.setAttribute('aria-pressed',current===value);return b}));
 }
 function frame(){
  const pts=selected&&scale>1?[selected.point]:floor.outline;
  const xs=floor.outline.map(p=>p[0]),ys=floor.outline.map(p=>p[1]);
  const w=(Math.max(...xs)-Math.min(...xs)+4)/scale,h=(Math.max(...ys)-Math.min(...ys)+4)/scale;
  const [x,y]=center||(pts.length===1?pts[0]:[(Math.max(...xs)+Math.min(...xs))/2,(Math.max(...ys)+Math.min(...ys))/2]);
  drawing.setAttribute('viewBox',[x-w/2,y-h/2,w,h].join(' '));
  drawing.style.touchAction='none';
 }
 const contacts=new Map();
 let drag=null,moved=false;
 function gesture(){
  const [a,b=a]=contacts.values();
  if(!a)return null;
  return [(a[0]+b[0])/2,(a[1]+b[1])/2,Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))];
 }
 drawing.onpointerdown=e=>{
  if(!contacts.size)moved=false;
  contacts.set(e.pointerId,[e.clientX,e.clientY]);drag=gesture();
 };
 drawing.onpointermove=e=>{
  if(!contacts.has(e.pointerId)||!drag)return;
  contacts.set(e.pointerId,[e.clientX,e.clientY]);
  const [x,y,d]=gesture(),[u,v,old]=drag;
  if(!moved&&Math.hypot(x-u,y-v,d-old)<4)return;
  moved=true;drawing.setPointerCapture(e.pointerId);
  const k=drawing.getScreenCTM().a,box=drawing.viewBox.baseVal;
  scale=Math.max(1,Math.min(8,scale*d/old));
  center=scale===1?null:[box.x+box.width/2+(u-x)/k,box.y+box.height/2+(v-y)/k];
  drag=[x,y,d];frame();
 };
 drawing.addEventListener('click',e=>{if(moved)e.stopPropagation()},true);
 drawing.onpointerup=drawing.onpointercancel=drawing.onlostpointercapture=e=>{contacts.delete(e.pointerId);drag=gesture()};
 for(const [text,factor] of [['− Уменьшить',.5],['+ Приблизить',2],['Весь этаж',0]])controls.append(button(text,()=>{scale=factor?Math.max(1,Math.min(8,scale*factor)):1;if(scale===1)center=null;frame()}));
 function render(){
  choices(tabs,[['','Все'],...available],category,k=>{category=k;render()});
  choices(levels,[[null,'Все этажи'],...floors.map(f=>[f,f.floor+' этаж'])],limit?floor:null,f=>{limit=!!f;floor=f||floor;selected=null;center=null;scale=1;root.classList.remove('has-place');render()});
  results();info.replaceChildren(make('strong',selected?.title||floor.floor+' этаж'));
  if(selected){
   info.append(make('span',subtitle(selected)));
   if(selected.phone){const a=make('a','Набрать '+selected.phone);a.href='tel:'+selected.phone;info.append(a)}
   const from=make('select'),steps=make('span');
   from.setAttribute('aria-label','Начало маршрута у лифта');
   for(const f of floors)from.add(new Option('От лифта '+f.floor+' этажа',f.floor));
   from.value=String(startFloor||floor.floor);
   const directions=()=>{
    const n=Number(from.value),dest=floor.floor;
    const change=n===dest?'':(n<dest?'Поднимитесь':'Спуститесь')+' на '+dest+' этаж. ';
    steps.textContent=change+(selected.path.length?(selected.toRoom?'Синяя линия ведёт от лифта до кабинета. Последний участок уточните на месте.':'От лифта идите по синей линии. Маршрут ориентировочный.'):'Путь от лифта требует проверки. Точка отмечена на плане.');
   };
   steps.setAttribute('aria-live','polite');from.onchange=()=>{startFloor=Number(from.value);directions()};directions();info.append(from,steps);
   if(selected.kind==='room')for(const p of all.filter(p=>p.f===floor&&p.roomId&&p.roomId===selected.roomId&&p.kind!=='room'))info.append(button(p.title,()=>select(p)));
   const url=roomURL(selected);
   info.prepend(button('← К поиску',back));
   if(url)info.append(copy('Ссылка на кабинет',url));
   const feedback=make('details');feedback.append(make('summary','Сообщить об ошибке'));
   const note=make('textarea');note.placeholder='Что нужно исправить?';note.setAttribute('aria-label',note.placeholder);
   const output=make('div');
   const refresh=()=>output.replaceChildren(copy('Скопировать для ИТ',[selected.title,subtitle(selected),url,note.value].filter(Boolean).join('\n')));
   note.oninput=refresh;refresh();feedback.append(make('small','Скопируйте описание и отправьте его в вашу службу поддержки. Автоматической отправки нет.'),note,output);info.append(feedback);
  }else info.append(make('span','Выберите кабинет на схеме или найдите его в списке.'));
  drawing.replaceChildren(svg('polygon',{points:floor.outline.join(' '),fill:'#fff',stroke:'#697e93','stroke-width':.12}),
   svg('path',{d:floor.walls.map(([x,y,u,v])=>'M'+x+' '+y+'L'+u+' '+v).join(''),stroke:'#8c9dad','stroke-width':.13}));
  if(selected?.path.length)drawing.append(svg('polyline',{points:selected.path.join(' '),stroke:'#1265df','stroke-width':.31,'stroke-linejoin':'round',fill:'none'}));
  function pin(point,name,color,fn){
   const g=svg('g',{transform:'translate('+point+')'}),w=Math.max(1.7,name.length*.49+.45);
   g.append(svg('rect',{x:-w/2,y:-.59,width:w,height:1.18,rx:.24,fill:color,stroke:'#fff','stroke-width':.07}));
   const t=svg('text',{'text-anchor':'middle',y:.26,'font-size':.76,'font-weight':650,fill:'white'});t.textContent=name;g.append(t);
   if(fn){g.setAttribute('class','way-pin');g.onclick=fn;const t=svg('title',{});t.textContent=name;g.append(t)}drawing.append(g);
  }
  for(const p of all)if(p.f===floor&&p!==selected&&(p.kind==='room'||p.kind==='printer'&&category==='printer')){
   const [x,y]=p.point,[lx,ly]=floor.lift;
   const pt=Math.abs(x-lx)<1.6&&Math.abs(y-ly)<1?[x+2.1,y]:p.point;
   if(pt!==p.point)drawing.append(svg('line',{x1:x,y1:y,x2:pt[0],y2:pt[1],stroke:'#61788a','stroke-width':.08}));
   pin(pt,p.kind==='room'?p.room:'П','#39516b',()=>select(p));
  }
  const [lx,ly]=floor.lift;
  drawing.append(svg('line',{x1:lx,y1:ly,x2:lx,y2:ly+1.9,stroke:'#00755f','stroke-width':.12}),svg('circle',{cx:lx,cy:ly,r:.25,fill:'#00755f'}));
  pin([lx,ly+1.9],'Лифт','#00755f');
  if(selected)pin(selected.point,selected.room||'Здесь','#1058c8');
  frame();
 }
 const target=all.find(p=>p.kind==='room'&&p.roomId===options.room);
 if(target)select(target);else{render();if(options.room)info.append(make('span','Ссылка устарела. Найдите кабинет по номеру.'))}
}
