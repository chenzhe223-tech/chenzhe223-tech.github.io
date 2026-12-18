'use strict';
const fs=require('node:fs'),p=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),{PNG}=require('pngjs'),{chromium}=require('playwright-core');
const {sha,mark,parse,readZip}=require('./inbox.cjs');
const temp=fs.mkdtempSync(p.join(os.tmpdir(),'inkora-'));
process.env.INKORA_ROOT=temp;process.env.INKORA_DOWNLOADS=p.join(temp,'Downloads');fs.mkdirSync(process.env.INKORA_DOWNLOADS);
const {jobs,scan,server,action}=require('./server.cjs'),wx=require('./wechat.cjs');
const {zip}=require('../../inkora-workspace-v3.js');
const png=new PNG({width:1080,height:1440});png.data.fill(255);const one=PNG.sync.write(png);png.data.fill(130);const two=PNG.sync.write(png);
const bundle={'01.png':one,'02.png':two,'inkora.json':JSON.stringify({type:'note',title:'顺序验证',caption:'测试配文',images:['02.png','01.png'],brandPlan:'B',brandApplied:false})};
const fixture=(kind)=>'<!doctype html><meta charset=utf-8><input id=title><button id="final">发表</button><button id="save">保存为草稿</button><p id="result"></p>'+(kind==='note'?'<textarea id=content></textarea><input type=file multiple><div class="js_pic_list"></div>':'<div id="js_editor" contenteditable="true"></div><input type=file accept="image/png"><div id="js_cover"></div>')+`<script>
document.querySelector('input[type=file]').onchange=e=>{for(const f of e.target.files){const i=new Image(80,100);i.src='https://example.org/'+f.name;document.querySelector('#js_cover,.js_pic_list').append(i)}};
document.querySelector('#final').onclick=()=>document.body.dataset.published='yes';
document.querySelector('#save').onclick=()=>document.querySelector('#result').innerText='保存成功';
document.querySelector('#js_editor')?.addEventListener('paste',e=>{e.preventDefault();e.target.innerHTML=e.clipboardData.getData('text/html');for(const img of e.target.querySelectorAll('img'))img.src="https://mmbiz.qpic.cn/test"});
</script>`;
let browser;
(async()=>{
 const download=p.join(process.env.INKORA_DOWNLOADS,'INKORA-note-test.zip');
 fs.writeFileSync(download,zip(bundle));fs.writeFileSync(p.join(process.env.INKORA_DOWNLOADS,'personal.zip'),zip(bundle));
 const inbox=p.join(temp,'Inbox');
 for(const n of ['Trip-10.png','Trip-02.png'])fs.writeFileSync(p.join(inbox,n),one);
 fs.writeFileSync(p.join(inbox,'Trip.txt'),'旅行\n配文');
 fs.writeFileSync(p.join(inbox,'Story.zip'),zip({'article.html':'<p style="color:#234567" onclick="evil()">正文</p><script>alert(1)</script><img src="body.png">','body.png':two,'cover.png':one,'inkora.json':'{"type":"article","title":"文章"}'}));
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
 await page.getByText('顺序验证',{exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('.strip img')?.naturalWidth>0);
 await page.locator('#caption').fill('修改配文');await page.locator('.strip button').nth(1).click();await page.locator('#save').click();
 await page.getByText('已保存到本机').waitFor();assert.equal(j.caption,'修改配文');assert.deepEqual(j.order,[1,0]);
 const ui=await page.request.post('http://127.0.0.1:17659/draft',{data:{}});assert.equal(ui.status(),400);
 console.log('PASS: UI preview, note edit, reorder and cross-origin rejection');
 const test=await browser.newPage();let kind='note';
 await test.route('**/*',r=>r.request().resourceType()==='document'?r.fulfill({contentType:'text/html; charset=utf-8',body:fixture(kind)}):r.abort());
 wx.upload=async(_,job,files,save)=>wx.execute(test,job,files,save);
 for(const x of [j,a]){
 kind=x.kind;await test.goto('https://mp.weixin.qq.com/mock');
 await action('draft',{...x,approved:true});
 assert.equal(x.status,'Uploaded');assert.equal(await test.evaluate(()=>document.body.dataset.published),undefined);assert.equal(await test.locator('#title').inputValue(),x.title);
 await assert.rejects(()=>action('draft',{...x,approved:true}));
 }
 wx.upload=async(_,job,files,save)=>{save();throw Error('timeout')};
 await assert.rejects(()=>action('draft',{...loose,approved:true}));assert(loose.uncertain);
 await assert.rejects(()=>action('draft',{...loose,approved:true}));
 assert.equal(errors.length,0);
 console.log('PASS: mock WeChat note/article uploads, save acknowledgement, no publish, archive and uncertain-result lock')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();server.close();fs.rmSync(temp,{recursive:true,force:true})});
