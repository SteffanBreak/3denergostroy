// Common support tasks should be possible without knowing a seat ID.
'use strict';
require('./browser-probe.cjs')(function tasks(){
 const errors=[],check=(ok,message)=>{if(!ok)errors.push(message)};
 const all=seats(),before=JSON.stringify(snapshotLayout(1));
 const panel=el('.inspector');
 let desks=0,stands=0,duplicates=0;
 for(const room of roomSites){
  choose(room);
  const items=all.filter(o=>o.room===room.id);
  const seatsInRoom=items.filter(o=>!isStand(o)),others=items.filter(isStand);
  desks+=seatsInRoom.length;stands+=others.length;
  const facts=Object.fromEntries([...panel.querySelectorAll('.seat-summary dt')].map(e=>[e.textContent,e.nextElementSibling.textContent]));
  const count=Number(facts['Места']??facts['Места в учёте']);
  if(count!==seatsInRoom.length)duplicates++;
  if(others.length&&Number(facts['Тумбы'])!==others.length)errors.push('Stand count '+room.label);
 }
 check(!duplicates,'Non-workstations counted as desks in '+duplicates+' rooms');
 check(desks===103&&stands===20,'Unexpected furniture totals');
 changeFloor(3);peopleList();
 let dlg=el('dialog[open]');
 check(dlg.querySelectorAll('.atlas-list button').length===desks,'Unpopulated people list must offer places');
 const q=dlg.querySelector('input');q.value='бухгалтерия';q.oninput();
 check(dlg.querySelectorAll('.atlas-list button').length===all.filter(s=>!isStand(s)&&['301','302'].includes(locationRoom(s)?.label)).length,'Search by actual department');
 dlg.close();
 startEditing();
 const assign=panel.querySelector('[data-task=assign]');
 check(assign,'Missing assignment shortcut');
 if(assign){
  assign.click();dlg=el('dialog[open]');
  const seat=all.find(s=>s.id==='513-01');
  const input=dlg.querySelector('input');
  input.value=seat.id;input.oninput();
  const items=dlg.querySelectorAll('.atlas-list button');
  check(items.length===1,'One target seat');items[0]?.click();
  check(state.floor===5&&state.selection===seat.id,'Assign opens seat');
  const name=panel.querySelector('[data-record=employee]');
  check(name&&document.activeElement===name,'Focus employee field');
  check(before===JSON.stringify(snapshotLayout(1)),'Entering assignment must not create data');
  seat.profile.employee='Тестовый сотрудник';
  const withEmployee=JSON.stringify(snapshotLayout(1));
  changeFloor(3);panel.querySelector('[data-task=move]')?.click();
  dlg=el('dialog[open]');
  check(dlg?.querySelectorAll('.atlas-list button').length===1,'Choose a person with a seat');
  dlg?.querySelector('.atlas-list button')?.click();
  check(el('dialog.employee-move[open]')&&state.selection===seat.id,'Open relocation with selected origin');
  el('dialog[open]')?.close();
  check(withEmployee===JSON.stringify(snapshotLayout(1)),'Cancelled task changed stored objects');
 }
 return {errors,desks,stands,rooms:roomSites.length};
});
