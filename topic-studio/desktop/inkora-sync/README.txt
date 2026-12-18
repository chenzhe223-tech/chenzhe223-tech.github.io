INKORA Sync 1.0 · Windows x64 · By DAVYLAB

一、解压整个 ZIP 到本机任意目录，双击 Start.cmd。已内置 Node.js。需要已安装 Edge 或 Chrome。运行中请保留最小化窗口。关闭工作台网页后仍可通过系统托盘双击打开，或访问 http://127.0.0.1:17659/ 。点“退出助手”退出。
二、点击“登录公众号”。这是助手专用浏览器窗口，第一次需要扫码，以后复用该专用窗口登录。请核对账号。不要把登录资料目录 .state 分享给任何人。
三、从 INKORA 复制制作指令。ChatGPT 完成后，点击一次成品 ZIP 的下载按钮。默认扫描 %USERPROFILE%\Downloads 中 INKORA-note- 和 INKORA-article- 开头的 ZIP，复制到 D:\DAVYLAB_Sync\Inbox。也可直接保存到 Inbox。非默认下载目录可在启动前设置环境变量 INKORA_DOWNLOADS。没有 D 盘时，可在解压后的 PowerShell 里运行 $env:INKORA_ROOT="$HOME\DAVYLAB_Sync" 然后下一行执行 .\node.exe server.cjs 。
四、单击作品，核对预览、数量和标题，必要时改配文、调序或补原标。首图已有标识选“保留原图”。点击“上传到微信草稿箱”，确认本篇。不会点击发表。文章和贴图都需在微信后台最终预览后人工发布。助手不调用模型，不依赖云盘，文件仅在明确操作后交给微信。
五、实机适配为测试版。微信后台版本、权限、验证码或控件变化均可能导致中止。若入口定位失败，可在专用窗口先手动打开对应的空白文章或贴图编辑页后重试。部分文章编辑器不接受内嵌图片，或会改变样式。若已填写部分内容，请先检查微信是否自动保存，再从“作品目录”补齐。保存回显和标题通过才自动归档，不等于已发布或通过手机预览。未确认保存的请先查草稿箱再解除锁定。

支持 ZIP、PNG、JPG、HTML、MD、TXT。无清单的多张散图按相同前缀分组，例如 旅行-01.png、旅行-02.png、旅行.txt（首行标题、余下配文），一组放齐后再操作。文章推荐保留原始内联 HTML、独立封面和本地正文图片相对路径。常规 ZIP 建议根目录 inkora.json，例子如下
{"type":"note","title":"我的作品","caption":"配文","brandPlan":"B","brandApplied":false,"images":["01.png","02.png"]}
{"type":"article","title":"文章","html":"article.html","cover":"cover.jpg"}
单组总量 180MB 以内，单图不超过 1600 万像素。动态、外部链接图片和脚本不直接上传，优先提供静态成品。视频不在本工具范围内。

Inbox 保留原始文件。Ready、Failed、Uploaded 保存处理结果。相同文件不重复接收。换机时不要公开目录。退出后可随时移走原始文件。软件不包含 API 密钥。程序未做 Windows 代码签名。
