import test from 'node:test';
import assert from 'node:assert/strict';
import {BrowserStore} from '../app/src/main/assets/web/storage.mjs';
import {initialState,reduce} from '../app/src/main/assets/web/core.mjs';
const local=()=>{const values=new Map();return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};};
test('browser saves durable state and rejects stale revisions',()=>{
 const storage=local(),one=new BrowserStore(storage),two=new BrowserStore(storage); const a=one.snapshot(),b=two.snapshot();
 const s=reduce(a.state,{type:'saveTransaction',payload:{id:'a',type:'income',amount:100000,date:'2026-12-16',category:'kiriman'}},'2026-12-16');
 one.save(a.revision,s); assert.equal(two.snapshot().state.transactions.length,1);
 assert.throws(()=>two.save(b.revision,initialState()),/berubah/);
});
test('off prevents simulation drafts, accepted draft is stored atomically, deletion does not reimport',()=>{
 const store=new BrowserStore(local());store.simulate('valid');assert.equal(store.snapshot().drafts.length,0);
 store.configure({enabled:true,granted:true,sourceEnabled:true,disclosed:true});store.simulate('valid');
 const snap=store.snapshot(),id=snap.drafts[0].id;assert.equal(snap.state.transactions.length,0);
 store.confirm(id,{amount:25000,category:'makan',date:'2026-12-16'},'2026-12-16');
 store.confirm(id,{amount:25000,category:'makan',date:'2026-12-16'},'2026-12-16');
 assert.equal(store.snapshot().state.transactions.length,1);
 store.configure({enabled:false});store.simulate('valid');assert.equal(store.snapshot().drafts.length,1);
});
test('corrupt data is not silently erased',()=>{
 const storage=local();storage.setItem('uangkos-v1','not-json');assert.throws(()=>new BrowserStore(storage).snapshot(),/rusak/);assert.equal(storage.getItem('uangkos-v1'),'not-json');
});
test('reset clears consent, drafts and financial records',()=>{
 const store=new BrowserStore(local());store.configure({enabled:true,granted:true,sourceEnabled:true,disclosed:true});store.simulate('valid');store.reset();
 const snap=store.snapshot();assert.equal(snap.notification.enabled,false);assert.equal(snap.drafts.length,0);assert.equal(snap.state.transactions.length,0);
});
test('reset prevents an in-flight rate from repopulating cache',async()=>{
 const original=globalThis.fetch;let finish;
 globalThis.fetch=()=>new Promise(resolve=>finish=resolve);
 try{const store=new BrowserStore(local()),request=store.rate();store.reset();finish(new Response(JSON.stringify({base:'USD',quote:'IDR',rate:16500,date:'2026-12-16'})));await assert.rejects(request);assert.equal(store.snapshot().rate,null);}
 finally{globalThis.fetch=original;}
});
test('reset during config loading prevents later AI POST',async()=>{
 const original=globalThis.fetch;let finish,posts=0;
 globalThis.fetch=path=>String(path).endsWith('/api/config')?new Promise(resolve=>finish=resolve):(posts++,Promise.resolve(new Response(JSON.stringify({summary:'x',suggestions:[],limitations:''}))));
 try{const store=new BrowserStore(local()),request=store.analyze({},true);store.reset();finish(new Response(JSON.stringify({clientToken:'old'})));await assert.rejects(request);assert.equal(posts,0);}
 finally{globalThis.fetch=original;}
});
test('server token rotation refreshes config once without losing consent',async()=>{
 const original=globalThis.fetch;let configs=0,posts=0;
 globalThis.fetch=async(path,options)=>String(path).endsWith('/api/config')?new Response(JSON.stringify({clientToken:++configs===1?'old':'new'})):(++posts===1?new Response(JSON.stringify({error:'expired'}),{status:401}):new Response(JSON.stringify({summary:'Sesuai ringkasan.',suggestions:[],limitations:'Contoh uji.'})));
 try{const result=await new BrowserStore(local()).analyze({},true);assert.equal(configs,2);assert.equal(posts,2);assert.equal(result.summary,'Sesuai ringkasan.');}
 finally{globalThis.fetch=original;}
});
