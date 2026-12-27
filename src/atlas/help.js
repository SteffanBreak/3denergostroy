let baseline='';
const gridSnap=dom('input');gridSnap.type='checkbox';
const gridLabel=dom('label',null,'placement-grid');gridLabel.append(gridSnap,'Сетка 10 см');el('.placement-tools').insertBefore(gridLabel,ghostButton);
const versionButton=action('Версии',versions);
const layerTitle=floorButtons.nextElementSibling;
const layerBox=dom('details',null,'atlas-card map-layers'),layerTitleRow=dom('summary');
const layerCount=dom('small','','layer-count'),layerControls=el('.layers');
layerTitleRow.append(symbol('floor'),dom('span','Слои карты'),layerCount);
const resetLayers=action('Сбросить слои',()=>{
 if(cleanView)cleanButton.click();
 for(const input of layerControls.querySelectorAll('input')){
  state[input.value]=input.value==='rooms'||(input.value==='quietPorts'&&editing);
 }
 if(movableOutlet(selectedObject()))state.selection=null;
 update();save();
},'reset-layers');
layerControls.append(resetLayers);layerBox.append(layerTitleRow,layerControls);layerTitle.replaceWith(layerBox);
function updateLayerSummary(){
 const count=[...layerControls.querySelectorAll('input')].filter(c=>c.checked&&!c.closest('label').hidden).length;
 layerCount.textContent=!state.floor?'Нужен этаж':cleanView?'Скрыты':count?'Вкл. '+count:'Выкл.';
 layerCount.title=!state.floor?'Выберите один этаж':cleanView?'В меню «Вид» включён режим «Без надписей»':'Включено слоёв — '+count;
 resetLayers.disabled=!state.floor;
}
function guide(){
 suggestions.hidden=true;
 if(document.activeElement===query)query.blur();
 const dlg=toolDialog('Как пользоваться картой');dlg.classList.add('map-guide');
 const steps=dom('ol',null,'help-steps');
 const admin=!hosted||hosted.role==='admin';
 const links=dom('div',null,'review-actions guide-actions');
 const link=(key,title,run,style)=>{
  const b=action(title,run,style);b.prepend(symbol(key));links.append(b);
 };
 link('search','Найти на карте',()=>{dlg.close();compact();query.focus();query.select();showSearch()},'primary-action');
 if(!editing)link('route',routing?'К маршруту':'Построить маршрут',()=>{
   dlg.close();compact();if(!routing)routeToggle.click();
   if(pickingStart&&!routeLift.hidden)routeLift.focus();else routeToggle.focus();
 },'quick-route');
 else link('people','Сотрудники и места',()=>{dlg.close();peopleList()},'quick-people');
 if(admin)link('in','Добавить место',()=>{
  const ready=()=>{dlg.close();compact();newWorkplace()};
  if(editing)ready();else editFromDialog(dlg,ready);
 },'quick-add');
 link('review','Сверка с чертежом',()=>{dlg.close();openDrawingCheck()},'quick-compare');
 if(!admin)link('people','Сотрудники и места',()=>{dlg.close();peopleList()},'quick-people');
 for(const [name,text] of [
  ['Найти кабинет, сотрудника или устройство','В строке поиска введите номер кабинета, фамилию, имя ПК или номер порта. Стрелками выберите результат и нажмите Enter. Поиск работает на всех этажах. В 313 и 323 есть по две зоны, смотрите ориентир рядом с номером.'],
  ['Карта и управление','Нажмите на подпись или объект, чтобы открыть карточку. Двойной щелчок приближает объект. Масштаб меняют колесо мыши и кнопки + и −. Нажмите «Вид», чтобы повернуть карту или скрыть подписи. Esc закрывает активную панель. Быстрый поиск открывается по Ctrl+K или ⌘K.'],
  ['Маршрут и прогулка','В карточке кабинета выберите «От лифта» или «Отсюда». Чтобы задать обе точки, откройте «Маршрут» на карте. Переход на другой этаж показывается по частям. В меню «Ещё» есть «Прогулка». Оба режима в бета-тестировании.'],
  ['Сверка с чертежом','В «Проверке данных» выберите помещение, дверь или розетку. Снять наложение можно галочкой, рассмотреть соседние комнаты — кнопкой «Показать вокруг». Снимок остаётся на устройстве.'],
  ['Обход кабинета','В «Проверке данных» откройте рабочие места и принтеры. Результаты видны в слое «Обход кабинетов». Для спорных мест на плане выберите «Проверить на месте по чертежам».'],
  ['Техника и сеть','Откройте карточку места. На вкладке «Сеть» проверьте, куда идёт кабель от розетки — прямо к ПК или через телефон. «Назад» вернёт к выборке.'],
  ...(admin?[
   ['Новое место','Нажмите «Редактировать» → «+ Рабочее место» и выберите этаж, кабинет и комплект. В режиме «Расстановка» можно переместить или удалить выбранный стол.'],
   ['Переезд','В режиме «Данные» откройте место и нажмите «Переселить сотрудника». Выберите свободный стол или обмен местами. Укажите, какую технику взять с собой.'],
   ['Сохранение и отмена','Ctrl+Z отменяет последнее изменение. Примените правки в открытом окне и нажмите «Сохранить» или Ctrl+S. Справочник сотрудников публикуется отдельно.'],
   ['Что увидят сотрудники','В режиме «Данные» откройте «Ещё» → «Справочник сотрудников». Выберите имена, добавочные номера и общие принтеры. Сохраните изменения. Снова откройте справочник для предпросмотра и публикации. В локальном файле доступен только предпросмотр.']
  ]:[['Просмотр','Передайте исправления администратору карты.']])
 ]){
  const line=dom('li'),topic=dom('details');
  topic.append(dom('summary',name),dom('p',text));line.append(topic);steps.append(line);
 }
 dlg.append(links,dom('h4','Частые вопросы'),steps);
 if(admin&&!editing){
  const view=action(hosted?'Проверить справочник сотрудников':'Открыть вид сотрудника',()=>{
   if(hosted){dlg.close();staffDialog();return}
   try{offlineDirectory(staffPlans())}
   catch(e){
    let error=dlg.querySelector('.link-error');
    if(!error){error=dom('p',null,'link-error');error.setAttribute('role','alert');dlg.append(error)}
    error.textContent=e.message;
   }
  },'guide-preview');
  view.prepend(symbol('user'));dlg.append(view);
 }
}
