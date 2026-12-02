// Start a static server from the repository root before running this check.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
(async()=>{
 const base=process.env.INKORA_TEST_URL || 'http://127.0.0.1:8766/topic-studio/';
 const executablePath=process.env.CHROMIUM_PATH;
 const b=await chromium.launch({executablePath,headless:true,args:['--no-sandbox']});
 try {
 for(const width of [375,320,1280]){
  const p=await b.newPage({viewport:{width,height:850},deviceScaleFactor:1,isMobile:width<500,hasTouch:width<500});
  await p.goto(base,{waitUntil:'domcontentloaded'});
  if(width<500){
   const nav=await p.locator('#mobileBottomNav').evaluate(el=>({box:el.getBoundingClientRect().toJSON(),buttons:Array.from(el.querySelectorAll(':scope > button')).map(x=>x.getBoundingClientRect().toJSON())}));
   assert.equal(nav.buttons.length,6);
   assert.equal(new Set(nav.buttons.map(x=>Math.round(x.y))).size,1,'all navigation buttons must be in one row');
   assert.ok(nav.buttons.every(x=>x.bottom<=nav.box.bottom),'more button must fit in the bar');
   await p.locator('#mobileMoreToggle').click(); await p.locator('[data-go="research"]').click(); }
  else await p.locator('.nav[data-section="research"]').click();
  const lab=p.locator('#inkoraResearchLab');
  await lab.waitFor();
  const grid=async()=>p.evaluate(()=>({w:innerWidth,doc:document.documentElement.scrollWidth,lab:document.querySelector('#inkoraResearchLab').clientWidth,scroll:document.querySelector('#inkoraResearchLab').scrollWidth}));
  console.log(width,'initial',await grid());
  const prompt=lab.locator('details').first(), summary=prompt.locator('summary'), box=lab.locator('#rlPrompt');
  assert.equal(await prompt.getAttribute('open'),null);
  await lab.locator('#rlExample').click();
  await lab.locator('#rlSave').click();
  await lab.locator('#rlPlatform').selectOption('deepseek');
  await summary.click();
  await box.waitFor();
  assert.match(await box.inputValue(),/DeepSeek/i);
  const align=await summary.evaluate(s=>Math.abs(s.getBoundingClientRect().left-document.querySelector('#rlPrompt').getBoundingClientRect().left));
  const result={...await grid(),align,hit:await summary.evaluate(s=>s.getBoundingClientRect().height),saveHeight:(await lab.locator('#rlSave').boundingBox()).height,saveBg:await lab.locator('#rlSave').evaluate(e=>getComputedStyle(e).backgroundColor),secondaryBg:await lab.locator('#rlRewrite').evaluate(e=>getComputedStyle(e).backgroundColor)};
  result.theme=await p.locator('html').getAttribute('data-inkora-theme');
  console.log(width,'expanded',result);
  if(width<500&&result.theme==='inkora') assert.equal(result.saveBg,'rgb(36, 35, 32)');
  await summary.click(); assert.equal(await prompt.getAttribute('open'),null);
  await lab.locator('#rlImport').fill('这是一段用于本地测试的研究材料。核心问题是技术如何普及，待验证的是组织变化如何影响技术的实际应用。');
  await lab.locator('#rlImportPlan').click();
  await lab.locator('#rlChapters details').first().waitFor();
  await lab.locator('#rlChapters details summary').first().click();
  assert.equal(await lab.locator('#rlApply').isEnabled(),true);
  const after=await grid(); console.log(width,'imported',after);
  assert.ok(result.doc<=result.w&&result.scroll<=result.lab, 'expanded content must not overflow');
  assert.ok(after.doc<=after.w&&after.scroll<=after.lab, 'imported content must not overflow');
  assert.ok(result.align<=1,'summary and text area must share the left edge');
  if(width<500){ assert.ok(result.hit>=44,'collapse control must have a 44 px hit area'); assert.ok(result.saveHeight>=44,'primary button must have a 44 px hit area');}
  assert.notEqual(result.saveBg,result.secondaryBg,'primary action must visibly differ from secondary');
  await p.close();
 }
 } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
