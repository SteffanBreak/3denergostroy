// Door signage and historical floor-plan numbers must lead to one stable room ID.
'use strict';
const run=require('./browser-probe.cjs');
function signs(){
 const errors=[],check=(ok,label)=>{if(!ok)errors.push(label)};
 const room=siteById.get('5-r23');
 check(room.label==='512'&&roomTitle(room).includes('511'),'Printed 512 and door 511');
 const expressions=['511','512','каб. 511','кабинет №511','каб. 512'];
 for(const text of expressions){
  query.value=text;query.dispatchEvent(new Event('input',{bubbles:true}));
  const result=suggestions.querySelector('button');
  check(result?.textContent.includes('511')&&result.textContent.includes('512'),'Map search '+text);
  if(result){result.click();check(state.selection===room.id,'Map destination '+text)}
 }
 check(el('.inspector').textContent.includes('511')&&el('.inspector').textContent.includes('510'),'Entrance landmark');
 for(const label of ['502','504'])check(roomHint(roomSites.find(r=>r.label===label)).includes('503'),'Common entrance '+label);
 checks[room.id]={hint:'Указание администратора',notes:'СЛУЖЕБНЫЕ ДАННЫЕ'};
 const plans=staffPlans(),floor=plans.find(f=>f.floor===5);
 const p=floor.places.find(o=>o.roomId===room.id&&o.kind==='room');
 check(p?.room==='512'&&p.sign==='511'&&p.hint.includes('администратора'),'Preserve label and manual hints');
 floor.places.push({...p,roomId:'5-r0',room:'500',kind:'person',sign:'СЛУЖЕБНЫЕ ДАННЫЕ',title:'Тестовый контакт',phone:'511'});
 const published=directoryData(plans);
 check(!JSON.stringify(published).includes('СЛУЖЕБНЫЕ ДАННЫЕ'),'Private source escaped public projection');
 const host=document.createElement('div');document.body.append(host);
 showDirectory(host,published,'Test');
 const input=host.querySelector('input[type=search]');
 for(const expr of expressions){
  input.value=expr;input.oninput();
  const first=host.querySelector('.way-list button');
  check(first?.textContent.includes('511')&&first.textContent.includes('512')&&!first.textContent.includes('контакт'),'Staff search '+expr);
 }
 input.value='511';input.oninput();
 const found=host.querySelector('.way-list button');
 if(found){
  found.click();
  check(host.querySelector('.way-info').textContent.includes('511'),'Selected entrance');
  check([...host.querySelectorAll('svg text')].some(t=>t.textContent.includes('511')&&t.textContent.includes('512')),'Door signs on staff map');
 }
 host.remove();
 return {errors};
}
run(signs);
