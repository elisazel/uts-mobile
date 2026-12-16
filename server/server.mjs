import http from 'node:http';import {readFile} from 'node:fs/promises';import {fileURLToPath} from 'node:url';import {randomBytes,timingSafeEqual} from 'node:crypto';import {resolve} from 'node:path';
import {generateAdvice,validatePayload} from './ai.mjs';
import {isDate} from '../app/src/main/assets/web/core.mjs';
const WEB=new URL('../app/src/main/assets/web/',import.meta.url);
const FILES=new Set(['index.html','styles.css','app.mjs','core.mjs','storage.mjs','notifications.mjs','icons.mjs','sw.js']);
const TYPES={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',mjs:'text/javascript; charset=utf-8',js:'text/javascript; charset=utf-8'};
const headers={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin','Cache-Control':'no-store'};
class HttpError extends Error{constructor(status,message){super(message);this.status=status;}}
function json(res,status,body){res.writeHead(status,{...headers,'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(body));}
function body(req){return new Promise((resolve,reject)=>{let size=0,chunks=[],failed=false;req.on('data',chunk=>{size+=chunk.length;if(size>16384){if(!failed)reject(new HttpError(413,'Permintaan terlalu besar.'));failed=true;chunks=[];}else if(!failed)chunks.push(chunk);});req.on('end',()=>{if(!failed)try{resolve(JSON.parse(Buffer.concat(chunks).toString()));}catch{reject(new HttpError(400,'JSON permintaan tidak valid.'));}});req.on('error',reject);});}
function authorized(req,token){const expected=Buffer.from('Bearer '+token),given=Buffer.from(req.headers.authorization??'');return given.length===expected.length&&timingSafeEqual(given,expected);}
export function createApp({apiKey=process.env.GEMINI_API_KEY??'',model=process.env.GEMINI_MODEL??'',fetchImpl=globalThis.fetch,token=process.env.LOCAL_AI_TOKEN||randomBytes(24).toString('hex')}={}){
 let windowStart=Date.now(),attempts=0;
 const handler=async(req,res)=>{
  try{
   const host=(req.headers.host??'').split(':')[0];if(!['127.0.0.1','localhost','10.0.2.2'].includes(host))throw new HttpError(403,'Host tidak diizinkan.');
   if(req.headers.origin&&!/^https?:\/\/(?:127\.0\.0\.1|localhost|10\.0\.2\.2)(?::\d+)?$/.test(req.headers.origin))throw new HttpError(403,'Asal permintaan tidak diizinkan.');
   if(req.headers['sec-fetch-site']==='cross-site')throw new HttpError(403,'Permintaan lintas situs tidak diizinkan.');
   const url=new URL(req.url,'http://localhost');
   if(req.method==='GET'&&url.pathname==='/api/config')return json(res,200,{clientToken:token,aiConfigured:!!apiKey&&!!model});
   if(req.method==='GET'&&url.pathname==='/api/rate'){
    try{
     const remote=await fetchImpl('https://api.frankfurter.dev/v2/rate/USD/IDR',{signal:AbortSignal.timeout(10000),redirect:'error'});if(!remote.ok)throw Error();const rate=await remote.json();
     if(rate.base!=='USD'||rate.quote!=='IDR'||!Number.isFinite(rate.rate)||rate.rate<=0||rate.rate>1e9||!isDate(rate.date))throw Error();
     return json(res,200,{base:'USD',quote:'IDR',rate:rate.rate,date:rate.date,fetchedAt:Date.now(),source:'Frankfurter'});
    }catch{throw new HttpError(502,'Kurs belum dapat diperbarui. Gunakan kurs tersimpan atau coba lagi.');}
   }
   if(req.method==='POST'&&url.pathname==='/api/analyze'){
    if(!authorized(req,token))throw new HttpError(401,'Akses layanan AI tidak valid.');
    if(!String(req.headers['content-type']).startsWith('application/json'))throw new HttpError(415,'Gunakan JSON.');
    const input=await body(req);if(input.consent!==true)throw new HttpError(400,'Persetujuan untuk permintaan ini diperlukan.');
    let payload;try{payload=validatePayload(input.payload);}catch(e){throw new HttpError(400,e.message);}
    if(!apiKey||!/^gemini-[a-z0-9.-]+$/.test(model))throw new HttpError(503,'Layanan AI belum dikonfigurasi. Catatan dan perhitungan lokal tetap dapat digunakan.');
    if(Date.now()-windowStart>=60000){windowStart=Date.now();attempts=0;}if(++attempts>5)throw new HttpError(429,'Batas lima permintaan per menit tercapai. Coba sebentar lagi.');
    try{return json(res,200,await generateAdvice(payload,{apiKey,model,fetchImpl}));}catch(e){throw new HttpError(502,e.message==='network'?'Layanan AI tidak dapat dihubungi. Silakan coba lagi.':e.message||'Analisis AI gagal.');}
   }
   if(req.method==='GET'){
    const file=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname).slice(1);if(!FILES.has(file))throw new HttpError(404,'Tidak ditemukan.');
    const contents=await readFile(new URL(file,WEB));res.writeHead(200,{...headers,'Content-Type':TYPES[file.split('.').pop()]??'text/plain','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"});return res.end(contents);
   }
   throw new HttpError(404,'Tidak ditemukan.');
  }catch(e){if(!res.headersSent)json(res,e.status??500,{error:e.status?e.message:'Operasi gagal. Silakan coba lagi.'});else res.end();}
 };
 const server=http.createServer(handler);
 server.requestTimeout=15000;server.headersTimeout=10000;
 return {server,token,handler};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const port=Number(process.env.PORT||8787),host='127.0.0.1';const {server}=createApp();
 server.listen(port,host,()=>console.log(`UangKos: http://${host}:${port}\nAI: ${process.env.GEMINI_API_KEY&&process.env.GEMINI_MODEL?'configured':'not configured (local features remain available)'}\nNo financial payloads are logged. Ctrl+C to stop.`));
}
