# 研读 · PaperDesk for Zotero

**读到哪，问到哪。** 在 Zotero 同一个 PDF 标签页里圈出难句、看图、追问实验依据，再把值得保留的内容存进 Obsidian。

[English](docs/README.en.md) · [配置与常见问题](docs/guide.md) · [隐私与费用](PRIVACY.md) · [版本记录](CHANGELOG.md) · [MIT](LICENSE)

![研读侧栏交互示例，左侧论文划选文字，右侧展示模型选择、回答及页码回跳](docs/preview.png)

上图来自离线演示，正文和回复均为示例。下载项目源码并解压后，双击 [docs/demo.html](docs/demo.html) 可以试用侧栏。演示不访问网络，也不写入笔记库。

## 两分钟开始

1. 在 GitHub 仓库的 **Releases** 中下载 `paperdesk.xpi`，保留原扩展名。也可以用下方的构建命令生成本地包。
2. 在 **Zotero 10.0 → 工具 → 插件** 窗口拖入 XPI，确认安装。在主窗口双击一篇 PDF。
3. 划选一段文字，点 **问研读**。也可以点右侧绿色书本图标，在 **模型设置** 中选择服务和模型，点 **应用**。
4. 试着问「这里的基线是什么？哪组实验支持作者的结论？」点 **发送** 或按 Ctrl / ⌘ + Enter。回答下方的页码能回到对应 PDF 页面。
5. 想保留问答，点 **存入笔记**。仅想摘录原文或写自己的想法，直接展开 **Obsidian 笔记**，无需调用模型。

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

**兼容性**　目标版本为 Zotero 10.0.x。实测环境为 Windows、Zotero 10.0.10 和模拟的 OpenAI 兼容接口。macOS、Linux 暂无真机验证。界面与默认提示语为中文。独立开源项目，与 Zotero、Obsidian 及各模型服务商无隶属关系。
