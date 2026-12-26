// The editor fills blank optional fields on read. Only compare meaningful
// values, independent of property order, without changing saved JSON or history.
function canonical(value){
  if(Array.isArray(value))return value.map(canonical);
  if(!value||typeof value!=='object')return value;
  return Object.fromEntries(Object.keys(value).sort().filter(k=>value[k]!=='').map(k=>[k,canonical(value[k])]));
}
const same=(a,b)=>a===b||JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
function objects(l){
  const m=new Map();
  function put(id,key,value){
    if(!m.has(id))m.set(id,{});
    m.get(id)[key]=value;
  }
  for(const row of l.rows)put(row[1],'rows',row);
  for(const p of l.printers||[])put(p.id,'printers',p);
  for(const d of l.stock||[])put('stock:'+d.uid,'stock',d);
  for(const k of ['removed','removedFurniture','removedOutlets'])for(const id of l[k]||[])put(id,k,id);
  for(const k of ['profiles','outlets','ports','checks'])for(const [id,v] of Object.entries(l[k]||{}))put(id,k,v);
  return m;
}
export function changedObjects(before,after){
  const a=objects(before),b=objects(after);
  return [...new Set([...a.keys(),...b.keys()])].filter(id=>!same(a.get(id),b.get(id)));
}
function conflict(ids){
  const error=Error('Конфликт правок: '+ids.slice(0,6).join(', ')+'. Черновик сохранён в редакторе. Скачайте его в разделе «Версии» перед отменой.');
  error.conflicts=ids;
  throw error;
}
const normal=value=>String(value||'').trim().toLowerCase();
function occupant(item){
  const profile=item?.profiles;
  return normal(profile?.employeeCode)||normal(profile?.employee);
}
function deviceId(seat,d){return d.uid||'base/'+seat+'/'+d.id}

// Match the model's unitDevice resolution for legacy equipment aliases.
function deviceFor(profile,key){
  if(!profile?.devices)return;
  if(!key.startsWith('ad:'))return profile.devices.find(d=>'d:'+d.id===key);
  const matches=profile.devices.filter(d=>['tower','laptop'].includes(d.type)&&
    d.number&&'ad:'+d.number.trim().toUpperCase()===key);
  if(matches.length===1)return matches[0];
}

// A connection to d:1 must not silently follow a different device if the
// other editor replaced it, even when the desk-local number was reused.
function endpoint(record,seat,key){
  if(record?.removed)return 'removed';
  if(key==='printer')return record?.printers?.uid||record?.printers?.id;
  const profile=record?.profiles||record?.printers?.profile;
  const d=deviceFor(profile,key);
  return d?[deviceId(seat,d),d.type]:null;
}
function checkWiring(base,mine,other){
  for(const [outlet,item] of mine){
    if(!item.ports||same(item.ports,base.get(outlet)?.ports))continue;
    for(const {to} of item.ports){
      if(!to||same(base.get(to.seat),other.get(to.seat)))continue;
      const before=base.get(to.seat),after=other.get(to.seat);
      if(before?.rows&&!after)conflict([outlet,to.seat]);
      for(const key of [to.unit,to.pc].filter(Boolean)){
        if(!same(endpoint(before,to.seat,key),endpoint(after,to.seat,key)))conflict([outlet,to.seat]);
      }
    }
  }
}

