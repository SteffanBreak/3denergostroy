// Runs only inside the isolated test page. Exercise actual handlers with disposable data.
function exerciseControls(){
 const check=(v,m)=>{if(!v)throw Error(m)};
 const errors=[];window.addEventListener('error',e=>errors.push(e.message));
 const dialog=()=>[...root.querySelectorAll('dialog[open]')].at(-1);
 const by=(p,t)=>[...p.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith(t));
 const hit=(b,t)=>{check(b&&!b.disabled,'inactive '+t);b.click();check(!errors.length,t+' '+errors.join(' '))};
 const change=(c,v)=>{c.value=v;c.dispatchEvent(new Event('input',{bubbles:true}));c.dispatchEvent(new Event('change',{bubbles:true}))};
 const key=(c,k,opts={})=>c.dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true,...opts}));
 const close=()=>hit(dialog().querySelector('.atlas-top button'),'close dialog');
 const cmd=k=>hit(el('[data-command='+k+']'),k);
 const edit=k=>hit(el('[data-edit='+k+']'),k);
 const cam=k=>hit(el('[data-tool='+k+']'),k);
 const names=()=>{
  for(const b of root.querySelectorAll('button')){
   if(!b.getClientRects().length)continue;
   check((b.getAttribute('aria-label')||b.textContent||b.title).trim(),'button without label '+b.className);
  }
 };
 names();navToggle.click();check(root.classList.contains('compact'),'collapse menu');navToggle.click();
 for(const n of [0,4,5,3]){hit(floorButtons.querySelector('[data-floor="'+n+'"]'),'floor');check(state.floor===n,'switch floor')}
 for(const m of ['plan','model']){hit(el('[data-mode='+m+']'),m);check(state.mode===m,'view mode')}
 cleanButton.click();check(cleanView,'hide labels');cleanButton.click();
 const zoom=state.zoom;cam('in');check(state.zoom>zoom,'zoom in');cam('out');cam('fit');
 cameraMore.click();check(dock.classList.contains('more-camera'),'camera menu');
 const angle=state.angle;cam('left');check(state.angle!==angle,'turn');cam('right');cam('reverse');cam('reverse');
 hit(dock.querySelector('[title="Сбросить камеру"]'),'reset');cameraMore.click();
 cam('top');check(state.overhead,'overhead');cam('top');cam('lift');check(selectedObject()?.kind==='lift','lift');
 for(const c of root.querySelectorAll('.layers input[type=checkbox]')){
  if(c.disabled)continue;const was=c.checked;c.click();check(c.checked!==was,'layer '+c.value);c.click();
 }
 appearanceToggle.click();check(!appearancePanel.hidden,'settings');
 for(const k of Object.keys(designs)){hit(designPicker.querySelector('[data-style='+k+']'),k);check(preferences.design===k,'style')}
 by(appearancePanel,'Вернуть стандартные').click();check(preferences.design==='office','restore appearance');
 if(!appearancePanel.hidden)appearanceToggle.click();
 const theme=themeChoice.value,toggle=el('[aria-label="Сменить тему"]'),title=toggle.title;
 toggle.click();check(themeChoice.value!==theme&&toggle.title!==title,'theme and next action');
 toggle.click();check(themeChoice.value===theme&&toggle.title===title,'restore theme');
 for(const k of ['inventory','people','network','stock','review','publish','help']){
  cmd(k);check(dialog(),'open '+k);names();close();check(!dialog(),'close '+k);
 }
 versionButton.click();check(dialog(),'history');close();
 cmd('review');const n=dialog().querySelectorAll('.audit-rows button').length;close();
 for(let i=0;i<n;i++){
  cmd('review');const old=dialog();hit(old.querySelectorAll('.audit-rows button')[i],'review drilldown '+i);
  check(dialog()&&old!==dialog(),'review destination '+i);close();
 }
 key(document.body,'k',{ctrlKey:true,code:'KeyK'});check(document.activeElement===query,'search shortcut');
 change(query,'313');check(suggestions.querySelectorAll('button').length>=2,'ambiguous search');
 key(query,'ArrowDown');check(query.getAttribute('aria-activedescendant'),'keyboard result');
 key(query,'Escape');check(suggestions.hidden,'dismiss results');
 clearSearch.click();check(!query.value,'clear search');
 change(query,'513');key(query,'Enter');check(state.floor===5,'open room');
 const desk=seats().find(s=>s.room===fieldRoom.id&&!isStand(s)),id=desk.id;
 choose(desk,true);names();
 const tabs=el('.seat-tabs');key(tabs.firstChild,'ArrowRight');check(seatView.index===1,'equipment tab');
 key(tabs.children[1],'End');check(seatView.index===2,'network tab');tabs.firstChild.click();
 hit(el('.from-lift'),'lift route');check(routing&&routeDesk===id&&routeLegs.length,'route to 513 desk');
 routeStartButton.click();check(pickingStart,'reselect origin');el('.route-clear').click();check(!routeDesk,'clear route');routeToggle.click();
 edit('start');check(editLogin.open,'offline login');by(editLogin,'Отмена').click();
 startEditing();choose(siteById.get(id),true);
 check(editLevel==='basic'&&el('[data-edit=delete]').hidden,'safe edit mode');
 const person=el('[data-record=employee]');change(person,'Synthetic person');finishEditAction();
 check(dirty,'draft state');edit('undo');check(!siteById.get(id).profile.employee,'undo');edit('redo');
 check(siteById.get(id).profile.employee==='Synthetic person','redo');
 cmd('publish');let pub=dialog();pub.querySelector('input[type=checkbox]').click();
 hit(pub.querySelector('.atlas-top button'),'cancel unsaved directory');check(confirmBox.open,'confirm unsaved selection');
 by(confirmBox,'Отмена').click();check(pub.open,'retain selection');
 key(pub.querySelector('input'),'s',{code:'KeyS',ctrlKey:true});
 check(!pub.open&&editing&&siteById.get(id).profile.publicTitle==='Synthetic person','apply without publishing');
 cmd('inventory');const reg=dialog();key(reg.querySelector('input'),'s',{code:'KeyS',ctrlKey:true});
 check(reg.open&&reg.querySelector('.save-guidance'),'guard modal shortcut');
 const q=reg.querySelector('input');change(q,'no-such-item-398');check(!reg.querySelector('tbody tr'),'empty filter');
 hit(by(reg,'Сбросить фильтры'),'reset filters');check(reg.querySelector('tbody tr'),'reset results');close();
 change(el('.edit-level'),'full');names();
 const adName='TEST-AD-01',adSeat=siteById.get(id);
 adSeat.profile.computerNumber=adName;
 const catalogRows=compareDirectory({computers:[{name:adName.toLowerCase(),seat:id,status:'ok'},{name:'UNKNOWN',seat:'absent',status:'unavailable'}]});
 check(catalogRows[0].host&&!catalogRows[1].host,'AD preview separates unknown seats');
 const duplicates=compareDirectory({computers:[1,2].map(()=>({name:adName,seat:id,status:'ok'}))});
 check(!duplicates.some(r=>r.host),'no ambiguous AD binding');
 adSeat.profile.computerNumber='';
 for(const [key,expected] of [['empty',0],['add',5]]){
  choose(fieldRoom,true);const before=seats().length;
  edit(key);check(seats().length===before+1,'new desk '+key);
  let added=selectedObject();check(added.profile.devices.length===expected,'desk template '+key);
  if(!expected){
   const resize=by(el('.inspector'),'Изменить размеры');
   const fields=resize.closest('details').querySelectorAll('input[type=number]');
   change(fields[2],'78');hit(resize,'desk dimensions');check(added.profile.height===.78,'height');
   const turn=added.angle;edit('rotate');if(added.angle!==turn)edit('rotate-left');
   check(added.angle===turn||el('.status').textContent,'rotation or collision explanation');
   finishEditAction();for(const type of Object.keys(catalog)){
    el('.seat-tabs').children[1].click();
    const add=by(el('.inspector'),'+ Добавить устройство');
    const picker=add.closest('details').querySelector('select');change(picker,type);
    hit(add,'add '+type);check(added.profile.devices.some(d=>d.type===type),'added '+type);
    finishEditAction();edit('undo');
    added=siteById.get(added.id);check(!added.profile.devices.some(d=>d.type===type),'undo '+type);
   }
  }
  edit('delete');check(confirmBox.open,'confirm added desk');accept.click();check(seats().length===before,'remove '+key);
 }
 choose(siteById.get(id),true);
 const ghost=ghostButton.getAttribute('aria-pressed');edit('ghost');check(ghostButton.getAttribute('aria-pressed')!==ghost,'ghost mode');edit('ghost');
 for(const k of ['stand','printer']){edit(k);check(!!placingPrinter,k+' placement');edit(k);check(!placingPrinter,k+' stop')}
 const socket=sites.find(o=>movableOutlet(o)&&o.ports.length);choose(socket,true);
 const foldOpen=(node)=>{check(node,'missing wiring form');node.open=true;node.ontoggle();return node};
 const add=foldOpen([...el('.port-list').querySelectorAll('details')].find(x=>x.firstChild.textContent.includes('+ Добавить порт')));
 change(add.querySelector('[data-link=label]'),'TEST-LAN');hit(add.querySelector('[data-link-action=add-port]'),'new port');
 const port=socket.ports.find(p=>p.label==='TEST-LAN');check(port,'port creation');
 const portRow=()=>el('.port-list [data-port-id="'+port.id+'"]');
 const assign=foldOpen(portRow().querySelector('.assign-port'));change(assign.querySelector('[data-link=seat]'),id);
 const device=siteById.get(id).profile.devices.find(d=>d.type==='phone')||siteById.get(id).profile.devices[0];change(assign.querySelector('[data-link=unit]'),diskUnit(device));
 hit(assign.querySelector('[data-link-action=connect]'),'connect port');check(port.to?.seat===id,'wired endpoint');
 hit(portRow().querySelector('[data-link-action=go-unit]'),'follow cable');check(selectedObject().id===id&&selectedUnit===device.id,'open linked device');
 goToPort(socket,port.id);hit(portRow().querySelector('[data-link-action=disconnect]'),'disconnect');check(confirmBox.open&&port.to,'confirm disconnect');accept.click();check(!port.to,'release port');
 const settings=foldOpen(portRow().querySelector('.port-settings'));change(settings.querySelector('[data-link=label]'),'TEST-RENAMED');
 hit(settings.querySelector('[data-link-action=edit-port]'),'edit port');check(port.label==='TEST-RENAMED','port rename');
 hit(foldOpen(portRow().querySelector('.port-settings')).querySelector('[data-link-action=remove-port]'),'delete port');
 check(confirmBox.open&&socket.ports.includes(port),'confirm port removal');accept.click();check(!socket.ports.includes(port),'remove port');
 choose(siteById.get(id),true);edit('delete');check(confirmBox.open,'confirm desk removal');by(confirmBox,'Отмена').click();check(siteById.has(id),'cancel deletion');
 finishEditAction();edit('cancel');check(confirmBox.open,'confirm discard');accept.click();check(!editing&&!dirty,'discard and return');
 check(!errors.length,errors.join(' '));
}

