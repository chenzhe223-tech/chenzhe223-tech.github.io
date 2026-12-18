'use strict';
const {parse,sha,need,img}=require('./inbox.cjs');
const path=require('node:path').posix;
const processName=/生产指令|制作指令|研究报告|配图策划|过程稿|草稿|初稿|测试稿|(?:^|[-_. ])(?:production|prompt|draft|preview|test)(?:[-_. ]|$)/i;
const unrelated=/抖音|视频号|小红书|bilibili|douyin|rednote/i;
const prompt=/【交付目标｜必须实际执行】|【锁定视觉成果契约|_sync_payload\.json.{0,160}必须|禁止虚报完成|直接制作并交付微信小绿书|_production_(gemini|chatgpt|claude)|填写与交接文件一致的正式标题|标题不超过20字|配文及话题合计不超过1000字/i;
const clean=x=>String(x??'').normalize('NFC').trim().replace(/\r\n?/g,'\n');
function check(j){
 need(j.title.trim()&&[...j.title].length<=(j.kind==='note'?20:64),'标题为空或超长');
 need(!prompt.test([j.title,j.caption,j.html.replace(/<[^>]*>/g,'')].join(' ')),'疑似制作指令或未替换模板');
 if(j.kind==='note'){
  need(j.order.length>0&&j.order.length<=20&&j.caption.trim()&&[...j.caption].length<=1000,'请核对页数与配文');
  need(new Set(j.order.map(i=>j.list[i].hash)).size===j.order.length,'贴图存在重复页');
 }else{
  need(j.html.replace(/<[^>]*>|&nbsp;/g,'').trim(),'缺正文');
  need(j.cover>=0&&j.list[j.cover],'缺独立消息封面');
  for(const [,i] of j.html.matchAll(/data-index="(\d+)"/g))need(j.list[i]&&j.list[i].hash!==j.list[j.cover].hash,'正文图片缺失或与封面重复');
 }
}
function fingerprint(j){
 const hashes=i=>j.list[i]?.hash||'missing';
 const media=j.kind==='note'?[clean(j.caption),j.order.map(hashes)]:[hashes(j.cover),clean(j.html).replace(/data-index="(\d+)"/g,(_,i)=>hashes(i))];
 return sha(JSON.stringify([j.kind,clean(j.title),media]))
}
function classify(entries,label,zip){
 const keys=[...entries.keys()],find=base=>keys.filter(k=>path.basename(k)===base);
 const manifests=find('inkora.json'),guards=find('publish_manifest.json');
 need(manifests.length<=1&&guards.length<=1&&find('_sync_payload.json').length<=1,'同包多份清单，请按作品分包');
 if(!manifests.length){
  if(processName.test(label)||unrelated.test(label))return;
  if(!zip&&!keys.some(x=>img.test(x)))return;
  need(!guards.length&&!find('_sync_payload.json').length,'旧交接包缺少成品清单');
  need(!keys.some(x=>/\.html?$/i.test(x))&&keys.some(x=>img.test(x)),'非标准成品包，缺 inkora.json');
  need(!keys.some(k=>unrelated.test(k)||processName.test(k)),'混有其他平台或过程文件');
  const loose=new Map([...entries].filter(([k])=>img.test(k)||(!zip&&/\.txt$/i.test(k))));
  const j=parse(loose,label);
  j.warnings.push('未绑定作品。请核对全部图片、顺序、标题和配文后手动确认。');
  return {...j,review:true,revision:0}
 }
 const root=manifests[0].slice(0,-11);
 const files=new Map([...entries].filter(([x])=>x.startsWith(root)).map(([x,b])=>[x.slice(root.length),b]));
 const json=x=>JSON.parse(files.get(x).toString().replace(/^\uFEFF/,''));
 const m=json('inkora.json');
 if(m.target&&m.target!=='wechat_oa'||m.deliveryStatus&&m.deliveryStatus!=='final'||m.published===true||m.wechatDraftVerified===true)return;
 if(processName.test(label)||/(?:[-_])(抖音|微信视频号|视频号|小红书)(?:[. _-]|$)/.test(label))return;
 const modern=['target','deliveryStatus','revision','schema'].some(k=>k in m);
 if(!modern&&(unrelated.test(label)||processName.test(label)))return;
 need(['article','note'].includes(m.type)&&typeof m.title==='string'&&m.title.trim(),'缺正式标题或作品类型');
 if(modern)need(m.target==='wechat_oa'&&m.deliveryStatus==='final'&&clean(m.topicId)&&Number.isSafeInteger(m.revision)&&m.revision>0,'缺公众号成品标识、选题编号或版本');
 const selected=new Map([['inkora.json',files.get('inkora.json')]]);
 function take(x){
  need(typeof x==='string'&&x&&!/[:\\]|(^|\/)\.\.?(\/|$)/.test(x)&&files.has(x),'清单所列文件缺失或路径不符');
  selected.set(x,files.get(x))
 }
 if(m.type==='note'){
  need(!guards.length&&!find('_sync_payload.json').length&&Array.isArray(m.images)&&m.images.length,'贴图清单有误');
  need(!modern||m.count===m.images.length,'贴图页数与清单不一致');
  m.images.forEach(take);
 }else{
  need(/\.html?$/i.test(m.html)&&img.test(m.cover),'需指定正文 HTML 和封面');
  take(m.html);take(m.cover);
  if(modern||guards.length){
   take('publish_manifest.json');take('_sync_payload.json');
   const g=json('publish_manifest.json'),d=json('_sync_payload.json');
   need(g.publishMode==='draft_only'&&g.htmlSource===m.html&&g.cover===m.cover&&d.title===m.title&&d.contentHtml&&d.published!==true&&!d.wechatDraftVerified,'文章交接信息冲突');
   need(Array.isArray(g.assets)&&g.assets.some(a=>a.path===m.cover),'缺封面校验信息');
   for(const a of g.assets){
    if(!img.test(a.path))continue;
    take(a.path);need(sha(files.get(a.path))===a.sha256,'素材与清单哈希不一致')
   }
   if(/<svg|<video|<iframe/i.test(d.contentHtml))take('06_公众号静态备用版.html');
   need(!modern||d.approvalStatus==='draft'&&d.requiresAuthorApproval===true&&d.action==='prepare_wechat_draft_only','交接文件未明确限定为待作者审核的草稿');
  }else for(const k of files.keys())if(img.test(k))take(k);
 }
 const j=parse(selected,label);
 return {...j,review:!modern,topicId:clean(m.topicId),collection:clean(m.collection),issue:clean(m.issue),revision:m.revision||0,
  work:modern?JSON.stringify([m.target,m.type,clean(m.topicId),clean(m.issue)]):''}
}
function queues(jobs,pins){
 const rows=[...jobs.values()].sort((a,b)=>b.created-a.created).map(j=>({...j,fp:fingerprint(j)}));
 const groups=new Map(),seen=new Set();
 for(const j of rows){
  if(j.uncertain||j.inflight)j.queue='Review';
  else if(j.status==='Uploaded')j.queue='Uploaded';
  else if(!j.precise||j.review){
   j.queue=!j.precise&&(processName.test(j.label)||unrelated.test(j.label)||prompt.test(j.html))?'Excluded':'Review';
  }
  else{
   const key=j.work||j.id;
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(j);continue
  }
  if(j.uncertain||j.inflight||j.queue==='Uploaded'){seen.add(j.fp);if(j.original)seen.add(j.original)}
 }
 for(const [key,items] of groups){
  items.sort((a,b)=>b.revision-a.revision);
  const pin=items.find(x=>pins[key]?.id===x.id&&pins[key].max===items[0].revision);
  const conflict=!pin&&new Set(items.filter(x=>x.revision===items[0].revision).map(x=>x.fp)).size>1;
  for(const j of items){
   j.queue='History';
   if(seen.has(j.fp)||seen.has(j.original))continue;
   if(conflict&&j.revision===items[0].revision){j.queue='Review';j.reason='同一版本有不同内容，请选定成品';continue}
   if(j!==(pin||items[0]))continue;
   if(j.work&&rows.some(x=>x.work===key&&(x.status==='Uploaded'||x.uncertain||x.inflight))){
    j.queue='Review';j.reason='本作品已有上传或待核对记录，请先查微信草稿箱';continue
   }
   j.queue='Ready';seen.add(j.fp);if(j.original)seen.add(j.original)
  }
 }
 for(const j of rows){
  if(j.queue!=='Review'||j.uncertain||j.inflight||j.reason)continue;
  if(seen.has(j.fp))j.queue='History';
  else seen.add(j.fp)
 }
 return rows
}
module.exports={classify,check,fingerprint,queues,processName,unrelated};
