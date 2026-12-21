// Standalone dev adapter; no local/test identities are included by build.mjs.
import {createServer} from 'node:http';
import {createDB} from './local-db.mjs';
import {execFileSync} from 'node:child_process';
execFileSync(process.execPath,['build.mjs'],{stdio:'inherit'});
const worker=(await import('../dist/server/index.js')).default;
const env={SITE_OWNER_EMAIL:'preview-admin@example.test',DB:createDB()};
const portIndex=process.argv.indexOf('--port');
const port=Number(portIndex>=0?process.argv[portIndex+1]:process.env.PORT || 4173);
const server=createServer(async(req,res)=>{
  try {
    const origin='http://'+req.headers.host;
    const url=new URL(req.url,origin);
    const headers=new Headers(req.headers);
    headers.delete('oai-authenticated-user-id');headers.delete('oai-authenticated-user-email');
    const viewer=req.headers.cookie?.includes('previewrole=viewer');
    if(url.pathname==='/preview-viewer'||url.pathname==='/preview-admin'){
      const who=url.pathname.split('-')[1];
      res.writeHead(303,{'Location':'/','Set-Cookie':'previewrole='+who+'; Path=/; HttpOnly; SameSite=Lax'});res.end();return;
    }
    headers.set('oai-authenticated-user-id',viewer?'local-viewer':'local-admin');
    headers.set('oai-authenticated-user-email',viewer?'viewer@example.test':env.SITE_OWNER_EMAIL);
    const chunks=[];for await(const chunk of req)chunks.push(chunk);
    const response=await worker.fetch(new Request(url,{method:req.method,headers,body:chunks.length?Buffer.concat(chunks):undefined}),env);
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (e){console.error(e);res.writeHead(500);res.end();}
});
server.listen(port,'127.0.0.1',()=>console.log('Preview at http://127.0.0.1:'+port+'/  /preview-viewer  /preview-admin'));
