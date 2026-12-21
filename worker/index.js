// The build step includes the existing browser files in this one Worker module.
const assets = {};
const limits = {name:40,title:40,school:80,major:100,degree:30,training:30,
  mentoring:500,meetings:250,internships:500,graduation:500,contact:250,bio:1800};
const examples = [
  ['A',1,1,[1,2],0,0], ['B',1,2,[2,3],1,1], ['C',2,3,[1,4],0,1],
  ['D',1,1,[2,4],1,0], ['E',2,3,[3,4],0,0], ['F',1,2,[1,3],1,1]
].map(([id,school,major,topics,degree,training])=>{
  const num = n=>'〇一二三四'[n];
  return {id,version:0,archived:false,sample:true,name:'导师 '+id,title:'职称',
    school:'示例学院'+num(school),major:'示例专业'+num(major),
    degree:['专业学位','学术学位'][degree],training:['严厉型','放养型'][training],
    topics:topics.map(n=>'研究方向'+num(n))};
});

const json=(obj,status=200)=>Response.json(obj,{status,headers:{
  'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'
}});
const failure=(message,status)=>json({message},status);
function asset(request,path){
  const entry=assets[path==='/'?'/index.html':path];
  if(!Array.isArray(entry))return new Response('Not found',{status:404});
  const [type,data,etag]=entry;
  const headers={'Content-Type':type,'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin',
    'Cache-Control':type.startsWith('text/html')?'private, no-store':'private, no-cache',ETag:etag,
    'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'"};
  if(request.headers.get('if-none-match')===etag)return new Response(null,{status:304,headers});
  return new Response(request.method==='HEAD'?null:Uint8Array.from(atob(data),ch=>ch.charCodeAt(0)),{headers});
}

// The Sites dispatch layer authenticates both headers. The server alone owns role mapping.
// Bind only the preconfigured owner's login to the site-scoped stable subject.
async function identity(request,env){
  const id=request.headers.get('oai-authenticated-user-id')?.trim();
  const email=request.headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
  if(!id||!email)return null;
  const account={id,role:'viewer'};
  if(!env.SITE_OWNER_EMAIL || email!==env.SITE_OWNER_EMAIL.trim().toLowerCase())return account;
  const readOwner=()=>env.DB.prepare('SELECT user_id FROM site_owner WHERE singleton = 1').first();
  let owner=await readOwner();
  if(!owner){
    await env.DB.prepare('INSERT OR IGNORE INTO site_owner (singleton,user_id) VALUES (1,?)').bind(id).run();
    owner=await readOwner();
  }
  if(owner?.user_id===id)account.role='admin';
  return account;
}
function normalize(input){
  if(!input || Array.isArray(input) || typeof input!=='object')return null;
  const fields={};
  for(const [key,max] of Object.entries(limits)){
    const raw=input[key]??'';
    if(typeof raw!=='string' || raw.length>max || raw.includes('\0'))return null;
    fields[key]=raw.trim();
  }
  if(!fields.name || !fields.school || !fields.major)return null;
  if(fields.degree && !['专业学位','学术学位','专业学位与学术学位'].includes(fields.degree))return null;
  if(input.archived!==undefined && typeof input.archived!=='boolean')return null;
  const topics=input.topics??[];
  if(!Array.isArray(topics)||topics.length>12||topics.some(t=>typeof t!=='string'||t.length>60||t.includes('\0')))return null;
  fields.topics=[...new Set(topics.map(t=>t.trim()).filter(Boolean))];
  return fields;
}
function fromRow({id,profile,version,archived,updated_at}){
  const values=JSON.parse(profile);
  return {...values,id,version,archived:!!archived,updatedAt:updated_at,
    sample:examples.some(e=>e.id===id&&values.name===e.name)};
}
async function listMentors(db,admin) {
  // Example rows are virtual until the owner edits or withdraws them.
  const {results}=await db.prepare('SELECT id,profile,version,archived,updated_at FROM mentors ORDER BY updated_at DESC,id').all();
  const stored=results.map(fromRow);
  const ids=new Set(stored.map(m=>m.id));
  const combined=[...stored,...examples.filter(m=>!ids.has(m.id))];
  return admin ? combined : combined.filter(m=>!m.archived);
}
async function writeMentor(request,env,id){
  let input;
  if(Number(request.headers.get('Content-Length'))>48000)return failure('提交内容过长，请精简后再保存。',413);
  try{
    const text=await request.text();
    if(text.length>16000)return failure('提交内容过长，请精简后再保存。',413);
    input=JSON.parse(text);
  }catch{return failure('请提交有效的导师资料。',400)}
  const values=normalize(input);
  if(!values)return failure('请检查姓名、学院、招生专业和各字段的长度。研究方向最多 12 项，每项最多 60 字。',400);
  const profile=JSON.stringify(values);
  const now=new Date().toISOString(), archived=input.archived?1:0;
  const creating=!id;
  const version=creating?0:input.version;
  if(!Number.isSafeInteger(version)||version<0)return failure('缺少资料版本，请刷新后重试。',400);
  if(creating)id=crypto.randomUUID();
  const conflict=()=>failure('这条资料已在其他页面更新，请重新加载后再编辑。',409);
  if(creating || version===0) {
    if(!creating&&!examples.some(m=>m.id===id))return failure('未找到该导师。',404);
    const res=await env.DB.prepare('INSERT OR IGNORE INTO mentors (id,profile,version,archived,updated_at) VALUES (?,?,1,?,?)')
      .bind(id,profile,archived,now).run();
    if(res.meta.changes!==1)return conflict();
  }else{
    const res=await env.DB.prepare('UPDATE mentors SET profile=?,archived=?,updated_at=?,version=version+1 WHERE id=? AND version=?')
      .bind(profile,archived,now,id,version).run();
    if(res.meta.changes!==1)return conflict();
  }
  return json({mentor:fromRow({id,profile,version:version+1,archived,updated_at:now})},creating?201:200);
}
async function api(request,env,url) {
  const user=await identity(request,env);
  if(!user)return failure('请先登录。',401);
  const {pathname}=url;
  const method=request.method;
  if(method==='GET'&&pathname==='/api/session')return json(user);
  if(method==='GET'&&pathname==='/api/mentors')return json({mentors:await listMentors(env.DB,false)});
  if(user.role!=='admin')return failure('只有管理员能维护导师资料。',403);
  if(method==='GET'&&pathname==='/api/admin/mentors')return json({mentors:await listMentors(env.DB,true)});
  const update=pathname.match(/^\/api\/mentors\/([A-F]|[0-9a-f-]{36})$/);
  if((method==='POST'&&pathname==='/api/mentors') || (method==='PUT'&&update)){
    if(request.headers.get('origin')!==url.origin || request.headers.get('x-requested-with')!=='mentor-guide')
      return failure('请从本站管理端提交。',403);
    if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')
      return failure('请使用 JSON 格式。',415);
    return writeMentor(request,env,update?.[1]);
  }
  return failure('没有此操作。',404);
}
export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if(!url.pathname.startsWith('/api/')){
      if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405});
      return asset(request,url.pathname);
    }
    try{return await api(request,env,url)}
    catch(error){
      console.error('Mentor API error',error.name);
      return failure('暂时无法读写资料，请稍后重试。',500);
    }
  }
};
