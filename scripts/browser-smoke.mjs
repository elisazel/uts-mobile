import {spawn} from 'node:child_process';import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),out=resolve(root,'artifacts/screenshots');
await mkdir(out,{recursive:true});const profile=await mkdtemp(resolve(tmpdir(),'uangkos-chrome-'));
const chrome=process.env.CHROME_PATH??(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'google-chrome');
const child=spawn(chrome,['--headless=new','--no-sandbox','--disable-gpu','--disable-background-networking','--disable-extensions','--no-first-run','--no-default-browser-check','--allow-file-access-from-files','--remote-debugging-pipe','--user-data-dir='+profile],{stdio:['ignore','ignore','pipe','pipe','pipe']});
let stderr='',buf='',seq=0,session;const pending=new Map(),errors=[];
child.stderr.on('data',b=>stderr+=b.toString());
child.on('error',error=>{for(const p of pending.values())p.reject(error);pending.clear();});
child.on('exit',code=>{for(const p of pending.values())p.reject(Error(`Chrome exited ${code}: ${stderr.slice(-1200)}`));pending.clear();});
child.stdio[4].on('data',chunk=>{buf+=chunk;let pos;while((pos=buf.indexOf('\0'))>=0){const raw=buf.slice(0,pos);buf=buf.slice(pos+1);if(!raw)continue;const event=JSON.parse(raw);if(event.id){const p=pending.get(event.id);if(p){clearTimeout(p.timer);pending.delete(event.id);event.error?p.reject(Error(JSON.stringify(event.error))):p.resolve(event.result);}}else if(event.method==='Runtime.exceptionThrown')errors.push(event.params.exceptionDetails);}});
function send(method,params={},attach=true){return new Promise((resolve,reject)=>{const id=++seq;const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method+' '+stderr.slice(-800)));},12000);pending.set(id,{resolve,reject,timer});child.stdio[3].write(JSON.stringify({id,method,params,...(attach&&session?{sessionId:session}:{})})+'\0');});}
async function evaluate(expression){const value=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(value.exceptionDetails)throw Error(JSON.stringify(value.exceptionDetails));return value.result.value;}
async function wait(expression){for(let i=0;i<50;i++){if(await evaluate(expression))return;await new Promise(r=>setTimeout(r,100));}throw Error('UI condition timed out: '+expression);}
async function click(selector){assert.ok(await evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`),'missing '+selector);await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);}
async function fill(selector,value){await evaluate(`document.querySelector(${JSON.stringify(selector)}).value=${JSON.stringify(value)}`);}
async function submit(selector){await evaluate(`document.querySelector(${JSON.stringify(selector)}).requestSubmit()`);await new Promise(r=>setTimeout(r,30));}
async function go(route){await evaluate(`location.hash=${JSON.stringify(route)}`);await wait(`document.querySelector('#app').textContent.includes(${JSON.stringify(({notifications:'Deteksi notifikasi',drafts:'Periksa sebelum',transactions:'Catatan uangmu',planner:'Rencanakan sampai',budgets:'Beri uangmu arah',assistant:'Asisten hematmu',dashboard:'Halo,',settings:'Pengaturan'})[route])})`);}
const snapshot=()=>evaluate(`JSON.parse(localStorage.getItem('uangkos-v1'))`);
let count=0;function pass(name){count++;console.log('PASS',name);}
try{
 const target=await send('Target.createTarget',{url:'about:blank'},false);session=(await send('Target.attachToTarget',{targetId:target.targetId,flatten:true},false)).sessionId;
 await send('Page.enable');await send('Runtime.enable');await send('Emulation.setDeviceMetricsOverride',{width:1350,height:1000,deviceScaleFactor:1,mobile:false});
 const url=pathToFileURL(resolve(root,'app/src/main/assets/web/index.html')).href;
 await send('Page.navigate',{url});await wait(`!!document.querySelector('[data-test="balance"]')`);pass('app loads without external assets');
 await click('[data-action="sample"]');await click('[data-action="do-sample"]');assert.match(await evaluate(`document.querySelector('[data-test="daily-limit"]').textContent`),/30\.000/);pass('sample balance and daily estimate');
 await click('[data-action="add-transaction"]');await fill('#f-amount','25.000');await fill('#f-note','<img src=x onerror="window.XSS=true">');await submit('#transaction-form');assert.equal((await snapshot()).state.transactions.length,6);assert.ok(!await evaluate('window.XSS'));pass('expense creation and HTML escaping');
 const id=(await snapshot()).state.transactions.at(-1).id;await go('transactions');await click(`[data-id="${id}"]`);await fill('#f-amount','40.000');await submit('#transaction-form');assert.equal((await snapshot()).state.transactions.at(-1).amount,40000);pass('expense editing');
 await click(`[data-id="${id}"]`);await click('[data-action="delete-transaction"]');await click('[data-action="do-delete-transaction"]');assert.equal((await snapshot()).state.transactions.length,5);pass('expense deletion');
 await go('planner');await click('[data-action="pay-bill"]');await submit('#pay-form');assert.ok((await snapshot()).state.bills[0].paymentTransactionId);assert.match(await evaluate(`document.querySelector('[data-test="planner-daily"]').textContent`),/30\.000/);pass('bill payment does not reserve twice');
 await go('notifications');assert.equal((await snapshot()).notification.enabled,false);await click('#detect-switch');await click('#disclosure-form input[name="consent"]');await submit('#disclosure-form');assert.equal((await snapshot()).notification.enabled,true);pass('explicit opt-in and source selection');
 await click('[data-kind="valid"]');await go('drafts');assert.equal((await snapshot()).drafts.length,1);await click('[data-action="review-draft"]');await submit('#draft-form');assert.equal((await snapshot()).drafts[0].status,'CONFIRMED');pass('notification draft confirmation');
 await go('notifications');await click('[data-kind="duplicate"]');assert.equal((await snapshot()).drafts.length,1);await click('#detect-switch');await click('[data-kind="valid"]');assert.equal((await snapshot()).drafts.length,1);pass('duplicate and OFF notification handling');
 await go('budgets');await click('[data-action="budget"][data-id="makan"]');await fill('#f-amount','100.000');await submit('#budget-form');assert.ok(Object.values((await snapshot()).state.budgets).includes(100000));pass('monthly budget editing');
 await go('assistant');assert.equal(await evaluate(`document.querySelector('#analyze-button').disabled`),true);await click('#ai-consent');assert.equal(await evaluate(`document.querySelector('#analyze-button').disabled`),false);pass('AI requires per-request consent');
 await go('dashboard');await go('settings');await click('[data-action="sample"]');await click('[data-action="do-sample"]');await go('dashboard');
 await send('Page.reload');await wait(`!!document.querySelector('[data-test="balance"]')`);assert.equal((await snapshot()).state.transactions.length,5);pass('durable browser persistence after reload');
 let shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});await writeFile(resolve(out,'dashboard-desktop.png'),Buffer.from(shot.data,'base64'));
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await new Promise(r=>setTimeout(r,150));assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),true);shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});await writeFile(resolve(out,'dashboard-mobile.png'),Buffer.from(shot.data,'base64'));pass('mobile layout has no horizontal overflow');
 await go('notifications');shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});await writeFile(resolve(out,'notification-settings-mobile.png'),Buffer.from(shot.data,'base64'));
 assert.equal(errors.length,0,JSON.stringify(errors));console.log(`${count} browser flows passed. Screenshots: ${out}`);
}finally{
 for(const p of pending.values())clearTimeout(p.timer);pending.clear();child.kill();await new Promise(r=>setTimeout(r,200));await rm(profile,{recursive:true,force:true,maxRetries:3}).catch(()=>{});
}
