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
    deck.slides.forEach((s,i)=>{
      const slide=pres.addSlide();
      slide.background={color:"FFFFFF"};
      function fill(kind,x,y,w,h,color,objectName) {
        slide.addShape(pres.ShapeType[kind],{x,y,w,h,objectName,fill:{color},line:{transparency:100}});
      }
      function label(text,x,y,w,h,pt,color,objectName,opts={}) {
        const str=clean(text);
        if(!str)return;
        slide.addText(str,{x,y,w,h,fontFace:font,lang:"zh-CN",color,
          objectName,fontSize:size(str,pt,w,opts.bold),margin:0,align:"left",valign:"middle",
          paraSpaceAfter:0,paraSpaceBefore:0,wrap:false,fit:"shrink",...opts});
      }
      fill("rect",0,0,W,H*0.015,"0A6D5F","页眉");
      label("PAPERDESK   /   学术报告",0.8,0.46,10,0.36,13,"0D6355","栏目",{bold:true,charSpacing:1.1});
      label(clip(s.title,34),0.8,1.13,11.73,0.74,33,"123E36","本页标题",{bold:true});
      clean(s.body).split("\n").filter(Boolean).forEach((line,n)=>{
        const y=2.475+0.597*n;
        fill("ellipse",0.8,y+0.251,0.096,0.096,"188773","项目符号 "+(n+1));
        label(line,1.11,y,11.4,0.597,20,"27423E","正文 "+(n+1));
      });
      fill("rect",0.8,6.45,11.73,0.012,"CBD9D4","页脚分隔线");
      const url=safeURL(s.url);
      label(clip(s.source,45)||(url?"打开原文":""),0.8,6.6,10.45,0.44,13,
        url?"08776B":"556E67","原文与页码",url?{hyperlink:{url}}:{});
      label(pad(i+1)+" / "+pad(deck.slides.length),11.44,6.6,1.09,0.44,13,"556E67","页码",{align:"right"});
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
