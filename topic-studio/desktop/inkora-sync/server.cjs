'use strict';
const fs=require('node:fs'),p=require('node:path'),os=require('node:os'),http=require('node:http'),cp=require('node:child_process');
const wx=require('./wechat.cjs'),{sha,mark,parse,readZip,need,names,img,plain,limit,picture}=require('./inbox.cjs');
const root=process.env.INKORA_ROOT||'D:\\DAVYLAB_Sync',downloads=process.env.INKORA_DOWNLOADS||p.join(os.homedir(),'Downloads');
const marks=fs.existsSync(p.join(__dirname,'marks'))?p.join(__dirname,'marks'):p.resolve(__dirname,'../../brand/current');
const port=17659,host='127.0.0.1:'+port,url='http://'+host;
const home=p.join(root,'Inbox'),state=p.join(root,'.state'),paths=['Ready','Failed','Uploaded'];
for(const d of ['Inbox',...paths,'.state'])fs.mkdirSync(p.join(root,d),{recursive:true});
const jobs=new Map(),seen=new Map(),settled=new Map(),alerts=new Map();
const {classify,check,fingerprint,queues,processName,unrelated}=require('./precision.cjs');
const {candidates,packageFiles}=require('./folder-intake.cjs');
const pinFile=p.join(state,'versions.json');
let pins=fs.existsSync(pinFile)?JSON.parse(fs.readFileSync(pinFile,'utf8')):{};
const view=()=>queues(jobs,pins);
const stampOf=j=>sha(JSON.stringify([fingerprint(j),j.mark,j.list.map(i=>i.hash),j.status,j.review]));
let uploading='',scanning=false;
const dir=j=>p.join(root,j.status,j.id),file=(j,i)=>p.join(dir(j),i+'.'+j.list[i].ext);
function save(j){
 const f=p.join(dir(j),'job.json');fs.writeFileSync(f+'.tmp',JSON.stringify(j,null,2));fs.renameSync(f+'.tmp',f);
 jobs.set(j.id,j)
}
function move(j,status){
 if(j.status!==status){fs.renameSync(dir(j),p.join(root,status,j.id));j.status=status}save(j)
}
for(const status of paths)for(const id of fs.readdirSync(p.join(root,status))){
 if(!/^[a-f0-9]{32}$/.test(id))continue;
 try{const j=JSON.parse(fs.readFileSync(p.join(root,status,id,'job.json'),'utf8'));
 need(j.id===id&&j.list.every(i=>['jpg','png'].includes(i.ext)),'invalid job');
 j.status=status;
 if(!j.precise){
  const backup=p.join(state,'before-v2',status,id);
  fs.mkdirSync(backup,{recursive:true});
  const dest=p.join(backup,'job.json');
  if(!fs.existsSync(dest))fs.copyFileSync(p.join(root,status,id,'job.json'),dest,fs.constants.COPYFILE_EXCL)
 }
 if(j.inflight){j.inflight=false;j.uncertain=true;j.info='上次操作中断，请先检查微信草稿箱'}save(j)
 }catch{alerts.set(id,'无法读取作品记录 '+id)}
}
function groups(folder,auto){
 if(!fs.existsSync(folder))return [];
 const map=new Map();
 for(const d of fs.readdirSync(folder,{withFileTypes:true})){
 const n=d.name;if(!d.isFile()||n.startsWith('.')||/\.(tmp|part|crdownload)$/i.test(n))continue;
 if(auto&&!/^INKORA[-_](note|article|贴图|文章|草稿)[-_].*\.zip$/i.test(n))continue;
 const zip=/\.zip$/i.test(n);
 if(!(zip||img.test(n)||/\.txt$/i.test(n))||(!zip&&(unrelated.test(n)||processName.test(n))))continue;
 const key=zip?n:p.parse(n).name.replace(/(?:^|[-_ ]+)\d{1,3}$/,'')||'散图';
 if(!map.has(key))map.set(key,[]);map.get(key).push(p.join(folder,n))
 }
 return map
}
async function importJob(label,inputs,folder){
 const files=inputs.map(f=>[folder?p.relative(folder,f).split(p.sep).join('/'):p.basename(f),fs.readFileSync(f)]);
 const zip=!folder&&/\.zip$/i.test(label);
 const entries=zip?await readZip(files[0][1]):new Map(files);
 const id=sha(JSON.stringify([...entries].map(([n,b])=>[n,sha(b)]).sort())).slice(0,32);
 const prior=jobs.get(id);
 if(prior&&(prior.precise||prior.status==='Uploaded'||prior.uncertain||prior.inflight))return;
 const j=classify(entries,label,zip||!!folder);if(!j)return;
 j.precise=true;
 if(prior){
  if(j.kind!==prior.kind||j.list.length!==prior.list.length||j.list.some((it,i)=>sha(it.buf)!==prior.list[i].hash)||prior.html!==j.html)return;
  Object.assign(prior,{precise:true,review:true,work:j.work,revision:j.revision,topicId:j.topicId,collection:j.collection,issue:j.issue});
  save(prior);return
 }
 Object.assign(j,{id,label,status:'Ready',created:Date.now(),info:'',uncertain:false,inflight:false});
 const temp=fs.mkdtempSync(p.join(state,'job-'));
 try{
 j.list=j.list.map(({buf,...meta},i)=>{fs.writeFileSync(p.join(temp,i+'.'+meta.ext),buf);return {...meta,hash:sha(buf)}});
 if(!j.review)check(j);
 if(j.review&&/\.zip$/i.test(label)&&!j.caption&&!j.work&&j.kind==='note')j.warnings.push('未提供配文，请补全');
 j.original=fingerprint(j);
 if([...jobs.values()].some(x=>x.precise&&x.original===j.original&&x.work===j.work&&x.revision===j.revision))return;
 fs.writeFileSync(p.join(temp,'job.json'),JSON.stringify(j));fs.renameSync(temp,dir(j));save(j)
 }finally{if(fs.existsSync(temp))fs.rmSync(temp,{recursive:true,force:true})}
}
async function scan(){
 if(scanning)return;scanning=true;
 try{
 for(const [folder,auto] of [[downloads,true],[home,false]]){
 if(auto&&p.resolve(folder)===p.resolve(home))continue;
 for(const [name,inputs] of groups(folder,auto)){
 const key=p.join(folder,name);
 try{
 inputs.sort(names);
 const stats=inputs.map(f=>fs.statSync(f)),stamp=JSON.stringify(inputs.map((f,i)=>[f,stats[i].size,stats[i].mtimeMs]));
 if(seen.get(key)===stamp)continue;
 if(settled.get(key)!==stamp){settled.set(key,stamp);continue}
 need(stats.length<=150&&stats.reduce((a,b)=>a+b.size,0)<=limit,'单组上限 150 文件或 180 MB');
 if(auto){
 const src=inputs[0];let dst=p.join(home,name);
 if(fs.existsSync(dst)){
 const h=sha(fs.readFileSync(src));
 if(sha(fs.readFileSync(dst))!==h)dst=p.join(home,p.parse(name).name+'-'+h.slice(0,12)+'.zip')
 }
 if(!fs.existsSync(dst))fs.copyFileSync(src,dst,fs.constants.COPYFILE_EXCL)
 }else await importJob(name,inputs);
 seen.set(key,stamp);alerts.delete(key)
 }catch(e){alerts.set(key,name.slice(0,75)+' · '+(/^[\u4e00-\u9fff]/.test(e.message)?e.message.slice(0,60):'格式错误或文件不完整'));seen.set(key,settled.get(key))}
 }
 }
 for(const folder of candidates(home)){
 const name=p.basename(folder);
 try{
 const pack=packageFiles(folder);if(!pack){alerts.delete(folder);continue}
 if(seen.get(folder)===pack.stamp)continue;
 if(settled.get(folder)!==pack.stamp){settled.set(folder,pack.stamp);continue}
 await importJob(name,pack.files,pack.root);
 seen.set(folder,pack.stamp);alerts.delete(folder)
 }catch(e){alerts.set(folder,name.slice(0,75)+' · '+(/^[\u4e00-\u9fff]/.test(e.message)?e.message.slice(0,60):'成品目录尚未完整或路径无效'))}
 }
 for(const f of alerts.keys())if(p.isAbsolute(f)&&!fs.existsSync(f))alerts.delete(f)
 }finally{scanning=false}
}
function pictureBytes(j,i,brand){
 const b=fs.readFileSync(file(j,i));need(sha(b)===j.list[i].hash,'文件已改变，请重新导入');return mark(b,brand,marks)
}
function update(j,d){
 need(!j.uncertain&&!j.inflight&&j.status!=='Uploaded','该作品已锁定');
 const {title,caption,cover,order,mark:logo}=d;
 need(typeof title==='string'&&typeof caption==='string'&&['','A','B'].includes(logo),'字段错误');
 need(Array.isArray(order)&&order.length===j.order.length&&new Set(order).size===order.length&&order.every(x=>Number.isInteger(x)&&j.order.includes(x)),'图片顺序错误');
 need(Number.isInteger(cover)&&cover>=-1&&cover<j.list.length,'封面无效');
 Object.assign(j,{title:title.trim(),caption:caption.trim(),order,cover,mark:logo});save(j)
}
async function send(j){
 need(!uploading&&!j.uncertain&&!j.inflight&&j.status!=='Uploaded','已有上传或需核对草稿');
 need(j.title&&[...j.title].length<=20,'标题为空或超长');
 if(j.kind==='note')need(j.order.length&&j.order.length<=20&&[...j.caption].length<=1000,'贴图需 1–20 张，配文最多 1000 字');
 else need(j.cover>=0&&!j.html.includes('data-index="'+j.cover+'"'),'请补充独立消息封面');
 check(j);
 need(view().find(x=>x.id===j.id)?.queue==='Ready','作品重复或版本已变，请刷新');
 const fp=fingerprint(j);
 need(![...jobs.values()].some(x=>x.id!==j.id&&(x.fingerprint===fp||fingerprint(x)===fp)&&(x.status==='Uploaded'||x.uncertain)),'同一作品已有保存记录，请检查草稿箱');
 uploading=j.id;j.fingerprint=fp;j.inflight=true;j.info='正在准备微信编辑器';save(j);
 try{
 const paths=j.list.map((x,i)=>{
 const apply=j.mark&&i===(j.kind==='note'?j.order[0]:j.cover),buf=pictureBytes(j,i,apply?j.mark:'');
 if(!apply)return file(j,i);
 const out=p.join(dir(j),'cover-marked.png');fs.writeFileSync(out,buf);return out
 });
 const receipt=await wx.upload(p.join(state,'WeChatProfile'),j,paths,()=>{j.uncertain=true;j.info='正在核验微信保存结果';save(j)});
 j.info=receipt;j.savedAt=Date.now();j.uncertain=false;j.inflight=false;move(j,'Uploaded')
 }catch(e){j.inflight=false;j.info=e.message.split('\n')[0].slice(0,180);move(j,'Failed');throw Error(j.info)}
 finally{uploading=''}
}
function openFolder(folder){if(process.platform==='win32')cp.spawn('explorer.exe',[folder],{windowsHide:true})}
async function action(op,d){
 if(op==='scan'){need(!scanning,'扫描进行中');settled.clear();seen.clear();for(const k of alerts.keys())if(p.isAbsolute(k))alerts.delete(k);await scan();return}
 if(op==='open'){openFolder(home);return}
 if(op==='login'){need(!uploading,'上传中');await wx.open(p.join(state,'WeChatProfile'));return}
 if(op==='exit'){need(!uploading&&!scanning,'正在处理文件，请稍后重试');await wx.close();setTimeout(()=>process.exit(0),150);return}
 const j=jobs.get(d.id);need(j,'找不到作品');
 if(op==='folder'){openFolder(dir(j));return}
 if(op==='confirm'){need(j.uncertain&&!j.inflight,'状态不符');j.uncertain=false;j.info='已人工检查';move(j,d.found?'Uploaded':'Ready');return}
 const row=view().find(x=>x.id===j.id);
 need(j.precise&&d.stamp===stampOf(j)&&!j.uncertain&&!j.inflight&&j.status!=='Uploaded','旧记录或内容已变，请刷新并核对');
 if(op==='restore'){
  need(j.work&&!j.review&&['History','Review'].includes(row.queue),'无法恢复该记录');
  need(![...jobs.values()].some(x=>x.work===j.work&&(x.status==='Uploaded'||x.uncertain||x.inflight)),'请先核对已上传记录');
  check(j);
  pins[j.work]={id:j.id,max:Math.max(...[...jobs.values()].filter(x=>x.work===j.work).map(x=>x.revision))};
  fs.writeFileSync(pinFile+'.tmp',JSON.stringify(pins));fs.renameSync(pinFile+'.tmp',pinFile);return
 }
 need(j.review||row.queue==='Ready','该版本已归档或待核对');
 if(op==='verify'){
  need(j.review&&d.verified===true,'请先核对成品');update(j,d);check(j);j.review=false;save(j);return
 }
 if(op==='cover'){
 need(!j.uncertain&&!j.inflight&&j.status!=='Uploaded','已锁定');const b=Buffer.from(d.data,'base64');const {width,height,ext}=picture(b);
 fs.writeFileSync(p.join(dir(j),j.list.length+'.'+ext),b);j.cover=j.list.length;j.list.push({name:'补充封面',width,height,ext,hash:sha(b)});save(j);return
 }
 if(op==='save'||op==='draft'){if(op==='draft')need(!scanning&&!j.review&&d.approved===true,'请核对成品或等待扫描完成');update(j,d);if(op==='draft'){need(d.approved===true,'未确认草稿上传');await send(j)}return}
 throw Error('未知请求')
}
const server=http.createServer(async(req,res)=>{
 const send=(value,type='application/json')=>{res.setHeader('content-type',type);res.end(type==='application/json'?JSON.stringify(value):value)};
 try{
 need(req.headers.host===host,'仅允许本机');res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'none';frame-ancestors 'none';style-src 'unsafe-inline';img-src 'self';script-src 'self';connect-src 'self';base-uri 'none';form-action 'none'");
 const u=new URL(req.url,url),q=u.searchParams;
 if(req.method==='GET'){
 if(u.pathname==='/'||u.pathname==='/ui.js')return send(fs.readFileSync(p.join(__dirname,u.pathname==='/'?'ui.html':'ui.js')),u.pathname==='/'?'text/html; charset=utf-8':'text/javascript; charset=utf-8');
 if(u.pathname==='/list')return send({jobs:view().map(x=>({...x,stamp:stampOf(x)})),alerts:[...alerts.values()],home,uploading});
 if(u.pathname==='/image'){
 const j=jobs.get(q.get('id')),i=Number(q.get('i')),brand=q.get('mark')||'';need(j&&Number.isInteger(i)&&j.list[i]&&['','A','B'].includes(brand),'无效图片');
 return send(pictureBytes(j,i,brand),brand||j.list[i].ext==='png'?'image/png':'image/jpeg')
 }
 throw Error('无此页面')
 }
 need(req.method==='POST'&&req.headers.origin===url&&req.headers['x-inkora']==='draft-only','请求来源无效');
 let size=0,buffers=[];for await(const chunk of req){size+=chunk.length;need(size<=18000000,'文件过大');buffers.push(chunk)}
 await action(u.pathname.slice(1),JSON.parse(Buffer.concat(buffers)));send({ok:true})
 }catch(e){res.statusCode=400;send({error:e.message.split('\n')[0].slice(0,220)})}
});
if(require.main===module){
 const launch=()=>{if(process.platform==='win32')cp.spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true})};
 server.once('error',e=>{if(e.code==='EADDRINUSE'){launch();process.exit(0)}throw e});
 server.listen(port,'127.0.0.1',()=>{launch();console.log(url);if(process.platform==='win32')cp.spawn('powershell.exe',['-NoProfile','-STA','-Command',fs.readFileSync(p.join(__dirname,'tray.ps1'),'utf8')],{windowsHide:true,env:{...process.env,INKORA_PID:String(process.pid),INKORA_HOME:home}});
 const tick=()=>scan().catch(e=>alerts.set('scan',e.message));tick();setInterval(tick,2600)})
}
module.exports={scan,jobs,action,server,view,stampOf};

