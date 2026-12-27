// QR Model 2, version 5-L, byte mode, mask 0. Single RS block (108 + 26).
// Encode locally so room and inventory identifiers never go to an external QR service.
function qrMatrix(value){
 const bytes=new TextEncoder().encode(value);
 if(bytes.length>106)return null;
 const bits=[];
 const write=(n,w)=>{for(let i=w-1;i>=0;i--)bits.push(n>>i&1)};
 write(4,4);write(bytes.length,8);for(const b of bytes)write(b,8);write(0,4);
 for(let i=0;bits.length<864;i++)write(i%2?17:236,8);
 function mul(a,b){let v=0;while(b){if(b&1)v^=a;b>>=1;a=(a<<1)^(a&128?285:0)}return v}
 let gen=[1],alpha=1;
 for(let i=0;i<26;i++){
  const g=[...gen,0];gen.forEach((v,j)=>g[j+1]^=mul(v,alpha));gen=g;alpha=mul(alpha,2);
 }
 const ecc=Array(26).fill(0);
 for(let i=0;i<864;i+=8){
  const k=parseInt(bits.slice(i,i+8).join(''),2)^ecc.shift();ecc.push(0);
  for(let j=0;j<26;j++)ecc[j]^=mul(gen[j+1],k);
 }
 ecc.forEach(b=>write(b,8));
 const n=37,m=Array.from({length:n},()=>Array(n).fill(null));
 function square(x,y,r){
  for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){
   const d=Math.max(Math.abs(i),Math.abs(j));
   if(m[y+j]&&x+i>=0&&x+i<n)m[y+j][x+i]=r===4?d!==4&&d!==2:d!==1;
  }
 }
 for(let i=0;i<n;i++)m[6][i]=m[i][6]=i%2===0;
 square(3,3,4);square(n-4,3,4);square(3,n-4,4);square(30,30,2);
 for(let i=0;i<15;i++){
  const b=!!(0x77c4>>i&1);
  if(i<8){m[i<6?i:i+1][8]=b;m[8][n-1-i]=b}
  else{m[8][i===8?7:14-i]=b;m[n-15+i][8]=b}
 }
 m[n-8][8]=true;
 let k=0,up=true;
 for(let x=n-1;x>0;x-=2){
  if(x===6)x--;
  for(let i=0;i<n;i++)for(const col of [x,x-1]){
   const y=up?n-1-i:i;
   if(m[y][col]===null)m[y][col]=!!((bits[k++]||0)^((y+col)%2===0));
  }
  up=!up;
 }
 return m;
}
function showCode(kind,id){
 const title=kind==='room'?'QR-код помещения':kind==='seat'?'QR-код рабочего места':'QR-код устройства';
 const url=hosted.origin+'/#'+kind+'='+encodeURIComponent(id),dlg=toolDialog(title),m=qrMatrix(url);
 if(m){
  const c=dom('canvas');c.width=c.height=450;c.style.cssText='display:block;width:min(100%,320px);height:auto;margin:12px auto;position:static';
  const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,450,450);g.fillStyle='black';
  m.forEach((row,y)=>row.forEach((v,x)=>{if(v)g.fillRect(40+x*10,40+y*10,10,10)}));
  const img=dom('img');img.src=c.toDataURL();img.alt='QR-код объекта';img.style.cssText=c.style.cssText;dlg.append(img);
 }else dlg.append(dom('p','Для этой длинной ссылки доступно копирование.'));
 const link=dom('input');link.readOnly=true;link.value=url;link.onclick=()=>link.select();field(dlg,'Ссылка откроется после входа',link);
 dlg.append(copyButton(url,'ссылку'));
 dlg.append(dom('p','Перед печатью сохраните изменения и проверьте метку. Изображение можно сохранить через контекстное меню.'));
}
// The generated sign contains no information except the public address and floor.
function liftSign(n){
 const url=hosted.origin+'/#lift='+n,matrix=qrMatrix(url);
 if(!matrix)return {url};
 const canvas=dom('canvas');canvas.width=1080;canvas.height=1528;
 const g=canvas.getContext('2d');
 g.fillStyle='#fff';g.fillRect(0,0,1080,1528);
 g.fillStyle='#e9f2ff';g.fillRect(0,0,1080,308);
 g.fillStyle='#1454af';g.fillRect(0,0,1080,16);
 const logo=el('.brand-logo');
 if(logo.complete&&logo.naturalWidth)g.drawImage(logo,77,64,69,73);
 function line(text,x,y,size,weight,color='#142e4e',width=960){
  g.font=weight+' '+size+'px "Segoe UI", Arial, sans-serif';g.fillStyle=color;
  g.fillText(text,x,y,width);
 }
 line('Энергострой',170,118,52,700);
 line('Атлас офиса',76,247,83,700);
 g.textAlign='right';line(n+' этаж',1004,243,76,700,'#1353af',330);
 g.textAlign='center';line('Вы у лифта',540,415,64,700);
 g.fillStyle='#000';
 const cell=20,x0=(canvas.width-matrix.length*cell)/2,y0=512;
 matrix.forEach((row,y)=>row.forEach((v,x)=>{if(v)g.fillRect(x0+x*cell,y0+y*cell,cell,cell)}));
 line('Наведите камеру на QR-код',540,1400,55,700);
 line('Войдите в атлас и выберите кабинет.',540,1472,46,400,'#395574');
 return {url,canvas};
}
function suggestLift(n){
 askAtlas('Подтвердите этаж и выберите в поиске кабинет, рабочее место или принтер.',()=>{
  changeFloor(n);routeToggle.click();routeLift.click();query.focus();showSearch();
 },{title:'Вы у лифта на '+n+'-м этаже?',confirm:'Да, к поиску',cancel:'Пропустить'});
}
function liftPosters(levels){
 if(hosted?.role!=='admin'||!levels.length)return;
 const dlg=toolDialog('QR-коды для лифтов'),body=dom('div',null,'sign-body');
 dlg.classList.add('lift-poster');
 const preview=dom('img'),details=dom('div'),select=dom('select'),link=dom('input'),note=dom('p');
 link.readOnly=true;link.onclick=()=>link.select();note.setAttribute('role','status');
 for(const n of levels)select.add(new Option(n+' этаж',n));
 if(levels.includes(state.floor))select.value=String(state.floor);
 details.append(dom('p','Сотрудник сканирует код, входит в атлас и подтверждает этаж. Останется выбрать, куда идти.'));
 field(details,'Около какого лифта разместить табличку?',select);
 const save=action('Скачать табличку PNG',async()=>{
  if(!sign.canvas||save.disabled)return;
  const floor=Number(select.value);
  select.disabled=save.disabled=true;note.textContent='Готовим табличку…';
  try{
   const image=await new Promise(resolve=>sign.canvas.toBlob(resolve,'image/png'));
   if(!image)throw Error('Не удалось создать изображение.');
   if(!dlg.open)return;
   await hostRequest('atlas-export',{kind:'lift',floor,image});
   note.textContent='Скачивание началось. Перед печатью проверьте QR-код и этаж.';
  }catch{note.textContent='Не удалось скачать табличку. Её можно сохранить через меню изображения.'}
  finally{select.disabled=save.disabled=false}
 },'primary-action save-sign');
 save.prepend(symbol('download'));details.append(save,note);
 field(details,'Ссылка для проверки',link);const copy=dom('div');details.append(copy);
 body.append(preview,details);dlg.append(body);
 let sign;
 function refresh(){
  const n=Number(select.value);
  if(!levels.includes(n))return;
  sign=liftSign(n);link.value=sign.url;copy.replaceChildren(copyButton(sign.url,'ссылку'));
  save.disabled=preview.hidden=!sign.canvas;
  note.textContent=sign.canvas?'Перед печатью проверьте QR-код с телефона.':'Ссылка слишком длинная для QR-кода. Скопируйте её вручную.';
  if(sign.canvas){preview.alt='Табличка с QR-кодом для лифта · '+n+' этаж';preview.src=sign.canvas.toDataURL('image/png')}
 }
 select.onchange=refresh;refresh();select.focus({preventScroll:true});
}
// Keep only navigation in memory. Browser history never contains names, searches or layout data.
const visits=[],visitKey=Math.random().toString(36),lastLists={};
let visitIndex=0,restoringVisit=false,nextList=null;
const returnButton=action('← Назад',goBack,'nav-back');
nav.insertBefore(returnButton,floorButtons);
function captureVisit(){
 return {tab:{...seatView},camera:{...state},unit:selectedUnit,port:selectedJack,pc:foundPC,room:activeRoom,filter:filter.value,query:query.value,scroll:el('.inspector').scrollTop,list:nextList,
  folded:root.classList.contains('folded'),cleanView};
}
function rememberVisit(){
 if(restoringVisit||deskVisit||routing)return;
 visits[visitIndex]=captureVisit();nextList=null;
 visits.length=++visitIndex;
 try{history.pushState({atlas:visitKey,index:visitIndex},'')}catch{}
}
function restoreVisit(index){
 const v=visits[index];if(!v)return;
  if(routing)routeMode(false);
 visits[visitIndex]=captureVisit();visitIndex=index;restoringVisit=true;
 try{
  root.querySelectorAll('dialog.atlas-tools[open]').forEach(d=>d.close());
  cancelPlacement();transitionScene();leaveDesk(false);Object.assign(state,v.camera);
  if(cleanView!==v.cleanView)cleanButton.click();
  if(!siteById.has(state.selection)||removedOutlets.has(state.selection))state.selection=null;
  activeRoom=v.room;foundPC=v.pc;selectedJack=v.port;filter.value=v.filter;query.value=v.query;clearSearch.hidden=!v.query;suggestions.hidden=true;
  root.classList.toggle('folded',v.folded);reopen.hidden=!v.folded;
  update();selectedUnit=v.unit;seatView=v.tab;renderInspector();listRooms();
  el('.inspector').scrollTop=v.scroll;
  if(v.list)(v.list.kind==='registry'?registry:v.list.kind==='people'?peopleList:networkList)(v.list);
 }finally{restoringVisit=false}
}
function goBack(){
 if(!visitIndex)return;
 if(history.state?.atlas===visitKey&&history.state.index===visitIndex)history.back();
 else restoreVisit(visitIndex-1);
}
try{history.replaceState({atlas:visitKey,index:0},'')}catch{}
window.addEventListener('popstate',e=>{if(e.state?.atlas===visitKey)restoreVisit(e.state.index)});
function listJump(dlg,kind,controls,list,b,open){
 nextList={kind,values:controls.map(c=>c.value),outer:dlg.scrollTop,expanded:[...dlg.querySelectorAll('details')].map(x=>x.open),scroll:(list.closest('.table-scroll')||list).scrollTop,index:[...list.children].indexOf(b.closest('tr')||b)};
 dlg.close();open();nextList=null;
}
function restoreList(saved,controls,list,refresh){
 if(saved?.values)saved.values.forEach((v,i)=>{if(controls[i])controls[i].value=v});
 refresh();
 const dlg=list.closest('dialog'),row=list.children[saved?.index];
 if(saved?.expanded)dlg.querySelectorAll('details').forEach((x,i)=>x.open=!!saved.expanded[i]);
 (row?.querySelector('button')||row||controls[0]).focus({preventScroll:true});
 (list.closest('.table-scroll')||list).scrollTop=saved?.scroll||0;
 dlg.scrollTop=saved?.outer||0;
}
function copyButton(value,label){
 const b=action('Копировать',async()=>{
  try{await navigator.clipboard.writeText(value);b.textContent='Скопировано';setTimeout(()=>b.textContent='Копировать',1500)}
  catch{
   const input=dom('input');input.readOnly=true;input.value=value;input.setAttribute('aria-label',label);
   b.after(input);input.focus();input.select();
   let done=false;try{done=document.execCommand('copy')}catch{}
   if(done){input.remove();b.textContent='Скопировано';setTimeout(()=>b.textContent='Копировать',1500)}
   else{b.textContent='Нажмите Ctrl+C';input.onblur=()=>{input.remove();b.textContent='Копировать'}}
  }
 },'copy-value');b.title='Копировать '+label;b.setAttribute('aria-label',b.title);return b;
}
// The map and register resolve complete numbers before trying a text search.
// A recognised but missing number must not point at a sibling or a VLAN.
function exactNetworkQuery(value){
 const q=normalizeSearch(value);if(!q)return null;
 const code=drawingKey(q),vlan=q.match(/(?:^| )vlan (\S+)$/);
 const path=vlan?q.slice(0,vlan.index):q;
 const lines=new Set(),ports=new Set(),blocks=new Set();
 let requested=!!vlan&&!path,known=false;
 function pair(name,pin){
  name=normalizeSearch(name);
  if(!name||!path.startsWith(name))return false;
  if(path===name&&vlan){requested=true;return true}
  const part=path.slice(name.length).match(/^(?: ?\/ ?| порт | )(.+)$/);
  if(!part)return false;
  const same=part[1]===normalizeSearch(pin);
  if(same||/^\S*\d\S*$/.test(part[1]))requested=true;
  return same;
 }
 for(const id of outletOrigins.keys()){
  const o=siteById.get(id);
  if(o.planPorts?.some(p=>exactOutletPort(o,p,q)))known=true;
  if([o.drawingLabel,o.planTag].some(tag=>tag&&drawingKey(tag)===code))blocks.add(o);
  for(const p of o.ports){
   const line=!path||pair(p.switchName,p.switchPort)||pair(p.panel,p.patch);
   if(removedOutlets.has(id))continue;
   if(line&&(!vlan||normalizeSearch(p.vlan)===vlan[1]))lines.add(p);
   if(exactOutletPort(o,p,q))ports.add(p);
  }
 }
 if(requested)return {ports:lines,line:true};
 if(known||ports.size)return {ports};
 return blocks.size?{blocks}:null;
}
function switchConflict(p){
 const key=normalizeSearch;
 if(!key(p.switchName)||!key(p.switchPort))return false;
 for(const id of outletOrigins.keys())if(!removedOutlets.has(id)&&siteById.get(id).ports.some(q=>q!==p&&key(q.switchName)===key(p.switchName)&&key(q.switchPort)===key(p.switchPort)))return true;
 return false;
}
function networkSummary(panel,s){
 const links=linksTo(s);
 if(editing&&s.kind==='seat'&&!isStand(s)&&s.profile.devices.length){
  const box=detailsBox(panel,'Подключить устройство к розетке');
  box.append(dom('small','Кабель идёт в телефон? Выберите его, затем укажите ПК на выходе PC. При прямом подключении выберите сам компьютер.'));
  const picker=dom('select'),body=dom('div',null,'link-form');
  picker.add(new Option('Выберите устройство',''));
  for(const d of s.profile.devices)picker.add(new Option(unitText(s,diskUnit(d)),diskUnit(d)));
  field(box,'Устройство на этом месте',picker);box.append(body);
  picker.onchange=()=>{body.replaceChildren();if(picker.value)connectionForm(body,{seat:s,unit:picker.value})};
  const first=s.profile.devices.find(d=>d.type==='phone')||s.profile.devices.find(isComputer);
  if(first){picker.value=diskUnit(first);picker.onchange()}
 }
 if(!links.length){panel.append(dom('p','Привязок к розеткам пока нет. Фактическое подключение нужно проверить на месте.'));return}
 const box=detailsBox(panel,'Сеть и розетки · '+links.length,true);
 for(const {o,p} of links){
  const line=[p.switchName,p.switchPort,p.vlan&&'VLAN '+p.vlan,p.panel,p.patch,objectTitle(o),p.label,connectionPath(s,p.to)].filter(Boolean).join(' → ');
  box.append(action(line,()=>goToPort(o,p.id)),copyButton(line,'цепочку подключения'),dom('small',p.verified?'Проверка · '+p.verified:'Нет даты проверки'));
  if(editing){phonePatch(box,s,p);box.append(disconnectButton(p))}
  if(p.switchPort)box.append(copyButton(p.switchPort,'порт'));
  if(switchConflict(p))box.append(dom('p','Проверьте повторное назначение порта коммутатора.'));
  else if(p.kind==='Сеть'&&(!p.switchName||!p.switchPort))box.append(dom('small','Коммутатор или порт не указан.'));
 }
}
canvas.ondblclick=e=>{
 if(performance.now()-lastRoomFocus<480||routing||placingPrinter||e.button!==0)return;
 const o=nearest(...local(e))?.o;
 if(o)choose(o,true);
};
