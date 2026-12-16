import {reduce,clone,MAX_AMOUNT} from './core.mjs';
export const DEMO_PACKAGE='id.ac.unsia.bankdemo';
export function parseBankDemoNotification(text){
 if(typeof text!=='string'||text.length>500||/\b(?:otp|password|kode|pin)\b/i.test(text))return null;
 const match=text.trim().match(/^Pembayaran Rp([1-9]\d{0,2}(?:\.\d{3})+|[1-9]\d*)(?:,00)? di [^\n]{1,60}? berhasil\.(?: Ref: ([A-Z0-9-]{1,40}))?$/);
 if(!match)return null;const amount=Number(match[1].replace(/\./g,''));
 return Number.isSafeInteger(amount)&&amount>0&&amount<=MAX_AMOUNT?{amount,reference:match[2]??null}:null;
}
// Only used for the browser simulator. Android hashes event keys with SHA-256.
function eventId(key){let a=2166136261,b=0x9e3779b9;for(const c of key){a=Math.imul(a^c.charCodeAt(0),16777619);b=Math.imul(b^c.charCodeAt(0),2246822519);}return 'sim-'+(a>>>0).toString(16)+(b>>>0).toString(16);}
export function ingestNotification(drafts,event,prefs){
 if(!prefs.enabled||!prefs.granted||!prefs.sourceEnabled||event.sourcePackage!==DEMO_PACKAGE||event.postTime<prefs.enabledAt||event.summary)return drafts;
 const parsed=parseBankDemoNotification(event.text);if(!parsed)return drafts;
 const ds=clone(drafts),id=eventId(event.sourcePackage+':'+event.key),refHash=parsed.reference?eventId(event.sourcePackage+':'+parsed.reference):null;
 const previous=ds.find(d=>d.id===id||(refHash&&d.referenceHash===refHash));
 if(previous){if(previous.status==='PENDING'){previous.amount=parsed.amount;previous.postTime=event.postTime;}else if(previous.amount!==parsed.amount)previous.changed=true;return ds;}
 ds.push({id,sourcePackage:DEMO_PACKAGE,amount:parsed.amount,postTime:event.postTime,status:'PENDING',referenceHash:refHash,parserVersion:1});return ds;
}
export function confirmDraft(state,drafts,id,changes,today){
 const ds=clone(drafts),d=ds.find(x=>x.id===id);if(!d)throw Error('Draf tidak ditemukan.');
 if(d.status==='CONFIRMED')return {state,drafts};if(d.status!=='PENDING')throw Error('Draf sudah ditolak.');
 const transactionId='draft-'+id;
 const next=reduce(state,{type:'saveTransaction',payload:{id:transactionId,type:'expense',amount:changes.amount,category:changes.category,date:changes.date,note:changes.note??'',source:'notification',sourceDraftId:id}},today);
 d.status='CONFIRMED';d.transactionId=transactionId;return {state:next,drafts:ds};
}
