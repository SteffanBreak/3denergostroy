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
function conflict(ids,reason=ids.slice(0,6).join(', '),extra){
  const error=Error('Конфликт правок: '+reason+'. Черновик остался в редакторе. Перед отменой скачайте копию.');
  error.conflicts=ids;
  Object.assign(error,extra);
  throw error;
}
const normal=value=>String(value||'').trim().toLowerCase();
function occupant(item){
  const profile=item?.profiles;
  return normal(profile?.employeeCode)||normal(profile?.employee);
}
function deviceId(seat,d){return d.uid||'base/'+seat+'/'+d.id}
// Older standalone printers use legacyId(printer, printer) in the editor.
function printerId(p){return deviceId(p.id,p)}

// Keep the original numbers for duplicate detection even after reconciling
// the mutable copies. Desk-local IDs are meaningful only at that desk.
function equipment(layout){
  const items=new Map();
  function add(uid,d,seat,owner,type=d.type){
    if(!uid)return;
    if(items.has(uid))conflict([seat,items.get(uid).seat],'устройство одновременно в двух местах');
    items.set(uid,{d,seat,owner,type,asset:normal(d.asset),serial:normal(d.serial)});
  }
  function desk(seat,profile,owner){
    const ids=new Set();
    for(const d of profile.devices||[]){
      if(!Number.isSafeInteger(d.id)||d.id<1)continue;
      if(ids.has(d.id))conflict([seat],'у двух устройств на месте «'+seat+'» одинаковый номер подключения');
      ids.add(d.id);add(deviceId(seat,d),d,seat,owner);
    }
  }
  for(const [id,p] of Object.entries(layout.profiles||{}))desk(id,p,p.uid||'');
  for(const p of layout.printers||[]){
    const uid=printerId(p);
    if(p.profile)desk(p.id,p.profile,uid);
    else add(uid,p,p.id,uid,'printer');
  }
  for(const d of layout.stock||[])add(d.uid,d,'Склад','');
  return items;
}

// Only a pair introduced by combining the two edits is new to both users.
// Duplicates already visible to either editor can be intentional.
function checkIntake(result,mine,live,original,resolution){
  const merged=equipment(result);
  let duplicate,reason;
  // Only present a decision for a single new local receipt. Never remove a
  // device that was already on the map or was returned after another move.
  const describe=({uid,seat,type,d})=>({uid,seat,type,name:d.name||d.customName||'',model:d.model||'',
    serial:d.serial||'',asset:d.asset||'',life:d.life||''});
  for(const [key,label] of [['asset','инвентарный'],['serial','серийный']]){
    const groups=new Map();
    for(const [uid,item] of merged){
      const value=item[key];
      if(!value)continue;
      const left=mine.get(uid)?.[key]===value,right=live.get(uid)?.[key]===value;
      if(left===right)continue;
      if(!groups.has(value))groups.set(value,[[],[]]);
      groups.get(value)[left?0:1].push({uid,...item});
    }
    for(const [local,remote] of groups.values()){
      if(!local.length||!remote.length||![...local,...remote].some(item=>item.seat==='Склад'))continue;
      const a=local[0],b=remote[0];
      reason='при поступлении на склад совпал '+label+' номер «'+String(a.d[key]).trim()+'». Проверьте записи перед повторным приёмом';
      if(local.length!==1||remote.length!==1||a.seat!=='Склад'||original.has(a.uid)||live.has(a.uid)||
         a.uid.startsWith('base/')||!/^\d{4}-\d\d-\d\d · Поступление → Склад$/.test(a.d.moves||'')||
         duplicate&&(duplicate.mine.uid!==a.uid||duplicate.live.uid!==b.uid))
        conflict([a.uid,b.uid],reason);
      duplicate??={mine:describe(a),live:describe(b),keys:[]};
      duplicate.keys.push(key);
    }
  }
  if(!duplicate)return;
  if(same(resolution?.duplicate,duplicate)){
    if(resolution.value==='both')return;
    if(resolution.value==='live'){
      result.stock=result.stock.filter(item=>item.uid!==duplicate.mine.uid);
      return;
    }
  }
  conflict([duplicate.mine.uid,duplicate.live.uid],reason,{duplicate,rev:result.rev});
}

// A choice selects a branch, never a supplied replacement value. It must
// refer to this precise device, field, three values and server revision.
function fieldChoices(rev,resolution){
  const fields=[];
  if(resolution&&resolution.rev!==rev)conflict([],'карта снова изменилась. Повторите сохранение и сверьте новые значения');
  function pick(records,field,subject){
    const [before,mine,live]=records.map(r=>r[field]??'');
    if(mine===before||mine===live)return live;
    if(live===before)return mine;
    const data={...subject,field,before,mine,live};
    const answer=resolution?.choices?.find(c=>same(c.data,data));
    if(answer?.value==='mine')return mine;
    if(answer?.value!=='live')fields.push(data);
    return live;
  }
  function finish(){
    if(fields.length)conflict([...new Set(fields.map(f=>f.seat))],
      'одно и то же поле изменено по-разному. Выберите значение при сохранении',{rev,fields});
  }
  return {pick,finish};
}

