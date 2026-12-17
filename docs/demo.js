/* The real panel with stubbed services. No access to any vault, credentials or network. */
const note = s=>{document.getElementById("notice").textContent=s;};
const sample=document.querySelector("mark").textContent;
const names={ollama:"Ollama",codex:"Codex",openai:"OpenAI",deepseek:"DeepSeek",custom:"兼容接口"};
const example=(kind,model="Demo")=>({
  kind,model,name:names[kind]+" 示例",baseURL:"https://example.invalid/v1",context:kind+" "+model
});
const Profiles={
  current:()=>example("ollama"),presets:Object.fromEntries(Object.entries(names).map(([kind,name])=>[kind,{name,hint:"示例模型 ID"}])),
  get:example,prepare:(kind,_,id)=>example(kind,id.trim()||"Demo"),save:r=>r,key:()=>"",forget:()=>{}
};
const Providers={models:async()=>["demo-text","demo-vision"]};
const Zotero={Items:{get:()=>({})},Utilities:{Internal:{copyTextToClipboard:t=>navigator.clipboard.writeText(t)}}};
const records=[];
const Notes={
  read:async()=>records.join("\n\n")||"演示还没有保存记录。",
  save:async(_,r)=>{
    const text=[r.quote,r.question,r.answer,r.memo].filter(Boolean).join("\n");
    const same=records.includes(text);
    if(!same)records.push(text);
    note("仅本页预览 · 共 "+records.length+" 条笔记");
    document.querySelector(".notes").open=true;
    const area=document.querySelector(".preview");
    area.hidden=false;area.textContent=await Notes.read();
    return {same,warning:"（演示，未写入文件）"};
  },
  open:()=>note("正式版会打开关联的 Markdown 文件。")
};
const Engine={
  cli:async()=>"",configure:async()=>{},
  getPages:async()=>["Introduction",sample],screenshot:()=>true,page:()=>2,
  ask:async(prompt,image)=>{
    if(image)return "深绿色的两格是实际执行的动作。第二排从第三步开始，表示机器人在这里重新观察并规划。[p.2]";
    if(prompt.includes("翻译所选"))return "每次更新时，策略都会预测八个动作。机器人执行前两个动作，然后根据新观测重新规划。[p.2]";
    return "机器人先想好八步，只走两步就再看一次。这样即使方块移动了，它也能用新的观测调整接下来的动作。[p.2]\n\n八步是预测长度，两步是执行长度。";
  }
};
const reader={itemID:0,navigate:()=>{
  const mark=document.querySelector("mark");
  mark.scrollIntoView({block:"center",behavior:"smooth"});
  mark.style.backgroundColor="#a5dfcc";
  setTimeout(()=>mark.style.removeProperty("background-color"),900);
  note("已定位到第 2 页示例原文");
}};
const PaperDesk={savePresentation:async deck=>{
  note("这是演示。可点「复制稿件」后在随附的 slides/index.html 导入。");
  return false;
}};
const panel=makePanel(document.getElementById("panel"),document,reader,{title:"Motion study",lib:"library",libraryID:1,key:"TESTKEYA",pdf:"TESTPDFA"});
const find=t=>Array.from(document.querySelectorAll("button")).find(b=>b.textContent===t);
const pick=()=>panel.select({n:2,text:sample});
document.getElementById("pick").onclick=document.querySelector("mark").onclick=pick;
document.querySelector(".notes-settings summary").onclick=ev=>{
  ev.preventDefault();note("演示使用临时笔记。正式版可指定 Obsidian 库及子目录。");
};
for (const name of ["api-key","cli","base-url"]) {
  const field=document.querySelector("."+name);
  field.disabled=true;field.parentElement.style.display="none";
}
find("清除密钥").style.display="none";
const disclosure=document.querySelector(".paperdesk > .muted");
function offline(){
  disclosure.textContent="本页不联网 · 使用预设回复";disclosure.title="模型为示例";
}
document.querySelector(".settings").addEventListener("toggle",()=>{
  offline();note("可试选服务与模型。演示使用本地预设回复。");
});
pick();document.querySelector(".input").value="为什么预测了八步，却只执行两步？";
find("发送").click();document.querySelector(".input").blur();
offline();
