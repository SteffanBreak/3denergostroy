const root=document.getElementById('office-atlas'), el=s=>root.querySelector(s);
const initialShell=root.cloneNode(true);
const hosted=JSON.parse(document.getElementById('atlas-host-state')?.textContent||'null');
const canvas=el('.map');
let ctx=canvas.getContext('2d'),renderMargin=0;
const plans=JSON.parse(document.getElementById('office-geometry').textContent);
const firstPerson=el('.first-person'),themeChoice=el('.theme-choice');
const prefKey='atlas-appearance-v1';
let preferences=hosted?.preferences||{};
if(!hosted)try{preferences=JSON.parse(localStorage.getItem(prefKey))||{}}catch{}
const glowInput=el('.glow-color'),glowOptions=el('.glow-options');
const swatches=[['Бирюзовый','#19dce8'],['Пурпурный','#df40df'],['Фиолетовый','#9966ff'],['Синий','#488eff'],['Зелёный','#4ecc83'],['Янтарный','#ffb627'],['Красный','#ff556b']];
glowInput.value=/^#[0-9a-f]{6}$/i.test(preferences.glowColor)?preferences.glowColor:swatches[0][1];
function syncSwatches(){
  for(const button of glowOptions.children)button.setAttribute('aria-pressed',String(button.value===glowInput.value));
}
for(const [name,color] of swatches){
  const button=document.createElement('button');button.type='button';button.title=name;
  button.setAttribute('aria-label',name);button.value=color;button.style.setProperty('--swatch',color);
  button.onclick=()=>{glowInput.value=color;syncSwatches();savePreferences();draw()};glowOptions.append(button);
}
syncSwatches();
glowInput.oninput=()=>{syncSwatches();draw()};
glowInput.onchange=savePreferences;
firstPerson.checked=preferences.firstPerson===true;
themeChoice.value=preferences.theme==='dark'?'dark':'light';
root.dataset.theme=themeChoice.value;
function savePreferences(){
  root.dataset.theme=themeChoice.value;
  applyStyle();syncThemeButton();
  Object.assign(preferences,{theme:themeChoice.value,firstPerson:firstPerson.checked,glowColor:glowInput.value});
  if(hosted)parent.postMessage({type:'atlas-preferences',preferences},hosted.origin);
  else try{localStorage.setItem(prefKey,JSON.stringify(preferences))}catch{}
  draw();
}
themeChoice.onchange=savePreferences;
firstPerson.onchange=()=>{if(!firstPerson.checked&&deskVisit)leaveDesk();savePreferences()};
const appearanceToggle=el('.appearance-toggle'),appearancePanel=el('.appearance');
appearanceToggle.onclick=()=>{
  appearancePanel.hidden=!appearancePanel.hidden;
  appearanceToggle.setAttribute('aria-expanded',String(!appearancePanel.hidden));
  if(!appearancePanel.hidden){
    closeProfile();
    appearancePanel.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
  }
};

