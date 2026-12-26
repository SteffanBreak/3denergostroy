// Execute a synchronous probe in a temporary, offline copy of the atlas.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url'),{spawnSync}=require('node:child_process');

module.exports=function run(checks){
const exe=process.env.ATLAS_BROWSER||path.join(process.env.ProgramFiles||'','Google','Chrome','Application','chrome.exe');
const read=name=>fs.readFileSync(name,'utf8');
const src=read('office-map.html'),directory=read('firebase-host/public/directory.mjs').replaceAll('export function','function');
const anchor='new ResizeObserver(draw).observe(canvas);update();';
const guard='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:">';
const probe=`(()=>{try{${directory}
 document.title='TEST_'+encodeURIComponent(JSON.stringify((${checks.toString()})()));
}catch(e){document.title='TEST_'+encodeURIComponent(JSON.stringify({errors:[e.stack]}))}})();`;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-check-'));
try{
 const file=path.join(dir,'test.html');
 fs.writeFileSync(file,src.replace('<head>','<head>'+guard).replace(anchor,()=>anchor+probe));
 const run=spawnSync(exe,['--headless=new','--disable-background-networking','--disable-gpu','--no-first-run','--no-default-browser-check',
  '--user-data-dir='+path.join(dir,'profile'),'--dump-dom',pathToFileURL(file).href],{encoding:'utf8',timeout:60000,maxBuffer:16*1024*1024});
 if(run.error)throw run.error;
 const result=run.stdout.match(/<title>TEST_([^<]+)<\/title>/)?.[1];
 if(!result)throw Error('Chrome did not finish the offline checks. '+run.stderr.slice(-200));
 const report=JSON.parse(decodeURIComponent(result));console.log(report);
 if(report.errors.length)process.exitCode=1;
}finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:180})}
};
