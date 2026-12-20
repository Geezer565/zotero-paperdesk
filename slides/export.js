/* Export editable native PowerPoint text, shapes and hyperlinks without a network call. */
(() => {
  "use strict";
  const W=13+1/3, H=7.5;
  const clean=text=>String(text||"").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/gu,"");
  const pad=value=>String(value).padStart(2,"0");
  function build(deck) {
    if (!deck?.slides?.length || deck.slides.length>200) throw Error("请选择 1 至 200 页内容。");
    if (typeof PptxGenJS!=="function") throw Error("请检查浏览器导出组件是否完整。");
    const {clip,safeURL}=window.PaperDeskLayout;
    const pres=new PptxGenJS();
    pres.layout="LAYOUT_WIDE";
    pres.company="PaperDesk";pres.author="PaperDesk";pres.title=clean(deck.title);
    pres.subject="学术报告";
    const font="Microsoft YaHei";
    pres.theme={headFontFace:font,bodyFontFace:font,lang:"zh-CN"};
    const canvas=document.createElement("canvas").getContext("2d");
    function size(text,points,inches,bold){
      if(!canvas)return points;
      canvas.font=(bold?"bold ":"")+"96px '"+font+"', sans-serif";
      const width=canvas.measureText(text).width/96;
      return Math.min(points,Math.floor(inches*72*0.94/Math.max(1,width)*10)/10);
    }
    const [paper,ink,secondary,accent,rule,citation]=
      deck.theme==="night"?["151933","F6F7FF","E0E2FB","B9AFFF","474F73","B2B8D8"]:
      deck.theme==="pine"?["FBFDF9","133A36","214942","0C7569","C6DBCF","436B65"]:
      ["FFFFFF","1A2046","31395A","604BDA","D8DBEF","5A607E"];
    deck.slides.forEach((s,i)=>{
      const slide=pres.addSlide();
      slide.background={color:paper};
      function fill(kind,x,y,w,h,color,objectName,transparency=0) {
        slide.addShape(pres.ShapeType[kind],{x,y,w,h,objectName,fill:{color,transparency},line:{transparency:100}});
      }
      function label(text,x,y,w,h,pt,color,objectName,opts={}) {
        const str=clean(text);
        if(!str)return;
        slide.addText(str,{x,y,w,h,fontFace:font,lang:"zh-CN",color,
          objectName,fontSize:size(str,pt,w,opts.bold),margin:0,align:"left",valign:"middle",
          paraSpaceAfter:0,paraSpaceBefore:0,wrap:false,fit:"shrink",...opts});
      }
      fill("rect",0.8,0.525,0.06,0.2325,accent,"页眉");
      [0,25,50,67,85].forEach((alpha,j)=>{
        fill("parallelogram",11.61+0.173*j,0.515,0.16,0.284,accent,"页眉图案 "+(j+1),alpha);
      });
      label(clip(deck.title,36)||"学术报告",1,0.46,10,0.36,15,accent,"栏目",{bold:true});
      label(clip(s.title,34),0.8,1.13,11.73,0.74,34,ink,"本页标题",{bold:true});
      clean(s.body).split("\n").filter(Boolean).forEach((line,n)=>{
        const y=2.475+0.597*n;
        fill("ellipse",0.8,y+0.251,0.096,0.096,accent,"项目符号 "+(n+1));
        label(line,1.11,y,11.4,0.597,21,secondary,"正文 "+(n+1));
      });
      fill("rect",0.8,6.45,11.73,0.012,rule,"页脚分隔线");
      const url=safeURL(s.url);
      label(clip(s.source,45)||(url?"打开原文":""),0.8,6.6,10.45,0.44,14,
        url?accent:citation,"原文与页码",url?{hyperlink:{url}}:{});
      label(pad(i+1)+" / "+pad(deck.slides.length),11.44,6.6,1.09,0.44,14,citation,"页码",{align:"right"});
      slide.addNotes([clean(s.title),clean(s.source),url].filter(Boolean).join("\n"));
    });
    return pres;
  }
  async function exportDeck(deck){
    const fileName=(clean(deck.title).replace(/[\\/:*?"<>|]/g,"_").trim().slice(0,90)||"PaperDesk")+".pptx";
    const blob=await build(deck).write({outputType:"blob",compression:true});
    const url=URL.createObjectURL(blob);
    const a=document.createElement("a");
    a.download=fileName;
    a.href=url;
    document.body.append(a);
    a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),12000);
  }
  window.PaperDeskPPTX={build,exportDeck};
})();
