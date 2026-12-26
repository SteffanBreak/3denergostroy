// The offline fixture uses only synthetic identifiers and local browser controls.
require('./browser-probe.cjs')(function recordChecks(){
 const errors=[];
 const check=(ok,what)=>{if(!ok)errors.push(what)};
 const by=(parent,text)=>[...parent.querySelectorAll('button')].find(b=>b.textContent.trim()===text);
 const active=()=>[...root.querySelectorAll('dialog.atlas-tools[open]')].at(-1);
 const change=(input,value)=>{input.value=value;for(const type of ['input','change'])input.dispatchEvent(new Event(type,{bubbles:true}))};
 const key=(target,key,code,ctrlKey=false)=>target.dispatchEvent(new KeyboardEvent('keydown',{key,code,ctrlKey,bubbles:true,cancelable:true}));
 const at=id=>siteById.get(id);
 const painted=button=>{
  const style=getComputedStyle(button);
  return style.color!==style.backgroundColor&&style.backgroundColor!=='rgba(0, 0, 0, 0)'&&button.offsetHeight>0;
 };
 const [a,b,c]=seats().filter(s=>s.room===fieldRoom.id&&!isStand(s)).map(s=>s.id);
 const unit=(type,id,tag)=>({...device(type,id),uid:'qa-'+tag,asset:'TEST-'+tag,serial:'SN-'+tag,life:'В эксплуатации'});
 startEditing();
 at(a).profile.devices=[unit('phone',1,'PHONE'),unit('tower',2,'PC')];
 at(b).profile.devices=[unit('tower',1,'PC-71')];
 at(c).profile.devices=[];at(c).profile.employee='Сотрудник Ёлкин';
 const socket=sites.find(o=>movableOutlet(o)&&o.floor===5),sid=socket.id;
 const port=(n,seat,vlan)=>{
  const p=createPort(socket,'TEST-LINE-'+n,'Сеть');
  return Object.assign(p,{switchName:'QA-SW',switchPort:n,panel:'QA-PP',patch:n,vlan,to:{seat,unit:'d:1',jack:'LAN'}});
 };
 const first=port('7',a,'12');first.to.pc='d:2';port('71',b,'127');
 const spare=createPort(socket,'TEST-LINE-FLAGGED','Сеть');
 Object.assign(spare,{availability:'Занят, устройство неизвестно',condition:'Неисправен'});
 const stored=unit('monitor',1,'STOCK');stored.life='Резерв';stock.push(stored);
 registry(null);
 let report=active(),query=report.querySelector('input[type=search]');
 const found=term=>{change(query,term);return [...report.querySelectorAll('tbody tr button')].map(button=>button.getAttribute('aria-label'))};
 for(const term of ['QA-SW 7','QA-SW порт 7','QA-SW / 7','VLAN 12','QA-PP 7','QA-SW 7 VLAN 12','TEST-LINE-7']){
  const matches=found(term);
  check(matches.length===2&&matches.every(t=>t.includes(a)),term+' should return only the phone and downstream PC');
 }
 for(const term of ['QA-SW 71','VLAN 127'])check(found(term).length===1&&found(term)[0].includes(b),'lost line 71 for '+term);
 check(!found('QA-SW 7 VLAN 127').length&&!found('QA-SW 77').length,'unrelated numbers combined into a false match');
 check(found('TEST-STOCK').length===1,'free-text stock lookup');
 key(query,'Enter','Enter');
 const stockView=active();check(stockView!==report,'Enter on a unique stock item');
 if(stockView!==report){
  stockView.close();stockView.dispatchEvent(new Event('close'));
  check(document.activeElement===report.querySelector('tbody button'),'return from stock lost the focused row');
 }
 found('QA-SW 7');finishEditAction();
 by(report,'Назначить ответственного для выборки…').click();
 const batch=active();change(batch.querySelector('input'),'QA-OWNER');by(batch,'Применить к выборке').click();finishEditAction();
 check(at(a).profile.devices.every(d=>d.owner==='QA-OWNER')&&!at(b).profile.devices[0].owner,'batch changed another port');
 const revert=by(report,'Отменить назначение');
 check(revert&&!revert.hidden,'batch undo not available inside registry');
 if(revert){
  revert.click();finishEditAction();
  check(!at(a).profile.devices[0].owner&&!at(a).profile.devices[1].owner&&report.open&&query.value==='QA-SW 7','inline undo lost registry or failed to revert');
  by(report,'Назначить ответственного для выборки…').click();
  const again=active();change(again.querySelector('input'),'QA-SECOND');by(again,'Применить к выборке').click();finishEditAction();
  check(at(a).profile.devices.every(d=>d.owner==='QA-SECOND'),'stale records after undo');
  key(revert,'z','KeyZ',true);finishEditAction();
  check(at(a).profile.devices.every(d=>!d.owner),'keyboard undo not scoped to visible batch');
 }
 found('SN-PC');query.focus();key(query,'ArrowDown','ArrowDown');
 const rows=[...report.querySelectorAll('tbody tr button')];
 check(rows[0]===document.activeElement,'keyboard cannot enter registry rows');
 key(rows[0],'ArrowDown','ArrowDown');check(document.activeElement===rows[1],'keyboard cannot move between devices');
 key(rows[1],'ArrowUp','ArrowUp');
 const selected=rows.find(x=>x.getAttribute('aria-label').includes(a));
 check(document.activeElement===selected,'arrow up lost target');
 key(selected,'Enter','Enter');check(!report.open,'keyboard activation left registry open');
 const summary=el('[data-equipment-card="2"] summary');
 check(state.selection===a&&selectedUnit===2&&summary.parentElement.open&&document.activeElement===summary,'opening exact device did not focus its card');
 restoreVisit(visitIndex-1);report=active();
 check(report.querySelector('input').value==='SN-PC'&&document.activeElement?.getAttribute('aria-label')===selected.getAttribute('aria-label'),'return lost search or selected row');
 report.close();finishEditAction();
 // Both paths to a port, from the device and from the outlet, require consent.
 const location=at(sid),flag=location.ports.find(p=>p.id===spare.id);
 at(c).profile.devices=[unit('tower',1,'NEW')];
 const form=dom('div');connectionForm(form,{seat:at(c),unit:'d:1'});
 change(form.querySelector('[data-link=outlet]'),sid);
 const picker=form.querySelector('[data-link=port]');
 change(picker,String(flag.id));const label=picker.selectedOptions[0].text;
 check(label.includes('Занят')&&label.includes('Неисправен'),'port picker conceals field observations');
 const initial=JSON.stringify(flag);by(form,'Привязать').click();
 check(confirmBox.open&&question.textContent.includes(flag.label)&&question.textContent.includes('Неисправен')&&question.textContent.includes('Занят')&&JSON.stringify(flag)===initial,'changed flagged port before consent');
 if(confirmBox.open)decline.click();
 check(JSON.stringify(flag)===initial,'cancelled port assignment changed the observation');
 by(form,'Привязать').click();flag.condition='Исправен';
 if(confirmBox.open)accept.click();
 check(!flag.to&&flag.availability&&form.querySelector('.link-error').textContent,'approval applied to a different port state');
 flag.condition='Неисправен';
 const fromOutlet=dom('div');connectionForm(fromOutlet,{outlet:location,port:flag});
 change(fromOutlet.querySelector('[data-link=seat]'),c);by(fromOutlet,'Привязать').click();
 check(confirmBox.open,'assigning from the outlet bypassed confirmation');
 if(confirmBox.open)accept.click();
 check(flag.to?.seat===c&&flag.condition==='Неисправен'&&!flag.availability,'confirmed link or fault status lost');
 finishEditAction();
 const receiptCount=stock.length;
 stockList();const list=active(),receive=by(list,'+ Принять на склад');
 receive.click();const firstCard=active();
 check(stock.length===receiptCount,'opening receipt creates an anonymous device');
 by(firstCard,'Отмена')?.click();if(firstCard.open)firstCard.close();
 check(stock.length===receiptCount,'cancelling receipt left a spare in stock');
 receive.click();const receipt=active(),submit=by(receipt,'Подтвердить приём');
 check(!!submit,'receipt has no explicit acceptance');
 if(submit){
  check(painted(submit),'unreadable receipt button');
  submit.click();check(confirmBox.open&&stock.length===receiptCount,'blank device accepted silently');
  if(confirmBox.open)decline.click();
  change(receipt.querySelector('[data-record=asset]'),'  test-stock  ');submit.click();
  check(confirmBox.open&&stock.length===receiptCount&&question.textContent.includes('Склад'),'duplicate stock tag accepted without warning');
  if(confirmBox.open)decline.click();
  change(receipt.querySelector('[data-record=asset]'),'TEST-SPARE');change(receipt.querySelector('[data-record=serial]'),'sn-pc');
  submit.click();check(confirmBox.open&&stock.length===receiptCount&&question.textContent.includes(a),'duplicate serial on map ignored');
  if(confirmBox.open)decline.click();
  change(receipt.querySelector('[data-record=serial]'),'TEST-NEW-SN');submit.click();
  check(stock.length===receiptCount+1&&stock.at(-1).moves.includes('Поступление'),'one confirmed receipt did not create one record');
  if(active()!==list)active().close();
 }else receipt.close();
 list.close();finishEditAction();
 const item=stock.find(d=>d.uid===stored.uid);
 stockCard(item);
 const issue=active(),search=issue.querySelector('input[type=search]'),dest=[...issue.querySelectorAll('select')].at(-1);
 const go=by(issue,'Выдать на место'),life=issue.querySelector('[data-record=life]');
 check(search&&go.disabled,'missing issue search or issue enabled with no destination');
 if(search){
  change(search,'nothing-matches-qa');check(go.disabled&&dest.disabled&&issue.textContent.includes('не найден'),'no match is not explained');
  change(search,'ЕЛКИН');check(dest.value===c&&!go.disabled,'employee search or single destination failed');
  check(painted(go),'unreadable issue button');
  change(life,'В ремонте');go.click();go.click();
  check(go.disabled&&!confirmBox.open&&issue.querySelectorAll('[data-issue-feedback]').length===1,'repeated or missing repair feedback');
  change(life,'Резерв');change(search,c);go.click();
  check(confirmBox.open&&stock.includes(item)&&question.textContent.includes(c),'issue applied before confirmation');
  if(confirmBox.open)decline.click();
  check(stock.includes(item)&&dest.value===c,'cancel issue lost asset or destination');
  go.click();if(confirmBox.open)accept.click();
  check(!stock.includes(item)&&at(c).profile.devices.some(d=>d.uid===item.uid)&&document.activeElement?.closest('[data-equipment-card]'),'confirmed issue did not select the exact device');
 }
 return {errors};
});
