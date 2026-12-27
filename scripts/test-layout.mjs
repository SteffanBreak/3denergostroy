import assert from 'node:assert/strict';
import {directoryData} from '../firebase-host/public/directory.mjs';
const privateField={notes:'SECRET',ip:'SECRET',asset:'SECRET',devices:['SECRET']};
const projection=directoryData([{...privateField,floor:3,outline:[[0,0,'SECRET']],walls:[[1,2,3,4,'SECRET']],lift:[2,3],places:[{...privateField,title:'Иван',kind:'person',point:[2,4],phone:'123',path:[[2,3]]}]}]);
assert(!JSON.stringify(projection).includes('SECRET'));
assert.equal(projection[0].places[0].phone,'123');
import {merge,encoded,unpack,writes,changedObjects} from '../firebase-host/public/layout.mjs';
const base={rev:4,rows:[],profiles:{a:{name:'A'},b:{name:'B'}}};
const mine={...base,rev:5,profiles:{...base.profiles,a:{name:'new'}}};
const live={...base,rev:5,profiles:{...base.profiles,b:{name:'other'}}};
assert.deepEqual(merge(base,mine,live).profiles,{a:{name:'new'},b:{name:'other'}});
// Each drawing observation has its own key, independently of the room and outlet.
const first={...base,rev:5,checks:{'drawing:3-m122':{status:'issue',note:'Verify 303'}}};
const second={...base,rev:5,checks:{'drawing:4-green-405':{status:'checked',note:'Reviewed 405'}}};
assert.deepEqual(merge(base,first,second).checks,{...first.checks,...second.checks});
assert.throws(()=>merge(base,first,{...base,rev:5,checks:{'drawing:3-m122':{status:'checked',note:'Closed'}}}),
  {message:/Конфликт/,conflicts:['drawing:3-m122']});
assert.throws(()=>merge(base,mine,{...live,removed:['a']}),/Конфликт/);
// A wiring change elsewhere must not block an independent desk edit.
assert.deepEqual(merge(base,mine,{...live,ports:{p:[]}}).profiles,{a:{name:'new'},b:{name:'other'}});
const stored={...base,stock:[{uid:'d',type:'monitor'}]};
assert.throws(()=>merge(stored,{...mine,stock:[]},{...live,stock:[]}),/Конфликт/);
assert.equal(merge(base,{...mine,stock:stored.stock},live).stock[0].uid,'d');
assert.throws(()=>encoded({...base,notes:'я'.repeat(380000)}));
assert.deepEqual(unpack({fields:encoded(base)}),base);
console.log('PASS merge, conflicts, UTF-8 limit, round-trip');

const monitor={type:'monitor',id:1,uid:'screen'};
const vacant=()=>({devices:[],employee:''});
for(const employeeCode of ['001','']){
  for(const withDevice of [false,true]){
    const occupied={devices:withDevice?[monitor]:[],employee:'Test',employeeCode};
    const start={rev:4,rows:[],profiles:{a:occupied,b:vacant(),c:vacant()}};
    const move=target=>({...start,rev:5,profiles:{...start.profiles,a:vacant(),[target]:occupied}});
    assert.throws(()=>merge(start,move('b'),move('c')),/Конфликт.*a/,'two moves from one desk');
  }
}
// Equal names alone do not identify people.
const names={rev:4,rows:[],profiles:{a:{employee:'Test'},b:{employee:'Test'}}};
const moved=(a,b)=>({...names,rev:5,profiles:{...names.profiles,[a]:vacant(),[b]:{employee:'Test'}}});
const both=merge(names,moved('a','c'),moved('b','d'));
assert.equal(both.profiles.c.employee,both.profiles.d.employee);
const endpoints={rev:4,rows:[],profiles:{a:{devices:[{type:'phone',id:1,uid:'phone'},{type:'tower',id:2,uid:'pc'}]},b:vacant()}};
const network=(outlet,unit='d:1',pc)=>({...endpoints,rev:5,ports:{[outlet]:[
  {id:1,label:'LAN',kind:'Сеть',to:{seat:'a',unit,jack:'LAN',pc}}]}});
