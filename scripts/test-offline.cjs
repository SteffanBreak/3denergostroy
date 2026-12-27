// Run the real self-contained HTML from disk with no web server or external data.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process'),{pathToFileURL}=require('node:url');
const exe=require('./browser-path.cjs');
const {injectProbe}=require('./browser-fixture.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-copy-'));
async function testOffline(){
 const check=(v,what)=>{if(!v)throw Error(what)};
 const stage=window.offlineStage;
 const at=id=>siteById.get(id);
 const desk=at('513-03'),room=fieldRoom.id;
 const audit={status:'issue',date:'2025-03-01',by:'QA',note:'Тест <экрана> & "кабеля"'};
 const input=(field,v)=>{field.value=v;field.dispatchEvent(new Event('input',{bubbles:true}))};
 const verify=value=>{
  const profile=desk.profile,pc=profile.devices.find(d=>d.uid==='pc-qa'),stand=at('printer-5-81'),printer=at('printer-5-82');
  check(profile.employee===value,'wrong layout '+stage+' expected '+value+' got '+profile.employee);
  check(profile.uid==='desk-qa'&&profile.survey.note===audit.note,'desk and survey');
  check(pc?.serial==='SN-QA'&&pc.asset==='000123'&&pc.checkedBy==='QA','equipment fields');
  check(stand?.profile.devices[0].uid==='stand-device'&&stand.profile.survey.note===audit.note,'stand');
  check(printer?.uid==='printer-qa'&&printer.publicRoom===room&&printer.service==='Тест замены'&&printer.survey.by==='QA','printer');
  check(stock[0]?.uid==='stock-qa'&&stock[0].serial==='IN-STOCK','nested stock card');
  check(linksTo(desk,diskUnit(pc))[0]?.p.switchPort==='17'&&linksTo(printer).length===1,'wiring');
  check(!at('4-m0').ports.length&&removedOutlets.has('3-m129'),'deleted ports and markers');
  check(checks[room]?.stage==='Частично заполнен'&&JSON.stringify(committed).length>16384,'large layout');
  check(!incompatibleLayout,'incompatible '+incompatibleLayout);
 };
 async function commit(value){
  desk.profile.employee=value;trackDraft();
  check(await el('[data-edit=commit]').onclick()===true&&!editing,'local commit');
  check(!el('[data-edit=download]').hidden,'download hidden');
  verify(value);
 }
 if(stage==='create'){
  startEditing();
  desk.profile=profileFor('qa','ready');const profile=desk.profile;
  Object.assign(profile,{uid:'desk-qa',survey:audit,employeeCode:'017'});
  const pc=profile.devices.find(isComputer),phone=profile.devices.find(d=>d.type==='phone');
  Object.assign(pc,{uid:'pc-qa',asset:'000123',checkedBy:'QA'});
  choose(desk);el('.seat-tabs').children[1].click();
  input(el('[data-equipment-card="'+pc.id+'"] [data-record=serial]'),'SN-QA');
  const deviceOnStand={...device('printer',1),uid:'stand-device'};
  restorePrinters({printers:[
   {id:'printer-5-81',floor:5,x:desk.x,y:desk.y,stand:true,profile:{...standProfile(),devices:[deviceOnStand],survey:audit}},
   {id:'printer-5-82',floor:5,x:desk.x,y:desk.y,uid:'printer-qa',publicRoom:room,survey:audit,service:'Тест замены'}
  ]});
  stock.push({...device('laptop',1),uid:'stock-qa',life:'Резерв'});
  stockCard(stock[0]);const card=root.querySelector('dialog[open]');
  input(card.querySelector('[data-record=serial]'),'IN-STOCK');card.close();
  const [a,b]=at('5-m43').ports;
  a.to={seat:desk.id,unit:diskUnit(phone),pc:diskUnit(pc),jack:'LAN'};a.switchPort='17';
  b.to={seat:'printer-5-82',unit:'printer',jack:'LAN'};
  at('4-m0').ports=[];removedOutlets.add('3-m129');
  for(const r of roomSites)checks[r.id]={stage:'Частично заполнен',notes:'QA'.repeat(90)};
  await commit('COPY A');
  // Reopen immediately without reloading. Edits must not mutate the committed snapshot.
  startEditing();
  const pending=at(desk.id).profile;
  pending.employee='CANCELLED';pending.devices.find(d=>d.uid==='pc-qa').serial='CANCELLED';
  pending.survey.note='CANCELLED';trackDraft();
  el('[data-edit=cancel]').click();
  check(confirmBox.open,'discard confirmation missing');accept.click();
  const restored=at(desk.id).profile;
  check(!editing&&restored.employee==='COPY A'&&restored.devices.find(d=>d.uid==='pc-qa').serial==='SN-QA'&&
    restored.survey.note==='Тест <экрана> & "кабеля"','cancel after local save changed committed data');
  let file;URL.createObjectURL=blob=>{file=blob;return 'blob:fixture'};
  HTMLAnchorElement.prototype.click=()=>{};
  el('[data-edit=download]').click();
  check(file?.type.startsWith('text/html'),'HTML missing');
  const encoded=await new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(file);
  });
  const result=document.createElement('div');result.id='offline-result';result.textContent=encoded;document.body.append(result);
 }else if(stage==='restore'){
  verify('COPY A');startEditing();
  desk.profile.notes='Unsaved';trackDraft();
  const before=JSON.stringify(snapshotLayout(committed.rev)),saved=JSON.stringify(committed);
  versions();
  const dlg=root.querySelector('dialog[open]'),file=[...dlg.querySelectorAll('input[type=file]')].at(-1);
  const launch=()=>[...dlg.querySelectorAll('button')].find(b=>b.textContent==='Открыть как черновик');
  const upload=async layout=>{
   const files=new DataTransfer();
   files.items.add(new File([JSON.stringify(layout)],'copy.json',{type:'application/json'}));
   file.files=files.files;await file.onchange();
  };
  await upload(JSON.parse(before));
  check(dlg.textContent.includes('Восстановление всей карты')&&!launch(),'identical restore');
  const changed=JSON.parse(before);
  delete changed.profiles[desk.id].notes;
  changed.profiles[desk.id].employee='QA';changed.stock=[];delete changed.checks;
  changed.removedOutlets=[];changed.removedFurniture=['test-item'];
  await upload(changed);
  const summary=dlg.querySelector('.restore-summary');
  check(summary?.textContent.includes(roomTitle(fieldRoom))&&summary.querySelector('details.restore-row:not([open])'),
   'missing room names or collapsed list for a large restore');
  check(summary&&summary.textContent.includes(desk.id)&&summary.textContent.includes('stock-qa')&&
    summary.textContent.includes('3-m129')&&summary.textContent.includes('test-item')&&
    summary.textContent.includes(room)&&summary.textContent.includes('обследования'),'preview omitted change');
  check(!summary.textContent.includes('Unsaved')&&!summary.textContent.includes('IN-STOCK'),'preview should not dump private fields');
  check(before===JSON.stringify(snapshotLayout(committed.rev)),'preview mutated layout');
  launch().click();
  check(confirmBox.open&&confirmBox.textContent.includes('целиком')&&dlg.open,'full replacement warning');
  decline.click();
  check(dlg.open&&launch()&&before===JSON.stringify(snapshotLayout(committed.rev)),'cancel lost comparison or draft');
  await upload({rev:1,rows:[],profiles:{'599-01':{devices:[]}}});
  launch().click();accept.click();
  check(dlg.open&&dlg.textContent.includes('599-01')&&before===JSON.stringify(snapshotLayout(committed.rev)),'invalid replacement');
  await upload({rev:1,rows:[]});
  launch().click();accept.click();
  check(!dlg.open&&editing&&!stock.length&&!at(desk.id).profile.employee&&saved===JSON.stringify(committed),'restore should only replace draft');
  undoEdit();
  check(before===JSON.stringify(snapshotLayout(committed.rev))&&saved===JSON.stringify(committed),'undo replacement');
 }else if(stage==='change'){
  verify('COPY A');startEditing();await commit('ORIGINAL B');
 }else if(stage==='edit-copy'){
  verify('COPY A');startEditing();await commit('COPY C');
 }else if(stage==='legacy'){
  check(desk.profile.employee==='LEGACY'&&committed.rev===123,'old private-host layout not restored');
  const key='codex:visualization-widget-state-v2:'+JSON.stringify([location.pathname,location.search]);
  const old=localStorage.getItem(key);
  startEditing();desk.profile.employee='MIGRATED';trackDraft();
  check(await commitLayout()===true&&localStorage.getItem(key)===old,'legacy snapshot should remain available');
 }else if(stage==='migrated'){
  check(desk.profile.employee==='MIGRATED'&&committed.rev>123,'new storage not preferred after migration');
 }else if(stage==='undo'){
  startEditing();
  const created=addDesk('empty',null,roomSites.find(r=>r.label==='400'));
  check(created&&await commitLayout(),'save a new local desk');
  startEditing();choose(at(created.id));
  input(el('.inspector [data-record=employee]'),'QA');
  finishEditAction();check(dirty&&editUndo.length===1,'local name change');
  undoEdit();
  check(!dirty&&!at(created.id).profile.employee,'undo should leave no unsaved changes after local save');
  el('[data-edit=cancel]').click();check(!editing&&!confirmBox.open,'spurious discard prompt');
 }else if(stage==='full'){
  startEditing();desk.profile.employee='UNSAVED';trackDraft();
  Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')};
  check(await commitLayout()===false&&editing&&dirty&&!root.inert,'failed write closed the draft');
  choose(desk);
  const download=el('[data-edit=download]');
  check(!download.hidden,'fallback download disappeared when selecting a desk');
  let file;URL.createObjectURL=blob=>{file=blob;return 'blob:fixture'};
  HTMLAnchorElement.prototype.click=()=>{};download.click();
  const seed=new DOMParser().parseFromString(await file.text(),'text/html').getElementById('office-layout-seed');
  check(JSON.parse(seed.textContent).profiles[desk.id].employee==='UNSAVED','fallback did not contain unsaved draft');
 }else verify(stage);
 document.title='PASS';
}
function run(file,html,stage,profile='default',before=''){
 const location=path.join(dir,file);
 const data='<script>window.offlineStage='+JSON.stringify(stage)+';'+before+'</script>';
 fs.writeFileSync(location,html.replace('<head>',()=>'<head>'+data));
 const proc=spawnSync(exe,['--headless=new','--disable-background-networking','--disable-gpu','--no-default-browser-check','--no-first-run',
   '--user-data-dir='+path.join(dir,profile),'--virtual-time-budget=2000','--dump-dom',pathToFileURL(location).href],
   {encoding:'utf8',timeout:45000,maxBuffer:16*1024*1024});
 if(proc.error)throw proc.error;
 const title=proc.stdout.match(/<title>([^<]*)<\/title>/)?.[1];
 if(title!=='PASS')throw Error(stage+' '+(title||'no browser output'));
 return proc.stdout;
}
try{
 const sample={computers:[{seat:'513-03',name:'QA-PC',status:'ok',enabled:true}]};
 const template=fs.readFileSync('office-map.html','utf8');
 const withSeed=template.replace('type="application/octet-stream"></script>','type="application/octet-stream">'+Buffer.from(JSON.stringify(sample)).toString('base64')+'</script>');
 const origin=injectProbe(withSeed,';('+testOffline.toString()+')().catch(e=>document.title="FAIL "+e.message+" "+e.stack);');
 const first=run('office-domain.html',origin,'create');
 const exported=Buffer.from(first.match(/<div id="offline-result">([^<]+)<\/div>/)[1],'base64').toString('utf8');
 if(!exported.includes('id="office-layout-seed"')||!exported.includes(Buffer.from(JSON.stringify(sample)).toString('base64')))throw Error('missing layout or directory');
 run('office-domain.html',origin,'restore');
 run('office-domain.html',origin,'change');
 run('office-domain.html',origin,'ORIGINAL B');
 run('office-layout.html',exported,'COPY A','fresh');
 run('office-layout.html',exported,'edit-copy');
 run('office-layout.html',exported,'COPY C');
 run('office-domain.html',origin,'ORIGINAL B');
 const legacy={privateContent:{edition:'office-room-513-v1',layout:{rev:123,rows:[],profiles:{'513-03':{employee:'LEGACY',devices:[]}}}}};
 run('index.html',origin,'legacy','legacy','localStorage.setItem("codex:visualization-widget-state-v2:"+JSON.stringify([location.pathname,location.search]),'+JSON.stringify(JSON.stringify(legacy))+');');
 run('index.html',origin,'migrated','legacy');
 run('full.html',origin,'full','full');
 run('undo.html',origin,'undo','undo');
 console.log('PASS offline save, download, independent HTML copies, nested editor and legacy layout');
}finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:150})}
