# PaperDesk for Zotero

**[Open the browser workspace](https://geezer565.github.io/zotero-paperdesk/)** to read a local PDF, annotate pages, turn notes into slides and save a draft in your browser. Export Markdown and JSON before clearing browser data. PDF links from this workspace depend on the original browser's local copy. For model access and Obsidian, install the Zotero extension.

[中文](../README.md) · [Download the XPI](https://github.com/Geezer565/zotero-paperdesk/releases/latest/download/paperdesk.xpi) · [Try the slide editor](https://geezer565.github.io/zotero-paperdesk/slides/) · [MIT license](../LICENSE)

Read a PDF in Zotero, check an answer against the cited page, save a Markdown note or turn selected passages into editable PowerPoint slides. **One XPI includes the reader panel and the offline slide editor.** The interface and built-in prompts are in Chinese. You can collect quotes and make slides without a model or an Obsidian vault.

![Reader panel with a simulated answer](preview.png)

## Get started

1. Download [paperdesk.xpi](https://github.com/Geezer565/zotero-paperdesk/releases/latest/download/paperdesk.xpi). In Zotero 10.0.x, open **Tools → Plugins**, drag in the XPI and confirm installation in Zotero.
2. Open a PDF in a tab in Zotero’s main window. Highlight a passage and click **问研读** to send it to the sidebar. This step makes no model request.
3. For AI answers, open **模型设置**. Select a service and click **应用**. PaperDesk looks for an installed, signed-in Codex executable when the path is blank. If needed, enter the full path to a trusted `codex.exe` or `codex`. Leave the model ID blank to use the Codex default.
4. Alternatively, choose OpenAI, DeepSeek, Ollama or a compatible Chat Completions endpoint. Enter a model ID or use **获取模型** to list available models. OpenAI and DeepSeek require separate API keys. A Codex sign-in does not supply a key. Use HTTPS for remote services. HTTP is allowed on loopback.
5. Choose **选文** (selection), **本页** (page text), **页图** (whole page image, vision model required) or **全文** (extractable text, up to 140,000 characters). Press Ctrl/Command + Enter to ask. Use the page buttons to check the answer.

**存入笔记** saves an answer. Under **Obsidian 笔记**, **追加笔记** saves a personal note or selected passage. If PaperDesk cannot identify a single vault, set its root under **笔记目录**. The default subfolder is `PaperDesk`.

## Make a presentation

![Slide editor with a group meeting example](slides.png)

1. Click **加入 PPT** below an answer or **学术 PPT → 加入选文** for a highlighted passage. Save before closing the PDF tab.
2. Click **保存并编辑** and choose a new `.html` filename. This self-contained file **includes your draft and its source links**. It opens in your browser and works offline. Open the file manually if necessary.
3. Edit text and references, reorder items and check the 16:9 preview. Long text flows onto additional slides. **保存草稿** downloads a JSON draft. Reopen it with **打开草稿** to continue. Browser edits do not update the original HTML.
4. **导出 PPTX** downloads editable PowerPoint text and shapes. Check the source links and speaker notes before sharing. Zotero links require access to the corresponding library and attachment.

To use the [hosted editor](https://geezer565.github.io/zotero-paperdesk/slides/), choose **复制稿件** in Zotero, then **粘贴内容** in the editor and paste manually. You can also paste plain text or open a PaperDesk JSON file. The editor does not import existing PPTX files or support live collaboration. PPTX export uses [PptxGenJS under the MIT license](../slides/vendor/NOTICE.txt).

## Data and cost

PaperDesk is free. Model providers may charge for requests. A question sends the paper title, selected scope, question and excerpts from up to three recent turns to your chosen service. Codex may temporarily store a page image. API keys stay in memory for the Zotero session, isolated by service and endpoint. Model IDs, URLs and paths persist locally.

The editor processes drafts in your browser. Visiting the hosted editor requests its files from GitHub Pages. Your browser, clipboard or cloud storage may sync copies of your work. See [privacy and pricing](../PRIVACY.md) and the [setup guide](guide.md) in Chinese.

The reader has been tested on Windows with Zotero 10.0.10, a synthetic PDF and a local mock endpoint. Live provider support varies. macOS and Linux remain untested. For a simulated walkthrough, extract the source and open [demo.html](demo.html) locally. See the [release process](release.md) for build instructions.
