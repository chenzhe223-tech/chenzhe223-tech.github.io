"use strict";
const assert=require("node:assert/strict");
const {createServer}=require("node:http");
const {readFileSync,statSync}=require("node:fs");
const {resolve,extname,sep}=require("node:path");
const {chromium}=require(process.env.PLAYWRIGHT_PATH||"playwright");
const engine=require("../ai-production-prompt.js");
const preset=require("../presets/urban-atlas.json");
const root=resolve(__dirname,"../..");
const contentTypes={".html":"text/html;charset=utf-8",".css":"text/css;charset=utf-8",".js":"text/javascript;charset=utf-8",".json":"application/json",".svg":"image/svg+xml"};
const server=createServer((req,res)=>{
 try{
  let path=resolve(root,"."+new URL(req.url,"http://local").pathname);
  if(!path.startsWith(root+sep))throw Error();
  if(statSync(path).isDirectory())path=resolve(path,"index.html");
  const value=readFileSync(path);res.writeHead(200,{"content-type":contentTypes[extname(path)]||"application/octet-stream"});res.end(value);
 }catch{res.writeHead(404);res.end()}
});
async function png(download){
 assert.match(download.suggestedFilename(),/^DAVYLAB-城市图鉴-.+\.png$/);
 const bytes=readFileSync(await download.path());
 assert.equal(bytes.subarray(1,4).toString(),"PNG");
 assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[1080,1440]);
 return bytes;
}
(async()=>{
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});
 try{
  for(const width of [375,1280]){
   const page=await browser.newPage({viewport:{width,height:850},acceptDownloads:true});
   const errors=[];
   page.on("pageerror",e=>errors.push(e.message));
   await page.route("**/*",r=>r.request().url().startsWith("http://127.0.0.1:")?r.continue():r.abort());
   await page.goto("http://127.0.0.1:"+server.address().port+"/topic-studio/");
   const nav=page.locator('button[data-go="visual"]:visible, button[data-section="visual"]:visible, button[data-inkora-section="visual"]:visible').first();
   await nav.click();
   const title="一条老街，读懂城市更新";
   await page.locator("#vdTheme").fill(title);
   await page.locator("#vdRuleMatch").click();
   assert.equal(await page.locator("#vdPreset").inputValue(),"urban-atlas");
   await page.locator("#vdUrbanVariant").selectOption("street_dialogue");
   const choices=await page.locator("#vdUrbanVariant option").allTextContents();
   assert.deepEqual(choices,preset.variants.map(x=>x.name));
   assert.match(await page.locator("#vdComposition").inputValue(),/斜向街道/);
   assert.match(await page.evaluate(()=>window.DAVYLABVisualDirection.spec()),/古今街区[\s\S]*1080×1440/);
   await page.locator("#vdSave").click();
   const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem("davylab-visual-direction-v1")));
   assert.equal(stored.posterVariant,"street_dialogue");
   assert.equal(stored.assetStatus,"not_generated");
   const handoff=engine.build({title,visualPlan:stored},{mode:"production",platform:"chatgpt"}).text;
   assert.match(handoff,/构图：古今街区/);assert.match(handoff,/独立贴图海报.*1080×1440/);assert.match(handoff,/900×383/);
   await page.reload();await nav.click();
   assert.equal(await page.locator("#vdTheme").inputValue(),title);
   assert.equal(await page.locator("#vdUrbanVariant").inputValue(),"street_dialogue");
   assert.equal(await page.locator("#urbanPosterDownload").isDisabled(),true);
   const b64=await page.evaluate(()=>{
    const c=document.createElement("canvas");c.width=950;c.height=1230;
    const x=c.getContext("2d");x.fillStyle="#345979";x.fillRect(0,0,950,1230);
    x.fillStyle="#cb783b";x.fillRect(160,425,395,440);
    return c.toDataURL("image/png").split(",")[1];
   });
   await page.locator("#urbanPosterImage").setInputFiles({name:"art-fixture.png",mimeType:"image/png",buffer:Buffer.from(b64,"base64")});
   await page.waitForFunction(()=>!document.getElementById("urbanPosterDownload").disabled);
   const dl=()=>Promise.all([page.waitForEvent("download"),page.locator("#urbanPosterDownload").click()]).then(([d])=>png(d));
   const street=await dl();
   const color=()=>page.locator("#urbanPosterCanvas").evaluate(c=>Array.from(c.getContext("2d").getImageData(2,2,1,1).data));
   assert.deepEqual((await color()).slice(0,3),[25,57,81]);
   await page.locator("#vdUrbanVariant").selectOption("skyline");
   assert.deepEqual((await color()).slice(0,3),[182,211,220]);
   const skyline=await dl();assert.notDeepEqual(skyline,street);
   await page.locator("#urbanPosterTitle").fill("测试长标题".repeat(22));
   assert.equal(await page.locator("#urbanPosterDownload").isDisabled(),true);
   assert.match(await page.locator("#urbanPosterStatus").textContent(),/请缩短标题/);
   await page.locator("#urbanPosterTitle").clear();await page.locator("#vdPreset").selectOption("minimal");
   assert.equal(await page.locator("#vdUrbanPoster").isVisible(),false);
   assert.equal(await page.locator("#vdUrbanVariantField").isVisible(),false);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   assert.deepEqual(errors,[]);
   await page.close();
   console.log("PASS "+width+"px · recommendation, both layouts, persistence, actual PNGs, overflow guard and legacy style");
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
