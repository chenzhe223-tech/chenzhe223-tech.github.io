'use strict';
const PasswordVault=(()=>{
 const host=document.querySelector('#passwordView');
 const lists=['ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz','0123456789','!@#$%^&*()-_=+[]{}:,.?'];
 const passwords=()=>records.filter(r=>r.type==='password');
 const button=(action,label,primary=false)=>'<button type="button" class="btn '+(primary?'primary':'')+'" data-pw="'+action+'">'+label+'</button>';
 let active=false,busy=false,deadline=0,timer;
 const limits=[1,5,15,30];
 let minutes=5;
 try{const n=Number(localStorage.getItem('kp.lockMinutes'));if(limits.includes(n))minutes=n;}catch{}
 function fields(r){
  if(r.type!=='password')return {};
  if(typeof r.account!=='string'||r.account.length>320||typeof r.website!=='string'||r.website.length>1000||
     !Number.isFinite(r.changed)||!Array.isArray(r.history)||r.history.length>5||
     r.history.some(h=>typeof h.key!=='string'||h.key.length>20000||!Number.isFinite(h.at)))throw Error('密码备份字段无效');
  return {type:'password',account:r.account,website:r.website,changed:r.changed,history:r.history};
 }
 function random(n){
  const data=new Uint32Array(1),limit=4294967296-4294967296%n;
  do{crypto.getRandomValues(data);}while(data[0]>=limit);
  return data[0]%n;
 }
 function generate(length,groups){
  const pool=groups.flat();
  const result=groups.map(g=>g[random(g.length)]);
  while(result.length<length)result.push(pool[random(pool.length)]);
  for(let i=result.length-1;i>0;i--){
   const j=random(i+1);
   [result[i],result[j]]=[result[j],result[i]];
  }
  return result.join('');
 }
 function level(value){
  if(value.length<12||new Set(value).size<6||/(password|qwerty|123456|abcdef|admin)/i.test(value)||/^(.{1,12})\1+$/.test(value))return '弱';
  const count=[/[A-Z]/,/[a-z]/,/\d/,/[^a-zA-Z0-9]/].filter(re=>re.test(value)).length;
  return value.length>=16&&count>=3?'强':'中等';
 }
 function maskAll(){
  host.querySelectorAll('[data-secret]').forEach(input=>input.type='password');
 }
 function check(){
  if(deadline&&Date.now()>=deadline){$('#lockBtn').click();return false;}
  return Boolean(deadline);
 }
 function touch(){
  if(!check())return;
  clearTimeout(timer);deadline=Date.now()+minutes*60000;timer=setTimeout(check,minutes*60000);
 }
 for(const event of ['pointerdown','keydown','input','wheel','touchmove'])document.addEventListener(event,touch,{capture:true,passive:true});
 document.addEventListener('visibilitychange',()=>{maskAll();check();});
 window.addEventListener('pageshow',check);
 function session(locked){
  if(locked){
   clearTimeout(timer);deadline=0;host.oninput=null;host.replaceChildren();closeModal();
   $('#cards').replaceChildren();$('#recycleView').querySelectorAll('.card').forEach(card=>card.remove());
  }else{deadline=Infinity;touch();if(active)list();}
 }
 function switchView(name){
  active=name==='passwords';host.oninput=null;host.replaceChildren();
  if(active&&cryptoKey)list();
 }
 function list(){
  host.oninput=null;
  host.innerHTML='<div class="pwbar"><h2>我的密码</h2>'+button('generator','密码生成器')+button('add','＋ 新增密码',true)+'</div>'+
   '<details class="card"><summary id="pwHealth"></summary><p id="pwAudit"></p><small>评分为无风险提示的记录占比，强度按长度、字符种类和常见模式估算。超过一年仅提醒复核。</small></details>'+
   '<div class="pwbar"><input id="pwSearch" type="search" placeholder="搜索名称、账号、分类、标签" aria-label="搜索密码"><label>闲置锁定 <select id="pwIdle">'+limits.map(n=>'<option '+(minutes===n?'selected':'')+' value="'+n+'">'+n+' 分钟</option>').join('')+'</select></label></div><div class="cards" id="pwList"></div>';
  $('#pwSearch').oninput=refresh;
  $('#pwIdle').onchange=e=>{minutes=Number(e.target.value);try{localStorage.setItem('kp.lockMinutes',minutes);}catch{}touch();};
  refresh();
 }
 function refresh(){
  if(!active||!$('#pwList')||!cryptoKey)return;
  const rows=passwords().sort((a,b)=>Number(b.favorite)-Number(a.favorite)||b.updatedAt-a.updatedAt);
  const counts=new Map();
  for(const r of rows)counts.set(r.key,(counts.get(r.key)||0)+1);
  const query=$('#pwSearch').value.trim().toLowerCase();
  let clean=0,weak=0,reused=0,old=0;
  $('#pwList').innerHTML=rows.map(r=>{
   const flags=[];
   if(level(r.key)==='弱'){weak++;flags.push('弱密码');}
   if(counts.get(r.key)>1){reused++;flags.push('重复');}
   if(Date.now()-r.changed>365*86400000){old++;flags.push('超过一年');}
   if(!flags.length)clean++;
   if(![r.name,r.account,r.website,r.purpose,...r.tags].join(' ').toLowerCase().includes(query))return '';
   const link=/^https?:\/\//i.test(r.website)?'<a href="'+esc(r.website)+'" rel="noopener noreferrer" target="_blank">登录 ↗</a>':'';
   return '<article class="card" data-id="'+esc(r.id)+'"><h3>'+esc(r.name)+'</h3>'+esc(r.account)+' '+link+'<p><small>'+esc([r.purpose,...r.tags,...flags].filter(Boolean).join(' · '))+' · 更新于 '+new Date(r.updatedAt).toLocaleDateString()+'</small></p><div class="pwbar">'+button('copy','复制密码',true)+button('edit','编辑')+button('star',r.favorite?'取消收藏':'收藏')+button('delete','删除')+'</div></article>';
  }).join('')||'<div class="empty">'+(rows.length?'未找到匹配记录':'可新增已有密码，或生成随机密码后保存。')+'</div>';
  $('#pwHealth').textContent='安全中心 · '+(rows.length?Math.round(clean*100/rows.length)+' 分':'暂无评分')+'　共 '+rows.length+' 条';
  $('#pwAudit').textContent='弱密码 '+weak+' · 重复使用 '+reused+' · 超过一年 '+old;
 }
 function secret(value,save=false){
  const row=document.createElement('div');row.className='pwbar pwrow';
  row.innerHTML='<input data-secret type="password" readonly aria-label="密码" autocomplete="off">'+button('show','查看')+button('copy','复制')+(save?button('saveOne','保存',true):'');
  row.firstChild.value=value;return row;
 }
 function generator(){
  host.innerHTML='<div class="card pwform"><div class="pwbar">'+button('back','‹ 我的密码')+'<h3>密码生成器</h3></div><div class="pwbar">'+[16,24,32].map((n,i)=>button(n,['日常','高强度','极高强度'][i]+' '+n)).join('')+'</div><label>自定义长度 <b id="pwSize">24</b> 位<input type="range" min="8" max="128" value="24" id="pwLength"></label><div class="pwbar">'+['大写','小写','数字','特殊符号'].map(x=>'<label><input type="checkbox" checked class="pwGroup">'+x+'</label>').join('')+'<label><input type="checkbox" id="pwExclude" checked>排除易混字符</label></div><label class="field">自定义符号<input id="pwSymbols" maxlength="128"></label><div class="pwbar"><label>生成组数 <select id="pwCount">'+Array.from({length:10},(_,i)=>'<option>'+(i+1)+'</option>').join('')+'</select></label>'+button('reroll','重新生成',true)+'</div><div id="pwResults"></div></div>';
  $('#pwSymbols').value=lists[3];
  host.oninput=roll;roll();
 }
 function roll(){
  const length=Number($('#pwLength').value),out=$('#pwResults');
  $('#pwSize').textContent=length;out.replaceChildren();
  const classes=[...host.querySelectorAll('.pwGroup')];
  const groups=classes.flatMap((box,i)=>{
   if(!box.checked)return [];
   const chars=i===3?$('#pwSymbols').value.replace(/[a-zA-Z0-9\s]/g,''):lists[i];
   return [[...new Set($('#pwExclude').checked?chars.replace(/[0OIl1|]/g,''):chars)]];
  });
  if(!groups.length||groups.some(g=>!g.length)){out.textContent='请选择字符类型，并为启用的符号组提供有效符号。';return;}
  for(let i=0;i<Number($('#pwCount').value);i++){
   const value=generate(length,groups);
   out.append('强度 · '+level(value),secret(value,true));
  }
 }
 function editor(r,value=''){
  host.oninput=null;
  const form=document.createElement('form');form.className='card pwform';form.autocomplete='off';
  form.innerHTML='<h3>'+(r?'编辑密码':'新增密码')+'</h3>'+
   [['name','应用名称',80],['account','登录账号',320],['key','密码',20000],['website','登录网址（https://）',1000],['purpose','分类',100],['tags','标签（逗号分隔）',160],['notes','备注',240]].map(([k,title,max])=>'<label class="field">'+title+'<input name="'+k+'" maxlength="'+max+'" '+(k==='key'?'type="password" data-secret autocomplete="new-password" required':k==='name'?'required':k==='purpose'?'list="pwCategories"':'')+'></label>'+(k==='key'?'<div class="pwbar pwrow">'+button('show','查看 10 秒')+'<span id="pwStrength"></span></div>':'')).join('')+
   '<datalist id="pwCategories"><option>工作</option><option>个人</option><option>金融</option><option>社交</option></datalist><details><summary>密码历史 · 最近 5 次</summary></details><p role="alert"></p><div class="pwbar pwfoot">'+button('back','取消')+'<button class="btn primary">保存密码</button></div>';
  host.replaceChildren(form);
  for(const input of form.querySelectorAll('input'))input.value=r?.[input.name]??(input.name==='key'?value:'');
  for(const h of r?.history||[])form.querySelector('details').append(new Date(h.at).toLocaleString(),secret(h.key));
  const key=form.elements.namedItem('key');
  key.oninput=()=>$('#pwStrength').textContent=key.value?'强度 · '+level(key.value):'';key.oninput();
  form.onsubmit=e=>{
   e.preventDefault();
   const data=Object.fromEntries(new FormData(form)),now=Date.now();
   data.name=data.name.trim();data.website=data.website.trim();data.tags=data.tags.split(/[,，]/).map(t=>t.trim()).filter(Boolean);
   const error=form.querySelector('[role=alert]');
   if(!data.name||data.tags.length>12){error.textContent='请填写名称，标签最多 12 个。';return;}
   if(data.website&&!/^https?:\/\/[^\s/]+/i.test(data.website)){error.textContent='请输入包含 https:// 或 http:// 的网址。';return;}
   const changed=r?.key!==data.key;
   const history=changed&&r?[{at:now,key:r.key},...r.history].slice(0,5):r?.history||[];
   write({...r,...data,id:r?.id||crypto.randomUUID(),provider:'custom',providerName:'密码',project:'',type:'password',favorite:r?.favorite||false,createdAt:r?.createdAt||now,changed:changed?now:r.changed,history},false,r);
  };
 }
 async function write(item,remove,original){
  if(busy||!check())return;
  if(original&&!records.includes(original)){showToast('记录已变更，请重新打开');list();return;}
  busy=true;const sessionKey=cryptoKey;
  try{
   if(remove)await softDeleteRecord(item);else await persistRecord(item);
   if(cryptoKey!==sessionKey)return;
   records=records.filter(x=>x.id!==item.id);if(!remove)records.push(item);
   if(active)list();showToast(remove?'已移入回收站':'密码已保存');
  }catch{showToast('写入失败，请检查本地存储后重试');}finally{busy=false;}
 }
 host.onclick=async e=>{
  const btn=e.target.closest('[data-pw]');if(!btn||busy||!check())return;
  const action=btn.dataset.pw;
  const r=passwords().find(x=>x.id===btn.closest('article')?.dataset.id);
  const input=btn.closest('.pwrow')?.querySelector('input')||host.querySelector('input[name=key]');
  if(action==='show'){input.type='text';setTimeout(()=>input.type='password',10000);return;}
  if(action==='copy'){try{await navigator.clipboard.writeText(r?.key??input.value);showToast('密码已复制');}catch{showToast('复制失败，请检查剪贴板权限');}return;}
  if(action==='generator')return generator();
  if(action==='reroll')return roll();
  if(['16','24','32'].includes(action)){$('#pwLength').value=action;roll();return;}
  host.oninput=null;
  if(action==='back')list();
  if(action==='add'||action==='edit'||action==='saveOne')editor(r,action==='saveOne'?input.value:'');
  if(action==='star'&&r)write({...r,favorite:!r.favorite},false,r);
  if(action==='delete'&&r&&confirm('将此密码移入回收站？'))write({...r},true,r);
 };
 return {fields,session,switchView,refresh};
})();
