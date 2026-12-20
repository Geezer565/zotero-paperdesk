(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const small=matchMedia("(max-width: 860px)");
  let db, record, pdf, docTask, painting, resizeTimer, toastTimer, modulePromise, cmapPromise;
  let revision=0, generation=0, page=1, zoom=1, quote="", draftPage=1, persistent=false;
  const say=text=>{
    $("message").textContent=text;$("message").hidden=false;
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("message").hidden=true,3800);
  };
  const showNotes=open=>{
    $("notes").hidden=!open;
    $("toggle").setAttribute("aria-expanded",String(open));
  };
  function download(file,name){
    const url=URL.createObjectURL(file);
    const a=document.createElement("a");
    a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),15000);
  }
  function storage(){
    if(db)return Promise.resolve(db);
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open("paperdesk-web-v1",1);
      req.onupgradeneeded=()=>req.result.createObjectStore("files",{keyPath:"id"});
      req.onerror=()=>reject(req.error);
      req.onblocked=()=>reject(Error("storage blocked"));
      req.onsuccess=()=>{
        db=req.result;
        db.onversionchange=()=>{db.close();db=undefined;};
        resolve(db);
      };
    });
  }
  // Read/modify inside one transaction. Do not restore a record deleted from the dashboard.
  async function edit(id,change){
    const connection=await storage();
    return new Promise((resolve,reject)=>{
      const tx=connection.transaction("files",change?"readwrite":"readonly");
      const store=tx.objectStore("files");
      const req=store.get(id);
      let next;
      req.onsuccess=()=>{
        next=req.result;
        if(!next||!change)return;
        next={...next,updated:Date.now(),...change(next)};
        store.put(next);
      };
      tx.oncomplete=()=>resolve(next);
      tx.onabort=()=>reject(tx.error);
    });
  }
  async function update(change){
    if(!record)return;
    const id=record.id;
    if(!persistent){Object.assign(record,change(record));return;}
    try{
      const next=await edit(id,change);
      if(id!==record?.id)return;
      if(!next){clearReader("这篇论文已被移除。");return;}
      record=next;
    }catch{
      if(id!==record?.id)return;
      persistent=false;Object.assign(record,change(record));
      say("浏览器存储不可用，请在关闭前导出笔记。");
    }
  }
  function clearReader(info){
    generation++;revision++;
    painting?.cancel();docTask?.destroy().catch(()=>{});
    record=pdf=docTask=painting=null;persistent=false;
    $("empty").hidden=false;
    $("intro").textContent="打开一篇论文";
    $("instruction").textContent=info;
    for(const k of ["viewer","notes","toggle","open","quote"])$(k).hidden=true;
    $("file-name").textContent="论文阅读";$("entries").replaceChildren();
    $("sheet").replaceChildren();$("memo").value="";
    history.replaceState(null,"",location.pathname);
  }
  // CMap requests can only read known assets in the packaged local map.
  class LocalData{
    async fetch({kind,filename}){
      if(kind!=="cMapUrl")throw Error("Optional PDF asset unavailable");
      cmapPromise??=fetch("vendor/cmaps.json",{credentials:"omit",redirect:"error"}).then(r=>r.json());
      const maps=await cmapPromise;
      if(!Object.hasOwn(maps,filename))throw Error("Unsupported CMap");
      return Uint8Array.from(atob(maps[filename]),c=>c.charCodeAt(0));
    }
  }
  function locationText(){
    if(!$("memo").value.trim())draftPage=page;
    $("location").textContent="记录到第 "+draftPage+" 页"+(persistent?"":" · 仅本次打开");
  }
  function failed(reason){
    $("sheet").hidden=true;$("failure").hidden=false;
    $("reason").textContent=reason;
    $("quote").hidden=true;
  }
  async function draw(top=false){
    if(!pdf)return;
    const tick=++revision, number=page;
    painting?.cancel();$("quote").hidden=true;
    $("page").value=page;$("total").textContent="/ "+pdf.numPages;
    $("scale").textContent=Math.round(zoom*100)+"%";
    $("prev").disabled=page<=1;$("next").disabled=page>=pdf.numPages;
    $("minus-zoom").disabled=zoom<=.6;$("plus-zoom").disabled=zoom>=2.5;
    locationText();
    const sheet=$("sheet"), box=$("scroll");
    try{
      const p=await pdf.getPage(number);
      if(tick!==revision)return;
      const base=p.getViewport({scale:1});
      const free=box.clientWidth-parseFloat(getComputedStyle(box).paddingLeft)*2;
      const scale=Math.min(1400,Math.max(160,free-2))*zoom/base.width;
      const vp=p.getViewport({scale});
      const ratio=Math.min(devicePixelRatio||1.25,Math.sqrt(12000000/(vp.width*vp.height)),8000/Math.max(vp.width,vp.height));
      const canvas=document.createElement("canvas");
      canvas.width=Math.floor(vp.width*ratio);canvas.height=Math.floor(vp.height*ratio);
      const layer=document.createElement("div");layer.className="textLayer";
      layer.style.setProperty("--total-scale-factor",String(scale*(p.userUnit||1)));
      layer.style.setProperty("--scale-factor",String(scale));
      sheet.style.width=vp.width+"px";sheet.style.height=vp.height+"px";
      sheet.replaceChildren(canvas,layer);
      $("failure").hidden=true;sheet.hidden=false;
      if(top)box.scrollTo(0,0);
      const task=painting=p.render({canvas,viewport:vp,transform:[ratio,0,0,ratio,0,0]});
      await task.promise;
      if(tick!==revision)return;
      painting=null;
      try{
        const {TextLayer}=await modulePromise;
        await new TextLayer({container:layer,viewport:vp,textContentSource:p.streamTextContent()}).render();
      }catch{/* A scanned or damaged text layer must not hide the rendered page. */}
    }catch{
      if(tick===revision)failed("本页无法渲染，请换页或下载后在本地查看。");
    }
  }
  function go(n){
    if(!pdf||!Number.isInteger(n)||n<1||n>pdf.numPages){$("page").value=page;return;}
    page=n;draw(true);update(()=>({page:n}));
  }
  async function load(item,saved){
    const current=++generation;
    revision++;painting?.cancel();docTask?.destroy().catch(()=>{});
    record=item;persistent=saved;pdf=docTask=painting=null;page=draftPage=1;zoom=1;
    $("empty").hidden=true;$("viewer").hidden=false;$("open").hidden=false;
    $("toggle").hidden=false;showNotes(!small.matches);
    $("file-name").textContent=item.name;$("file-name").title=item.name;
    $("memo").value="";$("page").value=1;$("scale").textContent="100%";$("total").textContent="";
    for(const k of ["prev","next","minus-zoom","plus-zoom"])$(k).disabled=true;
    locationText();list();failed("正在读取 PDF…");$("download-pdf").hidden=true;
    $("sheet").replaceChildren();
    try{
      modulePromise??=import("./vendor/pdf.min.mjs");
      const engine=await modulePromise;
      if(current!==generation)return;
      engine.GlobalWorkerOptions.workerSrc=new URL("vendor/pdf.worker.min.mjs",location.href).href;
      const data=await item.file.arrayBuffer();
      if(current!==generation)return;
      const task=docTask=engine.getDocument({data,useWasm:false,useSystemFonts:true,
        useWorkerFetch:false,BinaryDataFactory:LocalData,isEvalSupported:false,enableXfa:false,
        maxImageSize:40000000});
      const result=await task.promise;
      if(current!==generation)return;
      pdf=result;
      page=Math.max(1,Math.min(pdf.numPages,item.page|0));draw(true);
      if(saved)update(()=>({page}));
    }catch(error){
      if(current!==generation)return;
      failed(error?.name==="PasswordException"?"这份 PDF 有密码保护，请解锁后重新打开。":
        "无法在此浏览器中读取。请用新版浏览器访问网站，或下载原文查看。");
    }finally{if(current===generation)$("download-pdf").hidden=false;}
  }
  async function openFile(file){
    if(!file)return;
    if(!/\.pdf$/i.test(file.name)||!(await file.slice(0,1024).text()).includes("%PDF-")){
      say("请选择有效的 PDF 文件。");return;
    }
    if((!persistent&&record?.notes?.length||$("memo").value.trim())&&!confirm("有尚未保存的内容，仍要切换论文吗？"))return;
    const item={id:crypto.randomUUID(),file,name:file.name,page:1,updated:Date.now(),notes:[]};
    let saved=false;
    try{
      const connection=await storage();
      await new Promise((resolve,reject)=>{
        const tx=connection.transaction("files","readwrite");
        tx.objectStore("files").add(item);
        tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
      });
      saved=true;
      history.replaceState(null,"",location.pathname+"#id="+encodeURIComponent(item.id));
    }catch{
      say("当前浏览器未能保存文件。本次可阅读，关闭前请导出笔记。");
      history.replaceState(null,"",location.pathname);
    }
    load(item,saved);
  }
  const listOf=row=>Array.isArray(row?.notes)?row.notes:[];
  function list(){
    const root=$("entries");root.replaceChildren();
    const notes=listOf(record);
    $("count").textContent=notes.length||"";
    $("copy-notes").disabled=$("download").disabled=$("make-deck").disabled=!notes.length;
    for(const note of notes){
      const card=document.createElement("article"), row=document.createElement("div");
      const jump=document.createElement("button"), del=document.createElement("button"), text=document.createElement("p");
      jump.textContent="第 "+note.page+" 页";text.textContent=note.text;del.textContent="删除";
      jump.onclick=()=>{if(small.matches)showNotes(false);go(note.page);};
      del.onclick=async()=>{
        if(!confirm("删除这条笔记？"))return;
        await update(r=>({notes:listOf(r).filter(n=>n.id!==note.id)}));list();
      };
      row.append(jump,del);card.append(row,text);root.append(card);
    }
  }
  async function save(text,n){
    if(!record||!text)return;
    const entry={id:crypto.randomUUID(),page:n,text};
    await update(r=>({notes:[entry,...listOf(r)]}));
    list();$("entries").scrollTop=0;
    if(record){locationText();say(persistent?"已保存到第 "+n+" 页":"本次笔记已更新，关闭前请导出。");}
  }
  $("add").onclick=()=>{
    const text=$("memo").value.trim();
    if(!text){$("memo").focus();say("先写一点内容。");return;}
    $("memo").value="";save(text,draftPage);
  };
  $("memo").oninput=locationText;
  const markdown=()=>["# "+record.name.replace(/\.pdf$/i,""),...listOf(record).slice().reverse()
    .map(n=>"## 第 "+n.page+" 页\n\n"+n.text)].join("\n\n")+"\n";
  $("copy-notes").onclick=async()=>{
    try{await navigator.clipboard.writeText(markdown());say("已复制 Markdown。");}
    catch{say("复制权限不可用，请导出 Markdown。");}
  };
  $("download").onclick=()=>download(new Blob([markdown()],{type:"text/markdown;charset=utf-8"}),record.name.replace(/\.pdf$/i,"")+".md");
  $("download-pdf").onclick=()=>download(record.file,record.name);
  $("make-deck").onclick=()=>{
    if(!record)return;
    const notes=listOf(record).slice().reverse().sort((a,b)=>a.page-b.page);
    if(notes.length>200||notes.some(n=>n.text.length>20000)){
      say("笔记过长，请先导出 Markdown，分批粘贴到演示文稿。");return;
    }
    if($("memo").value.trim()){say("请先保存正在编辑的笔记。");$("memo").focus();return;}
    const title=record.name.replace(/\.pdf$/i,"").slice(0,120);
    const slides=notes.map(n=>({
      title:"第 "+n.page+" 页 · 阅读笔记",body:n.text,source:"PDF p. "+n.page+" · "+title,
      url:persistent?new URL("index.html#id="+encodeURIComponent(record.id)+"&page="+n.page,location.href).href:""
    }));
    try{
      sessionStorage.setItem("paperdesk-demo-deck",JSON.stringify({title,slides,format:"paperdesk/1"}));
      location.assign("../slides/index.html?template=demo");
    }catch{say("浏览器临时空间不足，请复制笔记后导入演示文稿。");}
  };
  $("prev").onclick=()=>go(page-1);$("next").onclick=()=>go(page+1);
  $("page").onfocus=e=>e.target.select();
  $("page").onchange=e=>go(Number(e.target.value));
  $("page").onkeydown=e=>{if(e.key==="Enter")e.target.blur();};
  $("fit-zoom").onclick=()=>{zoom=1;draw();};
  for(const [id,step] of [["plus-zoom",.2],["minus-zoom",-.2]]){
    $(id).onclick=()=>{zoom=Math.max(.6,Math.min(2.5,Math.round((zoom+step)*10)/10));draw();};
  }
  $("toggle").onclick=()=>showNotes($("notes").hidden);
  $("hide").onclick=()=>showNotes(false);
  $("open").onclick=$("choose").onclick=()=>$("picker").click();
  $("picker").onchange=e=>{const f=e.target.files[0];e.target.value="";openFile(f);};
  document.addEventListener("selectionchange",()=>{
    const sel=getSelection();
    if(!sel?.isCollapsed&&$("sheet").contains(sel?.anchorNode)&&$("sheet").contains(sel?.focusNode)){
      quote=sel.toString().trim();
      $("quote").hidden=!quote;return;
    }
    $("quote").hidden=true;
  });
  $("quote").onmousedown=e=>e.preventDefault();
  $("quote").onclick=()=>{
    if(!quote)return;
    if(quote.length>16000){say("选文过长，请分段摘录。");return;}
    save(quote,page);getSelection().removeAllRanges();showNotes(true);
  };
  document.addEventListener("keydown",e=>{
    if(!pdf||e.altKey||e.ctrlKey||e.metaKey||/INPUT|TEXTAREA/.test(e.target.tagName))return;
    if(e.key==="ArrowLeft")go(page-1);
    if(e.key==="ArrowRight")go(page+1);
    if(e.key==="Escape")showNotes(false);
  });
  document.addEventListener("dragover",e=>{
    if(!e.dataTransfer.types.includes("Files"))return;
    e.preventDefault();$("drag").hidden=false;
  });
  document.addEventListener("dragleave",e=>{if(!e.relatedTarget)$("drag").hidden=true;});
  document.addEventListener("drop",e=>{
    e.preventDefault();$("drag").hidden=true;openFile(e.dataTransfer.files[0]);
  });
  let width=0;
  new ResizeObserver(()=>{
    if($("scroll").clientWidth===width)return;
    width=$("scroll").clientWidth;
    clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>draw(),120);
  }).observe($("scroll"));
  window.addEventListener("beforeunload",e=>{
    if($("memo").value.trim()){e.preventDefault();e.returnValue=true;}
  });
  async function restore(){
    const params=new URLSearchParams(location.hash.slice(1));
    const id=params.get("id")||new URLSearchParams(location.search).get("id");
    if(!id)return;
    try{
      const item=await edit(id);
      if(item?.file instanceof Blob){
        const requested=Number(params.get("page"));
        if(Number.isInteger(requested)&&requested>0)item.page=requested;
        history.replaceState(null,"",location.pathname+"#id="+encodeURIComponent(id));
        await load(item,true);
      }
      else clearReader("这份论文已移除或不在此浏览器，请重新选择。");
    }catch{clearReader("浏览器无法读取已保存的文件，请重新选择。");}
  }
  window.addEventListener("pageshow",e=>{if(e.persisted)restore();});
  window.addEventListener("focus",async()=>{
    if(!persistent||!record)return;
    const id=record.id;
    try{
      const latest=await edit(id);
      if(record?.id!==id)return;
      if(!latest){clearReader("这篇论文已被移除。");return;}
      record=latest;list();
    }catch{/* Keep the open document available on storage failure. */}
  });
  restore();
})();
