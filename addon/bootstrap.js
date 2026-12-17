/* Entry points for Zotero 10 bootstrap add-ons. */
var PaperDeskScope = this;
var PaperDesk = {
  panels: new Map(), pending: new Map(), section: "",
  async presentation(deck) {
    const {NetUtil}=ChromeUtils.importESModule("resource://gre/modules/NetUtil.sys.mjs");
    const template=await new Promise((resolve,reject)=>{
      // Only the static file in this installed XPI. Never accept a path from a paper.
      NetUtil.asyncFetch({uri:this.rootURI+"slides.html",loadUsingSystemPrincipal:true},(stream,status)=>{
        try {
          if(!Components.isSuccessCode(status))throw Error("无法读取离线编辑器。");
          resolve(NetUtil.readInputStreamToString(stream,stream.available(),{charset:"UTF-8"}));
        } catch(e){reject(e);}
      });
    });
    const slot='<template id="paperdesk-import"></template>';
    if (!template.includes(slot)) throw Error("编辑器文件不完整，请重新安装研读。");
    const bytes=new TextEncoder().encode(JSON.stringify(deck));
    let data="";
    for(let offset=0;offset<bytes.length;offset+=24576)
      data+=btoa(String.fromCharCode(...bytes.subarray(offset,offset+24576)));
    return template.replace(slot,'<template id="paperdesk-import">'+data+'</template>');
  },
  async savePresentation(deck) {
    const {FilePicker}=ChromeUtils.importESModule("chrome://zotero/content/modules/filePicker.mjs");
    const picker=new FilePicker();
    picker.init(Zotero.getMainWindow(),"保存含汇报内容的离线编辑网页",picker.modeSave);
    picker.defaultString="PaperDesk - "+Logic.titlePart(deck.title)+".html";
    picker.defaultExtension="html";
    picker.appendFilter("HTML 网页","*.html");
    const result=await picker.show();
    if(result===picker.returnCancel) return false;
    const path=picker.file;
    if(typeof path!=="string"||!/\.html$/i.test(path)) throw Error("请选择 .html 文件。");
    if(result!==picker.returnOK||await IOUtils.exists(path)) throw Error("请使用新文件名，已有文件已保留。");
    const html=await this.presentation(deck);
    await IOUtils.writeUTF8(path,html,{mode:"create",flush:true});
    try { await Zotero.launchFile(path); }
    catch { throw Error("网页已保存，请用浏览器打开它。"); }
    return true;
  },
  lookup(body) {
    const tab = body.closest("item-details");
    return tab?.tabID ? Zotero.Reader.getByTabID(tab.tabID) : null;
  },
  paper(reader) {
    const att = Zotero.Items.get(reader.itemID);
    if (!att?.isPDFAttachment()) throw Error("请在 Zotero 内置阅读器中打开 PDF。");
    const parent = att.parentItem || att;
    const lib = Zotero.Libraries.get(parent.libraryID);
    if (!["user","group"].includes(lib.libraryType)) throw Error("当前文库不受支持。");
    return {key:parent.key, pdf:att.key, libraryID:parent.libraryID,
      lib:lib.libraryType==="group" ? "groups/"+lib.groupID : "library",
      title:parent.getField("title") || "PDF", url:parent.getField("url")||"",
      year:(parent.getField("date")||"").match(/\d{4}/)?.[0]||""};
  },
  render({body,doc}) {
    const reader = this.lookup(body);
    if (!reader || reader.type!=="pdf") return;
    if (this.panels.get(body)?.reader===reader) return;
    this.destroy(body);
    const panel = makePanel(body,doc,reader,this.paper(reader));
    this.panels.set(body,panel);
    const pick = this.pending.get(reader.tabID);
    if (pick) { panel.select(pick); this.pending.delete(reader.tabID); }
  },
  destroy(body) {
    this.panels.get(body)?.close();
    this.panels.delete(body);
  },
  async show(reader,pick) {
    const win = Zotero.getMainWindow();
    const tab = win.document.getElementById(reader.tabID+"-context");
    if (!tab) throw Error("请在主窗口的 PDF 标签页里使用研读。");
    const side = tab.sidenav;
    if (side._contextNotesPaneVisible) side._contextNotesPaneVisible = false;
    if (side._collapsed) side._collapsed = false;
    const pane = tab.getEnabledPane(this.section);
    if (!pane) throw Error("请先在右侧打开研读区。");
    pane.open = true;
    this.pending.set(reader.tabID,pick);
    await tab.scrollToPane(this.section,"instant");
    const panel = Array.from(this.panels.values()).find(p=>p.reader.tabID===reader.tabID);
    if (panel) {
      this.pending.delete(reader.tabID);
      panel.select(pick);
    } else pane.render();
  },
  popup({reader,doc,params,append}) {
    const a=params.annotation;
    if (reader.type!=="pdf" || !reader.tabID || !a?.text?.trim()) return;
    const pick = {text:a.text.trim(), n:a.position?.pageIndex==null ? Engine.page(reader) : a.position.pageIndex+1};
    const b=doc.createElement("button");
    b.textContent="问研读";
    b.title="把选段放入侧栏，不会自动发送";
    b.style.cssText="color:#087f76;background:#dcf3ef;border:0;border-radius:5px;font-weight:600;padding:5px 10px;cursor:pointer";
    b.addEventListener("click",()=>PaperDesk.show(reader,pick).catch(e=>{b.textContent=e.message;}));
    append(b);
  }
};
function install() {}
function uninstall() {}
function onMainWindowLoad({window}) {
  window.MozXULElement.insertFTLIfNeeded("paperdesk.ftl");
}
function onMainWindowUnload({window}) {
  for (const body of PaperDesk.panels.keys())
    if (body.ownerDocument===window.document) PaperDesk.destroy(body);
}
async function startup({id,rootURI}) {
  PaperDesk.rootURI=rootURI;
  for (const name of ["logic","storage","providers","profiles","engine","ui"])
    Services.scriptloader.loadSubScript(rootURI+name+".js", PaperDeskScope, "UTF-8");
  await Zotero.initializationPromise;
  for (const window of Zotero.getMainWindows()) onMainWindowLoad({window});
  const icon = rootURI+"book.svg";
  const section = Zotero.ItemPaneManager.registerSection({
    paneID:"paperdesk",pluginID:id,
    header:{l10nID:"paperdesk-section",icon},sidenav:{l10nID:"paperdesk-sidenav",icon},
    onItemChange:({setEnabled,tabType,body})=>{
      const visible=tabType==="reader" && (PaperDesk.lookup(body)?.type || "pdf")==="pdf";
      setEnabled(visible); return visible;
    },
    onRender:props=>PaperDesk.render(props),
    onDestroy:({body})=>PaperDesk.destroy(body)
  });
  if (!section) throw Error("PaperDesk section registration failed");
  PaperDesk.section=section;
  Zotero.Reader.registerEventListener("renderTextSelectionPopup",PaperDesk.popup,id);
}
function shutdown() {
  Zotero.Reader.unregisterEventListener("renderTextSelectionPopup",PaperDesk.popup);
  for (const body of PaperDesk.panels.keys()) PaperDesk.destroy(body);
  PaperDesk.pending.clear();
  Engine.stop();
  Profiles.clearKeys();
  if (PaperDesk.section) Zotero.ItemPaneManager.unregisterSection(PaperDesk.section);
}
