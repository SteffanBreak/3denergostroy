// Exercise the real sandboxed editor, atlas-save, merge and commit retry.
// Only the server state is simulated. Chromium runs in a disposable profile.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const http=require('node:http'),{spawn}=require('node:child_process');
const chrome=require('./browser-path.cjs');
const read=name=>fs.readFileSync(name,'utf8');
const {injectProbe}=require('./browser-fixture.cjs');

async function editorProbe(){
  const check=(yes,label)=>{if(!yes)throw Error(label+' · '+el('.status').textContent)};
  const send=live=>parent.postMessage({peer:live},hosted.origin);
  const dialog=()=>el('dialog[data-save-conflict][open]');
  const click=async button=>{
    button.click();
    for(let i=0;i<200&&root.inert;i++)await new Promise(resolve=>setTimeout(resolve,20));
    check(!root.inert,'editor remains locked');
  };
  startEditing();
  const seat=seats().find(s=>!isStand(s)&&s.profile.devices.some(d=>d.type==='monitor')).id;
  const profile=()=>siteById.get(seat).profile;
  const monitor=p=>p.devices.find(d=>d.type==='monitor');
  const other=snapshotLayout(2);
  other.profiles[seat]=structuredClone(profile());monitor(other.profiles[seat]).serial='REMOTE-1';
  send(other);profile().employee='Тест';trackDraft();
  await click(el('[data-edit=commit]'));
  check(!editing&&committed.rev===3&&profile().employee==='Тест'&&monitor(profile()).serial==='REMOTE-1','implicit desk merge');

  startEditing();
  const remote=snapshotLayout(4);
  remote.profiles[seat].notes='SERVER';monitor(remote.profiles[seat]).serial='REMOTE-2';
  send(remote);
  profile().notes='DRAFT';monitor(profile()).serial='LOCAL-2';monitor(profile()).asset='LOCAL-3';trackDraft();
  const open=async()=>{
    check(!await commitLayout()&&editing&&dirty&&dialog(),'field conflict');
    const picks=[...dialog().querySelectorAll('select')],save=dialog().querySelector('.primary-action');
    check(picks.length===2&&save.disabled&&picks.every(p=>!p.value),'choice must be explicit');
    check(['REMOTE-1','REMOTE-2','LOCAL-2','SERVER','DRAFT'].every(t=>dialog().textContent.includes(t)),'missing comparison');
    for(const [i,pick] of picks.entries()){
      pick.value=pick.closest('section').textContent.includes('LOCAL-2')?'mine':'live';
      pick.dispatchEvent(new Event('change',{bubbles:true}));
      check(save.disabled===(i===0),'partial choice accepted');
    }
    return save;
  };
  await open();dialog().querySelector('.atlas-top button').click();
  check(editing&&dirty&&profile().notes==='DRAFT'&&committed.rev===3,'close erased the draft');
  const stale=await open();send({...remote,rev:5});
  await click(stale);
  check(editing&&dirty&&dialog()?.textContent.includes('снова изменилась')&&!dialog().querySelector('select'),'stale decision applied');
  dialog().close();
  await click(await open());
  check(!editing&&committed.rev===6&&monitor(profile()).serial==='LOCAL-2'&&profile().notes==='SERVER'&&
    monitor(profile()).asset==='LOCAL-3','wrong branch selected');

  startEditing();
  const history=snapshotLayout(7);
  const entry=uid=>({...device('monitor',1),uid,asset:'INV-123',life:'Резерв'});
  const receive=uid=>{const d=entry(uid);recordMove(d,'Поступление','Склад');stock.push(d);trackDraft()};
  history.stock.push(entry('remote'));send(history);receive('local');
  check(!await commitLayout()&&editing&&dirty&&dialog()?.textContent.includes('INV-123')&&
    !dialog().querySelector('select')&&stock.length===1,'duplicate intake');
  const choose=value=>dialog().querySelector('[data-intake="'+value+'"]');
  check(choose('both')&&choose('live')&&dialog().textContent.includes('remote'),'receipt comparison');
  choose('both').click();check(confirmBox.open,'separate receipt unconfirmed');decline.click();
  check(dialog()&&editing&&dirty&&stock[0].uid==='local','cancel separate receipt');
  choose('live').click();check(confirmBox.open,'remove local receipt unconfirmed');await click(accept);
  check(!editing&&committed.rev===7&&stock.length===1&&stock[0].uid==='remote','use peer receipt without writing twice');
  startEditing();
  const another=snapshotLayout(8);another.stock.push({...entry('peer2'),asset:'INV-456'});send(another);
  receive('local2');stock.at(-1).asset='INV-456';trackDraft();
  check(!await commitLayout()&&choose('both'),'second comparison');
  choose('both').click();await click(accept);
  check(!editing&&committed.rev===9&&stock.length===3&&stock.some(d=>d.uid==='local2'),'confirmed separate receipt');
}

