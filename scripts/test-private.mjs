// Requires OpenSSL or LibreSSL on PATH. Only a temporary loopback HTTPS
// server is used. It creates a new fixture account and certificate per run.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir=mkdtempSync(join(tmpdir(),'atlas-private-'));
const env={...process.env,ATLAS_BIND:'127.0.0.1',PORT:'0',ATLAS_AUTH_FILE:join(dir,'fixture.json'),
  ATLAS_TLS_CERT:join(dir,'fixture.pem'),ATLAS_TLS_KEY:join(dir,'fixture.key')};
const script='private-host/server.mjs';
let server;
try{
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost',
    '-keyout',env.ATLAS_TLS_KEY,'-out',env.ATLAS_TLS_CERT],{stdio:'ignore'});
  const generated=execFileSync(process.execPath,[script,'init','fixture'],{env,encoding:'utf8'}).trim().split('\n').at(-1);
  const authorization='Basic '+Buffer.from('fixture:'+generated).toString('base64');
  server=spawn(process.execPath,[script],{env,stdio:['ignore','pipe','inherit']});
  const port=await new Promise((resolve,reject)=>{
    const deadline=setTimeout(()=>reject(Error('HTTPS startup timeout')),15000);
    server.once('error',reject);
    server.once('exit',()=>{clearTimeout(deadline);reject(Error('HTTPS server stopped'))});
    server.stdout.once('data',chunk=>{
      clearTimeout(deadline);
      const n=Number(String(chunk).match(/HTTPS port (\d+)/)?.[1]);
      if(n>0)resolve(n);else reject(Error('Missing port'));
    });
  });
  const expected=readFileSync('office-map.html');
  for(const [method,path] of [['HEAD','/'],['GET','/index.html'],['GET','/?map=1']]){
    const response=await new Promise((resolve,reject)=>{
      const req=request({host:'127.0.0.1',port,servername:'localhost',ca:readFileSync(env.ATLAS_TLS_CERT),
        agent:false,method,path,headers:{authorization}},resolve);
      req.setTimeout(10000,()=>req.destroy(Error('HTTPS request timeout')));
      req.once('error',reject);req.end();
    });
    const chunks=[];
    for await(const chunk of response)chunks.push(chunk);
    assert.equal(response.statusCode,200);
    assert.equal(Number(response.headers['content-length']),expected.length,'private host serves a different model');
    if(method==='GET')assert(Buffer.concat(chunks).equals(expected),'served map differs from office-map.html');
    else assert.equal(chunks.length,0);
  }
  console.log('PASS private HTTPS server delivers current offline model');
}finally{
  if(server&&server.exitCode===null&&server.signalCode===null){const exited=once(server,'exit');server.kill();await exited}
  rmSync(dir,{recursive:true,force:true,maxRetries:3});
}
