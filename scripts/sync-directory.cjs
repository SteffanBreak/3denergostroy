// Run from the repository root after changing the employee directory.
const fs=require('node:fs');
const read=file=>fs.readFileSync(file,'utf8');
const source=ext=>read('firebase-host/public/directory.'+ext).replaceAll('\r','').trim();
const html=read('office-map.html'),eol=html.includes('\r\n')?'\r\n':'\n';
const start='// BEGIN standalone directory',end='// END standalone directory';
const i=html.indexOf(start),j=html.indexOf(end);
if(i<0||j<=i||html.lastIndexOf(start)!==i||html.lastIndexOf(end)!==j)throw Error('Missing or ambiguous directory markers');
const bundle="// BEGIN standalone directory\nfunction offlineDirectory(data){\n const dlg=toolDialog('Вид сотрудника');\n dlg.style.cssText='width:min(1400px,96vw);max-width:96vw;height:92dvh;max-height:92dvh;display:flex;flex-direction:column';\n const host=dom('div');host.style.cssText='flex:1;min-height:0;display:flex';\n const shadow=host.attachShadow({mode:'open'}),view=dom('div'),css=dom('style');\n css.textContent=':host{font:16px/1.5 \"Segoe UI\",sans-serif}*{box-sizing:border-box}button,input{font:inherit;border:1px solid;border-radius:12px;padding:10px}button{cursor:pointer}:focus-visible{outline:2px solid #1686de}'+OFFLINE_CSS;\n shadow.append(css,view);dlg.append(host);showDirectory(view,data,'Локальный предпросмотр');\n dlg.addEventListener('close',()=>dlg.style.removeProperty('display'));\n OFFLINE_JS\n}\n// END standalone directory"
 .replace('OFFLINE_CSS',()=>JSON.stringify(source('css')))
 .replace('OFFLINE_JS',()=>source('mjs').replaceAll('export function','function'))
 .replaceAll('\n',eol);
if(/<\/script/i.test(bundle))throw Error('Unsafe inline script terminator');
const next=html.slice(0,i)+bundle+html.slice(j+end.length);
if(next!==html)fs.writeFileSync('office-map.html',next);
