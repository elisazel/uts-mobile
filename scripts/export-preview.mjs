import {readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
const web=new URL('../app/src/main/assets/web/',import.meta.url);
let bundle='globalThis.UANGKOS_STANDALONE=true;\nconst modules=Object.create(null);\n';
for(const name of ['core','notifications','storage','icons','app']){
 let code=await readFile(new URL(name+'.mjs',web),'utf8');
 const exports=[...code.matchAll(/export\s+(?:const|class|function)\s+(\w+)/g)].map(m=>m[1]);
 code=code.replace(/^import\s+\{([^}]+)\}\s+from\s+['"]\.\/(\w+)\.mjs['"];?\s*$/gm,(_,names,from)=>`const {${names}}=modules[${JSON.stringify(from)}];`);
 code=code.replace(/\bexport\s+(?=(?:const|class|function)\b)/g,'');
 bundle+=`modules[${JSON.stringify(name)}]=(()=>{\n${code}\nreturn {${exports.join(',')}};\n})();\n`;
}
// Compile before packaging: no network or runtime evaluation is required for this check.
new Function(bundle);
const nonce=createHash('sha256').update(bundle).digest('base64').slice(0,24);
const css=await readFile(new URL('styles.css',web),'utf8');
let html=await readFile(new URL('index.html',web),'utf8');
html=html.replace("script-src 'self'",`script-src 'nonce-${nonce}'`)
 .replace('<link rel="stylesheet" href="styles.css">',`<style>${css}</style>`)
 .replace('<script type="module" src="app.mjs"></script>',`<script nonce="${nonce}">${bundle.replace(/<\/script/gi,'<\\/script')}</script>`);
await writeFile(new URL('../preview.html',import.meta.url),html.trimEnd()+'\n');
console.log('preview.html ready: open directly; core features and dummy notification simulation are offline.');
