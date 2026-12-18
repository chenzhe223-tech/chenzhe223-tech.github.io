---
name: inkora-publishguard
description: Preserve INKORA WeChat article layout, asset roles, and draft-only approval during material generation and publishing via WorkBuddy, Antigravity, or other agents. Run for every complete article package and WeChat draft handoff.
version: 1.0.0
---
# INKORA PublishGuard · By DAVYLAB

## 任务契约
本 Skill 是文章全量生产与微信公众号草稿上传的发布保真门禁，不是另一套排版编辑器。适用于 INKORA 静态/六款动态杂志主题；不强制改变纯策划、财经贴图任务。作者只授权生成稿件时，严禁上传；只有作者明确批准该篇稿件及草稿上传，才允许将其写入草稿箱。永远不调用正式发表/群发操作。

## 1. 生产者：固定素材角色及版式
- 唯一消息封面：`images/00_封面.jpg`，JPEG，900×383，角色 `message_cover`。只用于消息卡片，禁止以首图、比例、文件排序自动猜封面。不得使用正文刊头/Logo/hero/动态帧作封面。
- 每篇使用一个已核对的刊头。按 [现行索引](https://github.com/chenzhe223-tech/davylab-brand-system/blob/main/BRAND-CURRENT.json) 选择方案，清单写入字符串 brandPlan 和 brandVersion。A（AI 学习、实验与开发）用 3.0、images/brand/A-masthead.png、2048×302。B（财经、新闻、人文、旅行）用 4.1、images/brand/B-masthead.png、2048×512。必须校验对应原始 PNG 的 SHA-256，作为根 section 第一个 img，仅出现一次。若品牌源变更，先更新受信任的离线校验清单，再交付。
- 正文主视觉角色 `hero_inline`（可选，使用独立正文图），正文其他图片 `body_image`，动态帧 `motion_frame`。动态封面是内封而不是消息封面；每种素材明确定义路径、角色、真实尺寸和 SHA-256。封面文件不能重复用作正文首图；不得用内容相同的文件冒充独立角色。生成者检查真实视觉内容（文件名/尺寸/哈希不能证明语义正确）。
- `05_公众号内联同步版.html` 是唯一动态或静态主发布源；如已有 `06_公众号静态备用版.html`，仅经作者同意才允许选择备用版，且完整正文、刊头、底色与角色约束保持一致。禁止从 Markdown、02 浏览器预览或 `body.innerText` 二次拼装。
- 全文单一根 `<section style="width:100%;max-width:100%;margin:0;padding:0;box-sizing:border-box;background-color:#F1F3F5;">`，实际颜色按已选主题替换。根容器满占微信原生可用宽度；不增加额外白色外卡片、margin、max-width 像素限宽、负边距或 viewport 越界技巧。微信客户端默认留白不能由本文保证消除。
- 刊头、主视觉、动态内封直接占满根版心；图片 display:block; width:100%; height:auto。普通文字每条阅读轴仅一层水平内边距，默认14px，可在12–16px内按主题选择并在清单固定。直接子文字 section 同时声明已选纸面背景色；局部强调使用显式内联背景，可有边线及垂直留白，不再叠加水平 padding。段落 margin 左右为0。禁止原20/50px规则继续叠加。
- 背景色必须在根 section 及承担文字的直接子 section 内联 `background-color` 明确声明，不依赖 body、class、外链CSS、JS、全局 style。配图按角色位置嵌入，不由上传器重建结构。
- 保留原有事实核查、真实图片、动态/静态备份及 ZIP。新增 `publish_manifest.json`；字段见 `references/manifest.example.json`，示例只描述结构，所有哈希、尺寸、文件列表必须从实际产物取得。`_sync_payload.json.contentHtml` 与05逐字符一致，保留旧 schema、draft、requiresAuthorApproval=true、wechatDraftVerified=false、published=false，另加 `publishManifest: "publish_manifest.json"`。禁止伪造上传或回执。

## 2. 发布者：两阶段角色门禁
1. 解压到私有目录，读取本 SKILL.md 和真实清单。执行 `python scripts/publishguard.py check <文章包目录>`。任何失败即 BLOCKED，修复原生产包而不是猜测替换。若无法执行脚本，应完成等价真实检查并如实标记未通过自动门禁，不得声称已验证。
2. 获得作者对具体稿件与上传草稿的明确批准。调用实际微信素材上传接口：只从 `message_cover` 路径获取该封面对应的真实 media_id；其余正文素材用适用于正文的真实微信 CDN URL。不可将刊头上传返回的 media_id 绑定封面，不可重用旧文章封面 media_id。记录 `upload_receipt.json`（结构见 references/receipt.example.json），每个路径记录角色、原文件 SHA-256 和真实返回值。不要存储 token、AppSecret 或账号密码。
3. 执行 `python scripts/publishguard.py prepare <文章包目录> --receipt <实际回执.json> --approval-ref <作者明确批准记录标识> --output <私有输出目录>`。脚本产生 `draft_request.json`，只替换图片引用（img/src、SVG href/xlink:href、CSS url），保持其他内容与样式原样；消息封面 thumb_media_id 只能取上述封面回执。该文件是准备好的请求，尚未调用 API。禁止把示例回执当真，也不得把命令参数当作批准本身。
4. 使用发布工具读取 draft_request.json 中 articles，调用草稿新增/更新操作（更新须明确稿件身份并有授权），不要重新解析 Markdown/剥离 section/改写 style。禁止正式发表或群发。工具如只能以纯文本或编辑器重新组装，则停止并返回 INCOMPLETE，不另走白底降级路径。

## 3. 发布后双重回读
- 从实际微信草稿接口回读同一篇草稿，确认标识对应；保留原响应于私有目录，映射为 `readback.json`：`draftId`、`contentHtml`、`thumbMediaId`。执行 `python scripts/publishguard.py verify <准备输出目录> --readback <实际回读.json> --expected-draft-id <实际上传返回的草稿ID>`。比对完整元素结构、文本、属性、所有内联样式与素材引用（仅容许属性顺序和格式等非语义差异）。禁止用发送请求冒充回读。若不同即 INCOMPLETE，定位差异并修复；不擅自发表。
- 再在真实微信手机草稿预览中检查：消息卡片封面为独立文章主题图；固定刊头只位于正文首屏；连续纸面及局部底色仍在；正文不二次收窄、无溢出；所有图片有效；动态实际播放和静态可读。截屏留证，注明设备、微信版本和预览时间。API 回读一致不等于微信客户端视觉通过。
- 本地浏览器测试320/375/390/430px：根版心≥98%原生可用容器、每条正文轴单层12–16px水平内边距、无溢出；与真实微信预览分别记录。无法访问真实草稿标注待验，不声称最终视觉已通过。

## 4. 状态与错误处理
`PACKAGE_PASS`=本地包结构通过，未上传；`REQUEST_READY`=已准备请求，未上传；`READBACK_PASS`=输入的草稿回读结构一致，真实来源仍需工具记录证明；`BLOCKED`=缺素材/清单/授权或本地检查失败；`INCOMPLETE`=真实上传或回读/视觉验收不足。只有实际调用证据加回读加手机预览全部通过，才能说已成功进入草稿且显示验收通过。仍需作者手动发表。旧的本地三文件草稿包仅供编辑，不作为可上传素材包。
