// BEGIN standalone directory
function offlineDirectory(data){
 const dlg=toolDialog('Вид сотрудника');
 dlg.style.cssText='width:min(1400px,96vw);max-width:96vw;height:92dvh;max-height:92dvh;display:flex;flex-direction:column';
 const host=dom('div');host.style.cssText='flex:1;min-height:0;display:flex';
 const shadow=host.attachShadow({mode:'open'}),view=dom('div'),css=dom('style');
 css.textContent=':host{font:16px/1.5 "Segoe UI",sans-serif}*{box-sizing:border-box}button,input{font:inherit;border:1px solid;border-radius:12px;padding:10px}button{cursor:pointer}:focus-visible{outline:2px solid #1686de}'+OFFLINE_CSS;
 shadow.append(css,view);dlg.append(host);showDirectory(view,data,'Локальный предпросмотр');
 dlg.addEventListener('close',()=>dlg.style.removeProperty('display'));
 OFFLINE_JS
}
// END standalone directory
