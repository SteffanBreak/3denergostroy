'use strict';
// Keep a single file: URL as well as a shared scope for officeAtlas.toString().
const fs=require('node:fs'),path=require('node:path'),{Script}=require('node:vm');
const root=path.resolve(__dirname,'..'),source=path.join(root,'src/atlas');
const output=path.join(root,'office-map.html');
const read=file=>fs.readFileSync(file,'utf8');

function directoryPreview(wrapper){
 const readPart=ext=>read(path.join(root,'firebase-host/public/directory.'+ext)).replace(/\r\n/g,'\n').trim();
 const newline=wrapper.includes('\r\n')?'\r\n':'\n';
 const css=JSON.stringify(readPart('css'));
 const js=readPart('mjs').replaceAll('export function','function').replaceAll('\n',newline);
 if(!wrapper.includes('OFFLINE_CSS')||!wrapper.includes('OFFLINE_JS'))throw Error('Missing employee preview template');
 return wrapper.replace(/OFFLINE_(?:CSS|JS)/g,key=>key==='OFFLINE_CSS'?css:js);
}

function build(){
 const shell=read(path.join(source,'template.html'));
 const included=new Set();
 const html=shell.replace(/\/\* @include ([a-z0-9/-]+\.(?:js|css|json)) \*\//g,(_,name)=>{
  if(included.has(name)||name.startsWith('/'))throw Error('Invalid or repeated source: '+name);
  included.add(name);
  let value=read(path.join(source,name)).replace(/\r?\n$/,'');
  if(name==='directory-preview.js')value=directoryPreview(value);
  if(name==='geometry.json')JSON.parse(value);
  if(!value||/<\/(?:script|style)\b/i.test(value))throw Error('Empty or unsafe inline source: '+name);
  return value;
 });
 if(html.includes('/* @include ')||!included.has('geometry.json')||!included.has('directory-preview.js'))
  throw Error('Incomplete atlas template');
 const script=html.match(/<script>\s*(\(function officeAtlas\(\)\{[\s\S]+?)<\/script>/);
 if(!script)throw Error('Missing standalone atlas entry point');
 new Script(script[1],{filename:'office-map.html'}); // Parse only. No DOM or network.
 return html;
}

function main(){
 const args=process.argv.slice(2);
 if(args.length>1||args.length&&args[0]!=='--check')throw Error('Usage: node scripts/build-atlas.cjs [--check]');
 const next=build(),same=fs.existsSync(output)&&read(output)===next;
 if(same){console.log('PASS office-map.html matches its sources');return}
 if(args.includes('--check'))throw Error('Карта не совпадает с исходниками. Выполните node scripts/build-atlas.cjs');
 fs.writeFileSync(output,next);
 console.log('Собран office-map.html');
}
if(require.main===module)main();
module.exports={build,main};
