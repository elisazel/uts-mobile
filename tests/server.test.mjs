import test from 'node:test';import assert from 'node:assert/strict';
import {createApp} from '../server/server.mjs';
import {validatePayload,validateAdvice} from '../server/ai.mjs';
import {makeDemo,toAiPayload} from '../app/src/main/assets/web/core.mjs';
import {Readable} from 'node:stream';
const payload=()=>toAiPayload(makeDemo('2026-12-16'),'2026-12-16');
test('AI validates and bounds aggregates, rejecting unexpected private fields',()=>{
 assert.equal(validatePayload(payload()).dailyLimitIdr,30000);
 assert.throws(()=>validatePayload({...payload(),note:'rekening rahasia'}));
 assert.throws(()=>validatePayload({...payload(),balanceIdr:NaN}));
 assert.throws(()=>validatePayload({...payload(),dailyLimitIdr:999999}));
 assert.throws(()=>validatePayload({...payload(),categories:[{id:'Nama Rahasia',spentIdr:1,budgetIdr:1}]}));
});
test('AI rejects malformed, dangerous and invented-currency output',()=>{
 assert.equal(validateAdvice({summary:'Batas harian Rp30.000.',suggestions:['Tinjau hiburan tambahan.'],limitations:'Berdasarkan catatanmu.'},payload()).suggestions.length,1);
 for(const output of [{summary:'Coba pinjol',suggestions:['pinjol'],limitations:''},{summary:'Saldo Rp999.999.',suggestions:[],limitations:''},{summary:'x',suggestions:['a','b','c','d'],limitations:''}])assert.throws(()=>validateAdvice(output,payload()));
});
// Run the actual route handler in-process: the managed environment prohibits listening sockets.
async function serve(options,fn){const app=createApp(options);const request=async(path,init={})=>{
 const req=Readable.from(init.body?[Buffer.from(init.body)]:[]);req.method=init.method??'GET';req.url=path;req.headers={host:'127.0.0.1',...Object.fromEntries(Object.entries(init.headers??{}).map(([k,v])=>[k.toLowerCase(),v]))};
 let status=200,headers={};let resolve;const result=new Promise(r=>resolve=r);
 const res={headersSent:false,writeHead(s,h){status=s;headers=h;this.headersSent=true;},end(value=''){resolve(new Response(value,{status,headers}));}};
 await app.handler(req,res);return result;
};await fn(request,app.token);}
const post=(request,token,body)=>request('/api/analyze',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify(body)});
test('preview exposes local assets, but not .env or private files',()=>serve({},async request=>{
 assert.equal((await request('/')).status,200);assert.equal((await request('/.env')).status,404);assert.equal((await request('/server/ai.mjs')).status,404);
 assert.ok((await (await request('/api/config')).json()).clientToken);
}));
test('missing auth or consent never reaches Gemini',()=>serve({apiKey:'test-key',model:'gemini-test',fetchImpl:()=>{throw Error('should not call');}},async(url,token)=>{
 assert.equal((await post(url,'bad',{consent:true,payload:payload()})).status,401);
 assert.equal((await post(url,token,{consent:false,payload:payload()})).status,400);
}));
test('missing API configuration reports unavailable without fake advice',()=>serve({},async(url,token)=>{
 const r=await post(url,token,{consent:true,payload:payload()});assert.equal(r.status,503);assert.match((await r.json()).error,/dikonfigurasi/);
}));
test('configured Gemini proxy sends only sanitized aggregates and no key to client',()=>{
 let sent;
 return serve({apiKey:'secret-server-only',model:'gemini-test',fetchImpl:async(url,opts)=>{sent={url,opts};return new Response(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({summary:'Estimasi Rp30.000 per hari.',suggestions:['Tinjau hiburan.'],limitations:'Data tercatat saja.'})}]}}]}));}},async(url,token)=>{
  const r=await post(url,token,{consent:true,payload:payload()});assert.equal(r.status,200);const out=await r.text();assert.ok(!out.includes('secret-server-only'));assert.equal(sent.opts.headers['x-goog-api-key'],'secret-server-only');assert.ok(!sent.opts.body.includes('Internet kos'));
 });
});
test('network failure is an explicit gateway error',()=>serve({apiKey:'x',model:'gemini-test',fetchImpl:async()=>{throw Error('network');}},async(url,token)=>{
 assert.equal((await post(url,token,{consent:true,payload:payload()})).status,502);
}));
test('Frankfurter proxy validates currency, positive rate and date',()=>serve({fetchImpl:async()=>new Response(JSON.stringify({base:'USD',quote:'IDR',rate:16500,date:'2026-12-16'}))},async request=>{
 const r=await request('/api/rate');assert.equal(r.status,200);assert.equal((await r.json()).rate,16500);
}));
test('malformed rates and cross-origin requests are rejected',()=>serve({fetchImpl:async()=>new Response(JSON.stringify({base:'USD',quote:'XXX',rate:-1,date:'bad'}))},async request=>{
 assert.equal((await request('/api/rate')).status,502);
 assert.equal((await request('/api/config',{headers:{Origin:'https://other.example'}})).status,403);
}));
