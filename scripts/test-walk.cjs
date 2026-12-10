// Isolated browser smoke test. Optional captures use a temporary profile and synthetic data.
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process');
const source=fs.readFileSync('office-map.html','utf8');
const anchor='new ResizeObserver(draw).observe(canvas);update();';
const mode=process.argv[2]||'test';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-walk-'));
const exe=process.env.ATLAS_BROWSER||path.join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe');
function run(mode){
 const check=(v,m)=>{if(!v)throw Error(m)};
 update();
 if(mode==='buttons'){exerciseControls();return}
 if(mode==='cards'){exerciseCards();return}
 if(mode.startsWith('map'))return;
 if(mode==='review'){reviewQueue();return}
 if(mode==='menu-mobile'){navToggle.click();return}
 if(mode==='dark'){themeChoice.value='dark';savePreferences();registry();return}
 if(mode.startsWith('admin-')){
  startEditing();choose(seats().find(s=>s.room===fieldRoom.id&&!isStand(s)),true);
  if(mode==='admin-full-mobile'){
   const c=el('.edit-level');c.value='full';c.dispatchEvent(new Event('change'));
   const visible=b=>{const r=b.getBoundingClientRect();return r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
   check(visible(el('.panelhead .jump'))&&visible(el('[data-edit=commit]')),'card or save covered');
   el('.panelhead .jump').click();check(visible(reopen),'cannot reopen card');
   expandTools.click();check(visible(el('[data-edit=empty]')),'cannot add desk');expandTools.click();
   reopen.click();check(visible(el('.seat-tabs button')),'tabs covered');
   el('.seat-tabs').children[2].click();check(seatView.index===2,'phone network tab');
   el('.seat-tabs').children[0].click();
  }
  if(mode==='admin-tools')el('.seat-tabs').children[1].click();
  return;
 }
 if(mode.startsWith('registry')){
  startEditing();registry();
  const dlg=root.querySelector('dialog[open]'),table=dlg.querySelector('table');
  check(table.rows.length>1&&dlg.scrollWidth<=dlg.clientWidth+1,'registry width');
  return;
 }
 if(mode==='admin'){startEditing();choose(seats().find(s=>s.room===fieldRoom.id&&!isStand(s)),true);return}
 if(mode.startsWith('staff')){
  const data=staffPlans();
  document.head.querySelectorAll('style').forEach(n=>n.remove());
  document.body.replaceChildren();
  const main=document.createElement('main');main.id='workspace';document.body.append(main);
  const view=document.createElement('div');main.append(view);
  for(const name of ['site','directory']){
   const link=document.createElement('link');link.rel='stylesheet';link.href='/'+name+'.css';document.head.append(link);
  }
  import('/directory.mjs').then(({showDirectory})=>{
   const third=data.find(f=>f.floor===3),twins=third.places.filter(p=>p.room==='313');
   third.places.push({...twins[0],kind:'person',title:'Только первая зона'});
   showDirectory(view,data,'Тестовый просмотр',{room:twins[1].roomId});
   const info=view.querySelector('.way-info');
   check(info.textContent.includes(twins[1].hint)&&!info.textContent.includes('Только первая зона'),'room link isolation');
   info.querySelector('button').click();
   const q=view.querySelector('input');q.value='513';q.dispatchEvent(new Event('input'));
   view.querySelector('.way-list button').click();
   const from=info.querySelector('select');from.value='3';from.onchange();
   check(info.textContent.includes('Поднимитесь на 5 этаж'),'change floor at lift');
   const svg=view.querySelector('svg'),zoom=view.querySelector('.way-map .way-buttons').children;
   zoom[2].click();const full=svg.getAttribute('viewBox');zoom[1].click();check(full!==svg.getAttribute('viewBox'),'zoom in');
   zoom[0].click();check(full===svg.getAttribute('viewBox'),'zoom out');
   info.querySelector('button').click();
   check(q.value==='513'&&!view.classList.contains('has-place'),'return to search');
   q.value='no-match';q.dispatchEvent(new Event('input'));
   view.querySelector('aside small button').click();check(!q.value&&view.querySelector('.way-list button'),'empty results recovery');
   q.value='513';q.dispatchEvent(new Event('input'));
   view.querySelector('.way-list button').click();
   requestAnimationFrame(()=>{document.title=view.querySelector('polyline')&&document.documentElement.scrollWidth<=innerWidth?'DIRECTORY_OK':'FAIL route or width'});
  });return;
 }
 preferences.simple=mode!=='gpu';
 explore.click();
 check(tour.open&&player&&explore.textContent.includes('Бета'),'start');
 check(!tour.querySelector('.walk-avatar'),'old picker');
 if(mode==='gpu')check(!world.hidden,'WebGL renderer unavailable');
 if(mode==='mobile'){
  check(innerWidth===390,'viewport');
  for(const node of [walkBar,posture,pad,el('.walk-exit')]){
   const r=node.getBoundingClientRect();
   check(r.width>0&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,'clipped '+node.className);
  }
 }
 if(mode==='test'){
  for(const n of [3,4,5]){
   level.value=n;level.onchange();check(player.scene.floor.n===n,'floor');
   switchCamera();check(!player.third,'first person');switchCamera();
   held.add('KeyW');held.add('ShiftLeft');lastTick=100;stepExplore(140);
   check(player.sprint,'run');stopControls();
   player.facing=true;player.stride=1;player.phase=1;player.crouch=1;showExplore();
   player.crouch=0;player.air=.25;showExplore();
   check(screen.width&&screen.height,'screen');
  }
  tour.close();check(!tour.open,'exit');
 }else if(mode!=='back'&&mode!=='gpu'){
  player.facing=true;player.phase=.95;player.stride=.7;
  if(mode==='crouch')player.crouch=1;
  showExplore();
 }
}
const probe='try{('+run.toString()+')('+JSON.stringify(mode)+');document.title="PASS"}catch(e){document.title="FAIL "+e.message+" "+e.stack}';
const tests=['buttons','cards'].includes(mode)?fs.readFileSync('scripts/controls.fixture.js','utf8'):'';
const page=source.replace(anchor,()=>anchor+tests+'\n'+probe);
const narrow='<!doctype html><style>*{margin:0;border:0}</style><iframe src="/phone" width="390" height="780" onload="document.title=this.contentDocument.title"></iframe>';
const server=http.createServer((req,res)=>{
 if(['/site.css','/directory.css','/directory.mjs'].includes(req.url)){
  res.setHeader('Content-Type',req.url.endsWith('css')?'text/css':'text/javascript');return res.end(fs.readFileSync('firebase-host/public'+req.url));
 }
 const phone=mode==='staff-mobile'?narrow.replace('onload="document.title=this.contentDocument.title"','onload="setInterval(()=>document.title=this.contentDocument.title,50)"'):narrow;
 res.setHeader('Content-Type','text/html;charset=utf-8');res.end(req.url==='/'&&(mode==='mobile'||mode.endsWith('-mobile'))?phone:['/','/phone'].includes(req.url)?page:'')
});
server.listen(0,'127.0.0.1',()=>{
 const png=path.join(dir,mode+'.png');
 const args=['--headless=new','--disable-background-networking','--no-first-run','--no-default-browser-check','--user-data-dir='+dir,'--window-size='+(mode==='mobile'?'420,820':'1000,720'),'--virtual-time-budget=1500','--dump-dom'];
 if(mode!=='test')args.push('--screenshot='+png);
 if(mode.endsWith('-mobile'))args.push('--window-size=390,844');
 if(['admin','admin-tools','staff','buttons','map-wide'].includes(mode))args.push('--window-size=1440,900');
 if(mode==='gpu')args.push('--enable-unsafe-swiftshader','--use-angle=swiftshader');
 else args.push('--disable-gpu');
 const proc=spawn(exe,[...args,'http://127.0.0.1:'+server.address().port+'/'],{windowsHide:true,stdio:['ignore','pipe','ignore']});
 let out='';proc.stdout.on('data',v=>out+=v);
 const timer=setTimeout(()=>proc.kill(),45000);
 proc.on('close',()=>{clearTimeout(timer);server.close();const title=out.match(/<title>([^<]*)<\/title>/)?.[1];console.log(title||'No browser output');if(mode!=='test')console.log(png);process.exitCode=title===(mode.startsWith('staff')?'DIRECTORY_OK':'PASS')?0:1});
});