assert.throws(()=>merge(endpoints,network('p'),network('q')),/Конфликт/,'two LANs on the same jack');
assert.throws(()=>merge(endpoints,network('p','d:1','d:2'),network('q','d:2')),/Конфликт/,'PC on two LANs');
const unlink={...endpoints,rev:5,profiles:{...endpoints.profiles,a:vacant()}};
assert.throws(()=>merge(endpoints,network('p'),unlink),/Конфликт/,'missing device');
const unrelated={...endpoints,rev:5,profiles:{...endpoints.profiles,b:{devices:[monitor]}}};
assert.equal(merge(endpoints,network('p'),unrelated).ports.p[0].to.seat,'a');
const replaced=structuredClone(endpoints);
replaced.rev=5;replaced.profiles.a.devices[0].uid='other';
assert.throws(()=>merge(endpoints,network('p'),replaced),/Конфликт/,'reused local device number');
const temporary={...endpoints,rows:[['3-r1','a',0,0,0]]};
const removed={rev:5,rows:[],profiles:{b:vacant()}};
assert.throws(()=>merge(temporary,{...network('p','seat:pc'),rows:temporary.rows},removed),/Конфликт/,'wiring to deleted custom desk');
const aliased=structuredClone(endpoints);
aliased.profiles.a.devices[1].number='pc-demo';
const adPort=(id,unit)=>({...network(id,unit),profiles:aliased.profiles});
assert.throws(()=>merge(aliased,adPort('p','ad:PC-DEMO'),adPort('q','d:2')),/Конфликт/);
const phoneNumber=structuredClone(aliased);
phoneNumber.profiles.a.devices[0].number='phone-alias';
const distinct=merge(phoneNumber,{...network('p','ad:PHONE-ALIAS'),profiles:phoneNumber.profiles},{...network('q'),profiles:phoneNumber.profiles});
assert.equal(Object.keys(distinct.ports).length,2,'only computer names are AD aliases');
const sameFloor={rev:4,rows:[['3-r1','a',2,3,0],['3-r1','b',4,3,0]]};
const moveRow=i=>({rev:5,rows:sameFloor.rows.map((r,n)=>i===n?[r[0],r[1],6,6,0]:r)});
assert.throws(()=>merge(sameFloor,moveRow(0),moveRow(1)),/Конфликт/,'two desks moved to one point');
const before={fields:encoded(endpoints),updateTime:'t'};
assert.throws(()=>writes('layout',before,{...unrelated,printers:[{id:'printer-3-1',uid:'screen'}]},'editor'),/Конфликт/,'printer and desk share a UID');
assert.throws(()=>writes('layout',before,{...unrelated,stock:[monitor]},'editor'),/Конфликт/,'device also in stock');
assert.throws(()=>writes('layout',before,{...network('p'),ports:{...network('p').ports,...network('q').ports}},'editor'),/Конфликт/);
assert.throws(()=>writes('layout',before,{...unrelated,profiles:{...unrelated.profiles,c:{devices:[monitor]}}},'editor'),/Конфликт/);
// The rules compare the old document's archived string byte-for-byte.
const indented={...before,fields:{...before.fields,json:{stringValue:JSON.stringify(endpoints,null,2)}}};
assert.equal(writes('layout',indented,unrelated,'editor')[0].update.fields.json.stringValue,indented.fields.json.stringValue);
const normalised={...endpoints,profiles:{...endpoints.profiles,b:{employee:'',phoneIp:'',computerNumber:'',devices:[]}}};
assert.deepEqual(changedObjects(endpoints,normalised),[],'empty defaults and key order are not edits');
assert.deepEqual(merge(endpoints,unrelated,{...normalised,rev:5,checks:{room:{date:'2026-01-01'}}}).profiles.b,unrelated.profiles.b);
console.log('PASS single ownership, employee moves, wiring and stable comparisons');

// The two editors start from the same revision. Test both save orders and
// check that neither snapshot (including the original draft) was rewritten.
const edit=(layout,run)=>{const copy=structuredClone(layout);copy.rev++;run(copy);return copy};
function bothOrders(start,left,right,check,options){
  const snapshots=structuredClone([start,left,right]);
  for(const [first,last] of [[left,right],[right,left]]){
    const merged=merge(start,last,first,options);
    assert.equal(merged.rev,first.rev+1);
    check(merged);
    assert.deepEqual([start,left,right],snapshots);
  }
}
function blocked(start,left,right,pattern=/Конфликт/){
  for(const [first,last] of [[left,right],[right,left]])
    assert.throws(()=>merge(start,last,first),error=>pattern.test(error.message)&&!!error.conflicts?.length);
}
const desk={rev:4,rows:[],profiles:{a:{uid:'desk',employee:'',devices:[monitor,
  {id:2,type:'tower',uid:'pc',serial:'OLD',number:'PC-1'}]}},ports:{p:[{kind:'Сеть',to:{seat:'a',unit:'d:2'}}]}};
