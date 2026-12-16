import {initialState,validateState,clone,localDate} from './core.mjs';
import {ingestNotification,confirmDraft,DEMO_PACKAGE} from './notifications.mjs';
const KEY='uangkos-v1';
const fresh=()=>({revision:0,state:initialState(),drafts:[],notification:{enabled:false,granted:false,sourceEnabled:false,enabledAt:0,disclosed:false},rate:null,simCounter:0});
export class BrowserStore {
 constructor(storage){this.storage=storage;this.isAndroid=false;this.generation=0;this.controllers=new Set();}
 snapshot(){
  const raw=this.storage.getItem(KEY);if(!raw)return fresh();
  try{const value=JSON.parse(raw);validateState(value.state);if(!Array.isArray(value.drafts)||!value.notification||!Number.isSafeInteger(value.revision))throw Error();return value;}
  catch{throw Error('Data lokal rusak. Data belum dihapus; pulihkan cadangan browser atau hapus lewat pengaturan.');}
 }
 write(doc){this.storage.setItem(KEY,JSON.stringify(doc));return doc;}
 save(revision,state){const doc=this.snapshot();if(doc.revision!==revision)throw Error('Data berubah di jendela lain. Muat ulang lalu coba lagi.');validateState(state);doc.state=clone(state);doc.revision++;return this.write(doc);}
 replace(state){return this.save(this.snapshot().revision,state);}
 configure(values){const d=this.snapshot(),n={...d.notification,...values};if(n.enabled&&(!n.disclosed||!n.granted||!n.sourceEnabled))throw Error('Setujui penjelasan dan pilih sumber terlebih dahulu.');if(n.enabled&&!d.notification.enabled)n.enabledAt=Date.now();d.notification=n;d.revision++;return this.write(d);}
 confirm(id,changes,today=localDate()){const d=this.snapshot();const out=confirmDraft(d.state,d.drafts,id,changes,today);d.state=out.state;d.drafts=out.drafts;d.revision++;return this.write(d);}
 reject(id){const d=this.snapshot(),draft=d.drafts.find(x=>x.id===id);if(draft?.status==='PENDING')draft.status='REJECTED';d.revision++;return this.write(d);}
 clearDrafts(){const d=this.snapshot();for(const draft of d.drafts){if(draft.status==='PENDING')draft.status='REJECTED';draft.hidden=true;draft.amount=0;draft.postTime=0;draft.changed=false;}d.revision++;return this.write(d);}
 simulate(kind){
  const d=this.snapshot();if(kind!=='duplicate')d.simCounter++;
  const messages={valid:'Pembayaran Rp25.000 di Kantin Kampus berhasil.',failed:'Pembayaran Rp25.000 di Kantin Kampus gagal.',otp:'OTP 123456 untuk pembayaran Rp25.000',unknown:'Transfer Rp25.000 berhasil.'};
  d.drafts=ingestNotification(d.drafts,{key:'demo-'+d.simCounter,sourcePackage:DEMO_PACKAGE,postTime:Date.now(),text:messages[kind]??messages.valid},d.notification);d.revision++;return this.write(d);
 }
 reset(){this.generation++;for(const controller of this.controllers)controller.abort();this.controllers.clear();delete this._config;this.storage.removeItem(KEY);return fresh();}
 cacheRate(rate){const d=this.snapshot();d.rate=rate;return this.write(d);}
 async scopedNetwork(fn,timeout){const generation=this.generation,controller=new AbortController();this.controllers.add(controller);const timer=setTimeout(()=>controller.abort(),timeout);const check=()=>{if(generation!==this.generation||controller.signal.aborted)throw Error('Permintaan dibatalkan atau melewati batas waktu.');};try{return await fn(controller.signal,check,generation);}finally{clearTimeout(timer);this.controllers.delete(controller);}}
 async config(signal,check,force=false){if(this._config&&!force)return this._config;const response=await fetch('/api/config',{cache:'no-store',signal});check();if(!response.ok)throw Error('Layanan AI belum tersedia.');const value=await response.json();check();this._config=value;return value;}
 async rate(){if(globalThis.UANGKOS_STANDALONE)throw Error('Buka pratinjau melalui npm start untuk memperbarui kurs.');return this.scopedNetwork(async(signal,check)=>{const res=await fetch('/api/rate',{signal});const json=await res.json();check();if(!res.ok)throw Error(json.error||'Kurs tidak tersedia.');this.cacheRate(json);return json;},12000);}
 async analyze(payload,consent){if(globalThis.UANGKOS_STANDALONE)throw Error('Buka aplikasi melalui npm start dengan layanan AI yang dikonfigurasi.');return this.scopedNetwork(async(signal,check)=>{let config=await this.config(signal,check);check();const send=()=>fetch('/api/analyze',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+config.clientToken},body:JSON.stringify({consent,payload}),signal});let res=await send();check();if(res.status===401){config=await this.config(signal,check,true);check();res=await send();}const json=await res.json();check();if(!res.ok)throw Error(json.error||'Analisis belum tersedia.');return json;},25000);}
 openAccess(){throw Error('Akses notifikasi Android hanya tersedia pada aplikasi APK. Pratinjau ini menggunakan simulasi dummy.');}
}
export class NativeStore {
 constructor(bridge){this.bridge=bridge;this.isAndroid=true;}
 call(name,...args){const result=JSON.parse(this.bridge[name](...args));if(!result.ok)throw Error(result.error||'Operasi gagal.');return result.data;}
 snapshot(){const d=this.call('snapshot');validateState(d.state);return d;}
 save(revision,state){validateState(state);return this.call('save',revision,JSON.stringify(state));}
 replace(state){return this.save(this.snapshot().revision,state);}
 configure(values){return this.call('configure',JSON.stringify(values));}
 confirm(id,changes){return this.call('confirm',id,JSON.stringify(changes));}
 reject(id){return this.call('reject',id);}
 clearDrafts(){return this.call('clearDrafts');}
 reset(){return this.call('reset');}
 simulate(){return this.call('openSimulator');}
 openAccess(){return this.call('openAccess');}
 async network(kind,body={}){const id=this.call('startRequest',kind,JSON.stringify(body));const deadline=Date.now()+30000;while(Date.now()<deadline){await new Promise(r=>setTimeout(r,150));const result=this.call('pollRequest',id);if(result.status==='done'){if(!result.ok)throw Error(result.error);return result.data;}}throw Error('Layanan terlalu lama merespons. Silakan coba lagi.');}
 rate(){return this.network('rate');}
 analyze(payload,consent){return this.network('analyze',{consent,payload});}
}
export const makeStore=()=>globalThis.UangKosAndroid?new NativeStore(globalThis.UangKosAndroid):new BrowserStore(globalThis.localStorage);
