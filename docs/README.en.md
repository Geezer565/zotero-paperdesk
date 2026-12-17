# PaperDesk for Zotero

[中文](../README.md) · [License](../LICENSE) · [Release process](release.md)

Read a PDF, ask about the selected text or a figure, follow a page reference, and save a passage or an answer to Markdown from the Zotero reader. The current interface and built-in prompts are in Chinese.

![Example reader and sidebar with a simulated answer](preview.png)

Download and extract the source, then open [demo.html](demo.html) in a browser for an offline walkthrough with simulated responses. The demo never contacts a provider or writes a note.

## Getting started

1. Download `paperdesk.xpi` from Releases or run `python build.py` in the project directory. Drag the XPI into **Tools → Plugins** in Zotero 10.0.x.
2. Open a PDF in a tab in the main window. Select a passage and click **问研读**, or click the green book icon in the item pane.
3. Under **模型设置**, select a provider and model, then click **应用**. Use a signed-in Codex executable, OpenAI, DeepSeek, Ollama or a compatible Chat Completions endpoint. Enter a model ID or request the model list where supported. For a custom endpoint, use HTTPS or loopback HTTP.
4. Choose **选文** (selection), **本页** (page text), **页图** (page image, vision model required), or **全文** (extractable text, up to 140,000 characters). Ask a question and press Ctrl/Command + Enter. Click the page buttons to verify the answer.
5. **存入笔记** appends a turn to your paper's Markdown note. **Obsidian 笔记** also accepts a quote or a personal note without a model. Set the vault root and an optional subfolder under **笔记目录**. The default subfolder is `PaperDesk`.

## Data and cost

The plugin is free under the MIT license. Providers may charge for use. Model discovery sends no paper text. Asking a question sends the title, selected scope, question and excerpts of up to three recent turns to the chosen provider. Changing provider, endpoint or model clears the conversation in the current tab. A page image contains the entire rendered page. Codex may use temporary files for images.

API keys are held in memory for the Zotero session. Model IDs, endpoints and folder paths are saved locally. Keep secrets out of URLs and other settings. Notes are saved only on request and may be synced by your own vault software. See [privacy and pricing](../PRIVACY.md) for details.

Tested on Windows with Zotero 10.0.10, a synthetic PDF and a local mock endpoint. Live provider compatibility depends on the model and API. macOS and Linux have not been tested.
