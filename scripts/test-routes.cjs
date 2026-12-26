/**
 * Локальная проверка маршрутов 3denergostroy.
 * Запуск из корня проекта либо node scripts/test-routes.cjs /путь/к/3denergostroy
 * Node 22 и Chrome, без npm. Можно задать ATLAS_BROWSER.
 *
 * Берёт только встроенную планировку из office-map.html и логику справочника
 * из directory.mjs. Тест вставляется во временную копию в изолированном
 * профиле Chrome. Запросы к сети для страницы отключены. База не используется.
 *
 * Проверяются все направления внутри этажей. Для сравнения двух алгоритмов
 * используем одни и те же начальную и конечную ячейки. Поиск на сетке даёт
 * ориентир, а не гарантию кратчайшего пути или физической проходимости.
 * Пересечения считаются по осевым линиям без учёта ширины человека.
 * Отсутствующий маршрут нужно проверять на месте. Он не всегда ошибка.
 *
 * Код 0 — контрольные проверки пройдены. Код 1 — есть ошибки маршрутов
 * или поиска. Код 2 — инструмент не смог завершить проверку.
 */
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {pathToFileURL}=require('node:url');
const {spawnSync}=require('node:child_process');
const usage='node scripts/test-routes.cjs [путь к локальной папке 3denergostroy]';
if(process.argv.includes('--help')){
  console.log(usage+'\nПроверяет поиск 513, проходы от лифта и маршруты между помещениями одного этажа.');
  process.exit(0);
}
const repo=path.resolve(process.argv[2]||'.');
const browser=process.env.ATLAS_BROWSER||[
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser',
  ...[process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA]
    .filter(Boolean).map(p=>path.join(p,'Google','Chrome','Application','chrome.exe'))
].find(p=>fs.existsSync(p));

