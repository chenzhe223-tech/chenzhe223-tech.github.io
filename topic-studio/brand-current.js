// INKORA · DAVYLAB — verified baseline from BRAND-CURRENT.json, 92cb79ca88cf7454bf1a9d349e81659ef3311447
const InkBrand=(()=>{
"use strict";
const baseline={
 "A": {
  "version": "3.0",
  "root": "davylab-brand/assets/archival-v3",
  "video": [
   {
    "path": "davylab-brand/assets/archival-v3/video/davylab-intro-9x16.mp4",
    "role": "intro",
    "declared_aspect": "9:16",
    "bytes": 148411,
    "git_blob_sha1": "5d58913a8c95f37b62aa7f377b4d4d2085357463"
   },
   {
    "path": "davylab-brand/assets/archival-v3/video/davylab-outro-9x16.mp4",
    "role": "outro",
    "declared_aspect": "9:16",
    "bytes": 191230,
    "git_blob_sha1": "d7be6f1a6faa13212b36ca6128a47c9c93d20325"
   }
  ],
  "images": [
   {
    "name": "masthead",
    "src": "png/davylab-editorial-masthead-v3.png",
    "hash": "5aad3b6182c101e1f73a1b94f4c9f07378d2b5ccd88c82675b78cd023c7ec6a7",
    "size": [
     2048,
     302
    ]
   },
   {
    "name": "light",
    "src": "png/davylab-portal-d-light-1024.png",
    "hash": "0a0b1042a31ded08bdbafdfa035c1e5aebd6623ec2a76e3919848fd18058dd6c",
    "size": [
     1024,
     1024
    ]
   },
   {
    "name": "dark",
    "src": "png/davylab-portal-d-dark-1024.png",
    "hash": "6214606f697a35ccbcd1a271cc1e90e5c64eb3d0545391229784f97084917b5f",
    "size": [
     1024,
     1024
    ]
   }
  ]
 },
 "B": {
  "version": "4.1",
  "root": "davylab-brand/assets/personal-v4.1",
  "video": [
   {
    "path": "davylab-brand/assets/personal-v4.1/video/DAVYLAB-Intro-9x16.mp4",
    "role": "intro",
    "declared_aspect": "9:16",
    "bytes": 1932525,
    "git_blob_sha1": "7cb4f6061a5557bf55981590c5c70a3a8ad564c7"
   },
   {
    "path": "davylab-brand/assets/personal-v4.1/video/DAVYLAB-Outro-9x16.mp4",
    "role": "outro",
    "declared_aspect": "9:16",
    "bytes": 3631216,
    "git_blob_sha1": "5ea07f767f7b3d2910b541476c75cb0875f26c34"
   }
  ],
  "images": [
   {
    "name": "masthead",
    "src": "02-WeChat/Masthead.png",
    "hash": "8723587f5e942d45ff3e3df7d41b5d8c812fd5d30506ef63adec78be6d10ba79",
    "size": [
     2048,
     512
    ]
   },
   {
    "name": "light",
    "src": "01-Logo/Mark.png",
    "hash": "dfa2b1a73aff8cb40ddd93366fe0feaffdb8ff073a667d3959489d14caf8cbc3",
    "size": [
     1116,
     1200
    ]
   },
   {
    "name": "dark",
    "src": "01-Logo/Mark-White.png",
    "hash": "5b0322983f8726515397fc11038b9b79136f5573dcd5dc8f80ced33772e8f0fe",
    "size": [
     1116,
     1200
    ]
   }
  ]
 }
};
const upstream='https://raw.githubusercontent.com/chenzhe223-tech/davylab-brand-system/main/';
const active=structuredClone(baseline), cache=new Map();
let status='当前使用站内校验版',ready=Promise.resolve();
const norm=s=>String(s||'').normalize('NFKC').replace(/\s/g,'').toLowerCase();
const AI=new Set(['DAVYLAB 的 AI 实验室','AI自研产品集','DAVYLAB的AI简报','AI前沿资讯','AI Explorations · By DAVYLAB','造物札记','AI实战手记','AI创造机会雷达','普通人的AI创造力','产品复盘与实验室','从念头到产品'].map(norm));
const world=new Set(['世界常识百科大赏','时事Radar','认识大师系列','用漫画观察这个世界','书页与人间','DAVYLAB财经快讯','热闻解剖室','跟着DAVY看世界','DAVYLAB · 深度研究与时代观察','漫读人间｜By DAVYLAB','我的热爱'].map(norm));
function route(t={}){
 if(t.originTopicId&&typeof topics!=='undefined'){const original=topics.find(q=>q.id===t.originTopicId);if(original)t={...t,...original}}
 if(['A','B'].includes(t.brandPlan))return t.brandPlan;
 const key=norm(t.column);
 if(key&&typeof window!=='undefined'){const pinned=window.InkFlow?.brandFor?.(t);if(['A','B'].includes(pinned))return pinned}
 if(AI.has(key))return 'A';
 if(world.has(key))return 'B';
 const source=key&&!['未分类','视觉研究','课题研究'].includes(key)?t.column:t.title||t.idea||'';
 if(/应用开发|开发实战|工作流|开源工具|编程|自研|搭建|提示词/i.test(source))return 'A';
 if(/财经|金融|股市|旅行|旅游|新闻|贸易|建筑|时事|营收|财报|市值|商业观察/.test(source))return 'B';
 return /(?:^|[^a-z])ai(?![a-z])|人工智能|智能体|大模型|chatgpt|gemini|claude|codex|deepseek/i.test(source)?'A':'B'
}
function resolve(t={}){
 const plan=route(t),item=active[plan],images={};
 for(const x of item.images){
  const url=upstream+item.root+'/'+x.src,local=baseline[plan].images.some(y=>y.hash===x.hash);
  images[x.name]={...x,url,preview:local?'./brand/current/'+x.hash+'.png':url,path:'images/brand/'+plan+'-'+x.name+'.png'}
 }
 return {plan,version:item.version,...images,video:item.video.map(v=>({...v,url:upstream+v.path,mirror:baseline[plan].video.some(old=>old.git_blob_sha1===v.git_blob_sha1)?'./brand/current/'+v.git_blob_sha1+'.mp4':null}))}
}
function instruction(t={},kind=t.format){
 const b=resolve(t),label=kind==='文章'?'文章消息封面 900×383 与正文刊头分开，刊头仅出现一次。':'按主题制作封面，禁止把横刊头当首图。';
 return ['【DAVYLAB '+b.plan+' · V'+b.version+'】'+label+' 保留合集视觉与产品名称，低调署名 By DAVYLAB。只用本方案原件，禁止重绘、拉伸、重复盖标。首图右下留出标识区，交回 INKORA 自动叠标时底图不绘标。',...([b.light,b.dark,...(kind==='文章'?[b.masthead]:[])]).map((x,i)=>['浅底标','深底标','正文刊头'][i]+' '+x.url+' SHA-256 '+x.hash),...(kind==='视频'?b.video.map(v=>(v.role==='intro'?'片头':'片尾')+' 9:16 '+v.url+' Git blob '+v.git_blob_sha1):[])].join('\n')
}
async function digest(data,alg='SHA-256'){
 return Array.from(new Uint8Array(await crypto.subtle.digest(alg,data)),v=>v.toString(16).padStart(2,'0')).join('')
}
async function request(url,ms=5500){
 const r=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(ms)});
 if(!r.ok)throw Error('品牌源 HTTP '+r.status);return r
}
async function bytes(x){
 if(cache.has(x.hash))return cache.get(x.hash);
 for(const src of new Set([x.preview,x.url])){
  try{
   const data=new Uint8Array(await (await request(src)).arrayBuffer());
   if(await digest(data)!==x.hash)continue;
   const im=await createImageBitmap(new Blob([data])),valid=im.width===x.size[0]&&im.height===x.size[1];im.close();
   if(valid){cache.set(x.hash,data);return data}
  }catch{}
 }
 throw Error('品牌原图缺失、尺寸或哈希不符，请刷新后重试')
}
async function sync(){
 try{
  const index=await (await request(upstream+'BRAND-CURRENT.json')).json();
  if(index.status!=='ACTIVE'||index.brand!=='DAVYLAB'||index.governance!=='A/B'||index.integrity_manifest!=='davylab-brand/assets/AB-ORIGINALS.json')throw Error('索引变更');
  const hashes=await (await request(upstream+index.integrity_manifest)).json();
  const next=structuredClone(baseline);
  for(const plan of ['A','B']){
   const a=index.plans[plan],b=next[plan];
   if(a.status!=='ACTIVE'||!/^davylab-brand\/assets\/[a-z0-9.-]+$/i.test(a.root)||!index.read_policy.asset_allowlist.includes(a.root+'/')||!/^\d+(\.\d+)*$/.test(a.asset_version))throw Error('版本异常');
   b.version=a.asset_version;b.root=a.root;
   for(const im of b.images){
    const asset=hashes.find(x=>x.plan===plan&&x.target===a.root+'/'+im.src);
    if(!asset||!/^[a-f0-9]{64}$/.test(asset.sha256))throw Error('原件清单变更');
    im.hash=asset.sha256
   }
   b.video=['intro','outro'].map(role=>{
    const v=a.video_assets.files.find(x=>x.declared_aspect==='9:16'&&x.role===role);
    if(!v?.path.startsWith(a.root+'/video/')||!/^[-\w]+\.mp4$/i.test(v.path.slice(a.root.length+7))||!/^([a-f0-9]{40})$/.test(v.git_blob_sha1))throw Error('视频清单异常');return v
   })
  }
  const changed=JSON.stringify(next)!==JSON.stringify(active);
  for(const p of ['A','B'])for(const img of next[p].images){
   if(!baseline[p].images.some(old=>old.hash===img.hash)){
    const url=upstream+next[p].root+'/'+img.src;
    await bytes({...img,preview:url,url})
   }
  }
  Object.assign(active,next);status='已核对品牌仓库';
  if(changed)window.dispatchEvent(new Event('ink-brand-update'))
 }catch(e){status='使用站内校验版 · 未确认远端更新'}
 document.querySelectorAll('[data-brand-status]').forEach(el=>el.textContent=status)
}
async function videoBytes(v){
 let response;
 try{response=await request(v.mirror||v.url,35000)}catch{response=await request(v.url,35000)}
 const data=new Uint8Array(await response.arrayBuffer());
 if(data.length!==v.bytes||await digest(await new Blob(['blob '+data.length+'\0',data]).arrayBuffer(),'SHA-1')!==v.git_blob_sha1)throw Error('视频原件校验失败');
 return data
}
function src(data){return URL.createObjectURL(new Blob([data],{type:'image/png'}))}
async function cover(file,b,mode='auto',article=false){
 const im=await createImageBitmap(file),w=im.width,h=im.height;
 try{
 if(article&&(w!==900||h!==383))throw Error('文章消息封面需为 900×383，原图不会被裁切');
 if(!article&&(w!==1080||h!==1440))throw Error('贴图封面需为 1080×1440');
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext('2d');ctx.drawImage(im,0,0);
 let selected=mode;
 if(mode!=='original'){
  const pad=article?22:56,m=article?42:74,x=w-pad-m,y=h-pad-m;
  if(mode==='auto'){
   const pixels=ctx.getImageData(x,y,m,m).data;let sum=0;
   for(let i=0;i<pixels.length;i+=4)sum+=(pixels[i]*.2126+pixels[i+1]*.7152+pixels[i+2]*.0722)*pixels[i+3]/255+255-pixels[i+3];
   selected=sum/m/m>145?'light':'dark'
  }
  const logo=await createImageBitmap(new Blob([await bytes(b[selected])]));
  const scale=m/Math.max(logo.width,logo.height);
  ctx.drawImage(logo,w-pad-logo.width*scale,h-pad-logo.height*scale,logo.width*scale,logo.height*scale);logo.close()
 }
 const blob=mode==='original'&&file.type===(article?'image/jpeg':'image/png')?file:await new Promise(r=>canvas.toBlob(r,article?'image/jpeg':'image/png',.96));
 if(!blob)throw Error('封面编码失败');
 return {blob,selected}
 }finally{im.close()}
}
async function pack(files,b,kind,mark,includeVideo=false){
 const manifest={plan:b.plan,version:b.version,status,kind,mark,source:upstream+'BRAND-CURRENT.json',assets:[]};
 for(const x of [...(kind==='文章'?[b.masthead]:[]),...(mark&&mark!=='original'?[b[mark]]:[])]){
  files[x.path]=await bytes(x);manifest.assets.push({path:x.path,source:x.url,sha256:x.hash,size:x.size})
 }
 if(kind==='视频'){
  manifest.clips=b.video;
  if(includeVideo)for(const v of b.video)files['brand-video/'+v.role+'-9x16.mp4']=await videoBytes(v)
 }
 files['brand-manifest.json']=JSON.stringify(manifest,null,2)
}
const controls='<option value="auto">自动匹配深浅底</option><option value="light">浅底原标</option><option value="dark">深底原标</option><option value="original">已有标识，保留原图</option>';
if(typeof window!=='undefined'){
 ready=sync();
 window.setInterval(()=>{if(!document.hidden&&!document.querySelector('dialog[open]'))ready=sync()},1800000)
}
return {resolve,route,instruction,cover,pack,bytes,src,controls,get ready(){return ready},get status(){return status}}
})();
if(typeof module!=='undefined'&&module.exports)module.exports=InkBrand;
if(typeof window!=='undefined')window.InkBrand=InkBrand;
