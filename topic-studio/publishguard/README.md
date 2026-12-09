# INKORA PublishGuard v1.0 · By DAVYLAB

适用于完整文章素材包，供 WorkBuddy / Antigravity / 其他 AI 工具读取 SKILL.md。仅准备及核验草稿，不调用微信 API，不自动发表。

1. 解压本 Skill，按工具支持的方式导入（或在工作流首步读取 SKILL.md）。安装 Python 3.10+ 和 Pillow（`python -m pip install -r requirements.txt`）。
2. 重新生成完整文章素材包，要求 `publish_manifest.json` 及原有 05、_sync_payload.json 等完整交付。老的本地交接三件套不是可上传包。
3. 按 SKILL.md 的 check → 作者批准 → 实际素材上传及回执 → prepare → 实际草稿上传 → verify → 手机预览顺序执行。prepare 只生成请求，verify 只核对输入的回读；不得自行伪造回执。
4. 本地专项：`python tests/test_publishguard.py`。测试使用合成图片/内容/回执及真正固定品牌 PNG，不涉及个人草稿。可选 Chromium 版心测试需要 playwright 和系统 Chromium；模拟外边距不是微信真实测量。

脚本采取保守拒绝策略，微信服务器进行等价 HTML 规范化时也可能被拦截；须确认差异后修复，不应关闭门禁。媒体上传工具必须实际支持按原 HTML 传入草稿，无法保留样式就停止。客户端视觉验收和封面图的语义正确性须看真实结果，不由文件名或哈希代替。
