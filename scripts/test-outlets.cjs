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
 // The user found the second jack. Opening the editor must not remove that
 // marker from the plan, change layers, or send them to the first jack.
 state.rooms=false;state.quietPorts=false;
 startEditing();paint();
 check(state.marks&&!state.quietPorts&&!state.rooms&&hits.some(h=>h.o===at('5-m7')),'editor hid the selected outlet or reset the visible layers');
 focus('5-m7',2);
 check(el('.port-focus .port-settings'),'selected jack not editable');
 el('[data-edit=cancel]').click();
 check(!editing&&!el('.status').textContent,'empty edit reported a discarded change');
 routeToggle.click();routeToggle.click();focus('5-m7',2);
 const portVisit=visitIndex;open('10-04');restoreVisit(portVisit);focus('5-m7',2);
 choose(at('5-m7'));check(!el('.port-focus'),'selecting a whole socket kept a stale port');
 state.rooms=true;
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
 // A label containing a pair identifies an outlet. The two ports shown in
 // the register must refer to that outlet, not to longer numbers ending in it.
 applyLayout(fresh);
 const press=key=>query.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
 const change=(node,value,type='change')=>{node.value=value;node.dispatchEvent(new Event(type,{bubbles:true}))};
 const register=(q,n,quality='')=>{
  const result=network(q,quality);
  check(result.rows.length===n,'register '+q+': '+result.rows.length+' instead of '+n);
  return result;
 };
 const counts=(q,n,m=n)=>{check(lookup(q).length===n,'suggestions '+q);register(q,m).dialog.close()};
 for(const [text,id] of [['PP11.3.4','5-m42'],['PP11.5.6','5-m41']]){
  counts(text,1,0);open(text);check(selectedObject()===at(id)&&!el('.port-focus'),'ambiguous drawing '+text);
 }
 counts('PP.11.1,2',1,2);counts('1.1, 2',6,12);counts('4a.1,2',1,2);
 for(const q of ['1.1,2','1.2']){
  query.focus();const buttons=lookup(q);press('Enter');
  check(!suggestions.hidden&&buttons[0].getAttribute('aria-selected')==='true','ambiguous Enter '+q);
  press('ArrowDown');press('Enter');
  check(selectedObject()===at('5-m9'),'wrong local outlet '+q);
  if(q==='1.2')focus('5-m9',2);
 }
 const socket=at('5-m7'),line=socket.ports[0],seat=seats().find(s=>s.room===fieldRoom.id&&!isStand(s));
 seat.profile=profileFor('network-test','ready');
 const pc=seat.profile.devices.find(isComputer),phone=seat.profile.devices.find(d=>d.type==='phone');
 pc.number='QA-LINE-PC';seat.profile.name='QA-PLACE';
 goToPort(socket,line.id);
 const row=el('.port-focus');
 for(const [field,value] of Object.entries({switchName:'QA-SW',switchPort:'7',vlan:'12',panel:'QA-PP',patch:'6'})){
  change(row.querySelector('[data-record="'+field+'"]'),value,'input');
 }
 const connect=row.querySelector('.assign-port');connect.open=true;connect.ontoggle();
 change(connect.querySelector('[data-link=seat]'),seat.id);
 connect.querySelector('[data-link-action=connect]').click();
 change(el('.port-list [data-link=phone-pc]'),diskUnit(pc));
 check(line.to.unit===diskUnit(phone)&&line.to.pc===diskUnit(pc),'LAN through phone');
 const settingsFor=()=>el('.port-list [data-port-id="1"] .port-settings');
 const editor=settingsFor();editor.open=true;editor.ontoggle();
 editor.querySelector('[data-link=label]').value='QA-CABLE';
 editor.querySelector('[data-link-action=edit-port]').click();
 change(el('.inspector [data-object-name]'),'QA-SOCKET','input');
 change(el('.inspector [data-outlet-tag]'),'QA-TAG','input');
 Object.assign(socket.ports[1],{switchName:'QA-SW',switchPort:'71',vlan:'127',panel:'QA-PP',patch:'61'});
 const second=at('4-m0');
 Object.assign(second.ports[0],{switchName:'QA-SW',switchPort:'31',vlan:'7',panel:'QA-PP',patch:'7'});
 const roundTrip=()=>applyLayout(JSON.parse(JSON.stringify(snapshotLayout(13))));
 // Older snapshots omitted empty sections. Preserve manual IDs, the
 // linked device behind the phone and explicit removals on a second load.
 const legacy=snapshotLayout(12);
 for(const key of ['stock','checks','removedFurniture','printers'])delete legacy[key];
 legacy.ports['4-m1']=[];legacy.ports['3-m0']=[at('3-m0').ports[1]];
 legacy.removedOutlets=['3-m130'];
 applyLayout(JSON.parse(JSON.stringify(legacy)));roundTrip();
 check(!missingLayoutObjects(legacy)&&!at('4-m1').ports.length&&names(at('3-m0'))==='10-04','legacy connectors restored incorrectly');
 counts('11-17',0);counts('10-03',0);
 for(const q of ['QA-SOCKET','QA-TAG']){open(q);check(selectedObject()===socket,'renamed outlet '+q)}
 check(linksTo(at(seat.id),diskUnit(pc))[0]?.p===socket.ports[0]&&socket.ports[0].vlan==='12','renamed cable lost on reload');
 counts('503.4А.1',0);counts('4a.1',0);
 for(const q of ['QA-CABLE','QA-SW 7','qa-sw / 7','QA-SW порт 7','VLAN 12','QA-SW 7 VLAN 12','QA-PP 6']){
  query.focus();open(q);focus(socket.id,1);
  const match=register(q,1).rows[0];
  check(match.textContent.includes('QA-LINE-PC')&&match.textContent.includes('QA-SOCKET'),'network chain '+q);
  match.click();focus(socket.id,1);
 }
 el('.port-focus [data-link-action=go-pc]').click();
 check(selectedObject()===at(seat.id)&&selectedUnit===pc.id,'downstream PC selected');
 deleteSelectedObject();roundTrip();
 check(!at(seat.id)&&!socket.ports[0].to&&socket.ports[0].switchPort==='7','removing seat left stale connection');
 counts('QA-PLACE',0);counts('QA-LINE-PC',0);
 second.ports[0].switchPort='7';
 counts('QA-SW 7',2);
 counts('QA-SW 7 VLAN 12',1);
 counts('QA-SW 7 VLAN 127',0);
 register('QA-SW 7',2,'conflict').dialog.close();
 query.focus();lookup('QA-SW 7');press('Enter');check(!suggestions.hidden,'conflicting switch pair auto-selected');
 press('ArrowUp');press('Enter');focus(socket.id,1);
 query.focus();lookup('QA-SW 7');press('ArrowDown');press('Enter');focus(second.id,1);
 deleteSelectedObject();roundTrip();
 register('QA-SW 7',0,'conflict').dialog.close();
 open('QA-SW 7');focus(socket.id,1);
 const remove=settingsFor();remove.open=true;remove.ontoggle();remove.querySelector('[data-link-action=remove-port]').click();accept.click();
 roundTrip();
 for(const q of ['QA-CABLE','QA-SW 7','QA-SW порт 7','QA-PP 6','VLAN 12','503.4А.1'])counts(q,0);
 open('QA-SW 71');focus(socket.id,2);
 return 'PASS';
}
const page=html.replace(anchor,()=>('try{document.title=('+checkOutlets.toString()+')()}catch(e){document.title="FAIL "+e.message+" "+e.stack}'));
const server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html;charset=utf-8');res.end(req.url==='/'?page:'')});
server.listen(0,'127.0.0.1',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-outlets-'));
 const exe=require('./browser-path.cjs');
 const proc=spawn(exe,['--headless=new','--disable-gpu','--disable-background-networking','--no-first-run','--no-default-browser-check','--user-data-dir='+dir,'--window-size=1600,1000','--dump-dom','http://127.0.0.1:'+server.address().port+'/'],{windowsHide:true,stdio:['ignore','pipe','ignore']});
 proc.on('error',e=>console.error(e.message));
 let out='';proc.stdout.on('data',v=>out+=v);
 const timer=setTimeout(()=>proc.kill(),45000);
 proc.on('close',()=>{clearTimeout(timer);server.close();fs.rmSync(dir,{recursive:true,force:true,maxRetries:3});const title=out.match(/<title>([^<]*)<\/title>/)?.[1];console.log(title||'No browser output');process.exitCode=title==='PASS'?0:1});
});
