let panelTab='equipment',lastObject='',selectedUnit=0,selectedJack=null;
const selectedObject=()=>removedOutlets.has(state.selection)?undefined:siteById.get(state.selection);
function action(label,run,cls){
  const b=dom('button',label,cls);b.type='button';b.onclick=run;return b;
}
function field(parent,text,input){
  const label=dom('label',null,'stack');label.append(document.createTextNode(text),input);parent.append(label);return label;
}
// Early surveys identified MFPs in the caption for the original group of devices.
// Follow those units by their stable IDs, even if the stand now holds another printer.
const surveyedMfps=new Set();
for(const seat of photoSeats.values())if(seat.stand&&/мфу|mfp/i.test(seat.name)){
  seat.devices.forEach((type,i)=>{if(type==='printer')surveyedMfps.add(legacyId(seat,{id:i+1}))});
}
function printerKind(s,d=s){
  if(['Принтер','МФУ'].includes(d.printerKind))return d.printerKind;
  if(surveyedMfps.has(d.uid||s&&legacyId(s,d)))return 'МФУ';
  return /мфу|mfp/i.test([d.customName,d.name,d.model,d.publicTitle].join(' '))?'МФУ':'Принтер';
}
function deviceLabel(s,d){
  const peers=s.profile.devices.filter(item=>item.type===d.type),index=peers.indexOf(d)+1;
  const type=d.type==='printer'?printerKind(s,d):catalog[d.type].name;
  return type+(peers.length>1?' '+index:'');
}
function deviceTitle(s,d){return deviceLabel(s,d)+(d.name?' · '+d.name:'')}
// Plan against a copy, so a failed placement never alters the desk.
function arrangeEquipment(profile,items){
  const rank=['monitor','keyboard','laptop','printer','phone','mouse','mobile','headphones','tower','ups'];
  const sorted=items.map(d=>({...d})).sort((a,b)=>rank.indexOf(a.type)-rank.indexOf(b.type)||a.id-b.id);
  const monitors=sorted.filter(d=>d.type==='monitor'),placed=[];
  for(const d of sorted){
    const def=catalog[d.type],target=d.type==='monitor'?[(monitors.indexOf(d)-(monitors.length-1)/2)*.56,-profile.depth/2+.102]:
      [def.u,d.type==='keyboard'||d.type==='mouse'?profile.depth/2-.095:def.v];
    let best=null,score=Infinity;
    for(const turn of [0,90]){
      d.turn=turn;if(!deviceFits(d,profile))continue;
      const [w,h]=footprint(d),rx=(profile.width-w)/2,ry=(profile.depth-h)/2;
      const test=(u,v)=>{
        moveDevice(d,u,v,profile);
        const cost=(d.u-target[0])**2+(d.v-target[1])**2+(turn?.45:0);
        if(cost<score&&!overlapsDevice(d,placed)){score=cost;best={u:d.u,v:d.v,turn}}
      };
      test(...target);
      for(let j=0;j<=18;j++)for(let i=0;i<=28;i++)test(-rx+2*rx*i/28,-ry+2*ry*j/18);
    }
    if(!best)return null;
    Object.assign(d,best);placed.push(d);
  }
  return placed;
}
function applyArrangement(items,positions){for(const item of items){const {u,v,turn}=positions.find(d=>d.id===item.id);Object.assign(item,{u,v,turn})}}
function addDevice(s,type){
  const items=s.profile.devices,def=catalog[type],d=device(type,Math.max(0,...items.map(item=>item.id))+1);
  // Prefer the nearest unoccupied footprint to the normal position of this device.
  if(!deviceFits(d,s.profile))d.turn=90;
  if(!deviceFits(d,s.profile)){status('Для устройства не хватает места. Выберите стол большего размера.');return}
  const [unitW,unitD]=footprint(d);
  const points=[[d.u,d.v]],halfW=s.profile.width/2,halfD=s.profile.depth/2;
  for(let i=0;i<=24;i++)for(let j=0;j<=16;j++)points.push([-halfW+i*halfW/12,-halfD+j*halfD/8]);
  points.sort((a,b)=>Math.hypot(a[0]-def.u,a[1]-def.v)-Math.hypot(b[0]-def.u,b[1]-def.v));
  let best=Infinity,spot=points[0];
  for(const [u,v] of points){
    moveDevice(d,u,v,s.profile);
    let cost=0;
    for(const other of items){
      if(surfaceOf(other.type)!==surfaceOf(type))continue;
      const [w,h]=footprint(other);
      const du=Math.min(d.u+unitW/2,other.u+w/2)-Math.max(d.u-unitW/2,other.u-w/2)+.02;
      const dv=Math.min(d.v+unitD/2,other.v+h/2)-Math.max(d.v-unitD/2,other.v-h/2)+.02;
      cost+=Math.max(0,du)*Math.max(0,dv);
    }
    if(cost<best){best=cost;spot=[d.u,d.v]}if(cost===0)break;
  }
  moveDevice(d,...spot,s.profile);
  if(overlapsDevice(d,items)||type==='monitor'&&items.some(o=>o.type==='monitor')){
    const positions=arrangeEquipment(s.profile,[...items,d]);
    if(positions)applyArrangement([...items,d],positions);
    else if(overlapsDevice(d,items)){status('Комплект не помещается. Увеличьте стол или уберите устройство.');return}
  }
  items.push(d);selectedUnit=d.id;
  d.uid=newId();
}
function positionFields(body,o){
  if(!editing||editLevel!=='full')return;
  const box=dom('details'),heading=dom('summary','Положение на плане'),grid=dom('div',null,'record-grid');
  const numeric=(title,key,current)=>{
    const input=dom('input');input.type='number';input.step=key==='angle'?'1':'.01';input.value=String(current);
    input.dataset.coordinate=key;field(grid,title,input);return input;
  };
  const x=numeric('X, м','x',o.x),y=numeric('Y, м','y',o.y);
  const a=o.kind==='seat'?numeric('Поворот, °','angle',o.angle):null;
  const move=action('Применить положение',()=>{
    const px=x.valueAsNumber,py=y.valueAsNumber,angle=a?a.valueAsNumber:0;
    if(![px,py,angle].every(Number.isFinite)){status('Введите числа в поля положения.');return}
    if(o.kind==='seat'){
      if(!fits(siteById.get(o.room),px,py,angle,[o.x,o.y],o.profile.chair,o.profile)){status('Стол должен помещаться в кабинете.');return}
      const old=stationFootprint(o),next=stationFootprint(o,px,py,angle);
      if(!containsRoomPoint(siteById.get(o.room),[px,py])||deskObstacles(o).some(r=>Math.max(...next.map(a=>overlapDepth(a,r)))>Math.max(...old.map(a=>overlapDepth(a,r)))+.001)){status('Это положение заходит на другое помещение или мебель.');return}
      Object.assign(o,{x:round(px),y:round(py),angle:((angle%360)+360)%360});stationMeshes.delete(o);invalidateFloor();
    }else{
      if(!inside([px,py],floors.get(o.floor).boundary)){status('Выберите точку внутри контура этажа.');return}
      dragOutlet(o,px,py);
    }
    x.value=o.x;y.value=o.y;if(a)a.value=o.angle;status('Положение изменено.');draw();
  });
  move.dataset.position='apply';box.append(heading,grid,move);body.append(box);
}
function linkChanged(message){
  refreshTerms();renderInspector();draw();status(message);
}
function fold(parent,title,build,cls=''){
  const box=dom('details',null,'link-fold '+cls),body=dom('div',null,'link-form');
  box.append(dom('summary',title),body);parent.append(box);
  box.ontoggle=()=>{if(box.open&&!body.childElementCount)build(body)};
  return box;
}
function linkSelect(parent,label,role){
  const select=dom('select');select.dataset.link=role;field(parent,label,select);return select;
}
function linkInput(parent,label,role,limit){
  const input=dom('input');input.dataset.link=role;input.maxLength=limit;field(parent,label,input);return input;
}
function issueLine(parent){
  const err=dom('p',null,'link-error');err.setAttribute('role','status');parent.append(err);return err;
}
function portFields(parent,initialKind='',initialLabel=''){
  const name=linkInput(parent,'Маркировка порта','label',100);name.value=initialLabel;name.placeholder='Например, LAN-1';
  const kind=linkSelect(parent,'Назначение порта','kind');kind.add(new Option('Не указано',''));
  for(const k of portKinds)kind.add(new Option(k,k));
  kind.value=portKinds.includes(initialKind)?initialKind:'';
  return {name,kind};
}
function rankedObjects(objects,near){
  return objects.slice().sort((a,b)=>{
    const group=o=>o.floor!==near.floor?2:belongsToSurvey(near)&&belongsToSurvey(o)?0:1;
    return group(a)-group(b)||Math.abs(a.floor-near.floor)-Math.abs(b.floor-near.floor)
      ||Math.hypot(a.x-near.x,a.y-near.y)-Math.hypot(b.x-near.x,b.y-near.y);
  });
}
function listObjects(select,objects,near,placeholder){
  select.add(new Option(placeholder,''));
  const groups=new Map();
  for(const o of rankedObjects(objects,near)){
    if(!groups.has(o.floor)){const g=dom('optgroup');g.label=o.floor+' этаж';groups.set(o.floor,g);select.append(g)}
    const label=movableOutlet(o)?outletTitle(o):objectTitle(o);
    groups.get(o.floor).append(new Option(label,o.id));
  }
}
// Desktop LAN terminates either on an actual phone or directly on a known device.
// A legacy name or AD match alone is not a confirmed physical endpoint.
function lanEndpoint(s,key){
  if(s.kind==='printer'&&!s.stand)return key==='printer'?'direct':'';
  const d=unitDevice(s,key);
  if(!d)return '';
  if(d.type==='phone')return 'phone';
  return isComputer(d)||d.type==='printer'?'direct':'';
}
function connectionForm(parent,{seat,unit,outlet,port}){
  if(!editing)return;
  let s=seat||null,o=outlet||null,unitKey=unit||'',p=port||null,newFields=null;
  if(!seat){
    const picker=linkSelect(parent,'Место или принтер','seat');listObjects(picker,[...seats(),...floorPrinters()],outlet,'Выберите место или принтер');
    picker.onchange=()=>{s=siteById.get(picker.value);fillUnits(true)};
  }
  const mode=!unit&&port?.kind==='Сеть'?linkSelect(parent,'Подключение сети','network-mode'):null;
  const units=!unit?linkSelect(parent,'Устройство или ПК из AD','unit'):null;
  function fillUnits(reset=false){
    if(!units)return;
    let choices=s?unitChoices(s):[];
    if(mode){
      if(reset){
        const ways=new Set(choices.map(u=>lanEndpoint(s,u.key)));
        mode.replaceChildren();
        if(ways.has('phone'))mode.add(new Option('Через LAN телефона','phone'));
        if(ways.has('direct'))mode.add(new Option('Напрямую в устройство','direct'));
        mode.parentElement.hidden=!mode.length;
        mode.disabled=mode.length<2;
      }
      choices=choices.filter(u=>mode.value&&lanEndpoint(s,u.key)===mode.value);
    }
    units.replaceChildren(new Option('Выберите устройство',''));unitKey='';
    for(const u of choices)units.add(new Option(u.text,u.key));
    units.disabled=!choices.length;
    if(mode&&s&&!choices.length)units.options[0].text='Сначала добавьте ПК, телефон или принтер';
    if(mode&&choices.length===1){units.selectedIndex=1;unitKey=units.value}
  }
  if(mode)mode.onchange=()=>fillUnits();
  if(units){fillUnits(true);units.onchange=()=>{unitKey=units.value}}
  if(!outlet){
    const picker=linkSelect(parent,'Розетка','outlet');listObjects(picker,sites.filter(o=>movableOutlet(o)&&!removedOutlets.has(o.id)),seat,'Выберите розетку');
    const ports=linkSelect(parent,'Порт розетки','port'),extra=dom('div',null,'link-form');parent.append(extra);
    function fillPortFields(){
      extra.replaceChildren();newFields=null;p=null;
      if(ports.value==='new'&&o)newFields=portFields(extra,o.use);
      else if(o)p=o.ports.find(p=>String(p.id)===ports.value);
    }
    picker.onchange=()=>{
      o=siteById.get(picker.value);ports.replaceChildren(new Option('Выберите порт',''));ports.disabled=!o;
      if(o){
        for(const row of o.ports){
          const state=row.to?'Занят':row.availability;
          const opt=new Option([portText(row),state,row.condition==='Неисправен'&&row.condition].filter(Boolean).join(' · '),String(row.id));
          const endpoint=row.kind==='Сеть'&&unit?lanEndpoint(s,unit):null;
          if(!row.to&&endpoint==='direct')opt.text+=' · напрямую';
          if(endpoint==='')opt.text+=' · недоступно для этого устройства';
          opt.disabled=!!row.to||endpoint==='';ports.add(opt);
        }
        ports.add(new Option('+ Новый порт','new'));if(!o.ports.length)ports.value='new';
      }
      fillPortFields();
    };
    ports.onchange=fillPortFields;picker.onchange();
  }
  const jack=linkInput(parent,'Разъём устройства (необязательно)','jack',80);jack.placeholder='Например, LAN или питание';
  const err=issueLine(parent);
  function connect(approved=false){
    if(!editing)return;
    err.textContent='';
    if(!s||!unitChoices(s).some(u=>u.key===unitKey)){err.textContent='Выберите рабочее место и устройство.';return}
    if(!o||(!newFields&&!p)){err.textContent='Выберите розетку и порт.';return}
    const kind=newFields?newFields.kind.value:p.kind;
    if(kind==='Сеть'&&!lanEndpoint(s,unitKey)){
      err.textContent='Для сети укажите телефон, ПК, ноутбук или принтер. Старую запись ПК сначала свяжите с устройством.';return
    }
    if(kind==='Сеть'&&linksTo(s,unitKey).some(l=>l.p.kind===kind)){err.textContent='Устройство уже подключено к сети.';return}
    if(newFields){
      const error=portError(o,newFields.name.value,newFields.kind.value);
      if(error){err.textContent=error;return}
    }else if(!o.ports.includes(p)||p.to){err.textContent='Порт уже занят. Выберите другой порт.';return}
    const label=jack.value.trim()||(kind==='Сеть'?'LAN':'');
    if(label&&linksTo(s,unitKey).some(({p})=>sameUnit(s,p.to.unit,unitKey)&&portKey(p.to.jack)===portKey(label))){
      err.textContent='Этот разъём устройства уже привязан. Уточните разъём или отключите прежнюю связь.';return;
    }
    if(!newFields&&!approved&&(p.availability==='Занят, устройство неизвестно'||p.condition==='Неисправен')){
      const target=s,socket=o,line=p,key=unitKey,observed=JSON.stringify(p);
      const message=[objectTitle(o)+' · '+p.label,objectTitle(s)+' · '+unitText(s,unitKey)];
      if(p.availability==='Занят, устройство неизвестно')message.push('Отметка «'+p.availability+'» будет заменена привязкой. Проверьте, что кабель ведёт к этому устройству.');
      if(p.condition==='Неисправен')message.push('Порт отмечен как «Неисправен». Отметка о неисправности сохранится.');
      askAtlas(message.join('\n'),()=>{
        if(target!==s||socket!==o||line!==p||key!==unitKey||newFields||JSON.stringify(p)!==observed||
          siteById.get(o.id)!==o||siteById.get(s.id)!==s||removedOutlets.has(o.id)){
          err.textContent='Подключение изменилось. Выберите порт заново.';return;
        }
        connect(true);
      },{title:'Проверили подключение?',confirm:'Привязать'});
      return;
    }
    if(newFields)p=createPort(o,newFields.name.value,newFields.kind.value);
    delete p.availability;p.to={seat:s.id,unit:unitKey,jack:label};linkChanged('Подключение добавлено в расстановку.');
  }
  const apply=action('Привязать',()=>connect());
  apply.dataset.linkAction='connect';parent.append(apply);
}
function disconnectButton(p){
  const b=action('Отсоединить',()=>{if(editing&&p.to)askAtlas('Отсоединить устройство от порта «'+p.label+'»? Данные линии сохранятся.',()=>{
   if(!editing)return;p.to=null;delete p.availability;linkChanged('Устройство отсоединено. Проверьте фактическую занятость порта.');
  })},'remove');
  b.dataset.linkAction='disconnect';return b;
}
function goToEndpoint(target,key=target.unit){
  const s=siteById.get(target.seat);choose(s,true);
  const d=unitDevice(s,key);
  panelTab=d?surfaceOf(d.type):'links';selectedUnit=d?.id||0;seatView={};renderInspector();draw();
  if(d)el('.inspector [data-equipment-card="'+d.id+'"] summary')?.focus();
}
function goToPort(o,id){
  choose(o,true);
  const row=el('.port-list [data-port-id="'+id+'"]');
  if(!row||selectedObject()!==o)return;
  selectedJack={outlet:o.id,id};
  markJack(row);revealJack();
}
function revealJack(){
  if(!selectedJack)return;
  const row=el('.inspector .port-focus');
  if(!row)return;
  // In a short landscape view the jack can be taller than the visible card.
  row.scrollIntoView({block:'center'});
  row.querySelector('strong')?.scrollIntoView({block:'nearest'});
}
function markJack(row){
  row.classList.add('port-focus');row.setAttribute('aria-current','true');
}
function outletPanel(body,o){
  const section=dom('section',null,'wiring port-list');section.setAttribute('aria-label','Порты розетки');
  section.append(dom('h4','Порты и подключения'));body.append(section);
  if(!o.ports.length)section.append(dom('p','Порты пока не внесены.','panelnote'));
  for(const p of o.ports){
    const row=dom('div',null,'wire-row');row.dataset.portId=p.id;section.append(row);
    if(selectedJack?.id===p.id)markJack(row);
    row.append(dom('strong',portText(p)+(byDrawing(o,p)?' · по чертежу':'')));
    networkFields(row,p);
    if(p.to){
      const s=siteById.get(p.to.seat);
      const dest=action([objectTitle(s),unitText(s,p.to.unit),p.to.jack].filter(Boolean).join(' → '),()=>goToEndpoint(p.to),'wire-to');
      dest.dataset.linkAction='go-unit';row.append(dest);
      if(p.to.pc){
        const pc=action('Выход PC телефона → '+unitText(s,p.to.pc),()=>goToEndpoint(p.to,p.to.pc),'wire-to');
        pc.dataset.linkAction='go-pc';row.append(pc);
      }
      phonePatch(row,s,p);if(editing)row.append(disconnectButton(p));
    }else{
      row.append(dom('span','Без привязки','panelnote'));
      if(editing)fold(row,'Подключить устройство',body=>connectionForm(body,{outlet:o,port:p}),'assign-port');
    }
    if(editing)fold(row,'Изменить порт',body=>{
      const {name,kind}=portFields(body,p.kind,p.label),err=issueLine(body);
      const apply=action('Применить',()=>{
        if(!editing)return;const error=portError(o,name.value,kind.value,p);
        if(error){err.textContent=error;return}
        if(p.to&&p.kind!==kind.value){err.textContent='Чтобы сменить тип порта, сначала отсоедините устройство.';return}
        p.label=name.value.trim();p.kind=kind.value;linkChanged('Данные порта обновлены.');
      });
      apply.dataset.linkAction='edit-port';body.append(apply);
      if(!p.to){
        const del=action('Удалить порт',()=>{
          if(editing&&!p.to)askAtlas('Удалить порт «'+p.label+'» вместе с данными линии?',()=>{
           if(!editing||p.to||!o.ports.includes(p))return;
           o.ports.splice(o.ports.indexOf(p),1);linkChanged('Порт удалён. Отменить можно через Ctrl+Z.');
          });
        },'remove');del.dataset.linkAction='remove-port';body.append(del);
      }
    },'port-settings');
  }
  if(editing)fold(section,'+ Добавить порт',body=>{
    const {name,kind}=portFields(body,o.use),err=issueLine(body);
    const b=action('Добавить порт',()=>{
      if(!editing)return;const error=portError(o,name.value,kind.value);
      if(error){err.textContent=error;return}
      createPort(o,name.value,kind.value);linkChanged('Порт добавлен. Теперь к нему можно привязать устройство.');
    });b.dataset.linkAction='add-port';body.append(b);
  },'add-port');
}