// Validate the final assignment graph, including simple saves without a merge.
// Missing profiles may belong to default furniture in the separate base model.
function validateAssignments(layout){
  const assigned=new Map(),profiles=new Map(Object.entries(layout.profiles||{}));
  function claim(kind,id,place){
    if(!id)return;
    const key=JSON.stringify([kind,id]);
    if(assigned.has(key))conflict([kind+' · '+assigned.get(key)+' / '+place]);
    assigned.set(key,place);
  }
  for(const printer of layout.printers||[]){
    claim('Устройство',printer.uid,printer.id);
    if(printer.profile)profiles.set(printer.id,printer.profile);
  }
  for(const [seat,p] of profiles){
    claim('Место',p.uid,seat);
    claim('Табельный номер',normal(p.employeeCode),seat);
    for(const d of p.devices||[])claim('Устройство',deviceId(seat,d),seat);
  }
  for(const d of layout.stock||[])claim('Устройство',d.uid,'Склад');
  const removed=new Set(layout.removed||[]);
  for(const [outlet,ports] of Object.entries(layout.ports||{})){
    for(const p of ports){
      const target=p.to;
      if(!target)continue;
      const seat=target.seat,profile=profiles.get(seat);
      if(removed.has(seat))conflict([outlet,seat]);
      for(const key of [target.unit,target.pc].filter(Boolean)){
        const device=deviceFor(profile,key);
        if(profile&&key.startsWith('d:')&&!device)conflict([outlet,seat]);
        const unit=device?deviceId(seat,device):[seat,key];
        if(p.kind==='Сеть')claim('Сетевое подключение',unit,outlet);
        if(key===target.unit&&normal(target.jack))claim('Разъём',[unit,normal(target.jack)],outlet);
      }
    }
  }
}
export function merge(base,mine,live){
  const [b,m,r]=[base,mine,live].map(objects),result=structuredClone(live),conflicts=[];
  // Only compare newly moved rows. The unchanged floor plan may contain
  // deliberately coincident labels that do not belong to either edit.
  const position=([room,,x,y])=>JSON.stringify([room,x,y]);
  const moved=new Map(live.rows.filter(row=>!same(row,b.get(row[1])?.rows)).map(row=>[position(row),row[1]]));
  for(const row of mine.rows){
    const id=row[1],other=moved.get(position(row));
    if(other&&other!==id&&!same(row,b.get(id)?.rows))conflicts.push(id,other);
  }
  checkWiring(b,m,r);
  checkWiring(b,r,m);
  for(const id of new Set([...b.keys(),...m.keys()])){
    if(same(b.get(id),m.get(id)))continue;
    // The two source desks can look identical after moving one person
    // to different destinations. Never use a name as a global identity.
    const from=occupant(b.get(id));
    if(from&&from!==occupant(m.get(id))&&from!==occupant(r.get(id))){conflicts.push(id);continue}
    if(id.startsWith('stock:')&&!same(b.get(id),r.get(id))){conflicts.push(id);continue}
    if(!same(b.get(id),r.get(id))&&!same(m.get(id),r.get(id))){conflicts.push(id);continue}
    const item=m.get(id)||{};
    if(id.startsWith('stock:')){
      result.stock=(result.stock||[]).filter(d=>'stock:'+d.uid!==id);
      if(item.stock)result.stock.push(item.stock);
      continue;
    }
    for(const k of ['rows','printers','removed','removedFurniture','removedOutlets']){
      result[k]=(result[k]||[]).filter(v=>(k==='rows'?v[1]:k==='printers'?v.id:v)!==id);
      if(k in item)result[k].push(item[k]);
    }
    for(const k of ['profiles','outlets','ports','checks']){
      result[k]??={};delete result[k][id];
      if(k in item)result[k][id]=item[k];
    }
  }
  if(conflicts.length)conflict(conflicts);
  validateAssignments(result);
  result.rev=live.rev+1;
  return result;
}
export function encoded(layout){
  const json=JSON.stringify(layout);
  if(!Number.isSafeInteger(layout.rev)||!Array.isArray(layout.rows)||new TextEncoder().encode(json).length>750000)
    throw Error('Некорректная или слишком большая расстановка.');
  return {rev:{integerValue:String(layout.rev)},json:{stringValue:json}};
}
export function unpack(doc){
  const value=JSON.parse(doc.fields.json.stringValue);
  if(value.rev!==Number(doc.fields.rev.integerValue))throw Error('Версия расстановки повреждена.');
  encoded(value);return value;
}
export function writes(root,old,next,uid){
  const previous=unpack(old);
  validateAssignments(next);
  if(next.rev!==previous.rev+1)throw Error('Версия изменилась.');
  return [
    {update:{name:root+'/history/'+previous.rev,fields:{rev:old.fields.rev,json:old.fields.json,author:{stringValue:uid},next:{integerValue:String(next.rev)}}},
      currentDocument:{exists:false},updateTransforms:[{fieldPath:'savedAt',setToServerValue:'REQUEST_TIME'}]},
    {update:{name:root,fields:encoded(next)},currentDocument:{updateTime:old.updateTime}}
  ];
}