function exerciseWorkplace(mode){
 const check=(v,m)=>{if(!v)throw Error(m)};
 if(mode==='layers'){
  if(root.classList.contains('compact'))navToggle.click();
  const box=el('.layers');if(box.closest('details'))box.closest('details').open=true;
  const inputs=[...box.querySelectorAll('input[type=checkbox]')];check(inputs.length>1,'layer controls');
  for(const name of Object.keys(designs)){selectDesign(name);for(const input of inputs){
   const initial=input.checked;
   for(const flag of [false,true]){input.checked=flag;const t=getComputedStyle(input),thumb=getComputedStyle(input,'::before');
    const move=thumb.transform==='none'?0:new DOMMatrix(thumb.transform).m41;
    check(parseFloat(t.width)===38&&parseFloat(thumb.width)===16&&parseFloat(thumb.left)+move+parseFloat(thumb.width)<=36,'switch bounds '+name);
   }input.checked=initial;
  }}
  selectDesign('ios');box.scrollIntoView({block:'center'});return;
 }
 changeFloor(3);for(const id of ['313','323'])check([...rooms.querySelectorAll('.room-pair')].some(d=>d.querySelector('summary').textContent.includes(id)&&d.querySelectorAll('button').length===2),'group '+id);
 for(const room of roomSites){check(roomRings(room).length,'missing outline '+room.id);
  check(containsRoomPoint(room,[room.x,room.y]),'label outside '+room.id);
  check(!roomSites.some(o=>o!==room&&o.floor===room.floor&&containsRoomPoint(room,[o.x,o.y])),'outline includes neighbour '+room.id);
 }
 check([...furnitureObjects.keys()].every(id=>!id.startsWith('table-4-')),'unverified desks on floor 4');
 check(!doorObstructions().length,'obstructed doorway');
 startEditing();const s=seats().find(o=>o.room===fieldRoom.id&&!isStand(o));s.profile=profileFor('test-new','ready');
 const p=s.profile,items=p.devices;
 check(p.width===1.2&&p.depth===.65&&items.length===5&&items.some(d=>d.type==='tower'),'ready desk');
 for(const type of ['monitor','laptop','mobile']){const n=items.length;addDevice(s,type);check(items.length===n+1,'extra '+type)}
 check(!items.some(d=>overlapsDevice(d,items)),'overlapping units');check(items.filter(d=>d.type==='monitor').every(d=>d.v<0),'rear monitors');
 const phone=items.find(d=>d.type==='phone'),pc=items.find(d=>d.type==='tower'),socket=sites.find(movableOutlet);
 const port=createPort(socket,'QA-LAN','Сеть'),form=dom('div');connectionForm(form,{outlet:socket,port});
 const pick=form.querySelector('[data-link=seat]');pick.value=s.id;pick.onchange();
 const units=form.querySelector('[data-link=unit]');check(units.value===diskUnit(phone)&&units.options.length===2,'LAN only to desk phone');
 form.querySelector('[data-link-action=connect]').click();check(port.to?.unit===diskUnit(phone)&&port.to.jack==='LAN','phone LAN');
 const fields=dom('div');phonePatch(fields,s,port);const out=fields.querySelector('select');out.value=diskUnit(pc);out.onchange();
 check(linksTo(s,diskUnit(pc)).length===1&&port.to.pc===diskUnit(pc),'downstream PC');
 const snap=snapshotLayout(3);applyLayout(JSON.parse(JSON.stringify(snap)));
 const saved=socket.ports.find(o=>o.id===port.id);check(saved?.to.pc===diskUnit(pc),'persisted phone chain');
 const seat=siteById.get(s.id);freeLinks(seat,diskUnit(pc));check(saved.to.unit===diskUnit(phone)&&!saved.to.pc,'detach PC only');
 choose(seat,true);el('.seat-tabs').children[1].click();const stage=el('.device-layout');
 check(stage&&stage.querySelectorAll('button').length===7,'table diagram without tower');
 const btn=stage.querySelector('button');btn.click();check(el('[data-equipment-card="'+items[0].id+'"]').open,'open device card');
 const mouse=seat.profile.devices.find(d=>d.type==='mouse'),source=[mouse.u,mouse.v],target={...mouse},zone=stage.getBoundingClientRect();
 let spot=null;
 for(let v=-.27;v<.27&&!spot;v+=.04)for(let u=-.55;u<.55&&!spot;u+=.04){
  moveDevice(target,u,v,seat.profile);if(!overlapsDevice(target,seat.profile.devices.filter(d=>d!==mouse))&&Math.hypot(target.u-source[0],target.v-source[1])>.06)spot=[target.u,target.v]
 }
 check(spot,'empty desktop location');const move=stage.querySelector('[data-device=mouse]');move.setPointerCapture=()=>{};
 const send=(type,x,y)=>move.dispatchEvent(new PointerEvent(type,{bubbles:true,button:0,pointerId:7,clientX:x,clientY:y}));
 finishEditAction();const n=editUndo.length;send('pointerdown',100,100);
 send('pointermove',100+(spot[0]-source[0])*zone.width/seat.profile.width,100+(spot[1]-source[1])*zone.height/seat.profile.depth);send('pointerup',100,100);finishEditAction();
 check(editUndo.length===n+1&&Math.hypot(mouse.u-source[0],mouse.v-source[1])>.03,'drag recorded');undoEdit();
 const restored=siteById.get(seat.id).profile.devices.find(d=>d.type==='mouse');check(restored.u===source[0]&&restored.v===source[1],'undo diagram drag');
 el('.seat-tabs').children[1].click();el('.device-layout').scrollIntoView({block:'center'});
}
function exerciseSurveyLayer(mode){
 const check=(v,m)=>{if(!v)throw Error(m)};
 const control=el('.layers input[value=surveyProgress]');
 check(control&&!control.checked,'survey layer is available and opt-in');
 changeFloor(3);
 const r=roomSites.find(o=>o.label==='302'),spots=surveyObjects(r);
 check(spots.length>=3,'room survey test set');
 const result=status=>({status,date:'2025-01-01',by:'Тест',note:'Демонстрация'});
 spots[0].profile.survey=result('checked');
 spots[1].profile.survey=result('issue');
 const mark=spots[2].profile;
 mark.survey=result('pending');
 const labels=()=>{
  const texts=[],fill=ctx.fillText;
  ctx.fillText=function(text,...args){texts.push(text);return fill.call(this,text,...args)};
  try{paint()}finally{ctx.fillText=fill}
  return texts;
 };
 const legend=el('.survey-legend');
 control.click();
 check(legend&&!legend.hidden&&legend.textContent.includes('Расхождения'),'text legend');
 const roomProgress=()=>labels().some(t=>t.includes('302')&&t.includes('!')&&t.includes('1/'+spots.length));
 if(!mode.endsWith('mobile'))check(roomProgress(),'room progress on floor');
 choose(r,true);foldPanel();
 const drawn=labels();
 for(const symbol of ['✓','!','?'])check(drawn.some(t=>t.startsWith(symbol+' ')),'status without colour '+symbol);
 check(!drawn.some(t=>t.includes('Демонстрация')||t.includes('Тест')),'no notes or reviewers on map');
 cleanButton.click();check(!labels().some(t=>t.startsWith('✓ ')),'clean view');cleanButton.click();
 control.click();check(legend.hidden&&!labels().some(t=>t.startsWith('✓ ')),'toggle survey layer off');
 control.click();
 if(mode==='survey-layer'){
  changeFloor(3);layerBox.open=true;legend.scrollIntoView({block:'nearest'});
 }
}