function fixture(source){
  const base={rev:1,rows:[]};
  let live=base,commits=0;
  const report=window.report;
  window.onerror=message=>report('FAIL host '+message);
  session={role:'admin',uid:'test',keyDraft:'draft',base,expires:Infinity,endpoint:location.origin+'/atlas/'};
  window.fetch=async(url,options)=>{
    if(url===session.endpoint+'layout')return Response.json({name:'test',updateTime:String(live.rev),fields:encoded(live)});
    if(url!==location.origin+':commit')throw Error('unexpected request');
    const [archive,save]=JSON.parse(options.body).writes;
    if(archive.update.fields.json.stringValue!==JSON.stringify(live)||save.currentDocument.updateTime!==String(live.rev))
      throw Error('bad precondition');
    live=unpack(save.update);commits++;
    return Response.json({});
  };
  window.addEventListener('message',e=>{
    if(e.source!==frame.contentWindow)return;
    if(e.data.peer)live=e.data.peer;
    if(e.data.result)report(e.data.result==='PASS'&&commits!==3?'FAIL unexpected write count '+commits:e.data.result);
  });
  $('gate').hidden=true;$('workspace').hidden=false;
  const state={layout:base,origin:location.origin,role:'admin'};
  const trap='<script>window.onerror=message=>parent.postMessage({result:"FAIL editor "+message},"*");</script>';
  frame.srcdoc=source.replace('<head>','<head>'+trap+'<script type="application/json" id="atlas-host-state">'+JSON.stringify(state)+'</script>');
}

const probe='('+editorProbe.toString()+')().then(()=>parent.postMessage({result:"PASS"},hosted.origin),e=>parent.postMessage({result:"FAIL "+e.message},hosted.origin));';
const source=injectProbe(read('office-map.html'),probe);
const script=read('firebase-host/public/site.js')+"\nimport {encoded} from './layout.mjs';\n("+fixture.toString()+')('+JSON.stringify(source)+');';
const capture='<script>const local=window.fetch.bind(window);window.report=msg=>local("/result",{method:"POST",body:msg});window.onerror=msg=>report("FAIL "+msg);</script>';
let finish;
const server=http.createServer(async(req,res)=>{
  if(req.url==='/result'){let body='';for await(const part of req)body+=part;res.end();finish(body);return}
  const name=req.url==='/'?'index.html':req.url.slice(1);
  if(!['site.js','layout.mjs','directory.mjs','index.html','site.css','directory.css'].includes(name)){res.writeHead(404);return res.end()}
  res.setHeader('Content-Security-Policy',"default-src 'none'; connect-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-src 'self' about:; img-src data: blob:");
  const type=name.endsWith('html')?'text/html':name.endsWith('css')?'text/css':'text/javascript';
  res.setHeader('Content-Type',type+'; charset=utf-8');
  const file=name==='site.js'?script:read('firebase-host/public/'+name);
  res.end(name==='index.html'?file.replace('</head>',capture+'</head>'):file);
});
server.listen(0,'127.0.0.1',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-conflicts-'));
  const browser=spawn(chrome,['--headless=new','--disable-background-networking','--disable-gpu','--no-first-run','--no-default-browser-check',
    '--user-data-dir='+dir,'http://127.0.0.1:'+server.address().port+'/'],{windowsHide:true,stdio:'ignore'});
  const timeout=setTimeout(()=>finish('Timed out waiting for editor'),35000);
  let result;
  finish=value=>{if(result)return;result=value;clearTimeout(timeout);browser.kill();server.close();server.closeAllConnections()};
  browser.on('close',()=>{
    if(!result)finish('Chrome closed unexpectedly');
    fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:180});
    if(result!=='PASS'){console.error(result);process.exitCode=1;return}
    console.log('PASS hosted default desk, compare, cancel, intervening save, mixed choices and duplicate intake');
  });
});
