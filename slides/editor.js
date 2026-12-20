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
  const colors=["iris","night","pine"];
  const copy=deck=>({...deck,slides:deck.slides.map(s=>({...s}))});
  const web=/^https?:$/.test(location.protocol)&&!document.getElementById("paperdesk-licenses");
  let stored=null;
  let deck=copy(examples.lab), current=0, part=0, backup=null, dirty=false, working=false;
  let pages=[], counts=[], start=0;
  const pad=n=>String(n).padStart(2,"0");
  const paste=$("paste-dialog");
  const themes=document.querySelectorAll(".themes button");
  const playing=()=>document.body.classList.contains("playing");
  function palette(){
    const active=deck.theme||"iris";
    document.body.dataset.palette=active;
    themes.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.theme===active)));
  }
  themes.forEach(b=>b.onclick=()=>{
    if((deck.theme||"iris")===b.dataset.theme)return;
    deck.theme=b.dataset.theme;
    dirty=true;palette();
    status("已切换全稿配色。");
  });
  function status(text,bad=false){
    $("message").textContent=text;
    $("message").classList.toggle("problem",bad);
  }
  function snapshot(){
    backup={deck:copy(deck),current,part,dirty,stored};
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
    let offset=0;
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
      const heading=make("b");
      heading.style.width=Math.max(26,Math.min(82,4.6*name.length))+"%";
      mini.append(heading);
      const bars=make("span","mini-lines");
      for(const line of pages[offset].body.split("\n").filter(Boolean)){
        const bar=make("i");
        bar.style.width=Math.min(100,Math.max(16,100*line.replace(/[\u0000-\u007F]/g,"").length/36+line.replace(/[^\u0000-\u007F]/g,"").length*100/72))+"%";
        bars.append(bar);
      }
      offset+=counts[i];
      mini.append(bars);
      label.append(mini,make("span","caption",name+(counts[i]>1?" · "+counts[i]+" 页":"")));
      button.append(make("span","slide-index",pad(i+1)),label);
      button.addEventListener("click",()=>{
        go(i);
        if(matchMedia("(max-width:980px)").matches) $("stage").scrollIntoView({block:"start"});
      });
      list.append(button);
    });
    list.scrollTop=oldScroll;
    list.scrollLeft=oldLeft;
    if(scroll){
      const btn=list.children[current];
      if(oldFocus) btn.focus({preventScroll:true});
      if(matchMedia("(max-width:1179px)").matches){
        const left=btn.getBoundingClientRect().left-list.getBoundingClientRect().left;
        if(left<0||left+btn.offsetWidth>list.clientWidth) list.scrollLeft+=left-12;
      } else btn.scrollIntoView({block:"nearest",inline:"nearest"});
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
    $("preview-label").textContent=layout.clip(deck.title,36)||"学术报告";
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
    palette();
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
    deck=append?{...deck,slides:deck.slides.concat(next.slides)}:next;
    if(!append)stored=null;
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
    const result={title:field(raw.title,120)||"未命名演示",slides};
    if(colors.includes(raw.theme))result.theme=raw.theme;
    return result;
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

  $("deck-title").addEventListener("input",e=>{deck.title=e.target.value;dirty=true;preview();});
  for(const key of keys) $("slide-"+key).addEventListener("input",e=>{
    deck.slides[current][key]=e.target.value;
    if(key==="body") part=layout.pages({body:e.target.value.slice(0,e.target.selectionStart)}).length-1;
    dirty=true;
    refresh();
    status("已编辑 · 请保存草稿");
  });
  $("prev-page").onclick=()=>part>0?go(current,part-1):go(current-1,counts[current-1]-1);
  $("next-page").onclick=()=>part<counts[current]-1?go(current,part+1):go(current+1);
  $("add-slide").onclick=()=>{
    snapshot();
    deck.slides.splice(current+1,0,item());
    dirty=true;
    go(current+1);
    status("已插入空白页。");
    wide(false);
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
    stored=state.stored;
    dirty=state.dirty;
    go(state.current,state.part);
    status("已撤销上次结构改动。");
  };
  $("template").onchange=e=>{
    const sample=examples[e.target.value];
    e.target.value="";
    if(sample) replace(copy(sample));
  };
  function wide(on){
    document.body.classList.toggle("wide",on);
    const b=$("toggle-editor");
    b.setAttribute("aria-expanded",String(!on));
    b.title=on?"展开编辑栏":"收起编辑栏";
    b.setAttribute("aria-label",b.title);
  }
  $("toggle-editor").onclick=()=>wide(!document.body.classList.contains("wide"));
  $("aspect").onclick=()=>{
    const exact=document.body.classList.toggle("exact");
    const button=$("aspect");
    button.setAttribute("aria-pressed",String(exact));
    button.textContent=exact?"大字":"16:9";
    button.title=exact?"切换到大字阅读":"查看 16:9 幻灯片";
  };
  for(const id of ["title","body","link"]) $("preview-"+id).onclick=e=>{
    if(playing()||e.currentTarget.hasAttribute("href"))return;
    wide(false);
    const field=$("slide-"+(id==="link"?"source":id));
    field.focus();
    if(id==="body"&&e.target.tagName==="LI"){
      const str=field.value, needle=e.target.textContent;
      const pos=str.indexOf(needle);
      if(pos>=0) field.setSelectionRange(pos,pos+needle.length);
    }
  };
  const stage=$("stage");
  function exitStage(){
    document.body.classList.remove("playing");
    if(document.fullscreenElement===stage)document.exitFullscreen().catch(()=>{});
    $("present").focus({preventScroll:true});
  }
  $("stop").onclick=exitStage;
  $("present").onclick=async()=>{
    document.body.classList.add("playing");
    $("stop").focus({preventScroll:true});
    if(stage.requestFullscreen)try {await stage.requestFullscreen();} catch { /* Keep window mode. */ }
  };
  document.addEventListener("fullscreenchange",()=>{
    if(!document.fullscreenElement&&playing())exitStage();
  });
  document.addEventListener("keydown",e=>{
    if(e.isComposing||paste.open||$("save-dialog").open)return;
    if(playing()&&e.key==="Escape"){exitStage();return;}
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="s"){
      e.preventDefault();$("save-choice").click();return;
    }
    if(e.ctrlKey||e.metaKey||e.altKey||e.target.closest("textarea,input,select"))return;
    if(!playing()&&!e.target.closest(".workspace, .outline"))return;
    const next=["ArrowRight","PageDown"].includes(e.key);
    const prev=["ArrowLeft","PageUp"].includes(e.key);
    if(next||prev){
      e.preventDefault();
      $(next?"next-page":"prev-page").click();
    }
  });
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
  function localDeck(id,value){
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open("paperdesk-web-v1",1);
      req.onupgradeneeded=()=>req.result.createObjectStore("files",{keyPath:"id"});
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const db=req.result,tx=db.transaction("files",value?"readwrite":"readonly"),files=tx.objectStore("files");
        const get=files.get(id);
        let result;
        get.onsuccess=()=>{
          const current=get.result;
          if(!value){result=current;return;}
          // Never overwrite a PDF or another tab's newer edits.
          if((!stored&&current)||(stored&&(!current||current.kind!=="deck"||current.updated!==stored.updated))){
            tx.abort();return;
          }
          result={id,kind:"deck",name:value.title||"未命名演示",deck:value,updated:Date.now()};
          files.put(result);
        };
        tx.onabort=()=>reject(tx.error||Error("changed"));
        tx.oncomplete=()=>resolve(result);
        db.close();
      };
    });
  }
  $("save-choice").onclick=()=>web?$("save-dialog").showModal():$("save-json").click();
  $("save-cancel").onclick=()=>$("save-dialog").close();
  $("save-local").onclick=async()=>{
    if(!web)return;
    $("save-local").disabled=true;
    try{
      const id=stored?.id||crypto.randomUUID();
      const saved=await localDeck(id,copy(deck));
      stored={id,updated:saved.updated};
      history.replaceState(null,"",location.pathname+"#draft="+id);
      dirty=false;backup=null;$("undo").hidden=true;
      status("已存入工作台，可在「演示文稿」中继续编辑。");
    }catch(error){
      if(error.message==="changed"){stored=null;status("原稿已被改动或移除。再次保存将创建副本。",true);}
      else status("浏览器暂时无法保存，请下载 JSON 草稿。",true);
    }finally{$("save-local").disabled=false;$("save-dialog").close();}
  };
  $("save-json").onclick=()=>{
    $("save-dialog").close();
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
      await window.PaperDeskPPTX.exportDeck({...output,theme:deck.theme});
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
  } else {
    const mode=new URLSearchParams(location.search).get("template");
    if(!document.getElementById("paperdesk-licenses")){
      $("home").href="../";
      $("home").hidden=false;
    }
    const draftId=new URLSearchParams(location.hash.slice(1)).get("draft");
    if(web&&draftId){
      deck=copy(examples.blank);
      document.querySelector("main").inert=true;
      document.querySelector("header").inert=true;
      localDeck(draftId).then(row=>{
        if(row?.kind!=="deck")throw Error("not found");
        deck=normalize(row.deck);stored={id:row.id,updated:row.updated};
        go(0);status("已打开工作台草稿。");
      }).catch(()=>status("未找到这份草稿，请回到工作台或打开 JSON 文件。",true))
      .finally(()=>{document.querySelector("main").inert=false;document.querySelector("header").inert=false;});
    } else if(mode==="demo"||mode==="import"){
      const key=mode==="demo"?"paperdesk-demo-deck":"paperdesk-import-deck";
      try {
        deck=parse(sessionStorage.getItem(key)||"",true);
        sessionStorage.removeItem(key);
        dirty=mode==="demo";
        status("已载入稿件，点击预览文字可编辑。");
      } catch {
        deck=copy(examples.blank);
        status("未找到临时稿件，请重新打开草稿。",true);
      }
    } else {
      if(Object.hasOwn(examples,mode))deck=copy(examples[mode]);
      status("点击预览文字可编辑。");
    }
  }
  go(0);
})();
