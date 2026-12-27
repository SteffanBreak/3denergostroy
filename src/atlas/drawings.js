// Reference frame numbers only. Images are never stored in the template or in a layout.
const photoReferences={
 '301':['6260, 6262, 6266, 6270–6271','На 6260 видны номер 301 и петли слева со стороны коридора. У полукруглого окна стоит стол с приставкой.','Нужно уточнить конкретный проём 301 и границу между 301 и 302.'],
 '302':['6263–6265, 6267–6269, 6272–6275','На 6273 видна табличка 302 на двери в остеклённой перегородке. В общей зоне стоят парные светлые столы и стеллажи.','Сверьте границу с 301 и распределение мест по кабинетам.'],
 '303':['6276–6283','Вход в остеклённой перегородке. Два МФУ стоят рядом в торце группы столов.'],
 '304':['6291–6296','Между рядами столов есть проход. Внутренняя дверь ведёт в архив. Высокий светлый шкаф стоит со стороны кабинета, справа от проёма архива.'],
 '306':['6284–6289','Видны столы с перегородками, отдельные места у стены и стулья для посетителей.'],
 '311':['6297–6300','В центре стоят встречные столы, у бокового окна — деревянный стол. У входа видна перегородка с жалюзи.'],
 '312':['6301–6306','Шкаф и открытый стеллаж стоят по сторонам входа. Видны угловой стол и гостевой стул.'],
 '3-r17':['6307–6309, 6312','На двери 313. У входа видны стеклянная перегородка и низкий стеллаж.','На чертеже две метки 313. Привязку рабочих мест к зонам нужно уточнить.'],
 '3-r24':['6310–6311','В угловой зоне видны окна на двух стенах. На плане в разделяющей стене прерывается штриховка.','Сквозной проход не подтверждён. Маршрут сюда не строится. Нужен снимок перехода между зонами.'],
 '500':['6352–6364','У входа рядом с 513 видна табличка 500. Стеллажи отделяют боковую группу столов от основного зала.'],
 '502':['6334','На двери 503 есть указатель 502 и 504. На плане в 502 проходят через 503.','На фото только общий вход.'],
 '503':['6334','На двери 503 есть указатель 502 и 504. Рядом вход в 505.','На фото только вход.'],
 '504':['6334','На двери 503 есть указатель 502 и 504. На плане в 504 проходят через 503.','На фото только общий вход.'],
 '505':['6334–6346, 6351','На 6343–6346 видны две стеклянные перегородки по разные стороны рабочих мест. На 6345 ручка двери №40 слева, петли справа при взгляде из зала.','Уточните, куда открывается дверь №40 и за какой перегородкой стоят два стола с кадра 6347.'],
 '506':['6347–6350','За перегородкой с жалюзи видны два стола и стеллажи. По светлым фрамугам и окну у торца это может быть 506.','На фото не читается номер. До проверки привязка рабочих мест сохранена.'],
 '509':['6378–6381','Два оборудованных стола с приставками и стульями, свободный боковой стол и принтер у окна.'],
 '510':['6365–6377','Дверь 510 рядом с 511. Два высоких стеллажа разделяют рабочие зоны. Между столами видна кабельная стойка.'],
 '512':['6365','На чертеже 512. На двери рядом с кабинетом 510 написано 511. Поиск работает по обоим номерам.','На фото только вход. Перед сменой номера в учёте уточните границы помещения.'],
 '513':['6363–6364','Вход расположен под прямым углом к двери 500.','В этой подборке видна дверь. Внутреннюю расстановку по этим кадрам проверить нельзя.']
};
const doorReferences={
 '3-d3':['6293–6294','Вход в архив из 304. Дверь с матовыми вставками.'],
 '3-d4':['6284–6286','Вход в 306.'],
 '3-d5':['6273','Возможный вход в 302.','На фото видна табличка 302. Расположение проёма нужно уточнить.'],
 '3-d7':['6276','Вход в 303. Светлая дверь в стеклянной перегородке.'],
 '3-d8':['6291–6292','Вход в 304.'],
 '3-d9':['6260, 6262, 6266','Возможный вход в 301.','Петли слева при взгляде из коридора. Сопоставьте дверь с окном и стеллажом в 301.'],
 '3-d14':['6263','Тёмная рама в остеклённой перегородке.','На фото шарнир справа, низ рамы скрыт. Уточните, какой это проём и открывается ли створка.'],
 '3-d32':['6309, 6312','Возможный проём у стеклянной перегородки со стороны 313.','Положение петель не подтверждено.'],
 '3-d36':['6307, 6309, 6312','Вход в 313 у стеклянной перегородки.','Переход отсюда в угловую часть 313 не подтверждён.'],
 '3-d38':['6297, 6300','Вход в 311.'],
 '3-d39':['6301, 6306','Вход в 312 между шкафом и стеллажом.'],
 '5-d2':['6334','Вход в 503 с указателем 502 и 504.'],
 '5-d4':['6361–6364','Вход в 500 рядом с 513.'],
 '5-d5':['6363–6364','Вход в 513 рядом с 500.'],
 '5-d6':['6334–6335','Вход в 505 рядом с 503.'],
 '5-d10':['6343–6344, 6346','Дверь в перегородке между 505 и 506.','Остекление определено по снимкам. Ширину и положение секций уточните на месте.'],
 '5-d35':['6365','На двери 511. На чертеже за ней помещение 512.'],
 '5-d37':['6379, 6381','Вход в 509.'],
 '5-d38':['6365–6366','Вход в 510. Слева от него дверь с номером 511.'],
 '5-d39':['6345','Стеклянная дверь в 505. Из зала видны ручка слева и петли справа.','На чертеже петли слева. В модели они показаны по фото. Сторона открывания пока взята с чертежа.']
};
function doorSpan([p,,q]){return Math.round(100*Math.hypot(p[0]-q[0],p[1]-q[1]))+' см'}
// The printed leaves can overlap by a few centimetres at the meeting edge.
// Use the two hinge positions for the total span, not a sum of leaf widths.
function pairedLeaf(f,door){
 const peer=doorPoses.get(door)?.paired;
 if(!peer)return null;
 const i=f.arch.doors.indexOf(peer);
 return {peer,id:f.n+'-d'+i,number:i+1,span:doorSpan([door[0],null,peer[0]])};
}
function doorState(f,door){
 if(!f.visibleDoors.includes(door))return 'Внутри кабинки. В 3D скрыта.';
 if(f.n===4&&[39,40,41].includes(f.arch.doors.indexOf(door)))return 'Изолированный участок рядом с 415. Проход от лифта не подтверждён.';
 const pair=pairedLeaf(f,door);
 if(pair)return 'Общий проём со створкой №'+pair.number+'. Между петлями на схеме около '+pair.span+'. Обе створки в модели открыты.';
 return openDoorTip(door)===door[2]?'Дверь на границе контура. В модели закрыта.':'Внутренняя дверь. В модели открыта.';
}
function doorCard(panel,heading,o){
 const floor=floors.get(o.floor),door=floor.arch.doors[o.number-1];
 const pair=pairedLeaf(floor,door);
 heading.textContent=(pair?'Створка №':'Дверь №')+o.number+' · '+o.floor+' этаж';
 panel.append(dom('p',doorState(floor,door)),dom('p','Ширина створки на схеме около '+doorSpan(door)+'. Свободный проход измерьте на месте.','panelnote'));
 if(pair)panel.append(action('Створка №'+pair.number,()=>choose(siteById.get(pair.id),true)));
 const note=doorReferences[o.id];if(note)panel.append(dom('p',note.slice(1).join(' ')));
 panel.append(action('Сверить с чертежом',()=>openDrawingCheck(o),'drawing-start'));
}
function drawingMarkTitle(o){
 const room=siteById.get(o.planRoom);
 const name=o.kind==='block'?o.id:o.drawingLabel||o.planTag||o.label||(o.kind==='x'?'Крест':'Без номера');
 return [room&&roomNumber(room),name,o.number&&'метка №'+o.number].filter(Boolean).join(' · ');
}
function drawingMarkInfo(o){
 const [x,y]=outletOrigins.get(o.id),removed=removedOutlets.has(o.id),offset=Math.hypot(o.x-x,o.y-y);
 const warning=[];
 if(removed)warning.push('Точка удалена из расстановки. На чертеже остаётся исходное положение.');
 else if(offset>.005)warning.push('Точка смещена в модели на '+offset.toLocaleString('ru',{maximumFractionDigits:2})+' м. Проверьте её расположение на месте.');
 if(o.kind==='block')warning.push('Блок из обследования. Совпадение с отдельной меткой плана не подтверждено.');
 else if(o.kind==='x')warning.push('На плане стоит крест. Назначение отметки нужно уточнить.');
 else if(!o.planPorts?.length)warning.push('Номера разъёмов по чертежу не подтверждены.');
 if(o.nearbyTag)warning.push('Рядом подпись '+o.nearbyTag+' без отдельного значка. Разъёмы по ней не добавлены.');
 if(o.symbol==='wifi')warning.push('Значок Wi-Fi рядом. Наличие точки доступа требует проверки.');
 const ports=o.ports||[],planned=o.planPorts||[];
 const shown=ports.slice(0,6).map(p=>p.label).join(', ')+(ports.length>6?' и ещё '+(ports.length-6):'');
 const facts=[];
 if(planned.length)facts.push('По чертежу · '+planned.map(p=>p.label).join(', ')+'.');
 if(!removed){
  if(ports.length!==planned.length||ports.some(p=>!byDrawing(o,p)))facts.push('В карточке · '+(shown||'нет разъёмов')+'.');
  if(ports.length)facts.push('Привязок к устройствам в атласе · '+ports.filter(p=>p.to).length+' из '+ports.length+'. Занятость проверьте на месте.');
 }
 const tag=o.drawingLabel||o.planTag||o.label;
 return {heading:drawingMarkTitle(o),reference:o.kind==='block'?'Обследование 513':tag?'На чертеже · '+tag:'Чертёж · без номера',
  detail:facts.join(' '),warning:warning.join(' '),removed,shifted:!removed&&offset>.005};
}
// A field question is an observation, never a new room, outlet or connection.
// IDs are stable across revisions. Pixels refer to the source sheets.
const drawingIssues=[
 {id:'3-r5',title:'301 / 302 · граница',ask:'Сверьте входы 301 и 302, перегородку и столы у полукруглого окна. На фото 6263 видна рама с шарниром справа. Это дверь №15?',also:['3-r1']},
 {id:'3-m122',title:'303 · подпись 8-07,08',ask:'Ниже 8-05,06 есть надпись 8-07,08 без отдельного символа. Найдите оба окончания и снимите маркировку вместе с соседним блоком.',pixel:[1343.5,634.5]},
 {id:'3-m71',title:'311 / 312 · сторона стены',ask:'Со стороны 312 на плане три пары 2-03,04, 2-05,06 и 2-07,08. Проверьте, из какого кабинета доступны гнёзда.',also:['3-m72','3-m70']},
 {id:'3-r24',title:'313 · переход между зонами',ask:'Прямой путь не подтверждён. Как попасть из части у стекла в угловую? Снимите стену с обеих сторон и привяжите вход к ближайшему окну.',also:['3-r17']},
 {id:'3-m130',title:'3 этаж · обозначения Wi-Fi',ask:'Уточните назначение прямоугольников 11-16…21. Знак Wi-Fi рядом сам по себе не подтверждает, что устройство установлено.',also:['3-m129','3-m131','3-m132','3-m133','3-m134']},
 {id:'4-m0',title:'411 / 412 · сторона стены',ask:'Проверьте, с какой стороны перегородки доступны PP10.2.1 и PP10.2.2. На схеме значки со стороны 411.',also:['4-m1']},
 {id:'4-d40',title:'415 · три проёма и кресты',ask:'Проверьте, какие проёмы за 415 сохранились и откуда туда входят. На схеме поверх стен и дверей стоят кресты. Сфотографируйте оба конца прохода.',also:['4-d39','4-d41']},
 ...[
  ['405',1135.5,426.5,'405 · у перегородки с 403'],
  ['400',1897.5,532,'400 · у стены коридора'],
  ['408',372.5,670,'У 408 и 409 · рядом с плоттерами'],
  ['417',1239,1055.5,'417 · у перегородки с 416'],
  ['401',2012.5,1104.5,'401 · дверь со стороны лестницы'],
  ['412',857.5,1568.5,'У 412 · напротив 422'],
  ['415',1633.5,1645.5,'У 415 · рядом с 425']
 ].map(([key,x,y,title])=>({id:'4-green-'+key,title,pixel:[x,y],ask:'Что обозначает зелёный квадрат? Проверьте место и подпись. Если устройства здесь нет, отметьте это. В учёт точка не добавлена.'})),
 {id:'5-m61',title:'500 · два близких блока',ask:'Сверьте расположение 500.11 и 500.12. Снимите оба блока в одном кадре, затем каждую надпись крупно.',also:['5-m62']},
 {id:'5-d39',title:'505 · петли стеклянной двери',ask:'Сопоставьте дверь №40 с фото 6345. Подтвердите сторону петель из зала и проверьте, куда открывается дверь.'},
 {id:'5-d10',title:'505 / 506 · два рабочих места',ask:'По жалюзи и фрамугам кадры 6347–6350 предположительно сняты в 506. За какой из двух дверей стоят столы и стеллажи? Проверьте табличку и сделайте снимок из зала.',also:['5-d39']},
 {id:'5-m58',title:'509 · два треугольника',ask:'Проследите серую линию и проверьте оба треугольника без номера. Соседние 5.1,2 и 4.1,2 относятся к другим знакам.',also:['5-m57']},
 {id:'5-m29',title:'510 · заглушка',ask:'Что сейчас установлено на месте подписи «Заглушка»? Если есть гнёзда, запишите их маркировку.'},
 {id:'5-r23',title:'511 на двери / 512 на плане',ask:'Снимите двери 510 и 511 вместе и сверьте границы кабинета с планом. Какой номер используется в учёте?'},
 {id:'5-m23',title:'511 / 512 · четыре знака XXX',ask:'Прочтите маркировку вместо XXX.1,2 у каждой из четырёх точек. Укажите, у какой стены или стойки находится каждая.',also:['5-m25','5-m24','5-m21']},
 {id:'5-r5',title:'513 · пять блоков обследования',ask:'На снимках только вход. Сопоставьте Б1…Б5 с шестью парами на плане. Запишите полные номера и число гнёзд. Близость не доказывает совпадение.',also:['513-Б1','513-Б2','513-Б3','513-Б4','513-Б5']},
 {id:'5-m41',title:'За перегородкой 513 · номер и PP',ask:'Уточните номер помещения с отдельным входом. Проверьте PP11.5.6 и PP11.3.4, число гнёзд и восемь подписанных разъёмов рядом. Сохраните точки и запятые.',also:['5-m42','5-m49','5-m50','5-m39','5-m40']}
];
// Nearby doors, rooms and printed symbols give access to the question.
// No inventory entries or room assignments are inferred from these links.
const drawingLandmarks={
 '3-r5':['3-d5','3-d6','3-d9','3-d14'],
 '3-m122':['3-r3'],
 '3-m71':['3-r25','3-r26','3-d38','3-d39'],
 '3-r24':['3-d32','3-d36'],
 '4-m0':['4-r22','4-r26'],
 '4-d40':['4-r29','4-m8','4-m17','4-m21'],
 '4-green-405':['4-r6'],
 '4-green-400':['4-r0'],
 '4-green-408':['4-r8','4-r11'],
 '4-green-417':['4-r14'],
 '4-green-401':['4-r4'],
 '4-green-412':['4-r26'],
 '4-green-415':['4-r29'],
 '5-m61':['5-r0'],
 '5-d39':['5-r6'],
 '5-d10':['5-r6','5-r11'],
 '5-m58':['5-r26'],
 '5-m29':['5-r25'],
 '5-r23':['5-d35','5-d38'],
 '5-m23':['5-r23'],
 '5-r5':['5-d5','5-m43','5-m44','5-m45','5-m46','5-m47','5-m48'],
 '5-m41':['5-r5','5-d11']
};
function relatedDrawingIssues(id){
 return drawingIssues.filter(q=>q.id===id||q.also?.includes(id)||drawingLandmarks[q.id]?.includes(id));
}
function drawingPixel(f,[x,y]){
 const [l,t,r,b]=f.bounds;
 return [l+x*(r-l)/(f.n===3?2437:2436),t+y*(b-t)/(f.n===3?2095:2096)];
}
function drawingFinding(id){
 const result=readSurvey(checks['drawing:'+id]);
 if(!result.note.trim())result.status='pending';
 return result;
}
function drawingPending(){return drawingIssues.filter(q=>drawingFinding(q.id).status!=='checked')}
const drawingStatuses={pending:'Не проверено',issue:'Есть расхождение',checked:'Проверено'};
// Match the printed sheet. A filtered worksheet keeps the original numbers.
function drawingNumber(q){
 return drawingIssues.filter(item=>item.id[0]===q.id[0]).indexOf(q)+1;
}
function drawingWorksheet(items){
 const rows=[['Этаж','Пункт','Ключ ИТ','Место','Что проверить','Кто проверил','Дата','Статус','Наблюдение']];
 for(const q of items){
  const result=drawingFinding(q.id);
  rows.push([q.id[0],drawingNumber(q),'drawing:'+q.id,q.title,q.ask,result.by,result.date,drawingStatuses[result.status],result.note]);
 }
 return '\ufeff'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n');
}
function drawingOption(q){
 const status=drawingFinding(q.id).status;
 return '№'+drawingNumber(q)+' · '+(status==='checked'?'Проверено · ':status==='issue'?'Расхождение · ':'')+q.title;
}
function drawComparison(canvas,f,room,door,overlay,mark,moved,question,wide=false){
 const [x0,y0,x1,y1]=f.bounds;
 const source=mark&&outletOrigins.get(mark.id);
 const rooms=room?[room]:[],leaves=door?[door]:[],markers=mark?[source]:[];
 const pair=pairedLeaf(f,door);
 if(pair)leaves.push(pair.peer);
 for(const id of question?.also||[]){
  const target=siteById.get(id);
  if(target?.kind==='room')rooms.push(target);
  else if(target?.kind==='door')leaves.push(f.arch.doors[target.number-1]);
  else if(outletOrigins.has(id))markers.push(outletOrigins.get(id));
 }
 const pin=question?.pixel&&drawingPixel(f,question.pixel);
 const points=[...markers,...rooms.flatMap(o=>roomRings(o).flat()),...leaves.flatMap(d=>[d[0],d[2]])];
 if(pin)points.push(pin);
 if(moved)points.push([mark.x,mark.y]);
 if(!points.length)points.push([room.x,room.y]);
 const pad=wide?6.4:mark||pin?2.45:door?1.7:1.15;
 const range=i=>[Math.min(...points.map(p=>p[i]))-pad,Math.max(...points.map(p=>p[i]))+pad];
 const [l,r]=range(0),[t,b]=range(1);
 const w=canvas.width,h=canvas.height,k=Math.min(w/(r-l),h/(b-t));
 // At the edge of a floor, use the extra space for nearby landmarks.
 const center=(x,a,b,span)=>!wide?x:span>=b-a?(a+b)/2:clamp(x,a+span/2,b-span/2);
 const cx=center((l+r)/2,x0,x1,w/k),cy=center((t+b)/2,y0,y1,h/k);
 const p=([x,y])=>[w/2+(x-cx)*k,h/2+(y-cy)*k];
 const ctx=canvas.getContext('2d'),im=pictures.get(f.n);
 ctx.fillStyle='white';ctx.fillRect(0,0,w,h);
 if(im?.naturalWidth)ctx.drawImage(im,...p([x0,y0]),(x1-x0)*k,(y1-y0)*k);
 if(!overlay)return;
 function line(a,b,color,width){
  ctx.beginPath();ctx.moveTo(...p(a));ctx.lineTo(...p(b));ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
 }
 for(const [x,y,u,v,d,kind] of architecturalSegments(f))line([x,y],[u,v],kind==='window'?'#0960b578':'#00837187',Math.max(3,d*k));
 ctx.fillStyle='#00837187';
 for(const [x,y,w,h] of f.arch.columns)ctx.fillRect(...p([x-w/2,y-h/2]),w*k,h*k);
 if(rooms.length){
  const inRoom=o=>rooms.some(r=>o.room===r.id);
  const rings=seats().filter(inRoom).flatMap(desk=>deskFootprint(desk));
  const reference=planFurniture(f).filter(inRoom).flatMap(o=>o.paths);
  ctx.save();
  for(const paths of [rings,reference]){
   if(paths===reference)ctx.setLineDash([8,4]);
   for(const ring of paths){
    ctx.beginPath();ring.forEach((pt,i)=>i?ctx.lineTo(...p(pt)):ctx.moveTo(...p(pt)));ctx.closePath();
    ctx.fillStyle='#214eaa21';ctx.fill();ctx.strokeStyle='#1e50adbb';ctx.lineWidth=2.4;ctx.stroke();
   }
  }
  ctx.restore();
 }
 for(const leaf of f.visibleDoors){
  const a=leaf[0],c=openDoorTip(leaf);
  line(a,c,leaves.includes(leaf)?'#ad3400':'#cc5004e6',Math.max(5,k*.055));
 }
 if(markers.length||pin){
  const ring=(pos,color,label)=>{
   const radius=clamp(.24*k,markers.length>1?15:23,61);
   ctx.beginPath();ctx.arc(...p(pos),radius,0,Math.PI*2);ctx.strokeStyle='#fff';ctx.lineWidth=15;ctx.stroke();
   ctx.strokeStyle=color;ctx.lineWidth=8;ctx.stroke();
   if(label){
    const [x,y]=p(pos);
    ctx.font='bold 27px sans-serif';ctx.textAlign='center';
    ctx.lineWidth=6;ctx.strokeStyle='#fff';ctx.strokeText(label,x,y-radius-8);
    ctx.fillStyle=color;ctx.fillText(label,x,y-radius-8);
   }
  };
  if(moved){
   ctx.setLineDash([12,8]);line(source,[mark.x,mark.y],'#0b579e',5);ctx.setLineDash([]);
   ring([mark.x,mark.y],'#0b579e');
  }
  markers.forEach((pos,i)=>ring(pos,'#b41563',question?.id==='5-r5'?'Б'+(i+1):''));
  if(pin&&mark){
   // Outline the label 8-07,08 instead of covering its middle digits.
   const [x,y]=p(drawingPixel(f,[1303,619])),[u,v]=p(drawingPixel(f,[1384,650]));
   ctx.strokeStyle='#b41563';ctx.lineWidth=4;ctx.strokeRect(x,y,u-x,v-y);
  }else if(pin)ring(pin,'#b41563');
 }
 for(const [a,,b] of leaves){
  ctx.setLineDash([12,8]);line(a,b,'#892d94',5);ctx.setLineDash([]);
  ctx.beginPath();ctx.arc(...p(a),10,0,Math.PI*2);ctx.fillStyle='#892d94';ctx.fill();
 }
}
function openDrawingCheck(initial=selectedObject(),questionId=''){
 const origin=initial?.kind==='room'||initial?.kind==='door'||movableOutlet(initial)?initial:initial&&locationRoom(initial);
 const dialog=toolDialog('Сверка с чертежом');dialog.classList.add('drawing-check');
 const controls=dom('div',null,'drawing-controls');
 function pick(key,label,options){
  const box=dom('label',label),select=dom('select');
  select.dataset.check=key;select.setAttribute('aria-label',label);
  for(const [title,value] of options)select.add(new Option(title,value));
  box.append(select);controls.append(box);return select;
 }
 const floor=pick('floor','Этаж',plans.map(f=>[f.n+' этаж',f.n]));
 const kind=pick('kind','Тип',[['Помещения','room'],['Двери','door'],['Розетки и метки','outlet'],['На месте','field']]);
 const object=pick('object','Объект',[]);
 floor.value=String(origin?.floor||state.floor||3);
 kind.value=movableOutlet(origin)?'outlet':origin?.kind||'room';
 if(questionId){kind.value='field';floor.value=questionId[0]}
 const body=dom('div',null,'drawing-body'),left=dom('div',null,'drawing-left'),info=dom('div',null,'drawing-info');
 const preview=dom('canvas'),layer=dom('label',null,'drawing-overlay'),overlay=dom('input');
 preview.width=1200;preview.height=870;preview.setAttribute('role','img');
 overlay.dataset.check='overlay';overlay.type='checkbox';overlay.checked=true;
 layer.append(overlay,'Наложить модель');
 const legend=dom('div',null,'drawing-legend');
 for(const [name,color] of [['Стены и колонны','#008371'],['Окна','#0960b5'],['Двери','#bc4400'],['Столы и тумбы','#214eaa'],['Проём и петля','#892d94'],['Отметка на плане','#b41563'],['Точка в модели','#0b579e']]){
  const chip=dom('span',name);chip.style.setProperty('--chip',color);legend.append(chip);
 }
 const tools=dom('div',null,'drawing-scale'),context=dom('button','Показать вокруг');
 context.type='button';context.dataset.check='context';
 tools.append(layer,context);left.append(tools,preview,legend);
 const title=dom('h4'),reference=dom('span',null,'drawing-ref'),facts=dom('p'),warning=dom('p',null,'drawing-alert');
 const actions=dom('div',null,'drawing-actions'),comparison=dom('div',null,'drawing-photo');
 const input=dom('input'),photo=dom('img'),status=dom('small');status.setAttribute('role','status');
 const photoButton=action('Сравнить с фото',()=>input.click());
 const clear=action('Убрать фото',clearPhoto);
 const disclosure=dom('small','Снимок откроется только на этом устройстве и не сохранится в атласе.');
 input.hidden=true;input.type='file';input.accept='image/jpeg,image/png,image/webp';
 photo.alt='Выбранный снимок для сравнения';clear.hidden=photo.hidden=true;
 comparison.append(input,photo,photoButton,clear,status,disclosure);
 const finding=dom('div',null,'drawing-finding');
 info.append(title,reference,facts,warning,finding,actions,comparison);
 let sheets,downloadFloor,downloadOpen;
 if(!hosted||hosted.role==='admin'){
  sheets=detailsBox(info,'Лист обхода · CSV');
  const buttons=dom('div',null,'drawing-actions');
  const line=dom('small','В файл войдут вопросы, авторы, даты и заметки, включая несохранённые правки. Снимки останутся на устройстве.');
  const download=(name,title,items)=>{
   const b=action(title,()=>exportFile({csv:drawingWorksheet(items())}));
   b.dataset.check='sheet-'+name;buttons.append(b);return b;
  };
  downloadFloor=download('floor','Этот этаж',()=>drawingIssues.filter(q=>q.id[0]===floor.value));
  downloadOpen=download('open','Осталось проверить',drawingPending);
  download('all','Все этажи · '+drawingIssues.length,()=>drawingIssues);
  sheets.append(line,buttons);
 }
 body.append(left,info);dialog.append(controls,body);
 let url='',generation=0;
 function clearPhoto(){
  if(url)URL.revokeObjectURL(url);
  url='';photo.onerror=null;photo.removeAttribute('src');photo.hidden=clear.hidden=true;
  photoButton.hidden=false;input.value='';status.textContent='';
 }
 input.onchange=()=>{
  const file=input.files[0];if(!file)return;
  clearPhoto();
  if(!['image/jpeg','image/webp','image/png'].includes(file.type)){
   status.textContent='Выберите снимок JPEG, PNG или WebP.';return;
  }
  url=URL.createObjectURL(file);
  photo.onerror=()=>{clearPhoto();status.textContent='Не удалось открыть снимок.'};
  photo.src=url;photo.hidden=clear.hidden=false;photoButton.hidden=true;
 };
 dialog.addEventListener('close',()=>{generation++;clearPhoto()});
 let reviewer='';
 function showFinding(q){
  dialog.applyDraft=null;finding.replaceChildren();finding.hidden=!q;
  if(sheets)sheets.hidden=!q;
  if(!q){
   const related=relatedDrawingIssues(object.value);
   if(!related.length)return;
   finding.hidden=false;
   finding.append(dom('small','Проверка на месте'));
   for(const issue of related){
    const link=action(drawingOption(issue),()=>{
     kind.value='field';fill(issue.id);dialog.scrollTop=0;object.focus({preventScroll:true});
    },'drawing-link');
    link.dataset.question=issue.id;finding.append(link);
   }
   return;
  }
  const saved=drawingFinding(q.id),key='drawing:'+q.id;
  const labels=drawingStatuses;
  const count=dom('small'),message=dom('small');
  message.setAttribute('role','status');
  let incomplete=null;
  const next=action('Далее →',()=>{
   if(incomplete){incomplete.focus();return}
   const i=drawingIssues.indexOf(q),ordered=[...drawingIssues.slice(i+1),...drawingIssues.slice(0,i)];
   const item=ordered.find(v=>drawingFinding(v.id).status!=='checked');
   if(!item)return;
   floor.value=item.id[0];fill(item.id);dialog.scrollTop=0;object.focus({preventScroll:true});
  });
  next.dataset.check='next';
  function summary(){
   const pending=drawingPending();
   next.disabled=!pending.some(v=>v.id!==q.id);
   if(sheets){
    downloadFloor.textContent=floor.value+' этаж · '+object.options.length;
    downloadOpen.textContent='Открытые на всех этажах · '+pending.length;
    downloadOpen.disabled=!pending.length;
   }
   count.textContent='Осталось проверить · '+pending.length+' из '+drawingIssues.length;
  }
  summary();
  const progress=dom('div',null,'finding-progress');progress.append(count,next);
  if(editing&&(!hosted||hosted.role==='admin')){
   const who=dom('input'),date=dom('input'),notes=dom('textarea'),outcome=dom('select');
   date.dataset.check='date';date.type='date';date.max=surveyToday();date.value=saved.date||date.max;
   who.dataset.check='reviewer';who.maxLength=80;who.value=saved.by||reviewer;
   notes.dataset.check='finding';notes.maxLength=500;notes.rows=2;notes.value=saved.note;
   outcome.dataset.check='outcome';
   for(const [value,text] of Object.entries(labels))outcome.add(new Option(text,value));
   outcome.value=saved.status;
   const line=dom('div',null,'finding-fields');
   field(line,'Кто проверил',who);field(line,'Дата проверки',date);
   finding.append(line);field(finding,'Результат',outcome);field(finding,'Что увидели на месте',notes);
   const help='Запись остаётся в черновике ИТ. Закройте окно и сохраните карту.';
   message.textContent=saved.date?'Запись от '+saved.date+' · только для ИТ':help;
   const change=()=>{
    if(!editing||!dialog.open||object.value!==q.id||kind.value!=='field')return;
    reviewer=who.value;lastDrawingEdit=q.id;
    const when=readSurvey({date:date.value}).date;
    const missing=outcome.value!=='pending'&&!(reviewer.trim()&&when&&notes.value.trim());
    incomplete=missing?(!reviewer.trim()?who:!when?date:notes):null;
    for(const input of [who,date,notes])input.setAttribute('aria-invalid',String(missing&&(input===date?!when:!input.value.trim())));
    const result={date:when,by:reviewer,note:notes.value,status:missing?'pending':outcome.value};
    if(!result.by.trim()&&!result.note.trim())delete checks[key];
    else checks[key]=result;
    object.selectedOptions[0].textContent=drawingOption(q);
    message.textContent=missing?(!when?'Укажите дату проверки не позднее сегодняшней.':'Для результата укажите проверяющего и наблюдение.')+' Пока оставлено «Не проверено».':help;
    summary();
   };
   who.oninput=date.oninput=notes.oninput=outcome.oninput=change;
   dialog.applyDraft=()=>{
    if(incomplete){incomplete.focus();return}
    message.textContent='Запись остаётся в черновике. Закройте сверку и сохраните карту.';
    message.scrollIntoView({block:'nearest'});
   };
  }else{
   const text=[labels[saved.status],saved.by,saved.date,saved.note].filter(Boolean).join(' · ');
   finding.append(dom('p',text));
   if(hosted&&hosted.role!=='admin')message.textContent='Запись доступна редактору.';
   else{
    const begin=action('Внести результат',()=>editFromDialog(dialog,()=>{
     fill(q.id,true);
     finding.querySelector('[data-check=reviewer]')?.focus();
    }),'primary-action');
    begin.dataset.check='begin';finding.append(begin);
    message.textContent='Откроется режим редактирования карты.';
   }
  }
  finding.append(message,progress);
 }
 function render(preservePhoto=false){
  if(!preservePhoto)clearPhoto();
  const f=floors.get(Number(floor.value)),id=object.value;
  const question=kind.value==='field'&&drawingIssues.find(q=>q.id===id);
  const target=siteById.get(id),room=target?.kind==='room'?target:null;
  const mark=movableOutlet(target)?target:null,infoMark=mark&&drawingMarkInfo(mark);
  const index=id.includes('-d')?Number(id.split('-d')[1]):-1,door=f.arch.doors[index];
  const note=room?photoReferences[room.id]||photoReferences[room.label]:doorReferences[id];
  const pair=pairedLeaf(f,door);
  const heading=question?question.title:room?(room.sign?'Кабинет '+room.label+' · дверь '+room.sign:roomTitle(room)):mark?infoMark.heading:(pair?'Створка №':'Дверь №')+(index+1)+' · около '+doorSpan(door);
  title.textContent=heading;
  preview.setAttribute('aria-label','Чертёж · '+heading+' · этаж '+f.n);
  reference.textContent=mark?infoMark.reference:note?'Фото '+note[0]:'Только чертёж';
  facts.textContent=mark?infoMark.detail:[door&&doorState(f,door),note?.[1]||'В этой подборке снимков нет. Положение можно проверить на месте.'].filter(Boolean).join(' ');
  const referenceVisible=room&&planFurniture(f).some(o=>o.room===room.id);
  if(referenceVisible&&!question)facts.textContent+=' Столов на чертеже — '+drawnDeskCount(room)+'. Пунктиром показана мебель для сверки.';
  dialog.classList.toggle('on-site',!!question);
  if(question&&mark)facts.textContent=infoMark.removed?'Точка удалена из расстановки. На чертеже показано исходное место.':infoMark.shifted?infoMark.warning:'';
  if(question?.pixel&&!mark)facts.textContent='';
  facts.hidden=!facts.textContent;
  warning.textContent=question?.ask||infoMark?.warning||note?.[2]||'';warning.hidden=!warning.textContent;
  showFinding(question);
  actions.replaceChildren();
  function jump(key,name){
   const target=siteById.get(id);
   const button=action(name,()=>{
    dialog.close();compact();if(routing)routeMode(false);
    changeFloor(f.n);setMode(key);
    if(key==='plan')state.compare=true;
    if(target)choose(target,true,null,!!room);
    else{
     // Internal stall leaves have no public object. Focus the printed symbol only.
     state.zoom=7;centerOn({x:(door[0][0]+door[2][0])/2,y:(door[0][1]+door[2][1])/2});
     update();save();
    }
   },key==='plan'?'primary-action':'');
   button.dataset.check=key;actions.append(button);
  }
  if((door||target)&&!infoMark?.removed){
   jump('plan','На чертеже');
   if(room||mark||f.visibleDoors.includes(door))jump('model','В 3D');
  }
  if(pair){
   const b=action('Ко второй створке · №'+pair.number,()=>{kind.value='door';fill(pair.id)});
   b.dataset.check='paired';actions.append(b);
  }
  if(mark?.planRoom)actions.append(action('Сверить помещение',()=>{kind.value='room';fill(mark.planRoom)}));
  if(room&&surveyObjects(room).length)actions.append(action('Обход',()=>{dialog.close();openRoomSurvey(room)}));
  loadPlan(f);
  const image=pictures.get(f.n),stamp=++generation;
  let wide=preservePhoto&&context.getAttribute('aria-pressed')==='true';
  const paint=()=>{
   if(stamp!==generation||!dialog.open)return;
   legend.hidden=!overlay.checked;
   legend.children[3].hidden=!room||!referenceVisible&&!seats().some(s=>s.room===room.id);
   legend.children[3].textContent=referenceVisible?'Мебель по чертежу':'Столы и тумбы';
   legend.children[4].hidden=!door;
   legend.children[5].hidden=!mark&&!question?.pixel&&question?.id!=='5-r5';
   legend.children[5].textContent=question?.id==='5-r5'?'Блоки обследования':mark?.kind==='block'?'Блок обследования':'Отметка на плане';
   legend.children[6].hidden=!infoMark?.shifted;
   context.setAttribute('aria-pressed',String(wide));
   context.textContent=wide?'Крупный план':'Показать вокруг';
   drawComparison(preview,f,room,door,overlay.checked,mark,infoMark?.shifted,question,wide);
  };
  context.onclick=()=>{wide=!wide;paint()};overlay.onchange=paint;paint();
  if(!image.complete)image.addEventListener('load',paint,{once:true});
 }
 function fill(target,preservePhoto=false){
  const f=floors.get(Number(floor.value));
  object.replaceChildren();
  if(kind.value==='field'){
   const issues=drawingIssues.filter(q=>q.id[0]===floor.value);
   for(const issue of issues)object.add(new Option(drawingOption(issue),issue.id));
   if(!target)target=issues.find(q=>drawingFinding(q.id).status!=='checked')?.id;
  }else if(kind.value==='door'){
   f.arch.doors.forEach((door,i)=>{
    const id=f.n+'-d'+i,pair=pairedLeaf(f,door);
    object.add(new Option('№'+(i+1)+(pair?' · в паре с №'+pair.number:'')+(doorReferences[id]?' · '+doorReferences[id][1]:f.visibleDoors.includes(door)?'':' · внутри кабинки'),id));
   });
  }else if(kind.value==='outlet'){
   const marks=[...outletOrigins.keys()].map(id=>siteById.get(id)).filter(o=>o.floor===f.n)
    .map(o=>[drawingMarkTitle(o),o.id]).sort(([a],[b])=>a.localeCompare(b,'ru',{numeric:true}));
   for(const [name,id] of marks)object.add(new Option(name+(removedOutlets.has(id)?' · удалена':''),id));
  }else{
   const rooms=roomSites.filter(r=>r.floor===f.n).sort((a,b)=>a.label.localeCompare(b.label,'ru',{numeric:true}));
   for(const room of rooms)object.add(new Option(roomTitle(room),room.id));
  }
  if(target&&[...object.options].some(o=>o.value===target))object.value=target;
  render(preservePhoto);
 }
 dialog.refreshLayout=()=>fill(object.value,true);
 object.onchange=()=>render();floor.onchange=()=>fill();
 kind.onchange=()=>{
  const items=kind.value==='field'?relatedDrawingIssues(object.value):[];
  const best=items.find(q=>q.id===object.value)||items.find(q=>drawingFinding(q.id).status!=='checked')||items[0];
  fill(best?.id);
 };
 fill(questionId||origin?.id);
}
function unresolvedSurveys(){
 return [...seats(),...floorPrinters()].filter(o=>surveyStatus(o)==='issue');
}
function surveyIssues(){
 const dlg=toolDialog('Расхождения обхода'),q=dom('input'),list=dom('div',null,'atlas-list'),count=dom('p');
 dlg.classList.add('survey-issues');q.type='search';count.setAttribute('role','status');
 field(dlg,'Кабинет, место, примечание или проверяющий',q);dlg.append(count,list);
 function refresh(){
  const words=q.value.trim().toLowerCase().replaceAll('ё','е').split(/\s+/);
  const items=unresolvedSurveys().map(o=>{
   const room=locationRoom(o),result=(o.profile||o).survey;
   const title=[o.floor+' этаж',roomLabel(room)||'Кабинет не указан',objectTitle(o)].join(' · ');
   const meta=[result.date,result.by].filter(Boolean).join(' · ');
   return {o,room,title,meta,note:result.note};
  }).sort((a,b)=>a.title.localeCompare(b.title,'ru',{numeric:true}));
  list.replaceChildren();
  for(const {o,room,title,meta,note} of items){
   const text=[title,meta,note].join(' ').toLowerCase().replaceAll('ё','е');
   if(!words.every(w=>text.includes(w)))continue;
   const b=action('',()=>{
    if(siteById.get(o.id)!==o||surveyStatus(o)!=='issue'){refresh();return}
    dlg.close();
    if(room)openRoomSurvey(room,o.id,'','issue',surveyUid(o));
    else choose(o,true);
   });
   b.append(dom('b',title),dom('span',note),dom('small',meta));list.append(b);
  }
  count.textContent=!items.length?'Открытых расхождений нет.':list.childElementCount?
   'Показано '+list.childElementCount+' из '+items.length+'. Выберите место, чтобы повторить проверку.':'По запросу ничего не найдено.';
 }
 q.oninput=dlg.refreshLayout=refresh;refresh();
}
