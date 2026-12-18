'use strict';
// Only the dedicated local browser profile is used. Never read login cookies or page tokens.
const {chromium}=require('playwright-core'),path=require('node:path'),fs=require('node:fs');
const {need}=require('./inbox.cjs');
const home='https://mp.weixin.qq.com';
let context;
async function open(profile){
 if(context&&context.pages().length){
  const page=context.pages().filter(allowed).at(-1)||await context.newPage();
  if(!allowed(page))await page.goto(home,{waitUntil:'domcontentloaded'});
  await page.bringToFront();return context
 }
 context=null;
 for(const channel of ['msedge','chrome']){
  try{context=await chromium.launchPersistentContext(profile,{channel,headless:false,viewport:null,args:['--start-maximized']});break}catch{}
 }
 need(context,'请安装 Microsoft Edge 或 Chrome，并关闭助手上一次打开的专用窗口');
 const instance=context;context.on('close',()=>{if(context===instance)context=null});
 const page=context.pages()[0]||await context.newPage();
 await page.goto(home,{waitUntil:'domcontentloaded',timeout:25000});return context
}
const TITLE='#title, #js_title, textarea[placeholder*="标题"],input[placeholder*="标题"],[contenteditable=true][data-placeholder*="标题"]';
const SAVE=/^(保存为草稿|保存草稿|保存到草稿箱)$/;
async function visible(loc){
 for(const item of await loc.all())if(await item.isVisible())return item;
}
async function poll(fn,ms=7000){
 const end=Date.now()+ms;do{const v=await fn();if(v)return v;await new Promise(r=>setTimeout(r,300))}while(Date.now()<end)
}
function allowed(page){return !page.isClosed()&&new URL(page.url()).origin===home}
async function editor(ctx,kind){
 let pages=()=>ctx.pages().filter(allowed).reverse();
 const find=async()=>{for(const p of pages())if(await visible(p.locator(TITLE))&&await visible(p.getByText(SAVE)))return p};
 const existing=await find();if(existing)return existing;
 const tab=pages()[0];need(tab,'请打开专用微信窗口并扫码登录');
 const action=await visible(tab.getByText(kind==='note'?/^(贴图|新建贴图|图片消息)$/ : /^(文章|新建文章|写新图文)$/));
 if(action)await action.click({timeout:4000});
 const pg=await poll(find,9000);
 need(pg,'请先扫码登录，在公众号首页打开空白'+(kind==='note'?'贴图':'文章')+'编辑页后重试');return pg
}
async function textOf(l){return l.evaluate(e=>(e.value??e.innerText??'').trim())}
async function fill(l,s){
 await l.fill(s,{timeout:5000});
 need((await textOf(l)).replace(/\s/g,'')===s.trim().replace(/\s/g,''),'微信输入内容回读不一致，已停止')
}
async function localFiles(page,files,cover=false){

 const selector=cover?'input[type=file][accept*="image"]:not([multiple])':'input[type=file][multiple]';
 let target=page.locator(selector);
 if(!cover&&await target.count()===1)await target.setInputFiles(files,{timeout:5000});
 else {
  if(cover){
   const picker=await visible(page.getByText(/^(选择封面|设置封面|选择图片作为封面|拖拽或选择封面)$/));
   if(picker){await picker.hover();if(!await visible(page.getByText(/^(本地上传|从本地选择)$/)))await picker.click({timeout:3000})}
  }
  const button=await visible(page.getByText(cover?/^(本地上传|从本地选择|上传封面)$/ : /^(本地上传|上传图片|点击上传|添加图片|从本地选择)$/));
  if(button){
   const [chooser]=await Promise.all([page.waitForEvent('filechooser',{timeout:5500}),button.click({timeout:4000})]);
   need(files.length===1||chooser.isMultiple(),'此控件不支持多图，请手动选择贴图编辑器');
   await chooser.setFiles(files)
  }else if(await target.count()===1)await target.setInputFiles(files);
  else throw Error('没有唯一的图片上传控件，请检查编辑器类型，或从本地作品目录选图')
 }
 if(cover){
  for(const label of [/^下一步$/,/^(完成|确定)$/]){
   const b=await poll(()=>visible(page.locator('[role=dialog],.weui-desktop-dialog').getByText(label)),2200);
   if(b)await b.click({timeout:4500})
  }
 }
}
async function paste(l,html){
 await l.evaluate((e,html)=>{
 e.focus();const r=document.createRange();r.selectNodeContents(e);r.collapse(false);const sel=e.ownerDocument.getSelection();sel.removeAllRanges();sel.addRange(r);
 const dt=new DataTransfer();dt.setData('text/html',html);
 const tmp=document.createElement('div');tmp.innerHTML=html;dt.setData('text/plain',tmp.innerText||tmp.textContent);
 if(e.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true})))e.ownerDocument.execCommand('insertHTML',false,html)
 },html)
}
async function article(page,j,files){
 const body=await visible(page.locator('#js_editor .ProseMirror[contenteditable=true],#ueditor_0 [contenteditable=true],.ProseMirror[contenteditable=true],#js_editor[contenteditable=true]'))||await visible(page.frameLocator('#ueditor_0').locator('body[contenteditable=true]'));
 need(body,'请打开空白文章编辑器');need(!await textOf(body)&&!await body.locator('img').count(),'已有正文，停止以免覆盖');
 const expected=j.html.match(/data-index="\d+"/g)||[];
 const targetText=await page.evaluate(html=>{const t=document.createElement('template');t.innerHTML=html;return t.content.textContent.replace(/\s/g,'')},j.html);
 const html=j.html.replace(/data-index="(\d+)"/g,(_,i)=>{
 const f=files[+i];need(f,'正文配图缺失');return 'src="data:image/'+(f.endsWith('.png')?'png':'jpeg')+';base64,'+fs.readFileSync(f).toString('base64')+'"'
 });
 await paste(body,html);
 need(await poll(async()=>await body.evaluate((e,n)=>{const a=[...e.querySelectorAll('img')];return a.length===n&&a.every(i=>/^https:\/\/([\w-]+\.)*(qpic\.cn|qlogo\.cn|weixin\.qq\.com)\//.test(i.getAttribute('data-src')||i.src))},expected.length),expected.length?30000:2000),'微信未确认全部正文图片入库。请在专用窗口核对图片，未点击保存');
 need(await body.evaluate(e=>e.textContent.replace(/\s/g,''))===targetText,'正文回读不一致，请人工核对');
 await localFiles(page,[files[j.cover]],true);
 need(await poll(()=>visible(page.locator('#js_cover img[src^="https"],.js_cover img[src^="https"],.appmsg_edit_cover img[src^="https"],.appmsg_edit_cover [style*="background-image"][style*="https"]')),15000),'未确认消息封面已上传，请在微信窗口核对')
}
async function execute(page,j,files,beforeSave){
 need(allowed(page),'仅允许微信公众平台');await page.bringToFront();page.setDefaultTimeout(6500);
 const title=await visible(page.locator(TITLE));need(title&&!await textOf(title),'标题非空或未识别，请打开全新编辑页');
 const ack=/^(已保存|保存成功|已保存至草稿箱|保存草稿成功|已保存到草稿箱|保存为草稿成功)$/;
 const countImages=()=>page.locator('.js_pic_list img,.js_image_list img,.weui-desktop-img-picker__item img,.weui-desktop-img-picker__item [style*="background-image"],.picture_list img,.pic_list img,.image-list img,.images-list img,.js_img_list img,.js_image_item img,.pic_item img,.image-item img').evaluateAll(items=>items.filter(el=>el.getBoundingClientRect().width>0&&/^https:\/\//.test(el.src||el.style.backgroundImage.replace(/^url\(["']?/,''))).length);
 if(j.kind==='note'){
 const caption=await visible(page.locator('textarea[placeholder*="描述"],textarea[placeholder*="正文"],textarea[placeholder*="想说"],#js_content,textarea#content,[contenteditable=true][data-placeholder*="描述"]'));
 need(caption&&!await textOf(caption)&&!(await countImages()),'需要空白原生贴图编辑器，已有内容或页面不匹配');
 await localFiles(page,j.order.map(i=>files[i]));
 need(await poll(async()=>await countImages()===j.order.length,30000),'微信未确认全部图片上传，请在专用窗口核对，未点击保存');
 if(j.caption)await fill(caption,j.caption)
 }else await article(page,j,files);
 await fill(title,j.title);
 need(allowed(page),'页面已切换');const save=await visible(page.getByText(SAVE));need(save,'未找到保存草稿按钮');
 need(!await visible(page.getByText(/^(上传中|正在上传|上传失败|图片上传失败)$/)),'图片上传未完成');
 need(!await visible(page.getByText(ack)),'页面已有保存提示，请先查看草稿箱，避免重复');
 await beforeSave();
 await save.click({timeout:5000});
 const success=await poll(async()=>allowed(page)&&await visible(page.getByText(ack)),10000);
 need(success&&await textOf(title)===j.title,'未确认保存结果，请先检查微信草稿箱，禁止直接重复提交');
 return '微信页面已回显保存成功，标题一致'
}
async function upload(profile,j,files,save){
 const ctx=await open(profile);const pg=await editor(ctx,j.kind);
 return execute(pg,j,files,save)
}
module.exports={upload,open,execute,close:async()=>{if(context)await context.close()}};
