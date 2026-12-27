/**
 * Проверка переездов, правок техники, приёма на склад и обходов в 3denergostroy
 *
 * node scripts/test-parallel.cjs /путь/к/3denergostroy
 * Из корня репозитория аргумент можно опустить. Проверено с Node 22 и Chrome.
 * Для другого расположения Chrome / Chromium задайте переменную ATLAS_BROWSER.
 *
 * В каждой проверке S сохраняет тестовый набор через интерфейс.
 * A и B готовят правки. При обходе и работе с техникой оба запроса записи идут
 * с одной версии. Чистый профиль C заново загружает карту. Все имена условные.
 * Используются обработчики карты и код сайта с диска, без правок в репозитории.
 * Вместо облака здесь локальное хранилище в памяти и сервер на 127.0.0.1.
 * Учётные записи, ключи и сторонние модули не нужны. Проверка не заменяет
 * отдельный тест правил Firestore в эмуляторе.
 *
 * Код завершения 0 — все проверки пройдены. 1 — нарушено ожидаемое поведение.
 * 2 — проверка не завершилась (например, изменились элементы интерфейса).
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const os = require('node:os');
const {spawn} = require('node:child_process');
const zlib = require('node:zlib');
const assert = require('node:assert/strict');
const usage='node scripts/test-parallel.cjs [путь к локальной папке 3denergostroy]';
if (process.argv.includes('--help')) {
  console.log(usage+'\nПроверяет параллельные переезды, правки техники, склад и обходы в Chrome без доступа к рабочей базе.');
  process.exit(0);
}
const repo = require.main===module?path.resolve(process.argv[2]||'.'):path.resolve(__dirname,'..');
function stop(message) {
  console.error(message+'\n'+usage);
  process.exit(2);
}
for(const file of ['office-map.html','firebase-host/public/index.html','firebase-host/public/site.js']){
  if(!fs.existsSync(path.join(repo,file)))stop('В указанной папке не найден файл '+file);
}
const read = file => fs.readFileSync(path.join(repo,file),'utf8');
const app = file => read('firebase-host/public/'+file);
const atlas = read('office-map.html');
const {injectProbe}=require(path.join(repo,'scripts/browser-fixture.cjs'));
const chrome = process.env.ATLAS_BROWSER || ([
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser',
  ...[process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA]
    .filter(Boolean).map(base=>path.join(base,'Google','Chrome','Application','chrome.exe'))
].find(p=>fs.existsSync(p)));
if(!chrome || !fs.existsSync(chrome))stop('Задайте ATLAS_BROWSER с путём к Chrome/Chromium.');
function seedFor(scenario){
  return {
    rev:3, rows:[], stock:[],
    profiles:Object.fromEntries(['513-01','513-02','513-03','513-04'].map((id,i)=>{
      const n=i===0?1:i===3?2:0;
      return [id,{
        uid:'test-desk-'+i,employee:n?'Тест '+n:'',employeeCode:n&&scenario!=='no-code'?'TEST-00'+n:'',
        width:1.48,depth:.74,height:.76,chair:true,finish:'pale',
        devices:n?[{id:1,uid:'test-screen-'+n,type:'monitor',u:0,v:-.12,turn:0,asset:'TEST-0'+n}]:[]
      }];
    }))
  };
}
// Эту функцию запускает только локальная копия карты в памяти браузера.
function simulate(client,scenario) {
  const send = data=>parent.postMessage({probe:data},hosted.origin);
  const hard = (v,msg)=>{if(!v)throw Error(msg)};
  const withEquipment=scenario==='independent'||scenario==='same';
  const summary=()=>{
    const places=seats(),rows=inventoryList();
    // В случае без табельного номера отслеживаем имя лишь внутри тестового набора.
    const byPerson=n=>places.filter(s=>scenario==='no-code'
      ? s.profile.employee===(n===1?'Тестовый сотрудник':'Тест 2')
      : s.profile.employeeCode==='TEST-00'+n).map(s=>s.id).sort();
    const byMonitor=n=>rows.filter(r=>r.values[16]==='test-screen-'+n).map(r=>r.o.id).sort();
    return {rev:committed.rev, person1:byPerson(1),monitor1:byMonitor(1),
      person2:byPerson(2),monitor2:byMonitor(2),editing,dirty,status:el('.status').textContent};
  };
  const guard=fn=>async e=>{try{await fn(e)}catch(err){send({error:err.message})}};
  guard(async()=>{
    await new Promise(r=>setTimeout(r,5));
    if(client==='S'){
      el('[data-edit=start]').click();
      choose(siteById.get('513-01'),true);
      const input=el('[data-record=employee]');
      input.value='Тестовый сотрудник';
      input.dispatchEvent(new Event('input',{bubbles:true}));
      if(scenario!=='no-code'){
        // A different name deliberately resets the old employee's identifier.
        const code=el('[data-record=employeeCode]');
        hard(code&&!code.value,'Прежний табельный номер остался у нового сотрудника');
        code.value='TEST-001';code.dispatchEvent(new Event('input',{bubbles:true}));
      }
      await new Promise(r=>setTimeout(r,25));
      el('[data-edit=commit]').click();
      for(let i=0; i<500&&root.inert; ++i)await new Promise(r=>setTimeout(r,30));
      hard(!editing&&committed.rev===4,'Сбой штатного сохранения начальных данных');
      send({done:summary()});return;
    }
    if(/^(asset|intake)-/.test(scenario)){
      const intake=scenario.startsWith('intake-'),same=scenario.endsWith('-same');
      const profile=()=>siteById.get('513-01').profile;
      const snapshot=()=>({rev:committed.rev,editing,dirty,employee:profile().employee,
        serial:profile().devices[0].serial,stock:stock.map(d=>[d.uid,d.asset]).sort()});
      if(client==='C'){send({done:snapshot()});return}
      hard(committed.rev===4,'Операторы начали с разных версий');
      el('[data-edit=start]').click();
      const fill=(input,value)=>{
        hard(input,'Поле недоступно');
        input.value=value;
        input.dispatchEvent(new Event('input',{bubbles:true}));
        input.dispatchEvent(new Event('change',{bubbles:true}));
      };
      if(intake){
        receiveStock('monitor',()=>{});
        const dlg=el('dialog[open]');
        fill(dlg.querySelector('[data-record=asset]'),same?'QA-ONE':'QA-'+client);
        [...dlg.querySelectorAll('button')].find(b=>b.textContent==='Подтвердить приём').click();
        hard(stock.length===1,'Приём не сохранился в черновике');
        el('dialog[open]').close();
      }else{
        choose(siteById.get('513-01'),true);
        if(client==='A'&&!same)fill(el('[data-record=employee]'),'Имя A');
        else{
          el('.seat-tabs').children[1].click();
          fill(el('[data-equipment-card="1"] [data-record=serial]'),'SER-'+client);
        }
      }
      await new Promise(resolve=>setTimeout(resolve,25));
      hard(editing&&dirty,'Правка не попала в черновик');
      window.addEventListener('message',guard(async event=>{
        if(event.source!==parent||event.data?.step!=='save')return;
        const wait=async()=>{
          for(let i=0;i<500&&root.inert;i++)await new Promise(r=>setTimeout(r,30));
          hard(!root.inert,'Сохранение не завершилось');
        };
        el('[data-edit=commit]').click();await wait();
        if(same&&client==='B'){
          const dialog=el('dialog[data-save-conflict][open]');
          hard(editing&&dirty&&dialog,'Вместо сравнения пропала правка');
          if(intake){
            hard(dialog.textContent.includes('QA-ONE'),'Нет сравнения поступлений');
            dialog.querySelector('[data-intake=live]').click();
            hard(confirmBox.open,'Нет подтверждения отмены второго приёма');accept.click();
          }else{
            hard(['SER-A','SER-B'].every(s=>dialog.textContent.includes(s)),'Нет сравнения серийных номеров');
            const pick=dialog.querySelector('select');
            fill(pick,'mine');dialog.querySelector('.primary-action').click();
          }
          await wait();
        }
        hard(!editing&&!dirty,'Сохранение не подтверждено');
        send({done:snapshot()});
      }));
      send({ready:snapshot()});return;
    }
    if(scenario.startsWith('field-')){
      const first='4-green-405',second='4-green-412';
      const id=client==='A'&&scenario==='field-different'?first:second;
      const result=question=>checks['drawing:'+question];
      if(client==='C'){
        send({done:{rev:committed.rev,first:result(first),second:result(second)}});return;
      }
      hard(committed.rev===4,'Операторы сверки начали с разных версий');
      el('[data-edit=start]').click();changeFloor(4);
      const dialog=()=>el('.drawing-check[open]');
      const get=key=>dialog().querySelector('[data-check="'+key+'"]');
      const set=(key,value)=>{
        const input=get(key);input.value=value;
        for(const type of ['input','change'])input.dispatchEvent(new Event(type,{bubbles:true}));
      };
      const open=()=>{reviewQueue();el('.review-dialog[open] .field-review').click()};
      open();set('object',id);
      hard(get('object').value===id,'Не открыт вопрос '+id);
      set('reviewer','ИТ '+client);
      set('outcome',client==='A'?'checked':'issue');
      get('next').click();
      hard(get('object').value===id,'Переход с незаполненным наблюдением');
      hard(get('finding').getAttribute('aria-invalid')==='true','Пропущено обязательное поле наблюдения');
      set('finding','Наблюдение '+client);
      await new Promise(resolve=>setTimeout(resolve,25));
      hard(editing&&dirty,'Результат не попал в черновик');
      get('next').click();
      hard(get('object').value!==id&&!get('finding').value,'Не открылся следующий вопрос');
      if(client==='B'&&scenario==='field-same'){
        // A later observation in the same draft must not hide an earlier conflict.
        set('object','4-green-415');set('outcome','checked');set('finding','Второй ответ B');
        await new Promise(resolve=>setTimeout(resolve,25));
      }
      dialog().querySelector('.atlas-top button').click();
      window.addEventListener('message',guard(async event=>{
        if(event.source!==parent||event.data?.step!=='save')return;
        el('[data-edit=commit]').click();
        for(let i=0;i<500&&root.inert;i++)await new Promise(r=>setTimeout(r,30));
        hard(!root.inert,'Сохранение сверки не завершилось');
        const report={rev:committed.rev,editing,dirty,status:el('.status').textContent};
        if(editing){
          open();
          report.later=result('4-green-415');
          report.draft={id:get('object').value,by:get('reviewer').value,note:get('finding').value,status:get('outcome').value};
        }
        send({done:report});
      }));
      send({ready:{rev:committed.rev}});return;
    }
    if(scenario.startsWith('survey-')){
      const id=client==='A'&&scenario==='survey-different'?'513-02':'513-01';
      const result=desk=>siteById.get(desk).profile.survey;
      if(client==='C'){
        send({done:{rev:committed.rev,first:result('513-01'),second:result('513-02')}});return;
      }
      hard(committed.rev===4,'Участники обхода начали с разных версий');
      openRoomSurvey(fieldRoom,id);
      const dlg=el('.room-survey[open]'),get=selector=>dlg.querySelector(selector);
      get('.survey-begin').click();
      const input=(node,value)=>{node.value=value;node.dispatchEvent(new Event('input',{bubbles:true}))};
      const filter=get('.survey-queue select');
      filter.value='pending';filter.dispatchEvent(new Event('change'));
      get('[data-place="'+id+'"]').click();
      input(get('[data-survey=by]'),'ИТ '+client);
      get('[value='+(client==='A'?'checked':'issue')+'][type=radio]').click();
      input(get('[data-survey=note]'),'Проверяет '+client);
      await new Promise(r=>setTimeout(r,25));
      hard(editing&&dirty,'Нет правки перед сохранением обхода');
      window.addEventListener('message',guard(async e=>{
        if(e.source!==parent||e.data?.step!=='save')return;
        const key=()=>get('[data-survey=note]').dispatchEvent(new KeyboardEvent('keydown',{code:'KeyS',ctrlKey:true,bubbles:true,cancelable:true}));
        if(client==='A')get('.survey-next').click();else key();
        key();
        hard(dlg.hasAttribute('aria-busy'),'Запись из встроенной карты не началась');
        hard(!dlg.dispatchEvent(new Event('cancel',{cancelable:true})),'Обход можно закрыть во время сохранения');
        for(let i=0;i<500&&dlg.hasAttribute('aria-busy');i++)await new Promise(r=>setTimeout(r,30));
        hard(!root.inert&&!dlg.hasAttribute('aria-busy')&&dlg.open,'Обход не вернулся из сохранения');
        send({done:{rev:committed.rev,editing,dirty,scope:filter.value,
          place:get('[aria-current=true]')?.dataset.place,
          by:get('[data-survey=by]')?.value,note:get('[data-survey=note]')?.value,
          choice:get('input[name=survey-status]:checked')?.value,
          message:get('.survey-message').textContent,target:result(id)}});
      }));
      send({ready:{rev:committed.rev}});return;
    }
    if(client==='C'){send({done:summary()});return}
    hard(committed.rev===4,'У редактора другая базовая версия');
    el('[data-edit=start]').click();
    hard(editing,'Не открыт редактор');
    const other=scenario==='independent' && client==='B';
    const src=siteById.get(other?'513-04':'513-01'),dest=client==='A'?'513-02':'513-03';
    choose(src,true);
    const click=(group,title)=>{
      const b=[...group.querySelectorAll('button')].find(x=>x.textContent.trim()===title);
      hard(b&&!b.disabled,'Нет действия «'+title+'»');b.click();
    };
    click(el('.inspector'),'Переселить сотрудника');
    const dialog=root.querySelector('dialog.employee-move[open]');
    hard(dialog,'Нет окна переезда');
    const target=[...dialog.querySelectorAll('select')].at(-1);
    target.value=dest;target.dispatchEvent(new Event('change',{bubbles:true}));
    hard(target.value===dest,'Место назначения недоступно');
    const checkbox=dialog.querySelector('input[type=checkbox]');
    hard(checkbox,'Нет выбора монитора');
    if(checkbox.checked!==withEquipment)checkbox.click();
    click(dialog,'Перенести сотрудника');
    hard(confirmBox.open,'Нет подтверждения');
    accept.click();
    await new Promise(r=>setTimeout(r,25));
    const before=summary();
    const n=other?'2':'1';
    hard(before['person'+n].join()===dest,'Не удалось подготовить переезд сотрудника');
    hard(before['monitor'+n].join()===(withEquipment?dest:src.id),'Ошибка в выборе монитора');
    window.addEventListener('message',guard(async e=>{
      if(e.source!==parent||e.data?.step!=='save')return;
      el('[data-edit=commit]').click();
      for(let i=0; i<500&&root.inert; ++i)await new Promise(r=>setTimeout(r,30));
      hard(!root.inert,'Сохранение не завершилось');
      send({done:summary()});
    }));
    send({ready:before});
  })();
}
function transport(client) {
  const loopback=window.fetch.bind(window);
  const local='/test/'+client+'/';
  window.fetch=(url,options={})=>{
    const u=new URL(url,location.href);
    if(u.origin===location.origin)return loopback(u,options);
    if(!['identitytoolkit.googleapis.com','firestore.googleapis.com'].includes(u.hostname))
      throw Error('Во время проверки запрещены внешние запросы');
    return loopback(local+'api'+u.pathname,options);
  };
  window.addEventListener('message',async e=>{
    const target=document.querySelector('iframe');
    if(!e.data?.probe||target.contentWindow!==e.source)return;
    const r=await loopback(local+'result',{method:'POST',body:JSON.stringify(e.data.probe)});
    if(await r.text()==='save')target.contentWindow.postMessage({step:'save'},'*');
  });
  window.onload=()=>{
    const f=document.querySelector('form');
    f.username.value='admin';f.password.value='local-sample';f.requestSubmit();
    setTimeout(()=>{const n=document.getElementById('notice');if(n?.textContent)loopback(local+'result',{method:'POST',body:JSON.stringify({error:n.textContent})})},5500)
  };
}
const prefix='projects/demo-atlas/databases/(default)/documents/atlas/layout';
const envelope=(data,rev)=>({name:prefix,updateTime:'2026-01-01T00:00:0'+rev+'Z',fields:{rev:{integerValue:String(rev)},json:{stringValue:JSON.stringify(data)}}});
// Проверяем условия записи и сохранность архива, имитируя только нужные запросы.
function simultaneousSave(scenario){return /^(survey|field|asset|intake)-/.test(scenario)}
function localStorageMock(scenario){
  const seed=seedFor(scenario);
  let current=envelope(seed,seed.rev);
  const history = new Map();
  let arrived,committed;
  const bArrived=new Promise(resolve=>arrived=resolve),aCommitted=new Promise(resolve=>committed=resolve);
  const mockDB=async(client,p,method,body)=>{
    if(p.endsWith('/layout'))return [200,current];
    if(p.includes('/layout/history/')){
      const h=history.get(p.split('/').pop());return h?[200,h]:[404,{}];
    }
    if(p.endsWith('/documents:commit')&&method==='POST'){
      const [archive,save]=JSON.parse(body).writes;
      // Both clients read revision 4. A wins the atomic write. B receives a stale
      // precondition, rereads and follows the real host's retry/merge path.
      const simultaneous=simultaneousSave(scenario)&&Number(current.fields.rev.integerValue)===4;
      if(simultaneous&&client==='A')await bArrived;
      if(simultaneous&&client==='B'){arrived();await aCommitted}
      // The emulator can check the revision rule before the updateTime
      // precondition. Exercise both responses with the same write race.
      if(simultaneous&&save.currentDocument.updateTime!==current.updateTime)
        return [scenario.endsWith('-different')?403:409,{}];
      const rev=Number(current.fields.rev.integerValue);
      assert.equal(archive.update.name,prefix+'/history/'+rev);
      assert.equal(save.update.name,prefix);
      assert.equal(save.currentDocument.updateTime,current.updateTime);
      assert.equal(archive.currentDocument.exists,false);
      assert.equal(archive.update.fields.json.stringValue,current.fields.json.stringValue);
      assert.equal(Number(save.update.fields.rev.integerValue),rev+1);
      assert(!history.has(String(rev)));
      history.set(String(rev),{...archive.update,fields:{...archive.update.fields,savedAt:{timestampValue:current.updateTime}}});
      current=envelope(JSON.parse(save.update.fields.json.stringValue),rev+1);
      if(simultaneous&&client==='A')committed();
      return [200,{}];
    }
    return [404,{}];
  };
  return mockDB;
}
async function runScenario(scenario,db=localStorageMock(scenario)){
  const withEquipment=scenario==='independent'||scenario==='same';
  const simultaneous=simultaneousSave(scenario);
  const work=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-pair-'));
  const procs=[],exits=[],ready={},reports={};
  let finish,fail,stopping=false;
  const end=new Promise((resolve,reject)=>{finish=resolve;fail=reject});
  const timer=setTimeout(()=>fail(Error('Локальная проверка не уложилась в 60 с.')),60000);
  function launch(client){
    const url='http://127.0.0.1:'+server.address().port+'/session/'+client;
    const args=['--headless=new','--disable-background-networking','--disable-gpu','--no-first-run','--no-default-browser-check','--user-data-dir='+path.join(work,client),url];
    const p=spawn(chrome,args,{windowsHide:true,stdio:'ignore'});
    procs.push(p);
    p.on('error',fail);
    exits.push(new Promise(res=>p.on('close',code=>{res();if(!stopping&&!reports[client])fail(Error('Chrome '+client+' завершился, код '+code))})));
  }
  const server=http.createServer(async(req,res)=>{
    try{
      const p=req.url.split('?')[0];
      let body='';for await(const chunk of req)body+=chunk;
      function send(x,type='application/json',status=200){
        res.writeHead(status,{'Content-Type':type+';charset=utf-8','Cache-Control':'no-store'});
        res.end(type==='application/json'?JSON.stringify(x):x);
      }
      if(p.startsWith('/session/')){
        const id=p.split('/').pop();assert(['S','A','B','C'].includes(id));
        const boot='<script>('+transport.toString()+')('+JSON.stringify(id)+')</script>';
        res.setHeader('Content-Security-Policy',"default-src 'none'; connect-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src data: blob:; frame-src 'self' about:; form-action 'none'");
        return send(app('index.html').replace('</head>',boot+'</head>'),'text/html');
      }
      if(['/site.js','/layout.mjs','/directory.mjs'].includes(p))return send(app(p.slice(1)),'text/javascript');
      if(['/site.css','/directory.css'].includes(p))return send(app(p.slice(1)),'text/css');
      if(p==='/project.json')return send({projectId:'demo-atlas',apiKey:'demo'});
      const test=p.match(/^\/test\/([SABC])\/(result|api)(.*)$/);
      if(!test)return send({},'application/json',404);
      const [,id,op,part]=test;
      if(op==='result'){
        const report=JSON.parse(body);
        if(report.error)throw Error(id+' · '+report.error);
        if(report.ready){
          ready[id]=res;
          assert.equal(report.ready.rev,4);
          if(ready.A&&ready.B){ready.A.end('save');if(simultaneous)ready.B.end('save')}
        }else{
          reports[id]=report.done;
          res.end('ok');
          if(id==='S'){launch('A');launch('B')}
          if(id==='A'){assert.equal(report.done.rev,5);if(!simultaneous)ready.B.end('save')}
          if((id==='A'||id==='B')&&reports.A&&reports.B)launch('C');
          if(id==='C')finish(reports);
        }
        return;
      }
      if(part.endsWith('signInWithPassword'))return send({localId:id,idToken:'local-'+id});
      if(part.endsWith('/model')){
        const injected=injectProbe(atlas,';('+simulate.toString()+')('+JSON.stringify(id)+','+JSON.stringify(scenario)+');');
        return send({fields:{gzip:{bytesValue:zlib.gzipSync(injected).toString('base64')}},updateTime:'2026-01-01T00:00:00Z'});
      }
      const [code,data]=await db(id,part,req.method,body);return send(data,'application/json',code);
    }catch(e){if(!res.headersSent)res.writeHead(500);res.end('error');fail(e)}
  });
  try{
    server.on('error',fail);
    server.listen(0,'127.0.0.1',()=>launch('S'));
    const r=await end;
    if(/^(asset|intake)-/.test(scenario)){
      assert.equal(r.A.rev,5);
      assert.equal(r.C.rev,scenario==='intake-same'?5:6);
      assert.deepEqual(r.B,r.C,'Повторный вход не подтвердил решение второго администратора');
      if(scenario==='intake-same'){
        assert.deepEqual(r.C.stock,r.A.stock);
        assert.equal(r.C.stock.length,1);assert.equal(r.C.stock[0][1],'QA-ONE');
      }else if(scenario==='intake-different'){
        assert.deepEqual(r.C.stock.map(d=>d[1]).sort(),['QA-A','QA-B']);
        assert.notEqual(r.C.stock[0][0],r.C.stock[1][0]);
      }else{
        assert.equal(r.C.employee,scenario==='asset-same'?'Тестовый сотрудник':'Имя A');
        assert.equal(r.C.serial,'SER-B');
        if(scenario==='asset-same')assert.equal(r.A.serial,'SER-A');
      }
      console.log('  ОК — повторный вход подтвердил результат · версия '+r.C.rev);
      return r;
    }
    if(scenario.startsWith('field-')){
      const same=scenario==='field-same',a=same?r.C.second:r.C.first;
      assert.equal(r.A.rev,5);
      assert(!r.A.dirty&&!r.A.editing);
      assert.equal(a?.by,'ИТ A');
      assert.equal(a.note,'Наблюдение A');
      assert.equal(a.status,'checked');
      if(same){
        assert.equal(r.C.rev,5,'Второй оператор перезаписал ответ первого');
        assert(r.B.dirty&&r.B.editing);
        assert.match(r.B.status,/Конфликт/);
        assert.equal(r.B.later?.note,'Второй ответ B');
        assert.equal(r.B.later.status,'checked');
        assert.deepEqual(r.B.draft,{id:'4-green-412',by:'ИТ B',note:'Наблюдение B',status:'issue'});
      }else{
        assert.equal(r.C.rev,6);
        assert(!r.B.dirty&&!r.B.editing);
        assert.equal(r.C.second?.by,'ИТ B');
        assert.equal(r.C.second.note,'Наблюдение B');
        assert.equal(r.C.second.status,'issue');
      }
      console.log(same?'  ОК — ответ коллеги сохранён, свой доступен в черновике':'  ОК — оба наблюдения сохранены');
      return r;
    }
    if(scenario.startsWith('survey-')){
      assert.equal(r.A.rev,5);
      assert.equal(r.A.dirty,false);
      const same=scenario==='survey-same',a=same?r.C.first:r.C.second;
      assert.equal(a?.by,'ИТ A');
      assert.equal(a.status,'checked');
      assert.equal(a.note,'Проверяет A');
      assert.equal(r.B.scope,'pending');
      assert.equal(r.B.editing,true);
      if(same){
        assert.equal(r.C.rev,5,'Второй оператор перезаписал результат первого');
        assert.equal(r.B.dirty,true);
        assert.match(r.B.message,/Конфликт/);
        assert.equal(r.B.by,'ИТ B');
        assert.equal(r.B.note,'Проверяет B');
        assert.equal(r.B.target.note,r.B.note);
        assert.equal(r.B.choice,'issue');
        assert.equal(r.B.place,'513-01','При конфликте исходное место исчезло из очереди');
      }else{
        assert.equal(r.C.rev,6);
        assert.equal(r.C.first?.by,'ИТ B');
        assert.equal(r.C.first.status,'issue');
        assert.equal(r.C.first.note,'Проверяет B');
        assert.equal(r.B.dirty,false);
        assert.equal(r.B.place,'513-03','Следующей должна быть непроверенная строка из объединённой версии');
        assert.equal(r.B.choice,'pending');
      }
      console.log(same?'  ОК — правка коллеги сохранена, второму оставлена его форма':'  ОК — оба результата на карте, очередь обновлена');
      return r;
    }
    assert.deepEqual(r.A.person1,['513-02'],'Первый редактор не перенёс сотрудника');
    assert.deepEqual(r.A.monitor1,[withEquipment?'513-02':'513-01'],'Неожиданное место монитора после первого сохранения');
    const independent=scenario==='independent';
    const expected={
      person1:'513-02',monitor1:withEquipment?'513-02':'513-01',
      person2:independent?'513-03':'513-04',monitor2:independent?'513-03':'513-04'
    };
    const names={person1:'Сотрудник 1',monitor1:'Монитор 1',person2:'Сотрудник 2',monitor2:'Монитор 2'};
    const problems=[];
    for(const [k,desk] of Object.entries(expected)){
      if(r.C[k].join()!==desk)problems.push(names[k]+' — ожидалось '+desk+', получено '+(r.C[k].join(', ')||'нет записи'));
    }
    if(independent){
      if(r.B.editing||r.B.dirty||r.C.rev!==6)problems.push('Должны сохраниться обе независимые правки');
    }else{
      if(r.C.rev!==5)problems.push('Ожидалась только версия 5, получена '+r.C.rev);
      if(!r.B.editing||!r.B.dirty||r.B.person1.join()!=='513-03'||r.B.monitor1.join()!==(withEquipment?'513-03':'513-01'))problems.push('У второго редактора нет открытого черновика с его переездом');
    }
    console.log('  A — '+r.A.status+'\n  B — '+r.B.status);
    console.log('  После повторного входа — версия '+r.C.rev);
    if(problems.length){
      console.log('  ОШИБКА\n    '+problems.join('\n    '));
      process.exitCode=1;
    }else console.log(independent?'  ОК — оба переезда сохранены':'  ОК — сохранился один переезд, второй остался в черновике');
    return r;
  }finally{
    clearTimeout(timer);stopping=true;
    for(const p of procs)if(p.exitCode===null)p.kill();
    server.close();server.closeAllConnections();
    await Promise.all(exits);
    fs.rmSync(work,{recursive:true,force:true,maxRetries:5,retryDelay:180});
  }
}
async function main(){
  const tests=[
    ['asset-different','Исправление имени и серийного номера на одном месте'],
    ['asset-same','Выбор между двумя серийными номерами одного монитора'],
    ['intake-different','На склад одновременно поступают два разных монитора'],
    ['intake-same','Один монитор одновременно принимают два администратора'],
    ['independent','Разные сотрудники с мониторами переезжают с двух разных мест'],
    ['same','Два администратора переносят одного сотрудника и его монитор на разные места'],
    ['person','Два администратора переносят одного сотрудника без техники на разные места'],
    ['no-code','Тот же конфликт без техники и без табельного номера'],
    ['field-different','Одновременная проверка разных отметок на чертеже'],
    ['field-same','Одновременная проверка одной отметки на чертеже'],
    ['survey-different','Обход одного кабинета одновременно на разных местах'],
    ['survey-same','Обход одного места одновременно с разными результатами']
  ];
  for(const [key,name] of tests){
    console.log('\n'+name);
    await runScenario(key);
  }
}
if(require.main===module)main().catch(e=>{console.error('Проверка прервана.',e);process.exitCode=2});
module.exports={runScenario,seedFor};
