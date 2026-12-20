# 研读 · PaperDesk for Zotero

**读完一篇论文，留下一份能回到原文的笔记和组会 PPT。** 在 Zotero 里选段、看图、问模型，把值得留下的内容按页送到 Obsidian 或可编辑的 PowerPoint。

**[打开研究工作台](https://geezer565.github.io/zotero-paperdesk/)**　·　[下载插件 · Zotero 10.0.x](https://github.com/Geezer565/zotero-paperdesk/releases/latest/download/paperdesk.xpi)　·　[研读示例](https://geezer565.github.io/zotero-paperdesk/docs/demo.html)　·　[学术 PPT 编辑器](https://geezer565.github.io/zotero-paperdesk/slides/)

[English](docs/README.en.md) · [配置与常见问题](docs/guide.md) · [隐私与费用](PRIVACY.md) · [版本记录](CHANGELOG.md) · [MIT](LICENSE)

![PaperDesk 浏览器工作台，直接打开论文或新建演示](docs/workspace.png)

## 直接在浏览器里开始

**打开论文 → 保存笔记 → 做成 PPT**。工作台通过 [Mozilla PDF.js](https://github.com/mozilla/pdf.js) 在浏览器中显示选定的 PDF。选中文字即可摘录，也可手写笔记。做成幻灯片后，点击来源可回到这台设备同一浏览器中的原文页。支持搜索、收藏、续读和导出 Markdown。

**新建演示 → 保存草稿 → 存到工作台**。也可以从组会或答辩模板开始。选择本地存储的文稿可以继续编辑、放映和导出 PPTX。更换设备前请下载 JSON 草稿并备份笔记。网页工作台与 Zotero 文库独立，真实模型问答和 Obsidian 写入在插件中使用。

## 在 Zotero 里精读

- **让原文页码跟着研究结论走。** 在 PDF 里选中一句话，追问它对应哪组实验。点页码回到原文。保存成笔记、做成幻灯片后，仍可从来源回到同一篇 PDF。多页来源会列出页码并链接到第一处。
- **一次安装，按需选工具。** 一个 XPI 内置阅读侧栏、笔记写入和离线演示编辑器。日常使用无需 Python、Node.js、后台中转或 Obsidian 插件。做摘录和 PPT 无需 AI 账号。
- **把选择权留给读者。** 可以用已登录的 Codex、自己的 API 或本地模型。提问前选择发送范围，保存前决定哪些回答进入笔记和汇报。更换服务或模型会清空当前对话。

![网页模拟研读，试用选文翻译、读图、记笔记和制作幻灯片](docs/preview.png)

上图为[网页交互演示](https://geezer565.github.io/zotero-paperdesk/docs/demo.html)，使用示例正文和预设回复。演示不会调用模型或写入笔记库。

## 两分钟开始

1. [下载 paperdesk.xpi](https://github.com/Geezer565/zotero-paperdesk/releases/latest/download/paperdesk.xpi)，保留原扩展名。
2. 在 **Zotero 10.0 → 工具 → 插件** 窗口拖入 XPI，确认安装。在主窗口双击一篇 PDF。
3. 划选一段文字，点 **问研读**。也可以点右侧绿色书本图标，在 **模型设置** 中选择服务和模型，点 **应用**。
4. 试着问「这里的基线是什么？哪组实验支持作者的结论？」点 **发送** 或按 Ctrl / ⌘ + Enter。回答下方的页码能回到对应 PDF 页面。
5. 想保留问答，点 **存入笔记**。仅想摘录原文或写自己的想法，直接展开 **Obsidian 笔记**，无需调用模型。

## 从阅读到组会

1. 在几条回答下方点 **加入 PPT**，或在「学术 PPT」中点 **加入选文**。
2. 点 **保存并编辑**，选一个新的 HTML 文件名。浏览器会打开这份自带编辑器的本地汇报稿。内容和原文链接保存在文件里，离线可用。
3. 调整标题、正文、来源和顺序。长段落自动分页。点 **导出 PPTX**，标题、要点和页脚在 PowerPoint 里仍可单独修改。要继续在网页中编辑，请另存 JSON 草稿。

也可以选择 **复制稿件**，打开[在线编辑器](https://geezer565.github.io/zotero-paperdesk/slides/)后点 **粘贴内容**。支持合并不同论文的材料。网页在浏览器中处理稿件，支持导入 PaperDesk 草稿和纯文本。暂不支持反向导入任意 PPTX 或多人实时协作。

![浏览器里的学术 PPT 编辑器，左侧调整顺序，中间实时预览，右侧编辑内容](docs/slides.png)

我们实现了问答转稿、按页溯源、编辑界面、分页与模板。PPTX 文件由 [PptxGenJS](https://github.com/gitbrent/PptxGenJS) 生成。[第三方许可](slides/vendor/NOTICE.txt)

## 一个侧栏，四种阅读范围

| 选项 | 适合解决的问题 | 本轮附带的论文材料 |
| --- | --- | --- |
| 选文 | 术语、翻译、长难句 | 选中的文字，最多 1.4 万字符 |
| 本页 | 结合上下文理解定义 | 当前 PDF 页的文字 |
| 页图 | 公式、流程图、跨栏图表 | 当前整页的渲染图，模型须支持图像 |
| 全文 | 找实验依据、梳理论证 | 可提取的全文文字，最多 14 万字符，不含图片 |

切换阅读范围会保留同一模型最近三轮问答的上下文。换服务、地址或模型后，当前页签的对话会清空。原文回跳按 PDF 的物理页序，插件只检查引用是否在本轮范围内，事实仍需对照论文。

## 自选模型

| 入口 | 需要准备什么 |
| --- | --- |
| Codex | 已登录的本机 Codex 程序，可指定模型 ID，留空用默认值 |
| OpenAI / DeepSeek | 对应服务的 API Key 和支持 Chat Completions 的模型 |
| Ollama | 已启动的本机服务与已下载的模型 |
| 兼容接口 | 服务的 Base URL，按需填写 API Key，可以手填或获取模型列表 |

服务设置保留在本机。**API Key 只存在本次 Zotero 会话的内存里。** 不需要额外的 PaperDesk 账号。插件免费，第三方服务可能收费。[数据发送范围与收费说明](PRIVACY.md)

## 笔记留在自己的库里

首次使用时，只有一个可用 Obsidian 库就会自动识别。也可在 **笔记目录** 中指定库根目录和子目录。默认子目录是 `PaperDesk`。首次保存后，同一文献的摘录和问答会追加到同一份 Markdown，附带 Zotero 原文链接，并更新文献索引。PDF 留在 Zotero，Obsidian 无需常开。

## 本地构建

要求 Python 3.10+，测试使用 Node.js 24，无需安装第三方依赖。

```sh
python build.py
node --test tests/*.test.js
python -m unittest discover -s tests
```

产物为 `dist/paperdesk.xpi` 和 `dist/SHA256SUMS`。本地构建不自动更新。[发布和测试说明](docs/release.md) · [中文社区收录材料](docs/community.md)

**兼容性**　实测环境为 Windows、Zotero 10.0.10、模拟的 OpenAI 兼容接口、Chrome 和桌面 PowerPoint。已验证中文可编辑文本和第 2 页的原文链接。引用仅检查页码范围，结论请自己对照原文。macOS、Linux 暂无真机验证。界面与默认提示语为中文。独立开源项目，与 Zotero、Obsidian 及各模型服务商无隶属关系。
