/* INKORA · local poster composition; images never leave the browser. */
(() => {
"use strict";
const id="urban-atlas";
const variants=Object.freeze({
  skyline:{name:"天际线全景",layout:"前景低层老城、中景高楼主群、远处淡化；道路或河岸连接三层。顶部避开高塔，给标题留出低细节区。",panel:"#B6D3DC",ink:"#10283D",brand:"#193951"},
  street_dialogue:{name:"古今街区",layout:"暖色屋顶或院落为主景，冷蓝高楼作对照，连续斜向街道安排人车。标题用独立深蓝色带，不盖住屋檐。",panel:"#193951",ink:"#FFFFFF",brand:"#E1D9C8"}
});
const variantFor=x=>Object.hasOwn(variants,x)?x:"skyline";
const outputLine="独立 3:4 海报 PNG（1080×1440）：先生成无字原创底图，再在 INKORA 或排版工具叠加标题、来源与 By DAVYLAB。真实地标及位置关系未核实或经过重组时标「示意插画」。公众号封面原有尺寸不变。";
const preset={id,name:"城市图鉴 · 斜俯视微缩建筑",bg:"#B6D3DC",primary:"#193951",accent:"#CB783B",ink:"#10283D",texture:"斜俯视看到屋顶和立面；建筑采用硬边色块、统一斜光、规律窗格与瓦片，不强制严格等距投影。",type:"标题粗体无衬线，字号 72–108px，最多两行，安全边距 64px；不截断或改写标题。",layout:variants.skyline.layout,details:"蓝灰玻璃楼衬暖橙瓦顶，街道连贯，少量人车作比例。仅借鉴风格，不照搬原参考布局。",avoid:"不要模型生成文字、标志、水印或二维码；不要鱼眼、霓虹、主景遮挡、扭曲街道或夸张人车尺度。"};
const width=1080,height=1440,margin=64,usable=width-2*margin,band=288,footer=108;
const font='"Source Han Sans SC","Noto Sans CJK SC","Microsoft YaHei","PingFang SC",sans-serif';
const $=id=>document.getElementById(id);
function lines(ctx,text,maxWidth,limit){
 const words=typeof Intl.Segmenter==="function"?[...new Intl.Segmenter("zh",{granularity:"grapheme"}).segment(text)].map(x=>x.segment):Array.from(text);
 const out=[];let row="";
 for (const word of words){
  if(ctx.measureText(row+word).width>maxWidth){
   if(!row||out.length===limit-1)return null;
   out.push(row);row="";
   if(ctx.measureText(word).width>maxWidth)return null;
  }
  row+=word;
 }
 return [...out,row];
}
function crop(ctx,bitmap,y,h){
 const scale=Math.max(width/bitmap.width,h/bitmap.height);
 const w=bitmap.width*scale,drawH=bitmap.height*scale;
 ctx.save();ctx.beginPath();ctx.rect(0,y,width,h);ctx.clip();
 ctx.drawImage(bitmap,(width-w)/2,y+(h-drawH)/2,w,drawH);ctx.restore();
}
function draw(canvas,bitmap,kind,{title,source,illustrative}){
 const v=variants[variantFor(kind)];
 canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext("2d");ctx.textBaseline="alphabetic";
 let fitted=null;
 for(let size=108;size>=72;size-=4){
  ctx.font="700 "+size+"px "+font;
  const result=lines(ctx,title,usable,2);
  if(result){fitted={size,result};break}
 }
 if(!fitted)throw Error("标题在最小字号下仍超过两行，请缩短标题。原文未修改。");
 const {size,result}=fitted,lh=Math.round(size*1.17);
 ctx.fillStyle=v.panel;ctx.fillRect(0,0,width,height);
 crop(ctx,bitmap,band,height-band-footer);
 ctx.fillStyle="#CB783B";ctx.fillRect(margin,37,46,5);
 ctx.font="700 "+size+"px "+font;ctx.fillStyle=v.ink;
 const y=result.length===1?166:Math.round(56+size*0.83);
 result.forEach((row,i)=>ctx.fillText(row,margin,y+i*lh));
 ctx.fillStyle=v.ink;ctx.font="500 28px "+font;
 if(illustrative)ctx.fillText("示意插画",margin,height-63);
 if(source){
  const footerLines=lines(ctx,"来源："+source,illustrative?usable-250:usable,1);
  if(!footerLines)throw Error("来源标注过长，请用短名称。原文未修改。");
  ctx.fillText(footerLines[0],illustrative?margin+150:margin,height-63);
 }
 ctx.fillStyle=v.brand;ctx.fillText("By DAVYLAB",margin,height-23);
}
function init(getVariant,getTitle){
 const file=$("urbanPosterImage"),canvas=$("urbanPosterCanvas"),download=$("urbanPosterDownload"),status=$("urbanPosterStatus");
 if(!file||!canvas||!download||!status)return;
 const title=$("urbanPosterTitle"),source=$("urbanPosterSource"),illustrative=$("urbanPosterIllustrative");
 let bitmap=null,sequence=0,titleEdited=false;
 function redraw(){
  const value=(title.value||getTitle()).trim();
  if(!titleEdited)title.placeholder=getTitle()||"使用选题标题，也可单独填写";
  download.disabled=true;canvas.hidden=true;
  if(!bitmap){status.textContent="先上传自己的无字底图，或用制作规范到生图工具生成底图。";return}
  if(!value){status.textContent="请输入海报标题，或填写文章主题。";return}
  try{
   draw(canvas,bitmap,getVariant(),{title:value,source:source.value.trim(),illustrative:illustrative.checked});
   canvas.hidden=false;download.disabled=false;status.textContent="已排版。请检查画面和文字后下载 1080×1440 PNG。";
  }catch(err){status.textContent=err.message}
 }
 file.addEventListener("change",async()=>{
  const run=++sequence;bitmap?.close();bitmap=null;redraw();
  const selected=file.files?.[0];if(!selected)return;
  if(!/^image\/(png|jpeg|webp)$/.test(selected.type)||selected.size>20*1024*1024){status.textContent="请选择不超过 20 MB 的 PNG、JPEG 或 WebP。";return}
  status.textContent="正在读取底图…";
  try{
   const decoded=await createImageBitmap(selected);
   if(run!==sequence){decoded.close();return}
   if(Math.min(decoded.width,decoded.height)<360||decoded.width*decoded.height>32e6){decoded.close();status.textContent="底图短边至少 360px，总像素不超过 3200 万。";return}
   bitmap=decoded;redraw();
  }catch{if(run===sequence)status.textContent="无法读取这张底图，请重新选择。"}
 });
 title.addEventListener("input",()=>{titleEdited=Boolean(title.value);redraw()});
 source.addEventListener("input",redraw);illustrative.addEventListener("change",redraw);
 download.addEventListener("click",()=>canvas.toBlob(blob=>{
  if(!blob){status.textContent="PNG 导出失败，请重试。";return}
  const url=URL.createObjectURL(blob),link=document.createElement("a");
  link.href=url;link.download="DAVYLAB-城市图鉴-"+variants[variantFor(getVariant())].name+".png";link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 },"image/png"));
 return redraw;
}
window.INKORAUrbanAtlas=Object.freeze({preset,variants,variantFor,outputLine,init});
})();
