/* INKORA v3 workspace: actual local navigation and private draft handoff. No WeChat network calls. */
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;if(root)root.INKORAWorkspace=api})(typeof window!=="undefined"?window:null,function(){
"use strict";
const enc=new TextEncoder();
function crc32(data){let c=0xffffffff;for(const b of data){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0}
function zip(files){const chunks=[],central=[];let offset=0,centralSize=0;for(const [name,value] of Object.entries(files)){const n=enc.encode(name),data=typeof value==="string"?enc.encode(value):value,crc=crc32(data),local=new Uint8Array(30+n.length),l=new DataView(local.buffer);l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint16(12,33,true);l.setUint32(14,crc,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,n.length,true);local.set(n,30);const entry=new Uint8Array(46+n.length),e=new DataView(entry.buffer);e.setUint32(0,0x02014b50,true);e.setUint16(4,20,true);e.setUint16(6,20,true);e.setUint16(8,0x800,true);e.setUint16(14,33,true);e.setUint32(16,crc,true);e.setUint32(20,data.length,true);e.setUint32(24,data.length,true);e.setUint16(28,n.length,true);e.setUint32(42,offset,true);entry.set(n,46);chunks.push(local,data);central.push(entry);offset+=local.length+data.length;centralSize+=entry.length}
const end=new Uint8Array(22),d=new DataView(end.buffer);d.setUint32(0,0x06054b50,true);d.setUint16(8,central.length,true);d.setUint16(10,central.length,true);d.setUint32(12,centralSize,true);d.setUint32(16,offset,true);const out=new Uint8Array(offset+centralSize+22);let pos=0;for(const b of [...chunks,...central,end]){out.set(b,pos);pos+=b.length}return out}
function handoff(d){if(!d?.title?.trim()||!d?.body?.trim()||!d?.html?.trim())throw Error("先填写文章标题和完整正文");if(/<\s*(script|style|iframe|link|object|embed)\b/i.test(d.html)||/\s(?:on[a-z]+|class)\s*=/i.test(d.html.replace(/>[^<]*</g,"><")))throw Error("内联 HTML 安全检查未通过");const payload={schema:"inkora.wechat.handoff/v1",product:"INKORA",brand:"DAVYLAB",createdAt:new Date().toISOString(),topicId:d.topicId||null,title:d.title,author:d.author||"DAVYLAB",approvalStatus:"draft",sourceTopicStatus:d.status||"draft",action:"prepare_wechat_draft_only",requiresAuthorApproval:true,wechatDraftVerified:false,published:false,theme:d.theme,layout:d.layout,contentHtml:d.html,checks:d.checks||[],publishGuardStatus:"BLOCKED_MISSING_FULL_PACKAGE",notes:"仅本地编辑交接，不具备完整素材与 publish_manifest.json。不得直接上传微信；请先生成完整文章素材包并通过 PublishGuard。"};
return {payload,files:{"05_公众号内联同步版.html":d.html,"_sync_payload.json":JSON.stringify(payload,null,2),"README_交接说明.txt":"INKORA · BY DAVYLAB\n状态：本地交接包 / draft\nPublishGuard：BLOCKED_MISSING_FULL_PACKAGE。仅供编辑，不得直接上传；请先生成含 publish_manifest.json 的完整素材包，检查通过并获得作者批准后再进入草稿上传。"}}}
function attach(){const $=id=>document.getElementById(id),dlg=$("inkoraCommandDialog");if(!dlg)return;
const sections=[["discover","灵犀定调 · 选题发现"],["library","落墨开发 · 选题池与 AI 指令"],["visual","绘卷生图 · 配图策划"],["article-theme","装帧编译 · 文章排版"],["workflow","核查钤印 · 创作流程"],["continuity","系列管理与连续创作"],["calendar","内容排期"],["published","已发内容"],["growth","增长实验室"],["research","课题研究室 · 赛道研究与深度专题"]];
const stage={discover:"discover",research:"discover",library:"library",continuity:"library",calendar:"library",visual:"visual","article-theme":"article-theme",workflow:"workflow",published:"workflow",growth:"workflow"};
function update(){const active=document.querySelector(".section.active")?.id?.replace("section-","");for(const el of document.querySelectorAll(".inkora-step")){if(el.dataset.inkoraSection===stage[active])el.setAttribute("aria-current","step");else el.removeAttribute("aria-current")}}
function go(section){if(!document.getElementById("section-"+section))return;changeSection(section);update()}
for(const el of document.querySelectorAll(".inkora-step"))el.addEventListener("click",()=>go(el.dataset.inkoraSection));
new MutationObserver(update).observe(document.querySelector("main>.content"),{subtree:true,attributes:true,attributeFilter:["class"]});update();
let selected=0,actions=[];
function results(){const query=$("inkoraCommandQuery").value.trim().toLowerCase();actions=sections.map(([id,title])=>({title,run:()=>go(id)}));if(query&&typeof topics!=="undefined")actions.push(...topics.filter(t=>String(t.title||"").toLowerCase().includes(query)).slice(0,10).map(t=>({title:"选题 · "+t.title,run:()=>{go("library");showPrompt(t)}})));actions=actions.filter(a=>a.title.toLowerCase().includes(query)).slice(0,18);selected=0;const area=$("inkoraCommandResults");area.replaceChildren();if(!actions.length){area.textContent="暂无匹配功能或选题";return}actions.forEach((a,i)=>{const b=document.createElement("button");b.type="button";b.textContent=a.title;b.addEventListener("click",()=>{dlg.close();a.run()});area.append(b)})}
function open(){if(document.documentElement.dataset.inkoraTheme!=="inkora"||dlg.open)return;if(document.querySelector("dialog[open]"))return;dlg.showModal();$("inkoraCommandQuery").value="";results();$("inkoraCommandQuery").focus()}
$("inkoraCommandOpen").addEventListener("click",open);$("inkoraCommandClose").addEventListener("click",()=>dlg.close());$("inkoraCommandQuery").addEventListener("input",results);
document.addEventListener("keydown",e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k"&&document.documentElement.dataset.inkoraTheme==="inkora"){e.preventDefault();if(dlg.open)dlg.close();else open()}});
$("inkoraCommandQuery").addEventListener("keydown",e=>{if(!actions.length)return;if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();selected=(selected+(e.key==="ArrowDown"?1:-1)+actions.length)%actions.length;$("inkoraCommandResults").children[selected]?.scrollIntoView({block:"nearest"})}if(e.key==="Enter"){e.preventDefault();const a=actions[selected];dlg.close();a.run()}});
let coverUrl="",coverResult=null,revision=0,coverOwner="";
$("inkoraMarkMode").innerHTML=InkBrand.controls;
async function previewCover(){
 const id=++revision,f=$("inkoraCoverFile").files?.[0];coverResult=null;if(coverUrl)URL.revokeObjectURL(coverUrl);coverUrl="";$("inkoraShareCover").hidden=true;$("inkoraCropGuide").hidden=true;$("inkoraCropToggle").checked=false;$("inkoraCropToggle").disabled=true;if(!f||!/^image\/(?:png|jpeg|webp)$/.test(f.type))return;const draft=window.DAVYLABArticleTheme.getDraft(),b=window.DAVYLABArticleTheme.currentBrand();
 coverOwner=draft.topicId;
 try{const result=await InkBrand.cover(f,b,$("inkoraMarkMode").value,true);if(id!==revision)return;coverResult={...result,b};coverUrl=URL.createObjectURL(result.blob);$("inkoraHandoffStatus").textContent="请检查封面右下标识与分享裁切。"}catch(e){$("inkoraHandoffStatus").textContent=e.message;return}const im=$("inkoraShareImage");im.onload=()=>{$("inkoraShareCover").hidden=false;$("inkoraCropToggle").disabled=false;const ratio=im.naturalWidth/im.naturalHeight;$("inkoraShareCover").style.aspectRatio=String(ratio);const guide=$("inkoraCropGuide");guide.style.height=ratio>=1?"100%":"auto";guide.style.width=ratio>=1?"auto":"100%"};im.onerror=()=>{$("inkoraShareCover").hidden=true;$("inkoraHandoffStatus").textContent="图片无法解码，请重新选择有效封面。"};im.src=coverUrl}
$("inkoraCoverFile").addEventListener("change",previewCover);
$("inkoraMarkMode").addEventListener("change",previewCover);
new MutationObserver(()=>{
 if(!$("inkoraCoverFile").files.length)return;
 const editor=window.DAVYLABArticleTheme;
 if(coverOwner!==editor.getDraft().topicId){$("inkoraCoverFile").value="";previewCover()}
 else if(coverResult&&editor.currentBrand().light.hash!==coverResult.b.light.hash)previewCover()
}).observe($("atPreview"),{childList:true});
$("inkoraCropToggle").addEventListener("change",()=>{$("inkoraCropGuide").hidden=!$("inkoraCropToggle").checked});
$("inkoraSealDraft").addEventListener("click",async()=>{const info=$("inkoraHandoffStatus");try{const editor=window.DAVYLABArticleTheme,d=editor.getDraft(true),b=editor.currentBrand(),h=handoff(d),selected=coverResult;
if($("inkoraCoverFile").files.length&&(!selected||selected.b.light.hash!==b.light.hash||coverOwner!==d.topicId))throw Error("封面尚未通过校验，请重新导入");
if(!confirm("生成本地草稿交接包？不代表作者批准或已上传微信公众号。"))return;await InkBrand.pack(h.files,b,"文章",selected?.selected);
 if(selected)h.files["images/00_封面.jpg"]=new Uint8Array(await selected.blob.arrayBuffer());
 const bytes=zip(h.files),url=URL.createObjectURL(new Blob([bytes],{type:"application/zip"}));const a=document.createElement("a");a.href=url;a.download="INKORA_"+d.title.replace(/[\\/:*?"<>|]/g,"_").slice(0,70)+"_草稿交接.zip";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);$("inkoraSeal").hidden=false;info.textContent="已请求下载本地编辑交接包。缺少完整素材与发布清单，PublishGuard暂不可上传；请从选题池生成完整素材包。"}catch(e){info.textContent=e.message||"交接包未生成"}});
}
return{crc32,zip,handoff,attach};
});if(typeof window!=="undefined")window.INKORAWorkspace.attach();
