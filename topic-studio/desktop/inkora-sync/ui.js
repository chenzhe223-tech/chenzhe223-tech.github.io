'use strict';
const $=id=>document.getElementById(id),say=t=>$('notice').textContent=t;
let seq=0,data=[],j,busy=false,dirty=false;
async function api(op,body={}){
 const r=await fetch('/'+op,{method:'POST',headers:{'Content-Type':'application/json','X-Inkora':'draft-only'},body:JSON.stringify(body)}),v=await r.json();if(!r.ok)throw Error(v.error);return v
}
const visible=()=>data.filter(x=>x.queue===$('filter').value);
const state=x=>x.uncertain?'核对草稿':x.inflight?'上传中':({Ready:({Ready:'待上传',Review:'待识别',History:'历史版本',Excluded:'已过滤'})[x.queue],Uploaded:'已存草稿',Failed:'需处理'})[x.status];
const image=i=>'/image?id='+j.id+'&i='+i+'&mark='+(i===(j.kind==='note'?j.order[0]:j.cover)?j.mark:'');
function list(){
 $('list').replaceChildren();
 for(const opt of $('filter').options){
 opt.dataset.name ||= opt.textContent;opt.textContent=opt.dataset.name+' ('+data.filter(x=>x.queue===opt.value).length+')'
 }
 for(const x of visible()){
 const b=document.createElement('button'),a=document.createElement('b'),s=document.createElement('small');
 a.textContent=x.title||x.label;s.textContent=(x.kind==='note'?'贴图 · '+x.order.length+' 张':'文章')+(x.revision?' · v'+x.revision:'')+' / '+state(x);
 b.append(a,s);if(x.id===j?.id)b.className='active';
 b.onclick=()=>{if(busy||dirty&&!confirm('放弃尚未保存的修改？'))return;say('');choose(x)};$('list').append(b)
 }
 if(!$('list').children.length)$('list').textContent='暂无作品'
}
function clearCover(){
 const old=$('coverImg'),fresh=old.cloneNode(false);fresh.removeAttribute('src');fresh.hidden=true;old.replaceWith(fresh)
}
function draw(){
 clearCover();
 $('strip').replaceChildren();
 if(j.kind==='article'){
 $('coverImg').hidden=j.cover<0;if(j.cover>=0)$('coverImg').src=image(j.cover);return
 }
 j.order.forEach((id,k)=>{
 const d=document.createElement('div'),img=document.createElement('img'),r=document.createElement('div');img.src=image(id);img.alt=j.list[id].name;
 img.onclick=()=>{$('photo').firstElementChild.src=img.src;$('photo').showModal()};d.append(img);r.className='row';r.textContent=String(k+1).padStart(2,'0');
 for(const delta of [-1,1]){const b=document.createElement('button');b.textContent=delta<0?'←':'→';b.disabled=$('save').disabled||!Number.isInteger(j.order[k+delta]);b.onclick=()=>{[j.order[k],j.order[k+delta]]=[j.order[k+delta],j.order[k]];dirty=true;draw()};r.append(b)}
 d.append(r);$('strip').append(d)
 })
}
const titleCount=()=>{$('titleCount').textContent=[...$('title').value.trim()].length+' / 20';};
function choose(x){
 seq++;clearCover();$('body').replaceChildren();$('strip').replaceChildren();$('photo').close();$('photo').firstElementChild.removeAttribute('src');
 j=structuredClone(x);dirty=false;list();$('empty').hidden=!!j;$('edit').hidden=!j;if(!j)return;
 const article=j.kind==='article',locked=!j.precise||j.status==='Uploaded'||j.uncertain||j.inflight||j.queue==='History'||(!j.review&&j.queue!=='Ready');
 $('verify').hidden=locked||!j.review;$('draft').hidden=locked||!!j.review;
 $('restore').hidden=!j.work||j.review||!(j.queue==='History'||j.reason?.startsWith('同一版本'));
 for(const id of ['save','draft','title','caption','add','cover','mark'])$(id).disabled=locked;
 $('more').hidden=!j.uncertain||j.inflight;$('title').value=j.title;titleCount();$('caption').value=j.caption;$('badge').textContent=state(j);
 $('mark').value=j.mark;$('info').textContent=[j.collection,j.issue,j.reason,!j.precise?'旧版未绑定记录，仅供核对。请重新导入成品包。':'',j.info,...j.warnings].filter(Boolean).join(' · ');$('kind').textContent=article?'公众号文章':'微信小绿书';
 $('note').hidden=article;$('article').hidden=!article;$('pics').textContent=article?'消息封面':j.order.length+' 张 · 首图为封面';
 if(article){
 $('cover').replaceChildren(new Option('请选择消息封面','-1'));j.list.forEach((x,i)=>{if(!j.html.includes('data-index="'+i+'"'))$('cover').add(new Option(x.name,i))});$('cover').value=j.cover;
 $('body').innerHTML=j.html;for(const img of $('body').querySelectorAll('img'))img.src=image(+img.dataset.index)
 }
 draw()
}
async function refresh(force=false){
 const token=++seq,r=await fetch('/list'),d=await r.json();if(token!==seq||busy&&!force)return;$('diag').textContent='扫描诊断 ('+d.alerts.length+')';data=d.jobs;$('alerts').textContent=d.alerts.join('\n');$('home').textContent=d.home;
 const rows=visible(),x=rows.find(x=>x.id===j?.id)||rows[0];
 if(force||!j||x?.id!==j.id||(!dirty&&(x.stamp!==j.stamp||x.queue!==j.queue)))choose(x);else list()
}
function listen(id,fn){
 $(id).onclick=async()=>{if(busy)return;busy=true;try{await fn()}catch(e){say(e.message);await refresh(true).catch(()=>{})}finally{busy=false}}
}
$('photo').onclick=()=>$('photo').close();$('filter').onchange=()=>{if(busy||dirty&&!confirm('放弃尚未保存的修改？')){$('filter').value=j?.queue||'Ready';return}say('');choose(visible()[0])};
for(const k of ['caption','title','mark','cover'])$(k).oninput=()=>{dirty=true;j[k]=k==='cover'?+$(k).value:$(k).value;if(k==='title')titleCount();if(['mark','cover'].includes(k))draw()};
const edits=()=>({id:j.id,stamp:j.stamp,title:j.title,caption:j.caption,order:j.order,cover:j.cover,mark:j.mark});
$('add').onchange=async e=>{
 const f=e.target.files[0];if(!f||busy)return;busy=true;try{
 const current=j.id;await api('save',edits());await refresh(true);if(j?.id!==current)throw Error('作品已切换，请重新选择封面');const selected={id:current,stamp:j.stamp};const data=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result.split(',')[1]);r.onerror=rej;r.readAsDataURL(f)});
 await api('cover',{...selected,data});await refresh(true)
 }catch(e){say(e.message)}finally{e.target.value='';busy=false}
};
for(const op of ['open','scan','login','folder','exit'])listen(op,async()=>{
 if(op==='login')say('请在专用窗口扫码登录并核对账号，之后可复用登录。');
 await api(op,{id:j?.id});if(op==='exit')say('助手已退出，可以关闭页面。');if(op==='scan')say('正在重新检查收件箱…')
});
listen('save',async()=>{await api('save',edits());await refresh(true);say('已保存到本机')});
for(const op of ['verify','restore'])listen(op,async()=>{
 if(!confirm('已核对本篇标题、图文和顺序，选为公众号成品？此操作不会上传。'))return;
 await api(op,{...edits(),verified:true});$('filter').value='Ready';await refresh(true);say('已核对。重复或已上传的内容不会再次进入待上传。')
});
listen('draft',async()=>{
 if(!confirm('确认将「'+j.title+'」上传到专用浏览器当前登录的公众号草稿箱？请先核对账号。不会发表。'))return;
 say('正在填写并检查微信草稿，请勿切换编辑器。');await api('draft',{...edits(),approved:true});await refresh(true);say('已保存草稿，请前往微信后台最终预览。')
});
for(const id of ['found','absent'])listen(id,async()=>{await api('confirm',{id:j.id,found:id==='found'});await refresh(true);say('已记录人工核对结果')});
refresh();setInterval(()=>{if(!busy)refresh().catch(()=>{})},3200)

