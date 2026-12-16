import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {JSDOM}=require(process.env.UANGKOS_JSDOM_PATH||'jsdom');
const html=await readFile(new URL('../app/src/main/assets/web/index.html',import.meta.url),'utf8');
const dom=new JSDOM(html,{url:'https://uangkos.test/'});const win=dom.window;
// jsdom does not implement dialog UI/layout. These shims only model open/close state.
win.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};win.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};win.scrollTo=()=>{};
for(const [key,value] of Object.entries({window:win,document:win.document,navigator:win.navigator,location:win.location,localStorage:win.localStorage,FormData:win.FormData,Event:win.Event}))Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});
let aiCalls=0;globalThis.fetch=async path=>{if(String(path).endsWith('/api/config'))return new Response(JSON.stringify({clientToken:'test'}));aiCalls++;return new Response(JSON.stringify({error:'Layanan AI belum dikonfigurasi.'}),{status:503});};
await import('../app/src/main/assets/web/app.mjs');
const $=s=>win.document.querySelector(s),tick=()=>new Promise(r=>setTimeout(r,20));
const click=async s=>{assert.ok($(s),'missing '+s);$(s).click();await tick();};
const fill=(s,v)=>{assert.ok($(s),'missing '+s);$(s).value=v;};
const submit=async s=>{$(s).dispatchEvent(new win.Event('submit',{bubbles:true,cancelable:true}));await tick();};
const go=async route=>{win.location.hash=route;await tick();};
const snapshot=()=>JSON.parse(win.localStorage.getItem('uangkos-v1'));
test('UI flows on actual application modules (DOM, not browser rendering)',async t=>{
 await t.test('empty state and explicit sample loading',async()=>{assert.match($('[data-test="balance"]').textContent,/0/);await click('[data-action="sample"]');await click('[data-action="do-sample"]');assert.equal(snapshot().state.transactions.length,5);assert.match($('[data-test="daily-limit"]').textContent,/30\.000/);});
 let id;
 await t.test('create expense and escape notes as literal text',async()=>{await click('[data-action="add-transaction"]');fill('#f-amount','25.000');fill('#f-note','<img src=x onerror="window.XSS=true">');await submit('#transaction-form');assert.equal(snapshot().state.transactions.length,6);assert.equal($('#app img'),null);id=snapshot().state.transactions.at(-1).id;});
 await t.test('edit transaction retains identity',async()=>{await go('transactions');await click(`[data-id="${id}"]`);fill('#f-amount','40.000');await submit('#transaction-form');assert.equal(snapshot().state.transactions.find(t=>t.id===id).amount,40000);});
 await t.test('delete transaction and return to original balance',async()=>{await click(`[data-id="${id}"]`);await click('[data-action="delete-transaction"]');await click('[data-action="do-delete-transaction"]');assert.equal(snapshot().state.transactions.length,5);await go('dashboard');assert.match($('[data-test="balance"]').textContent,/700\.000/);});
 await t.test('income tab and invalid zero input',async()=>{await click('[data-action="add-transaction"]');await click('[data-action="tx-type"][data-value="income"]');assert.equal($('#f-category').value,'kiriman');fill('#f-amount','0');await submit('#transaction-form');assert.match($('.form-error').textContent,/Nominal/);assert.ok($('#modal').open);await click('[data-action="close"]');});
 await t.test('pay bill once without reducing daily allocation twice',async()=>{await go('planner');await click('[data-action="pay-bill"]');await submit('#pay-form');assert.ok(snapshot().state.bills[0].paymentTransactionId);assert.match($('[data-test="planner-daily"]').textContent,/30\.000/);});
 await t.test('toggle requires disclosure and explicitly enables simulation',async()=>{await go('notifications');assert.equal(snapshot().notification.enabled,false);await click('#detect-switch');assert.ok($('#disclosure-form'));await click('[name="consent"]');await submit('#disclosure-form');assert.equal(snapshot().notification.enabled,true);assert.equal(snapshot().notification.sourceEnabled,true);});
 await t.test('draft creation and manual confirmation',async()=>{await click('[data-kind="valid"]');assert.equal(snapshot().drafts.length,1);const before=snapshot().state.transactions.length;assert.equal(before,6);await go('drafts');await click('[data-action="review-draft"]');await submit('#draft-form');assert.equal(snapshot().drafts[0].status,'CONFIRMED');assert.equal(snapshot().state.transactions.length,before+1);});
 await t.test('duplicates and OFF do not create extra drafts',async()=>{await go('notifications');await click('[data-kind="duplicate"]');assert.equal(snapshot().drafts.length,1);await click('#detect-switch');assert.equal(snapshot().notification.enabled,false);await click('[data-kind="valid"]');assert.equal(snapshot().drafts.length,1);});
 await t.test('budget editing uses selected month',async()=>{await go('budgets');await click('[data-action="budget"][data-id="makan"]');fill('#f-amount','100.000');await submit('#budget-form');assert.ok(Object.values(snapshot().state.budgets).includes(100000));});
 await t.test('AI default disabled, explicit consent, failure without fabricated advice',async()=>{await go('assistant');assert.equal($('#analyze-button').disabled,true);await click('#ai-consent');assert.equal($('#analyze-button').disabled,false);await click('#analyze-button');await tick();assert.equal(aiCalls,1);assert.match($('#ai-output').textContent,/belum dikonfigurasi/);assert.equal($('#ai-consent').checked,false);assert.equal($('#analyze-button').disabled,true);});
 await t.test('exchange opens without losing form entries',async()=>{await go('transactions');await click('[data-action="add-transaction"]');fill('#f-amount','30.000');fill('#f-note','Tetap tersimpan');await click('[data-action="exchange"]');assert.ok($('#exchange-form'));await click('[data-action="back-transaction"]');assert.equal($('#f-note').value,'Tetap tersimpan');assert.equal($('#f-amount').value,'Rp30.000');await click('[data-action="close"]');});
 await t.test('reset requires confirmation and clears detection and finances',async()=>{await go('settings');await click('[data-action="reset"]');assert.ok(snapshot().state.transactions.length>0);await click('[data-action="do-reset"]');await tick();assert.equal(snapshot(),null);assert.match($('[data-test="balance"]').textContent,/0/);});
});
test('exported standalone HTML executes the bundled real interface without imports',async()=>{
 const html=await readFile(new URL('../preview.html',import.meta.url),'utf8');
 assert.ok(!html.includes('src="app.mjs"'));
 const bundled=new JSDOM(html,{url:'https://offline.uangkos.test/',runScripts:'dangerously',beforeParse(w){w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};w.scrollTo=()=>{};}});
 try{const doc=bundled.window.document;assert.match(doc.querySelector('[data-test="balance"]').textContent,/0/);doc.querySelector('[data-action="sample"]').click();doc.querySelector('[data-action="do-sample"]').click();assert.match(doc.querySelector('[data-test="daily-limit"]').textContent,/30\.000/);assert.equal(bundled.window.UANGKOS_STANDALONE,true);}
 finally{bundled.window.close();}
});
