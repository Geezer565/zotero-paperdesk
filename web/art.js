// Original static artwork. Generated once at display resolution, no animation loop or requests.
window.deskArt=(()=>{
  const cache=new Map(), tau=Math.PI*2;
  const {sin,cos,exp,abs,pow}=Math;
  function draw(name){
    if(cache.has(name))return cache.get(name);
    const hero=name==="hero",w=hero?1080:720,h=hero?390:324;
    const canvas=document.createElement("canvas");
    canvas.width=w*2;canvas.height=h*2;
    canvas.setAttribute("aria-hidden","true");
    const c=canvas.getContext("2d");
    if(!c)return canvas;
    c.scale(2,2);
    let seed=235711;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    function paint(col){c.fillStyle=col;c.fillRect(0,0,w,h)}
    function linear(x,y,X,Y,...colors){
      const g=c.createLinearGradient(x,y,X,Y);
      colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));return g;
    }
    function bloom(x,y,rx,ry,color){
      c.save();c.translate(x,y);c.scale(rx,ry);
      const g=c.createRadialGradient(0,0,0,0,0,1);
      g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+"00");
      c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
    }
    function stroke(color,size=1){c.lineWidth=size;c.strokeStyle=color;c.stroke()}
    function dot(x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,tau);c.fill()}
    function stars(n, tint="#dadbff"){
      c.save();
      for(let i=0;i<n;i++){
        const x=rand()*w,y=rand()*h,r=.26+pow(rand(),5)*1.65;
        c.globalAlpha=rand()*.75+.12;dot(x,y,r,tint);
        if(r>1.78)bloom(x,y,10,10,tint+"62");
      }
      c.restore();
    }
    function path(steps,fn){c.beginPath();for(let i=0;i<=steps;i++)c.lineTo(...fn(i/steps))}
    if(hero){
      bloom(748,205,492,346,"#4330af8d");
      bloom(976,30,311,339,"#3139c271");
      bloom(484,367,357,200,"#811edd55");
      c.save();c.transform(1,.38,-1,.38,756,120);
      for(let i=-1000;i<1000;i+=52){
        c.beginPath();c.moveTo(i,-1000);c.lineTo(i,1000);c.moveTo(-1000,i);c.lineTo(1000,i);
        stroke("#9283ff1a",.9);
      }
      c.restore();stars(430);
      // Fold two families of fine filaments around the object.
      c.globalCompositeOperation="lighter";
      for(let i=0;i<76;i++){
        const p=i/75;
        path(175,t=>{
          const x=1080*t;
          const y=323-130*t+cos(8.1*t+1.1*p-1.8)*75+sin(t*4.5+p*2.9)*48-p*8;
          return [x,y];
        });
        stroke(linear(100,0,1080,0,"#4142ee00","#9649f041","#526df527","#573aff0a","#4679ff59"),.85);
      }
      c.globalCompositeOperation="source-over";
      c.save();c.translate(737,195);
      function arc(rx,ry,angle,a,b,width,color){
        c.beginPath();c.ellipse(0,0,rx,ry,angle,a,b);stroke(color,width);
      }
      for(const [rx,ry,r] of [[350,114,-.3],[285,149,-.22],[400,105,.14]]){
        arc(rx,ry,r,0,tau,1.1,"#b0acff4a");
        arc(rx,ry,r,3.7,4.2,1.4,"#c7c9ffaa");
        c.setLineDash([1.5,10]);arc(rx+6,ry+6,r,0,tau,1.5,"#a794ff8c");c.setLineDash([]);
      }
      function light(x,y,color){
        bloom(x,y,47,47,color+"7f");bloom(x,y,22,22,color+"e6");
        bloom(x,y,24,2,"#ffffff9c");dot(x,y,4,"#fcf7ff");
      }
      light(-300,-6,"#a884ff");light(256,-109,"#909cff");light(214,119,"#c0c7ff");
      bloom(0,88,225,96,"#665affc6");
      // Isometric glass pages. Bevels and text are drawn in their local planes.
      function page(y,palette,top){
        const [a,b,d]=palette;
        c.save();c.translate(0,y);
        c.transform(.89,.455,-.76,.49,0,0);
        const x=-131,v=-107;
        function round(offset){c.beginPath();c.roundRect(x+offset,v+offset,262,214,22)}
        for(let j=13;j>=0;j--){
          round(j);
          c.fillStyle=linear(-124,108,117,-99,a,b,d,b,a);c.fill();
          if(j===13)stroke("#bfccffbd",2.2);
        }
        round(0);c.fillStyle=linear(-130,-110,135,115,a,d,b);c.fill();
        round(0);stroke(linear(-115,86,128,-90,"#adc9ff","#fdfeff","#7e8bff","#e9dbff"),2.5);
        c.save();round(0);c.clip();
        bloom(-86,98,218,124,top?"#d3f3ff90":"#81aeffae");
        bloom(99,-58,169,115,"#ae7dffb0");
        if(top){
          c.fillStyle=linear(-115,-90,108,70,"#ffffff6b","#ffffff15","#ffffff00");
          c.beginPath();c.moveTo(-130,-110);c.lineTo(50,-110);c.lineTo(-35,110);c.lineTo(-130,110);c.fill();
          c.translate(-86,-67);
          function bar(x,y,w,h,col){c.fillStyle=col;c.beginPath();c.roundRect(x,y,w,h,h/2);c.fill()}
          bar(0,0,100,10,"#f9f8ff");bar(0,25,154,6,"#eae8ffc2");bar(0,40,124,6,"#eae8ff99");
          for(let i=0;i<4;i++)bar(0,79+19*i,174,1.5,"#f3eeff59");
          const coords=[[3,127],[41,95],[78,109],[123,77],[172,59]];
          c.beginPath();for(const p of coords)c.lineTo(...p);stroke("#fff",4);
          for(const [x,y] of coords){dot(x,y,6,"#fdfaff");dot(x,y,2.8,"#a28aff")}
        }
        c.restore();c.restore();
      }
      c.scale(.89,.89);
      page(63,["#4980ff","#402cbb","#702ae3"],false);
      page(2,["#92b8ff","#5247e4","#7a51fa"],false);
      page(-67,["#7d9dff","#7153e2","#9872ff"],true);
      light(-166,-44,"#b49bff");light(162,-5,"#9d81ff");
      c.restore();
    } else if(name==="demo"){
      paint(linear(0,0,w,h,"#17132e","#39256e","#171333"));
      bloom(365,186,323,228,"#7847f09e");stars(340);
      c.save();c.translate(360,163);c.rotate(-.33);
      // A trajectory bundle around a tilted elliptical orbit.
      for(let j=0;j<94;j++){
        const p=j/94;
        path(220,t=>{
          const a=t*tau,r=42+21*sin(3*a+1.4);
          const k=cos(p*tau+2*a+.6);
          return [(211+r*k)*cos(a), (98+r*k)*sin(a)+r*sin(p*tau+2*a+.6)*.89+44*cos(2*a)];
        });
        stroke(linear(-201,0,202,0,"#c2a7ff64","#a26bff88","#e6d9ffab","#977bff62"),1.28);
      }
      for(let i=0;i<6;i++){
        const a=i/6*tau+.4,x=238*cos(a),y=123*sin(a)+44*cos(2*a);
        bloom(x,y,25,25,"#cfadffd2");dot(x,y,4.2,"#f3efff");
      }
      c.restore();
    } else if(name==="lab"){
      paint(linear(0,0,w,h,"#0b1729","#103d4a","#092839"));
      bloom(406,95,380,175,"#10737f78");stars(230,"#7deff5");
      for(let row=0;row<86;row++){
        const z=row/85;
        for(let j=0;j<=135;j++){
          const x=j/135;
          const y=145+240*z-126*exp(-pow((x-.56+z*.18)*5.3,2)-pow((z-.21)*4.2,2))
            -105*exp(-pow((x-.12-z*.29)*5.5,2)-pow((z-.45)*4.7,2))
            -113*exp(-pow((x-.97+z*.31)*5.4,2)-pow((z-.52)*4.6,2))
            +27*sin(x*9+z*8);
          const u=x*825-44+z*32;
          const alpha=Math.min(1,.34+(240-y)*.004+.22*sin(z*6));
          c.globalAlpha=Math.max(.12,alpha);
          dot(u,y,1.04+z*.8,y<115?"#a1fefa":"#42ecdf");
        }
      }
      c.globalAlpha=1;
    } else {
      paint(linear(0,0,w,h,"#361a23","#652b26","#2b1728"));
      bloom(367,142,279,240,"#f4752378");stars(190,"#ffdcbb");
      c.save();c.translate(359,164);c.rotate(-.36);
      for(let i=0;i<100;i++){
        const p=i/100;
        c.beginPath();c.ellipse(338*p-169,24*sin(6*p),44+27*cos(6.2*p),117+21*sin(p*5),1.6*p-.75,0,tau);
        stroke(linear(0,-124,0,142,"#ffe9b9ce","#ff985ca4","#ff7f4384","#ffaf72e2"),1.25);
      }
      c.restore();
    }
    cache.set(name,canvas);return canvas;
  }
  return draw;
})();
