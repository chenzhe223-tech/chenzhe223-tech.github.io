# WorkBuddy / Antigravity 通用接入指令
将本目录作为本地可用 Skill 导入工具支持的技能目录，或在当前工作流第一步明确读取 SKILL.md；具体安装位置以该工具实际版本为准。本包不代表已修改工具内部发布器。

**WorkBuddy：** 不读取 Markdown 重新生成图文，不使用自动清洗 style 的富文本转换流程。先跑 check，再按清单逐项上传，记录真实回执；运行 prepare 取得唯一 draft_request.json，直接使用其中 articles 写草稿。返回实际草稿 ID、接口回读以及真实微信预览截图；运行 verify。底色剥离时禁止改白底后继续。

**Antigravity：** 禁止扫描首张图片作为封面。只允许 images/00_封面.jpg 的真实上传 media_id 写入 thumb_media_id。固定刊头只上传正文素材，且保持原图。在工具具备执行脚本及微信草稿接口时调用 PublishGuard；没有相应能力就停在已验证本地包。两者均不得自动发表，也不能把 API 成功码替代视觉验收。
