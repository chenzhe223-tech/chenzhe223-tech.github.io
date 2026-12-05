import { GIFEncoder, quantize, applyPalette } from './vendor/gifenc/gifenc.mjs';

const el = id => document.getElementById(id);
const width = 720, height = 960;
const frames = [];
const applied = new Map();
let key, result, generation = 0;
const db = new Promise((resolve, reject) => {
  const request = indexedDB.open('inkora-article-covers', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('covers');
  request.onerror = () => reject(request.error);
  request.onsuccess = () => resolve(request.result);
}).catch(() => null);

async function storage(action) {
  const connection = await db;
  if (!connection) throw Error('浏览器存储不可用');
  return new Promise((resolve, reject) => {
    const tx = connection.transaction('covers', 'readwrite');
    const request = action(tx.objectStore('covers'));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}
function message(text) { el('coverStatus').textContent = text; }
function invalidate() {
  result = null;
  el('coverPreview').removeAttribute('src');
  el('coverPreview').hidden = true;
  el('coverApply').disabled = el('coverDownload').disabled = true;
}
function refresh() {
  el('coverRemove').hidden = !applied.get(key);
  window.inkoraCoverEditor.refresh();
}
async function select(next) {
  if (next === key) return;
  key = next;
  generation++;
  frames.length = 0;
  el('coverControls').disabled = false;
  el('coverTitle').value = '';
  message('添加照片并设置每帧停留秒数。');
  drawList();
  invalidate();
  el('coverRemove').hidden = !applied.get(key);
  if (applied.has(next)) return;
  try {
    const saved = await storage(store => store.get(next));
    if (!applied.has(next)) applied.set(next, saved || '');
    if (key === next) refresh();
  } catch { if (key === next) message('浏览器存储不可用，完成后请下载 GIF。'); }
}
async function saveCover(target, value) {
  applied.set(target, value);
  if (key === target) refresh();
  try {
    await storage(store => value ? store.put(value,target) : store.delete(target));
    if (key === target) message(value ? '已插入本稿首屏并保存。' : '已移除本稿内封。');
  } catch { if (key === target) message('本次预览已更新，浏览器未保存。请导出文件。'); }
}
function drawList() {
  const list = el('coverFrames');
  list.replaceChildren();
  frames.forEach((frame, i) => {
    const row = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = frame.name + ' ';
    const seconds = document.createElement('input');
    Object.assign(seconds, {type:'number', min:'0.2', max:'30', step:'0.1', value:frame.seconds});
    seconds.style.width = '5em';
    seconds.setAttribute('aria-label', frame.name + ' 停留秒数');
    seconds.oninput = () => {frame.seconds = seconds.value; invalidate();};
    row.append(name, seconds, ' 秒 ');
    for (const [label, offset] of [['上移',-1],['下移',1],['移除',0]]) {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.textContent = label; btn.className = 'btn small';
      btn.disabled = i+offset < 0 || i+offset >= frames.length;
      btn.onclick = () => {
        frames.splice(i,1);
        if (offset) frames.splice(i+offset,0,frame);
        invalidate(); drawList();
      };
      row.append(btn);
    }
    list.append(row);
  });
}
async function busy(work) {
  const token = generation;
  el('coverControls').disabled = true;
  try { await work(() => token === generation); }
  catch (err) { if(token === generation) message(err.message || '生成失败，请重试。'); }
  finally { if(token === generation) el('coverControls').disabled = false; }
}
el('coverFiles').onchange = event => {
  const files = [...event.target.files];
  event.target.value = '';
  busy(async active => {
    if (files.length + frames.length > 8) throw Error('最多可放入 8 张照片。');
    const added = [];
    for (const file of files) {
      const img = new Image();
      const url = URL.createObjectURL(file);
      try {
        img.src = url;
        await img.decode();
        if (!active()) return;
        const canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle='#18191b'; ctx.fillRect(0,0,width,height);
        const scale = Math.max(width/img.naturalWidth,height/img.naturalHeight);
        const w = img.naturalWidth*scale, h = img.naturalHeight*scale;
        ctx.drawImage(img,(width-w)/2,(height-h)/2,w,h);
        added.push({name:file.name,canvas,seconds:'2'});
      } catch { throw Error('无法读取图片：'+file.name); }
      finally { URL.revokeObjectURL(url); }
    }
    frames.push(...added); invalidate(); drawList(); message('可调整顺序与每帧秒数。');
  });
};
el('coverTitle').oninput = invalidate;
el('coverBuild').onclick = () => busy(async active => {
  if(frames.length < 2) throw Error('请至少添加两张照片。');
  const lines = el('coverTitle').value.trim().split(/\r?\n/);
  if(lines.length > 2) throw Error('标题最多两行。');
  if(frames.some(f=>!(Number(f.seconds)>=0.2 && Number(f.seconds)<=30))) throw Error('每帧停留时间须在 0.2 至 30 秒之间。');
  const gif = GIFEncoder(), canvas = document.createElement('canvas');
  canvas.width=width; canvas.height=height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  let fontSize=60;
  do {
    ctx.font=fontSize+'px "Songti SC",serif';
    if(lines.every(line=>ctx.measureText(line).width <= width-96)) break;
  } while (--fontSize>=26);
  if(fontSize<26) throw Error('标题过长，请缩短或分为两行。');
  for(const [i,frame] of frames.entries()) {
    message('正在生成第 '+(i+1)+' / '+frames.length+' 帧');
    await new Promise(resolve=>setTimeout(resolve,16));
    if(!active()) return;
    ctx.drawImage(frame.canvas,0,0);
    const shade=ctx.createLinearGradient(0,0,0,height);
    shade.addColorStop(0,'rgba(0,0,0,0)');shade.addColorStop(1,'rgba(0,0,0,.72)');
    ctx.fillStyle=shade;ctx.fillRect(0,0,width,height);
    ctx.fillStyle='#fff';ctx.font=fontSize+'px "Songti SC",serif';
    lines.forEach((line,j)=>ctx.fillText(line,48,height-145-(lines.length-1-j)*fontSize*1.3));
    ctx.font='22px Georgia,serif';ctx.fillText('By DAVYLAB',48,height-65);
    const pixels=ctx.getImageData(0,0,width,height).data;
    const palette=quantize(pixels,256);
    gif.writeFrame(applyPalette(pixels,palette),width,height,{palette,delay:Number(frame.seconds)*1000,repeat:0});
  }
  gif.finish();
  const reader=new FileReader();
  const data=await new Promise((resolve,reject)=>{
    reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(new Blob([gif.bytes()],{type:'image/gif'}));
  });
  if (!active()) return;
  result=data;el('coverPreview').src=data;el('coverPreview').hidden=false;
  el('coverApply').disabled=el('coverDownload').disabled=false;
  message('已生成 '+frames.length+' 帧 · 720 × 960 · 循环播放。');
});
el('coverApply').onclick=()=>{ if(result) saveCover(key,result); };
el('coverRemove').onclick=()=>saveCover(key,'');
el('coverDownload').onclick=()=>{
  if(!result) return;
  const link=document.createElement('a');link.href=result;link.download='INKORA-动态内封.gif';link.click();
};
window.inkoraDynamicCover={select,current:k=>applied.get(k),clear:k=>saveCover(k,'')};
select(window.inkoraCoverEditor.key());
