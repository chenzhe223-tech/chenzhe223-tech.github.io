'use strict';
const fs=require('node:fs'),p=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),{PNG}=require('pngjs'),{chromium}=require('playwright-core');
const {sha,mark,parse,readZip}=require('./inbox.cjs');
const temp=fs.mkdtempSync(p.join(os.tmpdir(),'inkora-'));
process.env.INKORA_ROOT=temp;process.env.INKORA_DOWNLOADS=p.join(temp,'Downloads');fs.mkdirSync(process.env.INKORA_DOWNLOADS);
const {jobs,scan,server,action,view,stampOf}=require('./server.cjs'),wx=require('./wechat.cjs');
const {zip}=require('../../inkora-workspace-v3.js');
const png=new PNG({width:1080,height:1440});png.data.fill(255);const one=PNG.sync.write(png);png.data.fill(130);const two=PNG.sync.write(png);
const bundle={'01.png':one,'02.png':two,'inkora.json':JSON.stringify({type:'note',target:'wechat_oa',deliveryStatus:'final',count:2,topicId:'t1',revision:1,title:'顺序验证',caption:'测试配文',images:['02.png','01.png'],brandPlan:'B',brandApplied:false})};
const fixture=(kind)=>'<!doctype html><meta charset=utf-8><input id=title><button id="final">发表</button><button id="save">保存为草稿</button><p id="result"></p>'+(kind==='note'?'<textarea id=content></textarea><input type=file multiple><div class="js_pic_list"></div>':'<div id="js_editor" contenteditable="true"></div><input type=file accept="image/png"><div id="js_cover"></div>')+`<script>
document.querySelector('input[type=file]').onchange=e=>{for(const f of e.target.files){const i=new Image(80,100);i.src='https://example.org/'+f.name;document.querySelector('#js_cover,.js_pic_list').append(i)}};
document.querySelector('#final').onclick=()=>document.body.dataset.published='yes';
document.querySelector('#save').onclick=()=>document.querySelector('#result').innerText='保存成功';
document.querySelector('#js_editor')?.addEventListener('paste',e=>{e.preventDefault();e.target.innerHTML=e.clipboardData.getData('text/html');for(const img of e.target.querySelectorAll('img'))img.src="https://mmbiz.qpic.cn/test"});
</script>`;
let browser;
(async()=>{
 const download=p.join(process.env.INKORA_DOWNLOADS,'INKORA-note-series.zip');
 fs.writeFileSync(download,zip(bundle));fs.writeFileSync(p.join(process.env.INKORA_DOWNLOADS,'personal.zip'),zip(bundle));
 const inbox=p.join(temp,'Inbox');
 for(const n of ['Trip-10.png','Trip-02.png'])fs.writeFileSync(p.join(inbox,n),n.includes('10')?one:two);
 fs.writeFileSync(p.join(inbox,'Trip.txt'),'旅行\n配文');
 fs.writeFileSync(p.join(inbox,'Story.zip'),zip({'article.html':'<p style="color:#234567" onclick="evil()">正文</p><script>alert(1)</script><img src="body.png">','body.png':two,'cover.png':one,'inkora.json':JSON.stringify({type:'article',html:'article.html',cover:'cover.png',title:'文章',target:'wechat_oa',topicId:'a1',deliveryStatus:'final',revision:1}),
 'publish_manifest.json':JSON.stringify({publishMode:'draft_only',htmlSource:'article.html',cover:'cover.png',assets:[{path:'cover.png',sha256:sha(one)},{path:'body.png',sha256:sha(two)}]}),
 '_sync_payload.json':JSON.stringify({title:'文章',approvalStatus:'draft',requiresAuthorApproval:true,action:'prepare_wechat_draft_only',contentHtml:'<p style="color:#234567" onclick="evil()">正文</p><script>alert(1)</script><img src="body.png">'})}));
 for(let i=0;i<4;i++)await scan();
 assert.equal(jobs.size,3);assert(!fs.existsSync(p.join(inbox,'personal.zip')));
 const [loose,j,a]=['旅行','顺序验证','文章'].map(t=>[...jobs.values()].find(x=>x.title===t));
 assert.equal(loose.list[0].name,'Trip-02.png');assert.equal(j.list[0].name,'02.png');assert.equal(j.mark,'B');assert(!/evil|script/.test(a.html));assert(a.html.includes('#234567'));
 assert.throws(()=>parse(new Map([['a.html',Buffer.from('<img src="https://example.org/a.png">')]]),'a.html'));
 await assert.rejects(()=>readZip(Buffer.from(zip({'../evil.png':one}))));
 await assert.rejects(()=>readZip(Buffer.from('damaged')));
 fs.writeFileSync(p.join(inbox,'copy.zip'),zip(bundle));await scan();await scan();assert.equal(jobs.size,3);
 console.log('PASS: inbox, Downloads filter, grouping, sorting, metadata, rich text, duplicate, unsafe and corrupt inputs');
 browser=await chromium.launch(process.env.TEST_CHROME?{executablePath:process.env.TEST_CHROME,args:['--no-sandbox']}:{channel:'msedge'});
 const page=await browser.newPage();page.setDefaultTimeout(3500);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await new Promise(r=>server.listen(17659,'127.0.0.1',r));
 await page.goto('http://127.0.0.1:17659/');
 await page.getByText('文章',{exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#coverImg').naturalWidth>0);
 await page.getByText('顺序验证',{exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('.strip img')?.naturalWidth>0);
 assert.equal(await page.locator('#coverImg').getAttribute('src'),null);
 assert.equal(await page.locator('#body').innerHTML(),'');
 await page.locator('#caption').fill('修改配文');await page.locator('.strip button').nth(1).click();await page.locator('#save').click();
 await page.getByText('已保存到本机').waitFor();assert.equal(j.caption,'修改配文');assert.deepEqual(j.order,[1,0]);
 const ui=await page.request.post('http://127.0.0.1:17659/draft',{data:{}});assert.equal(ui.status(),400);
 console.log('PASS: UI preview, note edit, reorder and cross-origin rejection');
 const test=await browser.newPage();let kind='note';
 await test.route('**/*',r=>r.request().resourceType()==='document'?r.fulfill({contentType:'text/html; charset=utf-8',body:fixture(kind)}):r.abort());
 wx.upload=async(_,job,files,save)=>wx.execute(test,job,files,save);
 for(const x of [j,a]){
 kind=x.kind;await test.goto('https://mp.weixin.qq.com/mock');
 await action('draft',{...x,stamp:stampOf(x),approved:true});
 assert.equal(x.status,'Uploaded');assert.equal(await test.evaluate(()=>document.body.dataset.published),undefined);assert.equal(await test.locator('#title').inputValue(),x.title);
 await assert.rejects(()=>action('draft',{...x,stamp:stampOf(x),approved:true}));
 }
 assert.equal(view().find(x=>x.id===loose.id).queue,'Review');
 await action('verify',{...loose,stamp:stampOf(loose),verified:true});
 wx.upload=async(_,job,files,save)=>{save();throw Error('timeout')};
 await assert.rejects(()=>action('draft',{...loose,stamp:stampOf(loose),approved:true}));assert(loose.uncertain);
 await assert.rejects(()=>action('draft',{...loose,stamp:stampOf(loose),approved:true}));
 assert.equal(errors.length,0);
 console.log('PASS: mock WeChat note/article uploads, save acknowledgement, no publish, archive and uncertain-result lock')
 const {classify,check}=require('./precision.cjs');
 const read=(m,extras={})=>classify(new Map(Object.entries({...bundle,...extras,'inkora.json':Buffer.from(JSON.stringify(m))})),'package.zip',true);
 const meta=JSON.parse(bundle['inkora.json']);
 assert.equal(read({...meta,target:'douyin'}),undefined);
 assert.equal(read({...meta,deliveryStatus:'draft'}),undefined);
 assert.throws(()=>read({...meta,count:3}));
 assert.throws(()=>read({...meta,images:['else/01.png','02.png']}));
 assert.throws(()=>read(meta,{'sub/inkora.json':Buffer.from('{}')}));
 assert.throws(()=>check({...a,html:'_sync_payload.json 必须为有效 JSON'}));
 for(const name of ['晨露与晚风-抖音.png','晨露与晚风-微信视频号.jpg','报道_production_gemini.md','计划.txt'])fs.writeFileSync(p.join(inbox,name),one);
 fs.writeFileSync(p.join(inbox,'second.zip'),zip({...bundle,'说明.txt':'added'}));
 await scan();await scan();assert.equal(jobs.size,3);
 const revise=async(revision,caption)=>{
  fs.writeFileSync(p.join(inbox,'new-'+caption+'.zip'),zip({...bundle,'inkora.json':JSON.stringify({...meta,topicId:'newtopic',revision,caption})}));
  await scan();await scan();return [...jobs.values()].find(x=>x.caption===caption)
 };
 const first=await revise(1,'第一版'),next=await revise(2,'第二版');
 const queue=x=>view().find(i=>i.id===x.id).queue;
 assert.equal(queue(first),'History');assert.equal(queue(next),'Ready');
 await assert.rejects(()=>action('draft',{...first,approved:true,stamp:stampOf(first)}));
 await assert.rejects(()=>action('draft',{...next,approved:true,stamp:'stale'}));
 const conflict=await revise(2,'第二版冲突');
 assert.equal(queue(next),'Review');assert.equal(queue(conflict),'Review');
 await action('restore',{id:first.id,stamp:stampOf(first)});
 assert.equal(queue(first),'Ready');assert.equal(queue(next),'History');
 const last=await revise(3,'第三版');assert.equal(queue(last),'Ready');assert.equal(queue(first),'History');
 console.log('PASS: process files, other platforms, ambiguous paths, incomplete packages, content deduplication, stale UI, revisions and restore')
 const cp=require('node:child_process');
 const before=fs.readFileSync(p.join(temp,'Uploaded',j.id,'job.json'),'utf8');
 const legacy={...a,id:'e'.repeat(32),label:'报道_production_gemini.md',status:'Ready',precise:undefined,title:'制作说明',html:'_sync_payload.json 必须为有效 JSON',list:[],cover:-1};
 const legacyDir=p.join(temp,'Ready',legacy.id);fs.mkdirSync(legacyDir);
 fs.writeFileSync(p.join(legacyDir,'job.json'),JSON.stringify(legacy));
 cp.execFileSync(process.execPath,['-e',[
  "const {view}=require('./server.cjs'),assert=require('node:assert/strict');",
  "const row=id=>view().find(x=>x.id===id);",
  "assert.equal(row('"+legacy.id+"').queue,'Excluded');",
  "assert.equal(row('"+loose.id+"').uncertain,true);",
  "assert.equal(row('"+j.id+"').queue,'Uploaded');"
 ].join('')],{cwd:__dirname});
 assert.equal(fs.readFileSync(p.join(temp,'Uploaded',j.id,'job.json'),'utf8'),before);
 assert.equal(fs.readFileSync(p.join(temp,'.state','before-v2','Ready',legacy.id,'job.json'),'utf8'),JSON.stringify(legacy));
 console.log('PASS: legacy quarantine, untouched receipt, restart and backup')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();server.close();fs.rmSync(temp,{recursive:true,force:true})});