const person=edit(desk,x=>x.profiles.a.employee='Тест');
const serial=edit(desk,x=>x.profiles.a.devices[0].serial='DEMO-51');
const notes=edit(desk,x=>x.profiles.a.notes='Проверить');
bothOrders(desk,person,serial,x=>{
  assert.equal(x.profiles.a.employee,'Тест');
  assert.equal(x.profiles.a.devices[0].serial,'DEMO-51');
  assert.deepEqual(x.ports,desk.ports);
});
bothOrders(desk,person,notes,x=>assert.deepEqual(x.profiles.a,{...person.profiles.a,notes:'Проверить'}));
const reversed=edit(desk,x=>{x.profiles.a.devices[1].serial='';x.profiles.a.devices.reverse()});
bothOrders(desk,serial,reversed,x=>{
  const byId=Object.fromEntries(x.profiles.a.devices.map(d=>[d.uid,d.serial]));
  assert.deepEqual(byId,{screen:'DEMO-51',pc:''});
});
const implicit={rev:4,rows:[],ports:desk.ports};
blocked(implicit,person,serial); // No known common profile, possibly two new desks.
bothOrders(implicit,person,serial,x=>{
  assert.equal(x.profiles.a.employee,'Тест');assert.equal(x.profiles.a.devices[0].serial,'DEMO-51');
},{defaults:desk.profiles});
const legacy=edit(desk,x=>{delete x.profiles.a.devices[0].uid});
const oldSerial=edit(legacy,x=>x.profiles.a.devices[0].serial='LEGACY');
bothOrders(legacy,oldSerial,edit(legacy,x=>x.profiles.a.name='Стол'),x=>{
  assert.equal(x.profiles.a.devices[0].serial,'LEGACY');assert.equal(x.profiles.a.name,'Стол');
});
for(const patch of [{uid:'different'},{type:'printer'},{id:4}]){
  blocked(desk,serial,edit(desk,x=>Object.assign(x.profiles.a.devices[0],patch)));
}
blocked(desk,serial,edit(desk,x=>x.profiles.a.devices.push({...monitor,uid:'another'})));
blocked(desk,serial,edit(desk,x=>x.profiles.a.devices.shift()));
blocked(desk,serial,edit(desk,x=>x.profiles.a.uid='other-desk'));
blocked(desk,person,edit(desk,x=>x.profiles.a.employeeCode='NEW'));
blocked(desk,person,edit(desk,x=>x.profiles.a.employee='Другой'));
blocked(desk,serial,edit(desk,x=>x.profiles.a.devices[0].serial='DEMO-52'));
bothOrders(desk,serial,edit(desk,x=>x.profiles.a.devices[0].life='В ремонте'),x=>
  assert.deepEqual(x.profiles.a.devices[0],{...monitor,life:'В ремонте',serial:'DEMO-51'}));
const wiring=edit(desk,x=>x.ports.p[0].to.unit='ad:PC-1');
bothOrders(desk,wiring,serial,x=>{
  assert.equal(x.profiles.a.devices[0].serial,'DEMO-51');assert.deepEqual(x.ports,wiring.ports);
});
blocked(desk,wiring,edit(desk,x=>x.profiles.a.devices[1].uid='replacement'));
console.log('PASS independent desk and equipment fields, legacy IDs, no replacement by position');

