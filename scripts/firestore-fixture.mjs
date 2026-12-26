// The synthetic identities in these tests are used exclusively by the local emulator.
import assert from 'node:assert/strict';
const root='projects/demo-atlas/databases/(default)/documents',url='http://127.0.0.1:18961/v1/'+root;
function token(uid){return [{alg:'none',typ:'JWT'},{aud:'demo-atlas',iss:'https://securetoken.google.com/demo-atlas',sub:uid,user_id:uid,email_verified:uid!=='unverified',iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+1800,firebase:{sign_in_provider:'password'}}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.'}
async function call(path,uid,body,expected=200){
 const r=await fetch(url+path,{redirect:'error',signal:AbortSignal.timeout(15000),method:!body?'GET':path===':commit'?'POST':'PATCH',headers:{'Content-Type':'application/json',...(uid?{Authorization:'Bearer '+(uid==='owner'?uid:token(uid))}:{})},body:body&&JSON.stringify(body)});
 const data=await r.json();assert.equal(r.status,expected,JSON.stringify(data).slice(0,800));return data;
}
export {url,token,call};