const encoded=document.getElementById('office-directory-data').textContent.trim();
const snapshot=encoded?JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)))):null;
const hosts=snapshot?.computers||[];
const floors=new Map(plans.map(f=>[f.n,f]));
// CAD centre lines sometimes stop at the edge of a crossing wall. Join
// short aligned seams only, stopping at door jambs. Use the same geometry
// for drawing, route clearance, room outlines and camera collision.
function joinWallEnds({lines,doors}){
  const jambs=doors.flatMap(([a,,b])=>[a,b]);
  function end(line,x,y,u,v){
    const length=Math.hypot(x-u,y-v);if(!length)return [x,y];
    const dx=(x-u)/length,dy=(y-v)/length;
    let gap=Infinity;
    function consider(a,b,tolerance){
      const along=(a-x)*dx+(b-y)*dy,across=Math.abs((a-x)*dy-(b-y)*dx);
      if(across<=tolerance&&along>=-.015&&along<=.18)gap=Math.min(gap,Math.max(0,along));
    }
    for(const [a,b] of jambs)consider(a,b,line[4]/2+.025);
    for(const other of lines){
      if(other===line)continue;
      const [a,b,c,d,w]=other,tolerance=Math.min(.09,(w+line[4])/2-.01);
      consider(a,b,tolerance);consider(c,d,tolerance);
      const det=dx*(d-b)-dy*(c-a);
      if(Math.abs(det)<1e-8)continue;
      const t=((a-x)*dy-(b-y)*dx)/det;
      if(t>=0&&t<=1)consider(a+t*(c-a),b+t*(d-b),.001);
    }
    return Number.isFinite(gap)?[x+dx*gap,y+dy*gap]:[x,y];
  }
  return lines.map(line=>{
    const [x,y,u,v,...rest]=line;
    return [...end(line,x,y,u,v),...end(line,u,v,x,y),...rest];
  });
}
// Thin returns and hatched enclosures traced on the embedded sheets. Keep
// the original line indices intact. Dimensions are drawing estimates in metres.
function tracePartition(n,w,...points){
  const {lines}=floors.get(n).arch;
  for(let i=1;i<points.length;i++)lines.push([...points[i-1],...points[i],w,'wall']);
}
// Sheet 3. Separate 311 and 312 at both ends. The enclosure at the
// entrance runs from pixel (1440,1673) to (1508,1738).
tracePartition(3,.055,[21.98,22.78],[21.98,23.88],[23.07,23.88],[23.07,22.78]);
tracePartition(3,.05,[21.97,28.52],[21.97,28.27],[22.75,28.27],[22.75,28.79]);
tracePartition(3,.05,[28.18,28.52],[28.18,28.27],[28.79,28.27],[28.79,28.79]);
tracePartition(3,.05,[10.095,10.85],[10.095,11.427],[10.716,11.427],[10.716,10.85]);
tracePartition(3,.065,[5.68,13.58],[5.68,13.25],[6.17,13.25],[6.17,13.96]);
tracePartition(3,.08,[25.16,14.24],[26.04,14.24],[26.04,14.82],[25.16,14.82],[25.16,14.24]);
// Shared shaft location by the south windows of 309, 412 and 507.
// Other enclosures differ even where the structural axes coincide.
for(const n of [3,4,5])tracePartition(n,.065,[9.87,24.07],[10.24,24.07],[10.24,24.435],[9.87,24.435],[9.87,24.07]);
// Sheet 4. Returns around the stair, lift and the entrances to 414/415.
tracePartition(4,.07,[5.62,13.58],[5.62,13.21],[5.94,13.21],[5.94,14]);
tracePartition(4,.07,[25.98,14.18],[25.64,14.18],[25.64,14.70],[25.98,14.70]);
tracePartition(4,.07,[21.91,23.1],[21.91,22.62],[22.68,22.62],[22.68,23.1]);
tracePartition(4,.075,[22.525,23.89],[22.98,23.89],[22.98,23.1]);
tracePartition(4,.07,[24.51,23.1],[24.51,23.9],[25.25,23.9],[25.25,23.1]);
tracePartition(4,.055,[10.23,.17],[10.23,.88],[10.565,.88],[10.565,.17]);
tracePartition(4,.055,[10.23,4.93],[10.23,4.25],[10.565,4.25],[10.565,4.93]);
tracePartition(4,.055,[10.565,4.55],[11.42,4.55]);
// Sheet 5. Around the stair, lift and between 509 and 510.
tracePartition(5,.08,[5.57,13.62],[5.57,13.22],[6,13.22],[6,14.04]);
tracePartition(5,.08,[25.965,14.2],[25.62,14.2],[25.62,14.71],[25.965,14.71]);
tracePartition(5,.08,[21.9,23.06],[21.9,22.615],[22.67,22.615],[22.67,23.06]);
tracePartition(5,.08,[22.54,23.65],[22.89,23.65],[22.89,23.06]);
tracePartition(5,.07,[24.49,23.06],[24.49,23.90],[25.24,23.90],[25.24,23.06]);
// Column outlines traced from the hatch on each sheet. The fifth sheet
// already includes the full grid. Keep existing column and wall IDs stable.
function traceColumns(n,boxes){
 const f=floors.get(n);
 for(const [l,t,r,b] of boxes){
  const [x,y]=drawingPixel(f,[l,t]),[u,v]=drawingPixel(f,[r,b]);
  f.arch.columns.push([(x+u)/2,(y+v)/2,u-x,v-y]);
 }
}
traceColumns(3,[
 [397,1097,427,1128],[707,1097,738,1128],[396,1302,427,1333],[707,1302,738,1333],
 [1822,242,1852,273],[2193,242,2224,273],[2193,558,2224,589],[1821,558,1852,589],
 [1825,933,1849,958],[1821,1302,1852,1333],[2193,1305,2224,1333]
]);
traceColumns(4,[
 [397,1097,427,1128],[707,1097,738,1128],[396,1302,427,1333],[707,1302,738,1333],
 [1822,243,1853,273],[2193,241,2224,273],[2193,559,2224,589],[1822,559,1853,590],
 [1825,934,1849,958],[1822,1302,1853,1332],[2193,1305,2224,1332],
 [1081,1677,1106,1702],[1081,1770,1106,1795]
]);
// At the west stair the solid partition starts at the column, not at the
// window. Match both edges of the facade and keep its glazed span intact.
for(const [n,first,inner] of [[3,114,173],[4,130,183],[5,113,149]]){
 const f=floors.get(n),{lines}=f.arch;
 const pixel=(x,y)=>drawingPixel(f,[x,y]);
 const [end,axis]=pixel(396,1144.5),width=pixel(0,1159)[1]-pixel(0,1130)[1];
 for(const l of lines.slice(first,first+3)){l[1]=l[3]=axis;l[4]=width}
 lines[first][0]=end;
 const side=lines[first-1];
 side[0]=side[2]=pixel(381.5,0)[0];side[3]=axis;side[4]=width;
 if(n===3)lines[174]=[...pixel(396,1124),end,axis,.055,'wall'];
 else{
  const l=lines[inner];
  l[0]=end;l[1]=l[3]=pixel(396,n===4?1125:1122)[1];l[4]=n===4?.125:.16;
 }
}
for(const f of plans)f.arch.lines=joinWallEnds(f.arch);
// Plan coordinates measured from the labelled structural axes.
const wetRooms=new Map();
const wetRect=(x,y,r,b)=>[[x,y],[r,y],[r,b],[x,b]];
for(const [ox,oy,k,rows] of [[338,106,26.8,[
 [319,'Туалет',703,521,839,565],[320,'Туалет',740,573,839,615],[321,'Туалет',740,622,839,676],[322,'Душевая',702,622,733,676],[325,'Туалет',846,622,941,679]]],
 [176,265,22.43,[[420,'Туалет',478,612,597,649],[421,'Душевая',508,654,591,695],[422,'Туалет',478,698,591,740],[424,'Туалет',597,698,675,740]]],
 [180,428,21.88,[[519,'Санузел'],[520,'Зона с кабинами',538,806,585,891],[521,'Зона с кабинами',472,843,534,891]]]]){
 for(const [id,kind,...rect] of rows){
 const shape=rect.length?wetRect(...rect):[[589,850],[673,850],[673,805],[710,805],[710,891],[589,891]];
 wetRooms.set(String(id),{kind,ring:shape.map(([x,y])=>[(x-ox)/k,(y-oy)/k])});
 }}
