(() => {
  "use strict";
  const $=q=>document.querySelector(q);
  const list=q=>Array.from(document.querySelectorAll(q));
  const samples=[
    {id:"demo",type:"pdf",title:"机器人动作预测",sub:"交互研读示例",url:"docs/demo.html"},
    {id:"lab",type:"slide",title:"论文组会汇报",sub:"演示模板 · 4 页",url:"slides/index.html?template=lab"},
    {id:"defense",type:"slide",title:"学术研究答辩",sub:"演示模板 · 4 页",url:"slides/index.html?template=defense"}
  ];
  const views={home:"工作台",library:"论文库",slides:"演示文稿",favorites:"我的收藏"};
  const editor="slides/index.html?template=";
  const sizeMax=30_000_000;
  const fileKey="paperdesk-web-v1",uiKey="paperdesk-workspace-1";
  const mobile=matchMedia("(max-width:960px)");
  let view="home",filter="all",documents=[],timer,db;
  function settings(){
    let data={};try{data=JSON.parse(localStorage.getItem(uiKey))||{};}catch{}
    return {favorites:Array.isArray(data.favorites)?data.favorites:[],recent:data.recent||{},folded:!!data.folded};
  }
  let prefs=settings();
  function update(){try{localStorage.setItem(uiKey,JSON.stringify(prefs));}catch{notify("浏览器存储已关闭，无法保留使用记录。")}}
  function notify(message){
    clearTimeout(timer);$("#toast").textContent=message;$("#toast").hidden=false;
    timer=setTimeout(()=>$("#toast").hidden=true,4100);
  }
  function node(tag,cls,text){
    const a=document.createElement(tag);if(cls)a.className=cls;if(text)a.textContent=text;return a;
  }
  function icon(id){
    const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");
    const use=document.createElementNS(ns,"use");use.setAttribute("href","#"+id);svg.append(use);
    svg.setAttribute("aria-hidden","true");return svg;
  }
  function btn(cls,label,glyph,action){
    const b=node("button",cls);b.type="button";if(label)b.setAttribute("aria-label",label);
    if(glyph)b.append(icon(glyph));b.onclick=action;return b;
  }
  function link(item,cls){
    const a=node("a",cls);a.href=item.url;a.dataset.visit=item.id;return a;
  }
  function openDB(){
    if(db)return db;
    db=new Promise((resolve,reject)=>{
      const r=indexedDB.open(fileKey,1);
      r.onupgradeneeded=()=>r.result.createObjectStore("files",{keyPath:"id"});
      r.onsuccess=()=>resolve(r.result);
      r.onerror=()=>reject(r.error);
    });
    return db;
  }
  async function transact(mode,fn){
    const d=await openDB();
    return new Promise((resolve,reject)=>{
      const tx=d.transaction("files",mode);
      const op=fn(tx.objectStore("files"));
      tx.oncomplete=()=>resolve(op.result);
      tx.onabort=()=>reject(tx.error);
    });
  }
  async function refresh(){
    try{
      const all=await transact("readonly",s=>s.getAll());
      documents=all.filter(f=>(f?.file instanceof Blob||f?.kind==="deck") && typeof f.name==="string" && typeof f.id==="string").map(f=>({
        id:f.id,type:f.kind==="deck"?"slide":"pdf",title:f.kind==="deck"?f.name:f.name.replace(/\.pdf$/i,""),updated:f.updated,
        url:(f.kind==="deck"?"slides/index.html#draft=":"reader/index.html#id=")+encodeURIComponent(f.id),user:true
      })).sort((a,b)=>b.updated-a.updated);
    }catch{documents=[];}
    render();
  }
  function showModal(title,...contents){
    $("#dialogTitle").textContent=title;
    $("#contents").replaceChildren(...contents);$("#modal").showModal();
  }
  function closeModal(){$("#modal").close();}
  $("#closeModal").onclick=closeModal;
  $("#modal").onclick=e=>{if(e.target===$("#modal")){
    const r=e.target.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeModal();
  }};
  function callToAction(label,callback,cls="primary",glyph){
    const b=btn(cls,label,glyph,callback);b.append(label);return b;
  }
  function confirmAction(title,body,yes,action){
    const row=node("div","actions");
    row.append(callToAction("取消",closeModal,"secondary"),callToAction(yes,()=>{closeModal();action();}));
    showModal(title,node("p","",body),row);
  }
  function openPdfPicker(){
    const content=node("p","","选用本机 PDF。文件和笔记只保存在这个浏览器中，可在论文库移除。在线阅读不调用模型。");
    const actions=node("div","actions");
    const example=link(samples[0],"secondary");example.textContent="体验示例";
    actions.append(example,callToAction("选择 PDF",()=>{closeModal();$("#pdfFile").click();},"primary","open"));
    showModal("打开论文",content,actions);
  }
  function handleFile(file,approved=false){
    if(!file)return;
    if(/\.json$/i.test(file.name))return importDraft(file);
    if(!/\.pdf$/i.test(file.name))return notify("支持 PDF 或从演示编辑器导出的 JSON 草稿。");
    if(approved)return importPDF(file);
    confirmAction("打开这篇论文？",file.name+" 将和笔记一起存入当前浏览器。可在论文库移除。","打开论文",()=>importPDF(file));
  }
  async function importPDF(file){
    try{
      if(!(await file.slice(0,1024).text()).includes("%PDF-"))return notify("无法识别 PDF 文件，请检查后重试。");
      const entry={id:crypto.randomUUID(),name:file.name,file,updated:Date.now(),notes:[],page:1};
      await transact("readwrite",s=>s.add(entry));
      location.assign("reader/index.html#id="+encodeURIComponent(entry.id));
    }catch{
      const a=node("a","primary","前往阅读器");a.href="reader/index.html";
      showModal("浏览器无法保存文件",node("p","","请检查本地存储权限及剩余空间，或前往阅读器临时打开文件。"),a);
    }
  }
  async function importDraft(file){
    if(file.size>sizeMax)return notify("草稿超过 30 MB，请拆分后导入。");
    try{
      const raw=(await file.text()).replace(/^\uFEFF/,"");
      const draft=JSON.parse(raw);
      if(!draft||!Array.isArray(draft.slides)||!draft.slides.length||
        (draft.format&&draft.format!=="paperdesk/1")) throw Error("format");
      try{sessionStorage.setItem("paperdesk-import-deck",raw);}
      catch{
        const a=node("a","primary","前往编辑器");a.href=editor+"blank";
        return showModal("请在编辑器中导入",node("p","","浏览器临时存储不足。请进入编辑器，点「打开草稿」选择这个 JSON 文件。"),a);
      }
      location.assign(editor+"import");
    }catch{notify("无法识别草稿，请使用 PaperDesk 导出的 JSON 文件。");}
  }
  for(const selector of ["#pdfFile","#jsonFile"]){
    $(selector).onchange=e=>{const file=e.target.files[0];e.target.value="";handleFile(file,true);};
  }
  let dragDepth=0;
  window.addEventListener("dragenter",e=>{
    if(!e.dataTransfer.types.includes("Files"))return;
    e.preventDefault();dragDepth++;$("#drop").hidden=false;
  });
  window.addEventListener("dragover",e=>{if(e.dataTransfer.types.includes("Files"))e.preventDefault();});
  window.addEventListener("dragleave",()=>{if(--dragDepth<=0){dragDepth=0;$("#drop").hidden=true;}});
  window.addEventListener("drop",e=>{
    e.preventDefault();dragDepth=0;$("#drop").hidden=true;
    if($("#modal").open)closeModal();
    if(e.dataTransfer.files.length!==1)return notify("请一次打开一个文件。");
    handleFile(e.dataTransfer.files[0]);
  });
  $("#help").onclick=()=>{
    const blocks=[["doc","阅读自己的 PDF","选择本机文件，摘录选文、记录页码或下载 Markdown。浏览器数据清理后无法恢复，请及时导出。"],
      ["slide","做一份演示","从空白页或模板开始。保存 JSON 草稿可继续编辑，导出 PPTX 可用 PowerPoint 修改。"],
      ["down","在 Zotero 里使用 AI","将安装包拖入 Zotero 10 的「工具 → 插件」并确认。打开论文，在「模型设置」选择服务。网页示例提供预设回复。"]];
    const rows=blocks.map(([glyph,title,text])=>{const row=node("div","guide"),d=node("div");d.append(node("strong","",title),node("p","",text));row.append(icon(glyph),d);return row;});
    const doc=node("a","","查看完整安装和配置指南 ↗");
    doc.href="https://github.com/Geezer565/zotero-paperdesk/blob/main/docs/guide.md";doc.target="_blank";doc.rel="noopener";
    showModal("使用指南",...rows,doc);setMenu(false);
  };
  function favorite(item,asIcon=false){
    const current=prefs.favorites.includes(item.id);
    const label=current?"取消收藏":"收藏";
    const b=btn(asIcon?"icon"+(current?" saved":""):"star",label+" · "+item.title,"star",()=>{
      prefs.favorites=current?prefs.favorites.filter(k=>k!==item.id):[...prefs.favorites,item.id];
      update();render();
      notify(current?"已取消收藏":"已加入我的收藏");
    });
    b.title=label;b.setAttribute("aria-pressed",current);return b;
  }
  function tile(item){
    const block=node("article","card"),a=link(item),art=node("div","art");
    art.append(deskArt(item.id));const caption=node("div","card-info"),meta=node("div","meta");
    meta.append(icon(item.type==="pdf"?"book":"slide"),item.sub);
    caption.append(node("h3","",item.title),meta);a.append(art,caption);block.append(a,favorite(item));return block;
  }
  function removeFile(item){
    const description=item.type==="slide"?"将移除草稿「"+item.title+"」。已下载的文件会保留。":"将删除「"+item.title+"」的浏览器副本和全部本地笔记。电脑中的原文件会保留。";
    confirmAction("从浏览器移除？",description,"确认移除",async()=>{
      try{
        await transact("readwrite",s=>s.delete(item.id));
        prefs.favorites=prefs.favorites.filter(k=>k!==item.id);delete prefs.recent[item.id];update();
        await refresh();notify(item.type==="slide"?"已移除本地草稿。":"已移除本地副本和笔记。");
      }catch{notify("删除失败，请检查浏览器存储权限。");}
    });
  }
  function time(ts){
    return new Intl.DateTimeFormat("zh-CN",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hour12:false}).format(new Date(ts));
  }
  function row(item){
    const line=node("div","file "+item.type),a=link(item);
    a.title=item.title;a.append(icon(item.type==="pdf"?"doc":"slide"),node("span","title",item.title));
    line.append(a,node("time","",time(item.updated)),favorite(item,true));
    if(item.user)line.append(btn("icon",item.type==="slide"?"移除草稿":"移除文件和笔记","bin",()=>removeFile(item)));
    else line.append(btn("icon","从最近打开移除","close",()=>{delete prefs.recent[item.id];update();render();}));
    return line;
  }
  function recent(){
    return [...documents,...samples.filter(item=>prefs.recent[item.id]).map(i=>({...i,updated:prefs.recent[i.id]}))].sort((a,b)=>b.updated-a.updated);
  }
  function empty(glyph,title,desc,action){
    const v=node("div","empty-state");v.append(icon(glyph),node("strong","",title),node("span","",desc));if(action)v.append(action);return v;
  }
  function render(){
    const search=$("#search").value.trim().toLowerCase();
    const home=view==="home"&&!search;
    const title=search?"搜索结果":views[view];
    document.title=title+" · PaperDesk";
    $("#welcome").hidden=!home;
    $("#subhead").hidden=home;
    $("#subhead h1").textContent=title;
    for(const a of list("#tabs a")){
      if(a.hash==="#"+view&&!search)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");
    }
    const controls=$("#controls");controls.replaceChildren();
    const open=callToAction("打开论文",openPdfPicker,"primary","open");
    const add=link({id:"blank",url:editor+"blank"},"primary");add.append(icon("plus"),"新建演示");
    const load=callToAction("导入草稿",()=>$("#jsonFile").click(),"secondary","up");
    if(search)controls.append(callToAction("清除搜索",resetSearch,"secondary","close"));
    else if(view==="library")controls.append(open);
    else if(view==="slides")controls.append(add,load);
    $("#filters").hidden=!home;
    for(const b of list("[data-filter]"))b.setAttribute("aria-pressed",b.dataset.filter===filter);
    const all=recent(), short=$("#shortcuts");short.replaceChildren();
    short.parentElement.hidden=!all.length;
    for(const item of all.slice(0,4)){
      const a=link(item);a.title=item.title;a.append(icon(item.type==="pdf"?"doc":"slide"),node("span","",item.title));short.append(a);
    }
    const matches=i=>(i.title+" "+(i.sub||"")).toLowerCase().includes(search);
    const selected=i=>search?matches(i):home?filter==="all"||filter===i.type:view==="favorites"?prefs.favorites.includes(i.id):view==="slides"&&i.type==="slide";
    const content=samples.filter(selected);
    const cards=$("#cards"),emptyBox=$("#empty");cards.replaceChildren(...content.map(tile));emptyBox.replaceChildren();
    const files=home?all.slice(0,5):documents.filter(i=>view==="library"&&!search?i.type==="pdf":selected(i));
    $("#sectiontitle").textContent=search?"匹配的示例和模板":view==="slides"?"演示模板":view==="favorites"?"已收藏的示例和模板":"示例与模板";
    $("#latest h2").textContent=home?"最近打开":search?"本地文件":view==="slides"?"已保存的草稿":view==="library"?"本地论文":"已收藏的文件";
    const recentBox=$("#recents");
    recentBox.replaceChildren(...files.map(row));
    $('#latest [data-action="import"]').hidden=!home;
    if(home&&!files.length){
      recentBox.append(callToAction("拖放 PDF 或演示草稿到这里",openFileMenu,"import-zone","up"));
    }
    const noResults=!(files.length||content.length);
    $("#collection").hidden=!content.length&&!noResults;
    $("#sectiontitle").hidden=!content.length;
    $("#latest").hidden=!home&&!files.length;
    if(noResults){
      if(search)emptyBox.append(empty("search","没找到匹配的内容","试试更短的文件名、示例或模板名称。"));
      else if(view==="favorites")emptyBox.append(empty("star","还没有收藏","点击论文或模板旁的星标，就能在这里找到它。",callToAction("回到工作台",()=>location.hash="home","secondary")));
      else emptyBox.append(empty("books","这里将显示你的论文","文件和笔记只保存在当前浏览器中。",callToAction("选择 PDF",()=>$("#pdfFile").click(),"secondary","open")));
    }
    emptyBox.hidden=!noResults;
  }
  function openFileMenu(){
    const actions=node("div","actions");
    actions.append(callToAction("导入草稿",()=>{closeModal();$("#jsonFile").click();},"secondary","up"),
      callToAction("选择 PDF",()=>{closeModal();$("#pdfFile").click();},"primary","open"));
    showModal("打开本地文件",node("p","","支持 PDF 和 PaperDesk 演示草稿。PDF 和笔记将保存在当前浏览器中。"),actions);
  }
  function setMenu(show){
    document.body.classList.toggle("expanded",!!show);$(".scrim").hidden=!show;
    $("#toggle").setAttribute("aria-expanded",mobile.matches?!!show:!prefs.folded);
    $("#toggle").setAttribute("aria-label",mobile.matches?"展开导航":prefs.folded?"展开侧栏":"收起侧栏");
    $("#rail").inert=mobile.matches&&!show;
    $("#application").inert=!!show;
    if(show)$("#rail a").focus();
  }
  $("#toggle").onclick=()=>{
    if(mobile.matches)return setMenu(true);
    document.body.classList.toggle("folded",prefs.folded=!prefs.folded);
    update();setMenu(false);
  };
  $(".scrim").onclick=()=>setMenu(false);
  mobile.addEventListener("change",()=>setMenu(false));
  function searchFocus(){document.body.classList.add("searching");$("#search").focus();$("#search").select();}
  function resetSearch(){$("#search").value="";document.body.classList.remove("searching");render();}
  $("#find").onclick=()=>document.body.classList.contains("searching")?resetSearch():searchFocus();
  $("#search").oninput=render;
  document.addEventListener("keydown",e=>{
    if($("#modal").open)return;
    if(e.key==="Escape"){setMenu(false);resetSearch();$("#search").blur();}
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();setMenu(false);searchFocus();}
  });
  document.addEventListener("click",e=>{
    const target=e.target.closest("button,a");if(!target)return;
    const id=target.dataset.visit;
    if(samples.some(i=>i.id===id)){prefs.recent[id]=Date.now();update();}
    if(target.dataset.filter){filter=target.dataset.filter;render();}
    if(target.dataset.action==="open")openPdfPicker();
    if(target.dataset.action==="import")$("#jsonFile").click();
    if(target.matches("#tabs a,.brand")){
      setMenu(false);if(target.hash===location.hash)route();
    }
  });
  function route(){
    const key=location.hash.slice(1);
    view=Object.hasOwn(views,key)?key:"home";
    filter="all";resetSearch();window.scrollTo(0,0);
  }
  window.addEventListener("hashchange",route);
  window.addEventListener("pageshow",event=>{
    if(event.persisted){prefs=settings();closeModal();refresh();}
  });
  window.addEventListener("storage",e=>{if(e.key===uiKey){prefs=settings();render();}});
  if(navigator.platform.includes("Mac"))$("kbd").textContent="⌘ K";
  document.body.classList.toggle("folded",prefs.folded);
  setMenu(false);route();
  $(".aurora").append(deskArt("hero"));refresh();
})();