function exerciseNetwork(){
 const check=(v,m)=>{if(!v)throw Error(m)};
 const change=(c,value)=>{c.value=value;c.dispatchEvent(new Event('change',{bubbles:true}))};
 const clickConnect=form=>form.querySelector('[data-link-action=connect]').click();
 startEditing();
 const [s,other]=seats().filter(o=>!isStand(o)&&o.room===fieldRoom.id);
 for(const x of [s,other])x.profile=profileFor('network-test','ready');
 const phone=s.profile.devices.find(d=>d.type==='phone'),pc=s.profile.devices.find(isComputer);
 pc.number='TEST-PC';phone.number='1234';
 other.profile.devices=other.profile.devices.filter(d=>d.type!=='phone');
 const barePC=other.profile.devices.find(isComputer);
 barePC.number='DIRECT-PC';
 const o=sites.find(movableOutlet);
 const makePort=id=>Object.assign(createPort(o,'TEST-LAN-'+id,'Сеть'),{switchName:'TEST-SW',switchPort:String(id)});
 const through=makePort(1),direct=makePort(2),extra=makePort(3);
 const fromPort=(p,desk)=>{
  const form=dom('div');connectionForm(form,{outlet:o,port:p});
  change(form.querySelector('[data-link=seat]'),desk.id);return form;
 };
 const fromDevice=(desk,device,p)=>{
  const form=dom('div');connectionForm(form,{seat:desk,unit:diskUnit(device)});
  change(form.querySelector('[data-link=outlet]'),o.id);
  const options=form.querySelector('[data-link=port]');
  change(options,String(p.id));return form;
 };
 const bare=fromPort(direct,other),units=bare.querySelector('[data-link=unit]');
 check(!units.disabled&&units.value===diskUnit(barePC),'direct PC on a desk without a phone');
 check(![...units.options].some(opt=>opt.value&&opt.value!==diskUnit(barePC)),'no peripheral in a LAN port');
 clickConnect(bare);
 check(direct.to?.unit===diskUnit(barePC)&&!direct.to.pc&&direct.to.jack==='LAN','direct link');
 const byPhone=fromPort(through,s),mode=byPhone.querySelector('[data-link=network-mode]');
 check(mode&&mode.value==='phone','default to phone for both paths');
 change(mode,'direct');check(byPhone.querySelector('[data-link=unit]').value===diskUnit(pc),'explicit direct path');
 change(mode,'phone');clickConnect(byPhone);
 check(through.to.unit===diskUnit(phone),'LAN reaches phone');
 const patch=dom('div');phonePatch(patch,s,through);
 change(patch.querySelector('select'),diskUnit(pc));
 const second=fromDevice(s,pc,extra);clickConnect(second);
 check(!extra.to&&second.querySelector('.link-error').textContent.includes('уже подключено'),'no second LAN for downstream PC');
 const monitor=fromDevice(s,s.profile.devices.find(d=>d.type==='monitor'),extra);
 check(monitor.querySelector('[data-link=port]').selectedOptions[0].disabled,'monitor blocked');
 clickConnect(monitor);check(!extra.to,'cannot connect monitor by overriding a disabled option');
 applyLayout(JSON.parse(JSON.stringify(snapshotLayout(10))));
 const [saved,plain,spare]=[through,direct,extra].map(p=>o.ports.find(v=>v.id===p.id));
 check(plain.to.unit===diskUnit(barePC)&&!plain.to.pc,'direct link persisted');
 const seat=siteById.get(s.id);
 check(linksTo(seat,diskUnit(pc)).length===1&&saved.to.pc===diskUnit(pc),'through phone persisted');
 goToPort(o,saved.id);
 const go=el('.port-list [data-port-id="'+saved.id+'"] [data-link-action=go-pc]');
 check(go?.textContent.includes(pc.number),'second endpoint in port inspector');go.click();
 check(selectedObject()===seat&&selectedUnit===pc.id&&seatView.index===1,'open PC directly');
 check(el('.inspector details[open] [data-switch-copy]'),'copy switch and port from PC');
 freeLinks(seat,diskUnit(pc));const pcForm=fromDevice(seat,unitDevice(seat,diskUnit(pc)),spare);
 clickConnect(pcForm);
 check(spare.to?.unit===diskUnit(pc)&&saved.to?.unit===diskUnit(phone)&&!saved.to.pc,'rewire PC directly, keep phone');
 const retry=dom('div');phonePatch(retry,seat,saved);
 check([...retry.querySelector('select').options].find(x=>x.value===diskUnit(pc)).disabled,'directly wired PC excluded on phone');
 const search=el('input[type=search]');
 for(const value of ['TEST-SW 3','test-sw / 3','TEST-SW порт 3']){
  search.value=value;search.dispatchEvent(new Event('input'));
  const button=suggestions.querySelector('button');
  check(suggestions.querySelectorAll('button').length===1,'unambiguous port result '+value);
  check(getComputedStyle(button).color!==getComputedStyle(button).backgroundColor,'search result text invisible');
 }
 suggestions.querySelector('button').click();
 check(selectedObject()===o&&el('.port-focus')?.dataset.portId===String(spare.id),'switch and port result');
 networkList();const dlg=root.querySelector('dialog[open]'),filter=dlg.querySelector('[type=search]');
 filter.value='TEST-SW / 3';filter.oninput();
 check(dlg.querySelectorAll('.atlas-list b').length===1&&dlg.querySelector('.atlas-list b').textContent.includes('TEST-PC'),'network list exact result');
 dlg.close();
 search.value='TEST-SW';search.dispatchEvent(new Event('input'));
 check(suggestions.querySelectorAll('button').length===3,'search switch without port');
 const result=suggestions.querySelector('button:last-of-type'),rect=result.getBoundingClientRect();
 check(result.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)),'inspector covers result');
}

