'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');

// Insert synthetic checks inside officeAtlas, after the normal app startup.
const marker='/* atlas-test:ready */';
function injectProbe(html,code){
 const start=html.indexOf(marker);
 if(start<0||start!==html.lastIndexOf(marker))throw Error('Missing or ambiguous atlas test marker');
 return html.replace(marker,()=>'\n'+code+'\n');
}

// Wait for close, including after timeouts. Chrome may hold locks briefly on Windows.
function withProfile(label,launch){
 if(!/^[a-z0-9-]+$/.test(label))throw Error('Invalid browser profile label');
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-'+label+'-'));
 const clean=()=>fs.rmSync(profile,{recursive:true,force:true,maxRetries:8,retryDelay:150});
 try{
  const child=launch(profile);
  child.once('close',clean);
  child.once('error',error=>{console.error(error.message);process.exitCode=1});
  return child;
 }catch(error){
  clean();
  throw error;
 }
}
module.exports={injectProbe,withProfile};