const stallDoors={3:[17,20,24,26,28,29,31],4:[25,29,35,36],5:[23,26,28,30,31,32]};
// Looking from 505 toward the two dark transoms (photo 6345), the windows
// are on the left and the hinge is on the right. Keep the original sheet
// intact and mirror only this leaf. Its swing side still comes from the plan.
{
  const doors=floors.get(5).arch.doors;
  const [west,tip,east]=doors[39];
  doors[39]=[east,[round(west[0]+east[0]-tip[0]),tip[1]],west];
}
const doorPoses=new WeakMap();
for(const f of plans){
  f.visibleDoors=f.arch.doors.filter((_,i)=>!stallDoors[f.n].includes(i));
  placeDoorLeaves(f);
}
const survey=floors.get(5).survey;
const sites=[],siteById=new Map(),pictures=new Map();
const addSite=o=>{sites.push(o);siteById.set(o.id,o);return o};
for(const f of plans){
  f.targets=f.rooms.map(([label,x,y],i)=>addSite({floor:f.n,id:f.n+'-r'+i,kind:'room',label,x,y}));
  f.marks.forEach(([type,x,y,code,symbol],i)=>f.targets.push(addSite({floor:f.n,id:f.n+'-m'+i,kind:type,symbol,label:code||'',x,y,number:i+1})));
  const [x,y,u,v]=f.arch.lift.shaft;
  f.liftTarget=addSite({floor:f.n,id:f.n+'-lift',kind:'lift',label:'Лифт '+f.n,x:(x+u)/2,y:(y+v)/2});
  f.targets.push(f.liftTarget);
  f.arch.doors.forEach(([a,b],i)=>!stallDoors[f.n].includes(i)&&f.targets.push(addSite({floor:f.n,id:f.n+'-d'+i,kind:'door',label:'Створка '+(i+1)+' · этаж '+f.n,x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,number:i+1})));
}
const fieldRoom=sites.find(o=>o.floor===5&&o.kind==='room'&&o.label===survey.number);
const roomSites=sites.filter(o=>o.kind==='room');
// The printed number remains the stable inventory key. A photographed sign is an alias.
const signedOffice=siteById.get('5-r23');
if(signedOffice?.label==='512')signedOffice.sign='511';
function roomNumber(r){return r.sign?r.label+' / '+r.sign:r.label}
function doorNote(r){return r?.sign?'На двери '+r.sign:''}
const seats=()=>sites.filter(o=>o.kind==='seat');
const photoSurvey=floors.get(3).photoSurvey;
// 6343–6346 show glazed partitions on opposite sides of the 505 desks.
// Reuse the two wall spans towards 506, leaving the printed opening intact.
const fifth=floors.get(5);
for(const [x,y,u,v] of fifth.arch.lines){
  if(y===10.915&&v===y&&x>=-.26&&u<=5.41)fifth.photoSurvey.glass.push([x,y,u,v]);
}
const surveyedZones=plans.flatMap(f=>(f.photoSurvey?.zones||[]).map(zone=>({...zone,floor:f.n})));
// Correct only the schematic defaults. Explicit placements and removals win in applyLayout.
const fixtureAdjustments=[
  // room, index, type, centre x/y, optional rotation
  ['301-302',4,'binder',27.92,-.1], // beside the column on the curved facade
  ['301-302',5,'binder',null,8.13],
  ['304',3,'cabinet',14.19,7.65,270], // 6294–6295, outside the archive on the office side
  ['312',0,'cabinet',22.99,24.85], // behind the column enclosure, beside the entrance
  ['500',0,'shelf',27.94,.94],
  ['500',1,'shelf',27.94,3.76],
  ['500',3,'cabinet',28.78,4.56],
  ['505',0,'binder',-.16,1.03],
  ['505',1,'binder',2.16,-1.12],
  ['505',3,'cabinet',9.64,13.30],
  ['510',1,'shelf',28.35,27.27]
];
for(const [key,i,type,x,y,angle] of fixtureAdjustments){
  const item=surveyedZones.find(z=>z.key===key)?.fixtures[i];
  if(item?.[0]!==type)continue;
  item[1]=x??item[1];item[2]=y;
  if(angle!=null)item[4]=angle;
}
const photoZones=new Map(surveyedZones.map(zone=>[zone.key,zone]));
const roomZones=new Map(surveyedZones.flatMap(zone=>zone.roomIds.map(id=>[id,zone])));
const photoSeats=new Map(surveyedZones.flatMap(zone=>zone.seats.map(seat=>[seat.id,seat])));
for(const [id,position] of [['301-Ф91',{x:32.08}],['311-Ф91',{x:21.51}],['312-Ф02',{x:24.35}],['509-Ф91',{y:28.48}]]){
  const item=photoSeats.get(id);
  if(item)Object.assign(item,position);
}
// Additional red rectangles on the embedded 2437 × 2095 drawing. The six
// radio symbols next to 11-16…21 are annotations, not another six ports.
// Keep explicit IDs outside the original 0…127 array. Layouts refer to them.
const third=floors.get(3),thirdTags={};
for(const [index,tag,u,v,wifi] of [
  [128,'1-09,10',675,1580.5],[129,'11-16',722.5,1396.5,true],[130,'11-17',1449,1592.5,true],
  [131,'11-18',1894,1868.5,true],[132,'11-19',1932.5,667.5,true],[133,'11-20',1220.5,832,true],
  [134,'11-21',479,596,true],[135,'11-22',1371.5,1378.5],[136,'11-23',1294,1059.5],[137,'11-24',1007,1081.5]
]){
  const [l,t,r,b]=third.bounds,x=l+(r-l)*u/2437,y=t+(b-t)*v/2095;
  third.targets.push(addSite({floor:3,id:'3-m'+index,kind:'t',symbol:wifi?'wifi':'box',label:tag,x,y,number:index+1}));
  thirdTags[index]=tag;
}
// The adjacent text has no separate symbol. Do not manufacture a port or a position.
siteById.get('3-m122').nearbyTag='8-07,08';
function drawingPorts(o,tag,labels){
  o.planTag=tag;
  o.planPorts=labels.map((label,i)=>({id:i+1,label,kind:'Сеть',to:null}));
}
for(const [index,tag] of Object.entries({...photoSurvey.marks,...thirdTags,
  0:'10-03,04',1:'10-01,02',2:'9-21,22',3:'10-07,08',4:'10-05,06',
  6:'1-05,06',7:'1-07,08',37:'5-05,06',38:'5-03,04',39:'4-23,24',40:'4-21,22',
  41:'5-01,02',42:'4-19,20',43:'4-17,18',44:'3-01,02',45:'4-15,16',46:'2-23,24',
  84:'9-23,24',97:'1-03,04',111:'1-01,02',112:'11-13',113:'11-14',114:'11-15'
})){
  const [group,pair]=tag.split('-');
  drawingPorts(siteById.get('3-m'+index),tag,pair.split(',').map(n=>group+'-'+n));
}
for(const id of ['4-m0','4-m1']){
  const o=siteById.get(id);
  drawingPorts(o,o.label,[o.label]);
}
for(const f of plans)for(const [index,block] of Object.entries(f.photoSurvey?.outlets||{})){
  const outlet=siteById.get(f.n+'-m'+index);
  drawingPorts(outlet,block+'.1,2',[block+'.1',block+'.2']);
}
// Printed labels on floor 5 are local to the room. Keep qualified inventory codes separately.
const fifthFloorLabels=[
  '1А.1,2','2.1,2','1.1,2','3.1,2','6.1,2','4.1,2','5.1,2','4А.1,2',
  '2.1,2','1.1,2','3.1,2','2.1,2','1.1,2','3.1,2','4.1,2','5.1,2',
  'PP10.12,13','3.1,2','1.1,2','4.1,2','2.1,2','XXX.1,2','7.1,2','XXX.1,2',
  'XXX.1,2','XXX.1,2','1.1,2','2.1,2','3.1,2','Заглушка','4.1,2','5.1,2',
  '6.1,2','7.1,2','12.1,2','11.1,2','8.1,2','9.1,2','10.1,2','13.5.1,2',
  '13.4.1,2','PP11.5.6','PP11.3.4','14.1.1,2','14.2.1,2','14.3.1,2','13.2.1,2',
  '13.1.1,2','14.4.1,2','PP.11.1,2','13.3.1,2','4.1,2','1.1,2','2.1,2',
  '3.1,2','5.1,2','6.1,2'
];
// Room numbers come from the drawing, not the centre of a nearby polygon.
// In particular, the two 313s and the two 323s have different destinations.
// X marks and the unnumbered area below 513 have no confirmed room number.
for(const [room,indices] of Object.entries({
  '3-r0':[75,76,98,99,100,101,102,103,104,109,116,117],
  '3-r1':[19,23,24,30,93,94,95],'3-r2':[8,9,10,11,12,13,14,15,107,108,118,119],
  '3-r3':[16,17,18,20,21,22,82,83,96,105,106,120,121,122],'3-r4':[0,1,2,3,4,84,134],
  '3-r5':[25,26,27,28,29,31,32,33,34,35,36,77,78,79,80,81,91,92,123,124,125,132],
  '3-r6':[5,85,110,112,113,133],'3-r9':[37,38,137],'3-r10':[39,40,41,136],
  '3-r11':[45],'3-r13':[42,43,135],'3-r15':[44,46],'3-r16':[6,7,97,111,129],
  '3-r17':[47,48,52,53,60,61,89,90,126,127],'3-r21':[114,130],'3-r22':[128],
  '3-r24':[49,50,54,62,63,68,69,74,131],'3-r25':[51,58,59,66,67,73,86,115],
  '3-r26':[55,56,57,64,65,70,71,72,87,88],
  '4-r22':[0,1],
  '5-r0':[59,60,61,62,63,64,65,66,67,68,69,70],
  '5-r2':[11,12,13,14,15],'5-r3':[7,8,9,10],'5-r4':[0,1,2,3,4,5,6],
  '5-r5':[43,44,45,46,47,48],'5-r23':[16,17,18,19,20,21,22,23,24,25],
  '5-r25':[26,27,28,29,30,31,32,33,34,35,36,37,38],'5-r26':[51,52,53,54,55,56,57,58]
}))for(const i of indices)siteById.get(room[0]+'-m'+i).planRoom=room;
fifthFloorLabels.forEach((text,index)=>{
  const o=siteById.get('5-m'+index);
  o.drawingLabel=text;
  if(!o.planTag&&!o.label)o.label=text;
  if(o.planTag)return;
  // Only explicit pairs. Preserve XXX, blanks, the cap and the ambiguous
  // PP11.3.4 / PP11.5.6 as marks without guessed connectors.
  const pair=text.match(/^((?:PP\.?\d+|\d+\.\d+|\d+А?))\.(\d+),(\d+)$/);
  if(!pair)return;
  const [,prefix,a,b]=pair;
  const block=/^\d+А?$/.test(prefix)?siteById.get(o.planRoom).label+'.'+prefix:prefix;
  drawingPorts(o,block+'.'+a+','+b,[block+'.'+a,block+'.'+b]);
});
function drawingRoom(o){
  const origin=o.planRoom&&outletOrigins.get(o.id);
  return origin&&o.x===origin[0]&&o.y===origin[1]?siteById.get(o.planRoom):null;
}
function zoneFor(o){
  if(!o)return null;
  if(o.kind==='room'||o.kind==='seat')return roomZones.get(o.room||o.id)||null;
  const room=drawingRoom(o);
  if(room)return roomZones.get(room.id)||null;
  return surveyedZones.find(z=>z.floor===o.floor&&inside([o.x,o.y],z.boundary))||null;
}
function visitZone(zone,selection){
  leaveDesk();
  state.floor=zone.floor;state.overhead=false;state.mode='survey';state.zone=zone.key;state.selection=selection||zone.roomIds[0];
  state.angle=zone.angle;state.rooms=true;foundPC=null;activeRoom=zone.roomIds[0];recenter();
}
function surveyedProfile(s){
  const desk={...inventoryRecord(),...surveyedDesk,chair:!s.stand,finish:s.finish};
  if(s.stand)Object.assign(desk,{width:s.devices.length>1?1.12:.76,depth:.61,height:.64,name:s.name});
  if(s.devices.includes('monitor')&&s.devices.filter(t=>t==='monitor').length>1)desk.width=1.60;
  if(s.size)[desk.width,desk.depth]=s.size;
  if(s.extension)desk.extension=s.extension;
  const types=s.devices,monitors=types.filter(t=>t==='monitor').length;
  let mi=0;
  desk.devices=types.map((type,i)=>{
    const d=device(type,i+1);
    if(type==='monitor'){d.u=monitors>1?(mi++-(monitors-1)/2)*.58:types.includes('laptop')?.21:0;d.v=-.18}
    if(type==='printer'){d.u=types.length>1?(i?.265:-.265):0;d.v=0}
    if(type==='laptop'){d.u=types.includes('keyboard')?-.44:-.36;d.v=.07}
    if(type==='phone'){d.u=types.includes('laptop')?.50:-.60;d.v=.13}
    if(type==='keyboard'){d.u=0;d.v=.14}
    if(type==='mouse'){d.u=.36;d.v=.16}
    moveDevice(d,d.u,d.v,desk);return d;
  });
  return desk;
}
const originalSeats=new Map([...survey.seats.map(s=>[s.id,s]),...photoSeats]);
const belongsToSurvey=o=>o===fieldRoom||(o?.kind==='printer'&&o.floor===5&&inside([o.x,o.y],survey.boundary))||o?.kind==='block'||(o?.floor===5&&o.kind==='t'&&inside([o.x,o.y],survey.boundary))||(o?.kind==='seat'&&o.room===fieldRoom.id);
for(const b of survey.blocks)addSite({...b,kind:'block',floor:5,label:b.id,planRoom:fieldRoom.id});
