'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {EventEmitter}=require('node:events');
const {injectProbe,withProfile}=require('./browser-fixture.cjs');
const model=fs.readFileSync('office-map.html','utf8'),probe='window.checkFixture = "$& $1";';
const checked=injectProbe(model,probe);
assert(checked.includes(probe));
assert.throws(()=>injectProbe(checked,probe),/marker/);
assert.throws(()=>injectProbe(model+model,probe),/marker/);
assert.throws(()=>injectProbe('nothing here',probe),/marker/);
// A normal exit, a killed process and a failed launch leave no profile.
let folder;
for(const exit of [[0,null],[null,'SIGTERM']]){
 const child=withProfile('check',dir=>{
  folder=dir;
  fs.writeFileSync(path.join(dir,'test'),'synthetic');
  return new EventEmitter();
 });
 assert(fs.existsSync(folder));
 child.emit('close',...exit);
 assert(!fs.existsSync(folder));
}
assert.throws(()=>withProfile('check',dir=>{folder=dir;throw Error('launch failed')}),/launch failed/);
assert(!fs.existsSync(folder));
console.log('PASS probe marker and temporary browser profiles');
