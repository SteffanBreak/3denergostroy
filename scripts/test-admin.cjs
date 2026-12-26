// Exercise the editor's real controls in a disposable browser. Only the loopback fixture is served.
'use strict';
const fs=require('node:fs'),http=require('node:http'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process');
const source=fs.readFileSync('office-map.html','utf8'),anchor='new ResizeObserver(draw).observe(canvas);update();';
async function checkEditor(dark){
 const failures=[],check=(ok,message)=>{if(!ok)failures.push(message)};
 window.addEventListener('error',event=>failures.push(event.message));
 const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
 const edit=key=>el('[data-edit="'+key+'"]'),at=id=>siteById.get(id);
 const change=async(e,v)=>{e.value=v;for(const type of ['input','change'])e.dispatchEvent(new Event(type,{bubbles:true}));await tick()};
 const click=async e=>{e.click();await tick()};
 const visible=e=>{
  const r=e?.getBoundingClientRect();
  return r&&r.height&&r.width&&r.top>=-1&&r.bottom<=innerHeight+1&&r.left>=-1&&r.right<=innerWidth+1&&
   e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
 };
 const noOverflow=e=>e.scrollWidth<=e.clientWidth+1;
 const by=(parent,label)=>[...parent.querySelectorAll('button')].find(b=>b.textContent.trim()===label);
 const panel=el('.inspector'),level=el('.edit-level');
 const press=(target,key)=>target.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
 const place=async key=>{
  if(phoneScreen.matches&&!editingBar.classList.contains('show-edit-tools'))await click(expandTools);
  await click(edit(key));
  check(placingPrinter===key&&edit(key).getAttribute('aria-pressed')==='true','could not start placing '+key);
 };
 const idle=()=>!placingPrinter&&canvas.style.cursor!=='crosshair'&&['printer','stand'].every(key=>edit(key).getAttribute('aria-pressed')==='false');
 root.classList.add('still');
 if(dark){themeChoice.value='dark';savePreferences()}
 // Search on floor 5, try a new seat on floor 4, then return to the second
 // jack. A surviving focus class is not sufficient if the row is off screen.
 goToPort(at('5-m7'),2);startEditing();await tick();
 const jackVisible=()=>el('.port-focus')?.dataset.portId==='2'&&visible(el('.port-focus strong'));
 check(jackVisible(),'opening the editor hid the selected jack');
 await click(el('.new-workplace'));
 const trial=el('dialog.new-seat[open]');
 await change(trial.querySelector('select'),'4');
 await change(trial.querySelector('[data-new-room]'),roomSites.find(o=>o.label==='400').id);
 await click(trial.querySelector('[data-create]'));check(state.floor===4,'did not move to the new desk');
 await click(edit('undo'));
 check(state.floor===5&&state.marks&&jackVisible(),'undo did not reveal the original jack');
 await click(edit('cancel'));resetLayers.click();
 startEditing();choose(at('513-01'),true);
 check(editLevel==='basic'&&visible(edit('undo'))&&visible(edit('redo')),'history hidden in basic editor');
 check(visible(el('.new-workplace')),'no visible action to create a seat');
 await change(level,'full');
 if(phoneScreen.matches)await click(expandTools);
 for(const key of ['commit','cancel','empty','undo'])check(visible(edit(key)),key+' hidden or clipped in layout editor');
 check(visible(level)&&level.offsetWidth>92,'edit mode truncated');
 check(noOverflow(editingBar)&&noOverflow(panel),'horizontal overflow in layout mode');
 for(const key of ['commit','cancel']){
  const button=edit(key),label=document.createRange();
  label.selectNodeContents(button.lastChild);
  check(noOverflow(button)&&label.getClientRects().length===1,'truncated or wrapped '+key+' label');
 }
 if(!visible(ghostButton))ghostButton.scrollIntoView({block:'center'});
 check(visible(ghostButton),'movement toggle not reachable');
 await place('printer');await click(el('.floors [data-floor="4"]'));
 check(state.floor===4&&idle(),'printer placement survived a floor change');
 await place('stand');await click(el('[data-mode=plan]'));
 check(state.mode==='plan'&&idle(),'stand placement survived a view change');
 await place('printer');choose(at('513-01'),true);
 check(state.floor===5&&idle(),'placement survived selecting a desk on another floor');
 await click(el('[data-mode=model]'));choose(at('513-01'),true);
 await place('stand');
 const here=visitIndex;
 check(!press(canvas,'Escape')&&idle(),'Escape did not consume placement');
 await tick();
 check(visitIndex===here&&selectedObject()?.id==='513-01'&&!dirty,'Escape also navigated away or modified the layout');
 if(phoneScreen.matches)await click(expandTools);
 await click(ghostButton);await change(level,'basic');check(!ghostMove,'ghost movement carried over into locked mode');
 const room=roomSites.find(o=>o.label==='400');
 const create=el('.new-workplace');
 await click(create);
 const newDialog=()=>el('dialog.new-seat[open]');
 await click(newDialog().querySelector('.editor-buttons button'));
 check(!dirty&&editLevel==='basic'&&selectedObject().id==='513-01','cancelled creation changed the layout');
 await click(create);
 const ready=newDialog();
 await change(ready.querySelector('select'),'4');
 check(ready.querySelector('[data-create]').disabled,'creation allowed without a room');
 await change(ready.querySelector('[data-new-room]'),room.id);await click(ready.querySelector('[data-create]'));
 check(selectedObject()?.room===room.id&&state.floor===4&&selectedObject()?.profile.devices.length===5,'ready workplace on a different floor failed');
 const readyId=selectedObject().id;
 await place('printer');await click(edit('undo'));
 check(state.floor===5&&selectedObject()?.id==='513-01'&&!dirty&&idle(),'undo did not return to the source location and stop placement');
 check(editLevel==='basic'&&level.value==='basic'&&visible(create)&&edit('delete').hidden,'undo of new workplace left desks unlocked');
 await click(edit('redo'));
 check(state.floor===4&&selectedObject()?.id===readyId&&editLevel==='full'&&level.value==='full'&&idle(),'redo did not restore the new workplace in layout mode');
 await change(level,'basic');await click(edit('undo'));await click(edit('redo'));
 check(editLevel==='basic'&&level.value==='basic'&&edit('delete').hidden,'redo overrode a manual mode choice');
 await click(edit('undo'));choose(room,true);
 await click(create);
 const dialog=newDialog();
 check(dialog.querySelector('[data-new-room]').value===room.id&&noOverflow(dialog),'new seat destination is not the selected room');
 check(visible(dialog.querySelector('[data-create]')),'submit not visible when adding a desk');
 await click(dialog.querySelector('[value=empty]'));await click(dialog.querySelector('[data-create]'));
 const seat=selectedObject(),seatId=seat.id;
 check(editLevel==='full'&&seat.kind==='seat'&&seat.room===room.id&&!seat.profile.devices.length,'empty desk was not created');
 await click(el('.seat-tabs').children[1]);
 const picker=panel.querySelector('.seat-section:not([hidden]) select');await change(picker,'monitor');
 await click(panel.querySelector('[data-add-device]'));
 const device=seat.profile.devices[0],uid=device.uid,card=panel.querySelector('[data-equipment-card]');
 check(card.open&&card.contains(document.activeElement)&&visible(document.activeElement),'new device opened out of view');
 await change(card.querySelector('[data-record=asset]'),'TEST-041');
 check(card.querySelector('summary').textContent.includes('TEST-041'),'device heading stale after edit');
 const dest=at('513-02');dest.profile.devices=[];const destId=dest.id;
 const send=by(card,'Перенести без кабелей'),transfer=send.closest('details');
 transfer.open=true;const find=transfer.querySelector('input[type=search]');
 await change(find,'no-match-qa');check(send.disabled&&transfer.textContent.includes('не найден'),'no-match not explained');
 await change(find,destId);check(!send.disabled&&transfer.querySelector('select').value===destId,'single transfer match not selected');
 await change(transfer.querySelector('select'),destId);await click(send);
 check(confirmBox.open&&question.textContent.includes(seatId)&&question.textContent.includes(destId),'move lacks source or destination');
 await click(accept);
 check(selectedObject().id===destId&&at(destId).profile.devices.some(d=>d.uid===uid),'device not moved to destination');
 await change(level,'basic');await click(edit('undo'));
 check(editLevel==='basic'&&level.value==='basic'&&edit('delete').hidden,'undo of transfer unlocked the layout');
 check(selectedObject()?.id===seatId&&state.floor===4&&selectRoom()?.id===room.id&&at(seatId).profile.devices.some(d=>d.uid===uid),'undo left the camera or selection on a different floor');
 await click(edit('redo'));check(selectedObject()?.id===destId&&state.floor===5&&editLevel==='basic','redo lost the target floor or unlocked the layout');
 await change(level,'full');
 await click(el('.seat-tabs').children[0]);await change(panel.querySelector('[data-record=employee]'),'Тестовый сотрудник');
 await click(by(panel,'Переселить сотрудника'));
 const move=el('dialog.employee-move[open]'),target=[...move.querySelectorAll('select')].at(-1);
 await change(target,seatId);await click(move.querySelector('input[type=checkbox]'));
 const submit=by(move,'Перенести сотрудника');
 check(visible(submit)&&noOverflow(move),'employee move buttons outside viewport');
 await click(submit);
 check(confirmBox.open&&question.textContent.includes(destId)&&question.textContent.includes(seatId),'employee preview omits start or destination');
 await click(accept);
 check(at(seatId).profile.employee==='Тестовый сотрудник'&&at(seatId).profile.devices[0].uid===uid,'employee move and equipment diverged');
 if(phoneScreen.matches)await click(expandTools);
 edit('delete').scrollIntoView({block:'center'});
 check(visible(edit('delete')),'deletion action not reachable');
 await click(edit('delete'));
 check(confirmBox.open&&question.textContent.includes('Тестовый сотрудник')&&/склад/.test(question.textContent),'incomplete deletion preview');
 await click(accept);check(!at(seatId),'desk not removed');
 await click(edit('undo'));check(at(seatId)?.profile.devices[0]?.uid===uid,'undo lost equipment');
 await click(edit('cancel'));
 check(confirmBox.open&&!!confirmBox.querySelector('[data-save-exit]')&&noOverflow(confirmBox),'missing choice to save on exit');
 await click(confirmBox.querySelector('button'));check(editing&&dirty,'cancel exit lost the draft');
 incompatibleLayout='QA-TEST';
 await click(edit('cancel'));await click(confirmBox.querySelector('[data-save-exit]'));
 check(editing&&dirty&&at(seatId).profile.devices[0].uid===uid&&el('.status').textContent.includes('QA-TEST'),'failed save closed or silently discarded a draft');
 incompatibleLayout='';
 await click(edit('cancel'));await click(confirmBox.querySelector('[data-save-exit]'));
 check(!editing&&!dirty&&committed.rows.some(r=>r[1]===seatId),'local save failed');
 startEditing();choose(at(seatId),true);await change(panel.querySelector('[data-record=employee]'),'Другая запись');
 await click(edit('cancel'));await click(accept);
 check(!editing&&at(seatId).profile.employee==='Тестовый сотрудник','discard altered saved layout');
 // A correction in a single field is one undo step, including native typing undo.
 startEditing();choose(at(seatId),true);
 const attr=key=>panel.querySelector('[data-record="'+key+'"]');
 const identity={employeeCode:'TEST-123',publicTitle:'Тестовая запись',publicPhone:'1234'};
 for(const [key,value] of Object.entries(identity))await change(attr(key),value);
 await click(edit('commit'));startEditing();choose(at(seatId),true);
 const employee=attr('employee'),name=employee.value;
 const intact=()=>Object.entries(identity).every(([key,value])=>at(seatId).profile[key]===value&&attr(key).value===value);
 const type=async (value,inputType='insertText')=>{
  employee.value=value;employee.dispatchEvent(new InputEvent('input',{inputType,bubbles:true}));await tick();
 };
 employee.focus();await type(name+'т');await type(name,'historyUndo');
 check(intact()&&!dirty&&!editUndo.length,'native undo of a typo lost personnel data or left a phantom change');
 const targetCode='PRE-002';
 at(destId).profile.employeeCode=targetCode;
 await click(by(panel,'Переселить сотрудника'));
 const pickerEmployee=el('dialog.employee-move[open]');
 await change(pickerEmployee.querySelector('[type=search]'),destId);
 await click(by(pickerEmployee,'Перенести сотрудника'));
 check(confirmBox.open&&question.textContent.includes(targetCode)&&accept.textContent==='Обменять','move silently displaced the existing personnel number');
 if(confirmBox.open)await click(decline);
 pickerEmployee.close();await tick();
 check(at(destId).profile.employeeCode===targetCode&&intact(),'cancelled move altered identity');
 at(destId).profile.employeeCode='';
 for(const text of ['Н','Но','Новый'])await type(text);
 check(!at(seatId).profile.employeeCode&&!at(seatId).profile.publicTitle,'new employee inherited the prior identity');
 // A real click blurs the text field and fires change before the button's click.
 employee.dispatchEvent(new Event('change',{bubbles:true}));employee.blur();await click(edit('undo'));
 check(at(seatId).profile.employee===name&&intact()&&!edit('redo').disabled,'undo after blur restored a partial name or lost redo');
 await click(edit('redo'));
 check(at(seatId).profile.employee==='Новый'&&!at(seatId).profile.employeeCode,'redo after correction lost the replacement');
 if(!edit('undo').disabled)await click(edit('undo'));
 await change(level,'full');await click(el('.seat-tabs').children[1]);
 const details=panel.querySelector('[data-equipment-card]'),summary=details.querySelector('summary');
 details.open=true;summary.focus();
 for(const key of ['Delete','Backspace']){
  press(summary,key);
  check(!confirmBox.open,'device keyboard action targeted the whole desk: '+key);
  if(confirmBox.open)await click(decline);
 }
 await change(details.querySelector('[data-record=asset]'),'QA-MODIFIED');
 await click(edit('undo'));
 check(at(seatId).profile.devices[0].asset==='TEST-041'&&panel.querySelector('[data-equipment-card]').open,'undo closed the edited device');
 await click(edit('redo'));
 check(at(seatId).profile.devices[0].asset==='QA-MODIFIED'&&panel.querySelector('[data-equipment-card]').open,'redo lost the edited device');
 press(canvas,'Delete');check(confirmBox.open,'map deletion no longer requires confirmation');
 if(confirmBox.open)await click(decline);
 check(at(seatId)?.profile.devices[0].uid===uid,'cancelling deletion changed the workstation');
 await click(edit('cancel'));if(confirmBox.open)await click(accept);
 localStorage.removeItem(layoutKey);
 return failures;
}
function trial(cases){
 const frame=document.querySelector('iframe'),failures=[];
 window.done=errors=>{
  if(errors?.length)failures.push([frame.width,...errors]);
  if(!cases.length){document.title='TEST_'+encodeURIComponent(JSON.stringify(failures));return}
  const [w,h,dark]=cases.shift();frame.width=w;frame.height=h;frame.src='/fixture?width='+w+(dark?'&dark':'');
 };
 window.done();
}
const cases=[[1440,900],[1024,760,true],[768,800],[390,780,true],[320,568],[568,320]];
const wrapper='<!doctype html><title>Running</title><style>*{margin:0;border:0}body{overflow:hidden}</style><iframe></iframe><script>('+trial.toString()+')('+JSON.stringify(cases)+')</script>';
const server=http.createServer((req,res)=>{
 res.setHeader('Content-Type','text/html;charset=utf-8');
 res.setHeader('Content-Security-Policy',"default-src 'none'; frame-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:");
 if(req.url==='/')return res.end(wrapper);
 if(!req.url.startsWith('/fixture?'))return res.end();
 const probe='('+checkEditor.toString()+')('+req.url.includes('&dark')+').then(parent.done,e=>parent.done([String(e),e.stack]))';
 res.end(source.replace(anchor,()=>anchor+'\n'+probe));
});
server.listen(0,'127.0.0.1',()=>{
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-admin-'));
 const browser=spawn(require('./browser-path.cjs'),['--headless=new','--disable-background-networking','--disable-gpu','--no-first-run','--no-default-browser-check','--user-data-dir='+profile,'--virtual-time-budget=22000','--dump-dom','http://127.0.0.1:'+server.address().port+'/'],{windowsHide:true,stdio:['ignore','pipe','pipe']});
 let out='',err='';browser.stdout.on('data',b=>out+=b);browser.stderr.on('data',b=>err+=b);
 const timer=setTimeout(()=>browser.kill(),60000);
 browser.on('close',()=>{
  clearTimeout(timer);server.close();fs.rmSync(profile,{recursive:true,force:true,maxRetries:4,retryDelay:140});
  const encoded=out.match(/<title>TEST_([^<]+)<\/title>/)?.[1];
  const failures=encoded?JSON.parse(decodeURIComponent(encoded)):['Browser did not finish',err.slice(-200)];
  console.log(failures.length?failures:'PASS');if(failures.length)process.exitCode=1;
 });
});
