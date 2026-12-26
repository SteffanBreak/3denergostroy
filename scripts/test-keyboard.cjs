// Native Tab, Enter, Escape and text input in a disposable, offline Chrome profile.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process'),{pathToFileURL}=require('node:url');
const browser=require('./browser-path.cjs'),temp=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-keys-'));
const file=path.join(temp,'keys.html'),anchor='new ResizeObserver(draw).observe(canvas);update();';
const state={role:'admin',layout:{rev:1,rows:[]},origin:'/'};
const guard='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:">';
const fixture='<script type="application/json" id="atlas-host-state">'+JSON.stringify(state)+'</script>';
const setup="root.classList.add('still');changeFloor(3);window.refreshRooms=()=>{roomListKey=null;listRooms()};";
fs.writeFileSync(file,fs.readFileSync('office-map.html','utf8').replace('<head>','<head>'+guard+fixture).replace(anchor,()=>anchor+setup));
const child=spawn(browser,['--headless=new','--disable-background-networking','--no-first-run','--no-default-browser-check',
 '--disable-gpu','--remote-debugging-pipe','--user-data-dir='+path.join(temp,'profile'),'about:blank'],{stdio:['ignore','ignore','ignore','pipe','pipe']});
let id=0,wire='',sessionId;
const pending=new Map(),errors=[];
function call(method,params={}){
 return new Promise((resolve,reject)=>{
  pending.set(++id,{resolve,reject});
  child.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
 });
}
child.stdio[4].setEncoding('utf8');
child.stdio[4].on('data',chunk=>{
 const entries=(wire+chunk).split('\0');wire=entries.pop();
 for(const text of entries){
  if(!text)continue;
  const event=JSON.parse(text),req=pending.get(event.id);
  if(!req)continue;
  pending.delete(event.id);
  if(event.error)req.reject(Error(event.error.message));else req.resolve(event.result);
 }
});
const timeout=setTimeout(()=>{console.error('Keyboard check timed out');process.exitCode=1;child.kill()},60000);
child.on('close',()=>{
 clearTimeout(timeout);
 for(const request of pending.values())request.reject(Error('Chrome closed during keyboard checks'));
 fs.rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:150});
});
async function js(expression){
 const {result,exceptionDetails}=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
 if(exceptionDetails)throw Error(result.description);
 return result.value;
}
const tick=()=>js('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))');
async function check(expression,label){
 if(!await js(expression))errors.push(label+' at '+await js("document.activeElement.tagName+'.'+document.activeElement.className"));
}
const focus=selector=>js('document.querySelector('+JSON.stringify(selector)+').focus()');
const on=(selector,label)=>check('document.activeElement.matches('+JSON.stringify(selector)+')&&document.activeElement.checkVisibility()',label);
async function key(key){
 const code=key==='k'?'KeyK':key;
 const windowsVirtualKeyCode={Enter:13,Tab:9,Escape:27,Home:36,End:35,ArrowUp:38,ArrowDown:40,ArrowRight:39,ArrowLeft:37,k:75}[key];
 for(const type of ['keyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode,text:key==='Enter'&&type==='keyDown'?'\r':'',modifiers:key==='k'?2:0});
 await tick();
}
async function load(width,height){
 await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<=700});
 await call('Page.navigate',{url:pathToFileURL(file).href+'?width='+width});
 for(let t=0;t<100;t++){
  if(await js("location.search==='?width="+width+"'&&!!window.refreshRooms")){await tick();return}
  await new Promise(done=>setTimeout(done,25));
 }
 throw Error('Map fixture did not load');
}
const enter=async selector=>{await focus(selector);await key('Enter')};
const heading='.inspector .panelhead h3',menu='.nav .nav-title button',filter='.room-filter input',card='.details-toggle';
async function search(){
 await key('k');await on('.field input','Ctrl+K');
 await call('Input.insertText',{text:'513'});await key('Enter');
 await check("document.querySelector('.panelhead h3')?.textContent.includes('513')",'keyboard search');
}
async function run(){
 const {targetInfos}=await call('Target.getTargets');
 ({sessionId}=await call('Target.attachToTarget',{targetId:targetInfos.find(t=>t.type==='page').targetId,flatten:true}));
 await call('Emulation.setFocusEmulationEnabled',{enabled:true});
 await load(1366,768);
 await search();await on(heading,'desktop search to heading');
 await enter('[data-command=stock]');await key('Escape');await on('[data-command=stock]','return to desktop command');
 await enter('[data-floor="3"]');
 await focus(filter);await key('ArrowDown');await on('.rooms button:first-child','enter room list');
 await key('ArrowUp');await on(filter,'return to room filter');
 await key('ArrowDown');await key('End');await on('.rooms>button:last-child','last room');
 await key('Home');await key('Tab');await check("!document.activeElement.closest('.rooms')",'leave results with one Tab');
 const pair=n=>'.room-pair[data-pair="3-'+n+'"]';
 for(const n of [313,323])await enter(pair(n)+' summary');
 await focus(pair(313)+' summary');await key('ArrowDown');await on(pair(313)+' button','move into pair');
 await js('refreshRooms()');await on(pair(313)+' button','restore focused room');
 await check("document.querySelectorAll('.room-pair[open]').length===2",'independent room groups');
 await key('ArrowLeft');await on(pair(313)+' summary','collapse selected group');
 await check("!document.querySelector('[data-pair=\"3-313\"]').open",'collapse only one group');
 await focus(filter);await call('Input.insertText',{text:'313'});
 await check("document.querySelector('[data-pair=\"3-313\"]').open",'expand matches during filtering');
 await js("document.activeElement.value='';document.activeElement.dispatchEvent(new Event('input'))");
 await check("!document.querySelector('[data-pair=\"3-313\"]').open&&document.querySelector('[data-pair=\"3-323\"]').open",'filter overwrote expanded groups');
 await focus(pair(313)+' summary');await key('ArrowRight');await key('ArrowRight');
 await on(pair(313)+' button','expand and enter a group');
 await key('Enter');await on(heading,'room selection to heading');
 await check("document.querySelectorAll('.room-pair[open]').length===2",'keep second group open on selection');
 await load(390,780);
 await enter(menu);await focus('[data-mode=model]');await on(menu,'prevent focus under the drawer');
 await key('Escape');await on(menu,'Escape from menu');
 await focus('[data-mode=model]');await on('[data-mode=model]','map enabled after menu closes');
 await enter(menu);await enter('[data-floor="4"]');await on('.quick [data-floor="4"]','focus when floor returns to map');
 for(const command of ['inventory','review']){
  await enter(menu);await enter('[data-command='+command+']');
  await check("!!document.activeElement.closest('dialog[open]')",'focus in '+command);
  if(command==='review'){
   await enter('.survey-start');
   await check("!!document.activeElement.closest('dialog[open]')",'focus in second dialog');
  }
  await key('Escape');await on(menu,'return to mobile menu after '+command);
 }
 await search();await on(card,'mobile folded result');
 await enter(card);await on(heading,'open mobile room');
 await enter('[data-edit=start]');await search();await on(heading,'edit search to heading');
 await enter('.inspector .panelhead .jump');await on(card,'from editor card to map');
 await key('Enter');await on(heading,'reopen mobile editor card');
 await key('Tab');await on('.panelhead .jump','first visible action in editor card');
 if(errors.length)throw Error(errors.join('\n'));
 console.log('Keyboard navigation passed');
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>child.kill());
