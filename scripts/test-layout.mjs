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
