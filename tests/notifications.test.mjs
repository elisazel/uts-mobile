import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initialState, getSummary} from '../app/src/main/assets/web/core.mjs';
import {parseBankDemoNotification,ingestNotification,confirmDraft} from '../app/src/main/assets/web/notifications.mjs';
const fixtures=JSON.parse(readFileSync(new URL('../fixtures/notifications.json',import.meta.url),'utf8'));
for(const f of fixtures) test('parser: '+f.text,()=>assert.equal(parseBankDemoNotification(f.text)?.amount??null,f.amount));
const prefs={enabled:true,granted:true,enabledAt:1000,sourceEnabled:true};
const event={key:'event1',sourcePackage:'id.ac.unsia.bankdemo',postTime:2000,text:fixtures[0].text};
test('disabled, ungranted, unselected and old notifications are ignored before text access',()=>{
 for(const p of [{...prefs,enabled:false},{...prefs,granted:false},{...prefs,sourceEnabled:false},{...prefs,enabledAt:3000}]) {
  const e={...event}; Object.defineProperty(e,'text',{get(){throw Error('text should not be read');}});
  assert.deepEqual(ingestNotification([],e,p),[]);
 }
});
test('only supported source is processed',()=>assert.deepEqual(ingestNotification([],{...event,sourcePackage:'other.app'},prefs),[]));
test('updates deduplicate but independent equal payments survive',()=>{
 let ds=ingestNotification([],event,prefs); ds=ingestNotification(ds,event,prefs); assert.equal(ds.length,1);
 ds=ingestNotification(ds,{...event,key:'event2'},prefs); assert.equal(ds.length,2);
 assert.ok(!JSON.stringify(ds).includes('Kantin'));
});
test('drafts do not change balance; confirmation is exactly once',()=>{
 const drafts=ingestNotification([],event,prefs); const state=initialState(); assert.equal(getSummary(state,'2026-12-16').balance,0);
 let out=confirmDraft(state,drafts,drafts[0].id,{category:'makan',date:'2026-12-16',amount:25000},'2026-12-16');
 assert.equal(getSummary(out.state,'2026-12-16').balance,-25000);
 out=confirmDraft(out.state,out.drafts,drafts[0].id,{category:'makan',date:'2026-12-16',amount:25000},'2026-12-16');
 assert.equal(out.state.transactions.length,1);
});
