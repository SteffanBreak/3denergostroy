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
 const theme=themeChoice.value;el('[title="Сменить тему"]').click();check(themeChoice.value!==theme,'theme');el('[title="Сменить тему"]').click();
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
 for(const [key,expected] of [['empty',0],['add',4]]){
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
 const device=siteById.get(id).profile.devices[0];change(assign.querySelector('[data-link=unit]'),diskUnit(device));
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
