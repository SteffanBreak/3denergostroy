const catalog={
  monitor:{name:'Монитор',w:.54,h:.18,u:.03,v:-.14},
  keyboard:{name:'Клавиатура',w:.43,h:.15,u:.02,v:.13},
  mouse:{name:'Мышь',w:.07,h:.10,u:.35,v:.14},
  phone:{name:'Стационарный телефон',w:.20,h:.17,u:-.47,v:-.04},
  mobile:{name:'Мобильный телефон',w:.078,h:.155,u:.46,v:.13},
  laptop:{name:'Ноутбук',w:.36,h:.25,u:-.26,v:.05},
  printer:{name:'Принтер',w:.40,h:.35,u:.43,v:-.12},
  headphones:{name:'Наушники',w:.23,h:.16,u:-.46,v:.16},
  tower:{name:'Системный блок',w:.27,h:.44,u:-.49,v:-.02,under:true,top:.59},
  ups:{name:'ИБП (бесперебойник)',w:.16,h:.34,u:.47,v:0,under:true,top:.295}
};
const standardDesk={width:1.20,depth:.65,height:.77};
const surveyedDesk={...standardDesk,width:1.48,depth:.74};
const surfaceOf=type=>catalog[type].under?'under':'equipment';
function dimensions(obj={}){
  const result={};
  for(const key of Object.keys(standardDesk)){
    const n=obj[key];result[key]=Number.isFinite(n)&&n>=.25?n:standardDesk[key];
  }
  return result;
}
function deviceFits(d,desk){
  const [w,h]=footprint(d);
  return w<=desk.width&&h<=desk.depth&&(!catalog[d.type].under||catalog[d.type].top<=desk.height-.05);
}
function tableOutline(x,y,angle,desk){
  return corners(x,y,angle,-desk.width/2,-desk.depth/2,desk.width/2,desk.depth/2);
}
function deskExtension(desk){
  if(!['left','right'].includes(desk.extension))return null;
  const w=Math.min(desk.width*.32,Math.max(0,desk.width/2-.28));
  if(w<.12)return null;
  const d=desk.depth*.70;
  return {u:(desk.extension==='left'?-1:1)*(desk.width-w)/2,v:(desk.depth+d)/2,w,d};
}
function extensionOutline(x,y,angle,desk){
  const e=deskExtension(desk);
  return e?corners(x,y,angle,e.u-e.w/2,e.v-e.d/2,e.u+e.w/2,e.v+e.d/2):null;
}
// Keep these chairs clear of surrounds and nearby desks at their original positions.
const chairOffsets=new Map([['302-Ф05',[.38,-.10]],['311-Ф02',[-.15,0]],['500-Ф12',[-.27,0]],['513-02',[0,-.04]]]);
function chairShift(x,y,angle,desk,stationId){
  for(const [id,shift] of chairOffsets){
    const base=originalSeats.get(id);
    if(base&&x===base.x&&y===base.y&&angle===base.angle&&
      (stationId?stationId===id:siteById.get(id)?.profile===desk))return shift;
  }
  return [0,0];
}
function chairOutline(x,y,angle,desk,stationId){
  const [u,v]=chairShift(x,y,angle,desk,stationId),edge=desk.depth/2+v;
  return corners(x,y,angle,u-.27,edge+.11,u+.27,edge+.61);
}
const recordKeys=['moves','publicTitle','publicPhone','name','serial','asset','number','notes','ip','printerKind','uid','mac','life','battery','power','diagonal','owner','service','ticket'];
let checks={},pendingLayout=null,dirty=false,originalDraft=null;
const netKeys=['panel','patch','switchName','switchPort','vlan','condition','verified','availability'];
const netLabels=['Патч-панель','Порт панели','Коммутатор','Порт коммутатора','VLAN','Состояние порта','Дата проверки','Занятость без привязки'];
function inventoryRecord(source={}){
  return Object.fromEntries([...recordKeys,...['checkedOn','checkedBy','employeeCode'].filter(k=>source[k])].map(k=>[k,typeof source[k]==='string'?source[k]:'']));
}
function device(type,id){
  const {u,v}=catalog[type];
  return {...inventoryRecord(),...(type==='printer'?{model:'',cartridges:''}:{}),type,id,u,v,turn:0};
}
function profileFor(id,template='legacy'){
  if(photoSeats.has(id))return surveyedProfile(photoSeats.get(id));
  const i=survey.seats.findIndex(s=>s.id===id);
  const types=template==='empty'?[]:['monitor','keyboard','mouse'];
  if(template==='ready'||(template==='legacy'&&i>=0&&i<=2))types.push('phone');
  if(template==='ready'||template==='legacy'&&[2,3,-1].includes(i))types.push('tower');
  const size=template==='legacy'?surveyedDesk:standardDesk;
  return {...inventoryRecord(),...size,chair:template!=='empty',finish:originalSeats.get(id)?.finish||'pale',
    devices:types.map((type,j)=>{const d=device(type,j+1);moveDevice(d,d.u,d.v,size);return d})};
}
function footprint(d){
  const def=catalog[d.type];return d.turn%180?[def.h,def.w]:[def.w,def.h];
}
function moveDevice(d,u,v,desk){
  const [w,h]=footprint(d);
  d.u=round(clamp(u,(w-desk.width)/2,(desk.width-w)/2));d.v=round(clamp(v,(h-desk.depth)/2,(desk.depth-h)/2));
}
function readProfile(obj,base){
  if(!obj||!Array.isArray(obj.devices))return null;
  const devices=[],used=new Set(),desk=dimensions({...surveyedDesk,...base,...obj});
  for(const item of obj.devices){
    if(!item||!Object.hasOwn(catalog,item.type)||!Number.isSafeInteger(item.id)||item.id<1||used.has(item.id))return null;
    if(![item.u,item.v,item.turn].every(Number.isFinite))return null;
    const d={...inventoryRecord(item),type:item.type,id:item.id,turn:((Math.round(item.turn/90)%4+4)%4)*90};
    if(d.type==='printer'){
      for(const key of ['model','cartridges'])d[key]=typeof item[key]==='string'?item[key]:'';
      if(item.survey)d.survey=readSurvey(item.survey);
    }
    moveDevice(d,item.u,item.v,desk);used.add(d.id);devices.push(d);
  }
  const extension=obj.extension??base?.extension;
  return {...inventoryRecord(obj),...(obj.survey?{survey:readSurvey(obj.survey)}:{}),phoneIp:typeof obj.phoneIp==='string'?obj.phoneIp:'',computerNumber:typeof obj.computerNumber==='string'?obj.computerNumber:'',extensionNumber:typeof obj.extensionNumber==='string'?obj.extensionNumber:'',employee:typeof obj.employee==='string'?obj.employee:'',...desk,chair:obj.chair===true,finish:['oak','walnut'].includes(obj.finish)?obj.finish:'pale',
    ...(['left','right'].includes(extension)?{extension}:{}),devices};
}
const outletUses=['Сеть','Электропитание','Сеть и питание','Телефония'];
const movableOutlet=o=>!!o&&['t','x','block'].includes(o.kind);
const outletOrigins=new Map(sites.filter(movableOutlet).map(o=>[o.id,[o.x,o.y,o.angle||0]]));
const portKinds=['Сеть','Электропитание','Телефония'];
const portKey=v=>v.trim().toLowerCase();
const diskUnit=d=>'d:'+d.id;
const adUnit=h=>'ad:'+h.toUpperCase();
function unitDevice(s,key){
  if(!s?.profile||!['seat','printer'].includes(s.kind))return null;
  if(key.startsWith('ad:')){
    const matches=s.profile.devices.filter(d=>['tower','laptop'].includes(d.type)&&d.number&&adUnit(d.number.trim())===key);
    return matches.length===1?matches[0]:null;
  }
  return s.profile.devices.find(d=>diskUnit(d)===key)||null;
}
function sameUnit(s,a,b){
  if(a===b)return true;
  const d=unitDevice(s,a);return !!d&&d===unitDevice(s,b);
}
function unitChoices(s){
  if(s.kind==='printer'&&!s.stand)return [{key:'printer',text:objectTitle(s)}];
  const result=s.profile.devices.map(d=>({key:diskUnit(d),text:unitText(s,diskUnit(d))}));
  if(isStand(s))return result;
  if(legacyComputer(s))result.unshift({key:'seat:pc',text:unitText(s,'seat:pc')+' (на уровне места)'});
  for(const h of hosts.filter(h=>h.seat===s.id)){
    const key=adUnit(h.name);
    if(!unitDevice(s,key))result.push({key,text:unitText(s,key)});
  }
  return result;
}
function unitText(s,key){
  if(key==='printer')return objectTitle(s);
  if(key==='seat:pc')return ['ПК',s.profile.computerNumber].filter(Boolean).join(' · ');
  const d=unitDevice(s,key);
  if(d){
    const hostName=['tower','laptop'].includes(d.type)?d.number:'';
    return [deviceTitle(s,d),hostName].filter(Boolean).join(' · ');
  }
  return 'ПК · '+key.slice(3);
}
function loadPorts(o,rows){
  const ports=[],ids=new Set(),names=new Set();
  for(const row of Array.isArray(rows)?rows:[]){
    if(!row||!Number.isSafeInteger(row.id)||row.id<1||ids.has(row.id)||typeof row.label!=='string'||!row.label.trim())continue;
    const label=row.label.trim(),kind=portKinds.includes(row.kind)?row.kind:'',name=kind+'/'+portKey(label);
    if(names.has(name))continue;
    const port={id:row.id,label,kind,to:null},target=row.to;
    for(const k of netKeys)if(typeof row[k]==='string'&&row[k])port[k]=row[k];
    if(target&&typeof target.unit==='string'){
      const s=siteById.get(target.seat);
      const device=unitDevice(s,target.unit);
      if((s?.kind==='printer'&&(s.stand?!!device:target.unit==='printer'))||s?.kind==='seat'&&(device||target.unit==='seat:pc'||/^ad:[^\s]{1,255}$/i.test(target.unit))){
        port.to={seat:s.id,unit:device?diskUnit(device):target.unit,jack:typeof target.jack==='string'?target.jack:''};
        if(kind==='Сеть'&&device?.type==='phone'&&typeof target.pc==='string'&&['tower','laptop'].includes(unitDevice(s,target.pc)?.type))port.to.pc=target.pc;
      }
    }
    ids.add(port.id);names.add(name);ports.push(port);
  }
  o.ports=ports;
}
function linksTo(s,unit){
  const links=[];
  for(const id of outletOrigins.keys()){
    if(removedOutlets.has(id))continue;
    const o=siteById.get(id);
    for(const p of o.ports)if(p.to?.seat===s.id&&(!unit||sameUnit(s,p.to.unit,unit)||p.to.pc&&sameUnit(s,p.to.pc,unit)))links.push({o,p});
  }
  return links;
}
function freeLinks(s,unit){for(const {p} of linksTo(s,unit)){if(unit&&p.to.pc&&sameUnit(s,p.to.pc,unit))delete p.to.pc;else p.to=null}}
function connectionPath(s,t){return unitText(s,t.unit)+(t.pc?' → ПК-порт телефона → '+unitText(s,t.pc):'')}
function phonePatch(parent,s,p){
 if(!editing||p.kind!=='Сеть'||unitDevice(s,p.to?.unit||'')?.type!=='phone')return;
 const select=linkSelect(parent,'Выход PC телефона','phone-pc');
 select.add(new Option('Без подключения к ПК',''));
 for(const d of s.profile.devices.filter(d=>['tower','laptop'].includes(d.type))){
   const key=diskUnit(d),opt=new Option(deviceTitle(s,d)+(d.number?' · '+d.number:''),key);
   opt.disabled=linksTo(s,key).some(l=>l.p!==p&&l.p.kind==='Сеть');select.add(opt);
 }
 select.value=p.to.pc||'';
 select.onchange=()=>{if(select.value)p.to.pc=select.value;else delete p.to.pc;linkChanged('Соединение с ПК обновлено.')};
}
function portText(p){return [p.label,p.kind].filter(Boolean).join(' · ')}
function portError(o,label,kind,except){
  if(!label.trim())return 'Введите маркировку порта, например LAN-1.';
  if(o.ports.some(p=>p!==except&&p.kind===kind&&portKey(p.label)===portKey(label)))return 'На этой розетке уже есть такой порт.';
  return '';
}
function createPort(o,label,kind){
  const p={id:Math.max(0,...o.ports.map(p=>p.id))+1,label:label.trim(),kind,to:null};
  o.ports.push(p);return p;
}
const mountNames={wall:'Стена',ceiling:'Потолок',unknown:'Монтаж не указан'};
function mountKind(o){return o.mount||(o.kind==='block'?'wall':'unknown')}
function mountHeight(o){
  if(Number.isFinite(o.height))return o.height;
  if(mountKind(o)==='ceiling')return 2.7;
  if(o.kind==='block')return .29;
  return mountKind(o)==='wall'?.72:0;
}
function mountDescription(o){
  const kind=mountKind(o);
  return mountNames[kind]+(kind==='unknown'?'':' · '+(Number.isFinite(o.height)?'':'≈ ')+Math.round(mountHeight(o)*100)+' см');
}
function mountFields(panel,o){
  if(!editing){panel.append(dom('p',mountDescription(o),'panelnote'));return}
  const select=dom('select'),height=dom('input');
  for(const [key,name] of Object.entries(mountNames))select.add(new Option(name,key));
  select.value=mountKind(o);field(panel,'Место установки',select);
  height.type='number';height.min='0';height.max='1000';height.step='1';
  const label=field(panel,'Высота от пола, см',height);
  function sync(){
    label.hidden=mountKind(o)==='unknown';
    height.value=Number.isFinite(o.height)?String(Math.round(o.height*100)):'';
    height.placeholder='≈ '+Math.round(mountHeight(o)*100);
  }
  select.onchange=()=>{o.mount=select.value;o.height=null;sync();draw()};
  height.onchange=()=>{
    if(!height.validity.valid){sync();status('Укажите высоту от 0 до 1000 см.');return}
    o.height=height.value===''?null:height.valueAsNumber/100;sync();draw();
  };
  sync();
}
function paintOutlet(cam,o,active,labels,portLabel=''){
  const plan=state.mode==='plan',kind=mountKind(o);
  const [x,y]=cam.p(o.x,o.y,plan?0:mountHeight(o)),base=cam.p(o.x,o.y,0);
  if(!active&&(x<-10||y<-10||x>canvas.clientWidth+10||y>canvas.clientHeight+10))return;
  const color=kind==='ceiling'?'#7738c8':kind==='wall'?'#00786e':'#52657d';
  const size=active?8:clamp(cam.k*.12,4,7);
  ctx.save();
  if(!plan&&Math.abs(base[1]-y)>4){
    ctx.setLineDash([3,3]);stroke(base,[x,y],color,1.4);ctx.setLineDash([]);
    ctx.beginPath();ctx.arc(...base,2.6,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  }
  ctx.beginPath();
  if(kind==='ceiling')ctx.arc(x,y,size,0,Math.PI*2);
  else if(kind==='wall')ctx.roundRect(x-size,y-size*.8,size*2,size*1.6,2);
  else{ctx.moveTo(x,y-size);ctx.lineTo(x+size,y);ctx.lineTo(x,y+size);ctx.lineTo(x-size,y);ctx.closePath()}
  ctx.fillStyle=color;ctx.fill();ctx.lineWidth=1.5;ctx.strokeStyle='#fff';ctx.stroke();
  ctx.fillStyle='#fff';
  // An X on the drawing and an unassigned mark are not two network jacks.
  if(o.kind==='x'||o.label==='Заглушка'){
    const a=size*.4;
    stroke([x-a,y-a],[x+a,y+a],'#fff',1.3);
    if(o.kind==='x')stroke([x+a,y-a],[x-a,y+a],'#fff',1.3);
  }else if(o.symbol==='wifi'){
    ctx.beginPath();ctx.arc(x,y+size*.23,size*.48,-2.42,-.72);
    ctx.lineWidth=1.2;ctx.strokeStyle='#fff';ctx.stroke();
    ctx.beginPath();ctx.arc(x,y+size*.23,1,0,Math.PI*2);ctx.fill();
  }else if(o.ports.length){
    for(const dx of o.ports.length===1?[0]:[-.32,.32]){
      ctx.beginPath();ctx.arc(x+dx*size,y,Math.max(1,size*.16),0,Math.PI*2);ctx.fill();
    }
  }
  if(active){
    ctx.beginPath();ctx.arc(x,y,size+3,0,Math.PI*2);
    ctx.strokeStyle='#12253a';ctx.lineWidth=4;ctx.stroke();
    ctx.strokeStyle=glowInput.value;ctx.lineWidth=2;ctx.stroke();
  }
  hits.push({o,x,y,w:size*2+2,h:size*2+2,marker:size});
  const name=customName(o)||o.drawingLabel||(o.symbol==='wifi'?'Wi-Fi '+o.planTag:o.planTag)||o.label||(o.kind==='block'?o.id:'');
  if(active||name&&x>=0&&x<canvas.clientWidth&&y>=0&&y<canvas.clientHeight&&
     !state.quietPorts&&(state.zoom>=1.8||state.mode==='survey'||state.mode==='room')){
    ctx.font='600 12px "Segoe UI",Arial';
    const text=mapName([portLabel,name||objectCode(o),active&&mountDescription(o)].filter(Boolean).join(' · '),Math.max(80,Math.min(310,canvas.clientWidth-24)));
    labels.push({o,x,y,size,text,active,short:portLabel||name||objectCode(o)});
  }
  ctx.restore();
}
function paintOutlets(cam){
  const selected=selectedObject(),connected=new Map(),labels=sceneLabels;
  if(state.connections&&(selected?.kind==='seat'||selected?.kind==='printer')&&selected.floor===state.floor){
    for(const {o,p} of linksTo(selected)){
      if(o.floor!==state.floor||removedOutlets.has(o.id))continue;
      if(!connected.has(o))connected.set(o,[]);
      connected.get(o).push(p.label);
    }
  }
  if(state.marks){
    for(const id of outletOrigins.keys()){
      const o=siteById.get(id);
      if(removedOutlets.has(id)||o.floor!==state.floor||connected.has(o)||selected===o)continue;
      if(state.mode==='survey'&&zoneFor(o)?.key!==state.zone)continue;
      if(state.mode==='room'&&!belongsToSurvey(o))continue;
      paintOutlet(cam,o,false,labels);
    }
    if(movableOutlet(selected)&&selected.floor===state.floor)paintOutlet(cam,selected,true,labels);
  }
  if(!connected.size)return;
  const plan=state.mode==='plan';
  const start=cam.p(selected.x,selected.y,plan?0:(selected.profile?.height??.9)+.03);
  ctx.save();ctx.lineCap='round';
  for(const o of connected.keys()){
    const end=cam.p(o.x,o.y,plan?0:mountHeight(o));
    stroke(start,end,'#102438',5);stroke(start,end,glowInput.value,3);reserveLine(start,end);
  }
  ctx.beginPath();ctx.arc(...start,5,0,Math.PI*2);ctx.fillStyle=glowInput.value;ctx.fill();
  ctx.lineWidth=2;ctx.strokeStyle='#102438';ctx.stroke();ctx.restore();
  for(const [o,ports] of connected)if(!removedOutlets.has(o.id))paintOutlet(cam,o,true,labels,ports.join(', '));
}
