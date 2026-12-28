'use strict';

let mentors=[];
let session=null;
let ready=false;
let adminRows=[];
let adminTab='all';
const isAdmin=()=>session?.role==='admin';
const storageKey=key=>'xatu-'+session.id+'-'+key;
const getMentor = id => mentors.find(m=>m.id===id);
const iconPaths = {
  message:'<path d="M5 3.5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10l-6 4v-4a2 2 0 0 1-1-2v-10a2 2 0 0 1 2-2Z"/><path d="M7.5 8.5h9m-9 4h5"/>',
  pin:'<path d="m14 3 7 7-2.5.5-4.2 4.2.4 3.6-9-9 3.6.4 4.2-4.2L14 3ZM10 14l-7 7"/>',
  lock:'<rect x="4.5" y="10" width="15" height="11" rx="2.5"/><path d="M7.5 10V7a4.5 4.5 0 0 1 9 0v3M12 14.5v2.2"/>',
  palette:'<path d="M12 2.6a9.4 9.4 0 1 0 0 18.8c2 0 2.6-1.6 1.7-3-1.3-2-.3-3.9 2.1-3.9h2c2.4 0 3.6-1.6 3.6-4C21.4 6.3 17.2 2.6 12 2.6Z"/><g fill="currentColor" stroke="none"><circle cx="6.6" cy="12.8" r="1.35"/><circle cx="8.1" cy="8.2" r="1.35"/><circle cx="12.6" cy="6.9" r="1.35"/><circle cx="16.9" cy="9.1" r="1.35"/></g>',
  user:'<circle cx="12" cy="8" r="3.7"/><path d="M4.8 20c.5-4.3 3.3-6 7.2-6s6.7 1.7 7.2 6"/>',
  edit:'<path d="m15 5 4 4M4 20l1-5L17 3a2.8 2.8 0 0 1 4 4L9 19z"/>',
  out:'<path d="M10 4H4v16h6M9 12h12m-4-4 4 4-4 4"/>',
  manage:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M9 9v12"/>',
  bookmark:'<path d="M6.7 3.2h10.6c1 0 1.7.8 1.7 1.7v16.3L12 17l-7 4.2V4.9c0-.9.7-1.7 1.7-1.7Z"/>',
  search:'<circle cx="10.6" cy="10.6" r="7.5"/><path d="m16.2 16.2 5 5"/>',
  school:'<path d="m2 8 10-5.8L22 8H2ZM2 21h20M4 18h16M5.5 11v7m4.3-7v7m4.4-7v7m4.3-7v7"/>',
  book:'<path d="M12 6q-5-3-10-1v14q5-2 10 1 5-3 10-1V5q-5-2-10 1Zm0 0v14"/>',
  compass:'<circle cx="12" cy="12" r="9.6"/><path d="m16.5 7.5-2.8 6.2-6.2 2.8 2.8-6.2Z"/>',
  grad:'<path d="m1.4 9 10.6-5 10.6 5L12 14 1.4 9ZM5 11v5.5q7 5.8 14 0V11m3-1.5v6"/>',
  sliders:'<circle cx="8" cy="7" r="2.5"/><circle cx="16" cy="17" r="2.5"/><path d="M2 7h3.5m5 0H22M2 17h11.5m5 0H22"/>',
  resetIcon:'<path d="M3.5 4.5v5h5m-5 0a8.7 8.7 0 1 1 .3 6"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  next:'<path d="m9 5 7 7-7 7"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.25"/><rect x="14" y="3" width="7" height="7" rx="1.25"/><rect x="3" y="14" width="7" height="7" rx="1.25"/><rect x="14" y="14" width="7" height="7" rx="1.25"/>',
  list:'<path d="M8.7 5H21M8.7 12H21M8.7 19H21M3 5h1M3 12h1M3 19h1" stroke-width="2.15"/>',
  plus:'<path d="M12 4v16M4 12h16"/>',
  close:'<path d="m5.5 5.5 13 13m0-13-13 13"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  compare:'<rect x="3" y="4" width="7" height="16" rx="1.5"/><rect x="14" y="4" width="7" height="16" rx="1.5"/>',
  note:'<path d="M5 3h14v18H5zM9 8h6M9 12h6M9 16h3"/>'
};
const icon = name => '<svg aria-hidden="true" class="ico '+name+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">'+iconPaths[name]+'</svg>';
const $ = s=>document.querySelector(s);
const $$ = s=>[...document.querySelectorAll(s)];
const escapeHTML = str=>String(str).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
$$('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));
function readList(key) {
  try {
    const values = JSON.parse(localStorage.getItem(storageKey(key)) || '[]');
    return Array.isArray(values) ? [...new Set(values.filter(getMentor))] : [];
  } catch {return []}
}
const state = {page:'directory',query:'',mode:'grid',filters:{},order:'默认排序',
  saved:[],compare:[]};
function saveList(key){
  try {localStorage.setItem(storageKey(key), JSON.stringify(state[key]));}
  catch {toast('当前浏览器仅在本页保留选择')}
}
const fields = [
  ['school','全部学院','school'],['major','全部专业','book'],['topics','研究方向','compass'],
  ['degree','学位类型','grad'],['training','培养类型','sliders']
];
const choices={};
// Joint profiles label individual topics by mentor, but filters group by subject.
const topicLabel=t=>t.replace(/^[^：]{2,4}：/,'');
function filterValues(m,key){
  if(key==='major')return m.major.split(/[、，,；;]/).map(s=>s.trim()).filter(Boolean);
  if(key==='topics')return m.topics.map(topicLabel);
  if(key==='degree'&&m.degree==='专业学位和学术学位')return [m.degree,'专业学位','学术学位'];
  return [m[key]];
}
// Keep each profile's accent stable across sorting, filtering and detail views.
const accents=new Map();
function syncDirectory(rows){
  mentors=rows;
  const pattern=[0,1,1,2,0,2];
  for(const m of rows)if(!accents.has(m.id))accents.set(m.id,pattern[accents.size%pattern.length]);
  for(const [key] of fields){
    const values=mentors.flatMap(m=>filterValues(m,key)).filter(Boolean);
    choices[key]=[...new Set(key==='training'?['严厉型','放养型',...values]:values)];
    if(!choices[key].includes(state.filters[key]))delete state.filters[key];
  }
  state.saved=readList('saved');
  state.compare=readList('compare').slice(0,3);
}
choices.order=['默认排序','姓名升序','姓名降序'];
const panel = $('#panel');
const compact = window.matchMedia('(max-width: 370px)');
function setSearchHint(){
  $('#search').placeholder=compact.matches?'搜索姓名、学院或方向':'搜索导师姓名、学院或研究方向';
}
setSearchHint();
compact.addEventListener('change',setSearchHint);
let timer;
function toast(message) {
  const box=$('.toast');
  clearTimeout(timer);
  box.textContent=message;
  box.hidden=false;
  timer=setTimeout(()=>box.hidden=true,2000);
}
// Changing the palette never redraws the directory or its active search.
const themeMenu=$('#menu-themes');
const themeOptions=$('#theme-options');
const smallScreen=matchMedia('(max-width:740px)');
let confirmedTheme;
let writes=Promise.resolve();
function paintTheme(theme){
  document.documentElement.dataset.theme=theme;
  $$('.campus .scene').forEach(el=>el.classList.toggle('visible',el.dataset.scene===theme));
}
function selectTheme(theme){
  session.theme=theme;
  paintTheme(theme);
  $('.theme-name').textContent=session.themes[theme];
  $$('[data-pick-theme]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pickTheme===theme)));
}
function initThemes(){
  const options=Object.entries(session.themes);
  $('.campus').innerHTML=options.map(([key])=>'<div class="scene" data-scene="'+escapeHTML(key)+'"></div>').join('');
  themeOptions.innerHTML=options.map(([key,name])=>
    '<button type="button" data-pick-theme="'+escapeHTML(key)+'">'+
    '<span class="scene-thumbnail" aria-hidden="true" data-scene="'+escapeHTML(key)+'"></span>'+
    escapeHTML(name)+icon('check')+'</button>').join('');
  confirmedTheme=session.theme;
  selectTheme(confirmedTheme);
  for(const button of themeOptions.children){
    const preview=()=>paintTheme(button.dataset.pickTheme);
    button.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')preview()});
    button.addEventListener('focus',()=>{if(button.matches(':focus-visible'))preview()});
  }
}
themeOptions.addEventListener('pointerleave',()=>{if(session)paintTheme(session.theme)});
smallScreen.addEventListener('change',()=>closeMenus());
function commitTheme(theme){
  if(theme===session.theme)return;
  selectTheme(theme);
  // Preserve click order even if the connection is slow.
  const account=session;
  writes=writes.then(async()=>{
    if(account!==session)return;
    try{
      await api('/api/theme','PUT',{theme});
      confirmedTheme=theme;
    }catch{
      if(session===account && session.theme===theme){
        selectTheme(confirmedTheme);
        toast('主题未保存，已恢复上次的选择');
      }
    }
  });
}
function dropdown(key, label, sym) {
  const isSort = key==='order';
  const selected = isSort?state.order:state.filters[key]||'';
  const list = isSort ? choices.order : ['',...choices[key]];
  return '<button class="'+(isSort?'sort-toggle':'filter-toggle')+(selected && !isSort?' selected-filter':'')+'" data-toggle="'+key+'" aria-expanded="false" aria-controls="menu-'+key+'">'+
    (sym?icon(sym):'')+'<span>'+escapeHTML(selected||label)+'</span>'+icon('down')+
    '</button><div id="menu-'+key+'" class="menu" hidden>'+
    list.map(v=>'<button data-select="'+key+'" data-value="'+escapeHTML(v)+'" aria-pressed="'+(selected===v)+'">'+escapeHTML(v||(label.startsWith('全部')?label:'不限'))+(v===selected?icon('check'):'')+'</button>').join('')+'</div>';
}
function closeMenus(restore=false){
  $$('button[data-toggle][aria-expanded=true]').forEach(b=>{
    b.setAttribute('aria-expanded','false');$('#menu-'+b.dataset.toggle).hidden=true;
    if(b.dataset.toggle==='themes'&&session)paintTheme(session.theme);
    if(restore)(b.id==='mobile-themes'?$('#account-toggle'):b).focus({preventScroll:true});
  });
}
function renderFilters(){
  $('#filters').innerHTML=fields.map(f=>'<div class="filter">'+dropdown(...f)+'</div>').join('');
  $('#order').innerHTML=dropdown('order',state.order);
  const chips = Object.entries({...state.filters,query:state.query}).filter(([,v])=>v);
  $('#current-filters').hidden=!chips.length;
  $('#current-filters').innerHTML=chips.map(([key,v])=>'<button data-clear="'+key+'" aria-label="移除'+escapeHTML(v)+'"><span>'+escapeHTML(v)+'</span>'+icon('close')+'</button>').join('');
}
function avatar(m){
  return '<span class="avatar initial" data-accent="'+(accents.get(m.id)??0)+'" aria-hidden="true">'+escapeHTML([...m.name][0])+'</span>';
}
function identity(m,{link=true,showAffiliation=true}={}){
  const title=m.title?'<span class="role">'+escapeHTML(m.title)+'</span>':'';
  const parts=[m.school,m.major].filter(Boolean).map(escapeHTML);
  const affiliation=showAffiliation&&parts.length?'<span class="affiliate">'+parts.join('<span class="dot">·</span>')+'</span>':'';
  const body=avatar(m)+'<span class="identity-text"><span class="name-line"><span class="name">'+escapeHTML(m.name)+'</span>'+title+'</span>'+
    affiliation+'</span>';
  return link?'<button class="identity" data-detail="'+m.id+'" aria-label="查看'+escapeHTML(m.name)+'详情">'+body+'</button>':'<div class="identity">'+body+'</div>';
}
function bookmark(m,detail=false){
  const on=state.saved.includes(m.id);
  const title=on?'取消收藏':'收藏';
  return '<button data-save="'+m.id+'" class="'+(detail?'secondary':'icon-button save')+'" aria-pressed="'+on+'" aria-label="'+title+escapeHTML(m.name)+'" title="'+title+'">'+icon('bookmark')+(detail?(on?'已收藏':'收藏'):'')+'</button>';
}
function compareButton(m,detail=false){
  const on=state.compare.includes(m.id);
  return '<button class="compare-add'+(detail?' primary':'')+'" data-compare="'+m.id+'" aria-pressed="'+on+'" title="'+(on?'移出对比':'加入对比')+'">'+icon(on?'check':'plus')+(on?'已加入对比':'加入对比')+'</button>';
}
function card(m) {
  return '<article class="card" aria-label="'+escapeHTML(m.name)+'">'+
    '<div class="card-top">'+identity(m)+bookmark(m)+'</div>'+
    '<div class="tags" data-accent="'+accents.get(m.id)+'">'+[...m.topics.slice(0,2),m.training].filter(Boolean).map(v=>'<span class="tag" title="'+escapeHTML(v)+'">'+escapeHTML(v)+'</span>').join('')+'</div>'+
    '<div class="card-bottom">'+compareButton(m)+'<button class="detail" data-detail="'+m.id+'">查看详情'+icon('next')+'</button></div></article>';
}
function getResults(){
  const q=state.query.replace(/\s/g,'').toLowerCase();
  const list=mentors.filter(m=>{
    if(state.page==='saved')return state.saved.includes(m.id);
    if(q && ![m.name,m.school,m.major,...m.topics,m.degree,m.training,m.title].some(v=>v.replace(/\s/g,'').toLowerCase().includes(q)))return false;
    return Object.entries(state.filters).every(([key,val])=>{
      if(!val)return true;
      return filterValues(m,key).includes(val);
    });
  });
  if(state.order!=='默认排序')list.sort((a,b)=>a.name.localeCompare(b.name,'zh-CN')*(state.order==='姓名降序'?-1:1));
  if(state.order==='默认排序'&&state.page==='saved')list.sort((a,b)=>state.saved.indexOf(b.id)-state.saved.indexOf(a.id));
  return list;
}
function empty(sym,title,description,action,button){
  return '<div class="empty">'+icon(sym)+'<h3>'+title+'</h3><p>'+description+'</p><button class="secondary" data-action="'+action+'">'+button+'</button></div>';
}
function renderCards(){
  const isSaved=state.page==='saved',list=getResults();
  $('#list-title').textContent=isSaved?'我的收藏':'导师列表';
  $('#list-meta').textContent=list.length+' 条导师记录';
  $('#cards').classList.toggle('list',state.mode==='list');
  $('#cards').innerHTML=list.map(card).join('')||(isSaved?
    empty('bookmark','还没有收藏导师','点击导师卡片右上角的书签，即可保存在这里。','home','浏览导师库'):
    empty('search','没有符合条件的导师','请尝试其他关键词，或清空筛选条件。','reset','清空筛选'));
  $$('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===state.mode)));
}
function renderTray(){
  for(const key of ['saved','compare']){
    const amount=state[key].length;
    $('#'+key+'-count').hidden=!amount;
    $('#'+key+'-count').textContent=String(amount);
  }
  const tray=$('#tray');
  tray.hidden=!state.compare.length||!['directory','saved'].includes(state.page);
  if(!tray.hidden)tray.innerHTML='<div class="tray-info">'+icon('compare')+'<strong>已选 '+state.compare.length+' / 3</strong>'+
    state.compare.map(id=>'<button data-compare="'+id+'" title="移出对比">'+'<span>'+escapeHTML(getMentor(id).name)+'</span>'+icon('close')+'</button>').join('')+
    '</div><div class="tray-buttons"><button class="text-button" data-action="clear">清空</button><a class="primary" href="#compare">查看对比</a></div>';
}
const workConditions = [
  ['去工位情况','deskRequired','如需要，每周五天'],
  ['额外补贴情况','extraSubsidy','如每月 500 元，按月发放']
];
const attributes = [
  ['研究方向','topics'],['培养类型','training'],['指导方式','mentoring'],
  ...workConditions,
  ['组会频率','meetings'],['实习安排','internships'],['联系方式','contact'],
  ['所属学院','school'],['招生专业','major'],['学位类型','degree']
];
function value(m,key) {
  const text=Array.isArray(m[key])?m[key].join('、'):m[key];
  return text ? escapeHTML(text) : '<span class="unknown" aria-label="暂未填写">—</span>';
}
const protectedKeys=['mentoring','deskRequired','extraSubsidy','meetings','internships'];
const canReadDetails=()=>['admin','member'].includes(session?.role);
const infoRow=(label,body)=>'<div><dt>'+label+'</dt><dd>'+body+'</dd></div>';
const publicInfo=attributes.filter(([,key])=>!protectedKeys.includes(key));
const sample=()=>'<details class="example"><summary>'+icon('book')+'查看免费样例'+icon('down')+'</summary>'+
  '<div><strong>示例课题组 · 研一</strong><p>以下为虚构示例，仅展示信息格式，不对应真实导师。</p>'+
  '<dl>'+[['指导方式','每两周单独沟通一次'],['去工位情况','每周一至周五到岗，课程时间除外'],['额外补贴情况','项目期间每月 500 元'],['组会频率','每周三下午一次'],['实习安排','研一下学期起可与导师协商']].map(([k,v])=>infoRow(k,v)).join('')+'</dl></div></details>';
function locked(available){
  return '<section class="locked"><div class="lock-title">'+icon('lock')+'<strong>培养信息</strong><span>会员可见</span></div>'+
    '<p>指导方式、去工位情况、额外补贴、组会频率及实习安排</p>'+
    (!available?'<p class="missing">暂未收录培养详情，开通会员后仍需等待补充。</p>':'')+
    sample()+'<a href="#profile">'+(session.profile.membership==='pending'?'查看申请进度':'查看会员权益')+icon('next')+'</a></section>';
}
function renderRows(m,fields){
  return '<dl>'+fields.map(([label,key])=>infoRow(label,value(m,key))).join('')+'</dl>';
}
async function withDetails(m){
  const result=await api('/api/mentors/'+encodeURIComponent(m.id)+'/details');
  return {...m,...result.details,updatedAt:result.updatedAt};
}
function detailProblem(error){
  if(error.status===403)refreshIdentity();
  return error.status===404?'该导师已下架，请刷新列表。':error.status===403?'当前账号暂无查看权限。':'资料加载失败，请重试。';
}
async function detail(id){
  const m=getMentor(id);
  if(!m)return;
  panel.dataset.id=id;
  panel.innerHTML='<div class="panel-heading"><h2 id="panel-title">导师详情</h2><button class="icon-button" data-action="close" autofocus aria-label="关闭详情">'+icon('close')+'</button></div>'+
    identity(m,{link:false,showAffiliation:false})+'<div class="detail-body" aria-live="polite"></div>'+
    '<div class="panel-actions actions">'+bookmark(m,true)+compareButton(m,true)+'</div>';
  const box=panel.querySelector('.detail-body');
  if(!panel.open)panel.showModal();
  panel.scrollTop=0;
  if(!canReadDetails()){
    box.innerHTML=renderRows(m,publicInfo.slice(0,2))+locked(m.hasDetails)+renderRows(m,publicInfo.slice(2));
    return;
  }
  box.innerHTML='<p class="meta">正在读取培养信息…</p>';
  try{
    const full=await withDetails(m);
    if(!box.isConnected || !panel.open)return;
    box.innerHTML=renderRows(full,full.bio?[['导师简介','bio'],...attributes]:attributes)+
      '<p class="meta">资料更新于 '+dateText(full.updatedAt)+' · 横线表示暂未填写</p>';
  }catch(e){
    box.innerHTML='<p class="meta">'+detailProblem(e)+'</p><button class="text-button" data-detail="'+id+'">重新读取</button>';
  }
}
panel.addEventListener('close',()=>{if(!panel.open)panel.replaceChildren()});
async function renderComparison(){
  const selected=state.compare.map(getMentor).filter(Boolean);
  const root=$('#page-compare');
  root.innerHTML='<div class="subhead"><h2>导师对比</h2><span class="list-meta">最多选择 3 位导师</span>'+
    (selected.length?'<button class="text-button" data-action="clear">'+icon('resetIcon')+'清空对比</button>':'')+'</div><div class="compare-data"></div>';
  const box=root.querySelector('.compare-data');
  if(!selected.length){
    box.innerHTML=empty('compare','还没有选择导师','在导师卡片上点击「加入对比」，即可并排查看。','home','选择导师');
    return;
  }
  const full=canReadDetails();
  let list=selected;
  if(full){
    box.textContent='正在读取培养信息…';
    try{list=await Promise.all(selected.map(withDetails))}
    catch(e){
      box.innerHTML='<p class="meta">'+detailProblem(e)+'</p><button class="secondary" data-action="retry-compare">重新读取</button>';
      return;
    }
    if(!box.isConnected)return;
  }
  box.innerHTML='<div class="table-area"><table><thead><tr><th scope="col">对比项</th>'+
    list.map(m=>'<th scope="col"><button class="table-id" data-detail="'+m.id+'">'+avatar(m)+escapeHTML(m.name)+'</button><button class="icon-button" data-compare="'+m.id+'" aria-label="移出'+escapeHTML(m.name)+'">'+icon('close')+'</button></th>').join('')+
    (list.length<3?'<th scope="col"><a class="add-col" href="#directory">'+icon('plus')+'添加导师</a></th>':'')+
    '</tr></thead><tbody>'+(full?attributes:publicInfo).map(([label,key])=>'<tr><th scope="row">'+label+'</th>'+list.map(m=>'<td>'+value(m,key)+'</td>').join('')+(list.length<3?'<td></td>':'')+'</tr>').join('')+
    '</tbody></table></div><p class="meta">横线表示尚未填写。</p>'+(full?'':locked(list.some(m=>m.hasDetails)));
}
const roleName={viewer:'普通用户',member:'会员用户',admin:'管理员'};
const roleInfo={viewer:'基础资料与免费筛选',member:'可查看完整培养信息',admin:'可维护导师资料和会员权限'};
const membershipName={free:'普通用户',pending:'待审核',member:'会员',rejected:'未通过',revoked:'已撤销'};
const numberText=n=>'XG'+String(n).padStart(5,'0');
const dateText=iso=>new Date(iso).toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai'});
function showProfile(){
  const {role,profile,preview}=session;
  const active=canReadDetails(),pending=profile.membership==='pending';
  const entries=[
    ['book','导师库',mentors.length,'directory'],
    ['bookmark','我的收藏',state.saved.length,'saved'],
    ['compare','导师对比',state.compare.length,'compare']
  ];
  const benefits=[
    ['导师基本资料与全部筛选',true],['收藏、基础信息对比与主题切换',true],
    ['查看公开问答',true],[isAdmin()?'留言管理':'向管理员提问',active],['导师简介与完整培养信息',active],['培养信息多导师对比',active]
  ];
  const update={pending:'申请已提交，等待管理员审核。',rejected:'上次申请未通过，可以重新申请。',revoked:'会员权限已撤销，可以重新申请。'};
  $('#page-profile').innerHTML='<div class="subhead"><h2>个人中心</h2><button class="text-button" data-action="refresh-role">'+icon('resetIcon')+'刷新身份</button></div>'+
    '<div class="profile-banner"><span class="profile-icon">'+icon('user')+'</span><div><div class="profile-id">'+roleName[role]+'<span>'+icon('check')+'已登录</span></div>'+
    '<p>'+escapeHTML(session.username)+'　·　用户编号 '+numberText(profile.number)+'　·　'+dateText(profile.joined)+' 加入</p></div>'+
    '<a class="secondary" href="#logout" data-logout>'+icon('out')+'退出登录</a></div>'+
    '<div class="stats">'+entries.map(([i,t,count,link])=>'<a href="#'+link+'">'+icon(i)+'<span>'+t+'</span><strong>'+count+'</strong>'+icon('next')+'</a>').join('')+'</div>'+
    '<p class="device-note">收藏与对比保存在当前浏览器，主题偏好跟随账号。</p>'+
    '<div class="profile-grid"><section><h3>我的权限</h3>'+
    benefits.map(([text,on])=>'<div class="benefit">'+icon(on?'check':'lock')+text+'<span>'+(on?'已开放':'会员可见')+'</span></div>').join('')+
    (isAdmin()?'<div class="benefit">'+icon('check')+'导师维护与会员审核<span>管理员</span></div>':'')+
    '</section><section><h3>'+(isAdmin()?'管理快捷入口':active?'会员权益':'会员申请')+'</h3>'+
    (isAdmin()?'<p>管理导师资料、审核会员申请，也可以预览普通用户能看到的页面。</p><div class="entry-actions"><a class="primary" href="#admin">导师管理</a><a class="secondary" href="#accounts">会员管理</a><a class="secondary" href="#board">留言管理</a><a class="text-button" href="/?preview=viewer">预览普通用户'+icon('next')+'</a></div>':
    '<p>会员可以查看已收录的指导方式、工位、补贴、组会和实习安排。各导师的资料完整度不同。</p>'+sample()+
    (preview?'<p>预览状态下无法提交申请。</p>':active?'<div class="entry-actions"><a class="primary" href="#directory">查看导师库</a><a class="secondary" href="#board">留言板</a></div>':
      '<p role="status">'+(update[profile.membership]||'内测期间免费，申请提交后由管理员审核。')+'</p>'+
      (pending?'<span class="roster-status">审核中</span>':'<button class="primary" data-action="apply">'+(profile.membership==='free'?'申请会员':'重新申请')+'</button>')))+
    '</section></div>';
}
async function apply(button){
  button.disabled=true;
  try{
    await api('/api/membership','POST',{});
    if(!session)return;
    session.profile.membership='pending';
    showProfile();toast('已提交会员申请');
    await refreshIdentity();
  }catch(e){button.disabled=false;toast(e.message);if(e.status===409)refreshIdentity()}
}
let management=[],accountFilter='all';
const actions={invite:'免费开通',approve:'通过申请',reject:'驳回申请',revoke:'撤销会员'};
function renderAccounts(){
  const query=$('#user-query').value.trim().toUpperCase();
  const options=[['all','全部'],['pending','待审核'],['member','会员']];
  $('#member-tabs').innerHTML=options.map(([id,label])=>'<button data-filter-users="'+id+'" aria-pressed="'+(accountFilter===id)+'">'+label+' '+management.filter(a=>id==='all'||a.membership===id).length+'</button>').join('');
  const filtered=management.filter(a=>(accountFilter==='all'||accountFilter===a.membership)&&numberText(a.number).includes(query));
  $('#users').innerHTML=filtered.length?filtered.map(a=>{
    const buttons=a.membership==='pending'?['approve','reject']:a.membership==='member'?['revoke']:['invite'];
    return '<article class="user-row"><strong>'+numberText(a.number)+'</strong><span>'+membershipName[a.membership]+'</span><small>加入于 '+dateText(a.joined)+'　·　更新于 '+dateText(a.changed)+'</small><div>'+
      buttons.map(action=>'<button class="'+(action==='approve'?'primary':'secondary')+'" data-review="'+action+'" data-number="'+a.number+'">'+actions[action]+'</button>').join('')+'</div></article>';
  }).join(''):'<p class="empty-message">'+(query?'未找到匹配的用户编号':management.length?'该分类暂无用户':'暂无其他注册用户。')+'</p>';
}
async function loadAccounts(){
  const box=$('#users');
  box.textContent='正在加载用户…';
  try{
    const result=await api('/api/admin/accounts');
    if(!isAdmin()||state.page!=='accounts')return;
    management=result.accounts;
    renderAccounts();
  }catch(e){box.textContent=e.message}
}
function review(button){
  const record=management.find(a=>a.number===Number(button.dataset.number));
  if(!record)return;
  const action=button.dataset.review;
  const text={invite:'核对用户编号后，可直接为该用户免费开通会员，无需提交申请。',approve:'通过后，该用户可查看所有已收录的培养信息。',reject:'该用户仍可查看基础资料，并可重新申请。',revoke:'撤销后，该用户将无法继续读取会员资料。'};
  const form=dialogFrame(actions[action],'<div class="confirm-body"><strong>'+numberText(record.number)+'</strong><p>'+text[action]+'</p></div>','确认'+actions[action],true);
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(saving)return;
    saving=true;
    const submit=form.querySelector('[type=submit]');
    submit.disabled=true;
    try{
      await api('/api/admin/accounts/'+record.number,'PUT',{action,revision:record.revision});
      editor.close();toast('会员状态已更新');await loadAccounts();
    }catch(e){
      if(e.status===409){editor.close();toast(e.message);await loadAccounts()}
      else if(editor.open)saveError(e.message);
    }finally{submit.disabled=false;saving=false}
  });
  editor.showModal();
}
$('#user-query').addEventListener('input',renderAccounts);
document.addEventListener('click',e=>{
  const button=e.target.closest('button');
  if(!button||!ready)return;
  const d=button.dataset;
  if(d.action==='apply')apply(button);
  if(d.action==='refresh-role')refreshIdentity(true);
  if(d.action==='retry-compare')renderComparison();
  if(!isAdmin()||state.page!=='accounts'||saving)return;
  if(d.filterUsers){accountFilter=d.filterUsers;renderAccounts()}
  if(d.action==='reload-users')loadAccounts();
  if(d.review)review(button);
  if(d.manage==='dismiss')editor.close();
});
function renderGuide(){
  const sections=[['明确个人目标','研究兴趣','升学与就业意向'],['了解导师与课题组','研究方向','指导方式','工位与补贴','实习安排'],['联系导师','个人简历','联系邮件','沟通记录']];
  $('#page-guide').innerHTML='<div class="subhead"><h2>选导指南</h2><span class="list-meta">目录预览</span></div><div class="guide-list">'+
    sections.map(([header,...topics],i)=>'<details '+(!i?'open':'')+'><summary>'+icon('book')+header+icon('down')+'</summary><div>'+
      topics.map(label=>'<p>'+label+'<span>待补充</span></p>').join('')+'</div></details>').join('')+'</div>';
}
function render(){
  if(!ready)return;
  const browsing=['directory','saved'].includes(state.page);
  $('#page-directory').hidden=state.page!=='directory';
  $('#listing').hidden=!browsing;
  $('#page-compare').hidden=state.page!=='compare';
  $('#page-board').hidden=state.page!=='board';
  $('#page-profile').hidden=state.page!=='profile';
  $('#page-accounts').hidden=state.page!=='accounts'||!isAdmin();
  if(state.page==='profile')showProfile();
  $('#page-guide').hidden=state.page!=='guide';
  $('#page-admin').hidden=state.page!=='admin'||!isAdmin();
  const managing=['admin','accounts'].includes(state.page);
  $('#admin-switch').href=managing?'#directory':'#admin';
  $('#admin-switch').innerHTML=managing?icon('book')+'用户端':icon('manage')+'管理端';
  if(browsing){renderFilters();renderCards()}
  if(state.page==='compare')renderComparison();
  else $('#page-compare').replaceChildren();
  renderTray();
}
async function route(){
  if(!ready)return;
  if(panel.open)panel.close();
  if(editor.open)editor.close();
  closeMenus();
  board.clear();
  const page=location.hash.slice(1);
  const manage=['admin','accounts'].includes(page);
  state.page=['saved','compare','guide','directory','profile','board'].includes(page) || (manage&&isAdmin()) ?page:'directory';
  if(manage&&!isAdmin()){
    history.replaceState(null,'','#directory');
    toast('当前账号仅可查看导师资料');
  }
  const names={directory:'导师库',compare:'导师对比',guide:'选导指南',saved:'我的收藏',admin:'导师管理',accounts:'会员管理',profile:'个人中心',board:'留言板'};
  document.title=names[state.page]+' · 西安工业大学导师选择指导平台';
  $$('#nav a').forEach(a=>{
    if(a.hash==='#'+state.page)a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  });
  render();
  window.scrollTo(0,0);
  if(state.page==='admin')await loadAdmin();
  if(state.page==='board')await board.open();
  if(state.page==='accounts')await loadAccounts();
  if(state.page==='profile')await refreshIdentity();
}
function toggleMember(key,id){
  const list=state[key],index=list.indexOf(id);
  if(index!==-1)list.splice(index,1);
  else if(key==='compare'&&list.length>=3){
    if(panel.open){
      $('.panel-actions').setAttribute('data-limit','最多对比 3 位导师，请先移出一位');
    }else toast('最多对比 3 位导师，请先移出一位');
    return;
  }else list.push(id);
  saveList(key);
  if(panel.open){
    const m=getMentor(id);
    $('.panel-actions').removeAttribute('data-limit');
    $('.panel-actions').innerHTML=bookmark(m,true)+compareButton(m,true);
    $('.panel-actions [data-'+(key==='saved'?'save':'compare')+']').focus({preventScroll:true});
  }
  if(key==='saved'&&!panel.open)toast(index!==-1?'已取消收藏':'已添加到我的收藏');
  render();
}
function reset(){
  state.filters={};state.query='';$('#search').value='';render();
}
function search(){
  state.query=$('#search').value.trim();
  render();
}
$('#search-form').addEventListener('submit',e=>{e.preventDefault();search()});
$('#search').addEventListener('input',e=>{if(!e.target.value&&state.query)search()});
document.addEventListener('click',e=>{
  if(e.target===panel){
    const box=panel.getBoundingClientRect();
    if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)panel.close();
  }
  const b=e.target.closest('button');
  if(ready&&b?.dataset.pickTheme){
    commitTheme(b.dataset.pickTheme);
    closeMenus(true);
    return;
  }
  const opening=b?.getAttribute('aria-expanded')==='false';
  closeMenus();
  if(e.target.closest('a[href="#directory"]')&&state.page==='directory'){
    e.preventDefault();reset();window.scrollTo(0,0);
  }
  if(!b||!ready)return;
  const d=b.dataset;
  if(d.toggle&&opening){
    b.setAttribute('aria-expanded','true');
    $('#menu-'+d.toggle).hidden=false;
    if(d.toggle==='themes'&&e.detail===0)themeMenu.querySelector('[aria-pressed=true]').focus();
  }else if(d.select){
    if(d.select==='order')state.order=d.value;
    else state.filters[d.select]=d.value;
    render();
    $('[data-toggle="'+d.select+'"]').focus({preventScroll:true});
  }else if(d.clear){
    if(d.clear==='query'){state.query='';$('#search').value=''}
    else delete state.filters[d.clear];
    render();
  }else if(d.mode){
    state.mode=d.mode;renderCards();
  }else if(d.save||d.compare){
    const name=d.save?'save':'compare',id=d.save||d.compare;
    const fromTray=b.closest('#tray');
    toggleMember(d.save?'saved':'compare',id);
    if(!panel.open&&!fromTray)$('[data-'+name+'="'+id+'"]')?.focus({preventScroll:true});
  }else if(d.detail)detail(d.detail);
  else if(d.action==='reset')reset();
  else if(d.action==='clear'){state.compare=[];saveList('compare');render()}
  else if(d.action==='home')location.hash='directory';
  else if(d.action==='close')panel.close();
});
document.addEventListener('keydown',e=>{
  const menu=$('.menu:not([hidden])');
  if(e.key==='Escape')closeMenus(true);
  if(menu && menu.id!=='menu-account' && ['ArrowDown','ArrowUp'].includes(e.key)){
    e.preventDefault();
    const items=[...menu.querySelectorAll('button')];
    const pos=items.indexOf(document.activeElement);
    const next=pos<0?(e.key==='ArrowUp'?items.length-1:0):(pos+(e.key==='ArrowUp'?-1:1)+items.length)%items.length;
    items[next].focus();
  }
});
document.addEventListener('focusin',e=>{
  if(!e.target.closest('.menu')&&!e.target.closest('[aria-expanded=true]'))closeMenus();
});