function exerciseCards(){
 // Rendering the 3D scene is covered separately. Exercise all inspector builders,
 // including hidden device tabs, without redrawing the entire floor for every card.
 const original=draw;draw=()=>{};
 let count=0;
 try{
  for(const mode of ['view','basic','full']){
   if(mode==='basic')startEditing();
   if(editing)editLevel=mode;
   for(const o of sites.filter(o=>['room','seat','printer'].includes(o.kind)||movableOutlet(o))){
    state.floor=o.floor;state.selection=o.id;state.mode='model';
    renderInspector();const panel=el('.inspector');
    if(panel.hidden||!panel.querySelector('h3')?.textContent)throw Error('Missing card '+mode+' '+o.kind);
    if(movableOutlet(o)){
     const ports=panel.querySelectorAll('[data-port-id]');
     if(ports.length!==o.ports.length)throw Error('Missing port');
     for(const row of ports)if(row.querySelectorAll('[data-record=switchName]').length!==(editing?1:0))throw Error('Missing or repeated line fields');
    }
    if(!editing&&panel.querySelector('input:not([readonly]):not(:disabled):not([type=hidden])'))throw Error('Writable field in view '+o.kind);
    for(const b of panel.querySelectorAll('button'))if(!(b.textContent.trim()||b.getAttribute('aria-label')||b.title))throw Error('Unlabelled card button '+o.kind);
    count++;
   }
  }
 }finally{draw=original}
 if(count<252)throw Error('Incomplete card sweep');
 document.body.dataset.testedCards=String(count);
}
function exerciseDrawing(mode){
 const check=(ok,label)=>{if(!ok)throw Error(label)};
 const change=(input,value)=>{input.value=value;input.dispatchEvent(new Event('change',{bubbles:true}))};
 const active=()=>root.querySelector('.drawing-check[open]');
 const current=()=>active().querySelector('[data-check=object]');
 const swap=()=>active().querySelector('[data-check=overlay]');
 const pick=value=>{change(current(),value);check(current().value===value,'cannot select '+value)};
 const fit=()=>{
  const d=active();
  check(d.scrollWidth<=d.clientWidth+1&&d.getBoundingClientRect().right<=innerWidth+1,'drawing dialog overflows');
  const preview=d.querySelector('canvas');
  check(preview.clientWidth>=200&&preview.clientHeight>=130,'missing preview');
 };
 reviewQueue();
 const start=el('.review-dialog .drawing-start');
 check(start,'drawing check in review');start.click();
 check(active()&&current(),'drawing comparison missing');
 const chooseFloor=n=>change(active().querySelector('[data-check=floor]'),String(n));
 const kind=active().querySelector('[data-check=kind]');
 if(mode.startsWith('drawing-field')){
  if(!editing)startEditing();
  change(kind,'field');
  for(const f of plans){
   chooseFloor(f.n);
   for(const item of [...current().options]){
    pick(item.value);fit();
    const context=active().querySelector('[data-check=context]');
    check(context&&context.getAttribute('aria-pressed')==='false','missing local drawing context');
    if(['5-d39','5-r5','3-m122','4-green-412'].includes(item.value)){
     const view=active().querySelector('canvas'),before=view.toDataURL();
     context.click();
     check(context.getAttribute('aria-pressed')==='true'&&view.toDataURL()!==before,'no context around '+item.value);
     context.click();
     check(view.toDataURL()===before&&current().value===item.value,'could not return to detail '+item.value);
    }
    check(active().querySelector('[data-check=next]')&&active().querySelector('[data-check=finding]'),'field controls missing');
    if(mode.endsWith('mobile'))for(const name of ['finding','reviewer','date','outcome'])
      check(parseFloat(getComputedStyle(active().querySelector('[data-check="'+name+'"]')).fontSize)>=16,'Small mobile field: '+name);
   }
  }
  if(mode.endsWith('-mobile')){chooseFloor(4);pick('4-green-405')}
  else if(mode.endsWith('hinge')){pick('5-d39');active().querySelector('[data-check=context]').click()}
  else if(mode.endsWith('label')){chooseFloor(3);pick('3-m122')}
  else pick('5-r5');
  return;
 }
 let rooms=0,doors=0,marks=0;
 for(const f of plans){
  chooseFloor(f.n);change(kind,'room');
  rooms+=current().options.length;
  for(const option of current().options)check(siteById.get(option.value)?.floor===f.n,'foreign floor in list');
  change(kind,'door');doors+=current().options.length;
  change(kind,'outlet');marks+=current().options.length;
  for(const opt of current().options){
   const o=siteById.get(opt.value);
   check(o?.floor===f.n&&outletOrigins.has(o.id),'missing outlet '+opt.value);
  }
 }
 check(rooms===84&&doors===137,'coverage of all rooms and drawing leaves '+rooms+' / '+doors);
 check(marks===250,'coverage of outlets and separate surveyed blocks '+marks);
 chooseFloor(5);pick('513-Б1');
 check(active().textContent.includes('обследовани')&&active().textContent.includes('не подтверждено'),'surveyed block is not a drawing mark');
 pick('5-m41');check(active().querySelector('.drawing-alert').textContent.includes('разъём'),'no inferred PP pair');
 chooseFloor(3);pick('3-m122');
 check(active().querySelector('.drawing-alert').textContent.includes('8-07,08'),'adjacent unconfirmed label');
 const moved=siteById.get('3-m128'),[x]=outletOrigins.get(moved.id);
 moved.x+=1.2;pick(moved.id);
 check(active().querySelector('.drawing-alert').textContent.includes('1,2')&&active().querySelector('.drawing-ref').textContent.includes('1-09,10'),'moved mark measured from original position');
 moved.x=x;
 removedOutlets.add(moved.id);change(kind,'outlet');pick(moved.id);
 check(!active().querySelector('[data-check=plan]')&&active().textContent.includes('удалена'),'no jump to removed mark');
 removedOutlets.delete(moved.id);change(kind,'outlet');pick(moved.id);
 active().querySelector('[data-check=plan]').click();
 check(state.mode==='plan'&&state.marks&&state.selection===moved.id,'show selected mark on plan');
 el('.inspector .drawing-start').click();
 check(current().value===moved.id,'comparison from outlet card');
 if(mode.startsWith('drawing-outlet')){pick('3-m122');fit();return}
 change(active().querySelector('[data-check=kind]'),'door');pick('3-d17');
 check(active().textContent.includes('кабинк')&&!active().querySelector('[data-check=model]')?.getClientRects().length,'hidden stall displayed as ordinary entrance');
 change(active().querySelector('[data-check=kind]'),'room');pick('3-r24');fit();
 check(active().textContent.includes('6310')&&active().textContent.includes('проход'),'uncertainty in 313');
 check(swap().checked,'overlay is initially enabled');swap().click();check(!swap().checked,'hide contours');swap().click();
 chooseFloor(4);pick('4-r0');check(active().textContent.includes('снимков нет'),'floor with no photographic coverage');
 chooseFloor(5);pick('5-r23');check(active().textContent.includes('6365')&&active().textContent.includes('511'),'door and floor plan sign');
 const local=active().querySelector('input[type=file]');
 check(local&&!JSON.stringify(snapshotLayout(0)).includes('6365'),'local photo must not be stored in layout');
 const fake=new DataTransfer();fake.items.add(new File(['ignored'],'test.txt',{type:'text/plain'}));local.files=fake.files;
 local.dispatchEvent(new Event('change'));check(active().querySelector('[role=status]').textContent.includes('JPEG'),'reject non-image');
 const before=JSON.stringify(snapshotLayout(0)),wasDirty=dirty,blob=new DataTransfer();
 const bytes=Uint8Array.from(atob(floors.get(5).img.split(',')[1]),c=>c.charCodeAt(0));
 blob.items.add(new File([bytes],'private-example.webp',{type:'image/webp'}));local.files=blob.files;
 local.dispatchEvent(new Event('change',{bubbles:true}));
 const image=active().querySelector('.drawing-photo img');
 check(!image.hidden&&image.src.startsWith('blob:')&&!local.value,'valid local image preview');
 check(before===JSON.stringify(snapshotLayout(0))&&dirty===wasDirty,'photo must not alter or dirty the saved layout');
 change(active().querySelector('[data-check=kind]'),'door');pick('5-d35');fit();
 check(image.hidden&&!image.hasAttribute('src'),'previous photo cleared when selecting a new object');
 active().querySelector('[data-check=plan]').click();
 check(state.floor===5&&state.selection==='5-d35'&&state.mode==='plan'&&state.compare,'open selected door on drawing');
 check(!el('.inspector').hidden&&el('.inspector').textContent.includes('см'),'door inspector with estimated size');
 el('.inspector .drawing-start').click();check(current().value==='5-d35','return to door on drawing');
 if(mode!=='drawing-door'){
  change(active().querySelector('[data-check=kind]'),'room');
  if(mode.endsWith('-mobile')){chooseFloor(3);pick('3-r24')}else pick('5-r23');
 }
 fit();
}
