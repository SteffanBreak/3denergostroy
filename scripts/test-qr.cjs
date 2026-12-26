// Start the actual map in an isolated frame for every scan, with synthetic records only.
'use strict';
const fs=require('node:fs'),run=require('./browser-probe.cjs');
const html=fs.readFileSync('office-map.html','utf8');
const start=html.indexOf('(function officeAtlas(){'),end=html.indexOf('</script>',start);
if(start<0||end<0)throw Error('Missing map startup');
const boot=html.slice(start,end).replace(/\}\)\(\);\s*$/,'window.qrState={id:state.selection,unit:selectedUnit,ready:confirmBox.open,start:()=>routeStart?.lobby&&routeStart.floor,confirm:()=>accept.click(),cancel:()=>decline.click()};})();');
function checkCodes(boot){
 const errors=[],check=(v,label)=>{if(!v)errors.push(label)};
 const origin='https://example.invalid',room='4-r0',seat='400-01',other='400-02';
 const layout={rev:1,rows:[[room,seat,31.182,1.512,0],[room,other,33,1.512,0]],profiles:{
  [seat]:{devices:[{type:'monitor',id:1,u:0,v:-.18,turn:0}]},[other]:{uid:'ТЕСТ-Ф02',devices:[]}
 }};
 function scan(target,data=layout,print=''){
  const frame=document.createElement('iframe');document.body.append(frame);
  try{
   const win=frame.contentWindow,doc=win.document;
   const host=doc.createElement('script'),source=doc.createElement('script'),empty=doc.createElement('script');
   host.id='atlas-host-state';host.type='application/json';
   host.textContent=JSON.stringify({origin,role:'admin',layout:data,target});
   empty.id='office-directory-data';empty.type='application/octet-stream';
   source.textContent=boot;
   doc.body.append(host,initialShell.cloneNode(true),document.getElementById('office-geometry').cloneNode(true),empty,source);
   const report=win.qrState;if(!report)throw Error('Map did not start for '+target);
   report.status=doc.querySelector('.status').textContent;
   report.stock=!!doc.querySelector('dialog[open]')?.textContent.includes('Склад');
   if(target.startsWith('lift=')){
    check(!report.start(),'lift chosen without confirmation');
    if(report.ready){if(print==='confirm')report.confirm();else report.cancel()}
    report.lift=report.start();return report;
   }
   if(print){
    const button=[...doc.querySelectorAll('.inspector button')].find(b=>b.textContent===print);
    if(!button)throw Error('Missing '+print);
    button.click();
    const card=doc.querySelector('dialog[open]');
    check(card.querySelector('img')?.src.startsWith('data:image/png;base64,'),'missing QR image');
    const url=new URL(card.querySelector('input').value);
    check(url.origin===origin,'wrong host');report.code=url.hash.slice(1);
   }
   return report;
  }finally{frame.remove()}
 }
 const before=scan('seat='+seat,layout,'QR-код рабочего места');
 check(before.id===seat&&before.code==='seat='+seat,'legacy seat code');
 const equipment=scan(before.code,layout,'QR-код устройства');
 check(equipment.code==='device='+encodeURIComponent('base/'+seat+'/1'),'legacy device code');
 check(scan(equipment.code).unit===1,'first device scan');
 const unicode='seat='+encodeURIComponent('ТЕСТ-Ф02');
 check(scan(unicode).id===other,'encoded UID');
 check(scan('room='+room).id===room,'room scan');
 for(const n of [3,4,5]){
  const opened=scan('lift='+n,layout,'confirm');
  check(opened.ready&&opened.lift===n,'start from lift '+n);
 }
 check(!scan('lift=3').lift,'ignore lift prompt');
 for(const id of ['','9','3.0','3&room=4-r0','03'])check(!scan('lift='+id).ready,'invalid lift '+id);
 applyLayout(layout);
 startEditing();choose(siteById.get(seat),true);
 const field=el('[data-record=employee]');field.value='TEST';field.dispatchEvent(new Event('input',{bubbles:true}));
 const saved=structuredClone(snapshotLayout(2));
 check(saved.profiles[seat].employee==='TEST'&&!saved.profiles[seat].uid&&scan(before.code,saved).id===seat,'ordinary edit invalidated a legacy code');
 const next=structuredClone(saved),source=next.profiles[seat],destination=next.profiles[other];
 destination.devices=[{...source.devices[0],uid:'base/'+seat+'/1',id:2}];
 source.devices[0].uid='replacement-device';source.uid='replacement-seat';
 const after=scan(equipment.code,next);
 check(after.id===other&&after.unit===2,'device moved and local slot reused');
 check(scan('seat=replacement-seat',next).id===seat,'new seat UID');
 const stored=structuredClone(next);stored.stock=stored.profiles[other].devices.splice(0);
 check(scan(equipment.code,stored).stock,'device returned to stock');
 const rejected=(target,data,why)=>{
  const result=scan(target,data);check(!result.id&&!result.stock&&result.status,why);
 };
 rejected(before.code,next,'old code opened a replacement seat');
 rejected('seat='+room,next,'room treated as a seat');
 rejected('room='+seat,next,'seat treated as a room');
 rejected('device=replacement-seat',next,'seat treated as a device');
 rejected('seat=replacement-device',next,'device treated as a seat');
 source.devices[0].uid=destination.devices[0].uid;source.uid=destination.uid;
 rejected(equipment.code,next,'ambiguous device UID');
 rejected(unicode,next,'ambiguous seat UID');
 const conflict=structuredClone(saved);conflict.profiles[other].uid=seat;
 rejected(before.code,conflict,'ambiguous seat code and UID');
 check(qrMatrix('Я'.repeat(53))?.length===37&&qrMatrix('Я'.repeat(53)+'a')===null,'QR byte limit');
 return {errors};
}
run(`()=>(${checkCodes})(${JSON.stringify(boot).replaceAll('<','\\u003c')})`);