const toStock=edit(legacy,x=>{
  const d=x.profiles.a.devices.shift();
  x.stock=[{...d,uid:'base/a/1',life:'Резерв',moves:'A → Склад'}];
});
bothOrders(legacy,oldSerial,toStock,x=>{
  assert.deepEqual(x.stock,[{...toStock.stock[0],serial:'LEGACY'}]);
  assert.deepEqual(x.profiles.a,toStock.profiles.a);assert.deepEqual(x.ports,legacy.ports);
});
const repair=edit(legacy,x=>x.profiles.a.devices[0].life='В ремонте');
blocked(legacy,repair,toStock);
const issued=edit(toStock,x=>{
  const d=x.stock.pop();
  x.profiles.b={devices:[{...d,id:4,life:'В эксплуатации',moves:d.moves+'\nСклад → B'}]};
});
const invoice=edit(toStock,x=>x.stock[0].asset='DEMO-7');
bothOrders(toStock,issued,invoice,x=>{
  assert.deepEqual(x.stock,[]);
  assert.deepEqual(x.profiles.b.devices,[{...issued.profiles.b.devices[0],asset:'DEMO-7'}]);
});
blocked(toStock,issued,edit(toStock,x=>x.stock[0].life='Списано'));
blocked(toStock,issued,edit(toStock,x=>{x.profiles.c={devices:x.stock};x.stock=[]}));
blocked(toStock,invoice,edit(issued,x=>x.profiles.b.devices[0].type='printer'));
const printerStore={rev:4,rows:[],stock:[{uid:'printer',type:'printer',life:'Резерв'}]};
const onStand=edit(printerStore,x=>{
  const d=x.stock.pop();
  x.printers=[{id:'printer-3-1',stand:true,uid:'stand',profile:{devices:[{...d,id:2,life:'В эксплуатации'}]}}];
});
bothOrders(printerStore,edit(printerStore,x=>x.stock[0].serial='PRINT-1'),onStand,x=>{
  assert.deepEqual(x.printers[0].profile.devices,[{...onStand.printers[0].profile.devices[0],serial:'PRINT-1'}]);
});
const loosePrinter={rev:4,rows:[],printers:[{id:'printer-3-1',uid:'printer',model:'TEST'}]};
const storedPrinter=edit(loosePrinter,x=>{
  x.printers=[];x.stock=[{uid:'printer',id:1,type:'printer',model:'TEST',life:'Резерв',moves:'Этаж → Склад'}];
});
bothOrders(loosePrinter,storedPrinter,edit(loosePrinter,x=>x.printers[0].asset='PRINT-2'),x=>{
  assert.deepEqual(x.printers,[]);assert.deepEqual(x.stock,[{...storedPrinter.stock[0],asset:'PRINT-2'}]);
});
console.log('PASS inventory numbers follow a unique device through moves, state and transfer history preserved');

// Older standalone printers already had a printed QR derived from the floor
// ID. The editor materializes that exact UID when it first moves the printer.
const printerId='printer-4-1';
const printerCable=(layout,unit='printer')=>edit(layout,x=>{
  x.ports={socket:[{kind:'Сеть',to:{seat:printerId,unit,jack:'LAN'}}]};
});
for(const old of [true,false]){
  const uid=old?'base/'+printerId+'/'+printerId:'actual-printer';
  const start={rev:4,rows:[],printers:[{id:printerId,...(old?{}:{uid}),floor:4,x:1,y:1,publicRoom:'4-r1',moves:'Приём'}]};
  const corrected=edit(start,x=>x.printers[0].serial='QA-51');
  const deleted=edit(start,x=>x.printers=[]);
  const warehouse=edit(start,x=>{
    x.printers=[];x.stock=[{uid,id:1,type:'printer',life:'Резерв',moves:'Приём\nA → Склад'}];
  });
  const stand=edit(start,x=>x.printers=[{id:'printer-4-2',uid:'stand',stand:true,
    profile:{devices:[{uid,id:1,type:'printer',moves:'Приём\nA → Тумба'}]}}]);
  blocked(start,deleted,warehouse);blocked(start,deleted,stand);blocked(start,stand,warehouse);
  bothOrders(start,corrected,warehouse,x=>assert.deepEqual(x.stock,[{...warehouse.stock[0],serial:'QA-51'}]));
  bothOrders(start,corrected,stand,x=>assert.deepEqual(x.printers[0].profile.devices,
    [{...stand.printers[0].profile.devices[0],serial:'QA-51'}]));
  assert.throws(()=>writes('layout',{fields:encoded(start)},edit(start,x=>x.stock=warehouse.stock),'admin'),/Конфликт/);
  const moved=edit(start,x=>Object.assign(x.printers[0],{uid,x:4,y:3,publicRoom:'4-r2',moves:'Приём\nA → B'}));
  const cable=printerCable(start);
  blocked(start,cable,moved);blocked(start,cable,warehouse);
  bothOrders(start,corrected,moved,x=>assert.deepEqual(x.printers,[{...moved.printers[0],serial:'QA-51'}]));
  const unplugged=edit(cable,x=>{x.printers=moved.printers;x.ports.socket[0].to=null});
  bothOrders(cable,unplugged,edit(cable,x=>x.printers[0].serial='QA-51'),x=>{
    assert.equal(x.ports.socket[0].to,null);assert.equal(x.printers[0].serial,'QA-51');
  });
  // Undo restores the original movement log. Materializing the old UID on
  // its own must not invalidate a new connection to the same printer.
  const undone={...moved,printers:start.printers};
  bothOrders(start,cable,undone,x=>assert.deepEqual(x.ports,cable.ports));
  bothOrders(start,cable,edit(start,x=>x.printers[0].uid=uid),x=>assert.deepEqual(x.ports,cable.ports));
}
const loadedStand={rev:4,rows:[],printers:[{id:printerId,uid:'stand',stand:true,
  profile:{devices:[{id:1,type:'printer',uid:'same-printer'}]}}]};
