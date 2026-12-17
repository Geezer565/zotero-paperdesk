/* Native reader pane. Only locally constructed DOM; PDF text and answers are never HTML. */
function makePanel(body,doc,reader,meta) {
  function el(parent,tag,cls,text) {
    const node=doc.createElementNS("http://www.w3.org/1999/xhtml",tag);
    if(cls) node.className=cls;
    if(text) node.textContent=text;
    parent.appendChild(node);
    return node;
  }
  function button(parent,label,click,cls="") {
    const b=el(parent,"button",cls,label);
    b.type="button";
    b.addEventListener("click",async()=>{
      if (b.disabled) return;
      try { await click(b); } catch(e) { message(e.message,true); }
    });
    return b;
  }
  body.replaceChildren();
  const root=el(body,"div","paperdesk");
  el(root,"style","",
    ".paperdesk{--pc:#08776b;--pf:color-mix(in srgb,currentColor 5%,transparent);--pb:color-mix(in srgb,currentColor 16%,transparent);width:100%;min-width:0;box-sizing:border-box;display:flex;flex-direction:column;gap:9px;padding:6px 3px;line-height:1.55;font-size:13px;overflow-wrap:anywhere;text-align:left}"+
    ".paperdesk *{box-sizing:border-box;min-width:0}.paperdesk [hidden]{display:none!important}"+
    ".paperdesk .row{display:flex;align-items:center;gap:5px;flex-wrap:wrap}"+
    ".paperdesk button{appearance:none;margin:0;border:none;border-radius:6px;font:inherit;line-height:1.5;padding:5px 9px;color:inherit;background:var(--pf);cursor:pointer;white-space:normal}"+
    ".paperdesk button:hover{box-shadow:inset 0 0 0 1px var(--pc)}.paperdesk button:disabled{opacity:.45;cursor:default}"+
    ".paperdesk .primary{background:#08776b;color:white;font-weight:600}.paperdesk .link{padding:2px 5px;color:var(--pc);background:transparent;font-weight:600}"+
    ".paperdesk .mode{flex:1 0 45px}.paperdesk .active{color:var(--pc);font-weight:650;background:color-mix(in srgb,var(--pc) 12%,transparent)}"+
    ".paperdesk select{width:100%;padding:6px;font:inherit;min-height:30px;border-radius:6px;border:1px solid var(--pb);color:inherit;background:var(--material-background,#fff)}"+
    ".paperdesk .settings{border:1px solid var(--pb);padding:0 8px;border-radius:8px}.paperdesk .settings[open]{padding-bottom:9px}.paperdesk .settings summary{font-size:12px;line-height:22px;font-weight:600}.paperdesk .settings .stack label{font-size:12px}.paperdesk .settings .stack label input{margin-top:3px}"+
    ".paperdesk textarea,.paperdesk input{appearance:none;width:100%;margin:0;border:1px solid var(--pb);border-radius:7px;resize:vertical;background:transparent;color:inherit;padding:9px;font:inherit;user-select:text;line-height:1.6}"+
    ".paperdesk textarea:focus,.paperdesk input:focus{outline:1px solid var(--pc)}"+
    ".paperdesk .muted{font-size:12px;opacity:.8}.paperdesk .flag{color:var(--pc);font-weight:600;font-size:12px}.paperdesk .error{color:#c75b28}"+
    ".paperdesk .clip{max-height:100px;overflow:auto;background:var(--pf);border-inline-start:3px solid var(--pc);padding:7px;white-space:pre-wrap;user-select:text}"+
    ".paperdesk .thread{max-height:40vh;overflow:auto;scrollbar-width:thin;display:block}.paperdesk .thread:empty{display:none}"+
    ".paperdesk .question{font-weight:600;padding:9px;background:var(--pf);border-radius:8px;margin-bottom:8px;user-select:text}"+
    ".paperdesk .answer{font-size:13px;line-height:1.75;white-space:pre-wrap;user-select:text;cursor:text}"+
    ".paperdesk .actions{padding:5px 0 9px;border-bottom:1px solid var(--pb);margin-bottom:8px}"+
    ".paperdesk .hint{flex:1}.paperdesk summary{cursor:pointer;font-weight:600;padding-block:5px}"+
    ".paperdesk .stack{display:flex;flex-direction:column;gap:7px}.paperdesk details{border-top:1px solid var(--pb)}"+
    ".paperdesk .preview{max-height:25vh;overflow:auto;white-space:pre-wrap;user-select:text}"+
    "@media(prefers-color-scheme:dark){.paperdesk{--pc:#69d2bc}.paperdesk .error{color:#ffa178}}");
  const header=el(root,"div","row");
  el(header,"span","flag hint","PDF  ·  论文问答");
  const history=[];
  let mode="page", pick=null, job=null, disposed=false, pages=null;
  let active=Profiles.current(), listing=null;
  const modelBox=el(root,"details","settings");
  const modelSummary=el(modelBox,"summary","");
  const target=el(root,"div","muted");
  const modes=el(root,"div","row");
  const clip=el(root,"div","clip");
  const info=el(root,"div","muted");
  const thread=el(root,"div","thread");
  const tips=el(root,"div","row");
  const input=el(root,"textarea","input");
  input.rows=3; input.maxLength=3500; input.placeholder="哪里没看懂？输入问题，Ctrl + Enter 发送";
  const bar=el(root,"div","row");
  const status=el(root,"div","muted");
  status.setAttribute("role","status");
  function message(text,bad=false) { status.textContent=text;status.className=bad?"error":"muted"; }
  function choose(v) {
    mode=v;
    for(const b of modes.children) {
      const on=b.dataset.mode===v;
      b.classList.toggle("active",on); b.setAttribute("aria-pressed",String(on));
    }
    clip.hidden=v!=="pick" || !pick;
    clip.textContent=clip.hidden?"":"第 "+pick.n+" 页 · "+pick.text;
    info.textContent={
      pick:pick?"本轮只附所选段落。":"在 PDF 中选中文字后，点击「问研读」。",
      page:"附当前页文字。看不清的公式可以切到页图。",
      image:"发送当前整页截图，包含页面中的图表和公式。",
      all:"发送整篇 PDF 的可提取文字，最多 14 万字符。"
    }[v];
    if (!job) message("点击发送会附标题、所选范围和最近三轮问答。");
  }
  for (const [id,label] of [["pick","选文"],["page","本页"],["image","页图"],["all","全文"]]) {
    button(modes,label,()=>choose(id),"mode").dataset.mode=id;
  }
  button(header,"清空对话",()=>{
    if(job) return;
    thread.replaceChildren();history.length=0;pick=null;choose("page");
  },"link");
  for (const [label,text] of [
    ["翻译","忠实翻译所选英文，保留数学符号和术语原文，疑难术语在末尾简要解释。"],
    ["讲直觉","先用日常例子讲清楚这部分在解决什么问题，再说明输入和输出。"],
    ["解公式","按原文解释公式里的符号、维度和每一步的直觉。缺信息时请指出。"],
    ["查证据","作者的核心结论由哪组实验支持？说明基线、条件和还不能证明的部分。"]
  ]) button(tips,label,()=>{input.value=text;input.focus();});
  const memo=elForNotes();
  const draft=[];
  const slides=el(root,"details","slides");
  const slideTitle=el(slides,"summary","","学术 PPT");
  const sheet=el(slides,"div","stack");
  el(sheet,"div","muted","把回答或摘录加入汇报，保存成含正文与回链的本地网页。离线编辑后可导出 PPTX。关掉标签页会清空未保存的稿件。");
  const queue=el(sheet,"div","stack");
  const slideControls=el(sheet,"div","row");
  function drawDraft(){
    queue.replaceChildren();
    slideTitle.textContent="学术 PPT"+(draft.length?" · "+draft.length+" 条":"");
    draft.forEach((entry,i)=>{
      const row=el(queue,"div","row");
      el(row,"span","hint",(i+1)+". "+(entry.question||entry.memo||entry.quote).slice(0,36));
      button(row,"移除",()=>{draft.splice(i,1);drawDraft();},"link");
    });
    exportBtn.disabled=copyDraft.disabled=!draft.length;
  }
  function enqueue(entry){
    Logic.asDeck(meta,[entry]);
    if(draft.length>=200)throw Error("最多添加 200 条。");
    if(!draft.includes(entry)) draft.push(entry);
    slides.open=true;drawDraft();
    message("已加入「学术 PPT」。可继续添加，或点「保存并编辑」。");
  }
  button(slideControls,"加入选文",()=>{
    if(!pick||mode!=="pick")throw Error("请先划选原文，点击「问研读」。");
    enqueue({quote:pick.text,pages:[pick.n]});
  });
  const exportBtn=button(slideControls,"保存并编辑",async b=>{
    b.disabled=true;
    try{
      if(await PaperDesk.savePresentation(Logic.asDeck(meta,draft)))
        message("已保存本地编辑网页。编辑后请另存草稿或导出 PPTX。");
    } finally {drawDraft();}
  },"primary");
  const copyDraft=button(slideControls,"复制稿件",()=>{
    Zotero.Utilities.Internal.copyTextToClipboard(JSON.stringify(Logic.asDeck(meta,draft)));
    message("已复制正文和回链。在网页编辑器点「粘贴内容」即可导入。");
  },"link");
  drawDraft();
  async function preview() {
    memo.preview.textContent=await Notes.read(meta);
    memo.preview.hidden=false;
  }
  function elForNotes(){
    const note=el(root,"details","notes");
    el(note,"summary","","Obsidian 笔记");
    const contents=el(note,"div","stack");
    const area=el(contents,"textarea","memo");
    area.rows=3;
    area.placeholder="写下自己的理解或疑问，保存时关联选文或当前页。";
    const actions=el(contents,"div","row");
    button(actions,"追加笔记",async b=>{
      const v=area.value.trim();
      const sel=mode==="pick" && pick;
      if(!v && !sel) throw Error("请先写点内容，或在 PDF 里选取一段原文。");
      await saveRecord(b,{memo:v,quote:sel?.text,pages:[sel?.n || Engine.page(reader)]});
      if(area.value.trim()===v) area.value="";
    },"primary");
    button(actions,"看笔记",preview);
    button(actions,"打开 Obsidian",()=>Notes.open(meta),"link");
    return {note,preview:el(contents,"div","preview")};
  }
  async function saveRecord(b,record) {
    b.disabled=true;
    try {
      const out=await Notes.save(meta,record);
      message((out.same?"已存过，未重复写入。":"已保存到 Obsidian。")+out.warning,!!out.warning);
      if (memo.note.open && !memo.preview.hidden) await preview();
    } finally {b.disabled=false;}
  }
  function field(parent,label,cls,placeholder="") {
    const wrap=el(parent,"label","stack",label);
    const node=el(wrap,"input",cls);
    node.placeholder=placeholder;node.autocomplete="off";node.spellcheck=false;
    return node;
  }
  function option(sel,value,text) {
    const opt=el(sel,"option","",text);
    opt.value=value;
  }
  const form=el(modelBox,"div","stack");
  const provider=el(form,"select","provider");
  provider.setAttribute("aria-label","模型服务");
  for(const [kind,p] of Object.entries(Profiles.presets)) option(provider,kind,p.name);
  const endpoint=field(form,"API Base URL","base-url","https://…/v1");
  const exe=field(form,"本机 Codex 程序 · 留空自动查找","cli","可选，填写可执行文件的完整路径");
  const keyField=field(form,"API Key · 仅当前会话","api-key","不会写入偏好设置或笔记");
  keyField.type="password";
  const model=field(form,"模型 ID","model-id");
  const list=el(form,"select","model-list");
  list.setAttribute("aria-label","可用模型");
  list.hidden=true;
  list.addEventListener("change",()=>{if(list.value)model.value=list.value;});
  const test=el(form,"div","muted");
  test.setAttribute("role","status");
  const links=el(form,"div","row");
  const syncLabel=()=>{
    const host=active.kind==="codex"?"本机 Codex · 使用登录账号":new URL(active.baseURL).host;
    modelSummary.textContent="模型设置　"+active.name+" · "+(active.model||"默认");
    target.textContent="发送至 "+host;
    target.title=active.baseURL||"由 Codex 处理";
    if (active.requiresKey && !Profiles.key(active)) target.textContent+=" · 请先填写密钥";
  };
  function intended(forList=false){
    return Profiles.prepare(provider.value,endpoint.value,model.value,forList);
  }
  function discardList() {
    if (listing) {listing.cancelled=true;listing.cancel?.();listing=null;}
    list.replaceChildren();list.hidden=true;
  }
  const discover=button(links,"获取模型",async b=>{
    const route=intended(true);
    const key=keyField.value.trim()||Profiles.key(route);
    if (route.requiresKey&&!key) {test.textContent="请先填写 API Key。";return;}
    discardList();
    test.textContent="正在向 "+new URL(route.baseURL).host+" 请求模型列表，不发送论文。";
    const token=listing={};
    b.disabled=true;
    try {
      const ids=await Providers.models({baseURL:route.baseURL,apiKey:key,signal:token});
      if (listing!==token||disposed) return;
      option(list,"","选择可用模型");
      for (const id of ids) option(list,id,id);
      list.hidden=!ids.length;
      test.textContent=ids.length?"找到 "+ids.length+" 个模型，请选择支持对话的模型。":"未返回可用模型，请手动输入 ID。";
    } catch(e) { if (listing===token) test.textContent=e.message; }
    finally {if(listing===token)listing=null;b.disabled=false;}
  });
  const forget=button(links,"清除密钥",()=>{
    discardList();Profiles.forget(intended(true));keyField.value="";
    keyField.placeholder="不保存到磁盘";test.textContent="此接口的会话密钥已清除。";syncLabel();
  },"link");
  const apply=button(links,"应用",async()=>{
    if(job) {test.textContent="请先等本轮回答结束，或点击停止。";return;}
    try {
      const route=intended();
      if (route.kind==="codex") {
        await Engine.configure(exe.value.trim());
        await Engine.cli();
      }
      const changed=active.context!==route.context||!!keyField.value.trim();
      active=Profiles.save(route,keyField.value);
      keyField.value="";
      if(changed){
        thread.replaceChildren();history.length=0;
        message("已切换模型。新请求不会带上此前的问答。");
      } else message("设置已保存。");
      discardList();syncLabel();modelBox.open=false;
    } catch(e){test.textContent=e.message;}
  },"primary");
  async function showRoute(kind) {
    discardList();
    const s=kind===active.kind?active:Profiles.get(kind);
    provider.value=kind;endpoint.value=s.baseURL;model.value=s.model;
    model.placeholder=Profiles.presets[kind].hint;
    const local=kind==="codex";
    endpoint.parentElement.hidden=kind!=="custom";
    exe.parentElement.hidden=!local;
    keyField.parentElement.hidden=discover.hidden=forget.hidden=local;
    keyField.value="";exe.value="";
    let stored=false;
    try {stored=!!Profiles.key(intended(true));}catch{}
    keyField.placeholder=stored?"已配置 · 留空继续使用":"仅保存在内存中";
    test.textContent=local?"可留空模型 ID，由已登录的 Codex 选择。":(s.baseURL||"填写兼容接口的地址，不要在地址中放密钥。");
    if(local) {
      exe.value=Engine.configured?.()||"";
      try {const path=await Engine.cli();if(provider.value===kind&&!exe.value)exe.placeholder=path;}
      catch(e){if(provider.value===kind)test.textContent=e.message;}
    }
  }
  provider.addEventListener("change",()=>showRoute(provider.value));
  endpoint.addEventListener("input",()=>{
    keyField.value="";keyField.placeholder="更换地址后请重新确认密钥";discardList();
    test.textContent="密钥只会发往当前填写的接口。请确认地址。";
  });
  keyField.addEventListener("input",discardList);
  modelBox.addEventListener("toggle",()=>{
    if(modelBox.open)showRoute(active.kind);
    else {keyField.value="";discardList();}
  });
  syncLabel();
  const prefs=el(root,"details","notes-settings");
  el(prefs,"summary","","笔记目录");
  const folderForm=el(prefs,"div","stack");
  const vault=field(folderForm,"Obsidian 库根目录","vault");
  const sub=field(folderForm,"库内子目录","subfolder","PaperDesk");
  const check=el(folderForm,"div","muted");
  prefs.addEventListener("toggle",async()=>{
    if (!prefs.open) return;
    check.textContent="首次保存时创建子目录，之后按文献追加。";
    sub.value=Notes.subfolder();
    try {vault.value=await Notes.defaultVault();}
    catch(e){check.textContent=e.message;}
  });
  button(folderForm,"保存目录",async()=>{
    try{
      await Notes.configure(vault.value.trim(),sub.value.trim());
      check.textContent="已保存。";memo.preview.textContent="";
    }catch(e){check.textContent=e.message;}
  });
  function renderReply(t) {
    const answer=el(thread,"div","answer");
    answer.textContent=t.answer;
    const row=el(thread,"div","row actions");
    for(const n of t.pages) button(row,"第 "+n+" 页",()=>reader.navigate({pageIndex:n-1}),"link");
    button(row,"存入笔记",b=>saveRecord(b,t));
    button(row,"加入 PPT",()=>enqueue(t));
    button(row,"复制",()=>Zotero.Utilities.Internal.copyTextToClipboard(t.answer));
    thread.scrollTop=thread.scrollHeight;
  }
  const small=el(bar,"span","muted hint","Ctrl + Enter");
  const send=button(bar,"发送",submit,"primary");
  async function submit() {
    if(job){ job.cancelled=true;job.cancel?.();return; }
    const question=input.value.trim();
    if(!question){input.focus();throw Error("请填写问题，或选择一个提问示例。");}
    if (modelBox.open) throw Error('请先应用模型设置或收起设置面板。');
    const route=active;
    const current=mode, selected=pick;
    const token=job={};
    let box;
    try {
      apply.disabled=true;send.textContent="停止";small.textContent="正在处理…";
      message("正在读取所选范围…");
      const page = current==="pick" ? selected?.n : current==="all" ? 1 : Engine.page(reader);
      const image = current==="image" ? Engine.screenshot(reader,page) : null;
      if (!pages && !image && current!=="pick") pages=await Engine.getPages(Zotero.Items.get(reader.itemID));
      const refs=image?[{n:page,text:"本页图像"}]:Logic.source(current,pages||[],page,selected);
      if(disposed || token.cancelled) throw Error("已停止。");
      const label={pick:"选文",page:"本页",image:"页图",all:"全文"}[current];
      box=el(thread,"div","question",label+(current==="all"?"":" · 第 "+page+" 页")+"　"+question);
      thread.scrollTop=thread.scrollHeight;
      message("正在等待 "+route.name+" 回答…");
      input.value="";
      const answer=await Engine.ask(Logic.prompt(meta.title,refs,history,question,!!image),image,token,route);
      if(disposed || token.cancelled) throw Error("已停止。");
      const cited=Logic.citations(answer,refs);
      const turn={question,answer,quote:current==="pick"?selected.text:"",
        pages:cited.length?cited:current==="all"?[]:[page]};
      history.push(turn);
      renderReply(turn);
      message("页码表示原文位置，AI 结论请对照核实。问答只在当前标签页保留。");
    } catch(e) {
      box?.remove();
      if (!input.value) input.value=question;
      message(token.cancelled?"已停止。":e.message,true);
    } finally {job=null;apply.disabled=false;send.textContent="发送";small.textContent="Ctrl + Enter";}
  }
  input.addEventListener("keydown",ev=>{
    if(ev.key==="Enter" && (ev.ctrlKey || ev.metaKey) && !job && !ev.isComposing) {
      ev.preventDefault();send.click();
    }
  });
  choose("page");
  return {reader,select(v){pick=v;choose("pick");input.focus();},
    close(){disposed=true;keyField.value="";discardList();if(job){job.cancelled=true;job.cancel?.();}root.remove();}};
}
