// Merge independent objects only. Never merge two edits to the same seat,
// or a wiring change with another editor's equipment changes.
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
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
export function merge(base,mine,live){
  const [b,m,r]=[base,mine,live].map(objects),result=structuredClone(live),conflicts=[];
  const wiring=l=>[l.ports||{},l.removedOutlets||[]];
  const equipment=l=>[l.profiles||{},l.removed||[],l.printers||[],l.stock||[]];
  if((!same(wiring(base),wiring(mine))&&!same(equipment(base),equipment(live)))||
     (!same(wiring(base),wiring(live))&&!same(equipment(base),equipment(mine))))conflicts.push('подключения');
  for(const id of new Set([...b.keys(),...m.keys()])){
    if(same(b.get(id),m.get(id)))continue;
    // Two simultaneous issues can remove the same stock record into different desks.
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
  if(conflicts.length)throw Error('Конфликт правок: '+conflicts.slice(0,6).join(', ')+'. Скачайте черновик в разделе «Версии» перед отменой.');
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
  if(next.rev!==previous.rev+1)throw Error('Версия изменилась.');
  return [
    {update:{name:root+'/history/'+previous.rev,fields:{...encoded(previous),author:{stringValue:uid},next:{integerValue:String(next.rev)}}},
      currentDocument:{exists:false},updateTransforms:[{fieldPath:'savedAt',setToServerValue:'REQUEST_TIME'}]},
    {update:{name:root,fields:encoded(next)},currentDocument:{updateTime:old.updateTime}}
  ];
}