blocked(loadedStand,printerCable(loadedStand,'d:1'),edit(loadedStand,x=>
  x.printers[0].profile.devices[0].moves='A → Склад\nСклад → A'));
console.log('PASS legacy printer QR, move versus deletion, wiring after a move or undo');

const empty={rev:4,rows:[],stock:[]};
const receive=(uid,asset='',serial='',layout=empty)=>edit(layout,x=>x.stock.push({uid,type:'monitor',life:'Резерв',asset,serial}));
const accepted=receive('one','DEMO-701','DEMO-015');
blocked(empty,accepted,receive('two','  demo-701 ','DEMO-016'),/инвентарн/i);
blocked(empty,accepted,receive('two','DEMO-702',' demo-015 '),/серийн/i);
bothOrders(empty,accepted,receive('two','DEMO-015','DEMO-701'),x=>assert.equal(x.stock.length,2));
bothOrders(empty,receive('one'),receive('two','  '),x=>assert.equal(x.stock.length,2));
const confirmed=receive('two','DEMO-701','',accepted);
const unrelatedEdit=layout=>edit(layout,x=>x.checks={room:{date:'2026-01-02'}});
bothOrders(accepted,confirmed,unrelatedEdit(accepted),x=>assert.equal(x.stock.length,2));
bothOrders(confirmed,receive('three','DEMO-703','',confirmed),unrelatedEdit(confirmed),x=>assert.equal(x.stock.length,3));
assert.equal(writes('layout',{fields:encoded(accepted),updateTime:'t'},confirmed,'admin').length,2);
blocked(accepted,confirmed,receive('three','DEMO-701','',accepted),/инвентарн/i);
const stockAndDesk={...desk,stock:[]};
blocked(stockAndDesk,serial,receive('two','','DEMO-51',stockAndDesk),/серийн/i);
console.log('PASS concurrent duplicate intake, explicit and historic duplicates, blank numbers');

// The sole new intake can be discarded only after comparing both precise records.
const fresh=receive('two','demo-701','DEMO-015');
fresh.stock[0].moves='2026-03-19 · Поступление → Склад';
fresh.checks={room:{status:'checked'}};
let intake;
assert.throws(()=>merge(empty,fresh,accepted),e=>{
  assert.equal(e.rev,accepted.rev);
  assert.equal(e.duplicate.mine.uid,'two');assert.equal(e.duplicate.live.uid,'one');
  assert.deepEqual(e.duplicate.keys,['asset','serial']);
  intake={rev:e.rev,duplicate:e.duplicate};
  return true;
});
const resolveIntake=(input,other,value,base=empty)=>merge(base,input,other,{resolution:{...intake,value}});
const justLive=resolveIntake(fresh,accepted,'live');
assert.deepEqual(justLive.stock,accepted.stock);
assert.deepEqual(justLive.checks,fresh.checks);
assert.equal(resolveIntake(fresh,accepted,'both').stock.length,2);
assert.throws(()=>resolveIntake(fresh,accepted,''),/Конфликт/);
assert.throws(()=>resolveIntake(fresh,{...accepted,rev:accepted.rev+1},'both'),/снова изменилась/);
const changedPeer=structuredClone(accepted);changedPeer.stock[0].serial='OTHER';
assert.throws(()=>resolveIntake(fresh,changedPeer,'live'),/Конфликт/);
assert.throws(()=>resolveIntake(fresh,confirmed,'both'),/Конфликт/);
const previousDevice=structuredClone(fresh);previousDevice.stock[0].moves='2026-03-19 · 101 → Склад';
assert.throws(()=>resolveIntake(previousDevice,accepted,'live'),/Конфликт/);
console.log('PASS explicit receipt comparison, preserve other edits and reject stale/ambiguous decisions');

