'use strict';
const board=(()=>{
  const root=document.getElementById('page-board');
  const modal=document.getElementById('board-modal');
  const statuses={private:'仅私信',pending:'待提问者确认',published:'已匿名公开',withdrawn:'已撤回授权',declined:'已拒绝公开',removed:'已取消公开'};
  const tabs={mine:'我的提问',faq:'常见问题',inbox:'留言管理'};
  const filters={all:'全部状态',waiting:'待回复',answered:'已回复',pending:'待确认公开',published:'已公开',pinned:'已置顶'};
  const canAsk=()=>session?.role==='member';
  const labels={expand:'同意扩大公开范围',reply:'保存回复',propose:'发送确认',agree:'同意并匿名公开',decline:'保持私密',withdraw:'撤回授权',remove:'取消公开',pin:'置顶',ask:'提交问题'};
  let current,items=[],categories=[],generation=0,sending=false;
  const esc=text=>escapeHTML(text);
  const button=(action,text,primary=false)=>'<button type="button" class="'+(primary?'primary':'secondary')+'" data-board="'+action+'">'+text+'</button>';
  const stamp=value=>new Date(value).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
  const options=map=>Object.entries(map).map(([key,label])=>'<option value="'+esc(key)+'">'+esc(label)+'</option>').join('');
  const categoryOptions=()=>options(Object.fromEntries(categories.map(c=>[c,c])));
  const preview=q=>'<div class="faq-preview"><strong>'+esc(q.summary)+'</strong><p>'+esc(q.answer)+'</p></div>';
  const categoryField=()=>'<label>问题分类<select name="category">'+categoryOptions()+'</select></label>';
  const field=(key,title,max,placeholder,rows=4)=>'<label>'+title+'<textarea name="'+key+'" required maxlength="'+max+'" rows="'+rows+'" placeholder="'+placeholder+'"></textarea></label>';
  function clear(){
    generation++;
    if(modal.open)modal.close();
    modal.replaceChildren();
    root.replaceChildren();
    items=[];categories=[];current=null;
  }
  async function open(){
    clear();
    current=isAdmin()?'inbox':canAsk()?'mine':'faq';
    root.innerHTML='<div class="subhead"><h2>留言板</h2><button class="text-button" data-board="refresh">'+icon('resetIcon')+'刷新</button>'+
      (isAdmin()?'':canAsk()?button('ask',icon('plus')+'我要提问',true):'<a class="secondary" href="#profile">查看会员权益</a>')+'</div>'+
      '<div class="board-nav">'+(isAdmin()?['inbox','mine','faq']:canAsk()?['mine','faq']:['faq','mine']).map(k=>'<button data-board-tab="'+k+'">'+tabs[k]+'</button>').join('')+'</div>'+
      '<div class="board-body"></div>';
    await load();
  }
  async function load(expand,keep=false){
    const version=++generation,box=root.querySelector('.board-body');
    const old=keep?[...box.querySelectorAll('input,select')].map(input=>input.value):[];
    items=[];
    root.querySelectorAll('[data-board-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.boardTab===current)));
    const askButton=root.querySelector('[data-board="ask"]');
    if(askButton)askButton.disabled=true;
    box.innerHTML='<p class="meta" role="status">正在读取留言…</p>';
    try{
      const result=await api('/api/board/'+current);
      if(generation!==version)return;
      items=result.items;
      categories=result.categories;
      if(askButton)askButton.disabled=false;
      const faq=current==='faq',admin=current==='inbox';
      const note=faq?'公开问答可免费查阅。会员可向管理员私下提问。':admin?'私下回复仅提问者和管理员可见。整理为匿名问答后，需由提问者确认才能公开。':
        canReadDetails()?'问题默认私密。只有你和管理员能查看原文及回复。':'你可以查看历史提问、拒绝公开或撤回授权。提交新问题需开通会员。';
      box.innerHTML='<div class="board-note">'+icon(faq?'book':'lock')+note+'</div>'+
        '<div class="board-tools"><label class="admin-search">'+icon('search')+'<input type="search" aria-label="搜索问答" placeholder="搜索问题或回复"></label>'+
        (faq?'':'<select aria-label="筛选分类"><option value="">全部分类</option>'+categoryOptions()+'</select><select aria-label="筛选状态">'+options(filters)+'</select>')+
        '<span class="board-total" aria-live="polite"></span></div><div class="board-list"></div>';
      box.querySelectorAll('input,select').forEach((input,i)=>{if(old[i])input.value=old[i]});
      list(expand);
    }catch(e){
      if(generation!==version)return;
      box.innerHTML='<div class="empty-message">'+esc(e.message)+' '+button('refresh','重试')+'</div>';
      if(e.status===403)refreshIdentity();
    }
  }
  function matches(q,filter){
    if(!filter||filter==='all')return true;
    if(filter==='waiting')return !q.reply;
    if(filter==='answered')return !!q.reply;
    if(filter==='pinned')return !!q.pinned;
    return q.sharing===filter;
  }
  function list(expand){
    const [input,category,status]=root.querySelectorAll('.board-tools input,.board-tools select');
    if(!input)return;
    const keyword=input.value.trim().toLowerCase();
    const rows=items.filter(q=>(!keyword||[q.question,q.reply,q.summary,q.answer].some(text=>text?.toLowerCase().includes(keyword)))&&
      (!category?.value||category.value===q.category)&&matches(q,status?.value));
    const faq=current==='faq',admin=current==='inbox';
    root.querySelector('.board-total').textContent='共 '+rows.length+' 条';
    const area=root.querySelector('.board-list');
    if(!rows.length){
      const [title,note]=items.length?['没有匹配的问答','请尝试其他关键词或筛选条件。']:
        faq?['暂时没有常见问题','经提问者同意的匿名问答会收录在这里。']:
        admin?['暂时没有留言','收到新问题后，可在这里分类、回复和整理问答。']:
        ['还没有提问',isAdmin()?'请在留言管理中查看和回复会员提问。':canAsk()?'可以询问导师选择、工位安排或实习等问题。':'开通会员后，可以向管理员私下提问。'];
      area.innerHTML='<div class="board-empty">'+icon(faq?'book':'message')+'<h3>'+title+'</h3><p>'+note+'</p>'+
        (items.length?button('reset','清空筛选'):!faq&&!admin&&canAsk()?button('ask','提出第一个问题',true):'')+'</div>';
      return;
    }
    area.innerHTML=rows.map(q=>{
      const pin=q.pinned?'<span class="board-pin">'+icon('pin')+'置顶</span>':'';
      if(faq)return '<details class="board-item"><summary>'+pin+'<strong>'+esc(q.summary)+'</strong>'+icon('down')+'</summary><p class="faq-text">'+esc(q.answer)+'</p></details>';
      const restricted=q.sharing==='published'&&q.audience==='members';
      const status=restricted?'仅会员和管理员可见':q.sharing==='pending'&&!admin?'请确认匿名稿':statuses[q.sharing];
      const reply=q.reply?'<div class="board-reply"><b>管理员回复</b><p>'+esc(q.reply)+'</p></div>':'';
      const canPropose=q.reply&&!['declined','withdrawn'].includes(q.sharing);
      let controls='';
      if(admin){
        if(q.sharing==='published')controls+=button('pin',q.pinned?'取消置顶':'置顶');
        if(['pending','published'].includes(q.sharing))controls+=button('remove',q.sharing==='pending'?'撤回邀请':'取消公开');
        if(canPropose)controls+=button('propose',q.summary?'修订匿名稿':'整理为常见问题');
        controls+=button('reply',q.reply?'编辑回复':'回复问题',true);
      }else if(q.sharing==='pending'){
        controls=button('decline','保持私密')+(canReadDetails()?button('agree','确认匿名稿',true):'');
      }else if(q.sharing==='published'){
        controls=button('withdraw','撤回授权');
        if(restricted&&canReadDetails())controls+=button('expand','允许普通用户查看',true);
      }
      const draft=q.summary?'<section class="shared-copy"><b>'+(q.sharing==='pending'?'待确认的匿名稿':'已公开的匿名问答')+'</b>'+preview(q)+'</section>':'';
      return '<details class="board-item" data-question="'+esc(q.id)+'" '+(q.id===expand?'open':'')+'><summary><div class="board-row"><div class="board-meta">'+pin+
        '<b>'+esc(q.category)+'</b><span>'+(q.reply?'已回复':'待回复')+'</span><span>'+status+'</span><time>'+stamp(q.created)+'</time></div>'+
        '<strong>'+esc(q.question)+'</strong></div>'+icon('down')+'</summary>'+
        '<div class="board-content">'+reply+draft+(controls?'<div class="board-actions">'+controls+'</div>':'')+'</div></details>';
    }).join('');
  }
  function dialog(action,q){
    if(sending||modal.open)return;
    let title=labels[action],submit=title,body='';
    if(action==='ask'){
      title='向管理员提问';
      body='<p>原文仅你和管理员可见。请勿填写姓名、学号或联系方式。</p>'+categoryField()+field('question','我的问题',1200,'请描述具体情况和想了解的问题',6);
    }else if(action==='reply'){
      title='私下回复';
      body='<blockquote>'+esc(q.question)+'</blockquote>'+categoryField()+field('reply','管理员回复',2400,'只有提问者和管理员可以看到这条回复',6);
    }else if(action==='propose'){
      title='整理匿名问答';
      body='<p>请改写为共性问题，去除姓名、联系方式及可识别个人的细节。提问者确认后，所有已登录用户均可查看下方问答。</p>'+
        (q.sharing==='published'?'<p>发送修订后，旧版会立即下架，新版需重新获得同意。</p>':'')+
        '<details><summary>对照原始私信</summary><blockquote>'+esc(q.question)+'<br><br>'+esc(q.reply)+'</blockquote></details>'+
        field('summary','匿名问题',180,'用一句话概括共性问题',2)+field('answer','公开解答',2400,'只保留适用于其他用户的信息',5);
    }else if(action==='agree'||action==='expand'){
      title=action==='expand'?'扩大公开范围':'确认匿名公开';
      body='<p>同意后，以下问答会立即展示给所有已登录用户，包括普通用户、会员和管理员。请先检查是否仍含能识别你的信息。你可随时撤回授权。</p>'+preview(q);
    }else if(action==='decline'){
      body='<p>这份匿名稿将被丢弃，私信和回复继续保留。此问题不会再次发起公开邀请。</p>';
    }else if(action==='withdraw'){
      body='<p>问答将从常见问题区下架。原始提问和回复仍仅你和管理员可见。</p>';
    }else if(action==='remove'){
      title=submit=q.sharing==='pending'?'撤回邀请':'取消公开';
      body='<p>匿名稿将被移除，原始私信不受影响。再次公开需要提问者重新确认。</p>';
    }else return;
    modal.innerHTML='<form><div class="panel-heading"><h2 id="board-title">'+title+'</h2><button class="icon-button" type="button" data-board="cancel" aria-label="关闭">'+icon('close')+'</button></div>'+
      '<div class="board-fields">'+body+'<p role="alert"></p></div><div class="panel-actions">'+button('cancel','取消')+'<button type="submit" class="primary">'+submit+'</button></div></form>';
    const form=modal.querySelector('form');
    if(q)for(const key of ['category','reply','summary','answer']){
      const input=form.elements.namedItem(key);
      if(input)input.value=q[key];
    }
    form.onsubmit=e=>{
      e.preventDefault();
      const data=Object.fromEntries(new FormData(form));
      if(Object.values(data).some(text=>!text.trim())){form.querySelector('[role=alert]').textContent='请填写完整内容。';return}
      if(action==='agree'||action==='expand')data.audience='signed-in';
      save(action,q,data,form);
    };
    modal.showModal();
  }
  async function save(action,q,data,form){
    if(sending)return;
    sending=true;
    const version=generation;
    const controls=(form||root).querySelectorAll('button');
    controls.forEach(b=>b.disabled=true);
    try{
      const result=await api('/api/board/'+(q?q.id:'mine'),'POST',q?{action,revision:q.revision,...data}:data);
      if(generation!==version)return;
      if(modal.open)modal.close();
      if(action==='ask')current='mine';
      toast(({expand:'普通用户现在也可查看这条问答',ask:'问题已提交',reply:'回复已保存',propose:'匿名稿已发送，等待提问者确认',agree:'已匿名发布',decline:'已保留为私信',withdraw:'已撤回公开授权',remove:'匿名稿已移除',pin:data.pinned?'已置顶':'已取消置顶'})[action]);
      await load(result.id,action==='pin');
    }catch(e){
      if(version!==generation)return;
      if(e.status===409||e.status===403||e.status===404){
        if(modal.open)modal.close();
        toast(e.message);
        if(e.status===403)await refreshIdentity();
        if(generation===version)await load();
      }else if(form)form.querySelector('[role=alert]').textContent=e.message;
      else toast(e.message);
    }finally{sending=false;controls.forEach(b=>b.disabled=false)}
  }
  root.addEventListener('input',()=>list());
  root.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b||sending)return;
    if(b.dataset.boardTab){current=b.dataset.boardTab;return load()}
    const action=b.dataset.board;
    if(action==='refresh')return load(null,true);
    if(action==='reset')return load();
    if(action==='ask')return dialog('ask');
    const id=b.closest('[data-question]')?.dataset.question;
    const q=items.find(item=>item.id===id);
    if(!q)return;
    if(action==='pin')return save(action,q,{pinned:!q.pinned});
    dialog(action,q);
  });
  modal.addEventListener('click',e=>{if(!sending&&e.target.closest('[data-board="cancel"]'))modal.close()});
  modal.addEventListener('cancel',e=>{if(sending)e.preventDefault()});
  modal.addEventListener('close',()=>{if(!modal.open)modal.replaceChildren()});
  return {open,clear};
})();
