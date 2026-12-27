// Run the actual employee layout, viewport and keyboard handlers without a server.
'use strict';
const fs=require('node:fs'),run=require('./browser-probe.cjs');
const css=['site','directory'].map(name=>fs.readFileSync('firebase-host/public/'+name+'.css','utf8')).join('\n');
function staff(css){
 const errors=[],check=(v,msg)=>{if(!v)errors.push(msg)};
 const plans=staffPlans(),floor=n=>plans.find(f=>f.floor===n);
 const room=id=>plans.flatMap(f=>f.places).find(p=>p.roomId===id&&p.kind==='room');
 const destination=floor(5).places.find(p=>p.room==='513'),departure=floor(3).places.find(p=>p.room==='301');
 floor(5).places.push({...room('5-r23'),kind:'person',title:'Тестовый сотрудник',department:'Административно-хозяйственный отдел',phone:'1234'});
 floor(3).places.push({...room('3-r17'),kind:'printer',title:'МФУ у стеклянной перегородки'});
 // A contact can have a phone extension equal to a room number.
 floor(5).places.push({...destination,kind:'person',title:'Тестовый контакт',phone:'313'});
 const original=JSON.stringify(plans);
 const by=(e,t)=>[...e.querySelectorAll('button')].find(b=>b.textContent===t);
 const box=e=>e.getBoundingClientRect();
 function open(w,h,id='',data=plans,lift,resume){
  const frame=document.createElement('iframe');frame.width=w;frame.height=h;document.body.append(frame);
  const win=frame.contentWindow,doc=win.document,s=doc.createElement('script'),style=doc.createElement('style');
  s.textContent=[directoryData,between,showDirectory].join('\n');style.textContent=css;doc.head.append(style,s);
  doc.body.innerHTML='<section id="workspace"><header><strong>Энергострой</strong><span>Сотрудник</span><button id="logout">Выйти</button></header><section id="staff"></section></section>';
  const view=doc.querySelector('#staff'),origin='https://test.invalid';
  const qr=new URL(origin+'/#room='+encodeURIComponent(id));
  // Match the host: the login input stays focused until the directory is mounted.
  const gate=doc.createElement('input'),mount=view.parentNode,tasks=[],defer=win.queueMicrotask;
  view.remove();doc.body.append(gate);gate.focus();win.queueMicrotask=fn=>tasks.push(fn);
  let state;
  try{state=win.showDirectory(view,data,'Обновлено 01.01.2026, 12:00:00',{origin,room:new URLSearchParams(qr.hash.slice(1)).get('room'),lift,resume})}
  catch(e){frame.remove();throw e}
  mount.append(view);gate.hidden=true;win.queueMicrotask=defer;for(const fn of tasks)fn();gate.remove();
  const get=sel=>view.querySelector(sel),q=get('input'),list=get('.way-list'),info=get('.way-info');
  const search=value=>{q.value=value;q.dispatchEvent(new Event('input'));return list.firstElementChild};
  const key=(key,extra={})=>doc.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...extra}));
  const click=b=>{b.focus();b.click()};
  const from=value=>{const el=info.querySelector('select');el.focus();el.value=value;el.onchange()};
  check(doc.documentElement.scrollWidth<=w+1&&view.scrollWidth<=w+1,'wide page '+w);
  return {view,doc,q,list,info,search,key,click,from,get,state,close:()=>frame.remove()};
 }
 // The public plan may contain only rooms. A hidden category bar must not reserve a row.
 const bare=staffPlans().map(f=>({...f,places:f.places.filter(p=>p.kind==='room')}));
 for(const [w,h] of [[320,568],[568,320]]){
  const first=open(w,h,'',plans,'3');
  first.click(by(first.view,'Да, к поиску'));first.click(by(first.view,'5 этаж'));
  first.click(first.search('513'));
  const saved=first.state.snapshot();first.close();
  const updated=open(w,h,'',plans,undefined,saved);
  const banner=updated.doc.createElement('div');banner.id='staff-update';
  banner.textContent='Не удалось проверить обновления. Открыта прежняя версия.';
  updated.view.before(banner);
  check(updated.q.value==='513'&&updated.get('.way-route select').value==='3'&&updated.get('polyline')&&
   box(updated.get('svg')).height>90&&box(updated.get('.way-buttons')).bottom<=h+1,'refresh obscured route '+w);
  updated.click(by(updated.info,'← К поиску'));
  check(updated.get('.way-levels [aria-pressed=true]').textContent==='5 этаж'&&
   updated.get('.way-lift.is-set select').value==='3'&&box(updated.list).height>=60,'refresh lost start or floor '+w);
  updated.click(by(updated.view,'Сбросить'));updated.click(updated.search('доб. 313'));
  const contact=updated.state.snapshot();updated.close();
  const duplicate=structuredClone(plans),level=duplicate.find(f=>f.floor===5);
  level.places.push({...level.places.find(p=>p.phone==='313'),phone:'314'});
  const stale=open(w,h,'',duplicate,undefined,contact);
  check(stale.state.lostDestination&&!stale.get('.way-lift')&&!stale.get('polyline')&&stale.q.value==='доб. 313','ambiguous destination restored '+w);
  stale.close();
 }
 // Re-selecting a destination by row or by pin must not reroute from a default lift.
 for(const [w,h,mode,leg] of [[1366,768,'row',0],[1366,768,'row',1],[1366,768,'pin',1],[320,568,'pin',1]]){
  const app=open(w,h),{get,click,search,from}=app;
  click(search('513'));from(departure.roomId);
  if(leg)click(get('.way-legs').lastElementChild);
  const path=get('polyline').getAttribute('points');
  if(mode==='row')click(get('.way-list [aria-pressed=true]'));
  else get('.way-tag-target').dispatchEvent(new MouseEvent('click',{bubbles:true}));
  check(get('.way-route select')?.value===departure.roomId&&
   get('.way-legs')?.children[leg].getAttribute('aria-pressed')==='true'&&get('polyline')?.getAttribute('points')===path,
   're-selected destination changed route '+mode+' '+leg+' '+w);
  app.close();
 }
 // Choosing a colleague or a shared printer inside a room refines the destination.
 for(const [w,h] of [[320,568],[568,320],[1366,768]]){
  const data=structuredClone(bare);
  const title='Дежурный',printer='Печать';
  data.find(f=>f.floor===5).places.push({...destination,kind:'person',title,toRoom:true,phone:'1234'},
    {...destination,kind:'printer',title:printer,printerKind:'МФУ',toRoom:true});
  for(const [leg,contact] of [[0,title],[1,printer]]){
   const app=open(w,h,'',data),{info,get,click,search,from}=app;
   check(search(contact).textContent.includes('Только до кабинета'),'partial route absent from result '+w);
   click(search('513'));from(departure.roomId);
   const legs=()=>get('.way-legs');
   if(leg)click(legs().lastElementChild);
   const route=()=>get('.way-route select'),prior=get('polyline').getAttribute('points');
   get('.way-more').open=true;click(by(info,contact));
   check(route()?.value===departure.roomId&&legs()?.children[leg].getAttribute('aria-pressed')==='true'&&
    get('polyline')?.getAttribute('points')===prior,'lost start or leg on refinement '+leg+' '+w);
   check(info.textContent.includes('Только до кабинета')&&info.scrollWidth<=info.clientWidth+1,'partial route card '+w);
   check(route().title.includes('301')&&box(route()).width>110,'start missing in narrow route '+w);
   from(destination.roomId);
   check(/кабинет/i.test(get('.way-steps').textContent)&&!info.textContent.includes('Вы у цели'),'false arrival at room '+w);
   click(by(info,'Закрыть маршрут'));
   check(info.textContent.includes('Только до кабинета'),'partial route hidden outside directions '+w);
   click(by(info,'← К поиску'));click(search('513'));from('4');
   get('.way-more').open=true;click(by(info,contact));
   check(route().value==='4'&&get('.way-steps').textContent.includes('Поднимитесь'),'lost manual lift '+w);
   click(by(info,'← К поиску'));click(search('301'));
   check(route().value==='3','old start leaked into another search '+w);
   app.close();
  }
 }
 // A scanned lift is only a suggestion. Keep the room link and ordinary visits unchanged.
 for(const [id,lift,data] of [['',undefined],['',''],['','03'],['',3],['','3 '],['','6'],['','3',bare.slice(1)],[destination.roomId,'3'],['3-r999','4']]){
  const app=open(390,844,id,data,lift);
  check(!app.get('.way-lift'),'unexpected lift prompt '+id+' '+lift);
  if(id===destination.roomId)check(app.get('.way-route select')?.value==='5'&&!app.info.textContent.includes('Поднимитесь'),'room QR takes precedence');
  app.close();
 }
 for(const [w,h,lift] of [[320,568,'3'],[390,844,'4'],[568,320,'5'],[768,800,'4'],[1280,800,'3']]){
  const app=open(w,h,'',plans,lift),{doc,q,view,list,info,get,click,search,key}=app;
  const panel=get('.way-lift'),accept=panel&&by(panel,'Да, к поиску');
  check(accept&&doc.activeElement===accept&&!get('polyline'),'lift not offered before search '+w);
  if(!accept){app.close();continue}
  const start=panel.querySelector('select'),route=()=>info.querySelector('select'),steps=()=>get('.way-steps')?.textContent;
  const change=value=>{start.value=value;start.dispatchEvent(new Event('change'))};
  check(start.value===lift&&box(accept).bottom<=h&&panel.scrollWidth<=panel.clientWidth+1,'suggested lift '+w);
  check(get('.way-title strong').textContent===lift+' этаж','QR and floor preview disagree '+w);
  if(lift==='4')change('3');
  click(accept);
  check(doc.activeElement===q&&get('.way-levels [aria-pressed=true]').textContent==='Все этажи','start applied as destination filter '+w);
  check(box(list).height>=65&&box(list).top+60<=h&&panel.scrollWidth<=panel.clientWidth+1,'lift blocks first result '+w);
  check(Math.abs(box(q).height-box(q.parentElement).height)<2,'search icon misaligned beside lift '+w);
  search('513');key('Enter');
  const first=lift==='5'?'5':'3';
  check(route()?.value===first&&get('polyline')&&get('.way-tag-target text')?.textContent==='513'&&steps().includes('Поднимитесь')===(first!=='5'),'wrong lift for 513 '+w);
  click(by(info,'← К поиску'));change('5');
  click(search('301'));
  check(route()?.value==='5'&&steps().includes('Спуститесь на 3 этаж')&&get('polyline'),'descending route '+w);
  app.from('4');key('Escape');click(by(info,'Маршрут · Бета'));
  check(route()?.value==='4'&&start.value==='4','lift changed in route lost on reopen '+w);
  click(by(info,'← К поиску'));click(search('313 угловая'));
  check(route()?.value==='4'&&get('.way-warning')&&!get('polyline'),'invented route to 313 '+w);
  click(by(info,'← К поиску'));click(by(panel,'Сбросить'));click(search('513'));
  check(!get('.way-lift')&&route()?.value==='5','lift stuck after reset '+w);
  app.close();
 }
 for(const action of ['ignore','skip','escape','pin']){
  const app=open(390,844,'',bare,'4'),{get,view,click,search,key}=app,panel=get('.way-lift');
  if(!panel){app.close();continue}
  if(action==='skip')click(by(panel,'Пропустить'));
  if(action==='escape')key('Escape');
  if(action==='pin'){
   click(by(panel,'Да, к поиску'));click(by(view,'3 этаж'));click(get('.way-show-map'));
   const pin=get('.way-pin[tabindex="0"]');pin.focus();key('Enter');
   check(get('.way-route select')?.value==='4'&&get('polyline'),'pin ignores confirmed lift');
  }else{
   click(search('513'));
   check(!get('.way-lift')&&get('.way-route select')?.value==='5','lift applied without confirmation '+action);
  }
  app.close();
 }
 const liftApp=open(1024,700,'',plans,'3');
 if(liftApp.get('.way-lift')){
  const {doc,view,q,get,info,search,click,from}=liftApp;
  click(by(view,'Да, к поиску'));
  const panel=get('.way-lift'),picker=panel.querySelector('select');
  for(const el of panel.children)el.style.fontSize='20px';
  check(panel.scrollWidth<=panel.clientWidth+1,'large text cuts off lift controls');
  click(search('1234'));
  check(get('a')?.getAttribute('href')==='tel:1234'&&info.textContent.includes('Поднимитесь на 5 этаж'),'contact route from lift');
  const message=get('textarea');message.value='Уточнение';
  picker.focus();picker.value='5';picker.dispatchEvent(new Event('change'));
  check(doc.activeElement===picker&&get('.way-route select').value==='5'&&!info.textContent.includes('Поднимитесь')&&get('textarea').value===message.value,'editing start loses route context');
  from(departure.roomId);
  check(!get('.way-lift')&&get('.way-legs'),'room origin still shows lift prompt');
  click(by(info,'← К поиску'));click(search('513'));
  check(!q.hasAttribute('aria-description')&&get('.way-route select').value==='5','previous QR overrides a room origin');
 }
 liftApp.close();
 const compact=open(568,320,'',bare);
 check(compact.get('.way-kinds').hidden&&box(compact.list).height>=120,'unused space below results');
 const rotate=(button,width,expected)=>{
  button.focus();
  compact.doc.defaultView.frameElement.width=width;
  check(!box(button).width,'old control still visible on rotation');
  // The synchronous probe ends before the browser dispatches focusout on a hidden element.
  button.dispatchEvent(new FocusEvent('focusout',{bubbles:true}));
  check(compact.doc.activeElement===expected,'rotation lost focus on '+(expected.getAttribute('class')||expected.tagName)+' '+width);
 };
 const browse=compact.get('.way-show-map');
 rotate(browse,1024,compact.get('svg'));rotate(compact.get('svg'),568,browse);
 compact.click(browse);
 const fifth=by(compact.info,'5 этаж'),filter=by(compact.view,'5 этаж');
 rotate(fifth,1024,filter);rotate(filter,568,fifth);
 compact.click(by(compact.info,'← К поиску'));
 compact.doc.defaultView.frameElement.width=1024;
 compact.click(compact.search('513'));
 rotate(compact.q,568,compact.info);
 compact.close();
 const large=open(320,660);
 for(const b of large.view.querySelectorAll('.way-levels button,.way-kinds button'))b.style.fontSize='20px';
 check([...large.view.querySelectorAll('.way-levels button,.way-kinds button')].every(b=>b.scrollWidth<=b.clientWidth+1),'overlapping filters with larger text');
 large.close();
 for(const [w,h,kind] of [[320,568,'printer'],[568,320,'person'],[941,420,'person']]){
  const data=structuredClone(bare),title='Дежурная служба технической поддержки производственного оборудования филиала';
  data.find(f=>f.floor===5).places.push({...destination,kind,title,department:'Профессиональный специализированный производственный отдел технического сопровождения',toRoom:true});
  const app=open(w,h,'',data),{info,get}=app;
  app.click(app.search('Дежурная'));
  if(box(app.list).width)check(box(app.list.firstElementChild).top>=box(app.list).top-1,'top of long result clipped '+w);
  app.from(departure.roomId);
  check(info.scrollHeight<=info.clientHeight+1&&info.scrollWidth<=info.clientWidth+1&&box(get('svg')).height>=120,'route hides contact or map '+w);
  get('.way-more').open=true;
  const full=get('.way-title strong');
  check(full.textContent===title&&app.doc.defaultView.getComputedStyle(full).webkitLineClamp==='none','expanded title '+w);
  app.close();
 }
 for(const [w,h] of [[320,568],[390,844],[568,320],[640,360],[761,390],[768,800],[844,390],[1024,600],[1440,900]]){
  const app=open(w,h),{view,doc,q,list,info,search,key,click,from,get}=app;
  check(box(list).height>=66&&box(list).top+66<=h,'results unreachable '+w);
  check(search('каб. 511').textContent.includes('512')&&search('кабинет №512').textContent.includes('511'),'door sign '+w);
  search('313');check(list.textContent.includes('стеклянной')&&list.textContent.includes('Угловая часть'),'313 '+w);
  search('323');check(list.textContent.includes('304')&&list.textContent.includes('310'),'323 '+w);
  click(search('1234'));check(get('a')?.getAttribute('href')==='tel:1234','extension '+w);
  click(by(info,'← К поиску'));check(q.value==='1234'&&doc.activeElement===q,'return to query '+w);
  search('513');click(by(view,'5 этаж'));
  check(doc.activeElement===by(view,'5 этаж'),'focus after floor change '+w);
  q.focus();key('ArrowDown');check(doc.activeElement===list.firstElementChild,'arrow navigation '+w);
  doc.activeElement.click();check(view.contains(doc.activeElement),'focus after selection '+w);
  key('Escape');check(!get('polyline')&&view.classList.contains('has-place'),'close route '+w);
  key('Escape');check(doc.activeElement===q&&!view.classList.contains('has-place'),'return focus '+w);
  click(search('513'));from(departure.roomId);
  const legs=()=>get('.way-legs'),steps=()=>info.querySelector('span:last-of-type');
  check(legs()&&get('polyline')&&steps().textContent.includes('Поднимитесь на 5 этаж'),'departure '+w);
  check(list.firstElementChild?.textContent.includes('513'),'route dropped floor filter '+w);
  check(box(steps()).bottom<=box(info).bottom+1&&box(legs()).top>=box(info).top-1,'route guidance clipped '+w);
  check(box(get('.way-map .way-buttons')).bottom<=h+1,'clipped zoom controls '+w);
  const note=info.querySelector('textarea');note.value='Описание неточности';note.dispatchEvent(new Event('input'));
  click(legs().lastElementChild);
  check(info.querySelector('textarea').value===note.value,'message lost on next floor '+w);
  check(doc.activeElement===legs().lastElementChild&&!steps().textContent.includes('Поднимитесь')&&get('polyline'),'arrival or lost focus '+w);
  key('k',{code:'KeyK',ctrlKey:true});check(doc.activeElement===q&&q.value==='513','keyboard return '+w);
  click(search('512'));check(!info.querySelector('textarea').value,'wrong contact feedback '+w);
  click(by(info,'← К поиску'));click(by(view,'3 этаж'));click(search('315'));
  const lift=box(get('.way-tag-lift')),target=box(get('.way-tag-target'));
  check(lift.width&&target.width&&(lift.bottom<=target.top||lift.top>=target.bottom||lift.right<=target.left||lift.left>=target.right),'lift hidden near 315 '+w);
  app.close();
 }
 for(const [w,h] of [[320,568],[1280,800]]){
  const app=open(w,h),{view,doc,q,list,info,search,key,click}=app;
  const titles=()=>[...list.children].map(b=>b.firstChild.textContent);
  for(const [scope,first] of [['Все этажи','301'],['3 этаж','301'],['4 этаж','400'],['5 этаж','500']]){
   click(by(view,scope));
   const names=titles(),offices=names.filter(s=>s.startsWith('Кабинет '));
   check(names[0]==='Кабинет '+first&&names.slice(0,offices.length).every((s,i)=>s===offices[i]),'non-office first '+scope);
   check(offices.every((s,i)=>!i||Number(s.split(' ')[1])>=Number(offices[i-1].split(' ')[1])),'room order '+scope);
  }
  click(by(view,'Все этажи'));search('WC');
  check(list.textContent.includes('Туалет')&&list.textContent.includes('Санузел')&&!list.textContent.includes('Душевая'),'WC search');
  check(list.textContent.includes('520')&&list.textContent.includes('521'),'WC zones on floor 5');
  for(const query of ['туалет','санузел','туалеты','санузлы']){
   search(query);
   check(list.textContent.includes('Туалет')&&list.textContent.includes('Санузел')&&!list.textContent.includes('Душевая'),'facility synonym '+query);
  }
  check(search('душ')?.textContent.includes('Душевая')&&!list.textContent.includes('Туалет'),'shower search');
  for(const query of ['принтер','принтеры','МФУ']){
   search(query);
   check(list.children.length===1&&list.firstChild.firstChild.textContent==='МФУ у стеклянной перегородки','print category '+query);
  }
  for(const query of ['кабинет № 511','каб. 512','511/512','512 / 511','№ 512']){
   check(search(query)?.textContent.includes('На двери 511'),'door alias '+query);
  }
  click(by(view,'3 этаж'));search('513');
  const expand=by(view,'Показать все совпадения');
  check(expand&&!list.children.length,'other floor suggestion');
  if(expand)click(expand);
  check(q.value==='513'&&list.textContent.includes('513')&&doc.activeElement===q,'recover search without losing query');
  for(const query of ['5 этаж кабинет 503','этаж 5, 503','503 на 5 этаже','на 5-м этаже 503']){
   q.focus();search(query);key('Enter');
   check(info.querySelector('strong').textContent==='Кабинет 503','floor outranked exact room '+query);
   if(view.classList.contains('has-place'))click(by(info,'← К поиску'));
  }
  search('3 этаж');
  check(list.children.length&&[...list.children].every(b=>b.querySelector('small').textContent.startsWith('3 этаж'))&&
   info.querySelector('strong').textContent==='3 этаж','floor-only query leaks other floors');
  search('3 этаж 513');q.focus();key('Enter');
  const elsewhere=by(view,'Показать все совпадения');
  check(!list.children.length&&!view.classList.contains('has-place')&&elsewhere&&view.textContent.includes('3-м этаже'),'room digits mistaken for floor');
  if(elsewhere)click(elsewhere);
  check(q.value==='513'&&list.firstElementChild?.textContent.includes('513')&&doc.activeElement===q,'repeat without typed floor');
  check(search('319')?.textContent.includes('Туалет'),'exact facilities search');
  q.focus();key('Escape');
  check(!q.value&&doc.activeElement===q&&titles()[0]==='Кабинет 301','Escape clears search '+w);
  for(const [query,hint] of [['313','Угловая часть'],['каб. 313','Угловая часть'],['323','310'],['коридор 323','310'],
   ['3 этаж 313','Угловая часть'],['3 этаж 323','310'],['3 этаж коридор 323','310']]){
   search(query);q.focus();key('Enter');
   check(!view.classList.contains('has-place')&&doc.activeElement===list.firstElementChild&&view.textContent.includes('Выберите зону'),'ambiguous Enter '+query);
   if(view.classList.contains('has-place')){click(by(info,'← К поиску'));continue}
   key('ArrowDown');check(doc.activeElement===list.children[1],'zone navigation '+query);
   doc.activeElement.click();
   check(info.textContent.includes(hint),'zone choice '+query);click(by(info,'← К поиску'));
  }
  search('313');q.focus();key('ArrowDown');doc.activeElement.click();
  check(info.textContent.includes('стеклянной'),'explicit first zone');click(by(info,'← К поиску'));
  for(const [query,label] of [['513','513'],['313 угловая','Угловая часть'],['511','512'],['1234','Набрать 1234'],['доб. 313','Набрать 313'],['доб. 313 на 5-м этаже','Набрать 313']]){
   q.focus();search(query);key('Enter');check(info.textContent.includes(label),'direct Enter '+query);
   if(view.classList.contains('has-place'))click(by(info,'← К поиску'));
  }
  click(by(view,'Коллеги'));q.focus();search('313');key('Enter');
  check(info.querySelector('a')?.getAttribute('href')==='tel:313','explicit contact category');
  app.close();
 }
 for(const [id,hint] of [['3-r17','стеклянной'],['3-r24','Угловая часть'],['3-r6','304'],['3-r21','310'],['5-r23','На двери 511']]){
  const app=open(390,844,id);
  check(app.info.textContent.includes(hint),'wrong deep link '+id);
  check(app.doc.activeElement===app.info,'lost keyboard focus after QR login '+id);
  if(id==='3-r24')check(!app.get('polyline')&&!app.info.textContent.includes('МФУ')&&app.info.textContent.includes('не подтверждён'),'unverified corner or wrong printer');
  app.close();
 }
 for(const [to,from,label] of [['3-r24',destination.roomId,'313'],[destination.roomId,'3-r24','513']]){
  const app=open(390,844,to,bare);
  app.from(from);
  check(!app.get('polyline')&&!app.get('.way-legs')&&app.get('.way-warning')&&app.get('.way-tag-target text')?.textContent===label,'lost target on unconfirmed route to '+to);
  const origins=[...app.get('select').options].filter(o=>o.text.includes('Коридор 323'));
  check(origins.length===2&&origins[0].text!==origins[1].text,'ambiguous corridor origins');
  if(to===destination.roomId){
   app.from(departure.roomId);check(app.get('polyline')&&app.get('.way-legs')&&!app.get('.way-warning'),'cannot recover with another origin');
  }
  app.close();
 }
 for(const [w,h] of [[390,844],[1024,600]]){
  const app=open(w,h,departure.roomId),map=app.get('svg'),shape=app.get('polygon');
  app.click(by(app.view,'Весь этаж'));
  const r=box(map),x=Math.round(r.left+r.width*.31),y=Math.round(r.top+r.height*.42);
  const initial=map.getScreenCTM(),point=()=>new DOMPoint(x,y).matrixTransform(map.getScreenCTM().inverse());
  let anchor=point();
  // Synthetic touches do not get native capture. Chrome hands it from the polygon to the SVG.
  const captured=new Set();
  map.setPointerCapture=id=>captured.add(id);map.hasPointerCapture=id=>captured.has(id);
  const send=(type,id,dx,dy=0,target=map)=>{
   if(type==='pointerup'||type==='pointercancel'||type==='lostpointercapture'&&target===map)captured.delete(id);
   target.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:'touch',pointerId:id,clientX:x+dx,clientY:y+dy}));
  };
  const verify=(label,scale,dx=0,dy=0)=>{
   const m=map.getScreenCTM(),p=anchor.matrixTransform(m),error=Math.hypot(p.x-x-dx,p.y-y-dy);
   check(error<.1&&Math.abs(m.a/initial.a-scale)<.001,label+' '+w+' drift '+error.toFixed(1)+'px at '+(m.a/initial.a).toFixed(2)+'x');
  };
  send('pointerdown',1,-25,0,shape);send('pointerdown',2,25,0,shape);
  send('pointermove',2,36,0,shape);send('pointermove',1,-36,0,shape);
  verify('off-center pinch',1.44);
  for(const id of [1,2])send('lostpointercapture',id,0,0,shape);
  send('pointermove',2,50);send('pointermove',1,-50);verify('capture transfer',2);
  send('pointermove',2,65,12);send('pointermove',1,-35,12);verify('two-finger pan',2,15,12);
  send('pointerup',2,65,12);send('pointermove',1,-25,20);verify('one finger left',2,25,20);
  send('pointercancel',1,-25,20);send('pointermove',1,0);verify('cancel',2,25,20);
  send('pointerdown',3,0);send('pointermove',3,10);send('lostpointercapture',3,10);send('pointermove',3,30);
  verify('lost capture',2,35,20);
  for(const [zoom,dx] of [[1,-15],[8,15]]){
   app.click(by(app.view,'Весь этаж'));
   for(let i=1;i<zoom;i*=2)app.click(by(app.view,'+ Приблизить'));
   anchor=point();
   send('pointerdown',1,-25);send('pointerdown',2,25);
   send('pointermove',2,25+dx);send('pointermove',1,-25+dx);
   verify('pan at '+zoom+'x',zoom,zoom===1?0:dx);
   send('pointerup',1,-25+dx);send('pointerup',2,25+dx);
  }
  // At 8× the view may only contain a corridor. Tap a visible, different target.
  app.click(by(app.view,'Весь этаж'));
  const pin=[...map.querySelectorAll('.way-pin')].find(p=>box(p).width&&p.querySelector('text').textContent!==departure.room);
  const tap=()=>pin.dispatchEvent(new MouseEvent('click',{bubbles:true}));
  const title=()=>app.info.querySelector('strong').textContent,prior=title();
  tap();check(title()===prior,'accidental tap after drag '+w);
  send('pointerdown',4,0,0,pin);send('pointerup',4,0,0,pin);tap();
  check(title()!==prior,'pin blocked after gesture '+w);app.close();
 }
 // Browsing, route and search should work without tabbing through the whole building.
 for(const [w,h] of [[360,740],[768,800],[1440,900]]){
  const app=open(w,h),{view,doc,get,list,q,click,search,key,info}=app;
  const tabStops=()=>[...list.children].filter(b=>b.tabIndex===0);
  q.focus();key('ArrowDown');key('ArrowDown');
  check(tabStops().length===1&&tabStops()[0]===doc.activeElement,'long tab loop '+w);
  key('Home');key('ArrowUp');check(doc.activeElement===q,'back to input '+w);
  check(Math.abs(box(by(view,'Все')).top-box(by(view,'Принтеры')).top)<3,'category wraps '+w);
  const map=get('svg'),entry=get('.way-show-map');
  if(w===360){
   check(entry&&box(entry).height>=40&&box(entry).bottom<h,'open plan from first screen');
   if(!entry){app.close();continue}
   click(entry);
   check(box(map).height>300&&doc.activeElement===info,'no direct map focus');
  }
  function legible(f){
   const pins=[...map.querySelectorAll('g')].filter(p=>box(p).width>0);
   const minimum=f==='route'?2:5;
   check(pins.length>=minimum&&pins.every(p=>box(p.querySelector('text')).height>=10),'tiny floor labels '+w+' '+f);
   check(!pins.some((a,i)=>pins.slice(i+1).some(b=>{
    const x=box(a),y=box(b);
    return x.left<y.right&&x.right>y.left&&x.top<y.bottom&&x.bottom>y.top;
   })),'overlapping labels '+w+' '+f);
  }
  legible(3);
  map.focus();const fit=map.getAttribute('viewBox');
  key('+');const zoom=map.getAttribute('viewBox');key('ArrowRight');
  check(zoom!==fit&&map.getAttribute('viewBox')!==zoom,'keyboard zoom and pan '+w);
  key('0');check(map.getAttribute('viewBox')===fit,'keyboard reset '+w);
  const toggles=()=>[...map.querySelectorAll('[role=button][tabindex="0"]')];
  check(toggles().length===1,'keyboard access to plan '+w);
  if(toggles().length){
   const first=toggles()[0];
   first.focus();key('+');
   check(doc.activeElement===first&&box(first).width>0&&first.tabIndex===0,'zoom lost focused pin '+w);
   map.focus();key('0');
   first.focus();key('ArrowRight');
   check(doc.activeElement!==first&&box(doc.activeElement).left>box(first).left,'directional pin focus '+w);
   key('End');
   check(toggles().length===1&&doc.activeElement!==first&&doc.activeElement===toggles()[0],'pin focus '+w);
   const choice=doc.activeElement.getAttribute('aria-label');
   key('Enter');
   check(doc.activeElement===info&&choice?.includes(info.querySelector('strong').textContent),'pin Enter '+w);
   click(by(info,'← К поиску'));
   if(w===360)click(entry);
  }
  const fifth=by(w===360?info:view,'5 этаж');
  check(fifth&&box(fifth).width>0,'floor switch on map '+w);
  if(fifth){click(fifth);legible(5);check(doc.activeElement.textContent==='5 этаж','floor focus '+w)}
  if(w===360){
   click(by(info,'← К поиску'));
   check(doc.activeElement===q&&!view.classList.contains('has-place'),'direct map return');
   click(by(view,'5 этаж'));click(entry);click(by(info,'3 этаж'));click(by(info,'← К поиску'));
   check(get('.way-levels [aria-pressed=true]').textContent==='3 этаж'&&list.firstElementChild.textContent.includes('301'),'explicit floor on map disagrees with search');
  }
  click(by(view,'Все этажи'));click(search('1234'));app.from(departure.roomId);
  check(info.scrollHeight<=info.clientHeight+1&&info.scrollWidth<=info.clientWidth+1,'hidden route content '+w);
  check(box(map).height>=280&&box(map).bottom<=h,'route map size '+w);
  legible('route');
  function direction(label){
   const line=map.querySelector('polyline'),arrow=get('.way-direction');
   if(!arrow||!box(arrow).width){check(false,'missing direction '+label+' '+w);return}
   const m=arrow.transform.baseVal.consolidate().matrix;
   const valid=[...line.points].some((p,i)=>{
    if(!i)return false;
    const a=line.points[i-1],dx=p.x-a.x,dy=p.y-a.y;
    return Math.hypot((p.x+a.x)/2-m.e,(p.y+a.y)/2-m.f)<.01&&m.a*dx+m.b*dy>0;
   });
   check(valid,'wrong direction '+label+' '+w);
  }
  direction('departure');click(get('.way-legs').lastElementChild);direction('arrival');
  app.close();
 }
 const linked=open(1440,900,destination.roomId);
 const item=box(linked.get('.way-list button[aria-pressed=true]')),bounds=box(linked.list);
 check(item.top>=bounds.top&&item.bottom<=bounds.bottom,'selected item invisible after QR login');
 linked.close();
 const stale=open(320,568,'3-r999');
 check(stale.view.querySelector('aside').textContent.includes('Ссылка устарела')&&!stale.get('polyline'),'stale link hidden below results');
 stale.search('каб. 313');check(!stale.view.textContent.includes('Ссылка устарела'),'stale warning remained after search');
 stale.close();
 const legacy=structuredClone(plans);
 for(const f of legacy){
  delete f.links;delete f.via;
  for(const p of f.places){delete p.roomId;delete p.hint;delete p.sign}
 }
 const old=open(1024,700,destination.roomId,legacy);
 check(old.info.textContent.includes('513')&&old.get('polyline'),'legacy room link');
 old.close();
 const ambiguous=structuredClone(plans);
 ambiguous.flatMap(f=>f.places).find(p=>p.roomId==='3-r24').roomId='3-r17';
 for(const bad of [[],[{floor:3}],[...plans,plans[0]],plans.map(f=>({...f,places:[]})),plans.map(f=>({...f,outline:[]})),plans.map(f=>({...f,lift:[null,0]})),ambiguous]){
  try{
   const failed=open(390,844,'3-r17',bad);
   check(!failed.get('svg')&&failed.view.textContent.includes('ИТ'),'invalid plan not explained');
   failed.close();
  }catch(e){check(e.message.includes('ИТ'),'technical exception instead of directory error')}
 }
 check(JSON.stringify(plans)===original,'source publication modified');
 // Status, public name and equipment class are independent. Simulate both modern
 // and legacy records, including printers sharing a stand and a free-standing one.
 const machines=seats().flatMap(s=>s.profile.devices.filter(d=>d.type==='printer'));
 for(const [i,[publicTitle,printerKind,life]] of [
  ['Альфа','Принтер','Списано'],['Бета','МФУ','В эксплуатации'],
  ['Гамма','Принтер','В эксплуатации'],['Дельта','МФУ','В ремонте'],
  ['Эпсилон','МФУ','Резерв'],['Старая запись','Принтер','На складе'],
  ['Омега','',''],['МФУ на табличке','Принтер','']
 ].entries())Object.assign(machines[i],{publicTitle,printerKind,life,serial:'PRIVATE-123'});
 Object.assign(machines[6],{name:'MFP Test',model:'PRIVATE-MODEL'});
 const legacyPrinter=machines[6];
 editing=true;
 const oldTitle=machines[8];
 Object.assign(oldTitle,{publicTitle:'МФУ на площадке',name:'',model:'',printerKind:'',life:''});
 const fields=document.createElement('div');
 staffFields(fields,oldTitle,false);
 check(fields.querySelector('[data-record=printerKind]')?.value==='','printer class unavailable on legacy card');
 publicationEditor();
 const share=root.querySelector('dialog[open].share-editor');
 const sharingRow=title=>[...share.querySelectorAll('.share-row')].find(row=>row.querySelector('input:not([type=checkbox])')?.value===title);
 check(sharingRow('Альфа').textContent.includes('Списано')&&sharingRow('Дельта').textContent.includes('В ремонте'),'explain excluded printers to IT');
 const oldKind=sharingRow('Омега').querySelector('select');
 check(oldKind?.value==='МФУ','legacy printer class missing');
 sharingRow(oldTitle.publicTitle).querySelector('input:not([type=checkbox])').value='Площадка';
 sharingRow('Омега').querySelector('input:not([type=checkbox])').value='Север';
 if(oldKind)oldKind.value='Принтер';
 share.applyDraft();editing=false;
 check(legacyPrinter.publicTitle==='Север'&&legacyPrinter.printerKind==='Принтер','cannot correct a legacy printer class');
 check(oldTitle.printerKind==='МФУ'&&oldTitle.publicTitle==='Площадка','renaming a legacy MFP lost its class');
 oldTitle.publicTitle='';
 check(machines[0].publicTitle==='Альфа','temporarily unavailable title lost');
 const hidden=[],published=staffPlans(hidden),safe=directoryData(published),publicText=JSON.stringify(safe);
 check(hidden.length===4&&['Альфа','Дельта','Эпсилон','Старая запись','PRIVATE-','В эксплуатации'].every(s=>!publicText.includes(s)),'inactive equipment or private fields published');
 const publicPrinters=safe.flatMap(f=>f.places.filter(p=>p.kind==='printer'));
 check(publicPrinters.length===4&&publicPrinters.find(p=>p.title==='Бета')?.printerKind==='МФУ','missing public printer class');
 const sample=open(390,844,'',safe);
 const titles=query=>{sample.search(query);return [...sample.list.children].map(b=>b.firstChild.textContent)};
 for(const q of ['МФУ','mfp'])check(titles(q).join()==='Бета','false printer match '+q);
 check(titles('принтер').length===4&&titles('обычный принтер').length===3,'general vs print-only search');
 check(titles('Север').length===1&&sample.list.textContent.includes('Принтер'),'printer class missing from result');
 sample.close();
 const before=structuredClone(safe),renamed=before.flatMap(f=>f.places).find(p=>p.title==='Бета');
 renamed.printerKind='Принтер';
 const comparison=document.createElement('div');
 publicationChanges(comparison,before,safe);
 check(comparison.textContent.includes('МФУ')&&comparison.textContent.includes('Бета'),'class change missing in preview');
 const free=addSite({kind:'printer',id:'printer-5-631',floor:5,x:destination.point[0],y:destination.point[1],life:'В ремонте',publicTitle:'Неработающий',customName:'MFP'});
 check(!JSON.stringify(staffPlans()).includes(free.publicTitle),'standalone printer in repair');
 free.life='В эксплуатации';
 check(staffPlans().flatMap(f=>f.places).find(p=>p.title===free.publicTitle)?.printerKind==='МФУ','legacy standalone printer name');
 // A hand-me-down printer on a stand named for its previous MFP has its own identity.
 const desk=addSite({kind:'printer',id:'printer-5-632',floor:5,stand:true,profile:standProfile(),
  x:destination.point[0],y:destination.point[1],customName:'Тумба МФУ',model:'MFP-stand'});
 const plain={...device('printer',1),name:'Лазерный',model:'Laser',publicTitle:'Печать у окна',printerKind:''};
 desk.profile.devices.push(plain);
 check(printerKind(desk,plain)==='Принтер'&&staffPlans().flatMap(f=>f.places).find(p=>p.title===plain.publicTitle)?.printerKind==='Принтер',
  'printer inherited stand name or model');
 desk.customName='Тумба';desk.model='';
 const surveyed=siteById.get('303-Ф91');
 check(printerKind(surveyed,{...plain,uid:'new-printer'})==='Принтер','replacement inherited surveyed MFP type');
 check(printerKind(desk,{...plain,uid:legacyId(surveyed,plain)})==='МФУ','surveyed MFP lost its type after moving');
 const movedFloor={...free,uid:legacyId(surveyed,plain),customName:'',publicTitle:'Печать в холле'};
 check(printerKind(movedFloor)==='МФУ','surveyed MFP lost its type on the floor');
 const oldDevice={...plain,publicTitle:'МФУ в холле'};
 const issued={...printerRecord(desk,oldDevice),publicTitle:''};
 check(printerKind(issued)==='МФУ','clearing old publication on transfer lost the printer class');
 for(const field of ['name','model','publicTitle']){
  const old=plain[field];plain[field]='MFP';
  check(printerKind(desk,plain)==='МФУ','missing legacy printer type from '+field);
  plain[field]=old;
 }
 check(printerKind(desk,{...plain,printerKind:'Принтер',publicTitle:'МФУ'})==='Принтер','explicit printer type overridden');
 return {errors};
}
// The shared browser probe serializes the function. Embed local CSS for the isolated frames.
run(`()=>(${staff})(${JSON.stringify(css)})`);
