INKORA Sync 2.1 · Windows x64 · By DAVYLAB

一、解压整个 ZIP 到本机任意目录，双击 Start.cmd。已内置 Node.js。需要已安装 Edge 或 Chrome。运行中请保留最小化窗口。关闭工作台网页后仍可通过系统托盘双击打开，或访问 http://127.0.0.1:17659/ 。点“退出助手”退出。
二、点击“登录公众号”。这是助手专用浏览器窗口，第一次需要扫码，以后复用该专用窗口登录。请核对账号。不要把登录资料目录 .state 分享给任何人。
三、从 INKORA 复制制作指令。所选 AI 平台完成后，点击一次成品 ZIP 的下载按钮。默认扫描 %USERPROFILE%\Downloads 中 INKORA-note- 和 INKORA-article- 开头的 ZIP，复制到 D:\DAVYLAB_Sync\Inbox。也可直接保存到 Inbox。非默认下载目录可在启动前设置环境变量 INKORA_DOWNLOADS。没有 D 盘时，可在解压后的 PowerShell 里运行 $env:INKORA_ROOT="$HOME\DAVYLAB_Sync" 然后下一行执行 .\node.exe server.cjs 。
四、单击作品，核对预览、数量和标题，必要时改配文、调序或补原标。首图已有标识选“保留原图”。点击“上传到微信草稿箱”，确认本篇。不会点击发表。文章和贴图都需在微信后台最终预览后人工发布。助手不调用模型，不依赖云盘，文件仅在明确操作后交给微信。
五、实机适配为测试版。微信后台版本、权限、验证码或控件变化均可能导致中止。若入口定位失败，可在专用窗口先手动打开对应的空白文章或贴图编辑页后重试。部分文章编辑器不接受内嵌图片，或会改变样式。若已填写部分内容，请先检查微信是否自动保存，再从“作品目录”补齐。保存回显和标题通过才自动归档，不等于已发布或通过手机预览。未确认保存的请先查草稿箱再解除锁定。

升级时先在旧工作台退出助手，解压新版到新目录，双击 Start.cmd。数据目录保持不变。不要同时运行两个版本。
新版自动收件接受完整的公众号 ZIP，或 Inbox 下一级带 inkora.json 且明确标记 final 的成品目录；一个 ZIP/目录一件作品。文件稳定后才入列，仅收取清单声明的文件，其他目录不递归。ZIP 与目录同一成品复用既有去重及版本保护。文章及贴图发布标题均不得超过 20 个字符。文章需同目录下的 inkora.json、publish_manifest.json、_sync_payload.json、内联 HTML、独立封面及清单内真实图片。动态版另需静态备用版。贴图 inkora.json 示例
{"target":"wechat_oa","deliveryStatus":"final","type":"note","topicId":"topic-123","revision":1,"collection":"旅行","issue":"7","title":"山里的早晨","caption":"日出前的十分钟","count":2,"images":["01.png","02.png"]}
同一选题、同一期改稿时递增 revision。同版本内容冲突需在待识别中选用。历史版本可切换，已有保存记录的作品锁定。final 只表示制作完成。无成品标识的散图在 Inbox 以同名前缀加序号和同名 TXT 配文分组，仅可手动核对。文件全部放齐再确认。旧版未绑定记录只读，需按新规范补齐成品包后导入。扫描诊断列出未通过校验的包。请保留原件。单包 180MB 以内，单图最多 1600 万像素。请人工核对画面语义、页序和目标账号。
旧版记录自动重新分类，不删除原内容。首次读取旧记录时将 job.json 备份到 .state\before-v2\原状态\作品ID。需要回退时退出新版后使用原程序。仅在未上传、没有不确定保存状态且未移动的旧记录上，可用同 ID 备份恢复原 job.json。请保留 Uploaded 和所有核对记录，避免重复上传。
程序未做 Windows 代码签名。By DAVYLAB


统一交接（WorkBuddy / Antigravity / ChatGPT 等）：从助手目录运行 node preflight.cjs "D:\DAVYLAB_Sync\Inbox\作品目录或ZIP"（打包版可用 node.exe）。该命令仅在本地校验，返回 ready_for_review、作品类型、顺序与指纹；不代表已存草稿，更不代表已发布。随后由同一 Sync 工作台扫描，作者核对后一键保存草稿。禁止 WorkBuddy 另行上传同一作品，禁止重写已通过的 HTML、图像或文案。
