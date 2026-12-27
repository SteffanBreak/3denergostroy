// Run by Test-Atlas.ps1. Each case gets a fresh loopback-only Firestore emulator.
import assert from 'node:assert/strict';
import pair from './test-parallel.cjs';
import {call,url,token} from './firestore-fixture.mjs';
import {encoded,unpack,changedObjects} from '../firebase-host/public/layout.mjs';

const scenario=process.argv[2];
const expected={
  'asset-different':['513-01'],'asset-same':['513-01'],
  'intake-different':[],'intake-same':[],
  'survey-same':['513-01'],'survey-different':['513-01','513-02'],
  'field-same':['drawing:4-green-412'],'field-different':['drawing:4-green-405','drawing:4-green-412']
};
assert(Object.hasOwn(expected,scenario));
const path='/atlas/layout';
await call(path,'owner',null,404);
await call(path,'owner',{fields:encoded(pair.seedFor(scenario))});
for(const id of ['S','A','B','C'])await call('/atlasUsers/'+id,'owner',{fields:{role:{stringValue:'admin'}}});

// Ensure that both clients prepare revision 5, then submit A before B.
// Only the emulator, including the project's rules, decides the write result.
let releaseA,releaseB,attempts=0,rejected=0;
const otherReady=new Promise(r=>releaseA=r),firstSaved=new Promise(r=>releaseB=r);
await pair.runScenario(scenario,async(id,part,method,body)=>{
  const target=new URL(part,'http://127.0.0.1:18961');
  assert(target.href.startsWith(url+'/')||target.href===url+':commit');
  const clash=target.href===url+':commit'&&Number(JSON.parse(body).writes[1].update.fields.rev.integerValue)===5;
  if(clash){
    attempts++;
    if(id==='A')await otherReady;
    else {assert.equal(id,'B');releaseA();await firstSaved}
  }
  const response=await fetch(target,{method,redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+token(id)},body:body||undefined});
  const data=await response.json();
  if(clash&&id==='A'){assert(response.ok);releaseB()}
  if(clash&&id==='B'){assert(!response.ok);rejected++}
  return [response.status,data];
});
assert.equal(attempts,2);
assert.equal(rejected,1);
const before=unpack(await call(path+'/history/4','C')),after=unpack(await call(path,'C'));
if(scenario.startsWith('intake-')){
  assert.equal(after.stock.length,scenario==='intake-same'?1:2);
  expected[scenario]=after.stock.map(d=>'stock:'+d.uid).sort();
}
if(scenario==='asset-same'){
  const first=unpack(await call(path+'/history/5','C'));
  assert.equal(first.profiles['513-01'].devices[0].serial,'SER-A');
  assert.equal(after.profiles['513-01'].devices[0].serial,'SER-B');
}
assert.deepEqual(changedObjects(before,after).sort(),expected[scenario]);
console.log('PASS emulator concurrency, '+scenario+', revision '+after.rev);
