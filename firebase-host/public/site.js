import {merge,unpack,writes,changedObjects} from './layout.mjs';
import {directoryData,showDirectory} from './directory.mjs';
const $ = id => document.getElementById(id);
let frame = document.querySelector('iframe');
let session;
const jsonHeaders = { 'Content-Type': 'application/json' };
// Only messages we wrote for the sign-in form are safe and useful there.
class AccessIssue extends Error {}

async function config() {
  const r = await fetch('/project.json', {cache:'no-store'});
  if (!r.ok) throw new AccessIssue('Не удалось загрузить параметры атласа. Обратитесь в ИТ.');
  return r.json();
}
async function token(s,signal) {
  if (Date.now() < s.expires) return s.idToken;
  const r = await fetch('https://securetoken.googleapis.com/v1/token?key='+encodeURIComponent(s.key), {
    method:'POST', signal, body:new URLSearchParams({grant_type:'refresh_token',refresh_token:s.refresh})
  });
  if (!r.ok && s.role==='employee' && ![400,401,403].includes(r.status)) throw new TypeError(connectionHint);
  if (!r.ok) throw new AccessIssue('Сеанс истёк. Войдите снова.');
  const data = await r.json();
  s.refresh=data.refresh_token; s.idToken=data.id_token; s.expires=Date.now()+3000000;
  return s.idToken;
}
async function read(s,name,signal,endpoint=s.endpoint) {
  const r=await fetch(endpoint+name,{headers:{Authorization:'Bearer '+await token(s,signal)},signal,cache:'no-store'});
  if(r.status===404 && ['layout','directory'].includes(name.split('?')[0]))return null;
  if(!r.ok&&s.role==='employee'){
    if([401,403,404].includes(r.status))throw new AccessIssue('Доступ к справочнику изменился. Войдите снова или обратитесь в ИТ.');
    throw new TypeError(connectionHint);
  }
  if(!r.ok)throw new AccessIssue('Нет доступа к карте или база недоступна.');
  return r.json();
}
async function saveLayout(s,original,mine,options={}){
  const signal=AbortSignal.timeout(45000);
  let old=await read(s,'layout',signal);
  for(let attempt=0;attempt<2;attempt++){
    const live=unpack(old);
    if(live.rev<original.rev)throw Error('Версия карты изменилась. Скачайте черновик и войдите заново.');
    if(!options.resolution&&!changedObjects(mine,live).length)return live;
    const next=live.rev===original.rev&&!options.resolution?mine:merge(original,mine,live,options);
    if(next!==mine&&!changedObjects(next,live).length)return live;
    const body=JSON.stringify({writes:writes(old.name,old,next,s.uid)});
    const auth=await token(s,signal);
    if(session!==s)throw Error('Сеанс завершён.');
    let response;
    try{
      response=await fetch(s.endpoint.slice(0,-7)+':commit',{
        method:'POST',headers:{...jsonHeaders,Authorization:'Bearer '+auth},body,signal
      });
    }catch{
      // A dropped reply can still mean that both writes were committed.
    }
    if(response?.ok)return next;
    const denied=response?.status===403,stale=denied||[400,409,412].includes(response?.status);
    const rejection='Запись отклонена. Проверьте права и версию карты.';
    if(response&&!stale&&response.status<500)throw Error(rejection);
    const previous=old;
    try{
      const check=AbortSignal.timeout(15000);
      old=await read(s,'layout',check);
      if(denied){
        // The revision rule may reject an obsolete commit before the version
        // precondition is evaluated. Require proof of the intervening save
        // and continued admin access to the exact archived snapshot.
        if(!old||unpack(old).rev<=live.rev)throw Error(rejection);
        const history=await read(s,'layout/history/'+live.rev,check);
        if(unpack(history).rev!==live.rev||
           history.fields.json.stringValue!==previous.fields.json.stringValue)throw Error(rejection);
      }
    }catch{throw Error(denied?rejection:'Не удалось подтвердить сохранение. Проверьте связь и повторите попытку.')}
    const current=unpack(old);
    if(current.rev===next.rev&&!changedObjects(next,current).length)return current;
    // Only retry a rejected precondition after another editor advanced the revision.
    if(!stale||current.rev<=live.rev||signal.aborted)break;
  }
  throw Error('Сохранение не подтверждено. Черновик остался в редакторе. Повторите попытку.');
}
function displayStaff(s,doc){
  const view=document.createElement('section');view.id='staff';
  const resume=s.staff?.snapshot();
  const target=new URLSearchParams(resume?'':location.hash.slice(1,450));
  let next;
  try{
    const plans=JSON.parse(doc.fields.json.stringValue);
    next=showDirectory(view,plans,'Обновлено '+new Date(doc.updateTime).toLocaleString('ru'),{
      origin:location.origin,room:target.get('room'),lift:target.get('lift'),resume
    });
  }catch{throw new AccessIssue('Не удалось открыть справочник. Попросите ИТ проверить публикацию.')}
  if(s.staff){
    s.staff.disconnect();
    $('staff').replaceWith(view);
  }else{
    const note=document.createElement('div');
    note.id='staff-update';note.setAttribute('role','status');note.hidden=true;
    $('workspace').append(note,view);
  }
  s.staff=next;s.published=doc.updateTime;
}
function staffNotice(s,text='',warning=false){
  const note=$('staff-update');
  clearTimeout(s.noticeTimer);
  note.hidden=!text;note.textContent=text;note.classList.toggle('warning',warning);
  if(text&&!warning)s.noticeTimer=setTimeout(()=>{note.hidden=true;note.textContent=''},6000);
}
async function checkStaff(){
  const s=session;
  if(!s?.staff||s.checking||document.hidden)return;
  s.checking=true;
  try{
    const signal=AbortSignal.timeout(15000);
    const membership=await read(s,s.uid,signal,s.endpoint.slice(0,-6)+'atlasUsers/');
    if(session!==s)return;
    if(membership?.fields?.role?.stringValue!=='employee')throw new AccessIssue('Роль изменилась. Войдите снова или обратитесь в ИТ.');
    // Re-publishing routes can change updateTime without a new layout revision.
    const meta=await read(s,'directory?mask.fieldPaths=rev',signal);
    if(session!==s)return;
    if(meta?.updateTime&&meta.updateTime===s.published){
      if($('staff-update').classList.contains('warning'))staffNotice(s);
      return;
    }
    const latest=meta&&await read(s,'directory',signal);
    if(session!==s)return;
    if(!latest)throw new AccessIssue('Справочник снят с публикации. Обратитесь в ИТ.');
    displayStaff(s,latest);
    staffNotice(s,s.staff.lostDestination?'Справочник обновлён. Выберите место заново.':'Справочник обновлён.');
  }catch(err){
    if(session!==s)return;
    if(err instanceof AccessIssue){
      $('logout').click();inform(err.message,true);
    }else staffNotice(s,'Не удалось проверить обновления. Открыта прежняя версия.',true);
  }finally{s.checking=false}
}
document.addEventListener('visibilitychange',checkStaff);
window.addEventListener('pageshow',checkStaff);
window.addEventListener('online',checkStaff);
async function load(s) {
  if(s.role==='employee'){
    const doc=await read(s,'directory');
    if(session!==s)return;
    if(!doc)throw new AccessIssue('Справочник пока не опубликован. Обратитесь в ИТ.');
    displayStaff(s,doc);
    frame.hidden=true;document.querySelector('header').hidden=false;
    $('role').textContent='Сотрудник';$('gate').hidden=true;$('workspace').hidden=false;return;
  }
  frame.hidden=false;
  const [base, saved]=await Promise.all([read(s,'model'),read(s,'layout')]);
  if(!base?.fields?.gzip?.bytesValue)throw new AccessIssue('Карта пока не загружена. Обратитесь в ИТ.');
  const bytes=Uint8Array.from(atob(base.fields.gzip.bytesValue),c=>c.charCodeAt(0));
  const source=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  if(!saved)throw new AccessIssue('Расстановка отсутствует. Обратитесь к владельцу проекта.');
  const layout=s.base=unpack(saved);
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(source.replaceAll('\r','')));
  const version=Array.from(new Uint8Array(digest).slice(0,5),x=>x.toString(16).padStart(2,'0')).join('')+' · '+new Date(base.updateTime).toLocaleDateString('ru');
  let draft=null;
  try{if(s.role==='admin')draft=JSON.parse(sessionStorage.getItem(s.keyDraft))}catch{}
  s.unopenedDraft=draft?.layout!=null;
  let preferences={};
  try{preferences=JSON.parse(localStorage.getItem('atlas-appearance-v1'))||{}}catch{}
  const state=JSON.stringify({role:s.role,origin:location.origin,layout,preferences,version,draft,target:location.hash.slice(1,450),tickets:!!s.ticketTemplate}).replaceAll('<','\\u003c');
  document.querySelector('header').hidden=source.includes('atlas-logout');
  const policy="default-src 'none'; script-src 'unsafe-inline' https://office-atlas-lz77t1sj.web.app; style-src 'unsafe-inline'; img-src https://office-atlas-lz77t1sj.web.app data: blob:; connect-src https://office-atlas-lz77t1sj.web.app; form-action 'none'; base-uri 'none'";
  if(session!==s)return;
  frame.srcdoc=source.replace('<head>',()=>'<head><meta http-equiv="Content-Security-Policy" content="'+policy+'"><script type="application/json" id="atlas-host-state">'+state+'</script>');
  $('role').textContent=s.role==='admin'?'Администратор':'Просмотр';
  $('gate').hidden=true; $('workspace').hidden=false;
}
const login=$('login'),submit=login.querySelector('button[type=submit]'),reset=$('resetPassword');
const connectionHint='Не удалось связаться с атласом. Проверьте соединение и повторите попытку.';
function inform(message='',error=false,field=null){
  $('notice').textContent=message;
  $('notice').dataset.error=String(error);
  for(const control of [login.username,login.password])control.removeAttribute('aria-invalid');
  if(field){field.setAttribute('aria-invalid','true');field.focus()}
}
function pending(button,busy){
  submit.disabled=reset.disabled=busy;
  login.username.readOnly=login.password.readOnly=busy;
  if(busy)button.setAttribute('aria-busy','true');else button.removeAttribute('aria-busy');
}
function clearLogin(){
  login.password.value=login.username.value='';
  login.querySelector('.access-help').open=false;
  $('reveal').checked=false;$('reveal').onchange();$('capsLock').hidden=true;
  inform();
}
for(const name of ['keydown','keyup'])login.password.addEventListener(name,e=>{
  $('capsLock').hidden=!e.getModifierState?.('CapsLock');
});
login.password.onblur=()=>{$('capsLock').hidden=true};
login.oninput=e=>{if(e.target===login.username||e.target===login.password)inform()};
$('reveal').onchange=()=>{login.password.type=$('reveal').checked?'text':'password'};
$('resetPassword').onclick=async()=>{
  const email=$('login').username.value.trim().toLowerCase(),b=$('resetPassword');
  if(b.disabled)return;
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.endsWith('@atlas.invalid')){
    inform('Укажите рабочую почту личной учётной записи.',true,login.username);return;
  }
  pending(b,true);inform('Запрашиваем ссылку…');
  try{
    const {apiKey}=await config();
    const r=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key='+encodeURIComponent(apiKey),{
      method:'POST',headers:jsonHeaders,body:JSON.stringify({requestType:'PASSWORD_RESET',email})
    });
    if(!r.ok&&(await r.json()).error?.message!=='EMAIL_NOT_FOUND')throw Error();
    inform('Если почта зарегистрирована, на неё придёт ссылка. Проверьте также папку «Спам».');
  }catch{inform('Не удалось запросить ссылку. Попробуйте позже или обратитесь в ИТ.',true)}
  finally{pending(b,false);$('notice').scrollIntoView({block:'nearest'})}
};
$('login').onsubmit=async e=>{
  e.preventDefault();
  const form=e.currentTarget,button=form.querySelector('button[type=submit]');
  if(button.disabled)return;
  const role=form.username.value.trim().toLowerCase();
  const shared=['admin','viewer'].includes(role);
  if(!shared&&!/^[^\s@]+@[^\s@]+$/.test(role)){
    inform('Введите логин или рабочую почту.',true,login.username);return;
  }
  pending(button,true);button.textContent='Входим…';inform();
  try {
    const {apiKey,projectId,ticketTemplate}=await config();
    const r=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+encodeURIComponent(apiKey),{
      method:'POST',headers:jsonHeaders,body:JSON.stringify({email:shared?role+'@atlas.invalid':role,password:form.password.value,returnSecureToken:true})
    });
    if(r.status>=500)throw new AccessIssue(connectionHint);
    if(!r.ok)throw new AccessIssue(r.status===429?'Слишком много попыток. Попробуйте позднее.':'Проверьте логин и пароль.');
    const data=await r.json();
    session={role,key:apiKey,idToken:data.idToken,refresh:data.refreshToken,expires:Date.now()+3000000,
      endpoint:'https://firestore.googleapis.com/v1/projects/'+projectId+'/databases/(default)/documents/atlas/'};
    session.uid=data.localId;session.keyDraft='atlas-draft:'+projectId+':'+data.localId;
    if(typeof ticketTemplate==='string'&&/^https:\/\/[^/]+\/.*\{id\}/.test(ticketTemplate))session.ticketTemplate=ticketTemplate;
    if(!shared){
      const membership=await read({...session,endpoint:session.endpoint.slice(0,-6)+'atlasUsers/'},data.localId);
      session.role=membership?.fields?.role?.stringValue;
      if(!['viewer','admin','employee'].includes(session.role))throw new AccessIssue('Роль не назначена. Обратитесь в ИТ.');
    }
    await load(session);clearLogin();
  }catch(err){
    session=null;
    const message=err instanceof AccessIssue?err.message:
      err instanceof TypeError?connectionHint:'Не удалось открыть карту. Обратитесь в ИТ.';
    inform(message,true);$('notice').scrollIntoView({block:'nearest'});
  }finally{pending(button,false);button.textContent='Войти'}
};
window.addEventListener('beforeunload',e=>{if(session?.dirty){e.preventDefault();e.returnValue=''}});
$('logout').onclick=()=>{
  if((session?.dirty||session?.unopenedDraft)&&!confirm('Выйти и удалить несохранённый черновик этой вкладки?'))return;
  try{sessionStorage.removeItem(session.keyDraft)}catch{}
  session?.staff?.disconnect();clearTimeout(session?.noticeTimer);$('staff-update')?.remove();
  session?.updates?.close();$('staff')?.remove();$('preview')?.remove();
  session=null;
  // Destroy the nested browsing context, including its private navigation history.
  const empty=document.createElement('iframe');
  for(const a of frame.attributes)if(!['src','srcdoc','hidden'].includes(a.name))empty.setAttribute(a.name,a.value);
  frame.replaceWith(empty);frame=empty;
  clearLogin();$('workspace').hidden=true;$('gate').hidden=false;login.username.focus()
};
setInterval(async()=>{
  const s=session;
  if(s?.staff)return checkStaff();
  if(!s?.base||document.hidden||s.busy||s.checking)return;
  s.checking=true;
  try{
    const meta=await read(s,'layout?mask.fieldPaths=rev');
    if(Number(meta.fields.rev.integerValue)>s.base.rev){
      const latest=unpack(await read(s,'layout'));
      if(session===s&&!s.busy&&latest.rev>s.base.rev)s.updates?.postMessage({type:'atlas-latest',layout:latest});
    }
  }catch{if(session===s)frame.contentWindow.postMessage({type:'atlas-offline'},'*')}
  finally{s.checking=false}
},120000);
window.addEventListener('message',async e=>{
  if(!session || session.role==='employee'||e.source!==frame.contentWindow || e.origin!=='null')return;
  if(e.data?.type==='atlas-subscribe'&&e.ports[0]){session.updates?.close();session.updates=e.ports[0];return}
  if(e.data?.type==='atlas-logout'){$('logout').click();return}
  if(e.data?.type==='atlas-ticket'&&session.ticketTemplate&&/^[\w.-]{1,80}$/.test(e.data.id)){
    const url=new URL(session.ticketTemplate.replace('{id}',encodeURIComponent(e.data.id)));
    if(url.protocol==='https:')window.open(url.href,'_blank','noopener,noreferrer');
    return;
  }
  if(e.data?.type==='atlas-preferences'){
    const value=e.data.preferences;
    if(value && ['light','dark'].includes(value.theme)){
      try{
        const encoded=JSON.stringify(value);
        if(encoded.length<2048)localStorage.setItem('atlas-appearance-v1',encoded);
      }catch{}
    }
    return;
  }
  if(e.data?.type==='atlas-adopt'&&e.data.layout?.rev>session.base.rev){session.base=e.data.layout;return}
  if(e.data?.type==='atlas-draft'&&session.role==='admin'){
    session.dirty=!!e.data.layout;
    try{
      if(session.dirty)sessionStorage.setItem(session.keyDraft,JSON.stringify({base:e.data.original||session.base,layout:e.data.layout}));
      else sessionStorage.removeItem(session.keyDraft);
      session.unopenedDraft=false;
    }catch{frame.contentWindow.postMessage({type:'atlas-storage-error'},'*')}
    return;
  }
  if(!['atlas-directory','atlas-save','atlas-history','atlas-compare','atlas-export'].includes(e.data?.type)||!e.ports[0])return;
  const port=e.ports[0],s=session;
  try {
    if(s?.role!=='admin')throw new Error('Требуется вход администратора.');
    if(e.data.type==='atlas-directory'){
      const {mode,rev,plans}=e.data;
      const doc=await read(s,'directory');
      if(session!==s)throw Error('Сеанс завершён.');
      if(mode==='status'){
        // Compare the exact employee projection, including rounded paths and links.
        // A model-only release can change routes without incrementing layout.rev.
        const previous=doc?directoryData(JSON.parse(doc.fields.json.stringValue)):[];
        const result={rev:Number(doc?.fields.rev.integerValue)||0,stamp:doc?.updateTime||'',plans:previous};
        if(plans){
          const next=directoryData(plans);
          const geometry=items=>new Map(items.map(({floor,places,...plan})=>[floor,JSON.stringify([
            plan,places.map(({kind,roomId,point,path,toRoom})=>[kind,roomId,point,path,toRoom])
          ])]));
          const a=geometry(previous),b=geometry(next);
          result.changed=JSON.stringify(previous)!==JSON.stringify(next);
          result.routeFloors=[...new Set([...a.keys(),...b.keys()])].filter(n=>a.get(n)!==b.get(n));
        }
        port.postMessage(result);return;
      }
      if(mode==='preview'){
        const dlg=document.createElement('dialog'),close=document.createElement('button'),view=document.createElement('section');
        dlg.id='preview';close.textContent='Закрыть предпросмотр';close.onclick=()=>dlg.close();dlg.onclose=()=>dlg.remove();
        showDirectory(view,plans,'Предпросмотр · версия '+rev,{origin:location.origin});dlg.append(close,view);document.body.append(dlg);dlg.showModal();
        port.postMessage({ok:true});return;
      }
      if(!['publish','withdraw'].includes(mode)||s.dirty||s.busy||rev!==s.base.rev)throw Error('Сначала сохраните карту и обновите предпросмотр.');
      if(e.data.stamp!==undefined&&e.data.stamp!==(doc?.updateTime||''))throw Error('Справочник изменил другой администратор. Откройте его заново и проверьте отличия.');
      const auth=await token(s),headers={...jsonHeaders,Authorization:'Bearer '+auth};
      const condition=doc?'updateTime='+encodeURIComponent(doc.updateTime):'exists=false';
      let options={method:'DELETE',headers};
      if(mode==='publish'){
        const json=JSON.stringify(directoryData(plans));
        if(new TextEncoder().encode(json).length>750000)throw Error('Справочник превышает 750 КБ.');
        options={method:'PATCH',headers,body:JSON.stringify({fields:{rev:{integerValue:String(rev)},json:{stringValue:json}}})};
      }
      if(session!==s)throw Error('Сеанс завершён.');
      if(!doc&&mode==='withdraw'){port.postMessage({ok:true});return}
      const r=await fetch(s.endpoint+'directory?currentDocument.'+condition,options);
      if(!r.ok)throw Error('Справочник не изменён. Проверьте права и актуальность версии карты.');
      port.postMessage({ok:true});return;
    }
    if(e.data.type==='atlas-compare'){
      port.postMessage({changed:changedObjects(e.data.layout,e.data.current)});
      return;
    }
    if(e.data.type==='atlas-history'){
      const rev=e.data.rev;
      if(!Number.isSafeInteger(rev)||rev<1)throw Error('Укажите номер версии.');
      const doc=await read(s,'layout/history/'+rev);
      const previous=unpack(doc);
      const current=e.data.current||s.base;
      if(session===s)port.postMessage({layout:previous,changed:changedObjects(previous,current),author:doc.fields.author.stringValue,date:doc.fields.savedAt.timestampValue});
      return;
    }
    if(e.data.type==='atlas-export'){
      const csv=typeof e.data.csv==='string';
      let file,name;
      if(e.data.kind==='lift'){
        const {floor,image}=e.data;
        if(![3,4,5].includes(floor)||!(image instanceof Blob)||image.type!=='image/png'||!image.size||image.size>1024*1024)
          throw Error('Не удалось подготовить табличку для печати.');
        file=image;name='atlas-lift-'+floor+'.png';
      }else{
        file=new Blob([csv?e.data.csv:JSON.stringify(e.data.layout)],{type:csv?'text/csv;charset=utf-8':'application/json'});
        name=csv?'atlas.csv':'atlas-'+s.base.rev+'.json';
      }
      const url=URL.createObjectURL(file),a=document.createElement('a');
      a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
      port.postMessage({ok:true});return;
    }
    const {layout,base}=e.data;
    if(!Number.isSafeInteger(base)||layout?.rev!==base+1||!Array.isArray(layout.rows))throw new Error('Некорректная расстановка.');
    if(s.busy||base!==s.base.rev)throw Error('Проверьте версию и повторите сохранение.');
    s.busy=true;
    try{
      const {defaults,resolution}=e.data;
      const saved=await saveLayout(s,e.data.original||s.base,layout,{defaults,resolution});
      if(session!==s)throw Error('Сеанс завершён.');
      // The iframe acknowledges via atlas-adopt. A late response on a closed
      // channel must not advance our base while the editor still has its draft.
      if(!e.data.acknowledge)s.base=saved;
      port.postMessage({ok:true,layout:saved});
    }catch(error){
      if(error.name==='TimeoutError')throw Error('Нет ответа сервера. Черновик остался в редакторе.');
      throw error;
    }finally{s.busy=false}
  }catch(err){port.postMessage({error:err.message,conflicts:err.conflicts,fields:err.fields,rev:err.rev,duplicate:err.duplicate})}finally{port.close()}
});
