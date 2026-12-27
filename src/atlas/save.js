// Supply the model defaults only for built-in desks involved in this edit.
// The host uses these for comparison only, never as new layout fields.
function mergeDefaults(next){
  const base=originalDraft||committed,defaults={},ids=new Set(Object.keys(next.profiles));
  for(const ports of Object.values(next.ports))for(const p of ports)if(p.to)ids.add(p.to.seat);
  for(const id of ids){
    if(originalSeats.has(id)&&!base.profiles?.[id]&&!base.removed?.includes(id))defaults[id]=profileFor(id);
  }
  return defaults;
}
function showSaveConflict(error){
  if(!editing||root.querySelector('dialog[open]'))return;
  const {fields,duplicate}=error;
  const dlg=toolDialog(duplicate?'Проверьте приём на склад':fields?.length?'Какие значения сохранить?':'Карта не сохранена');
  dlg.dataset.saveConflict='';
  const download=action('Скачать черновик',()=>exportFile({layout:layoutCopy(snapshotLayout(committed.rev))}));
  const back=action('Вернуться к правке',()=>dlg.close()),buttons=dom('div',null,'restore-actions');
  if(duplicate){
    const labels=duplicate.keys.map(k=>k==='serial'?'серийный номер':'инвентарный номер');
    dlg.append(dom('p',(labels.length>1?'В двух карточках совпадают ':'В двух карточках совпадает ')+labels.join(' и ')+'. Проверьте, одно ли это устройство.'));
    const cards=dom('div',null,'intake-pair');
    for(const [title,record] of [['Мой приём',duplicate.mine],['Версия '+error.rev+' · '+duplicate.live.seat,duplicate.live]]){
      const card=dom('section',null,'atlas-card');
      card.append(dom('b',title),dom('p',[catalog[record.type]?.name,record.name,record.model].filter(Boolean).join(' · ')),
       dom('div','Инв. № · '+(record.asset||'—')),dom('div','Сер. № · '+(record.serial||'—')),
       dom('small','ID · '+record.uid));
      cards.append(card);
    }
    function decide(value,title,question,confirm){
      const button=action(title,()=>askAtlas(question,()=>{
        dlg.close();commitLayout({rev:error.rev,choices:error.choices,duplicate,value});
      },{title:title+'?',confirm,cancel:'К сравнению',danger:true}));
      button.dataset.intake=value;
      buttons.append(button);
    }
    decide('live','Оставить запись коллеги','Мой приём будет отменён вместе с данными этой новой карточки. Остальные правки сохранятся.','Отменить мой приём и сохранить');
    decide('both','Создать отдельно','Подтвердите, что это разные устройства. В реестре будут две карточки с совпадающими номерами.','Сохранить обе записи');
    buttons.append(back,download);dlg.append(cards,buttons);return;
  }
  if(!fields?.length){
    buttons.append(back,download);dlg.append(dom('p',error.message,'atlas-card'),buttons);
    return;
  }
  const labels={serial:'Серийный номер',asset:'Инвентарный номер',name:'Название',notes:'Примечание'};
  const format=value=>value?'«'+value+'»':'пусто';
  const intro=dom('p','Вы и коллега изменили одни и те же поля. Выберите значение для каждого. Остальные совместимые правки сохранятся вместе с ними.');
  intro.tabIndex=-1;dlg.append(intro);
  const choices=[],save=action('Сохранить выбранное',()=>{
    if(save.disabled)return;
    dlg.close();commitLayout({rev:error.rev,choices});
  },'primary-action');
  save.disabled=true;
  for(const data of fields){
    const {seat,device,field:key,before,mine,live}=data;
    const subject=[seat,device&&(catalog[device.type]?.name||'Устройство'),device?.id&&'№ '+device.id].filter(Boolean).join(' · ');
    const card=dom('section',null,'atlas-card'),pick=dom('select'),choice={data,value:''};
    choices.push(choice);card.append(dom('strong',subject+' · '+labels[key]));
    if(device)card.append(dom('p','ID · '+device.uid));
    card.append(dom('p','Было · '+format(before)),dom('p','У меня · '+format(mine)),dom('p','В версии '+error.rev+' · '+format(live)));
    pick.add(new Option('Выберите значение',''));
    pick.add(new Option('Моё значение','mine'));pick.add(new Option('Из версии '+error.rev,'live'));
    pick.onchange=()=>{choice.value=pick.value;save.disabled=choices.some(c=>!c.value)};
    pick.setAttribute('aria-label','Что сохранить · '+subject+' · '+labels[key]);
    field(card,'Что сохранить',pick);dlg.append(card);
  }
  buttons.append(save,back,download);dlg.append(buttons);
  const first=dlg.querySelector('select');
  (first.getBoundingClientRect().bottom<=dlg.getBoundingClientRect().bottom?first:intro).focus({preventScroll:true});
}
async function commitLayout(resolution){
  if(!editing||root.inert||hosted&&hosted.role!=='admin')return false;
  if(incompatibleLayout){status('Модель не загрузила часть объектов. Сохранение остановлено. '+incompatibleLayout);return false}
  const latest=readLocal();
  if(latest&&latest.rev>committed.rev){status('В другой вкладке сохранена новая расстановка. Выйдите без сохранения, чтобы открыть её.');return false}
  const next=snapshotLayout(hosted?committed.rev+1:Math.max(Date.now(),committed.rev+1));
  if(hosted){
    root.inert=true;draftState.textContent='Сохраняем…';editingBar.setAttribute('aria-busy','true');
    const channel=new MessageChannel();
    const slow=setTimeout(()=>status('Сервер отвечает дольше обычного. Проверяем сохранение…'),30000);
    let deadline,conflict;
    try{
      const saved=await new Promise((resolve,reject)=>{
        deadline=setTimeout(()=>reject(Error('Нет подтверждения от сервера. Черновик оставлен для повторной попытки.')),75000);
        channel.port1.onmessage=e=>{
          if(e.data?.ok&&validLayout(e.data.layout))resolve(e.data.layout);
          else{
            const error=Error(e.data?.error||'Не удалось проверить сохранённую расстановку.');
            if(Array.isArray(e.data?.conflicts))error.conflicts=e.data.conflicts;
            if(Number.isSafeInteger(e.data?.rev)){
              error.rev=e.data.rev;
              if(Array.isArray(e.data.fields))error.fields=e.data.fields;
              if(e.data.duplicate){error.duplicate=e.data.duplicate;error.choices=resolution?.choices}
            }
            reject(error);
          }
        };
        parent.postMessage({type:'atlas-save',layout:next,base:committed.rev,original:originalDraft,
          defaults:mergeDefaults(next),resolution,acknowledge:true},hosted.origin,[channel.port2]);
      });
      committed=saved;applyLayout(committed);incompatibleLayout=missingLayoutObjects(committed);
      parent.postMessage({type:'atlas-adopt',layout:committed},hosted.origin);
      endEdit();acceptPending();
      status('Сохранена версия '+committed.rev+'. Если изменились открытые сведения или план, обновите справочник сотрудников.');
      return true;
    }catch(error){
      const question=error.conflicts?.find(key=>drawingIssues.some(q=>key==='drawing:'+q.id));
      if(question)lastDrawingEdit=question.slice('drawing:'.length);
      else if(error.conflicts)conflict=error;
      trackDraft();status(error.message);return false;
    }
    finally{
      clearTimeout(slow);clearTimeout(deadline);channel.port1.close();root.inert=false;
      editingBar.removeAttribute('aria-busy');updateVersion();
      if(conflict)showSaveConflict(conflict);
    }
  }
  let durable=false;
  try{localStorage.setItem(layoutKey,JSON.stringify(next));durable=true}catch{}
  if(!durable){
    root.inert=true;
    try{await persistHost(next)}
    catch{
      offerDraftDownload=true;el('[data-edit=download]').hidden=false;
      status('Хранилище недоступно. Нажмите «Скачать карту», чтобы сохранить файл с расстановкой.');return false;
    }finally{root.inert=false}
  }
  // Use the same normalized profiles for the next edit and for its first undo.
  committed=next;applyLayout(committed);incompatibleLayout=missingLayoutObjects(committed);
  endEdit();save();status(durable?'Сохранено в этом браузере. Для переноса скачайте карту.':'Расстановка сохранена в виджете.');return true;
}
el('[data-edit=commit]').onclick=()=>commitLayout();
window.addEventListener('storage',e=>{if(e.key===layoutKey&&!editing){adoptLayout(readLocal());update()}});
