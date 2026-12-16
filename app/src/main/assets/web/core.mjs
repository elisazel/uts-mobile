export const MAX_AMOUNT=999999999999;
export const CATEGORIES=[
 {id:'makan',name:'Makan & minum',icon:'food',color:'#e8a45b'},
 {id:'transportasi',name:'Transportasi',icon:'bus',color:'#638dca'},
 {id:'kos',name:'Tempat tinggal',icon:'home',color:'#b396cb'},
 {id:'tagihan',name:'Tagihan',icon:'receipt',color:'#77b2a5'},
 {id:'kuliah',name:'Kebutuhan kuliah',icon:'book',color:'#6fa6ba'},
 {id:'hiburan',name:'Hiburan',icon:'sparkles',color:'#d48c9d'},
 {id:'kesehatan',name:'Kesehatan',icon:'heart',color:'#a0b76d'},
 {id:'lainnya',name:'Lainnya',icon:'grid',color:'#9eaaa6'}
];
export const INCOME_CATEGORIES=[{id:'kiriman',name:'Uang kiriman'},{id:'beasiswa',name:'Beasiswa'},{id:'kerja',name:'Kerja / freelance'},{id:'lainnya_masuk',name:'Pemasukan lain'}];
export const clone=x=>JSON.parse(JSON.stringify(x));
const check=(condition,message)=>{if(!condition)throw Error(message);};
export function localDate(d=new Date()) {return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
export function isDate(value) {
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const d=new Date(value+'T00:00:00Z'); return !Number.isNaN(d.valueOf())&&d.toISOString().slice(0,10)===value&&value>='2000-01-01'&&value<='2100-12-31';
}
export function addDays(date,n){check(isDate(date),'Tanggal tidak valid.'); const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
export function moneyNumber(value,zero=false) {check(Number.isSafeInteger(value)&&value>=(zero?0:1)&&value<=MAX_AMOUNT,'Nominal harus berupa rupiah bulat yang valid.');return value;}
export function parseMoney(text) {
 if(typeof text==='number')return moneyNumber(text,true);
 const s=String(text).trim().replace(/^Rp\s*/i,'');
 check(/^(?:0|[1-9]\d*|[1-9]\d{0,2}(?:\.\d{3})+)(?:,00)?$/.test(s),'Gunakan nominal rupiah bulat, misalnya 25.000.');
 return moneyNumber(Number(s.replace(/,00$/,'').replace(/\./g,'')),true);
}
export function convertUsd(usd,rate){
 const a=String(usd).replace(',','.'),b=String(rate);
 check(/^(?:0|[1-9]\d{0,5})(?:\.\d{1,2})?$/.test(a)&&Number(a)>0,'Harga USD harus positif dengan maksimal dua angka desimal.');
 check(/^\d{1,10}(?:\.\d{1,12})?$/.test(b)&&Number(b)>0&&Number(b)<=1e9,'Kurs tidak valid.');
 check(typeof BigInt==='function','Perbarui Android System WebView untuk kalkulator kurs.');
 const [whole,cents='']=a.split('.'),[rw,rf='']=b.split('.');
 const usdCents=BigInt(whole)*BigInt(100)+BigInt(cents.padEnd(2,'0'));
 const numerator=usdCents*BigInt(rw+rf),denominator=BigInt(100)*BigInt(10)**BigInt(rf.length);
 return moneyNumber(Number((numerator+denominator/BigInt(2))/denominator));
}
export function initialState(){return {version:1,settings:{openingBalance:0,reserve:0,nextIncomeDate:null},transactions:[],budgets:{},bills:[]};}
const validId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const validPeriod=x=>typeof x==='string'&&/^20\d{2}-(0[1-9]|1[0-2])$/.test(x);
function normalizeTx(p,today,previous=null){
 check(validId(p.id),'ID transaksi tidak valid.');
 check(p.type==='income'||p.type==='expense','Jenis transaksi tidak valid.');
 moneyNumber(p.amount);
 check((p.type==='income'?INCOME_CATEGORIES:CATEGORIES).some(x=>x.id===p.category),'Pilih kategori yang sesuai.');
 check(isDate(p.date)&&p.date<=today,'Tanggal transaksi harus valid dan tidak melebihi hari ini.');
 const note=String(p.note??'').trim();check(note.length<=200,'Catatan maksimal 200 karakter.');
 const tx={id:p.id,type:p.type,amount:p.amount,category:p.category,date:p.date,note,source:previous?.source??p.source??'manual'};
 check(['manual','bill','notification'].includes(tx.source),'Sumber transaksi tidak valid.');
 if(previous?.sourceDraftId??p.sourceDraftId)tx.sourceDraftId=previous?.sourceDraftId??p.sourceDraftId;
 if(previous?.billId??p.billId)tx.billId=previous?.billId??p.billId;
 const fx=p.fx??previous?.fx;
 if(fx){check(fx.base==='USD'&&fx.quote==='IDR'&&Number(fx.rate)>0&&Number.isFinite(Number(fx.rate))&&isDate(fx.date)&&Number(fx.amount)>0,'Informasi kurs tidak valid.');tx.fx={base:'USD',quote:'IDR',rate:String(fx.rate),date:fx.date,amount:String(fx.amount)};}
 return tx;
}
export function validateState(s){
 check(s&&s.version===1&&s.settings&&Array.isArray(s.transactions)&&Array.isArray(s.bills)&&s.budgets&&typeof s.budgets==='object'&&!Array.isArray(s.budgets),'Data lokal tidak dapat dibaca.');
 check(s.transactions.length<=5000&&s.bills.length<=1000,'Batas jumlah catatan tercapai.');
 moneyNumber(s.settings.openingBalance,true);moneyNumber(s.settings.reserve,true);
 check(s.settings.nextIncomeDate===null||isDate(s.settings.nextIncomeDate),'Tanggal pemasukan tidak valid.');
 const ids=new Set(),drafts=new Set();
 for(const tx of s.transactions){normalizeTx(tx,'2100-12-31',tx);check(!ids.has(tx.id),'ID transaksi ganda.');ids.add(tx.id);if(tx.sourceDraftId){check(!drafts.has(tx.sourceDraftId),'Draf sudah dicatat.');drafts.add(tx.sourceDraftId);}}
 const bills=new Set(),payments=new Set();
 for(const b of s.bills){check(validId(b.id)&&!bills.has(b.id)&&typeof b.title==='string'&&b.title.length>0&&b.title.length<=80&&isDate(b.dueDate),'Tagihan tidak valid.');moneyNumber(b.amount);bills.add(b.id);if(b.paymentTransactionId){check(ids.has(b.paymentTransactionId)&&!payments.has(b.paymentTransactionId),'Tautan pembayaran tidak valid.');const t=s.transactions.find(x=>x.id===b.paymentTransactionId);check(t.type==='expense'&&t.amount===b.amount,'Nilai pembayaran tagihan tidak sesuai.');payments.add(b.paymentTransactionId);}}
 for(const [key,val] of Object.entries(s.budgets)){const [period,category]=key.split(':');check(validPeriod(period)&&CATEGORIES.some(c=>c.id===category),'Anggaran tidak valid.');moneyNumber(val,true);}
 return s;
}
export function reduce(state,action,today=localDate()){
 const s=clone(state),p=action.payload??{};check(isDate(today),'Tanggal hari ini tidak valid.');
 switch(action.type){
 case 'saveTransaction':{
  const old=s.transactions.find(x=>x.id===p.id);const t=normalizeTx(p,today,old);
  if(old?.source==='bill')check(t.amount===old.amount&&t.type===old.type&&t.category===old.category,'Ubah nominal tagihan dengan menghapus pembayaran terlebih dahulu.');
  const index=s.transactions.findIndex(x=>x.id===t.id); if(index<0)s.transactions.push(t);else s.transactions[index]=t;break;
 }
 case 'deleteTransaction':s.transactions=s.transactions.filter(x=>x.id!==p.id);for(const b of s.bills)if(b.paymentTransactionId===p.id)b.paymentTransactionId=null;break;
 case 'setBudget':check(validPeriod(p.period)&&CATEGORIES.some(c=>c.id===p.category),'Kategori atau bulan anggaran tidak valid.');moneyNumber(p.amount,true);s.budgets[`${p.period}:${p.category}`]=p.amount;break;
 case 'deleteBudget':delete s.budgets[`${p.period}:${p.category}`];break;
 case 'settings':{
  moneyNumber(p.openingBalance,true);moneyNumber(p.reserve,true);
  check(!p.nextIncomeDate||(isDate(p.nextIncomeDate)&&p.nextIncomeDate>today),'Tanggal pemasukan berikutnya harus setelah hari ini.');
  s.settings={openingBalance:p.openingBalance,reserve:p.reserve,nextIncomeDate:p.nextIncomeDate||null};break;
 }
 case 'saveBill':{
  check(validId(p.id),'ID tagihan tidak valid.');const title=String(p.title??'').trim();check(title.length>0&&title.length<=80,'Nama tagihan wajib diisi, maksimal 80 karakter.');moneyNumber(p.amount);check(isDate(p.dueDate),'Tanggal jatuh tempo tidak valid.');
  const i=s.bills.findIndex(x=>x.id===p.id),old=s.bills[i];
  check(!old?.paymentTransactionId||old.amount===p.amount,'Hapus pembayaran sebelum mengubah nominal tagihan.');
  const b={id:p.id,title,amount:p.amount,dueDate:p.dueDate,paymentTransactionId:old?.paymentTransactionId??null};if(i<0)s.bills.push(b);else s.bills[i]=b;break;
 }
 case 'deleteBill':s.bills=s.bills.filter(x=>x.id!==p.id);break;
 case 'payBill':{
  const b=s.bills.find(x=>x.id===p.id);check(b,'Tagihan tidak ditemukan.');if(b.paymentTransactionId)break;
  check(!s.transactions.some(t=>t.id===p.transactionId),'ID pembayaran sudah digunakan.');
  const t=normalizeTx({id:p.transactionId,type:'expense',amount:b.amount,category:'tagihan',date:p.date,note:b.title,source:'bill',billId:b.id},today);
  s.transactions.push(t);b.paymentTransactionId=t.id;break;
 }
 default:throw Error('Aksi tidak dikenal.');
 }
 return validateState(s);
}
export function getSummary(state,today=localDate(),period=today.slice(0,7)){
 const ts=state.transactions.filter(t=>t.date<=today),month=ts.filter(t=>t.date.startsWith(period));
 const income=month.filter(t=>t.type==='income').reduce((n,t)=>n+t.amount,0),expenses=month.filter(t=>t.type==='expense').reduce((n,t)=>n+t.amount,0);
 const balance=state.settings.openingBalance+ts.reduce((n,t)=>n+(t.type==='income'?t.amount:-t.amount),0);
 const next=state.settings.nextIncomeDate,days=next&&isDate(next)&&next>today?Math.round((Date.parse(next+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000):null;
 const unpaidBills=state.bills.filter(b=>!b.paymentTransactionId&&(!days||b.dueDate<next)).reduce((n,b)=>n+b.amount,0);
 const available=balance-unpaidBills-state.settings.reserve;
 const categories=CATEGORIES.map(c=>{const spent=month.filter(t=>t.type==='expense'&&t.category===c.id).reduce((n,t)=>n+t.amount,0);const budget=state.budgets[`${period}:${c.id}`]??null;return {...c,spent,budget,ratio:budget===null?0:budget===0?(spent?1:0):Math.min(spent/budget,1),over:budget!==null&&spent>budget};});
 return {balance,income,expenses,unpaidBills,reserve:state.settings.reserve,available,days,dailyLimit:days&&available>=0?Math.floor(available/days):null,categories};
}
export function toAiPayload(state,today=localDate(),period=today.slice(0,7)){
 const s=getSummary(state,today,period);return {period,balanceIdr:s.balance,unpaidRelevantBillsIdr:s.unpaidBills,reserveIdr:s.reserve,daysRemaining:s.days,availableIdr:s.available,dailyLimitIdr:s.dailyLimit,categories:s.categories.map(c=>({id:c.id,spentIdr:c.spent,budgetIdr:c.budget}))};
}
export function makeDemo(today=localDate()){
 let s=initialState();const t=(id,type,amount,category,note)=>({id,type,amount,category,note,date:today});
 for(const item of [t('demo-income','income',2000000,'kiriman','Uang bulanan — contoh'),t('demo-kos','expense',800000,'kos','Kos bulan ini'),t('demo-makan','expense',300000,'makan','Makan & belanja dapur'),t('demo-transport','expense',120000,'transportasi','Transportasi'),t('demo-hiburan','expense',80000,'hiburan','Hiburan')])s=reduce(s,{type:'saveTransaction',payload:item},today);
 s=reduce(s,{type:'settings',payload:{openingBalance:0,reserve:100000,nextIncomeDate:addDays(today,10)}},today);
 s=reduce(s,{type:'saveBill',payload:{id:'bill-demo',title:'Internet kos — contoh',amount:300000,dueDate:addDays(today,4)}},today);
 for(const [category,amount] of [['makan',600000],['transportasi',200000],['hiburan',100000]])s=reduce(s,{type:'setBudget',payload:{category,amount,period:today.slice(0,7)}},today);
 return s;
}