// Эта функция выполняется внутри временной копии карты.
function verify(directoryData,between,showDirectory){
  const dir=directoryData(staffPlans());
  const report={rooms:0,unreachable:[],noPath:{},fromLiftDoors:[],fromLiftWalls:[],
    pairs:0,connected:0,crossingDoors:0,crossingWalls:0,detours:0,clearAlternatives:0,
    noReference:0,examples:[],queries:[]};
  const label=p=>p.room+' ('+p.roomId+')';
  const length=points=>measureLeg({points}).length;
  function collisions(f,points){
    let door=false,wall=false;
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i];
      if(!door)door=f.visibleDoors.some(d=>crosses(a,b,d[0],openDoorTip(d)));
      if(!wall)wall=f.arch.lines.some(([x,y,u,v])=>crosses(a,b,[x,y],[u,v]));
    }
    return {door,wall};
  }
  for(const floor of dir){
    const f=floors.get(floor.floor),g=routeGrid(f);
    const rooms=floor.places.filter(p=>p.kind==='room');
    report.rooms+=rooms.length;
    for(const from of rooms){
      if(!from.path.length)report.unreachable.push(label(from));
      const reach=collisions(f,from.path);
      if(reach.door)report.fromLiftDoors.push(label(from));
      if(reach.wall)report.fromLiftWalls.push(label(from));
      for(const to of rooms){
        if(from===to)continue;
        report.pairs++;
        const path=between(floor,from.path,to.path);
        if(!path.length){
          for(const p of [from,to])report.noPath[p.roomId]=(report.noPath[p.roomId]||0)+1;
          continue;
        }
        report.connected++;
        const survey=collisions(f,path);
        if(survey.door)report.crossingDoors++;
        if(survey.wall)report.crossingWalls++;
        const i=g.index(...path[0]),j=g.index(...path.at(-1));
        // Сначала ищем путь с запасом, затем проверяем обычную проходимость.
        const route=cells=>cells[i]&&cells[j]&&traceRoute(f,g,cells,[{i}],[{i:j}]);
        const ref=route(g.wide)||route(g.free);
        if(!ref){report.noReference++;continue}
        const published=length(path),grid=length(ref.points);
        const detour=published>1.5*grid&&published>grid+3;
        if(detour)report.detours++;
        if(detour||(from.room==='302'&&to.room==='303')||(from.room==='405'&&to.room==='403')){
          const check=collisions(f,ref.points);
          if(detour&&!check.wall&&!check.door)report.clearAlternatives++;
          if((from.room==='302'&&to.room==='303')||(from.room==='405'&&to.room==='403')){
            report.examples.push({from:from.room,to:to.room,published,grid,clear:!check.wall&&!check.door});
          }
        }
      }
    }
  }
  if(!report.rooms||!report.pairs)throw Error('Нет точек для проверки.');
  const floor=dir.find(f=>f.floor===5),room=floor?.places.find(r=>r.kind==='room'&&r.room==='513');
  if(!room)throw Error('Контрольная точка 513 отсутствует. Обновите набор для проверки поиска.');
  // Сначала выбираем помещение без людей. Затем проверяем первый результат
  // с тестовым контактом, который по алфавиту идёт раньше слова «Кабинет».
  for(const contact of [false,true]){
    const sample=structuredClone(dir);
    if(contact)sample.find(f=>f.floor===5).places.push({...room,kind:'person',title:'АБВ Тест',phone:'9999'});
    const box=document.createElement('section');
    document.body.append(box);
    showDirectory(box,sample,'Проверка');
    const input=box.querySelector('input[type=search]');
    for(const q of ['513','каб. 513','кабинет 513']){
      input.value=q;input.dispatchEvent(new Event('input',{bubbles:true}));
      const first=box.querySelector('.way-list button');
      const result=!first?'нет результата':first.textContent.includes(room.title)?'кабинет':'другая запись';
      report.queries.push({contact,q,result});
    }
    box.remove();
  }
  return report;
}
function run(){
  if(!browser||!fs.existsSync(browser))throw Error('Задайте ATLAS_BROWSER с путём к Chrome/Chromium.');
  const read=file=>fs.readFileSync(path.join(repo,file),'utf8');
  const source=read('office-map.html');
  const directory=read('firebase-host/public/directory.mjs').replaceAll('export function','function');
  const anchor='new ResizeObserver(draw).observe(canvas);update();';
  if(source.split(anchor).length!==2||!source.includes('<head>'))throw Error('Изменилось место инициализации карты.');
  const probe=`
    (() => {
      const done = data=>{document.title='ATLAS_QA_'+encodeURIComponent(JSON.stringify(data))};
      try{
        ${directory}
        done({report:(${verify.toString()})(directoryData,between,showDirectory)});
      }catch(e){done({error:e.message})}
    })();
  `;
  const guard='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:; connect-src \'none\'; form-action \'none\'">';
  const page=source.replace('<head>','<head>'+guard).replace(anchor,()=>anchor+probe);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-routes-'));
  try{
    const file=path.join(dir,'atlas-local.html');
    fs.writeFileSync(file,page);
    const chrome=spawnSync(browser,[
      '--headless=new','--disable-background-networking','--no-first-run','--no-default-browser-check',
      '--disable-gpu','--user-data-dir='+path.join(dir,'profile'),'--dump-dom',pathToFileURL(file).href
    ],{encoding:'utf8',windowsHide:true,timeout:120000,maxBuffer:32*1024*1024});
    if(chrome.error)throw chrome.error;
    const value=chrome.stdout.match(/<title>ATLAS_QA_([^<]+)<\/title>/)?.[1];
    if(!value)throw Error('Нет ответа от локальной карты. Проверьте путь к браузеру и инициализацию страницы.');
    const result=JSON.parse(decodeURIComponent(value));
    if(result.error)throw Error(result.error);
    return result.report;
  }finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:180})}
}
try{
  const r=run();
  console.log('Базовая планировка проекта. Рабочая расстановка Firebase не загружается.');
  console.log('Доступно от лифта — '+(r.rooms-r.unreachable.length)+' из '+r.rooms);
  if(r.unreachable.length)console.log('Без маршрута от лифта — '+r.unreachable.join(', '));
  console.log('Пути от лифта через створки — '+r.fromLiftDoors.length+', через стены — '+r.fromLiftWalls.length);
  if(r.fromLiftDoors.length)console.log('Проверить створки у маршрутов к '+r.fromLiftDoors.join(', '));
  console.log('Внутри этажей, в обоих направлениях — '+r.connected+' из '+r.pairs);
  const frequent=Object.entries(r.noPath).sort((a,b)=>b[1]-a[1])[0];
  if(frequent)console.log('Точка с наибольшим числом недоступных направлений — '+frequent[0]+' ('+frequent[1]+')');
  console.log('Направления с пересечением створок — '+r.crossingDoors+', с пересечением стен — '+r.crossingWalls);
  console.log('Отклонения от сетки больше 50% и 3 м — '+r.detours+'. Из них без пересечения створок и стен на альтернативе — '+r.clearAlternatives+'.');
  if(r.noReference)console.log('Сравнение на сетке недоступно для '+r.noReference+' направлений');
  for(const row of r.examples){
    console.log(row.from+' → '+row.to+' — справочник '+row.published.toFixed(1).replace('.',',')+' м, сетка '+row.grid.toFixed(1).replace('.',',')+' м'+(row.clear?'':' (проверить пересечения на сетке)'));
  }
  for(const q of r.queries)console.log('Поиск «'+q.q+'» '+(q.contact?'с тестовым контактом':'без тестового контакта')+' — '+q.result);
  const lost=r.rooms!==84||r.pairs!==2274||r.connected!==2222||
    r.unreachable.join()!=='313 (3-r24)'||r.noPath['3-r24']!==52;
  const invalid=lost||r.detours||r.noReference||r.queries.length!==6||r.fromLiftDoors.length||r.fromLiftWalls.length||r.crossingDoors||r.crossingWalls||r.queries.some(q=>q.result!=='кабинет');
  if(invalid){console.log('Проверьте доступность, пересечения, длину путей и приоритет поиска.');process.exitCode=1}
  else console.log('Проверки маршрутов и поиска пройдены.');
}catch(e){console.error('Проверка прервана. '+e.message+'\n'+usage);process.exitCode=2}
