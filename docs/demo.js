/* A simulated reader. No provider requests, local vault access or persistent note storage. */
(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const select=q=>document.querySelector(q);
  const controls=[...document.querySelectorAll("[data-view]")];
  const prompts=[...document.querySelectorAll("[data-query]")];
  const small=matchMedia("(max-width: 940px)");
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const examples={
    explain:{
      question:"为什么预测八步，却只执行两步？",
      answer:"就像伸手去拿一个正在移动的方块。机器人先想好接下来的八步，走完前两步就再看一眼，按方块的新位置重新规划。\n\n八步是预测的长度，两步是实际执行的长度。"
    },
    translate:{
      question:"这段英文如何翻译？",
      answer:"每次更新时，策略都会预测八个动作。机器人执行前两个动作，然后依据新的观测重新规划。\n\n这里的 policy 指根据观测决定动作的策略。"
    },
    diagram:{
      question:"图 1 里，两排色块为何错开？",
      answer:"深紫色表示实际执行的两步，浅紫色表示只预测、尚未执行的六步。\n\n第二排从第三步的位置开始。此时机器人收到了新观测，可以重新决定后面的动作。",
      anchor:"figure"
    },
    evidence:{
      question:"这段话能证明两步是最佳选择吗？",
      answer:"还不能。原文和图 1 只展示了预测八步、执行两步的做法。\n\n若要证明两步更好，还需在相同任务中对比不同执行长度，并给出成功率等测量结果。",
      anchor:"figure"
    },
    camera:{
      question:"新的观测从哪里来？",
      answer:"相机在每个控制步提供一张新的桌面图像。机器人执行完两步后，会利用更新的观测规划下一组动作。\n\n相机的帧率和模型的推理时间在这段示例中没有给出。"
    }
  };
  const records=new Map();
  let current="explain", factor=1;
  const scales=[80,100,120,140];
  const message=s=>{$("status").textContent=s;};
  const show=view=>{
    document.body.dataset.pane=view;
    const tab=view==="read"?"ask":view;
    controls.forEach(b=>b.setAttribute("aria-current",String(b.dataset.view===(b.closest("nav")?view:tab))));
    $("ask").hidden=tab!=="ask";
    $("notes-pane").hidden=tab!=="notes";
  };
  function locate(id){
    show("read");
    const target=$(id);
    target.classList.remove("focused");
    target.scrollIntoView({block:"center",behavior:reduced.matches?"instant":"smooth"});
    requestAnimationFrame(()=>requestAnimationFrame(()=>target.classList.add("focused")));
  }
  function update(){
    const saved=records.has(current);
    select("#save span").textContent=saved?"查看笔记":"存入笔记";
    $("save").classList.toggle("active",saved);
    document.querySelectorAll(".count").forEach(el=>{el.textContent=records.size||"";});
    $("all-slides").hidden=!records.size;
  }
  function ask(key){
    current=key;
    show("ask");
    prompts.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.query===key)));
    $("question").textContent=examples[key]?.question||"这条问题还没有示例回答";
    $("answer").textContent=examples[key]?.answer||"这里仅演示预设问答。可以点上方的「翻译」「讲直觉」「读图」或「查证据」，也可以试问「相机看到了什么？」";
    $("actions").hidden=!key;
    message("示例回复 · 不调用在线模型");
    update();
    if (!small.matches && key==="diagram") locate("figure");
    if (!small.matches && key=== "translate") locate("passage");
    if (select("#ask .scroll").scrollHeight>select("#ask .scroll").clientHeight) {
      $("response").scrollIntoView({block:"nearest"});
    }
  }
  function detectQuestion(input){
    if(/翻译|译文|中文|英文|policy|translate|怎么译/i.test(input))return "translate";
    if(/证据|最优|最佳|成功率|实验|证明|对比|局限|evidence/i.test(input))return "evidence";
    if(/读图|插图|图\s*(?:一|1)|色块|第[二2]排|紫色|示意图|figure/i.test(input))return "diagram";
    if(/相机|摄像|观测|camera/i.test(input))return "camera";
    if(/直觉|预测.{0,8}(?:步骤|动作|步)|为什么.{0,8}(?:二|2|两|8|八)步|(?:重|再)新?规划|执行.{0,4}步|replan/i.test(input))return "explain";
    return null;
  }
  function renderNotes(){
    const list=$("records");
    list.replaceChildren();
    if (!records.size){
      const empty=document.createElement("p");
      empty.textContent="在问答下方点「存入笔记」，可把多条回答合成一份汇报。";
      list.append(empty);
    }
    for (const [key,entry] of records){
      const row=document.createElement("section");
      const title=document.createElement("h3"),body=document.createElement("p"),bar=document.createElement("div");
      title.textContent=entry.question;
      body.textContent=entry.answer;
      const source=document.createElement("button"),remove=document.createElement("button");
      source.textContent="查看第 2 页";
      source.className="text-btn";
      source.onclick=()=>locate(entry.anchor||"passage");
      remove.textContent="移除";
      remove.onclick=()=>{records.delete(key);update();renderNotes();};
      bar.append(source,remove);
      row.append(title,body,bar);
      list.append(row);
    }
  }
  function present(entries){
    const deck={format:"paperdesk/1",title:"机器人动作预测 · 研读示例",slides:entries.map(entry=>({
      title:entry.question,body:entry.answer,source:"PaperDesk 研读示例 · 第 2 页"+(entry.anchor?" · 图 1":""),
      url:location.protocol==="https:"?location.origin+location.pathname+"#"+(entry.anchor||"passage"):""
    }))};
    const payload=JSON.stringify(deck);
    try {
      if(location.protocol==="file:")throw Error("Local files may not share sessionStorage");
      sessionStorage.setItem("paperdesk-demo-deck",payload);
      location.assign("../slides/index.html?template=demo");
    } catch {
      $("transfer").value=payload;
      $("fallback").showModal();
      $("transfer").select();
    }
  }
  function zoom(delta){
    factor=delta?Math.min(scales.length-1,Math.max(0,factor+delta)):1;
    select("article").dataset.scale=scales[factor];
    $("scale").textContent=scales[factor]+"%";
    $("less").disabled=!factor;
    $("more").disabled=factor===scales.length-1;
  }
  controls.forEach(b=>{b.onclick=()=>show(b.dataset.view);});
  prompts.forEach(b=>{b.onclick=()=>ask(b.dataset.query);});
  $("quote-text").textContent=$("passage").textContent;
  $("passage").onclick=$("pick").onclick=()=>ask("explain");
  $("locate").onclick=()=>locate("passage");
  $("ref").onclick=()=>locate(examples[current].anchor||"passage");
  $("less").onclick=()=>zoom(-1);
  $("more").onclick=()=>zoom(1);
  $("scale").onclick=()=>zoom(0);
  $("save").onclick=()=>{
    if(records.has(current)){show("notes");return;}
    records.set(current,examples[current]);
    update();
    renderNotes();
    message("已加入示例笔记，仅在当前页面保留。");
  };
  $("resume").onclick=()=>show("ask");
  $("slides").onclick=()=>present([examples[current]]);
  $("all-slides").onclick=()=>present([...records.values()]);
  $("close-dialog").onclick=()=>$("fallback").close();
  $("copy-answer").onclick=async()=>{
    try{
      await navigator.clipboard.writeText(examples[current].answer);
      message("已复制示例回答。");
    }catch{
      const range=document.createRange();
      range.selectNodeContents($("answer"));
      const selection=window.getSelection();
      selection.removeAllRanges();selection.addRange(range);
      message("已选中回答，请用系统复制功能。");
    }
  };
  const input=select("#ask-form textarea");
  $("ask-form").onsubmit=e=>{
    e.preventDefault();
    if(!input.value.trim())return;
    ask(detectQuestion(input.value));
    input.value="";
    input.blur();
  };
  input.onkeydown=e=>{
    if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();$("ask-form").requestSubmit();}
  };
  renderNotes();zoom(0);ask("explain");
  select("#ask .scroll").scrollTop=0;
  if(["#figure","#passage"].includes(location.hash))locate(location.hash.slice(1));
  else if(small.matches)show("read");
})();
