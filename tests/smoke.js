/* Appended to a test copy by smoke.py, never packaged. */
const normalStartup=startup;
startup=async function(data,reason) {
  const path=(...parts)=>PathUtils.join(fixture.dir,...parts);
  if (Zotero.DataDirectory.dir!==path("data") || !await IOUtils.exists(path("data","isolated-test"))) return;
  const write=s=>IOUtils.writeUTF8(path("smoke.log"),s+"\n",{mode:"append"});
  const check=(ok,msg)=>{if(!ok) throw Error(msg);};
  const quit=()=>Services.startup.quit(Services.startup.eAttemptQuit);
  const pause=ms=>new Promise(r=>setTimeout(r,ms));
  let lastError;
  async function until(fn,why){
    const end=Date.now()+11000;
    while(Date.now()<end){
      try {const val=fn();if(val)return val;}catch(e){lastError=e;}
      await pause(130);
    }
    throw Error("Timed out: "+why+" "+(lastError||""));
  }
  await IOUtils.writeUTF8(path("smoke.log"),"starting\n");
  setTimeout(quit,65000);
  try {await normalStartup(data,reason);}
  catch(e){await write("ERROR "+e+" "+e.stack);quit();return;}
  setTimeout(async()=>{
    let pane;
    try{
      const win=await until(()=>Zotero.getMainWindow()?.ZoteroPane&&Zotero.getMainWindow(),"window");
      await Zotero.uiReadyPromise;
      check(await Notes.defaultVault()===path("vault"),"Wrong vault");
      await Notes.configure(path("vault"),"Demo/Notes");
      const top=new Zotero.Item("journalArticle");
      top.setField("title","Motion study");
      await top.saveTx();
      const file=await Zotero.Attachments.importFromFile({file:path("sample.pdf"),parentItemID:top.id,contentType:"application/pdf"});
      const reader=await Zotero.Reader.open(file.id,{pageIndex:1});
      await until(()=>Engine.page(reader)===2,"reader");
      const tab=await until(()=>win.document.getElementById(reader.tabID+"-context"),"tab");
      const pages=await Engine.getPages(file);
      check(pages.length===2 && pages[1].includes("five trials"),"PDF");
      await write("PDF pages OK");
      await until(()=>tab.getEnabledPane(PaperDesk.section),"reader panel");
      let popup;
      PaperDesk.popup({reader,doc:win.document,params:{annotation:{text:"five trials",position:{pageIndex:1}}},append:b=>{popup=b;}});
      popup.dispatchEvent(new win.MouseEvent("click"));
      pane=await until(()=>tab.querySelector(".paperdesk"),"sidebar");
      const get=s=>pane.querySelector(s);
      const button=t=>Array.from(pane.querySelectorAll("button")).find(b=>b.textContent===t);
      await until(()=>get(".clip")?.textContent.includes("five trials"),"selection");
      const applyModel=async model=>{
        get(".settings").open=true;
        await pause(230);
        get(".provider").value="custom";
        get(".provider").dispatchEvent(new win.Event("change"));
        get(".base-url").value=fixture.api;
        get(".base-url").dispatchEvent(new win.Event("input"));
        button("获取模型").click();
        await until(()=>get(".model-list").options.length===3,"model list");
        get(".model-list").value=model;
        get(".model-list").dispatchEvent(new win.Event("change"));
        button("应用").click();
        await until(()=>!get(".settings").open,"apply");
        await pause(150);
      };
      await applyModel("demo-text");
      await write("Model discovery OK");
      get(".input").value="多少次？";
      button("发送").click();
      await until(()=>button("第 2 页"),"text");
      check(!button("第 77 页"),"bad citation");
      await reader.navigate({pageIndex:0});
      await until(()=>Engine.page(reader)===1,"page one");
      button("第 2 页").click();await until(()=>Engine.page(reader)===2,"citation");
      await write("Text, page validation and return jump OK");
      button("加入 PPT").click();
      await until(()=>get(".slides summary").textContent.includes("1 条"),"slide selection");
      const originalSave=PaperDesk.savePresentation;
      let exported;
      PaperDesk.savePresentation=async deck=>{
        check(deck.slides.length===1 && deck.slides[0].url.endsWith("?page=2"),"PPT URL");
        check(deck.slides[0].body.includes("五次试验"),"PPT body");
        const html=await PaperDesk.presentation(deck);
        check(html.includes("PaperDeskPPTX")&&!html.includes('src="vendor/'),"PPT offline assets");
        await IOUtils.writeUTF8(path("report.html"),html,{mode:"create"});
        exported=true;
        return true;
      };
      button("保存并编辑").click();
      await until(()=>exported,"PPT export");
      PaperDesk.savePresentation=originalSave;
      await write("Self-contained academic slides and source link OK");
      button("存入笔记").click();
      await until(()=>get(".paperdesk > [role=status]").textContent.includes("已保存到 Obsidian"),"save");
      const meta=PaperDesk.paper(reader), content=await Notes.read(meta);
      check(content.includes("五次试验")&&content.includes("?page=2"),"note link");
      button("存入笔记").click();await pause(500);
      check(await Notes.read(meta)===content,"duplicate");
      const extra=await Notes.save(meta,{memo:"Addendum",pages:[2]});
      check(!extra.warning && (await Notes.read(meta)).includes("Addendum"),"append");
      await write("Notes OK");
      await applyModel("demo-vision");
      check(!get(".answer"),"old chat carried over");
      await until(()=>Engine.screenshot(reader,2),"page render");
      button("页图").click();
      get(".input").value="图像是否正常？";
      button("发送").click();
      await until(()=>get(".answer")?.textContent.includes("图像已收到"),"image");
      await write("Image and history isolation OK");
      button("全文").click();await pause(100);
      check(get(".mode.active").textContent==="全文","modes");
      await write("PASS");
    }catch(e){
      const msg=Array.from(pane?.querySelectorAll("[role=status]")||[],x=>x.textContent).join(" / ");
      await write("ERROR "+e+" "+e.stack+" "+msg);
    }finally{setTimeout(quit,550);}
  },900);
};
