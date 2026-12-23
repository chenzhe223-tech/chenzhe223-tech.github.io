'use strict';
const fs=require('node:fs'),p=require('node:path');
const {need,img,limit}=require('./inbox.cjs');
// Only a first-level folder with an explicit final INKORA manifest is eligible.
// No recursive Inbox walk, symlink traversal, guessing, moving or uploading.
function candidates(home){
 return fs.readdirSync(home,{withFileTypes:true}).filter(d=>d.isDirectory()&&!d.isSymbolicLink()&&!d.name.startsWith('.')).map(d=>p.join(home,d.name)).filter(dir=>{
  try{const s=fs.lstatSync(p.join(dir,'inkora.json'));return s.isFile()&&!s.isSymbolicLink()}catch{return false}
 })
}
function packageFiles(dir){
 const info=fs.lstatSync(dir);need(info.isDirectory()&&!info.isSymbolicLink(),'成品目录不得为符号链接');
 const root=fs.realpathSync(dir),parent=fs.realpathSync(p.dirname(dir)),selected=new Map();
 need(p.dirname(root)===parent,'成品目录必须直接位于 Inbox 内');
 function take(rel){
  need(typeof rel==='string'&&rel.length>0&&!/[:\\\x00-\x1f]/.test(rel)&&rel.split('/').every(x=>x&&x!=='.'&&x!=='..'),'清单路径无效');
  if(selected.has(rel))return selected.get(rel);
  let target=root;
  for(const seg of rel.split('/')){
   target=p.join(target,seg);
   need(!fs.lstatSync(target).isSymbolicLink(),'拒绝符号链接或目录联接');
  }
  const s=fs.statSync(target),actual=fs.realpathSync(target);
  need(s.isFile()&&p.relative(root,actual).split(p.sep)[0]!=='..'&&!p.isAbsolute(p.relative(root,actual)),'清单文件必须位于成品目录内');
  need(s.size<=40*1024*1024,'单文件超过 40 MB');
  selected.set(rel,{path:actual,size:s.size,mtimeMs:s.mtimeMs,ctimeMs:s.ctimeMs});return selected.get(rel)
 }
 function json(rel){
  const item=take(rel);need(item.size<=4*1024*1024,'清单超过 4 MB');
  return JSON.parse(fs.readFileSync(item.path,'utf8').replace(/^\uFEFF/,''))
 }
 const m=json('inkora.json');
 if(m.target!=='wechat_oa'||m.deliveryStatus!=='final'||m.published===true||m.wechatDraftVerified===true)return null;
 need(m.type==='note'||m.type==='article','未知作品类型');
 need(typeof m.topicId==='string'&&m.topicId.trim()&&Number.isSafeInteger(m.revision)&&m.revision>0,'缺选题编号或版本');
 if(m.type==='note'){
  need(Array.isArray(m.images)&&m.images.length>0&&m.images.length<=20&&m.images.length===m.count,'贴图数量与清单不一致');
  m.images.forEach(take)
 }else{
  take(m.html);take(m.cover);
  const g=json('publish_manifest.json'),d=json('_sync_payload.json');
  need(Array.isArray(g.assets)&&g.assets.length<=145,'文章素材清单超限');
  for(const a of g.assets)if(typeof a.path==='string'&&img.test(a.path))take(a.path);
  if(typeof d.contentHtml==='string'&&/<svg|<video|<iframe/i.test(d.contentHtml))take('06_公众号静态备用版.html')
 }
 const files=[...selected.values()];
 need(files.length<=150&&files.reduce((n,f)=>n+f.size,0)<=limit,'成品包超过 150 文件或 180 MB');
 const stamp=JSON.stringify([...selected].map(([rel,f])=>[rel,f.size,f.mtimeMs,f.ctimeMs]));
 return {files:files.map(f=>f.path),stamp,root}
}
module.exports={candidates,packageFiles};
