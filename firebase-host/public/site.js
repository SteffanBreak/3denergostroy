const $ = id => document.getElementById(id);
const frame = document.querySelector('iframe');
let session;
const jsonHeaders = { 'Content-Type': 'application/json' };

async function config() {
  const r = await fetch('/project.json', {cache:'no-store'});
  if (!r.ok) throw new Error('Нет конфигурации проекта.');
  return r.json();
}
async function token(s) {
  if (Date.now() < s.expires) return s.idToken;
  const r = await fetch('https://securetoken.googleapis.com/v1/token?key='+encodeURIComponent(s.key), {
    method:'POST', body:new URLSearchParams({grant_type:'refresh_token',refresh_token:s.refresh})
  });
  if (!r.ok) throw new Error('Сеанс истёк. Войдите снова.');
  const data = await r.json();
  s.refresh=data.refresh_token; s.idToken=data.id_token; s.expires=Date.now()+3000000;
  return s.idToken;
}
async function read(s, name) {
  const r=await fetch(s.endpoint+name,{headers:{Authorization:'Bearer '+await token(s)},cache:'no-store'});
  if(r.status===404 && name==='layout')return null;
  if(!r.ok)throw new Error('Нет доступа к карте или база недоступна.');
  return r.json();
}
async function load(s) {
  const [base, saved]=await Promise.all([read(s,'model'),read(s,'layout')]);
  const bytes=Uint8Array.from(atob(base.fields.gzip.bytesValue),c=>c.charCodeAt(0));
  const source=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  const layout=saved?JSON.parse(saved.fields.json.stringValue):null;
  let preferences={};
  try{preferences=JSON.parse(localStorage.getItem('atlas-appearance-v1'))||{}}catch{}
  const state=JSON.stringify({role:s.role,origin:location.origin,layout,preferences}).replaceAll('<','\\u003c');
  document.querySelector('header').hidden=source.includes('atlas-logout');
  const policy="default-src 'none'; script-src 'unsafe-inline' https://office-atlas-lz77t1sj.web.app; style-src 'unsafe-inline'; img-src https://office-atlas-lz77t1sj.web.app data: blob:; connect-src https://office-atlas-lz77t1sj.web.app; form-action 'none'; base-uri 'none'";
  if(session!==s)return;
  frame.srcdoc=source.replace('<head>',()=>'<head><meta http-equiv="Content-Security-Policy" content="'+policy+'"><script type="application/json" id="atlas-host-state">'+state+'</script>');
  $('role').textContent=s.role==='admin'?'Администратор':'Просмотр';
  $('gate').hidden=true; $('workspace').hidden=false;
}
$('login').onsubmit=async e=>{
  e.preventDefault();
  const form=e.currentTarget,button=form.querySelector('button');
  if(button.disabled)return;
  button.disabled=true;button.setAttribute('aria-busy','true');
  button.textContent='Входим…';$('notice').textContent='';
  try {
    const role=form.username.value.trim().toLowerCase();
    if(!['admin','viewer'].includes(role))throw new Error('Проверьте логин и пароль.');
    const {apiKey,projectId}=await config();
    const r=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+encodeURIComponent(apiKey),{
      method:'POST',headers:jsonHeaders,body:JSON.stringify({email:role+'@atlas.invalid',password:form.password.value,returnSecureToken:true})
    });
    if(!r.ok)throw new Error(r.status===429?'Слишком много попыток. Попробуйте позднее.':'Проверьте логин и пароль.');
    const data=await r.json();
    session={role,key:apiKey,idToken:data.idToken,refresh:data.refreshToken,expires:Date.now()+3000000,
      endpoint:'https://firestore.googleapis.com/v1/projects/'+projectId+'/databases/(default)/documents/atlas/'};
    await load(session);form.password.value='';$('notice').textContent='';
  }catch(err){session=null;$('notice').textContent=err.message}
  finally{button.disabled=false;button.removeAttribute('aria-busy');button.textContent='Войти'}
};
$('logout').onclick=()=>{session=null;frame.removeAttribute('srcdoc');$('workspace').hidden=true;$('gate').hidden=false;$('login').password.focus()};
window.addEventListener('message',async e=>{
  if(!session || e.source!==frame.contentWindow || e.origin!=='null')return;
  if(e.data?.type==='atlas-logout'){$('logout').click();return}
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
  if(e.data?.type!=='atlas-save' || !e.ports[0])return;
  const port=e.ports[0],s=session;
  try {
    if(s?.role!=='admin')throw new Error('Требуется вход администратора.');
    const {layout,base}=e.data;
    if(!Number.isSafeInteger(base)||layout?.rev!==base+1||!Array.isArray(layout.rows))throw new Error('Некорректная расстановка.');
    const body=JSON.stringify(layout);
    if(new TextEncoder().encode(body).length>750000)throw new Error('Расстановка превышает допустимый размер.');
    const old=await read(s,'layout');
    if(old?.fields.json.stringValue!==body){
      if(Number(old?.fields.rev.integerValue||0)!==base)throw new Error('Другой администратор уже сохранил изменения. Войдите заново, чтобы открыть новую версию.');
      const condition=old?'currentDocument.exists=true':'currentDocument.exists=false';
      const auth=await token(s);
      if(session!==s)throw new Error('Сеанс завершён.');
      const r=await fetch(s.endpoint+'layout?'+condition,{method:'PATCH',headers:{...jsonHeaders,Authorization:'Bearer '+auth},body:JSON.stringify({fields:{rev:{integerValue:String(layout.rev)},json:{stringValue:body}}})});
      if(!r.ok)throw new Error('Сервер отклонил сохранение. Проверьте соединение и актуальность версии.');
    }
    port.postMessage({ok:true});
  }catch(err){port.postMessage({error:err.message})}finally{port.close()}
});
