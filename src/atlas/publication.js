async function staffDialog(){
 if(editing)return publicationEditor();
 const dlg=toolDialog('Справочник сотрудников'),note=dom('p',null,'publication-status'),rev=committed.rev;
 dlg.classList.add('directory-settings');
 note.setAttribute('role','status');
 dlg.append(dom('p','Сотрудники видят только опубликованную схему. Чтобы выбрать контакты и принтеры, откройте этот раздел в режиме редактирования.'),note);
 let data,current,preview,publish,withdraw;
 try{
  const excluded=[];
  data=staffPlans(excluded);
  const places=data.flatMap(f=>f.places),rooms=places.filter(p=>p.kind==='room');
  const stats=dom('dl',null,'directory-stats');
  for(const [label,count] of [['Помещения',rooms.length],['Контакты',places.filter(p=>p.kind==='person').length],['Принтеры',places.filter(p=>p.kind==='printer').length]]){
   const item=dom('div');item.append(dom('dt',label),dom('dd',count));stats.append(item);
  }
  dlg.append(stats,dom('p','Карта № '+rev+' · От лифта доступны '+rooms.filter(p=>p.path.length).length+' из '+rooms.length+' помещений.'));
  if(excluded.length){
   const hidden=detailsBox(dlg,'Принтеры вне публикации · '+excluded.length);
   hidden.append(dom('p','Названия сохранены. После возврата в эксплуатацию проверьте состав и повторите публикацию.'));
   for(const description of excluded)hidden.append(dom('p',description));
  }
  const list=detailsBox(dlg,'Проверить открытые сведения и маршруты');
  for(const f of data)for(const p of f.places)list.append(dom('p',[f.floor+' этаж',p.title,p.printerKind,p.kind!=='room'&&p.room,doorNote(p),p.hint,p.department,p.phone,!p.path.length?'Нет маршрута':p.toRoom&&'Только до кабинета'].filter(Boolean).join(' · ')));
 }catch(e){
  // A bad phone number in a draft must not prevent withdrawal of the previous publication.
  dlg.append(dom('p','Подготовка остановлена. '+e.message,'link-error'));data=undefined;
 }
 if(!hosted){
  note.textContent='Локальный предпросмотр. Для публикации войдите администратором на сайте.';
  if(data)dlg.append(action('Посмотреть глазами сотрудника',()=>offlineDirectory(data),'primary-action'));
  return;
 }
 const request=mode=>hostRequest('atlas-directory',{mode,rev,stamp:current?.stamp,plans:mode==='withdraw'?undefined:data});
 async function send(mode){
  for(const b of [preview,publish,withdraw])if(b)b.disabled=true;
  try{await request(mode);if(dlg.open){dlg.close();staffDialog()}}
  catch(e){note.textContent=e.message;withdraw.disabled=!current.rev;if(preview)preview.disabled=false}
 }
 note.textContent='Проверяем опубликованный справочник…';
 try{current=await request('status')}catch(e){note.textContent=e.message;return}
 if(!dlg.open)return;
 note.textContent=current.rev?'Опубликована версия '+current.rev+'.':'Пока не опубликовано.';
 if(data){
  if(current.rev){
   note.textContent+=current.changed===false?' Содержимое совпадает.':' Есть изменения для сотрудников.';
   if(current.routeFloors?.length)dlg.append(dom('p','Изменились схема или маршруты на этажах — '+current.routeFloors.join(', ')+'. Проверьте их в предпросмотре.'));
  }
  publicationChanges(dlg,current.plans||[],data);
  publish=action('Опубликовать для сотрудников',()=>askAtlas('Заменить справочник для всех сотрудников проверенной версией '+rev+'?',()=>send('publish')));
  publish.disabled=true;publish.classList.add('primary-action');
  const hint=dom('p','Проверьте предпросмотр перед публикацией. Справочник проверяет обновления при возврате на вкладку и каждые две минуты, пока она открыта на экране.');dlg.append(hint);
  preview=action('Посмотреть глазами сотрудника',async()=>{
   preview.disabled=true;
   try{await request('preview');publish.disabled=false;hint.textContent='Если всё верно, подтвердите публикацию.'}
   catch(e){note.textContent=e.message}
   finally{preview.disabled=false}
  });
  const actions=dom('div',null,'publication-actions');
  actions.append(preview,publish);dlg.append(actions);
 }
 withdraw=action('Снять с публикации',()=>askAtlas('Закрыть доступ к справочнику до следующей публикации?',()=>send('withdraw')));
 if(current.rev){
  const levels=plans.map(f=>f.n).filter(n=>current.plans?.some(f=>f.floor===n&&f.places.length));
  if(levels.length){
   const signs=action('QR-коды для лифтов',()=>liftPosters(levels),'lift-codes');
   signs.prepend(symbol('lift'));
   const labels=dom('div',null,'publication-labels');
   labels.append(signs,dom('span','Скачать табличку с точкой отправления для каждого этажа.'));dlg.append(labels);
  }
 }
 withdraw.classList.add('withdraw-directory');
 withdraw.disabled=!current.rev;dlg.append(withdraw);
}
