import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState, reduce, getSummary, parseMoney, toAiPayload, makeDemo, addDays, convertUsd} from '../app/src/main/assets/web/core.mjs';
const today='2026-12-16';
const act=(s,type,payload)=>reduce(s,{type,payload},today);
const tx=(id,type,amount,category='makan',date=today)=>({id,type,amount,category: type==='income'?'kiriman':category,date,note:''});

test('rupiah parsing is strict and integer based',()=>{
 assert.equal(parseMoney('Rp25.000'),25000); assert.equal(parseMoney('25000'),25000); assert.equal(parseMoney('0'),0);
 for(const x of ['-1','25.00','1,5','1e6','Infinity','<script>','', '9999999999999']) assert.throws(()=>parseMoney(x));
});
test('currency estimates round decimal products exactly and reject malformed inputs',()=>{
 assert.equal(convertUsd('10','16500'),165000);assert.equal(convertUsd('1,23','16250.5'),19988);assert.equal(convertUsd('0.01','16550'),166);
 for(const value of ['-1','0','1e2','1.234','<script>'])assert.throws(()=>convertUsd(value,'16500'));
 assert.throws(()=>convertUsd('10','-1'));
});
test('demo produces 700k balance, 300k available and 30k/day',()=>{
 const s=getSummary(makeDemo(today),today); assert.equal(s.balance,700000); assert.equal(s.available,300000); assert.equal(s.dailyLimit,30000); assert.equal(s.days,10);
});
test('income and expenses update and delete consistently',()=>{
 let s=act(initialState(),'saveTransaction',tx('a','income',100000));
 s=act(s,'saveTransaction',tx('b','expense',20000)); assert.equal(getSummary(s,today).balance,80000);
 s=act(s,'saveTransaction',tx('b','expense',30000)); assert.equal(getSummary(s,today).balance,70000);
 s=act(s,'deleteTransaction',{id:'b'}); assert.equal(getSummary(s,today).balance,100000);
});
test('rejects zero, negative, future and unknown category transactions',()=>{
 for(const t of [tx('a','expense',0),tx('a','expense',-1),tx('a','expense',1,'x'),tx('a','expense',1,'makan','2026-12-17'),tx('a','expense',1,'makan','2026-02-30')]) assert.throws(()=>act(initialState(),'saveTransaction',t));
});
test('budgets are monitoring limits and never reduce balance',()=>{
 let s=act(initialState(),'saveTransaction',tx('a','income',100000));
 s=act(s,'setBudget',{period:'2026-12',category:'makan',amount:0});
 const summary=getSummary(s,today); assert.equal(summary.balance,100000); assert.equal(summary.categories.find(x=>x.id==='makan').ratio,0);
});
test('paying bills reserves no money twice and is idempotent',()=>{
 let s=makeDemo(today); s=act(s,'payBill',{id:'bill-demo',transactionId:'pay1',date:today});
 assert.equal(getSummary(s,today).balance,400000); assert.equal(getSummary(s,today).unpaidBills,0); assert.equal(getSummary(s,today).available,300000);
 s=act(s,'payBill',{id:'bill-demo',transactionId:'pay2',date:today}); assert.equal(s.transactions.filter(x=>x.source==='bill').length,1);
 s=act(s,'deleteTransaction',{id:'pay1'}); assert.equal(getSummary(s,today).balance,700000); assert.equal(getSummary(s,today).unpaidBills,300000);
});
test('cannot edit paid bill value without reopening payment',()=>{
 let s=act(makeDemo(today),'payBill',{id:'bill-demo',transactionId:'pay1',date:today});
 assert.throws(()=>act(s,'saveBill',{...s.bills[0],amount:500000}));
});
test('only bills due before next income reserve funds, including overdue ones',()=>{
 let s=makeDemo(today); s=act(s,'saveBill',{id:'later',title:'Nanti',amount:50000,dueDate:'2026-12-26'});
 assert.equal(getSummary(s,today).unpaidBills,300000);
});
test('deficit stays negative and missing or expired dates have no daily limit',()=>{
 let s=act(initialState(),'settings',{openingBalance:50000,reserve:100000,nextIncomeDate:'2026-12-26'});
 assert.equal(getSummary(s,today).available,-50000); assert.equal(getSummary(s,today).dailyLimit,null);
 assert.equal(getSummary(initialState(),today).days,null); assert.equal(getSummary(s,'2026-12-27').days,null);
 assert.throws(()=>act(s,'settings',{openingBalance:0,reserve:0,nextIncomeDate:today}));
});
test('an expired income date never hides unpaid bills from available funds',()=>{
 let s=makeDemo(today);s=act(s,'saveBill',{id:'new-bill',title:'Kewajiban berikutnya',amount:50000,dueDate:'2026-12-30'});
 const result=getSummary(s,'2026-12-27');assert.equal(result.days,null);assert.equal(result.unpaidBills,350000);
});
test('local calendar day arithmetic handles year and leap boundaries',()=>{
 assert.equal(addDays('2026-12-31',1),'2027-01-01'); assert.equal(addDays('2028-02-28',1),'2028-02-29');
});
test('AI receives aggregates only, never notes or bill titles',()=>{
 let s=makeDemo(today); s.transactions[0].note='Nama rahasia dan rekening 1234';
 const payload=toAiPayload(s,today,'2026-12'); const raw=JSON.stringify(payload);
 assert.equal(payload.balanceIdr,700000); assert.equal(payload.dailyLimitIdr,30000); assert.ok(!raw.includes('rahasia')); assert.ok(!raw.includes('Internet kos'));
 assert.ok(payload.categories.every(x=>Object.keys(x).sort().join(',')==='budgetIdr,id,spentIdr'));
});
