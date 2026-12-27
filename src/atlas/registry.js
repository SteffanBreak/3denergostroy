function toolDialog(title){
 const dialog=dom('dialog',null,'atlas-tools'),top=dom('div',null,'atlas-top');
 top.append(dom('h3',title),action('Закрыть',()=>dialog.close()));
 dialog.append(top);dialog.setAttribute('aria-label',title);dialog.onclose=()=>dialog.remove();root.append(dialog);dialog.showModal();
 dialog.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.code==='KeyK'){
 const q=dialog.querySelector('input[type=search]');if(q){e.preventDefault();e.stopPropagation();q.focus();q.select()}}});
 return dialog;
}
function hostRequest(type,data){
 return new Promise((resolve,reject)=>{
  const channel=new MessageChannel(),port=channel.port1;
  const timer=setTimeout(()=>{port.close();reject(Error('Нет ответа сервера.'))},20000);
  port.onmessage=e=>{clearTimeout(timer);port.close();e.data.error?reject(Error(e.data.error)):resolve(e.data)};
  parent.postMessage({type,...data},hosted.origin,[channel.port2]);
 });
}
function exportFile(data){
 if(hosted)return hostRequest('atlas-export',data).catch(e=>status(e.message));
 const url=URL.createObjectURL(new Blob([data.csv||JSON.stringify(data.layout)]));
 const a=dom('a');a.href=url;a.download=data.csv?'atlas.csv':'atlas.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function csvCell(value){
 let s=String(value??'');if(/^[\s\u0000-\u001f]*[=+@-]/.test(s))s="'"+s;
 return '"'+s.replaceAll('"','""')+'"';
}
function inventoryList(){
 const rows=[];
 for(const o of [...seats(),...floorPrinters(),{kind:'stock',floor:'',profile:{devices:stock}}]){
  const devices=o.profile?.devices||[o];
  for(const d of devices){
   const type=d.type||'printer',links=o.kind==='stock'?[]:linksTo(o,o.kind==='printer'&&!o.stand?'printer':diskUnit(d));
   const network=links.map(({o:socket,p})=>[p.switchName,p.switchPort,p.panel,p.patch,objectTitle(socket),p.label,p.to.pc&&connectionPath(o,p.to)].filter(Boolean).join(' → ')+(p.vlan?' · VLAN '+p.vlan:'')).join(' / ');
   rows.push({o,d,type,links,issues:[...(missing(d,type)?[[!d.asset?.trim()&&'Нет инв. №',!d.serial?.trim()&&'Нет серийного №'].filter(Boolean).join(', ')]:[]),...(o.kind!=='stock'&&d.life==='На складе'?['На месте со статусом склада']:[])],values:[o.floor,roomLabel(locationRoom(o)),o.kind==='stock'?'Склад':objectTitle(o),o.profile?.employee,catalog[type].name,d.number,d.customName||d.name,d.model,d.asset,d.serial,d.ip,d.mac,d.life,d.owner,d.cartridges,network,d.uid||legacyId(o,d),d.notes,d.ticket,d.battery,d.power,d.diagonal,d.service,d.checkedOn,d.checkedBy]});
  }
  if(o.kind==='seat'&&!isStand(o)&&legacyComputer(o)){
   const d={type:'legacyPC',number:o.profile.computerNumber||'',ip:o.profile.ip||'',id:0};
   const links=linksTo(o,'seat:pc');
   const network=links.map(({o,p})=>[objectTitle(o),p.label,p.switchName,p.switchPort].filter(Boolean).join(' → ')).join(' / ');
   rows.push({o,d,type:d.type,legacy:true,links,issues:['Связать ПК с устройством'],values:[o.floor,roomLabel(locationRoom(o)),objectTitle(o),o.profile.employee,'ПК · сверить',d.number,'','','','',d.ip,'','','','',network,'pending/'+o.id,'','','','','','','','']});
  }
 }
 for(const [k,name] of [['serial','серийный №'],['asset','инв. №'],['ip','IP'],['mac','MAC'],['number','имя ПК']]){
  const seen=new Map();
  for(const row of rows){
   if(k==='number'&&!row.legacy&&!isComputer(row.d))continue;
   const v=row.d[k]?.trim().toLowerCase();if(!v)continue;
   if(!seen.has(v))seen.set(v,[]);seen.get(v).push(row);
  }
  for(const group of seen.values())if(group.length>1)for(const row of group)row.issues.push('Повтор: '+name);
 }
 return rows;
}
function registry(saved=lastLists.registry){
 const dlg=toolDialog('Реестр техники'),q=dom('input'),floor=dom('select'),type=dom('select'),quality=dom('select');
 let rows=inventoryList();
 q.type='search';q.placeholder='ФИО, номер, IP, картридж или порт';
 floor.add(new Option('Все этажи',''));for(const n of [3,4,5])floor.add(new Option(n+' этаж',n));
 floor.add(new Option('Только склад','stock'));floor.add(new Option('На карте','map'));floor.options[0].text='Все места и склад';
 type.add(new Option('Вся техника',''));type.add(new Option("Все ПК и ноутбуки","pc"));type.add(new Option("ПК для сверки","legacyPC"));for(const [k,v] of Object.entries(catalog))type.add(new Option(v.name,k));
 for(const [v,t] of [['','Все записи'],['issues','Проверить'],['dup','Дубликаты'],['wire','Без привязки порта']])quality.add(new Option(t,v));
 quality.add(new Option('Без инвентарного номера','asset'));
 quality.add(new Option('Устройство без сверки за 90 дней','deviceStale'));
 quality.add(new Option('Кабинет без обхода за 90 дней','stale'));
 const life=dom('select');life.add(new Option('Все статусы',''));
 for(const v of ['В эксплуатации','Резерв','На складе','В ремонте','Списано'])life.add(new Option(v,v));
 const columns=['Этаж','Кабинет','Место','Сотрудник','Тип','Имя ПК / номер','Название','Модель','Инв. №','Серийный №','IP','MAC','Состояние','Ответственный','Картриджи','Подключение','ID','Примечание','Заявка','Замена АКБ','ВА','Диагональ','Обслуживание','Дата сверки','Кто проверил','Проверить'];
 const order=dom('select');columns.forEach((c,i)=>order.add(new Option(c,i)));order.value='1';
 const dir=dom('select');dir.add(new Option('По возрастанию',''));dir.add(new Option('По убыванию','desc'));
 const controls=[q,floor,type,quality,order,life,dir];
 dlg.classList.add('wide-tools');
 field(dlg,'Найти устройство',q);
 const filtering=detailsBox(dlg,'Фильтры и сортировка'),filters=dom('div',null,'atlas-filters');filtering.append(filters);
 for(const [label,c] of [['Где находится',floor],['Тип',type],['Проверка',quality],['Состояние',life],['Сортировка',order],['Порядок',dir]])field(filters,label,c);
 const config=detailsBox(filtering,'Столбцы таблицы'),grid=dom('div',null,'col-options');config.append(grid);
 const active=new Set(Array.isArray(preferences.columns)?preferences.columns:[1,2,3,5,8,10,25]);active.delete(4);
 columns.forEach((c,i)=>{
  if(i===4)return;
  const label=dom('label'),check=dom('input');check.type='checkbox';check.checked=active.has(i);
  check.onchange=()=>{if(check.checked)active.add(i);else active.delete(i);preferences.columns=[...active];savePreferences();refresh()};
  label.append(check,document.createTextNode(c));grid.append(label);
 });
 const count=dom('p'),wrap=dom('div',null,'table-scroll'),table=dom('table'),head=dom('thead'),list=dom('tbody',null,'atlas-list');let shown=[];
 table.setAttribute('aria-label','Техника и записи ПК');table.append(head,list);wrap.append(table);
 count.setAttribute('role','status');
 filters.append(action('Запомнить фильтры',()=>{
  preferences.inventory=controls.slice(1).map(c=>c.value);savePreferences();
  count.textContent='Фильтры и сортировка сохранены для этого браузера. Поисковый текст не сохраняется.';
 }));
 filters.append(action('Сбросить фильтры',()=>{for(const c of controls)c.value=c===order?'1':'';refresh();q.focus()}));
 const value=(r,i)=>String(+i===columns.length-1?r.issues.join(', '):r.values[i]??'');
 const actions=detailsBox(dlg,'Выгрузка и групповые действия');actions.hidden=!!hosted&&hosted.role!=='admin';
 const visibleColumns=()=>[4,...columns.map((_,i)=>i).filter(i=>active.has(i))];
 if(!hosted||hosted.role==='admin'){
  const download=keys=>{
   const data=[keys.map(i=>columns[i]),...shown.map(r=>keys.map(i=>value(r,i)))];
   exportFile({csv:'\ufeff'+data.map(row=>row.map(csvCell).join(';')).join('\r\n')});
  };
  actions.append(action('Скачать выборку CSV · видимые столбцы',()=>download(visibleColumns())));
  actions.append(action('Все столбцы CSV…',()=>{
   const hidden=columns.filter((_,i)=>!visibleColumns().includes(i));
   const warning=hidden.length?' Включая скрытые поля — '+hidden.join(', ')+'.':'';
   askAtlas('Скачать '+columns.length+' столбцов по текущей выборке ('+shown.length+' строк)?'+warning,()=>download(columns.map((_,i)=>i)));
  }));
 }
 let batchEdit=null;
 const revert=action('Отменить назначение',()=>{
  finishEditAction();
  if(!batchEdit||editUndo.at(-1)!==batchEdit){refresh();return}
  batchEdit=null;undoEdit();rows=inventoryList();refresh();
  count.textContent+=' · Назначение отменено.';q.focus({preventScroll:true});
 });
 revert.hidden=true;
 dlg.addEventListener('keydown',e=>{
  if(!revert.hidden&&(e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.code==='KeyZ'&&!e.target.closest('input,select,textarea')){
   e.preventDefault();if(!e.repeat)revert.click();
  }
 });
 if(editing)actions.append(action('Назначить ответственного для выборки…',()=>{
  const targets=shown.filter(r=>!r.legacy);
  if(!targets.length){count.textContent='Нет устройств для изменения.';return}
  const preview=toolDialog('Ответственный · '+targets.length+' устройств'),owner=dom('input');owner.maxLength=200;
  field(preview,'Новый ответственный',owner);
  const apply=action('Применить к выборке',()=>{
   if(!owner.value.trim()){owner.focus();return}
   const before=editUndo.at(-1);
   for(const r of targets){r.d.owner=owner.value.trim();r.values[13]=r.d.owner}
   finishEditAction();
   batchEdit=editUndo.at(-1)!==before?editUndo.at(-1):null;
   preview.close();refreshTerms();renderInspector();refresh();
   count.textContent+=batchEdit?' · Ответственный изменён в черновике.':' · Этот ответственный уже назначен.';
   if(batchEdit)revert.focus();
  });
  preview.append(dom('p','Записи ПК без устройства пропущены. Проверьте все строки. Текущий ответственный будет заменён. Сразу после применения в реестре появится кнопка «Отменить назначение».'));
  for(const r of targets)preview.append(dom('p',[r.values[2],r.values[4],r.d.asset,r.d.serial,r.d.owner||'Не назначен'].filter(Boolean).join(' · ')));
  preview.append(apply);
 }));
 dlg.append(count,revert,wrap);
 function refresh(){
   revert.hidden=!batchEdit||editUndo.at(-1)!==batchEdit;
   const text=normalizeSearch(q.value),words=text.split(' '),exact=exactNetworkQuery(text);
   function matches(row){
    if(!exact){
     const values=normalizeSearch(row.values.concat(row.d.printerKind).join(' '));
     return words.every(w=>values.includes(w));
    }
    if(row.links.some(({o,p})=>exact.blocks?.has(o)||exact.ports?.has(p)))return true;
    // A printed port number can also be an exact asset or serial number.
    return !exact.line&&row.values.some((v,i)=>i!==15&&normalizeSearch(v)===text);
   }
   const applied=[floor,type,quality,life].filter(c=>c.value).map(c=>c.selectedOptions[0].text);
   filtering.firstChild.textContent=['Фильтры, сортировка и столбцы',...applied].join(' · ');
   const stale=r=>r.o.kind!=='stock'&&!(Date.parse(checks[locationRoom(r.o)?.id]?.date)>=Date.now()-90*86400000);
   shown=rows.filter(r=>(!floor.value||(floor.value==='stock'?r.o.kind==='stock':floor.value==='map'?r.o.kind!=='stock':r.o.floor===+floor.value))&&(!type.value||r.type===type.value||type.value==='pc'&&(r.legacy||isComputer(r.d)))&&(!life.value||r.d.life===life.value)&&
    (!quality.value||(quality.value==='deviceStale'?!r.legacy&&deviceOverdue(r.d):quality.value==='stale'?stale(r):quality.value==='asset'?!r.d.asset?.trim():quality.value==='issues'?r.issues.length:quality.value==='dup'?r.issues.some(v=>v.startsWith('Повтор')):r.o.kind!=='stock'&&!r.values[15]&&['legacyPC','tower','laptop','phone','printer'].includes(r.type)))&&
    matches(r)).sort((a,b)=>(dir.value?-1:1)*value(a,order.value).localeCompare(value(b,order.value),'ru',{numeric:true}));
   lastLists.registry={values:controls.map(c=>c.value)};
   const pending=shown.filter(r=>r.legacy).length;
   count.textContent='Устройств в выборке · '+(shown.length-pending)+'   /   Записей ПК для сверки · '+pending+'   /   Строк с замечаниями · '+shown.filter(r=>r.issues.length).length;
   if(!shown.length)count.textContent='Устройств по этим условиям нет. Очистите поиск или сбросьте фильтры.';
   if(pending)count.textContent+='   ·   Записи ПК не увеличивают число устройств. Откройте место в режиме редактирования для сверки.';
   const keys=visibleColumns(),h=dom('tr');
   head.replaceChildren(h);list.replaceChildren();
   for(const i of keys){
    const th=dom('th'),sorted=i===+order.value;th.scope='col';
    if(sorted)th.setAttribute('aria-sort',dir.value?'descending':'ascending');
    th.append(action(columns[i]+(sorted?dir.value?' ↓':' ↑':''),()=>{dir.value=sorted&&!dir.value?'desc':'';order.value=String(i);refresh();head.querySelector('[aria-sort] button')?.focus()}));h.append(th);
   }
   for(const r of shown){
    const label=r.type==='printer'&&r.o.kind!=='stock'?(r.d===r.o?printerKind(r.o):deviceLabel(r.o,r.d)):r.values[4];
    const tr=dom('tr'),b=action(label,()=>{
     if(r.o.kind==='stock'){
      stockCard(r.d,item=>{
       if(!dlg.open)return;
       rows=inventoryList();refresh();
       (list.children[shown.findIndex(row=>row.d===item)]?.querySelector('button')||q).focus();
      });
      return;
     }
     listJump(dlg,'registry',controls,list,b,()=>showInventoryRecord(r.o,r.d,r.legacy));
    });
    b.setAttribute('aria-label',[label,r.values[2],r.values[5],r.values[8]].filter(Boolean).join(' · '));
    tr.onclick=e=>{if(!b.contains(e.target)&&!window.getSelection()?.toString())b.click()};
    for(const i of keys){
     const td=dom('td'),v=value(r,i);td.dataset.label=columns[i];
     if(i===4)td.append(b);else td.textContent=v||'—';
     if(!v)td.className='blank';tr.append(td);
    }
    list.append(tr);
   }
 }
 q.onkeydown=e=>{
  if(e.key==='ArrowDown'&&shown.length){e.preventDefault();list.querySelector('button').focus()}
  if(e.key==='Enter'&&shown.length===1&&!e.isComposing&&!e.repeat){e.preventDefault();list.querySelector('button').click()}
 };
 list.onkeydown=e=>{
  const row=e.target.closest('tr');if(!row||e.isComposing)return;
  if(e.key==='Enter'){e.preventDefault();if(!e.repeat)row.querySelector('button').click();return}
  if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
  e.preventDefault();
  const next=e.key==='Home'?list.firstElementChild:e.key==='End'?list.lastElementChild:
    e.key==='ArrowUp'?row.previousElementSibling:row.nextElementSibling;
  if(next)next.querySelector('button').focus();else if(e.key==='ArrowUp')q.focus();
 };
 if(!saved&&Array.isArray(preferences.inventory))saved={values:['',...preferences.inventory]};
 q.oninput=filters.oninput=refresh;restoreList(saved,controls,list,refresh);
}
function networkList(saved=lastLists.network){
 const dlg=toolDialog('Порты и линии'),q=dom('input'),list=dom('div',null,'atlas-list'),count=dom('p');
 q.type='search';q.placeholder='Розетка, коммутатор, VLAN, состояние';field(dlg,'Поиск по сети',q);dlg.append(count,list);
 const quality=dom('select');for(const [v,t] of [['','Все линии'],['conflict','Повтор порта коммутатора'],['unlinked','Нет привязки'],['free','Свободен по отметке'],['occupied','Занят без привязки'],['unknown','Не проверены']])quality.add(new Option(t,v));
 const label=field(dlg,'Состояние',quality);dlg.insertBefore(label,count);
 const rows=[],controls=[q,quality];
 for(const id of outletOrigins.keys()){
  if(removedOutlets.has(id))continue;
  const o=siteById.get(id);
  for(const p of o.ports){
   const target=p.to&&siteById.get(p.to.seat);
   const name=[o.floor+' этаж',outletTitle(o),p.label,target?objectTitle(target)+' · '+connectionPath(target,p.to):p.availability||'Занятость неизвестна'].join(' · ');
   const path=[p.switchName,p.switchPort&&'порт '+p.switchPort,p.panel,p.patch&&'порт панели '+p.patch].filter(Boolean).join(' → ');
   const line=[byDrawing(o,p)&&'Маркировка по чертежу',o.drawingLabel!==o.planTag&&o.drawingLabel,path,p.vlan&&'VLAN '+p.vlan,p.condition||'Не проверен',p.verified].filter(Boolean).join(' · ');
   rows.push({o,p,name,line,conflict:switchConflict(p)});
  }
 }
 q.oninput=()=>{
   lastLists.network={values:controls.map(c=>c.value)};
   const words=q.value.trim().toLowerCase().split(/\s+/);
   const exact=exactNetworkQuery(q.value);
   const matches=exact?rows.filter(r=>exact.blocks?.has(r.o)||exact.ports?.has(r.p)):
    rows.filter(r=>words.every(w=>(r.name+' '+r.line).toLowerCase().includes(w)));
   const shown=matches.filter(r=>(!quality.value||(quality.value==='conflict'?r.conflict:quality.value==='unlinked'?!r.p.to:quality.value==='free'?!r.p.to&&r.p.availability==='Свободен':quality.value==='occupied'?!r.p.to&&r.p.availability==='Занят, устройство неизвестно':!r.p.verified)));
  count.textContent='Портов: '+shown.length+' · с привязкой: '+shown.filter(r=>r.p.to).length;
  list.replaceChildren(...shown.map(r=>{
   const b=action('',()=>listJump(dlg,'network',controls,list,b,()=>goToPort(r.o,r.p.id)));
   b.append(dom('b',r.name),dom('small',(r.conflict?'Повтор порта · ':'')+r.line));return b;
  }));
  if(!shown.length){
    const nearby=!quality.value&&sites.find(o=>nearbyLabel(o,q.value)&&!removedOutlets.has(o.id));
    if(nearby){
      const b=action('Подпись '+nearby.nearbyTag+' без отдельной метки · показать рядом с '+nearby.planTag,
        ()=>listJump(dlg,'network',controls,list,b,()=>choose(nearby,true)));
      list.append(b);
    }else list.append(action('Совпадений нет · Сбросить фильтры',()=>{q.value='';quality.value='';q.oninput();q.focus()}));
  }
 };quality.oninput=q.oninput;restoreList(saved,controls,list,q.oninput);
}
