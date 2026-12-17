/* PaperDesk Slides. The deck stays in memory; users choose what to import and save. */
(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const layout=window.PaperDeskLayout;
  const make=(tag,cls,text)=>{
    const el=document.createElement(tag);
    if (cls) el.className=cls;
    if (text!==undefined) el.textContent=text;
    return el;
  };
  const item=(title="",body="",source="",url="")=>({title,body,source,url});
  const examples={
    lab:{title:"组会分享 · 机器人如何学会抓取",slides:[
      item("换一张桌子，机器人还能抓住杯子吗？",
        "示范只来自一张木桌，机械臂可能记住了背景纹理。\n把杯子、光线和相机位置固定，只更换桌面材质。\n观察抓取失败发生在接近、合爪还是抬升阶段。",
        "组会示例 · 实验设计，未使用真实研究数据"),
      item("怎样区分视觉误差和动作误差？",
        "在两种桌面上重复相同的杯子摆放位置。\n记录夹爪闭合前的偏差，再观察杯子是否滑落。\n保留失败录像，逐个位置对照。","示例 · 评测方案"),
      item("哪些证据能支持结论？",
        "对比同一位置下，两种桌面上的抓取表现。\n检查成功率是否掩盖了某个阶段的退化。\n如果只测试两张桌子，结论应限定在这两个场景。","示例 · 讨论提纲"),
      item("下一轮值得验证的问题",
        "换背景之后，模型仍在看杯子吗？\n改用局部图像，是否能改善接近阶段的定位？\n先复查现有失败案例，再决定是否新增训练。","示例 · 后续计划")
    ]},
    defense:{title:"研究答辩 · 小样本动作学习",slides:[
      item("有限示范下的机器人动作学习",
        "研究问题：示范次数固定时，如何分配采集机会？\n评估目标：机器人能否在未见过的位置完成操作？\n答辩结构：问题、方法、实验与局限。","答辩示例 · 请替换为自己的论文内容"),
      item("从失败类型选择下一次示范",
        "先对任务进行分阶段记录。\n对比均匀分配和按失败类型分配两种方案。\n在同等训练预算下，使用独立测试集合评估。","示例 · 方法设计"),
      item("实验能说明什么？",
        "在此填写实际任务数、重复次数与成功标准。\n报告两种方案的配对结果和不确定性。\n用一个成功案例和一个失败案例说明适用条件。","示例 · 请补上真实图表编号和页码"),
      item("贡献与局限",
        "概括论文中证据最充分的一项贡献。\n说明结论适用的物体、机器人与场景。\n提出一个能区分不同解释的后续实验。","示例 · 答辩小结")
    ]},
    blank:{title:"未命名演示",slides:[item()]}
  };
  const keys=["title","body","source","url"];
  const limit=200;
  const copy=deck=>({title:deck.title,slides:deck.slides.map(s=>({...s}))});
  let deck=copy(examples.lab), current=0, part=0, backup=null, dirty=false, working=false;
  let pages=[], counts=[], start=0;
  const pad=n=>String(n).padStart(2,"0");
  const paste=$("paste-dialog");
  function status(text,bad=false){
    $("message").textContent=text;
    $("message").classList.toggle("problem",bad);
  }
  function snapshot(){
    backup={deck:copy(deck),current,part,dirty};
    $("undo").hidden=false;
  }
  function go(index,sub=0){
    current=index;
    part=sub;
    $("deck-title").value=deck.title;
    for(const key of keys) $("slide-"+key).value=deck.slides[current][key];
    refresh(true);
  }
  function outline(scroll){
    const list=$("slide-list"),oldScroll=list.scrollTop,oldLeft=list.scrollLeft;
    const oldFocus=list.contains(document.activeElement);
    list.replaceChildren();
    deck.slides.forEach((slide,i)=>{
      const button=make("button","slide-item");
      button.type="button";
      button.dataset.index=String(i);
      button.setAttribute("aria-current",i===current?"true":"false");
      const name=slide.title.trim()||"未命名页面";
      button.title=name;
      const label=make("span","slide-label");
      const mini=make("span","mini");
      mini.setAttribute("aria-hidden","true");
      mini.append(make("b"));
      const lineCount=slide.body?Math.min(6,slide.body.split(/\n/).length):0;
      for(let j=0;j<lineCount;j++) mini.append(make("i"));
      label.append(mini,make("span","",name+(counts[i]>1?" · "+counts[i]+" 页":"")));
      button.append(make("span","slide-index",pad(i+1)),label);
      button.addEventListener("click",()=>go(i));
      list.append(button);
    });
    list.scrollTop=oldScroll;
    list.scrollLeft=oldLeft;
    if(scroll){
      const btn=list.children[current];
      if(oldFocus) btn.focus({preventScroll:true});
      btn.scrollIntoView({block:"nearest",inline:"nearest"});
    }
    $("slide-count").textContent=deck.slides.length;
    $("move-up").disabled=current===0;
    $("move-down").disabled=current===deck.slides.length-1;
    $("delete-slide").disabled=deck.slides.length===1;
    $("add-slide").disabled=deck.slides.length>=limit;
  }
  function fit(){
    const elements=[$("preview-title"),...$("preview-body").children];
    for(const el of elements){
      el.style.removeProperty("font-size");
      if(el.clientWidth && el.scrollWidth>el.clientWidth){
        const size=parseFloat(getComputedStyle(el).fontSize);
        el.style.fontSize=(size*el.clientWidth/el.scrollWidth*0.97)+"px";
      }
    }
  }
  function preview(){
    const index=start+part;
    const slide=pages[index];
    $("preview-title").textContent=layout.clip(slide.title,34);
    $("preview-body").replaceChildren(...slide.body.split("\n").filter(Boolean).map(line=>make("li","",line)));
    const link=$("preview-link");
    link.textContent=layout.clip(slide.source,45)||(slide.url?"打开原文":"");
    if(slide.url) link.href=slide.url;
    else link.removeAttribute("href");
    link.title=slide.source;
    const num=pad(index+1)+" / "+pad(pages.length);
    $("preview-number").textContent=num;
    $("page-count").textContent=num;
    $("prev-page").disabled=index===0;
    $("next-page").disabled=index===pages.length-1;
    fit();
  }
  function refresh(scroll=false){
    const groups=deck.slides.map(layout.pages);
    pages=groups.flat();
    counts=groups.map(g=>g.length);
    start=counts.slice(0,current).reduce((a,b)=>a+b,0);
    part=Math.min(part,counts[current]-1);
    outline(scroll);
    preview();
    const original=deck.slides[current];
    $("page-tag").textContent="第 "+(current+1)+" 项";
    const lines=groups[current].reduce((sum,g)=>sum+(g.body?g.body.split("\n").length:0),0);
    $("line-count").textContent=lines+" 行 · "+counts[current]+" 页";
    const hints=[];
    if (counts[current]>1) hints.push("已自动分页，当前预览第 "+(part+1)+" / "+counts[current]+" 页。");
    if (["title","source"].some(k=>layout.clip(original[k],k==="title"?34:45)!==original[k].trim().replace(/\s+/g," ")))
      hints.push("标题或来源过长，页面会省略末尾。JSON 草稿保留全文。");
    if(original.url.trim() && !pages[start].url)
      hints.push("链接格式无效，导出时将忽略该链接。");
    if(pages.length>limit) hints.push("分页后超过 200 页，请精简正文或拆为多份文稿。");
    $("warning").textContent=hints.join(" ");
    $("export-btn").disabled=working || pages.length>limit;
  }
  function replace(next,append=false){
    if((append?deck.slides.length:0)+next.slides.length>limit) throw Error("每份草稿最多 200 项。");
    snapshot();
    const index=append?deck.slides.length:0;
    deck=append?{title:deck.title,slides:deck.slides.concat(next.slides)}:next;
    dirty=true;
    go(index);
    status(append?"内容已追加至末尾。":"已载入新文稿，可撤销本次替换。");
  }
  function normalize(raw){
    if(!raw || typeof raw!=="object" || (raw.format && raw.format!=="paperdesk/1") ||
      !Array.isArray(raw.slides) || !raw.slides.length || raw.slides.length>limit)
      throw Error("需要包含 1 至 200 项 slides 的 PaperDesk 草稿。");
    function field(value,max){
      if(value===undefined || value===null) return "";
      if(typeof value!=="string" || value.length>max) throw Error("字段过长或类型错误，请检查标题、正文和链接。");
      return value.replace(/\r\n?/g,"\n").replace(/\x00/g,"");
    }
    const slides=raw.slides.map(s=>{
      if(!s || typeof s!=="object" || Array.isArray(s) || (!("title" in s) && !("body" in s)))
        throw Error("每页至少需要 title 或 body 字段。");
      return item(field(s.title,500),field(s.body,20000),field(s.source,1000),field(s.url,2048));
    });
    return {title:field(raw.title,120)||"未命名演示",slides};
  }
  function parse(text,jsonOnly=false){
    const input=text.replace(/^\uFEFF/,"").trim();
    if(!input) throw Error("请先粘贴文字或 JSON。");
    if(!jsonOnly && input.length>500000) throw Error("内容过长，请分批粘贴或打开 JSON 草稿。");
    if(jsonOnly || input.startsWith("{")){
      let parsed;
      try{parsed=JSON.parse(input);}
      catch{throw Error("JSON 解析失败，请检查是否复制了完整草稿。");}
      return normalize(parsed);
    }
    const slides=input.replace(/\r\n?/g,"\n").split(/\n[ \t]*\n+/).map(chunk=>{
      const [title,...lines]=chunk.trim().split("\n");
      return title.length>80?item("阅读摘录",chunk.trim()):item(title.replace(/^#{1,6}\s+/,""),lines.join("\n"));
    });
    return normalize({title:slides[0].title,slides});
  }

  $("deck-title").addEventListener("input",e=>{deck.title=e.target.value;dirty=true;});
  for(const key of keys) $("slide-"+key).addEventListener("input",e=>{
    deck.slides[current][key]=e.target.value;
    if(key==="body") part=layout.pages(deck.slides[current]).length-1;
    dirty=true;
    refresh();
    status("已编辑 · 可保存 JSON 草稿");
  });
  $("prev-page").onclick=()=>part>0?go(current,part-1):go(current-1,counts[current-1]-1);
  $("next-page").onclick=()=>part<counts[current]-1?go(current,part+1):go(current+1);
  $("add-slide").onclick=()=>{
    snapshot();
    deck.slides.splice(current+1,0,item());
    dirty=true;
    go(current+1);
    status("已插入空白页。");
    $("slide-title").focus();
  };
  $("delete-slide").onclick=()=>{
    snapshot();
    deck.slides.splice(current,1);
    dirty=true;
    go(Math.min(current,deck.slides.length-1));
    status("已删除，可撤销。");
  };
  for(const [id,delta] of [["move-up",-1],["move-down",1]]) $(id).onclick=()=>{
    snapshot();
    const [slide]=deck.slides.splice(current,1);
    deck.slides.splice(current+delta,0,slide);
    dirty=true;
    go(current+delta,part);
    status("已调整顺序。");
  };
  $("undo").onclick=()=>{
    if(!backup) return;
    const state=backup;
    backup=null;
    $("undo").hidden=true;
    deck=state.deck;
    dirty=state.dirty;
    go(state.current,state.part);
    status("已撤销上次结构改动。");
  };
  $("template").onchange=e=>{
    const sample=examples[e.target.value];
    e.target.value="";
    if(sample) replace(copy(sample));
  };
  $("paste-btn").onclick=()=>{
    $("paste-error").textContent="";
    paste.showModal();
    $("paste-input").focus();
  };
  $("paste-cancel").onclick=()=>paste.close();
  for(const id of ["paste-append","paste-apply"]) $(id).onclick=()=>{
    try {
      replace(parse($("paste-input").value),id==="paste-append");
      $("paste-input").value="";
      paste.close();
    } catch(e) { $("paste-error").textContent=e.message; }
  };
  $("import-btn").onclick=()=>$("import-file").click();
  $("import-file").onchange=async e=>{
    const file=e.target.files[0];
    if(!file) return;
    e.target.value="";
    try {
      // Allow a full 200-item draft even when JSON escapes every input character.
      if(file.size>30000000) throw Error("草稿文件超过 30 MB，请拆分后再载入。");
      replace(parse(await file.text(),true));
    } catch(err){status(err.message,true);}
  };
  $("save-json").onclick=()=>{
    const json=JSON.stringify({format:"paperdesk/1",...deck},null,2);
    const a=make("a");
    const url=URL.createObjectURL(new Blob([json],{type:"application/json;charset=utf-8"}));
    a.href=url;
    a.download=(deck.title.trim().replace(/[\\/:*?"<>|\x00-\x1f]/g,"_").slice(0,90)||"PaperDesk")+".json";
    document.body.append(a);
    a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),12000);
    dirty=false;
    status("已请求下载 JSON 草稿。");
  };
  $("export-btn").onclick=async()=>{
    if(working || pages.length>limit) return;
    working=true;
    $("export-btn").disabled=true;
    status("正在本机生成 PPTX…");
    try {
      if(typeof window.PaperDeskPPTX?.exportDeck!=="function") throw Error("导出组件未加载，请检查离线包是否完整。");
      const output=layout.paginate(deck);
      await window.PaperDeskPPTX.exportDeck(output);
      status("已生成 "+output.slides.length+" 页 PPTX。");
    } catch(err) { status(err.message || "生成失败，请检查离线包。",true); }
    finally {working=false;$("export-btn").disabled=pages.length>limit;}
  };
  window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue=true;}});
  if(typeof ResizeObserver==="function") new ResizeObserver(fit).observe($("preview"));
  else window.addEventListener("resize",fit);
  const embedded=$("paperdesk-import").content.textContent.trim();
  if(embedded){
    try {
      const raw=new TextDecoder().decode(Uint8Array.from(atob(embedded),c=>c.charCodeAt(0)));
      deck=parse(raw,true);
      status("已载入 Zotero 汇报稿。修改后请保存草稿或导出 PPTX。");
    } catch {
      deck=copy(examples.blank);
      status("无法读取内嵌稿件，请从 Zotero 重新导出。",true);
    }
  } else status("当前为组会示例。粘贴文献内容或从空白文稿开始。");
  go(0);
})();
