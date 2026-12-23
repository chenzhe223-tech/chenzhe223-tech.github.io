'use strict';
// Deterministic adapter for existing AI clients; never opens WeChat or modifies Inbox.
const fs=require('node:fs'),p=require('node:path'),{readZip,sha,need,limit}=require('./inbox.cjs');
const {packageFiles}=require('./folder-intake.cjs'),{classify,check,fingerprint}=require('./precision.cjs');
async function inspect(file){
 const s=fs.lstatSync(file);need(!s.isSymbolicLink(),'不接受符号链接');
 let entries;
 if(s.isDirectory()){
  const pack=packageFiles(file);need(pack,'不是可审核的公众号成品目录');
  entries=new Map(pack.files.map(f=>[p.relative(pack.root,f).split(p.sep).join('/'),fs.readFileSync(f)]))
 }else{
  need(s.isFile()&&/\.zip$/i.test(file)&&s.size<=limit,'只接受完整成品 ZIP 或目录（最多180 MB）');
  entries=await readZip(fs.readFileSync(file))
 }
 const j=classify(entries,p.basename(file),true);need(j&&!j.review&&j.work,'未发现明确 final 的公众号作品');
 j.list=j.list.map(({buf,...meta})=>({...meta,hash:sha(buf)}));check(j);
 return {state:'ready_for_review',publishMode:'draft_only',published:false,wechatDraftVerified:false,kind:j.kind,topicId:j.topicId,revision:j.revision,title:j.title,pages:j.kind==='note'?j.order.map(i=>j.list[i].name):[],cover:j.cover>=0?j.list[j.cover].name:null,fingerprint:fingerprint(j),warnings:j.warnings}
}
if(require.main===module){
 if(process.argv.length!==3){console.error('用法：node preflight.cjs <成品 ZIP 或目录>');process.exitCode=2}
 else inspect(p.resolve(process.argv[2])).then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.log(JSON.stringify({state:'blocked',reason:e.message}));process.exitCode=1})
}
module.exports={inspect};
