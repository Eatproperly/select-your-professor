import {mkdirSync,readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';

const types={'index.html':'text/html; charset=utf-8','app.js':'text/javascript; charset=utf-8',
  'style.css':'text/css; charset=utf-8','assets/mark.svg':'image/svg+xml',
  'assets/avatars.webp':'image/webp','assets/campus.webp':'image/webp'};
const assets={};
for (const [path,type] of Object.entries(types)){
  const data=readFileSync('public/'+path);
  assets['/'+path]=[type,data.toString('base64'),'"'+createHash('sha256').update(data).digest('hex')+'"'];
}
const placeholder='const assets = {};';
const source=readFileSync('worker/index.js','utf8');
if(!source.includes(placeholder)) throw new Error('Missing asset placeholder');
mkdirSync('dist/server',{recursive:true});
mkdirSync('dist/.openai',{recursive:true});
copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');
writeFileSync('dist/server/index.js',source.replace(placeholder,()=> 'const assets = '+JSON.stringify(assets)+';'));
const module = await import(pathToFileURL(resolve('dist/server/index.js')));
if(typeof module.default?.fetch!=='function')throw new Error('Invalid Worker entry point');
for(const [url,asset] of Object.entries(assets)){
  const res=await module.default.fetch(new Request('https://example.test'+url),{});
  if(res.status!==200 || Buffer.from(await res.arrayBuffer()).toString('base64')!==asset[1])throw new Error(url);
}
console.log('Validated Worker ESM and '+Object.keys(assets).length+' assets.');
