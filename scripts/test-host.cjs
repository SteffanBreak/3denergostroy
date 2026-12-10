// Isolated end-to-end shell test. The browser only talks to loopback.
const fs=require('node:fs'),http=require('node:http'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process'),zlib=require('node:zlib');
const read=p=>fs.readFileSync(p,'utf8'),pub=p=>read('firebase-host/public/'+p);
const anchor='new ResizeObserver(draw).observe(canvas);update();';
const probe=`
(async()=>{
 try{
  if(hosted.role==='viewer'){
   if(!el('[data-edit=start]').hidden)throw Error('viewer edit control');
   let denied=false;
   try{await hostRequest('atlas-directory',{mode:'withdraw',rev:2})}catch{denied=true}
   if(!denied)throw Error('viewer publish');
   parent.postMessage({test:'VIEWER_OK'},hosted.origin);return;
  }
  startEditing();const s=seats().find(s=>!isStand(s));choose(s,true);
  const input=el('[data-record=employee]');input.value='TEST';input.dispatchEvent(new Event('input',{bubbles:true}));
  // A real key event captures the pre-edit state. Exercise draft transport explicitly too.
  trackDraft();if(!dirty)throw Error('dirty');
  input.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyS',key:'s',ctrlKey:true,bubbles:true,cancelable:true}));
  for(let i=0;i<80&&editing;i++)await new Promise(r=>setTimeout(r,40));
  if(editing||committed.rev!==2||siteById.get(s.id).profile.employee!=='TEST')throw Error('save '+el('.status').textContent);
  const old=await hostRequest('atlas-history',{rev:1});
  if(old.layout.rev!==1)throw Error('history');
  registry();const list=root.querySelector('dialog[open]'),q=list.querySelector('input');
  q.value='TEST';q.dispatchEvent(new Event('input',{bubbles:true}));list.querySelector('.atlas-list button').click();
  goBack();
  for(let i=0;i<60&&!root.querySelector('dialog[open]');i++)await new Promise(r=>setTimeout(r,40));
  const back=root.querySelector('dialog[open]');
  if(back?.querySelector('input')?.value!=='TEST')throw Error('browser back');
  back.close();
  const plans=staffPlans(),floor=plans.find(f=>f.floor===5),room=floor.places.find(p=>p.room==='513');
  floor.places.push({...room,kind:'person',title:'Тестовый контакт',phone:'1234'},{...room,kind:'printer',title:'Общий принтер'});
  await hostRequest('atlas-directory',{mode:'preview',rev:2,plans});
  await hostRequest('atlas-directory',{mode:'publish',rev:2,plans});
  const status=await hostRequest('atlas-directory',{mode:'status'});
  if(!status.stamp||!status.plans.length)throw Error('directory comparison');
  let blocked=false;
  try{await hostRequest('atlas-directory',{mode:'publish',rev:2,plans,stamp:'obsolete'})}catch{blocked=true}
  if(!blocked)throw Error('stale preview allowed');
  await staffDialog();
  const compare=root.querySelector('dialog[open]');
  if(!compare.textContent.includes('исчезнет 2'))throw Error('missing directory changes');
  compare.close();
  parent.postMessage({test:'PASS'},hosted.origin);
 }catch(e){parent.postMessage({test:'FAIL '+e.message},hosted.origin)}
})();`;
const model=read('office-map.html').replace(anchor,()=>anchor+probe);
const prefix='projects/demo/databases/(default)/documents/atlas/layout';
let layout={name:prefix,updateTime:'2026-01-01T00:00:00Z',fields:{rev:{integerValue:'1'},json:{stringValue:'{"rev":1,"rows":[]}'}}},history;
let directory,technicalRequests=0;
const mock=`<script>
const real=fetch;
window.fetch=(url,options)=>real(String(url).replace(/^https:\\/\\/[^/]+/,'/mock'),options);
window.addEventListener('message',async e=>{
 if(!e.data?.test)return;
 if(e.data.test==='VIEWER_OK'){real('/result',{method:'POST',body:'PASS'});return}
 let result=e.data.test;
 if(result==='PASS')try{
  if(!document.querySelector('#preview svg'))throw Error('preview missing');
  document.querySelector('#preview button').click();document.getElementById('logout').click();
  const f=document.querySelector('form');f.username.value='staff@example.invalid';f.password.value='test';f.requestSubmit();
  for(let i=0;i<100&&!document.getElementById('staff');i++)await new Promise(r=>setTimeout(r,40));
  const view=document.getElementById('staff'),q=view.querySelector('input');
  q.value='513';q.dispatchEvent(new Event('input'));view.querySelector('.way-list button').click();
  if(!view.querySelector('.way-info').textContent.includes('513')||!view.querySelector('polyline')||document.querySelector('iframe').hasAttribute('srcdoc'))throw Error('staff navigation');
  q.value='1234';q.dispatchEvent(new Event('input'));view.querySelector('.way-list button').click();
  if(view.querySelector('a')?.getAttribute('href')!=='tel:1234')throw Error('extension');
  q.value='принтер';q.dispatchEvent(new Event('input'));view.querySelector('.way-list button').click();
  if(!view.querySelector('.way-info').textContent.includes('Общий принтер'))throw Error('printer');
  document.getElementById('logout').click();if(document.getElementById('staff'))throw Error('staff logout');
  f.username.value='viewer';f.password.value='test';f.requestSubmit();return;
 }catch(err){result='FAIL '+err.message}
 real('/result',{method:'POST',body:result});
});
window.onload=()=>{const f=document.querySelector('form');f.username.value='admin';f.password.value='test';f.requestSubmit()};
</script>`;
let finish;
const server=http.createServer(async(req,res)=>{
 const p=req.url.split('?')[0];let body='';for await(const chunk of req)body+=chunk;
 if(p==='/result'){res.end('ok');finish(technicalRequests?'FAIL technical request by employee':body);return}
 if(req.headers.authorization==='Bearer staff'&&!p.endsWith('/directory')&&!p.endsWith('/atlasUsers/staff'))technicalRequests++;
 const send=(v,t='application/json')=>{res.setHeader('Content-Type',t);res.end(t==='application/json'?JSON.stringify(v):v)};
 if(p==='/')return send(pub('index.html').replace('</head>',mock+'</head>'),'text/html;charset=utf-8');
 if(['/site.js','/layout.mjs','/directory.mjs'].includes(p))return send(pub(p.slice(1)),'text/javascript');
 if(['/site.css','/directory.css'].includes(p))return send(pub(p.slice(1)),'text/css');
 if(p==='/project.json')return send({projectId:'demo',apiKey:'demo'});
 if(p.includes('signInWithPassword'))return send(body.includes('staff@')?{localId:'staff',idToken:'staff'}:{localId:'admin',idToken:'test'});
 if(p.endsWith('/atlasUsers/staff'))return send({fields:{role:{stringValue:'employee'}}});
 if(p.endsWith('/directory')){
  if(req.method==='PATCH')directory={...JSON.parse(body),updateTime:layout.updateTime};
  if(!directory)res.statusCode=404;
  return send(directory||{});
 }
 if(p.endsWith('/model'))return send({updateTime:layout.updateTime,fields:{gzip:{bytesValue:zlib.gzipSync(model).toString('base64')}}});
 if(p.endsWith('/layout'))return send(layout);
 if(p.endsWith('/history/1'))return send(history);
 if(p.endsWith('/documents:commit')){
  const [backup,save]=JSON.parse(body).writes;
  if(backup.update.name!==prefix+'/history/1'||save.update.name!==prefix||!save.currentDocument.updateTime){res.statusCode=400;return send({})}
  history=backup.update;history.fields.savedAt={timestampValue:layout.updateTime};
  layout={...save.update,updateTime:'2026-01-02T12:00:00Z'};return send({});
 }
 res.statusCode=404;send({});
});
server.listen(0,'127.0.0.1',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-shell-'));
 const exe=process.env.ATLAS_BROWSER||path.join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe');
 const proc=spawn(exe,['--headless=new','--disable-gpu','--disable-background-networking','--no-first-run','--no-default-browser-check','--user-data-dir='+dir,'http://127.0.0.1:'+server.address().port+'/'],{windowsHide:true,stdio:'ignore'});
 const timer=setTimeout(()=>finish('Timeout'),35000);
 finish=result=>{clearTimeout(timer);console.log(result);process.exitCode=result==='PASS'?0:1;proc.kill();server.close();server.closeAllConnections()};
});
