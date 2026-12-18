'use strict';
const fs=require('node:fs'),p=require('node:path'),crypto=require('node:crypto');
const yauzl=require('yauzl'),sanitize=require('sanitize-html'),{marked}=require('marked'),iconv=require('iconv-lite');
const {PNG}=require('pngjs'),jpeg=require('jpeg-js');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex'),str=x=>typeof x==='string'?x.trim():'';
const names=(a,b)=>a.localeCompare(b,'zh-CN',{numeric:true}),img=/\.(png|jpe?g)$/i,plain=/\.(txt|md|html?|json)$/i;
const limit=180*1024*1024;
function need(ok,msg){if(!ok)throw Error(msg)}
function readZip(buffer){
 return new Promise((resolve,reject)=>yauzl.fromBuffer(buffer,{lazyEntries:true,decodeStrings:false},(err,z)=>{
 if(err)return reject(err);
 const files=new Map();let size=0,n=0;
 function fail(e){z.close();reject(e)}
 z.on('error',fail);z.on('end',()=>resolve(files));
 z.on('entry',entry=>{
 try{
 let name=entry.fileName.toString('utf8');if(name.includes('�'))name=iconv.decode(entry.fileName,'gb18030');
 name=name.replaceAll('\\','/').normalize('NFC');
 need(!/^[\/]|[:\x00-\x1f]|(?:^|\/)\.\.(?:\/|$)/.test(name),'ZIP 包含非法路径');
 need(++n<=350&&(size+=entry.uncompressedSize)<=limit&&entry.uncompressedSize<=40*1024*1024,'压缩包超限');
 if(name.endsWith('/')||name.startsWith('__MACOSX/')||!(img.test(name)||plain.test(name)))return z.readEntry();
 need(!files.has(name),'压缩包内重名文件');
 z.openReadStream(entry,(err,s)=>{
 if(err)return fail(err);let chunks=[],bytes=0;
 s.on('error',fail);s.on('data',x=>{if((bytes+=x.length)>entry.uncompressedSize)s.destroy(Error('解压超限'));else chunks.push(x)});
 s.on('end',()=>{files.set(name,Buffer.concat(chunks));z.readEntry()})
 })
 }catch(e){fail(e)}
 });z.readEntry()
 }))
}
function picture(buf){
 let data;
 if(buf.subarray(1,4).toString()==='PNG'){
 need(buf.readUInt32BE(16)*buf.readUInt32BE(20)<=16000000,'图像超过 1600 万像素');data=PNG.sync.read(buf,{checkCRC:true});data.ext='png'
 }else{data=jpeg.decode(buf,{maxResolutionInMP:16,maxMemoryUsageInMB:220,tolerantDecoding:false});data.ext='jpg'}
 return data
}
function documentHtml(html,lookup){
 const tags=['section','article','div','p','h1','h2','h3','h4','strong','b','em','i','u','s','small','sup','sub','span','br','hr','blockquote','pre','code','ul','li','ol','table','thead','tbody','th','tr','td','img','figure','figcaption'];
 const allowed={};for(const key of 'color background-color text-align line-height letter-spacing font-size font-style font-weight font-family padding margin border border-left border-bottom border-radius padding-top padding-bottom margin-top margin-bottom width max-width height display box-sizing white-space word-break overflow-wrap text-decoration'.split(' '))allowed[key]=[/^[a-zA-Z0-9#%,.\s\-'\u4e00-\u9fff]+$/, /^rgba?\([0-9,.\s%]+\)$/];
 return sanitize(html,{allowedTags:tags,allowedAttributes:{'*':['style'],img:['data-index','alt']},allowedStyles:{'*':allowed},transformTags:{img:(tag,a)=>({tagName:'img',attribs:{'data-index':String(lookup(a.src||'')),alt:a.alt||'',style:'display:block;width:100%;height:auto'}})}})
}
function parse(files,label){
 const paths=[...files.keys()].sort(names);
 const find=re=>paths.find(x=>re.test(p.posix.basename(x))),get=x=>files.get(x)?.toString('utf8').replace(/^\uFEFF/,'').trim()||'';
 const json=x=>x?JSON.parse(get(x)):{},m=json(find(/^inkora\.json$/i)),payload=json(find(/^_sync_payload\.json$/)),plan=json(find(/^plan\.json$/))?.draft||{};
 const article=find(/^05_.*\.html?$/i)||find(/\.html?$/i);
 const pics=paths.filter(x=>img.test(x)&&!/(^|\/)(?:brand|motion|__MACOSX)\//i.test(x));
 const doc=article||find(/^(?!.*(?:source|来源|说明|核查|配文|caption|draft|readme)).*\.(md|txt)$/i);
 const kind=m.type==='note'?'note':m.type==='article'||article||payload.contentHtml||(!pics.length&&doc)||doc&&/正文|文章|article/i.test(doc)?'article':'note';
 const list=[],ids=new Map();
 function resolve(name){
 name=String(name).replaceAll('\\','/').replace(/^\.\//,'');
 let matches=paths.filter(x=>x===name||x.endsWith('/'+name));
 if(!matches.length)matches=paths.filter(x=>p.posix.basename(x)===p.posix.basename(name));
 need(name&&!name.includes('://')&&matches.length===1&&img.test(matches[0]),'图片缺失或路径不明确：'+name.slice(0,90));return matches[0]
 }
 function add(name){
 const key=resolve(name);if(ids.has(key))return ids.get(key);
 const buf=files.get(key),{width,height,ext}=picture(buf);
 const id=list.length;list.push({name:key,width,height,ext,buf});ids.set(key,id);return id
 }
 const copy=get(find(/^(?:draft|caption|配文|文案|发布文案).*\.(txt|md)$/i)||(kind==='note'&&find(/\.txt$/i))),lines=copy.split(/\n+/);
 const base=label.replace(/\.(zip|png|jpe?g|md|txt|html?)$/i,'').replace(/^INKORA-(note|article)-/i,'');
 const title=str(m.title)||str(payload.title)||str(plan.title)||lines[0].replace(/^标题[：:]\s*/,'')||get(doc).match(/^#\s+(.+)/)?.[1]||base;
 const j={kind,title,caption:[str(m.caption)||str(plan.caption)||lines.slice(1).join('\n'),str(m.tags)||str(plan.tags)].filter(Boolean).join('\n'),brand:/^[AB]$/.test(m.brandPlan)?m.brandPlan:'',mark:m.brandApplied===false&&/^[AB]$/.test(m.brandPlan)?m.brandPlan:'',html:'',cover:-1,list,order:[],warnings:[]};
 if(kind==='note'){
 const images=Array.isArray(m.images)&&m.images.length?m.images:pics;
 need(images.length,'找不到 PNG 或 JPG 贴图');j.order=images.map(add);need(new Set(j.order).size===images.length,'清单内图片重复');
 if(list.some(x=>x.width!==1080||x.height!==1440))j.warnings.push('含非 1080×1440 图片，保留原尺寸');
 if(!m.images)j.warnings.push('已按文件名自然排序，请核对首图和页序')
 }else{
 const staticFile=find(/^06_.*静态.*\.html$/i);const rich=payload.contentHtml||get(article);const useStatic=staticFile&&/<svg|<video|<iframe/i.test(rich);const file=useStatic?staticFile:m.html||doc,source=useStatic?get(staticFile):payload.contentHtml||get(paths.find(x=>x===file||x.endsWith('/'+file)));if(useStatic)j.warnings.push('已选静态备用版，请确认同意使用静态稿后再上传');
 need(source,'缺少文章正文');if(payload.contentHtml&&article&&get(article)!==payload.contentHtml.trim())throw Error('正文 HTML 与交接清单不一致');
 const cover=m.cover||find(/^(?:00[_-]?)?(?:封面|cover).*\.(?:png|jpe?g)$/i);if(cover)j.cover=add(cover);
 j.html=documentHtml(payload.contentHtml||/\.html?$/i.test(file)?source:marked.parse(source),add);
 need(j.html.trim(),'文章内容为空');if(/<svg|<video|<iframe/i.test(source))j.warnings.push('含动态或嵌入内容，仅保留静态版，请核对');
 for(const x of pics)add(x);
 if(j.cover>=0&&j.html.includes('data-index="'+j.cover+'"'))throw Error('消息封面不可插入正文');
 if(j.cover>=0&&(list[j.cover].width!==900||list[j.cover].height!==383))j.warnings.push('消息封面尺寸不是 900×383')
 }
 return j
}
function mark(buf,plan,root){
 if(!plan)return buf;
 const im=picture(buf),w=im.width,h=im.height,m=Math.max(1,Math.round(Math.min(w,h)*.069)),pad=Math.round(m*.75);
 let sum=0;
 for(let y=h-m-pad;y<h-pad;y++)for(let x=w-m-pad;x<w-pad;x++){
 const i=4*(w*y+x);sum+=(.21*im.data[i]+.72*im.data[i+1]+.07*im.data[i+2])*im.data[i+3]/255+255-im.data[i+3]
 }
 const key=plan+'-'+(sum/m/m>145?'light':'dark'),hash=require('./marks.json')[key];need(hash,'品牌方案错误');
 const src=fs.readFileSync(p.join(root,hash+'.png'));need(sha(src)===hash,'品牌图校验失败');const a=picture(src);
 const scale=Math.max(a.width,a.height)/m,ww=Math.round(a.width/scale),hh=Math.round(a.height/scale);
 for(let y=0;y<hh;y++)for(let x=0;x<ww;x++){
 let c=[0,0,0],alpha=0,total=0;
 for(let sy=Math.floor(y*a.height/hh);sy<Math.floor((y+1)*a.height/hh);sy++)for(let sx=Math.floor(x*a.width/ww);sx<Math.floor((x+1)*a.width/ww);sx++){
 const i=(sy*a.width+sx)*4,k=a.data[i+3]/255;total++;alpha+=k;for(let z=0;z<3;z++)c[z]+=a.data[i+z]*k
 }
 const i=4*((h-pad-hh+y)*w+w-pad-ww+x),k=alpha/total,old=im.data[i+3]/255*(1-k);
 if(k){for(let z=0;z<3;z++)im.data[i+z]=Math.round((c[z]/total+im.data[i+z]*old)/(k+old));im.data[i+3]=Math.round(255*(k+old))}
 }
 return PNG.sync.write(im)
}
module.exports={sha,readZip,parse,picture,mark,need,names,img,plain,limit};
