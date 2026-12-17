/* Units are full-width CJK characters. Keep the original draft intact. */
(function (global) {
  "use strict";
  const segments = typeof Intl !== "undefined" && Intl.Segmenter
    ? new Intl.Segmenter("zh", {granularity:"grapheme"}) : null;
  const chars = text => segments
    ? Array.from(segments.segment(text), x=>x.segment) : Array.from(text);
  const width = c => /^[\u0020-\u007e\u00a0-\u024f]$/u.test(c) ? 1 : 2;
  const single = text => String(text || "").replace(/\s+/gu," ").trim();

  function clip(text, limit) {
    const units = chars(single(text));
    let used=0, end=0;
    for (const ch of units) {
      if (used+width(ch)>limit*2) {
        while (end && used>limit*2-2) used-=width(units[--end]);
        return units.slice(0,end).join("").trimEnd()+"…";
      }
      used+=width(ch);
      end++;
    }
    return units.join("");
  }

  function wrap(text) {
    const lines=[];
    for (const para of String(text||"").split(/\r\n?|\n/)) {
      const input=single(para);
      if(!input) continue;
      // Break at spaces when possible; split a long token only when necessary.
      const units=chars(input);
      let start=0;
      while (start<units.length) {
        let end=start, count=0, space=-1;
        while (end<units.length && count+width(units[end])<=72) {
          if (units[end]===" ") space=end;
          count+=width(units[end++]);
        }
        if (end<units.length && space>start && units[end]!==" " &&
            width(units[end])===1 && width(units[end-1])===1) end=space;
        lines.push(units.slice(start,end).join("").trimEnd());
        start=end;
        while (units[start]===" ") ++start;
      }
    }
    return lines;
  }

  function safeURL(value) {
    const input=String(value||"").trim();
    if (!input || /[\s\\\x00-\x1f\x7f]/u.test(input)) return "";
    if (/^zotero:\/\/(?:open-pdf|select)\/(?:library|groups\/[0-9]+)\/items\/[A-Za-z0-9]{8}(?:\?(?:page=[0-9]+|annotation=[A-Za-z0-9]{8})(?:&(?:page=[0-9]+|annotation=[A-Za-z0-9]{8}))*)?$/i.test(input)) return input;
    if (!/^https?:\/\//i.test(input)) return "";
    try {
      const url=new URL(input);
      if (!url.username && !url.password && url.hostname) return url.href;
    } catch { /* Invalid links remain editable in the draft. */ }
    return "";
  }

  function pages(slide) {
    const lines=wrap(slide.body);
    const result=[];
    for (let i=0; i<Math.max(lines.length,1); i+=6) {
      result.push({
        title:single(slide.title) || "未命名页面",
        body:lines.slice(i,i+6).join("\n"),
        source:single(slide.source),
        url:safeURL(slide.url)
      });
    }
    return result;
  }
  function paginate(deck) {
    return {title:single(deck.title)||"未命名演示",slides:deck.slides.flatMap(pages)};
  }
  global.PaperDeskLayout={paginate,clip,safeURL,pages};
})(typeof window==="undefined"?globalThis:window);
