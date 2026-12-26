// Standalone model, clean temporary browser profile, no Firestore or directory data.
const fs=require('node:fs'),http=require('node:http'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process');
const anchor='new ResizeObserver(draw).observe(canvas);update();';
const html=fs.readFileSync('office-map.html','utf8');
if(!html.includes(anchor))throw Error('Map entry point missing');
function checkOutlets(){
 const check=(ok,description)=>{if(!ok)throw Error(description)};
 const at=id=>siteById.get(id),all=[...outletOrigins.keys()].map(at);
 const names=o=>o.ports.map(p=>p.label).join(' ');
 const lookup=value=>{query.value=value;query.oninput();return [...suggestions.querySelectorAll('button')]};
 const open=value=>{const results=lookup(value);check(results.length===1,'ambiguous search '+value+' ('+results.length+')');results[0].click()};
 const focus=(id,p)=>check(selectedObject()===at(id)&&el('.port-list .port-focus')?.dataset.portId===String(p),'port focus '+id+'/'+p);
 update();
 check(new Set(sites.map(o=>o.id)).size===sites.length,'site ID collision');
 check(all.length===250,'235 drawing marks, 10 additional symbols and 5 surveyed blocks');
 for(const f of plans){
  for(const [i,[kind,x,y]] of f.marks.entries()){
   const o=at(f.n+'-m'+i);
   check(o?.kind===kind&&o.x===x&&o.y===y,'changed original ID '+f.n+'-m'+i);
  }
  const marks=all.filter(o=>o.floor===f.n),ports=marks.flatMap(o=>o.ports);
  check(marks.every(o=>inside([o.x,o.y],f.boundary)),'outside floor '+f.n);
  check(ports.length===({3:262,4:2,5:124})[f.n],'port count '+f.n+' '+ports.length);
  check(new Set(ports.map(p=>p.label)).size===ports.length,'duplicate port on '+f.n);
  check(ports.every(p=>!p.to&&!p.availability&&!p.verified),'drawing treated as survey');
  if(f.n===3)for(let rack=1;rack<=11;rack++)for(let i=1;i<=24;i++){
   const key=rack+'-'+String(i).padStart(2,'0');
   check(ports.some(p=>p.label===key)===!['8-07','8-08'].includes(key),'drawing number '+key);
  }
  for(const mode of ['plan','model']){
   Object.assign(state,{floor:f.n,mode,marks:true,rooms:true,zoom:1,panX:0,panY:0,selection:null});
   paint();const cam=camera();
   for(const o of marks){
    const xy=cam.p(o.x,o.y,mode==='plan'?0:mountHeight(o));
    check(nearest(...xy)?.o===o,mode+' obscured '+o.id);
   }
   state.marks=false;paint();check(!hits.some(h=>movableOutlet(h.o)),'hidden layer '+mode);
  }
 }
 // Test the real click path as well as hit testing. A printer on a desk
 // used to intercept the visible marks for 1-21,22 and 2-19,20.
 for(const [zone,id] of [['311','3-m115'],['312','3-m87']]){
  visitZone(photoZones.get(zone));state.marks=true;update();paint();
  const h=hits.find(h=>h.marker&&h.o===at(id)),b=canvas.getBoundingClientRect();
  check(h,'missing mark in '+zone);
  drag={id:71,moved:false};canvas.onpointerup({pointerId:71,button:0,clientX:b.left+h.x,clientY:b.top+h.y});
  check(selectedObject()===at(id),'desk intercepted '+id);
 }
 for(const zone of photoZones.values()){
  visitZone(zone);state.marks=true;state.quietPorts=false;update();paint();
  const dots=hits.filter(h=>h.marker);
  for(const label of hits.filter(h=>movableOutlet(h.o)&&!h.marker)){
   check(!dots.some(h=>Math.abs(h.x-label.x)<label.w/2&&Math.abs(h.y-label.y)<label.h/2),'covered dot '+zone.key);
   check(nearest(label.x,label.y)?.o===label.o,'covered label '+zone.key);
  }
 }
 // These red rectangles are separate symbols, with six adjacent Wi-Fi pictograms.
 const pixels=[[675,1581],[723,1397],[1449,1593],[1894,1869],[1933,668],[1221,832],[479,596],[1372,1379],[1294,1060],[1007,1082]];
 for(const [i,[x,y]] of pixels.entries()){
  const o=at('3-m'+(128+i));
  check(Math.hypot((o.x+1.25)*2437/39.3-x,(o.y+4.15)*2095/33.8-y)<2,'rectangle '+i);
  check(names(o)===(i?'11-'+(15+i):'1-09 1-10'),'rectangle label '+i);
  choose(o);check(el('.inspector').textContent.includes('Wi-Fi')===(i>=1&&i<=6),'Wi-Fi legend '+i);
 }
 check(names(at('4-m0'))==='PP10.2.1'&&names(at('4-m1'))==='PP10.2.2','411 singles');
 check(all.filter(o=>o.kind==='x').length===34&&all.every(o=>o.kind!=='x'||!o.ports.length),'unnumbered crosses');
 for(const n of [21,23,24,25,29,41,42,57,58])check(!at('5-m'+n).ports.length,'unconfirmed fifth floor mark '+n);
 check(names(at('5-m7'))==='503.4А.1 503.4А.2'&&names(at('5-m16'))==='PP10.12 PP10.13','local and panel labels');
 check(names(at('5-m49'))==='PP.11.1 PP.11.2','literal printed punctuation');
 check(names(at('5-m43'))==='14.1.1 14.1.2'&&!at('513-Б1').ports.length,'surveyed block kept separate');
 check(all.filter(o=>o.kind==='t'&&belongsToSurvey(o)).length===6,'513 excludes unnumbered neighbouring space');
 for(const n of [70,71,72])check(zoneFor(at('3-m'+n))?.key==='312','partition 311/312');
 // Drive the actual suggestions for every qualified number, including those
 // also contained in another printed label (e.g. 1-01 and 11-01).
 for(const o of all)for(const p of o.ports){
  const items=lookup(p.label);
  check(items.length===1&&items[0].textContent.includes(p.label),'search '+o.id+' '+p.label+' '+items.length);
  items[0].click();focus(o.id,p.id);
 }
 const fresh=snapshotLayout(10);
 check(all.filter(o=>drawingRoom(o)).length===210,'unverified room assignments');
 check(drawingRoom(at('3-m126')).id==='3-r17'&&drawingRoom(at('3-m131')).id==='3-r24','313 disambiguation');
 const shifted=at('3-m72'),shiftedCopy=structuredClone(fresh);
 shiftedCopy.outlets[shifted.id]=[at('3-m58').x,at('3-m58').y,0];
 applyLayout(shiftedCopy);
 check(!drawingRoom(shifted)&&zoneFor(shifted)?.key==='311','relocated mark uses original room');
 applyLayout(fresh);
 check(!Object.keys(fresh.ports).length&&!Object.keys(fresh.outlets).length,'default marks leaked into stored changes');
 Object.assign(state,{mode:'plan',floor:4,zoom:1,selection:null,marks:false});
 cleanButton.click();open('10-04');focus('3-m0',2);paint();
 check(!cleanView&&state.mode==='plan'&&state.floor===3&&hits.some(h=>h.o===at('3-m0')),'search from clean drawing');
 open('503.4a.2');focus('5-m7',2);
 check(el('.inspector').textContent.includes('4А.1,2')&&/по чертежу/i.test(el('.inspector').textContent),'printed label and provenance');
 const repeated=lookup('1.1,2');
 check(repeated.length===6&&new Set(repeated.map(b=>b.textContent)).size===6,'local label requires room');
 const unknown=lookup('XXX.1,2');
 check(unknown.length===4&&new Set(unknown.map(b=>b.textContent)).size===4,'distinct XXX marks');
 for(const value of ['8-07','8-08','8-07,08']){
  open(value);check(selectedObject()===at('3-m122')&&el('.inspector').textContent.includes('8-07,08')&&!el('.port-focus'),'unconfirmed neighbour '+value);
 }
 open('11-18');focus('3-m131',1);check(el('.inspector').textContent.includes('313'),'room context');
 const old={...fresh,ports:{'4-m0':[],'5-m7':[{id:7,label:'CUSTOM',kind:'Сеть',switchName:'QA',switchPort:'17',to:null}],'3-m0':[at('3-m0').ports[1]]},removedOutlets:['3-m130','513-Б1']};
 const meshCount=blockMesh().length;
 startEditing();loadDraft(structuredClone(old),fresh);
 check(blockMesh().length===meshCount-1,'removed wall block still visible');
 check(!at('4-m0').ports.length&&names(at('5-m7'))==='CUSTOM'&&names(at('3-m0'))==='10-04','stored ports replaced');
 check(!lookup('11-17').length,'removed point found');
 open('QA 17');focus('5-m7',7);
 const saved=snapshotLayout(11);applyLayout(JSON.parse(JSON.stringify(saved)));
 check(!missingLayoutObjects(saved)&&JSON.stringify(snapshotLayout(11))===JSON.stringify(saved),'old snapshot unstable');
 const network=(q,quality='')=>{
  networkList({values:[q,quality]});
  const dialog=root.querySelector('dialog[open]');
  return {dialog,rows:[...dialog.querySelectorAll('.atlas-list button')].filter(b=>b.querySelector('b'))};
 };
 for(const [q,quality,count] of [['1-01','',1],['10-03','',0],['503.4А.1','',0],['11-17','',0],['11-18','free',0],['11-18','unknown',1],['QA 17','',1],['8-07','',0]]){
  const {dialog,rows}=network(q,quality);check(rows.length===count,'network '+q+' '+quality+' '+rows.length);dialog.close();
 }
 const nearby=network('8-08');
 check(nearby.dialog.textContent.includes('без отдельной метки'),'ambiguous reference on network search');
 nearby.dialog.querySelector('.atlas-list button').click();
 check(selectedObject()===at('3-m122')&&!el('.port-focus'),'nearby point without assigning a port');
 const {rows}=network('11-18');
 check(rows[0].textContent.includes('313')&&/по чертежу/i.test(rows[0].textContent),'network origin and location');
 rows[0].click();focus('3-m131',1);
 restoreVisit(visitIndex-1);
 const returned=root.querySelector('dialog[open]');
 check(returned.querySelector('input').value==='11-18','network filter restored');returned.close();
 const o=at('3-m131'),p=o.ports[0],printerId='printer-3-777';
 restorePrinters({printers:[{id:printerId,x:o.x+.4,y:o.y,floor:3}]});
 const printer=at(printerId);
 p.to={seat:printerId,unit:'printer',jack:'LAN'};
 Object.assign(state,{mode:'model',floor:3,marks:false,connections:true,selection:printerId,zoom:1,panX:0,panY:0});paint();
 check(hits.some(h=>h.o===o),'standalone printer path');
 removedOutlets.add(o.id);paint();
 check(!linksTo(printer).length&&!hits.some(h=>h.o===o),'removed endpoint leaked into chain');
 removedOutlets.delete(o.id);p.to=null;
 choose(o,true);const settings=el('.port-settings');settings.open=true;settings.ontoggle();settings.querySelector('[data-link-action=remove-port]').click();accept.click();
 const edited=snapshotLayout(12);check(edited.ports[o.id]?.length===0,'deletion not serialized');applyLayout(edited);
 check(!at(o.id).ports.length,'removed port resurrected');
 return 'PASS';
}
const page=html.replace(anchor,()=>('try{document.title=('+checkOutlets.toString()+')()}catch(e){document.title="FAIL "+e.message+" "+e.stack}'));
const server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html;charset=utf-8');res.end(req.url==='/'?page:'')});
server.listen(0,'127.0.0.1',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-outlets-'));
 const exe=process.env.ATLAS_BROWSER||path.join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe');
 const proc=spawn(exe,['--headless=new','--disable-gpu','--disable-background-networking','--no-first-run','--no-default-browser-check','--user-data-dir='+dir,'--window-size=1600,1000','--dump-dom','http://127.0.0.1:'+server.address().port+'/'],{windowsHide:true,stdio:['ignore','pipe','ignore']});
 proc.on('error',e=>console.error(e.message));
 let out='';proc.stdout.on('data',v=>out+=v);
 const timer=setTimeout(()=>proc.kill(),45000);
 proc.on('close',()=>{clearTimeout(timer);server.close();fs.rmSync(dir,{recursive:true,force:true,maxRetries:3});const title=out.match(/<title>([^<]*)<\/title>/)?.[1];console.log(title||'No browser output');process.exitCode=title==='PASS'?0:1});
});