// Reconcile numbers before the object-level merge. That merge still owns
// moves, lifecycle, cables and device lists. A number can follow a move
// only via the original UID (including a legacy base/seat/id on transfer).
function reconcileNumbers(base,mine,live,choices){
  for(const [uid,b] of base){
    const m=mine.get(uid),r=live.get(uid);
    const moved=x=>x&&x.seat!==b.seat;
    if((moved(m)&&(!r||moved(r)))||(moved(r)&&!m))
      conflict([uid],'устройство с места «'+b.seat+'» одновременно переместили или удалили');
    const matches=x=>x&&x.type===b.type&&(moved(x)||x.owner===b.owner&&x.d.id===b.d.id);
    if(!matches(m)||!matches(r))continue;
    const records=[b.d,m.d,r.d];
    for(const key of ['serial','asset']){
      if(records.some(d=>d[key]!==undefined&&typeof d[key]!=='string'))continue;
      if(records.every(d=>(d[key]??'')===(b.d[key]??'')))continue;
      const target=moved(m)?m:r;
      const value=choices.pick(records,key,{seat:target.seat,device:{uid,id:target.d.id,type:b.type}});
      for(const d of records)d[key]=value;
    }
  }
}

// Do not create a hybrid employee or mix a phone/PC number and its address.
// Geometry, surveys and other structural data must still match exactly.
const profileGroups=[['employee','employeeCode','publicTitle','publicPhone'],['extensionNumber','phoneIp'],
  ['computerNumber','ip'],['name'],['notes']];
function mergeProfile(seat,items,choices){
  if(items.some(item=>!item?.profiles))return;
  const records=items.map(item=>item.profiles);
  const rest=items.map(item=>{
    const profiles={...item.profiles};
    for(const key of profileGroups.flat())delete profiles[key];
    return {...item,profiles};
  });
  if(!same(rest[0],rest[1])||!same(rest[0],rest[2]))return;
  const profiles={...records[2]};
  for(const keys of profileGroups){
    const [before,mine,live]=records.map(record=>keys.map(k=>record[k]??''));
    if(same(before,mine)||same(mine,live))continue;
    if(!same(before,live)){
      if(keys.length!==1)return;
      profiles[keys[0]]=choices.pick(records,keys[0],{seat});
    }else for(const key of keys){
      if(Object.hasOwn(records[1],key))profiles[key]=records[1][key];
      else delete profiles[key];
    }
  }
  return {...items[2],profiles};
}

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
// The same UID may also have been unplugged and moved to another room
// without changing the floor-local ID. Undo restores the previous log.
function endpoint(record,seat,key){
  if(record?.removed)return 'removed';
  if(key==='printer'){
    const p=record?.printers;
    return p&&!p.stand?[printerId(p),p.moves||'']:null;
  }
  const profile=record?.profiles||record?.printers?.profile;
  const d=deviceFor(profile,key);
  return d?[deviceId(seat,d),d.type,d.moves||'']:null;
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
    claim('Устройство',printerId(printer),printer.id);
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
export function merge(base,mine,live,{defaults={},resolution}={}){
  const choices=fieldChoices(live.rev,resolution);
  [base,mine,live]=[base,mine,live].map(layout=>structuredClone(layout));
  // Built-in desks are omitted until their first edit. Only the model can
  // supply that common starting point, never infer it from the competing edits.
  for(const [id,profile] of Object.entries(defaults)){
    if(base.profiles?.[id]||base.removed?.includes(id)||!mine.profiles?.[id]&&!live.profiles?.[id])continue;
    for(const layout of [base,mine,live]){
      if(layout.removed?.includes(id))continue;
      layout.profiles??={};layout.profiles[id]??=structuredClone(profile);
    }
  }
  const [original,local,remote]=[base,mine,live].map(equipment);
  reconcileNumbers(original,local,remote,choices);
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
    if(from&&from!==occupant(m.get(id))&&from!==occupant(r.get(id)))
      conflict([id],'оба редактора изменили сотрудника на месте «'+id+'». Проверьте пересадки');
    if(id.startsWith('stock:')&&!same(b.get(id),r.get(id)))
      conflict([id],'оба редактора изменили состояние, карточку или место одного устройства на складе ('+id.slice(6)+')');
    let item=m.get(id)||{};
    if(!same(b.get(id),r.get(id))&&!same(m.get(id),r.get(id))){
      item=mergeProfile(id,[b.get(id),m.get(id),r.get(id)],choices);
      if(!item){conflicts.push(id);continue}
    }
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
  choices.finish();
  if(result.stock?.length)checkIntake(result,local,remote,original,resolution);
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
