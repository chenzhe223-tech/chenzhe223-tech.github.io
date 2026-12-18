const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");

const root = path.resolve(__dirname, "..");
const screenshotDir = path.join(__dirname, "test-results");
fs.mkdirSync(screenshotDir, { recursive: true });
const mime = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml" };

async function main() {
  const htmlPath = path.join(root, "topic-studio", "index.html");
  const html = fs.readFileSync(htmlPath, "utf8");
  const inline = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(inline, "inline application script exists");
  new Function(inline[1]);
  assert.ok(html.includes('id="ideaInput"'), "AI idea input exists");
  assert.ok(html.includes('id="directionResults"'), "direction result region exists");
  assert.ok(html.includes('id="importNianbox"'), "NianBox import entry exists");
  assert.ok(html.includes("NIANBOX_TOKEN_KEY"), "NianBox session token is session-scoped");
  assert.ok(html.includes('id="section-growth"'), "audience Growth Lab section exists");
  assert.ok(html.includes('id="section-research"'), "niche research section exists");
  assert.ok(html.includes('id="researchGenerate"'), "niche research prompt generator exists");
  assert.ok(html.includes('id="benchmarkForm"'), "benchmark account form exists");
  assert.ok(html.includes('id="seriesParse"'), "series topic parser exists");

  assert.ok(html.includes('id="viralExperimentForm"'), "viral experiment form exists");
  assert.ok(html.includes('id="posterTaskForm"'), "daily poster task form exists");
  assert.ok(html.includes('id="growthMetricForm"'), "growth metric form exists");
  assert.ok(html.includes('data-metric-edit="'), "growth metrics support editing existing records");
  assert.ok(html.includes('id="importGrowthFile"'), "growth data import control exists");
  assert.ok(html.includes('id="exportGrowthCsv"'), "growth metrics CSV export exists");
  assert.ok(html.includes('id="exportGrowthReview"'), "weekly review export exists");
  assert.ok(html.includes('id="growthTrendChart"'), "subscriber trend chart container exists");
  assert.ok(!/AIza[0-9A-Za-z_-]{30,}|sk-[A-Za-z0-9]{20,}/.test(html), "no obvious provider API key is embedded");
  const archivePath = path.join(root, "topic-studio", "data", "published-articles.json");
  assert.ok(fs.existsSync(archivePath), "published content archive JSON exists");
  const archiveJson = JSON.parse(fs.readFileSync(archivePath, "utf8"));
  assert.ok(Array.isArray(archiveJson.articles), "published archive uses articles array schema");

  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
    const target = path.resolve(root, "." + pathname);
    if (!target.startsWith(root) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      res.writeHead(404); res.end("Not found"); return;
    }
    res.writeHead(200, { "content-type": mime[path.extname(target)] || "application/octet-stream", "cache-control": "no-store" });
    fs.createReadStream(target).pipe(res);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const browser = await chromium.launch({ headless: true });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    page.on("pageerror", error => errors.push(error.message));
    page.on("response", response => { if (response.status() === 404) errors.push("HTTP 404 @ " + response.url()); });
    page.on("console", message => { if (message.type() === "error" && !/status of 429/i.test(message.text())) errors.push(message.text() + " @ " + (message.location()?.url || "unknown")); });
    // Synthetic picker uses actual browser private filesystem, not the user's computer.
    await page.addInitScript(()=>{window.showDirectoryPicker=async()=>{const root=await navigator.storage.getDirectory();return root.getDirectoryHandle("QA-My-Drive",{create:true})}});
    await page.goto(`http://127.0.0.1:${address.port}/topic-studio/index.html`, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: /选题发现，先找到值得写的/ }).waitFor();
    assert.equal(await page.title(), "INKORA · 墨界 · AI 创作平台");
    assert.equal(await page.locator("html").getAttribute("data-inkora-theme"),"inkora");
    assert.equal(await page.locator("body").evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(249, 249, 247)","paper-first workspace");
    assert.equal(await page.locator("#appNavigation .brand b").textContent(),"INKORA");
    assert.equal(await page.locator("#appNavigation .inkora-parent-brand").textContent(),"DAVYLAB");
    assert.equal(await page.locator(".topbar .crumb-parent-brand").textContent(),"DAVYLAB");
    assert.ok(await page.locator(".topbar .crumb-parent-brand").isVisible(),"parent brand visible on desktop");
    await page.screenshot({path:path.join(screenshotDir,"inkora-editorial-brand-desktop.png"),fullPage:false});
    await page.setViewportSize({width:390,height:844});
    assert.ok(await page.locator(".topbar .crumb-parent-brand").isVisible(),"parent brand visible on mobile");
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=3),"mobile co-brand does not overflow");
    await page.screenshot({path:path.join(screenshotDir,"inkora-editorial-brand-mobile.png"),fullPage:false});
    await page.setViewportSize({width:1440,height:1000});
    assert.ok(await page.locator(".inkora-masthead").evaluate(el=>getComputedStyle(el,"::after").backgroundImage.includes("inkora-paper-brush.svg")));


    // V3 command palette and five-stage navigation use real sections.
    await page.keyboard.press("Control+k");
    await page.locator("#inkoraCommandDialog[open]").waitFor();
    await page.locator("#inkoraCommandQuery").fill("装帧编译");
    await page.locator("#inkoraCommandResults button").first().click();
    await page.locator("#section-article-theme.active").waitFor();
    assert.equal(await page.locator(".inkora-step[aria-current=step]").getAttribute("data-inkora-section"),"article-theme");
    // Article theme: real editor, three new and six compatible presets.
    await page.locator('#appNavigation [data-section="article-theme"]').click();
    await page.locator("#section-article-theme.active").waitFor();
    assert.equal(await page.locator("#atPresets .at-preset").count(),3,"three v3 publication layouts");
    assert.equal(await page.locator("#atLegacyPresets .at-preset").count(),6,"six compatible layouts preserved");
    await page.locator("#atLegacyPresets").locator("..").evaluate(el=>el.open=true);
    await page.locator("#atTitle").fill("排版验收文章");
    await page.locator("#atBody").fill("## 科学小标题\n\n第一段 **加粗文字**\n\n> 引用测试\n\n第二段完整内容");
    await page.locator('[data-theme="science"]').click();
    assert.equal(await page.locator('[data-theme="science"]').getAttribute("aria-pressed"),"true");
    await page.locator("#atBgHex").fill("#F4F7FA");
    await page.locator("#atAccentHex").fill("#245AC4");
    await page.locator("#atSpecificBlocks summary").click();
    await page.locator("#atBlock").selectOption({index:1});
    await page.locator("#atLocalHex").fill("#EAF1F8");
    await page.locator("#atApplyLocal").click();
    assert.equal(await page.locator("#atPreview > section").evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(244, 247, 250)");
    assert.equal(await page.locator("#atPreview p").filter({hasText:"第一段"}).evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(234, 241, 248)");
    assert.equal(await page.locator("#atPreview strong").textContent(),"加粗文字");
    await page.locator("#atCheck").click();
    assert.ok((await page.locator("#atChecks").innerText()).includes("对比度"),"compatibility preflight exists");
    await page.context().grantPermissions(["clipboard-read","clipboard-write"],{origin:new URL(page.url()).origin});
    await page.locator("#atCopy").click();
    await page.waitForFunction(()=>document.getElementById("atNotice").textContent.includes("富文本已复制"));
    const rich=await page.evaluate(async()=>{const items=await navigator.clipboard.read();const item=items.find(i=>i.types.includes("text/html"));return item?(await item.getType("text/html")).text():""});
    assert.ok(rich.includes("加粗文字")&&rich.includes("background-color"),"actual clipboard includes HTML and inline style");
    const articleDownloadPromise=page.waitForEvent("download");
    await page.locator("#atExport").click();
    const articleDownload=await articleDownloadPromise;
    assert.ok(articleDownload.suggestedFilename().endsWith(".html"));
    const exportedArticle=fs.readFileSync(await articleDownload.path(),"utf8");
    assert.ok(exportedArticle.includes("<!doctype html>")&&exportedArticle.includes("第二段完整内容")&&exportedArticle.includes("#EAF1F8"),"downloaded HTML is complete");
    await page.screenshot({path:path.join(screenshotDir,"topic-studio-article-theme-desktop.png"),fullPage:false});
    await page.setViewportSize({width:390,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=3),"article theme mobile has no horizontal overflow");
    assert.ok(await page.locator(".at-device").evaluate(el=>el.getBoundingClientRect().width<=390),"mobile preview fits viewport");
    await page.screenshot({path:path.join(screenshotDir,"topic-studio-article-theme-mobile.png"),fullPage:false});
    await page.locator("#mobileMoreToggle").click();
    await page.locator('#mobileMorePanel [data-go="article-theme"]').click();
    await page.locator("#section-article-theme.active").waitFor();
    await page.setViewportSize({width:1440,height:1000});
    await page.reload({waitUntil:"domcontentloaded"});
    await page.locator('#appNavigation [data-section="article-theme"]').click();
    assert.equal(await page.locator("#atTitle").inputValue(),"排版验收文章","article draft persists locally");
    assert.equal(await page.locator("#atBgHex").inputValue(),"#F4F7FA","custom color persists");
    page.once("dialog",d=>d.accept());
    await page.locator("#atClear").click();
    assert.equal(await page.locator("#atBody").inputValue(),"","article draft clears without touching topic pool");
    await page.locator('#appNavigation [data-section="discover"]').click();

    // Editorial research: prompt generation, benchmark local persistence, series parsing and topic-pool integration.
    await page.locator('[data-section="research"]').evaluate(el => el.click());
    await page.locator("#section-research.active").waitFor();

    // Research lab uses synthetic AI output, never claims a live research result.
    const rlSnapshot=await page.evaluate(()=>({topics:JSON.stringify(topics),briefs:localStorage.getItem("davylab-topic-research-briefs-v1")}));
    await page.locator("#rlExample").click();
    await page.locator("#rlSave").click();
    assert.ok((await page.locator("#rlPrompt").inputValue()).includes("第一次工业革命"));
    const labFixture={schema:"inkora.research.v1",seriesTitle:"QA 技术革命",thesis:"待验证论点",sources:[{title:"合成测试来源",url:"https://example.org/research-qa",note:"仅用于测试"}],chapters:Array.from({length:6},(_,i)=>({title:"QA 课题篇章 "+(i+1),question:"测试问题",argument:"待验证解释",outline:["背景","证据","启示"],evidenceNeeds:["原始资料"],sourceUrls:["https://example.org/research-qa"],bridge:"承接前篇",newValue:"独立价值 "+(i+1),avoid:"避免重复",visuals:["时间轴"]}))};
    await page.locator("#rlImport").fill(JSON.stringify(labFixture));
    for(const [platform,label,link] of [["gemini","Gemini","https://gemini.google.com/"],["claude","Claude","https://claude.ai/"],["deepseek","DeepSeek","https://chat.deepseek.com/"],["chatgpt","ChatGPT","https://chatgpt.com/"]]){
      await page.locator("#rlPlatform").selectOption(platform);
      assert.ok((await page.locator("#rlPrompt").inputValue()).includes("【目标 AI 平台】"+label));
      assert.equal(await page.locator("#rlOpenPlatform").getAttribute("href"),link);
      assert.equal(await page.locator("#rlImport").inputValue(),JSON.stringify(labFixture));
    }
    await page.locator("#rlPlatform").selectOption("other");
    assert.equal(await page.locator("#rlOpenPlatform").isVisible(),false);
    await page.locator("#rlPlatform").selectOption("deepseek");
    assert.equal(await page.evaluate(()=>localStorage.getItem("inkora-research-platform-v1")),"deepseek");

    await page.locator("#rlImportPlan").click();
    assert.equal(await page.locator("#rlChapters .rl-chapter-body").count(),6);
    assert.equal(await page.getByText("查看 AI 原始研究结果",{exact:true}).count(),1);
    assert.equal(await page.locator("#rlReview").isChecked(),false);
    assert.equal(await page.evaluate(()=>topics.filter(t=>t.researchPlan?.seriesTitle==="QA 技术革命").length),0,"preview cannot write drafts");
    assert.equal(await page.locator("#rlApply").isDisabled(),false,"the explicit apply button is the confirmation");
    await page.locator("#rlApply").click();
    await page.locator("#section-library.active").waitFor();
    assert.equal(await page.evaluate(()=>topics.filter(t=>t.researchPlan?.seriesTitle==="QA 技术革命").length),6);
    assert.ok(await page.evaluate(()=>{const t=topics.find(t=>t.researchPlan?.seriesTitle==="QA 技术革命");return DAVYLABProductionPrompt.build(t,{mode:"production"}).text.includes("https://example.org/research-qa")}));
    await page.evaluate(s=>{topics=JSON.parse(s.topics);saveTopics();if(s.briefs===null)localStorage.removeItem("davylab-topic-research-briefs-v1");else localStorage.setItem("davylab-topic-research-briefs-v1",s.briefs);window.INKORAResearchLabUI.refresh()},rlSnapshot);
    await page.locator('[data-section="research"]').evaluate(el=>el.click());
    await page.locator("#rlLegacy").evaluate(el=>el.open=true);
    await page.locator("#researchNiche").fill("普通人用 AI 做产品");
    await page.locator("#researchAudience").fill("不会编程的普通人");
    await page.locator("#researchGenerate").click();
    assert.ok((await page.locator("#researchPrompt").inputValue()).includes("普通人用 AI 做产品"), "research prompt includes the requested niche");
    await page.locator("#benchmarkName").fill("测试对标账号");
    await page.locator("#benchmarkUrl").fill("https://example.com");
    await page.locator("#benchmarkNiche").fill("AI 实用教程");
    await page.locator("#benchmarkPattern").fill("步骤图解");
    await page.locator("#benchmarkForm button[type=submit]").click();
    assert.equal(await page.locator("#benchmarkList .growth-item").count(), 1, "benchmark account is saved and rendered");
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("davylab-topic-research-v1")||"[]").length), 1, "benchmark record persists locally");
    await page.locator("#seriesTheme").fill("每天一个 AI 实用技巧");
    await page.locator("#seriesGenerate").click();
    assert.ok((await page.locator("#seriesPrompt").inputValue()).includes("每天一个 AI 实用技巧"), "series prompt includes the topic theme");
    await page.locator("#seriesPaste").fill("01｜AI 如何整理会议记录｜自动提取行动项\n02｜AI 如何把灵感变成任务｜建立简单工作流");
    await page.locator("#seriesParse").click();
    assert.equal(await page.locator("#seriesPreview .growth-item").count(), 2, "series parser previews two distinct ideas");
    await page.locator("#seriesBatchAdd").click();
    await page.locator('[data-section="library"]').evaluate(el => el.click());
    await page.locator("#section-library.active").waitFor();
    assert.equal(await page.locator("#topicList .topiccard").count(), 2, "series ideas are integrated into the existing topic pool");

    // Each selected topic has its own article draft; source notes are never silently promoted to article text.
    const topicRecords=await page.evaluate(()=>topics.map(t=>({id:String(t.id),title:t.title,source:t.angle||t.summary||""})));
    const originalTopicStore=await page.evaluate(()=>localStorage.getItem("davylab-topic-studio-v1"));
    await page.locator('#topicList [data-flow-more]').first().click();
    await page.locator('#topicList button[data-a="article-theme"]').first().click();
    await page.locator("#section-article-theme.active").waitFor();
    assert.equal(await page.locator("#atTopic").inputValue(),topicRecords[0].id);
    assert.equal(await page.locator("#atTitle").inputValue(),topicRecords[0].title);
    assert.equal(await page.locator("#atBody").inputValue(),"","source notes are not a finished article");
    assert.equal(await page.locator("#atTopic option").count(),3,"both topics are selectable");
    await page.locator("#atBody").fill("第一篇独立排版正文");
    await page.locator("#atBgHex").fill("#EAF1F8");
    await page.locator("#atTopic").selectOption(topicRecords[1].id);
    assert.equal(await page.locator("#atTitle").inputValue(),topicRecords[1].title);
    assert.equal(await page.locator("#atBody").inputValue(),"","second article starts independently");
    if(topicRecords[1].source){
      await page.locator("#atTopicNotes summary").click();
      await page.locator("#atImportSource").click();
      assert.equal(await page.locator("#atBody").inputValue(),topicRecords[1].source);
    }
    await page.locator("#atBody").fill("第二篇独立排版正文");
    await page.locator("#atTopic").selectOption(topicRecords[0].id);
    assert.equal(await page.locator("#atBody").inputValue(),"第一篇独立排版正文");
    assert.equal(await page.locator("#atBgHex").inputValue(),"#EAF1F8");
    await page.locator("#atTopic").selectOption("");
    assert.equal(await page.locator("#atBody").inputValue(),"","free draft remains separate");
    assert.equal(await page.evaluate(()=>localStorage.getItem("davylab-topic-studio-v1")),originalTopicStore,"layout never mutates source topics or approval state");
    // Save an article layout before production and verify actual external AI prompts.
    await page.locator("#atTopic").selectOption(topicRecords[0].id);
    await page.locator("#atLegacyPresets").locator("..").evaluate(el=>el.open=true);
    await page.locator('[data-theme="literature"]').click();
    await page.locator("#atBgHex").fill("#FAFAF9");
    await page.locator("#atRole").selectOption("intro");
    await page.locator("#atRoleHex").fill("#EAF1F8");
    await page.locator("#atApplyRole").click();
    await page.locator("#atExtra").fill("正文采用杂志留白，不要大面积色块");
    await page.locator("#atSavePlan").click();
    assert.ok((await page.locator("#atPlanStatus").innerText()).includes("已保存"));
    const planCheck=await page.evaluate(id=>{const t=topics.find(x=>String(x.id)===id);return {plan:t.articleLayoutPlan,title:t.title,source:t.angle||t.summary||""}},topicRecords[0].id);
    assert.equal(planCheck.plan.theme,"literature");
    assert.equal(planCheck.plan.roles.intro,"#EAF1F8");
    assert.equal(planCheck.title,topicRecords[0].title);
    assert.equal(planCheck.source,topicRecords[0].source);
    await page.locator("#atGeneratePlan").click();
    await page.locator("#section-library.active").waitFor();
    assert.equal(await page.locator("#promptMode").inputValue(),"production");
    const layoutPrompt=await page.locator("#promptBox").inputValue();
    assert.ok(layoutPrompt.includes("已保存的文章主题与排版方案")&&layoutPrompt.includes("文学杂志")&&layoutPrompt.includes("全文背景色：#FAFAF9")&&layoutPrompt.includes("开头导语：#EAF1F8")&&layoutPrompt.includes("正文采用杂志留白")&&layoutPrompt.includes("ZIP 真正存在"),"full production prompt inherits saved layout and keeps delivery contract");
    await page.locator("#promptMode").selectOption("planning");
    assert.ok((await page.locator("#promptBox").inputValue()).includes("已保存的文章主题与排版方案"),"planning inherits layout requirements");
    await page.locator("#promptMode").selectOption("production");
    await page.locator('[data-section="article-theme"]').click();
    await page.locator("#atTopic").selectOption(topicRecords[1].id);
    assert.ok(!(await page.locator("#atPlanStatus").innerText()).includes("已保存 ·"),"second topic has independent layout configuration");
    await page.locator("#atTopic").selectOption("");
    await page.evaluate(id=>{const t=topics.find(x=>String(x.id)===id);delete t.articleLayoutPlan;saveTopics()},topicRecords[0].id);
    await page.locator('[data-section="library"]').click();
    await page.evaluate(()=>{promptTopicId="";activePromptKey="";promptDrafts.clear();promptSourceVersions.clear();document.getElementById("promptBox").value="";updatePromptStatus(false)});

    await page.locator('[data-section="library"]').click();
    await page.locator("#section-library.active").waitFor();

    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("davylab-topic-studio-v1")||"[]").length), 2, "series ideas persist in the existing topic store");

    // A three-article synthetic fixture exercises the real browser continuity workflow.
    const ctFixture=await page.evaluate(()=>{
      const series=topics.slice().sort((a,b)=>a.continuity.order-b.continuity.order);
      return {first:String(series[0].id),second:String(series[1].id),seriesId:series[0].continuity.seriesId};
    });
    await page.locator('[data-section="continuity"]').click();
    await page.locator("#ctTopic").selectOption(ctFixture.second);
    assert.equal(await page.locator("#ctMode").inputValue(),"series","batch import preserves series relation");
    await page.locator("#ctMemoryTarget").selectOption("t:"+ctFixture.first);
    await page.locator("#ctMemoryState").selectOption("final");
    await page.locator("#ctBody").fill("测试前文：工具调用已经解释，尚未讨论执行错误恢复。");
    await page.locator("#ctMemoryPanel details summary").click();
    await page.locator("#ctMem_covered").fill("工具调用原理");
    await page.locator("#ctMem_questions").fill("如何恢复执行错误？");
    await page.locator("#ctMemorySave").click();
    await page.locator("#ctNew").fill("解释错误恢复机制，不重复工具调用原理");
    await page.locator("#ctGenerate").click();
    await page.locator("#section-library.active").waitFor();
    const ctPrompt=await page.locator("#promptBox").inputValue();

    // Local mode is default; actual browser filesystem bytes must match the prompt.
    assert.equal(await page.locator("#driveSettings").getAttribute("open"),null);
    await page.locator("#driveLocalSync").click();
    await page.waitForFunction(()=>document.getElementById("driveLocalStatus").textContent.includes("本地保存并回读成功"));
    assert.ok((await page.locator("#driveLocalStatus").innerText()).includes("云端上传状态待"));
    const localDriveText=await page.evaluate(async()=>{const path=document.getElementById("driveLocalPath").textContent.split(" / ");let dir=await navigator.storage.getDirectory();for(const name of path.slice(0,-1))dir=await dir.getDirectoryHandle(name);return (await (await dir.getFileHandle(path.at(-1))).getFile()).text()});
    assert.equal(localDriveText,ctPrompt,"local directory contains exact full instruction");
    await page.locator("#driveLocalForget").click();
    await page.locator("#driveSettings summary").click();
    // Backup API configuration gate does not send any data.
    await page.locator("#driveSyncPrompt").click();
    assert.ok((await page.locator("#driveSyncStatus").innerText()).includes("客户端 ID"),"missing configuration blocks transfer");
    assert.equal(await page.locator("#driveSettings").getAttribute("open"),"");
    assert.equal(await page.locator("#driveSyncLink").isVisible(),false,"no unverified Drive link");
    const driveDownloadPromise=page.waitForEvent("download");
    await page.locator("#downloadPromptMarkdown").click();
    const driveDownload=await driveDownloadPromise;
    assert.ok(driveDownload.suggestedFilename().endsWith(".md"));
    assert.equal(fs.readFileSync(await driveDownload.path(),"utf8"),ctPrompt,"Markdown preserves full current instruction");
    await page.locator("#driveSettings summary").click();

    assert.ok(ctPrompt.includes("连续创作上下文")&&ctPrompt.includes("测试前文：工具调用已经解释")&&ctPrompt.includes("如何恢复执行错误")&&ctPrompt.includes("连续性 QA")&&ctPrompt.includes("ZIP 真正存在"),"generated production prompt inherits real archived fixture and retains delivery requirements");
    await page.locator("#promptMode").selectOption("planning");
    assert.ok((await page.locator("#promptBox").inputValue()).includes("连续创作上下文"));
    await page.locator("#promptMode").selectOption("production");
    await page.evaluate(f=>{
      topics.push({id:"qa_continuity_third",title:"第三篇：质量评价",angle:"评价恢复质量",format:"文章",status:"inbox",continuity:{version:1,mode:"series",seriesId:f.seriesId,seriesName:topics.find(t=>String(t.id)===f.first).continuity.seriesName,order:3,refs:["t:"+f.first],newValue:"评价恢复质量"}});
      saveTopics();
    },ctFixture);
    await page.locator('[data-section="continuity"]').click();
    await page.locator("#ctTopic").selectOption("qa_continuity_third");
    const third=await page.evaluate(()=>window.DAVYLABContinuity.context(topics.find(t=>t.id==="qa_continuity_third")));
    assert.equal(third.items.length,2,"third article resolves predecessor and auxiliary article");
    assert.ok(third.items[0].body.includes("测试前文"),"explicit primary reference is first");
    assert.equal(third.items[1].evidence,"仅有摘要/选题资料，未取得原文","unarchived predecessor is not represented as full text");
    await page.setViewportSize({width:390,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=3),"continuity workspace mobile does not overflow");
    await page.screenshot({path:path.join(screenshotDir,"topic-studio-continuity-mobile.png"),fullPage:false});
    await page.setViewportSize({width:1440,height:1000});
    await page.screenshot({path:path.join(screenshotDir,"topic-studio-continuity-desktop.png"),fullPage:false});
    await page.evaluate(f=>{
      topics=topics.filter(t=>t.id!=="qa_continuity_third");delete topics.find(t=>String(t.id)===f.first).continuityMemory;saveTopics();
      promptTopicId="";activePromptKey="";promptDrafts.clear();promptSourceVersions.clear();document.getElementById("promptBox").value="";updatePromptStatus(false);
    },ctFixture);
    await page.locator('[data-section="library"]').click();

    await page.screenshot({ path: path.join(screenshotDir, "topic-studio-research-desktop.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('[data-section="research"]').evaluate(el => el.click());
    await page.locator("#section-research.active").waitFor();
    const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    assert.equal(mobileOverflow, false, "research page has no horizontal overflow on mobile");
    await page.screenshot({ path: path.join(screenshotDir, "topic-studio-research-mobile.png"), fullPage: true });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.locator('[data-section="discover"]').evaluate(el => el.click());
    await page.locator("#section-discover.active").waitFor();

    // Visual DNA: theme customization, responsive navigation, motion preview/export and persistence.
    await page.locator("#openVisualSettings").click();
    await page.locator("#visualSettingsDialog[open]").waitFor();
    await page.locator('[data-visual-theme="ocean"]').click();
    await page.locator("#visualBgColor").evaluate(el => { el.value = "#e5f0ff"; el.dispatchEvent(new Event("input", { bubbles: true })); });
    await page.locator("#visualDensity").selectOption("compact");
    await page.locator("#visualRadius").selectOption("16");
    await page.locator('[data-visual-tab="layout"]').click();
    assert.equal(await page.locator(".visual-layout-choice .layout-mini").count(), 6, "each layout preset includes a distinct visual wireframe preview");
    for (const preset of ["editorial", "balanced", "vertical", "compact", "bento", "split"]) {
      await page.locator(`button[data-layout-preset="${preset}"]`).click();
      assert.equal(await page.locator("body").evaluate(el => el.dataset.layoutPreset), preset, `layout preset ${preset} applies immediately`);
    }
    await page.locator("#visualContentWidth").selectOption("custom");
    await page.locator("#visualCustomWidth").evaluate(el => { el.value = "1480"; el.dispatchEvent(new Event("input", { bubbles: true })); });
    await page.locator("#visualGap").evaluate(el => { el.value = "22"; el.dispatchEvent(new Event("input", { bubbles: true })); });
    await page.locator("#visualColumns").selectOption("2");
    await page.locator("#visualSidebarWidth").evaluate(el => { el.value = "250"; el.dispatchEvent(new Event("input", { bubbles: true })); });
    for (const mode of ["left", "right", "top", "bottom", "floating", "hidden"]) {
      await page.locator("#visualNavMode").selectOption(mode);
      assert.equal(await page.locator("body").evaluate(el => el.dataset.navigation), mode, `navigation mode ${mode} applies immediately`);
      if (mode === "left" || mode === "right") {
        await page.locator("#visualNavCollapsed").check();
        assert.equal(await page.locator("body").evaluate(el => el.dataset.navCollapsed), "true", "side navigation collapse applies");
        await page.locator("#visualNavCollapsed").uncheck();
      }
    }
    await page.locator("#visualNavMode").selectOption("top");
    assert.equal(await page.locator("body").evaluate(el => el.classList.contains("visual-density-compact")), true, "compact density applies immediately");
    assert.equal(await page.locator("body").evaluate(el => el.dataset.layoutPreset), "split", "selected page layout applies immediately");
    assert.equal(await page.locator("body").evaluate(el => el.classList.contains("visual-nav-top")), true, "top navigation mode applies immediately");
    await page.screenshot({ path: path.join(screenshotDir, "topic-studio-layout-settings.png"), fullPage: false });
    await page.locator("#saveVisualLayout").click();
    await page.locator('[data-visual-tab="motion"]').click();
    await page.locator('[data-motion-effect="stagger"]').click();
    await page.locator("#visualDuration").evaluate(el => { el.value = "1600"; el.dispatchEvent(new Event("input", { bubbles: true })); });
    await page.locator("#previewVisualMotion").click();
    assert.ok((await page.locator("#visualMotionStatus").innerText()).includes("错峰展开"), "selected Motion Lab effect previews in the embedded control panel");
    const motionDownloadPromise = page.waitForEvent("download");
    await page.locator("#exportVisualMotion").click();
    const motionDownload = await motionDownloadPromise;
    const motionConfig = JSON.parse(fs.readFileSync(await motionDownload.path(), "utf8"));
    assert.equal(motionConfig.schema, "davylab.topic-studio.visual-dna/v1", "motion export uses a versioned integration schema");
    assert.equal(motionConfig.motion.effect, "stagger", "motion export preserves selected effect");
    await page.locator("#saveVisualMotion").click();
    await page.locator("#closeVisualSettings").click();
    const visualSaved = await page.evaluate(() => JSON.parse(localStorage.getItem("davylab-topic-visual-dna-v1") || "null"));
    assert.equal(visualSaved.theme, "custom", "manual color edits switch the selected preset into a custom theme");
    assert.equal(visualSaved.colors.bg, "#e5f0ff", "custom background color persists locally");
    assert.equal(visualSaved.motion.effect, "stagger", "motion effect persists locally");
    assert.equal(visualSaved.layout.preset, "split", "selected layout persists locally");
    assert.equal(visualSaved.layout.contentWidth, "custom", "custom content width persists locally");
    assert.equal(visualSaved.layout.gap, 22, "module gap persists locally");
    assert.equal(visualSaved.navigation.mode, "top", "navigation mode persists locally");

    // Recovery controls are outside the modal, so exercise them after closing settings.
    await page.locator("#openVisualSettings").click();
    await page.locator('[data-visual-tab="layout"]').click();
    await page.locator("#visualNavMode").selectOption("floating");
    await page.locator("#saveVisualLayout").click();
    await page.locator("#closeVisualSettings").click();
    await page.locator("#visualNavRecovery").click();
    assert.equal(await page.locator("body").evaluate(el => el.classList.contains("nav-open")), true, "floating navigation opens from its recovery trigger");
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("body").evaluate(el => el.classList.contains("nav-open")), false, "floating navigation closes with Escape");

    await page.locator("#openVisualSettings").click();
    await page.locator('[data-visual-tab="layout"]').click();
    await page.locator("#visualNavMode").selectOption("hidden");
    await page.locator("#saveVisualLayout").click();
    await page.locator("#closeVisualSettings").click();
    await page.locator("#visualNavRecovery").click();
    assert.equal(await page.locator("body").evaluate(el => el.classList.contains("nav-open")), true, "hidden navigation opens from its recovery trigger");
    await page.evaluate(() => document.body.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    assert.equal(await page.locator("body").evaluate(el => el.classList.contains("nav-open")), false, "hidden navigation closes after clicking outside");

    await page.locator("#openVisualSettings").click();
    await page.locator('[data-visual-tab="layout"]').click();
    await page.locator("#visualNavMode").selectOption("top");
    await page.locator("#saveVisualLayout").click();
    await page.locator("#closeVisualSettings").click();
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("#openVisualSettings").waitFor();
    assert.equal(await page.locator("body").evaluate(el => el.classList.contains("visual-density-compact")), true, "density setting restores after reload");
    assert.equal(await page.locator("body").evaluate(el => el.classList.contains("visual-nav-top")), true, "navigation setting restores after reload");
    assert.equal(await page.locator("body").evaluate(el => el.dataset.layoutPreset), "split", "layout preset restores after reload");
    assert.equal(await page.locator("body").evaluate(el => el.dataset.contentWidth), "custom", "content width mode restores after reload");
    await page.locator("#openVisualSettings").click();
    await page.locator('[data-visual-theme="qore"]').click();
    await page.locator('[data-visual-tab="layout"]').click();
    await page.locator("#visualNavMode").selectOption("left");
    await page.locator("#visualNavCollapsed").uncheck();
    await page.locator("button[data-layout-preset=editorial]").click();
    await page.locator("#visualContentWidth").selectOption("full");
    await page.locator("#visualColumns").selectOption("auto");
    await page.locator("#saveVisualLayout").click();
    await page.locator('[data-visual-tab="theme"]').click();
    await page.locator("#visualDensity").selectOption("comfortable");
    await page.locator("#saveVisualSettings").click();
    await page.locator("#closeVisualSettings").click();
    await page.locator("#discoverMaterials").evaluate(el => { el.open = true; });
    await page.locator(".feedcard").first().waitFor({ timeout: 12000 });
    const radarFirstTitle = await page.locator(".feedcard").first().locator("h3").innerText();
    assert.equal(await page.locator("#radarResultCount").count(), 1, "global AI radar includes a visible/total result counter");
    assert.ok((await page.locator("#radarResultCount").textContent()).includes("/"), "global AI radar shows visible/total result counts");
    await page.locator("#radarSearch").fill(radarFirstTitle);
    await page.locator(".feedcard").first().locator("h3").getByText(radarFirstTitle, { exact: true }).waitFor();
    assert.equal(await page.locator(".feedcard").count(), 1, "global AI radar search narrows results to the matching story");
    await page.locator("#radarSearch").fill("");
    await page.locator("#radarSort").selectOption("source");
    await page.locator("#radarSort").selectOption("fresh");
    const radarBeforeTheme = await page.locator(".feedcard").count();
    await page.locator("#radarTheme").selectOption("models");
    assert.ok(/^显示 \d+ \/ \d+ 条$/.test(await page.locator("#radarResultCount").innerText()), "theme clustering keeps visible/total result count in sync");
    assert.ok((await page.locator(".feedcard").count()) <= radarBeforeTheme, "topic clustering filters the current radar without inventing new items");
    await page.locator("#radarTheme").selectOption("all");

    // Desktop visual regression: the feed card has a dedicated visual, content and action column.
    const desktopCard = await page.locator(".feedcard").first().evaluate(card => {
      const style = getComputedStyle(card);
      const cover = card.querySelector(".feed-media").getBoundingClientRect();
      const body = card.children[1].getBoundingClientRect();
      const actions = card.querySelector(".feedactions").getBoundingClientRect();
      const box = card.getBoundingClientRect();
      return {
        columns: style.gridTemplateColumns.trim().split(/\s+/).length,
        coverX: Math.round(cover.x), bodyX: Math.round(body.x), actionsX: Math.round(actions.x),
        actionsRight: Math.round(actions.right), cardRight: Math.round(box.right),
        minCardHeight: Math.round(box.height)
      };
    });
    assert.equal(desktopCard.columns, 3, `desktop topic card must have three aligned columns: ${JSON.stringify(desktopCard)}`);
    const imageCheck = await page.locator(".feedcard").first().evaluate(card => {
      const img = card.querySelector(".feed-media img");
      const b = card.querySelector(".feed-media").getBoundingClientRect();
      return { exists: !!img, src: img?.getAttribute("src") || "", alt: img?.getAttribute("alt") || "", fallback: img?.getAttribute("data-fallback") || "", width: Math.round(b.width), height: Math.round(b.height) };
    });
    assert.ok(imageCheck.exists, "news card must show an image element instead of a plain color square");
    assert.match(imageCheck.src, /^https:\/\//, `thumbnail must use a public HTTPS image: ${JSON.stringify(imageCheck)}`);
    assert.ok(imageCheck.alt.length > 0, "thumbnail alt text should identify the related story");
    assert.match(imageCheck.fallback, /^https:\/\//, "each thumbnail should have an HTTPS fallback");
    assert.ok(imageCheck.width >= 120 && imageCheck.height >= 75, `desktop thumbnail should be editorial landscape size: ${JSON.stringify(imageCheck)}`);
    const cardsImages = await page.locator(".feedcard .feed-media img").count();
    const cardsCount = await page.locator(".feedcard").count();
    assert.equal(cardsImages, cardsCount, "every visible source/topic card has its own thumbnail");
    await page.locator(".feedcard").first().locator(".feed-media img").evaluate(img => { img.dispatchEvent(new Event("error")); });
    await page.waitForFunction(() => {
      const img = document.querySelector(".feedcard .feed-media img");
      return img && img.dataset.fallbackUsed === "1";
    }, null, { timeout: 7000 });
    assert.ok(await page.locator(".feedcard").first().locator(".feed-media").evaluate(el => el.classList.contains("is-thematic")), "failed source image should switch to the thematic fallback");

    assert.ok(desktopCard.coverX < desktopCard.bodyX && desktopCard.bodyX < desktopCard.actionsX, `desktop card order is wrong: ${JSON.stringify(desktopCard)}`);
    assert.ok(desktopCard.actionsRight <= desktopCard.cardRight + 2, `desktop actions overflow the card: ${JSON.stringify(desktopCard)}`);
    await page.screenshot({ path: path.join(screenshotDir, "topic-studio-desktop.png"), fullPage: false });
    await page.locator(".feedcard").first().screenshot({ path: path.join(screenshotDir, "topic-studio-feed-card.png") });

    for (const width of [1440, 1024, 390, 360]) {
      await page.setViewportSize({ width, height: 850 });
      await page.waitForTimeout(80);
      const sizes = await page.evaluate(() => ({ viewport: innerWidth, doc: document.documentElement.scrollWidth }));
      assert.ok(sizes.doc <= sizes.viewport + 1, `no horizontal overflow at ${width}px: ${JSON.stringify(sizes)}`);
      if (width === 390) {
        const mobileCard = await page.locator(".feedcard").first().evaluate(card => {
          const style = getComputedStyle(card);
          const actions = card.querySelector(".feedactions").getBoundingClientRect();
          const body = card.children[1].getBoundingClientRect();
          const cover = card.querySelector(".feed-media").getBoundingClientRect();
          const box = card.getBoundingClientRect();
          return {
            columns: style.gridTemplateColumns.trim().split(/\s+/).length,
            actionsLeft: Math.round(actions.left), actionsRight: Math.round(actions.right),
            bodyBottom: Math.round(body.bottom), actionsTop: Math.round(actions.top), imageWidth: Math.round(cover.width), imageHeight: Math.round(cover.height),
            cardLeft: Math.round(box.left), cardRight: Math.round(box.right)
          };
        });
        assert.equal(mobileCard.columns, 2, `mobile card should use two columns: ${JSON.stringify(mobileCard)}`);
        assert.ok(mobileCard.imageWidth >= 75 && mobileCard.imageHeight >= 55, `mobile card image should remain visible: ${JSON.stringify(mobileCard)}`);
        assert.ok(mobileCard.actionsLeft >= mobileCard.cardLeft && mobileCard.actionsRight <= mobileCard.cardRight + 2, `mobile actions overflow: ${JSON.stringify(mobileCard)}`);
        assert.ok(mobileCard.actionsTop >= mobileCard.bodyBottom - 2, `mobile actions should follow the content: ${JSON.stringify(mobileCard)}`);
        await page.screenshot({ path: path.join(screenshotDir, "topic-studio-mobile.png"), fullPage: false });
      }
    }

    // Responsive navigation smoke: each navigation mode must fit a narrow phone viewport.
    await page.setViewportSize({ width: 390, height: 850 });
    for (const mode of ["right", "top", "bottom", "floating", "hidden", "left"]) {
      await page.locator("#mobileMoreToggle").click();
      await page.locator("#mobileVisualSettings").click();
      await page.locator('[data-visual-tab="layout"]').click();
      await page.locator("#visualNavMode").selectOption(mode);
      await page.locator("#saveVisualLayout").click();
      await page.locator("#closeVisualSettings").click();
      await page.waitForTimeout(60);
      const navViewport = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
      assert.ok(navViewport.document <= navViewport.viewport + 1, `no horizontal overflow for ${mode} navigation on mobile: ${JSON.stringify(navViewport)}`);
      if (mode === "floating" || mode === "hidden") {
        await page.locator("#mobileMoreToggle").click();
        assert.equal(await page.locator("#mobileMoreToggle").getAttribute("aria-expanded"), "true", `${mode} mobile More navigation opens`);
        await page.locator("#mobileMoreToggle").click();
        assert.equal(await page.locator("#mobileMoreToggle").getAttribute("aria-expanded"), "false", `${mode} mobile More navigation closes`);
      }
    }
    await page.locator("#mobileMoreToggle").click();
      await page.locator("#mobileVisualSettings").click();
    await page.locator('[data-visual-tab="layout"]').click();
    await page.locator("#visualNavMode").selectOption("left");
    await page.locator("#saveVisualLayout").click();
    await page.locator("#closeVisualSettings").click();

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.locator("#discoverIdeas").evaluate(el => { el.open = true; });
    await page.locator("#ideaInput").fill("普通人如何用 AI 做出第一个小产品");
    await page.locator("#analyzeIdeas").click();
    await page.locator("#aiState").waitFor();
    await page.waitForTimeout(150);
    assert.match(await page.locator("#aiState").innerText(), /请先点击|登录|连接/, "AI analysis must require an authenticated NianBox session");
    assert.equal(await page.locator(".direction-card").count(), 0, "AI failure/auth-required state must not show fake direction cards");

    await page.getByRole("button", { name: /从念头盒导入/ }).click();
    await page.locator("#nianboxPaste").fill("我想写一篇普通人如何用 AI 做出第一个小产品的文章。\\n\\n重点是从真实经历出发，避免技术术语。");
    await page.locator("#nianboxPreview label").first().waitFor();
    await page.getByRole("button", { name: "导入选中灵感" }).click();
    await page.getByRole("button", { name: "我的选题池" }).click();
    await page.getByText("我想写一篇普通人如何用 AI 做出第一个小产品的文章。", { exact: false }).first().waitFor();
    assert.equal(await page.locator("#topicList .topiccard").count(), 3, "manual NianBox fallback adds one idea to the two existing series topics");

    await page.locator('#topicList button[data-a="prompt"]').first().click();
    assert.ok((await page.locator("#promptBox").inputValue()).includes("事实核查"), "creation prompt includes fact-checking instructions");
    assert.equal(await page.locator("#promptMode").inputValue(),"production","full production is the default mode");
    const fullPrompt=await page.locator("#promptBox").inputValue();
    assert.ok(fullPrompt.includes("实际生图")&&fullPrompt.includes("images/00_封面.jpg")&&fullPrompt.includes("ZIP 真正存在"),"default prompt demands actual generated images and verified ZIP");
    assert.equal(await page.locator("#promptDeliverables").getAttribute("open"),null,"deliverable manifest defaults to collapsed");
    await page.locator("#promptDeliverables summary").click();
    await page.locator("#promptManifestPreview").waitFor({state:"visible"});
    assert.ok((await page.locator("#promptManifestPreview").innerText()).includes("04_事实核查与来源.md"),"deliverable preview lists the source audit");
    await page.locator("#promptDeliverables summary").click();
    await page.locator("#promptPlatform").selectOption("claude");
    assert.ok((await page.locator("#promptBox").inputValue()).includes("【目标执行平台】Claude"),"switching target AI rebuilds prompt");
    await page.locator("#promptMode").selectOption("planning");
    assert.ok((await page.locator("#promptBox").inputValue()).includes("PLAN_ONLY"),"optional planning mode is clearly marked");
    assert.ok(!(await page.locator("#promptBox").inputValue()).includes("【交付目标｜必须实际执行】"),"planning mode does not claim production");
    await page.locator("#promptMode").selectOption("production");
    await page.locator("#promptPlatform").selectOption("chatgpt");
    await page.evaluate(()=>{
      const t=topics.find(x=>x.id===promptTopicId);
      t.title="Vibe Coding 爆火";
      t.visualPlan={version:1,name:"极简产品风",background:"#F6F8FB",primary:"#264769",accent:"#55A7C4",text:"#17212C",composition:"一个产品核心界面为主",avoid:"假截图",reviewStatus:"draft",assetStatus:"not_generated"};
      saveTopics();
      showPrompt(t);
    });
    assert.ok(!(await page.locator("#promptBox").inputValue()).includes("#264769"),"previous prompt is preserved until explicit regeneration");
    await page.locator("#generatePrompt").click();
    const vibePrompt=await page.locator("#promptBox").inputValue();
    assert.ok(vibePrompt.includes("Vibe Coding 爆火")&&vibePrompt.includes("极简产品风")&&vibePrompt.includes("#264769"),"real Vibe Coding test topic inherits saved style");
    assert.ok(vibePrompt.includes("02_公众号排版预览.html")&&vibePrompt.includes("images/03_正文配图.jpg"),"full material package contract survives topic/style switching");
    const topicDataBeforeModeSwitch=await page.evaluate(()=>localStorage.getItem("davylab-topic-studio-v1"));
    assert.equal(await page.locator("#generatePrompt").innerText(),"生成完整生产指令");
    assert.equal(await page.locator("#promptInstructionStatus").innerText(),"指令已生成");
    assert.equal(await page.locator("#promptAssetStatus").innerText(),"素材生产未确认");
    assert.equal(await page.locator("#promptQaStatus").innerText(),"素材验收未通过");
    await page.locator("#promptBox").fill("A 独立手动修订的生产指令");
    await page.locator("#promptMode").selectOption("planning");
    assert.equal(await page.locator("#promptMode").inputValue(),"planning","B mode is selected");
    assert.equal(await page.locator("#generatePrompt").innerText(),"生成策划指令");
    const planningInstruction=await page.locator("#promptBox").inputValue();
    assert.ok(planningInstruction.includes("Vibe Coding 爆火")&&planningInstruction.includes("极简产品风")&&planningInstruction.includes("#264769"),"B includes current saved topic and visual style");
    assert.ok(planningInstruction.includes("文章大纲")&&planningInstruction.includes("编辑建议")&&!planningInstruction.includes("images/00_封面.jpg"),"B produces independent planning contract without real JPG requirements");
    assert.equal(await page.locator("#promptDeliverables").getAttribute("open"),null,"deliverable manifest defaults to collapsed");
    await page.locator("#promptDeliverables summary").click();
    await page.locator("#promptManifestPreview").waitFor({state:"visible"});
    assert.ok((await page.locator("#promptManifestPreview").innerText()).includes("风险提示"),"B switches deliverable preview");
    await page.locator("#promptDeliverables summary").click();
    await page.locator("#promptBox").fill("B 独立手动修订的策划指令");
    await page.locator("#promptMode").selectOption("production");
    assert.equal(await page.locator("#promptBox").inputValue(),"A 独立手动修订的生产指令","A draft survives mode switch");
    await page.locator("#promptMode").selectOption("planning");
    assert.equal(await page.locator("#promptBox").inputValue(),"B 独立手动修订的策划指令","B draft survives mode switch");
    assert.equal(await page.evaluate(()=>localStorage.getItem("davylab-topic-studio-v1")),topicDataBeforeModeSwitch,"mode changes must not modify saved topics");
    await page.locator("#generatePrompt").click();
    const refreshedPlanning=await page.locator("#promptBox").inputValue();
    const promptState=await page.evaluate(()=>({
      id:promptTopicId,
      exists:topics.some(t=>t.id===promptTopicId),
      mode:document.getElementById("promptMode").value,
      buttonType:document.getElementById("generatePrompt").type,
      buttonText:document.getElementById("generatePrompt").textContent,
      cached:promptDrafts.get(activePromptKey),
      expected:window.DAVYLABProductionPrompt.build(topics.find(t=>t.id===promptTopicId),{mode:"planning"}).text.slice(-150)
    }));
    assert.ok(refreshedPlanning.includes("【B｜内容策划模式｜独立交付标准】"),"generate button refreshes B template; diag="+JSON.stringify(promptState)+"; prompt="+refreshedPlanning.slice(-250));
    await page.locator("#promptMode").selectOption("production");
    await page.locator("#generatePrompt").click();
    assert.ok((await page.locator("#promptBox").inputValue()).includes("ZIP 真正存在"),"regeneration retains full P0 production contract");
    assert.equal(await page.locator("#promptAssetStatus").innerText(),"素材生产未确认","generation must not claim external images/ZIP exist");
    assert.equal(await page.locator("#promptQaStatus").innerText(),"素材验收未通过","generation must not claim validated ZIP");
    for(const width of [1440,768,390]){
      await page.setViewportSize({width,height:900});
      const dims=await page.evaluate(()=>({
        viewport:innerWidth,
        overflow:document.documentElement.scrollWidth-innerWidth,
        modeCards:[...document.querySelectorAll("#promptMode, #promptPlatform")].map(el=>({width:el.getBoundingClientRect().width,left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right}))
      }));
      assert.ok(dims.overflow<=2,`dual-mode UI horizontal overflow at ${width}: ${JSON.stringify(dims)}`);
      assert.ok(dims.modeCards.every(x=>x.width>=100 && x.left>=-1 && x.right<=width+2),`production selectors clipped at ${width}: ${JSON.stringify(dims)}`);
    }
    await page.setViewportSize({width:1440,height:900});
    
    // Library and AI production must share a symmetric editorial workspace.
    await page.evaluate(() => {
      for(let i=0;i<6;i++)topics.push({id:"qa_layout_"+i,title:"排版测试选题 "+i,angle:"只用于列表折叠回归",format:"文章",status:"inbox",column:"测试",createdAt:new Date().toISOString()});
      saveTopics();
    });
    assert.equal(await page.locator("#topicList .topiccard").count(),4,"library defaults to four visible cards");
    assert.equal(await page.locator("#libraryExpand").getAttribute("aria-expanded"),"false");
    await page.locator("#libraryExpand").click();
    assert.equal(await page.locator("#topicList .topiccard").count(),9,"expand reveals all nine filtered topics");
    await page.locator("#libraryExpand").click();
    assert.equal(await page.locator("#topicList .topiccard").count(),4,"collapse restores four cards");
    for(const width of [1600,1440,1180,1024,768,390]){
      await page.setViewportSize({width,height:900});
      const layout=await page.evaluate(()=>{
        const library=document.querySelector("#section-library .library-topics-panel").getBoundingClientRect();
        const prompt=document.querySelector("#section-library .library-prompt-panel").getBoundingClientRect();
        const isTwoColumn=matchMedia("(min-width:1081px)").matches;
        return {
          library:{left:library.left,right:library.right,top:library.top,width:library.width},
          prompt:{left:prompt.left,right:prompt.right,top:prompt.top,width:prompt.width},
          two:isTwoColumn,overflow:document.documentElement.scrollWidth-innerWidth,
          navOrder:[...document.querySelectorAll("#appNavigation .nav[data-section]")].map(e=>e.dataset.section),
          mobileOrder:[...document.querySelectorAll("#mobileBottomNav > button[data-go]")].map(e=>e.dataset.go)
        }
      });
      assert.ok(layout.overflow<=3,`no horizontal overflow at ${width}: ${JSON.stringify(layout)}`);
      if(layout.two){
        assert.ok(Math.abs(layout.library.top-layout.prompt.top)<=2,`two panels top aligned ${width}`);
        assert.ok(Math.abs(layout.library.width-layout.prompt.width)<=3,`two panels equal width ${width}`);
        assert.ok(layout.library.right<=layout.prompt.left,`two panels side-by-side ${width}`);
      }else{
        assert.ok(layout.prompt.top>=layout.library.top,`stacked panels remain ordered ${width}`);
      }
      assert.ok(layout.navOrder.indexOf("visual")<layout.navOrder.indexOf("library"),"visual plan before library in sidebar");
      assert.ok(layout.mobileOrder.indexOf("visual")<layout.mobileOrder.indexOf("library"),"visual plan before library in mobile navigation");
    }
    await page.setViewportSize({width:1440,height:900});
    await page.evaluate(()=>{topics=topics.filter(t=>!String(t.id).startsWith("qa_layout_"));saveTopics()});
    assert.equal(await page.locator("#topicList .topiccard").count(),3,"test-only topic records cleaned up");

    // Long source text stays complete, while the default list and prompt remain compact.
    const longSource="这是用于验收折叠交互的完整原文。".repeat(80);
    await page.evaluate(longSource=>{
      topics.unshift({id:"qa_compact_workspace",title:"无封面的超长选题",angle:longSource,format:"文章",status:"inbox",column:"测试",createdAt:new Date().toISOString()});
      saveTopics();
    },longSource);
    const compact=page.locator('#topicList [data-topic-id="qa_compact_workspace"]');
    assert.equal(await compact.locator(".topic-cover").count(),0,"no title-letter cover for topics without real cover");
    assert.equal(await compact.locator(".topic-description").getAttribute("open"),null,"long topic collapsed by default");
    const collapsedHeight=await compact.evaluate(e=>e.getBoundingClientRect().height);
    await compact.locator(".topic-description summary").click();
    assert.equal(await compact.locator(".topic-description p").textContent(),longSource,"expanded original text remains exact");
    assert.ok(await compact.evaluate(e=>e.getBoundingClientRect().height)>collapsedHeight,"expand reveals full source");
    await compact.locator(".topic-description summary").click();
    assert.equal(await compact.locator(".topic-description").getAttribute("open"),null,"source can collapse again");
    assert.equal(await page.locator("#promptDeliverables").getAttribute("open"),null,"manifest initially collapsed");
    const previousPrompt=await page.locator("#promptBox").inputValue();
    await page.locator("#expandPrompt").click();
    assert.equal(await page.locator("#expandPrompt").getAttribute("aria-expanded"),"true");
    assert.equal(await page.locator("#promptBox").inputValue(),previousPrompt,"expansion preserves the entire prompt");
    await page.locator("#expandPrompt").click();
    assert.equal(await page.locator("#expandPrompt").getAttribute("aria-expanded"),"false");
    await page.evaluate(()=>{topics=topics.filter(t=>t.id!=="qa_compact_workspace");saveTopics()});
    assert.equal(await page.locator("#topicList .topiccard").count(),3,"compact layout test data cleaned up");

    // Published content library: shared archive loading, create/preview/local persistence and cleanup.
    await page.locator('button[data-section="published"]').click();
    await page.locator("#publishedCount").waitFor();
    await page.waitForFunction(() => {
      const status = document.querySelector("#publishedSyncStatus");
      return status && !status.innerText.includes("正在读取");
    }, null, { timeout: 7000 });
    assert.ok((await page.locator("#publishedSyncStatus").innerText()).includes("共享档案"), "published page reports shared archive state");
    await page.locator("#addPublished").click();
    await page.locator("#publishedTitle").fill("QA 临时已发表文章");
    await page.locator("#publishedUrl").fill("https://mp.weixin.qq.com/s/davylab-qa-temporary");
    await page.locator("#publishedDate").fill("2026-10-23");
    await page.locator("#publishedSummary").fill("只用于浏览器验收的临时记录。");
    await page.locator("#publishedForm button[type=submit]").click();
    await page.locator("#publishedList").getByText("QA 临时已发表文章", { exact: true }).waitFor({ timeout: 5000 });
    const savedPublished = await page.evaluate(() => {
      const rows = JSON.parse(localStorage.getItem("davylab-published-articles-v1") || "[]");
      return rows.some(a => a.title === "QA 临时已发表文章" && a.url === "https://mp.weixin.qq.com/s/davylab-qa-temporary");
    });
    assert.ok(savedPublished, "published article record is stored locally");
    page.once("dialog", dialog => dialog.accept());
    await page.locator('#publishedList button[data-published-action="remove"]').first().click();


    // Growth Lab: target persistence, viral experiment threshold, poster queue and metrics.
    await page.locator('button[data-section="growth"]').click();
    await page.locator("#section-growth.active").waitFor();
    await page.evaluate(() => {
      const url = "https://mp.weixin.qq.com/s/qa-review-article";
      publishedArticles = publishedArticles.filter(a => a.url !== url);
      publishedArticles.unshift({ id: "qa-review-article", title: "QA 7/30 日复盘文章", url, publishedAt: "2026-09-01", column: "AI 实战手记", format: "文章", summary: "", coverUrl: "", linkedTopicId: "", source: "qa", addedAt: new Date().toISOString(), storageSource: "local" });
      savePublishedArticles();
      renderGrowthReviews();
    });
    await page.locator("#reviewArticle").selectOption("https://mp.weixin.qq.com/s/qa-review-article");
    await page.locator("#reviewCheckpoint").selectOption("7");
    await page.locator("#reviewDate").fill(new Date().toISOString().slice(0, 10));
    await page.locator("#reviewReads").fill("240");
    await page.locator("#reviewShares").fill("18");
    await page.locator("#reviewFollows").fill("6");
    await page.locator("#growthReviewForm button[type=submit]").click();
    let reviewCount = await page.evaluate(() => JSON.parse(localStorage.getItem("davylab-growth-lab-v1") || "{}").reviews?.length || 0);
    assert.equal(reviewCount, 1, "7-day review saves actual metrics");
    await page.locator("#reviewArticle").selectOption("https://mp.weixin.qq.com/s/qa-review-article");
    await page.locator("#reviewCheckpoint").selectOption("30");
    await page.locator("#reviewDate").fill(new Date().toISOString().slice(0, 10));
    await page.locator("#reviewReads").fill("520");
    await page.locator("#reviewShares").fill("31");
    await page.locator("#reviewFollows").fill("12");
    await page.locator("#growthReviewForm button[type=submit]").click();
    reviewCount = await page.evaluate(() => JSON.parse(localStorage.getItem("davylab-growth-lab-v1") || "{}").reviews?.length || 0);
    assert.equal(reviewCount, 2, "30-day review is tracked separately from the 7-day review");
    await page.locator('[data-review-edit="https://mp.weixin.qq.com/s/qa-review-article::7"]').click();
    await page.locator("#reviewReads").fill("250");
    await page.locator("#growthReviewForm button[type=submit]").click();
    reviewCount = await page.evaluate(() => JSON.parse(localStorage.getItem("davylab-growth-lab-v1") || "{}").reviews?.length || 0);
    assert.equal(reviewCount, 2, "editing a review updates the existing checkpoint instead of duplicating it");
    await page.locator("#growthReviewList").getByText("7 日 → 30 日表现变化", { exact: true }).waitFor();
    assert.ok((await page.locator("#growthReviewList").innerText()).includes("阅读变化 +270"), "7/30 review comparison calculates the observed cumulative-read difference");
    assert.ok((await page.locator("#growthReviewSummary").innerText()).includes("1 篇文章已有完整 7/30 日双节点数据"), "review summary counts complete 7/30 comparisons");

    await page.locator("#growthActionPlan .growth-action-item").first().waitFor();
    assert.ok(await page.locator("#growthActionPlan .growth-action-item").count() >= 2, "Growth Lab renders data-driven next actions when initial data is missing");
    assert.ok((await page.locator("#growthActionPlan").innerText()).includes("当前真实订阅人数"), "action plan identifies the missing baseline without inventing values");
    await page.locator('#growthActionPlan [data-growth-focus="growthLatest"]').click();
    assert.equal(await page.evaluate(() => document.activeElement?.id), "growthLatest", "growth action shortcut focuses the relevant input");
    await page.locator("#growthBaseline").fill("120");
    await page.locator("#growthLatest").fill("135");
    await page.locator("#growthStartDate").fill("2026-10-29");
    await page.locator("#growthDeadline").fill("2027-04-29");
    await page.locator("#growthMedianViews").fill("40");
    await page.locator("#saveGrowthTarget").click();
    assert.equal((await page.locator("#growthCurrent").innerText()).trim(), "135", "Growth Lab shows the latest subscriber count");
    assert.equal((await page.locator("#growthRemaining").innerText()).trim(), "365", "Growth Lab calculates remaining subscribers to 500");
    const recentGrowthDate = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    await page.locator("#viralTitle").fill("QA 爆款实验记录");
    await page.locator("#viralType").selectOption("AI 实测");
    await page.locator("#viralStatus").selectOption("published");
    await page.locator("#viralViews").fill("120");
    await page.locator("#viralShares").fill("12");
    await page.locator("#viralFollows").fill("4");
    await page.locator("#viralDate").fill(recentGrowthDate);
    await page.locator("#viralExperimentForm").locator("button[type=submit]").click();
    await page.locator("#viralExperimentList").getByText("QA 爆款实验记录", { exact: true }).waitFor();
    await page.locator("#viralExperimentList").getByText("达到内部爆款候选线", { exact: true }).waitFor();
    await page.locator("#posterTitle").fill("QA 每日新闻贴图任务");
    await page.locator("#posterDate").fill(recentGrowthDate);
    await page.locator("#posterStatus").selectOption("qa_passed");
    await page.locator("#posterTaskForm").locator("button[type=submit]").click();
    await page.locator("#posterTaskList").getByText("QA 每日新闻贴图任务", { exact: true }).waitFor();
    await page.locator("#metricDate").fill(recentGrowthDate);
    await page.locator("#metricFollowers").fill("135");
    await page.locator("#metricArticle").fill("QA 增长数据记录");
    await page.locator("#metricReads").fill("120");
    await page.locator("#metricShares").fill("12");
    await page.locator("#metricNewFollowers").fill("4");
    await page.locator("#growthMetricForm").locator("button[type=submit]").click();
    await page.locator("#growthMetricList").getByText("QA 增长数据记录", { exact: true }).waitFor();
    await page.locator('#growthMetricList button[data-metric-edit]').first().click();
    await page.locator("#metricShares").fill("13");
    await page.locator("#growthMetricForm").locator("button[type=submit]").click();
    const editedMetric = await page.evaluate(() => {
      const x = JSON.parse(localStorage.getItem("davylab-growth-lab-v1") || "null");
      return x && x.metrics.filter(m => m.article === "QA 增长数据记录").length === 1 && x.metrics.find(m => m.article === "QA 增长数据记录").shares === 13;
    });
    assert.ok(editedMetric, "editing a growth metric updates the existing record instead of duplicating it");
    const growthSaved = await page.evaluate(() => {
      const x = JSON.parse(localStorage.getItem("davylab-growth-lab-v1") || "null");
      return !!x && x.target.latest === 135 && x.experiments.some(e => e.title === "QA 爆款实验记录") && x.posters.some(p => p.title === "QA 每日新闻贴图任务") && x.metrics.some(m => m.article === "QA 增长数据记录");
    });
    assert.ok(growthSaved, "Growth Lab target, experiments, poster tasks and metrics persist locally");
    await page.locator("#metricDate").fill("2026-10-28");
    await page.locator("#metricFollowers").fill("131");
    await page.locator("#metricArticle").fill("QA 前一日订阅记录");
    await page.locator("#growthMetricForm").locator("button[type=submit]").click();
    await page.locator("#growthTrendChart svg polyline").waitFor();
    assert.ok(await page.locator("#growthTrendChart svg circle").count() >= 2, "subscriber trend chart plots recorded metric points");

    page.once("dialog", dialog => dialog.accept());
    const importedGrowth = {
      schemaVersion: 1,
      exportedAt: "2026-10-29T00:00:00.000Z",
      data: {
        target: { latest: 140, medianViews: 40 },
        experiments: [{ id: "qa-import-experiment", title: "QA 导入实验", type: "海外信息差", status: "planned", views: null, shares: null, follows: null, date: "2026-10-29", note: "导入测试", createdAt: "2026-10-29T00:00:00.000Z" }],
        posters: [],
        metrics: [{ id: "qa-missing-follower", date: "2026-10-30", followers: null, article: "缺失值不能当成零" }],
        tasks: { 0: true }
      }
    };
    await page.locator("#importGrowthFile").setInputFiles({
      name: "davylab-growth-import.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(importedGrowth))
    });
    await page.locator("#viralExperimentList").getByText("QA 导入实验", { exact: true }).waitFor();
    assert.equal((await page.locator("#growthCurrent").innerText()).trim(), "140", "Growth Lab imports target values");
    assert.equal(await page.locator("#growthTrendChart svg circle").count(), 2, "trend chart excludes imported metrics with missing subscriber values instead of plotting them as zero");
    assert.ok(!(await page.locator("#growthMetricSummary").innerText()).includes("-131"), "growth summary does not calculate missing subscriber values as zero");
    const mergedGrowth = await page.evaluate(() => {
      const x = JSON.parse(localStorage.getItem("davylab-growth-lab-v1") || "null");
      return !!x && x.experiments.some(e => e.title === "QA 爆款实验记录") && x.experiments.some(e => e.title === "QA 导入实验") && x.posters.some(p => p.title === "QA 每日新闻贴图任务") && x.metrics.some(m => m.article === "QA 增长数据记录") && x.tasks[0] === true;
    });
    assert.ok(mergedGrowth, "Growth Lab import merges records and preserves existing data");
    const csvDownloadPromise = page.waitForEvent("download");
    await page.locator("#exportGrowthCsv").click();
    const csvDownload = await csvDownloadPromise;
    const csvPath = await csvDownload.path();
    const csvContent = fs.readFileSync(csvPath, "utf8");
    assert.ok(csvContent.includes("QA 增长数据记录"), "CSV export includes recorded article data");
    assert.ok(csvContent.includes("订阅总人数"), "CSV export includes Chinese column headers");
    const reviewDownloadPromise = page.waitForEvent("download");
    await page.locator("#exportGrowthReview").click();
    const reviewDownload = await reviewDownloadPromise;
    const reviewPath = await reviewDownload.path();
    const reviewContent = fs.readFileSync(reviewPath, "utf8");
    assert.ok(reviewContent.includes("DAVYLAB 公众号增长周复盘"), "weekly review export has a clear title");
    assert.ok(reviewContent.includes("QA 爆款实验记录"), "weekly review includes recorded experiment results");


    assert.deepEqual(errors, [], `browser console/page errors: ${errors.join("; ")}`);

    const worker = await fetch("https://nianbox-cloud.chenzhe223.workers.dev/health");
    assert.equal(worker.status, 200, "NianBox cloud Worker health endpoint responds");
    const health = await worker.json();

    const capabilitiesResponse = await fetch("https://nianbox-cloud.chenzhe223.workers.dev/capabilities");
    assert.equal(capabilitiesResponse.status, 200, "NianBox AI capabilities endpoint responds");
    const capabilities = await capabilitiesResponse.json();
    assert.equal(typeof capabilities.classify, "boolean", "server reports AI configuration status without exposing secrets");
    assert.ok(capabilities.aiModel === "" || typeof capabilities.aiModel === "string", "AI model metadata is safe string metadata");
    const unauthenticated = await fetch("https://nianbox-cloud.chenzhe223.workers.dev/ai/topic-directions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ input: "普通人如何用 AI 做出第一个小产品" }),
    });
    assert.equal(unauthenticated.status, 401, "topic directions API rejects unauthenticated calls");
    console.log(JSON.stringify({ ok: true, browser: "Chromium", viewports: [1440, 1024, 390, 360], fallbackImport: "passed", prompt: "passed", workerHealth: health, aiConfigured: capabilities.classify, aiModel: capabilities.aiModel || null, endpointAuth: unauthenticated.status }, null, 2));
    console.log(JSON.stringify({ ok: true, browser: "Chromium", viewports: [1440, 1024, 390, 360], fallbackImport: "passed", prompt: "passed", workerHealth: health }, null, 2));
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
