/* INKORA | 选题发现 · 今日决策. Uses the existing library, source evidence and review forms. */
(()=>{
'use strict';
const host=document.getElementById('section-discover');
if(!host||document.getElementById('editorialDecisions'))return;
const style=document.createElement('style');
style.textContent=`
#editorialDecisions{--ed:#946620;display:block;grid-column:1/-1;box-sizing:border-box;margin:0 0 16px;padding:clamp(14px,2vw,24px);background:var(--panel,#fff);border:1px solid var(--line,#dedbd4);border-radius:16px;min-width:0;overflow-wrap:anywhere}
#editorialDecisions .edBar{display:flex;gap:9px;align-items:center;flex-wrap:wrap}
#editorialDecisions .edHead{margin-right:auto}
#editorialDecisions .edHead strong{font-size:20px;letter-spacing:.03em}
#editorialDecisions .edLabel{color:var(--ed);font-size:11px;font-weight:700;letter-spacing:.11em;margin-right:10px}
#editorialDecisions .edGrid{display:grid;grid-template-columns:minmax(0,1.9fr) minmax(220px,1fr);gap:24px;margin-top:16px;border-top:1px solid #9994;padding-top:15px}
#editorialDecisions .edSide{border-left:1px solid #9994;padding-left:20px}
#editorialDecisions h3{margin:6px 0;font-size:19px;line-height:1.45}
#editorialDecisions p{margin:5px 0 9px;line-height:1.65;font-size:13px}
#editorialDecisions small,#editorialDecisions summary{font-size:12px;color:var(--muted,#746d61)}
#editorialDecisions summary{cursor:pointer}
#editorialDecisions details{margin-top:12px}
#editorialDecisions a{color:var(--ed);text-decoration:underline}
#editorialDecisions .edRow+.edRow{border-top:1px dashed #9995;margin-top:14px;padding-top:14px}
#editorialDecisions .edBar button{white-space:normal;min-height:34px}
#editorialDecisions [role=status]:not(:empty){margin-top:10px;color:var(--ed)}
@media(max-width:850px){#editorialDecisions .edGrid{grid-template-columns:minmax(0,1fr);gap:14px}#editorialDecisions .edSide{border:0;border-top:1px solid #9994;padding:12px 0 0}#editorialDecisions .edHead{flex-basis:100%}}
`;document.head.append(style);
const root=document.createElement('div');root.id='editorialDecisions';host.prepend(root);
root.innerHTML='<div class="edBar"><div class="edHead"><span class="edLabel">INKORA / 01</span><strong>今日决策</strong></div><button class="btn small" id="edRadar">信息雷达 ↗</button><button class="btn small" id="edImport">导入提案 / RADAR</button><input type="file" hidden accept=".json" id="edFile"><button class="btn small" id="edExpand" aria-expanded="true">收起</button></div><div role="status" aria-live="polite"></div><div id="edContent"></div>';
const e=id=>root.querySelector('#'+id),notice=s=>root.querySelector('[role=status]').textContent=s,body=e('edContent');
const day=()=>new Date(Date.now()+28800000).toISOString().slice(0,10);
const key=()=> 'inkora.decisions.v1.'+(localStorage.getItem('davylab-auto-sync:bound-owner')||'local');
const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');
function node(parent,tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;parent.append(n);return n}
function btn(parent,label,fn,primary=false){const el=node(parent,'button',label,'btn small'+(primary?' primary':''));el.type='button';el.onclick=fn;return el}
function get(){return JSON.parse(localStorage.getItem(key())||'[]')}
function put(a){localStorage.setItem(key(),JSON.stringify(a.slice(0,90)))}
function radar(x){
 const source=new URL(x.source);
 if(source.protocol!=='https:'||source.username||source.password)throw Error('请补充公开 HTTPS 原始来源');
 const title=String(x.title||'').trim();
 if(!norm(title)||title.length>300)throw Error('请检查雷达标题');
 const format=String(x.format||'').includes('贴图')?'贴图':'文章';
 const fact=[x.excerpt,x.notes].filter(v=>typeof v==='string'&&v.trim()).join('\n');
 if(fact.length>10000)throw Error('单题材料超过一万字，请精简后再导入');
 const id=Array.from([x.id||source.href,title,format,fact,x.angle].join('|')).reduce((a,c)=>Math.imul(a^c.codePointAt(0),16777619)>>>0,2166136261);
 const layer=['收藏','共鸣','转发'].includes(x.layer)?x.layer:'待选';
 return {id:day()+'-R'+id.toString(36),format,title,source:source.href,radar:true,layer,
  reader:typeof x.reason==='string'?x.reason:'明确目标读者及使用场景',
  metric:layer==='收藏'?'30天收藏率':layer==='共鸣'?'累计点赞率':layer==='转发'?'30天分享率':'待确认',
  angle:[x.angle,x.path].filter(v=>typeof v==='string').join(' · '),fact:fact||'缺原文，先核查来源',publishedAt:String(x.publishedAt||'')};
}
function clean(a){
 const incoming=Array.isArray(a)?a:[a];
 if(incoming.length&&incoming.every(x=>x?.schema==='davylab.radar.handoff.v1'||(x?.schema==='davylab.radar.brief.v3'&&x.target==='INKORA'))){
   if(incoming.length>20)throw Error('单次最多导入20题');
   return incoming.map(x=>radar({...x.research,...x,id:x.id||x.topicId}));
 }
 if(!Array.isArray(a)||a.length<1||a.length>2)throw Error('请选择包含 1–2 个候选的 ArisD 提案 JSON');
 return a.map(x=>{
 const r={};
 for(const k of ['id','title','format','reader','fact','source','angle','metric']){
 if(typeof x?.[k]!=='string'||!x[k].trim()||x[k].length>600)throw Error('请检查提案字段 '+k);
 r[k]=x[k].trim()}
 if(!/^\d{4}-\d\d-\d\d[AB]$/.test(r.id)||!['文章','贴图'].includes(r.format)||[...r.title].length>20||!norm(r.title))throw Error('请检查编号、形式及标题长度');
 let u;try{u=new URL(r.source)}catch{}
 if(!u||u.protocol!=='https:'||u.username||u.password)throw Error('请提供有效的 HTTPS 事实来源');
 return r})
}
function accept(input){
 const arr=get();let n=0;
 for(const v of clean(input)){
 const old=arr.find(x=>x.id===v.id);
 if(old&&Object.keys(v).some(k=>v[k]!==old[k]))throw Error('提案编号冲突，已保留原稿');
 if(!old){
 const prev=arr.findIndex(x=>norm(x.title)===norm(v.title));
 if(prev<0){arr.unshift(v);n++}
 else if(v.radar&&arr[prev].radar&&!locate(arr[prev])&&confirm('同名候选已有材料，是否使用此次导入版本替换？')){arr[prev]=v;n++}
 }}
 arr.sort((a,b)=>b.id.slice(0,10).localeCompare(a.id.slice(0,10))||a.id.localeCompare(b.id));put(arr);
 body.hidden=false;e('edExpand').setAttribute('aria-expanded','true');e('edExpand').textContent='收起';render();notice(n?'已接收 '+n+' 题 · 请先核对来源，再决定是否加入选题池':'提案已收录，未重复添加')
}
function locate(r){return topics.find(t=>t.id===r.topic||t.id==='ed_'+r.id||norm(t.title)===norm(r.title)||t.sourceUrl===r.source)}
function matches(r,t){return allPublishedArticles().filter(a=>(t&&(a.linkedTopicId===t.id||a.url===t.publishedArticleUrl))||norm(a.title)===norm(r.title))}
function park(r){const a=get(),v=a.find(x=>x.id===r.id);if(v){v.held=!v.held;put(a);render()}}
function approve(r){
 if(locate(r)||matches(r).length){render();return notice('已有相同标题、来源或发表记录，未重复加入')}
 if(JSON.stringify(loadTopics())!==JSON.stringify(topics))return notice('选题池已有变化，请刷新后重试');
 const t={id:'ed_'+r.id,title:r.title,angle:r.angle,summary:[r.reader,r.fact,'观察指标：'+r.metric].join('\n'),sourceUrl:r.source,sourceTitle:r.title,sourceName:new URL(r.source).hostname,column:'编辑推荐',format:r.format,status:'shortlist',plannedDate:'',origin:'editorial',createdAt:new Date().toISOString(),scores:{reader:3,timely:3,practical:3,distinct:3,brand:3}};
 if(r.radar){
   t.sourcePublishedAt=r.publishedAt;
   t.brief={subject:r.title,use:r.reader,proof:'原文、日期、适用范围及可复核指标',facts:[{id:'F1',kind:'待核实',claim:r.fact,url:r.source,period:r.publishedAt}]};
 }
 topics.unshift(t);try{saveTopics()}catch(err){if(!loadTopics().some(v=>v.id===t.id))topics.shift();return notice('请检查选题池保存状态并刷新')}
 render();notice('已加入「我的选题池 · 值得写」。确认事实后可开始创作。')
}
function go(section,id){changeSection(section);requestAnimationFrame(()=>document.getElementById(id)?.scrollIntoView({block:'center'}))}
function card(box,r){
 const t=locate(r),pub=matches(r,t),a=node(box,'div',null,'edRow');
 node(a,'small',[r.id,r.format,pub.length?'发表记录待核对':t?'已在选题池':r.held?'已暂缓':'待拍板'].join('　/　'));
 node(a,'h3',r.title);node(a,'p',r.reader+' '+r.angle);
 const fact=node(a,'p',r.fact+' '),link=node(fact,'a','核对来源 ↗');link.href=r.source;link.target='_blank';link.rel='noopener noreferrer';
 node(a,'p','观察指标 · '+r.metric);
 if(r.radar)node(a,'small',r.layer+' · '+(t?InkEvidence.status(t):'待核实')+([ ...r.title ].length>20&&r.format==='贴图'?' · 发布标题需精简至20字符以内':''));

 const bar=node(a,'div',null,'edBar');
 if(pub.length){
 btn(bar,'核对已发内容',()=>{go('published','publishedSearch');$('publishedSearch').value=r.title;renderPublishedArticles()});
 if(pub.length===1)btn(bar,'查看复盘',()=>{go('growth','reviewArticle');$('reviewArticle').value=pub[0].url})
 }else if(t){
 btn(bar,'查看选题',()=>{go('library','searchTopics');$('libraryShowAll')?.click();$('searchTopics').value=t.title;renderTopics()});
 if(t.status!=='published'&&window.InkEvidence)btn(bar,'核对事实与来源',()=>InkEvidence.open(t));
 if(t.id==='ed_'+r.id&&t.status!=='published')btn(bar,'开始创作',()=>{changeSection('library');showPrompt(t)},true)
 }else{
 if(!r.held)btn(bar,'批准并加入选题池',()=>approve(r),true);
 btn(bar,r.held?'恢复候选':'暂缓',()=>park(r))
 }
}
function render(){
 const arr=get(),pending=arr.filter(r=>!r.held&&!locate(r)&&!matches(r).length);
 body.replaceChildren();
 const grid=node(body,'div',null,'edGrid'),left=node(grid,'div'),side=node(grid,'div',null,'edSide');
 const front=pending[0]||arr[0];
 const mix=arr.filter(x=>x.radar&&locate(x)&&!x.held).slice(0,20);
 if(mix.length)node(side,'p','近20条已入池雷达选题 · '+['收藏','共鸣','转发'].map((k,i)=>k+' '+mix.filter(x=>x.layer===k).length+'/'+[10,6,4][i]).join(' · ')+'（试验配比）');

 if(front)card(left,front);
 else{
 node(left,'small',day()+'　/　等待提案');
 node(left,'h3','从晨报挑选今天要做的内容');
 node(left,'p','支持 ArisD 晨报及 RADAR 今日候选导出的 INKORA.json。批准后进入原选题池，未批准的提案仅保存在此浏览器。');
 const bar=node(left,'div',null,'edBar');btn(bar,'打开私仓提案 ↗',()=>window.open('https://github.com/chenzhe223-tech/ai-task-sync/tree/main/inkora/briefs','_blank','noopener'));
 btn(bar,'查看已有选题',()=>go('library','topicList'))
 }
 if(arr.length>1){const d=node(left,'details');node(d,'summary','其他提案与历史 · '+(arr.length-1));arr.filter(x=>x!==front).forEach(x=>card(d,x))}
 node(side,'small','发布反馈　/　'+day());
 const due=dueGrowthReviews(),week=due.filter(x=>x.checkpoint===7);
 node(side,'h3','待复盘 '+due.length+' 项');
 node(side,'p','第 7 天 '+week.length+' 项　·　第 30 天 '+(due.length-week.length)+' 项');
 if(!publishedSharedLoaded)node(side,'small','共享发表记录未加载，仅计本地记录');
 const group=new Map();
 for(const r of growth.reviews||[]){
 if(Number(r.checkpoint)!==7||!(Number(r.reads)>0)||r.follows==null||r.follows==='')continue;
 const a=allPublishedArticles().find(x=>x.url===r.url);if(!a)continue;
 const k=a.column+' / '+a.format;
 if(!group.has(k))group.set(k,[]);
 group.get(k).push(r)}
 const rank=[...group].filter(([,v])=>v.length>=3).map(([k,v])=>({k,n:v.length,value:1000*v.reduce((s,r)=>s+Number(r.follows),0)/v.reduce((s,r)=>s+Number(r.reads),0)})).sort((a,b)=>b.value-a.value);
 if(rank.length){const r=rank[0];node(side,'p','优先复测 '+r.k+'。第 7 天记录 '+r.n+' 篇，每千阅读新增关注 '+r.value.toFixed(1)+' 人。')}
 else node(side,'p','同栏目、同形式积累 3 篇第 7 天有效记录后，按每千阅读新增关注提示复测方向。');
 const bar=node(side,'div',null,'edBar');
 btn(bar,'去复盘',()=>{go('growth','reviewArticle');if(due.length){$('reviewArticle').value=due[0].article.url;$('reviewCheckpoint').value=String(due[0].checkpoint)}});
 btn(bar,'对标研究 · '+benchmarks.length,()=>go('research','benchmarkForm'))
}
e('edRadar').onclick=()=>window.open('https://chenzhe223-tech.github.io/whimsy-box/','_blank','noopener');
e('edExpand').onclick=()=>{body.hidden=!body.hidden;e('edExpand').textContent=body.hidden?'展开':'收起';e('edExpand').setAttribute('aria-expanded',String(!body.hidden))};
e('edImport').onclick=()=>e('edFile').click();
e('edFile').onchange=async ev=>{try{const f=ev.target.files[0];if(f){if(f.size>512000)throw Error('请导入小于 500KB 的提案文件');accept(JSON.parse((await f.text()).replace(/^\uFEFF/,'')))}}catch(err){notice(err.message)}finally{ev.target.value=''}};
function incoming(){
 const token=location.hash.match(/^#radar=([a-f0-9-]{36})$/i)?.[1];
 if(token){
   const k='inkora.radar.pending.'+token;
   try{
     const pack=JSON.parse(localStorage.getItem(k)||'null');
     if(!pack||!(pack.expires>Date.now()))throw Error('任务已过期，请从雷达重新移交');
     accept(pack.pick);
     changeSection('discover');
     requestAnimationFrame(()=>root.scrollIntoView({block:'center'}));
   }catch(err){notice(err.message)}
   finally{localStorage.removeItem(k);history.replaceState(null,'',location.pathname+location.search)}
   return;
 }
 if(!location.hash.startsWith('#brief='))return;
 try{
 const raw=location.hash.slice(7);if(raw.length>16000)throw Error('链接过长');
 const payload=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(raw.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))));
 accept(payload);changeSection('discover');requestAnimationFrame(()=>root.scrollIntoView({block:'center'}))
 }catch{notice('提案链接无效，请导入原始 JSON 文件')}
 history.replaceState(null,'',location.pathname+location.search)
}
new MutationObserver(()=>{if(host.classList.contains('active'))render()}).observe(host,{attributes:true,attributeFilter:['class']});
window.addEventListener('hashchange',incoming);
window.addEventListener('focus',()=>{if(host.classList.contains('active')&&!root.querySelector('details[open]'))render()});
window.addEventListener('storage',ev=>{if(ev.key===key())render()});
render();incoming();setTimeout(()=>{if(!root.querySelector('details[open]'))render()},2500)
})()