const left=edit(desk,x=>{
  x.profiles.a.devices[0].serial='LEFT';x.profiles.a.notes='Текст 1';x.profiles.a.employee='Тест';
});
const right=edit(desk,x=>{
  x.profiles.a.devices[0].serial='RIGHT';x.profiles.a.notes='Текст 2';x.profiles.a.devices[1].serial='NEW';
});
let resolution;
assert.throws(()=>merge(desk,left,right),e=>{
  assert.equal(e.rev,right.rev);
  assert.deepEqual(e.fields.map(f=>f.field).sort(),['notes','serial']);
  assert.equal(e.fields.find(f=>f.field==='serial').device.uid,'screen');
  resolution={rev:e.rev,choices:e.fields.map(data=>({data,value:data.field==='serial'?'mine':'live'}))};
  return true;
});
const chosen=merge(desk,left,right,{resolution});
assert.equal(chosen.profiles.a.devices[0].serial,'LEFT');assert.equal(chosen.profiles.a.notes,'Текст 2');
assert.equal(chosen.profiles.a.devices[1].serial,'NEW');assert.equal(chosen.profiles.a.employee,'Тест');
assert.throws(()=>merge(desk,left,{...right,rev:right.rev+1},{resolution}),/Конфликт/);
assert.throws(()=>merge(desk,left,right,{resolution:{...resolution,choices:resolution.choices.slice(1)}}),/Конфликт/);
assert.throws(()=>merge(desk,edit(left,x=>x.profiles.a.notes='Ещё правка'),right,{resolution}),/Конфликт/);
assert.throws(()=>merge(desk,left,edit(right,x=>x.profiles.a.devices.pop()),{resolution}),/Конфликт/);
assert.throws(()=>merge(desk,left,{...right,removed:['a']}),e=>!!e.conflicts&&!e.fields);
console.log('PASS explicit field choices are bound to the compared values and live revision');
if(process.argv.includes('--emulator')){
 const {call}=await import('./firestore-fixture.mjs');
 const admin='__ADMIN_UID__',viewer='__VIEWER_UID__';
 const path='/atlas/layout';
 await call(path,'owner',{fields:encoded(base)});
 const old=await call(path,viewer);
 await call(path,null,null,403);await call(path,'stranger',null,403);
 await call('/atlasUsers/personal','owner',{fields:{role:{stringValue:'admin'}}});
 await call(path,'personal');
 // Exercise rejected writes on disposable data, never during a production release.
 const template={fields:{gzip:{bytesValue:'YQ=='}}};
 await call('/atlas/model',admin,template);
 for(const uid of [viewer,'personal',null]){
  await call('/atlas/model',uid,{fields:{gzip:{bytesValue:'Yg=='}}},403);
 }
 assert.deepEqual((await call('/atlas/model',viewer)).fields,template.fields);
 await call(path,viewer,{fields:encoded(mine)},403);
 assert.deepEqual(unpack(await call(path,viewer)),base);
 await call(path+'/history/1',viewer,null,403);
 await call('/atlasUsers/stranger','stranger',{fields:{role:{stringValue:'admin'}}},403);
 await call(path,admin,{fields:encoded(mine)},403);
 const batch={writes:writes(old.name,old,mine,admin)};
 await call(':commit',viewer,batch,403);await call(':commit',admin,batch);
 assert.deepEqual(unpack(await call(path+'/history/4',admin)),base);
 await call(path+'/history/4',viewer,null,403);
 const current=await call(path,admin);
 await call(':commit','personal',{writes:writes(current.name,current,{...base,rev:6},'personal')});
 assert.equal(unpack(await call(path,viewer)).rev,6);
 const dir='/atlas/directory',staff='staff',doc={fields:{rev:{integerValue:'6'},json:{stringValue:JSON.stringify(projection)}}};
 await call('/atlasUsers/staff','owner',{fields:{role:{stringValue:'employee'}}});
 await call('/atlasUsers/staff',staff);
 await call('/atlasUsers/personal',staff,null,403);
 await call(dir,admin,doc);
 await call(dir,staff);
 await call('/atlasUsers/unverified','owner',{fields:{role:{stringValue:'employee'}}});
 await call(dir,'unverified',null,403);
 for(const name of [path,'/atlas/model',path+'/history/4','/atlas'])await call(name,staff,null,403);
 for(const uid of [null,viewer,'stranger'])await call(dir,uid,null,403);
 for(const uid of [staff,viewer])await call(dir,uid,doc,403);
 await call('/atlasUsers/staff',staff,{fields:{role:{stringValue:'admin'}}},403);
 await call(dir,admin,{fields:{...doc.fields,rev:{integerValue:'5'}}},403);
 await call(dir,admin,{fields:{...doc.fields,secret:{stringValue:'x'}}},403);
 console.log('PASS employee projection, access isolation, stale publication rejection');
 console.log('PASS anonymous denial, personal roles, viewer isolation, atomic backup and restore');
}