const editor=$('#editor');
const adminQuery=$('#admin-query');
const adminResults=$('#admin-results');
const reloadError='暂时无法连接服务，请稍后重试。';
let loadingAdmin=false;
let saving=false;
function showGate(login){
  ready=false;
  board.clear();
  $('#page-board').hidden=true;
  closeMenus();
  document.documentElement.classList.remove('loading');
  paintTheme('night');
  if(panel.open)panel.close();
  if(editor.open)editor.close();
  session=null;adminRows=[];mentors=[];management=[];state.saved=[];state.compare=[];
  for(const id of ['nav','account','page-accounts','page-profile','preview-bar','page-admin','page-directory','listing','page-compare','page-guide','tray'])$('#'+id).hidden=true;
  for(const id of ['cards','users','page-profile','page-compare','panel','editor','admin-results','filters','current-filters','tray'])$('#'+id).replaceChildren();
  $('#welcome').hidden=false;
  $('#access').hidden=!login;
  $('#retry').hidden=login;
  $('#access-hint').textContent=login?'登录后即可筛选导师、收藏和对比。':reloadError;
  if(login) accessMode(false);
}
const access=$('#access');
let signingUp=false;
function accessMode(signup){
  signingUp=signup;
  $('#confirm-row').hidden=!signup;
  access.elements.confirm.disabled=!signup;
  access.elements.confirm.required=signup;
  access.elements.password.autocomplete=signup?'new-password':'current-password';
  access.elements.password.placeholder=signup?'设置 10–128 位密码':'请输入密码';
  access.elements.password.value=access.elements.confirm.value='';
  $('#access-hint').textContent=signup?'免费注册，使用导师筛选和公开问答。':'登录后即可筛选导师、收藏和对比。';
  $('#access-error').textContent='';
  $('#access .primary').textContent=signup?'注册并登录':'登录';
  $('#access .access-switch span').textContent=signup?'已有账号？':'还没有账号？';
  $('#switch-access').textContent=signup?'去登录':'免费注册';
}
$('#retry').onclick=()=>location.reload();
$('#switch-access').onclick=()=>{accessMode(!signingUp);access.elements.username.focus()};
access.onsubmit=async e=>{
  e.preventDefault();
  const {username,password,confirm}=Object.fromEntries(new FormData(access));
  const error=$('#access-error');
  if(signingUp && password!==confirm){error.textContent='两次输入的密码不一致。';return}
  error.textContent='';
  const submit=$('#access .primary');
  submit.disabled=$('#switch-access').disabled=true;
  try{
    await api(signingUp?'/api/register':'/api/login','POST',{username,password});
    location.replace('/'+location.hash);
  }catch(e){
    error.textContent=e.message;
    submit.disabled=$('#switch-access').disabled=false;
  }
};
document.addEventListener('click',async e=>{
  if(!e.target.closest('[data-logout]'))return;
  e.preventDefault();
  try{await api('/api/logout','POST',{});location.replace('/')}
  catch(e){toast(e.message)}
});
async function api(path,method='GET',data){
  const options={method,credentials:'same-origin',cache:'no-store',redirect:'manual',headers:{'Accept':'application/json'}};
  if(new URLSearchParams(location.search).get('preview')==='viewer')options.headers['X-Preview-Role']='viewer';
  if(data){
    options.headers['Content-Type']='application/json';
    options.headers['X-Requested-With']='mentor-guide';
    options.body=JSON.stringify(data);
    if(path==='/api/theme')options.keepalive=true;
  }
  let response;
  try{response=await fetch(path,options)}catch{throw new Error(reloadError)}
  if((response.status===401&&path!=='/api/login')||response.type==='opaqueredirect'){
    showGate(true);throw new Error('请重新登录。');
  }
  if(!response.headers.get('content-type')?.includes('application/json'))throw new Error(reloadError);
  const result=await response.json();
  if(!response.ok){
    if(response.status===403 && path==='/api/session')showGate(true);
    const e=new Error(result.message||reloadError);e.status=response.status;throw e;
  }
  return result;
}
let checking=null;
async function refreshIdentity(notify=false){
  if(!ready)return;
  if(checking)return checking;
  checking=(async()=>{
    try{
      const next=await api('/api/session');
      if(!session)return;
      if(next.id!==session.id || next.role!==session.role || !!next.preview!==!!session.preview){
        showGate(false);location.reload();return;
      }
      const changed=next.profile.revision!==session.profile.revision;
      session.profile=next.profile;
      if(changed && state.page==='profile')showProfile();
      if(notify)toast('身份信息已更新');
    }catch(e){if(notify&&ready)toast(e.message)}
    finally{checking=null}
  })();
  return checking;
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshIdentity()});
setInterval(()=>{if(!document.hidden&&ready&&(session.role==='member'||session.profile.membership==='pending'))refreshIdentity()},60000);
async function initialize(){
  try{
    session=await api('/api/session');
    if(!session.id || !['admin','viewer','member'].includes(session.role))return showGate(true);
    initThemes();
    syncDirectory((await api('/api/mentors')).mentors);
    $('#account-role').textContent=roleName[session.role];
    $('#account-permission').textContent=roleInfo[session.role];
    $('#account-toggle').title=roleName[session.role]+' · 个人中心';
    $('#preview-bar').hidden=!session.preview;
    $('#board-link').hidden=false;
    $('#account-admin').hidden=!isAdmin();
    $('#welcome').hidden=true;
    $('#nav').hidden=false;
    $('#account').hidden=false;
    $('#admin-switch').hidden=!isAdmin();
    ready=true;renderGuide();await route();
    document.documentElement.classList.remove('loading');
  }catch{if($('#access').hidden)showGate(false)}
}
async function loadAdmin(){
  if(!isAdmin()||loadingAdmin)return;
  loadingAdmin=true;
  adminResults.innerHTML='<p class="empty-message">正在读取导师资料…</p>';
  $('#admin-tabs').replaceChildren();
  $('[data-manage="new"]').disabled=true;
  try{
    const {mentors:rows}=await api('/api/admin/mentors');
    if(!isAdmin())return;
    adminRows=rows;
    syncDirectory(rows.filter(m=>!m.archived));
    render();renderAdmin();
  }catch{
    adminResults.innerHTML='<div class="empty-message"><p>'+reloadError+'</p><button class="secondary" data-manage="reload">重新加载</button></div>';
  }finally{
    loadingAdmin=false;
    $('[data-manage="new"]').disabled=false;
  }
}
function renderAdmin(){
  const match=(m,tab)=>tab==='all'||m.archived===(tab==='archived');
  $('#admin-tabs').innerHTML=[['all','全部'],['active','展示中'],['archived','已下架']].map(([id,label])=>
    '<button data-tab="'+id+'" aria-pressed="'+(adminTab===id)+'">'+label+' <span>'+adminRows.filter(m=>match(m,id)).length+'</span></button>').join('');
  const query=adminQuery.value.trim().replace(/\s/g,'').toLowerCase();
  const rows=adminRows.filter(m=>match(m,adminTab)&&[m.name,m.school,m.major,m.training,...m.topics].some(v=>v.toLowerCase().replace(/\s/g,'').includes(query)));
  if(!rows.length){
    adminResults.innerHTML='<div class="empty-message"><p>'+(query?'没有找到匹配的导师':adminTab==='archived'?'暂无已下架的导师':'暂无导师资料')+'</p>'+
      (query?'<button class="secondary" data-manage="clear-search">清空搜索</button>':'')+'</div>';return;
  }
  adminResults.innerHTML='<div class="roster"><div class="roster-row roster-head"><span>导师</span><span>学院与专业</span><span>培养类型</span><span>展示状态</span><span>操作</span></div>'+
    rows.map(m=>'<article class="roster-row" aria-label="'+escapeHTML(m.name)+'">'+
      '<div class="roster-id">'+avatar(m)+'<div><strong>'+escapeHTML(m.name)+'</strong><small>'+escapeHTML(m.title||'—')+'</small></div></div>'+
      '<div class="roster-major">'+escapeHTML(m.school||'—')+'<small>'+escapeHTML(m.major||'—')+'</small></div>'+
      '<span class="roster-type">'+value(m,'training')+'</span>'+
      '<span class="roster-status'+(m.archived?' archived':'')+'">'+(m.archived?'已下架':'展示中')+'</span>'+
      '<div class="roster-actions"><button data-manage="edit" data-id="'+m.id+'">'+icon('edit')+'编辑</button>'+
      '<button data-manage="visibility" data-id="'+m.id+'">'+(m.archived?'上架':'下架')+'</button></div></article>').join('')+'</div>';
}
function field(key,label,limit,placeholder='',required=false,wide=false,rows=0){
  const attrs='name="'+key+'" maxlength="'+limit+'" placeholder="'+placeholder+'"'+(required?' required':'');
  return '<label'+(wide?' class="wide"':'')+'><span>'+label+(required?' <b aria-hidden="true">*</b>':'')+'</span>'+
    (rows?'<textarea rows="'+rows+'" '+attrs+'></textarea>':'<input type="text" '+attrs+'>')+'</label>';
}
function selectField(name,label,choices){
  return '<label><span>'+label+'</span><select name="'+name+'">'+choices.map(([v,t])=>'<option value="'+escapeHTML(v)+'">'+escapeHTML(t)+'</option>').join('')+'</select></label>';
}
function selectOptions(list){return [['','暂未填写'],...list.map(v=>[v,v])]}
function dialogFrame(title,body,submit,small=false){
  editor.classList.toggle('small',small);
  editor.innerHTML='<form id="profile-form" autocomplete="off"><div class="panel-heading"><h2 id="editor-title">'+title+'</h2>'+
    '<button type="button" class="icon-button" data-manage="dismiss" aria-label="关闭">'+icon('close')+'</button></div>'+
    body+'<div class="panel-actions actions"><p id="save-error" role="alert" hidden></p>'+
    '<button type="button" class="secondary" data-manage="dismiss">取消</button>'+
    '<button type="submit" class="primary">'+submit+'</button></div></form>';
  return $('#profile-form');
}
function editMentor(m){
  const training=[...new Set(['严厉型','放养型',...adminRows.map(r=>r.training).filter(Boolean)])];
  const form=dialogFrame(m?'编辑导师':'新建导师',
    '<fieldset><legend>基本信息 · 免费可见</legend><div class="form-grid">'+
    field('name','导师姓名',40,'请输入姓名',true)+field('title','职称',40,'如教授、副教授')+
    selectField('trainingSelect','培养类型',[...selectOptions(training),['__custom__','自定义…']])+
    field('customTraining','自定义培养类型',30,'输入新的培养类型',false,true)+
    field('topics','研究方向',730,'多项用顿号或逗号分隔',false,true)+
    field('contact','联系方式',250,'如公开的办公邮箱',false,true,2)+
    '</div></fieldset><fieldset><legend>培养与实习 · 会员可见</legend><div class="form-grid">'+
    field('bio','导师简介',1800,'填写研究经历、研究兴趣等',false,true,3)+
    field('mentoring','指导方式',500,'如一对一指导、项目制',false,true,2)+
    workConditions.map(([label,key,hint])=>field(key,label,500,hint,false,false,2)).join('')+
    field('meetings','组会频率',250,'如每周一次',false,true,2)+
    field('internships','实习安排',500,'填写实习时间、申请条件等',false,true,2)+'</div></fieldset>'+
    '<fieldset><legend>招生信息 · 免费可见</legend><div class="form-grid">'+
    field('school','所属学院',80,'请输入学院名称')+field('major','招生专业',100,'请输入招生专业')+
    selectField('degree','学位类型',selectOptions(['专业学位','学术学位','专业学位和学术学位']))+'</div></fieldset>'+
    '<div class="publish-option"><label><input type="checkbox" name="visible"> 在用户端展示</label></div>',
    m?'保存修改':'创建导师');
  const el=key=>form.elements.namedItem(key);
  for(const input of form.querySelectorAll('input[type=text],textarea')){
    input.value=(input.name==='topics'?m?.topics.join('、'):m?.[input.name])||'';
  }
  el('visible').checked=!m?.archived;
  el('trainingSelect').value=m?.training||'';
  el('degree').value=m?.degree||'';
  const setCustom=()=>{
    const custom=el('trainingSelect').value==='__custom__';
    el('customTraining').closest('label').hidden=!custom;
    el('customTraining').required=custom;
  };
  setCustom();
  el('trainingSelect').addEventListener('change',setCustom);
  form.addEventListener('submit',e=>{
    e.preventDefault();
    for(const input of form.querySelectorAll('[required]')){
      if(!input.value.trim()){
        input.focus();return saveError('请填写'+input.closest('label').querySelector('span').textContent.replace('*','').trim()+'。');
      }
    }
    const data=Object.fromEntries(new FormData(form));
    const profile={...data,topics:data.topics.split(/[,，、;；]/).map(v=>v.trim()).filter(Boolean),
      training:data.trainingSelect==='__custom__'?data.customTraining:data.trainingSelect,archived:!el('visible').checked};
    delete profile.trainingSelect;delete profile.customTraining;delete profile.visible;
    saveMentor(m,profile,m?'导师资料已更新':profile.archived?'导师已创建，暂不展示':'导师已创建并展示');
  });
  editor.showModal();
  editor.scrollTop=0;
  el('name').focus({preventScroll:true});
}
function changeVisibility(m){
  const verb=m.archived?'上架':'下架';
  const form=dialogFrame(verb+'导师',
    '<div class="confirm-body">'+identity(m,{link:false})+'<p>'+(m.archived?'上架后，用户可以在导师库查看这位导师的资料。':'下架后，用户将无法查看这位导师的资料。管理员可随时重新上架。')+'</p></div>',
    '确认'+verb,true);
  form.addEventListener('submit',e=>{
    e.preventDefault();saveMentor(m,{...m,archived:!m.archived},'导师已'+verb);
  });
  editor.showModal();
}
function saveError(message,conflict=false){
  const error=$('#save-error');
  error.hidden=false;error.textContent=message;
  if(conflict)error.insertAdjacentHTML('beforeend','<button type="button" data-manage="reload">重新加载</button>');
}
async function saveMentor(previous,profile,message){
  if(saving||!isAdmin())return;
  saving=true;
  $('#save-error').hidden=true;
  const buttons=editor.querySelectorAll('button');
  buttons.forEach(b=>b.disabled=true);
  const submit=editor.querySelector('[type=submit]'),label=submit.textContent;
  submit.textContent='保存中…';
  try{
    const {mentor}=await api('/api/mentors'+(previous?'/'+previous.id:''),previous?'PUT':'POST',
      {...profile,version:previous?.version});
    adminRows=[mentor,...adminRows.filter(m=>m.id!==mentor.id)];
    syncDirectory(adminRows.filter(m=>!m.archived));
    if(!previous || (adminTab==='archived'&&!mentor.archived)||(adminTab==='active'&&mentor.archived))adminTab='all';
    if(!previous || previous.name!==mentor.name)adminQuery.value='';
    editor.close();render();renderAdmin();toast(message);
  }catch(e){if(editor.open)saveError(e.message,e.status===409)}
  finally{
    buttons.forEach(b=>b.disabled=false);
    submit.textContent=label;
    saving=false;
  }
}
editor.addEventListener('cancel',e=>{if(saving)e.preventDefault()});
adminQuery.addEventListener('input',()=>{if(!loadingAdmin&&isAdmin())renderAdmin()});
document.addEventListener('click',event=>{
  const button=event.target.closest('button[data-manage],button[data-tab]');
  if(!button||!isAdmin()||saving||state.page!=='admin')return;
  const {manage,id,tab}=button.dataset;
  if(tab){adminTab=tab;renderAdmin();return}
  if(manage==='dismiss'){editor.close();return}
  if(manage==='clear-search'){adminQuery.value='';renderAdmin();adminQuery.focus();return}
  if(manage==='reload'){editor.close();loadAdmin();return}
  if(manage==='new')return editMentor(null);
  const m=adminRows.find(row=>row.id===id);
  if(!m)return;
  if(manage==='edit')editMentor(m);
  if(manage==='visibility')changeVisibility(m);
});
window.addEventListener('hashchange',route);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
initialize();
