from playwright.sync_api import sync_playwright
import pathlib,urllib.parse,os
os.chdir(pathlib.Path(__file__).resolve().parents[1])
pw=sync_playwright().start()
try:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'))
 p=b.new_page()
 p.set_default_timeout(8000)
 p.on('console',lambda m:print(m.text[:150],m.location) if 'token' in m.text else None)
 p.on('dialog',lambda d:(print(d.message),d.accept()))
 p.on('pageerror',lambda e:print('ERR',e,e.stack[:240]))
 def serve(r):
  path=urllib.parse.urlparse(r.request.url).path.removeprefix('/topic-studio/') or 'index.html'
  if r.request.url.startswith('http://127.0.0.1:8080/topic-studio/') and pathlib.Path(path).is_file():r.fulfill(path=path,content_type=('application/javascript; charset=utf-8' if path.endswith('.js') else None))
  else:r.abort()
 p.route('**/*',serve)
 p.goto('http://127.0.0.1:8080/topic-studio/')
 p.wait_for_timeout(400)
 E=p.evaluate
 print(E('[typeof InkFlow,allPublishedArticles().length,document.querySelectorAll("#publishedColumnFilter option").length]'))
 E('changeSection("library")')
 C=lambda i:p.locator('#'+i).first.click()
 F=lambda i,v:p.fill('#'+i,v)
 p.context.grant_permissions(['clipboard-read','clipboard-write'])
 for w in [1366,390]:
  p.set_viewport_size({'width':w,'height':844})
  C('newTop');F('topicTitle','测试制作');p.select_option('#topicColumn',label='认识大师系列')
  p.select_option('#noteForm','gemini')
  assert E('$("notePool").value')=='gemini'
  C('ifStart')
  for key,marker in [('gemini','视觉参照'),('antigravity','dist'),('claude','Artifact'),('workbuddy','本地办公'),('deepseek','证据和不确定项'),('other','本次会话'),('chatgpt','图像创建工具')]:
   if key!='gemini':
    p.select_option('#noteQuick',key);assert '请点击复制' in E('$("ifCopied").textContent')
    C('ifCopyAll')
   p.wait_for_function('$("ifCopied").textContent.startsWith("已复制")')
   a=E('navigator.clipboard.readText()')
   assert marker in a and '总数 12 张' in a and 'B · V4.1' in a and 'inkora.json' in a and 'INKORA-note-' in a and a==p.input_value('#ifFull'),key
   assert ('DAVYLAB_Sync' in a)==(key in ['workbuddy','antigravity'])
   assert E('$("ifOverview").scrollWidth<=$("ifOverview").clientWidth+1')
   assert E('$("notePool").value')==key
   if key!='chatgpt':assert 'ChatGPT' not in a+E('$("ifCopied").innerText')
  p.select_option('#notePool','workbuddy')
  C('topicList [data-a=prompt]');p.wait_for_function('$("ifCopied").textContent.includes("WorkBuddy")')
  p.reload();p.wait_for_timeout(350);E('changeSection("library")')
  assert E('$("notePool").value')=='workbuddy'
  C('newTop');p.select_option('#topicFormat','文章');assert not p.is_visible('#noteForm')
  C('cancelDialog')
  print('PASS',w)
finally:
 pw.stop()
