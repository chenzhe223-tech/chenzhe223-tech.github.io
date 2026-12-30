// Shared local file picker and drop target. No file transfer or automatic publication.
window.InkResearchFile = function mount(box, label, apply) {
  if (!box || box.dataset.fileReady) return;
  box.dataset.fileReady = "yes";
  const picker = document.createElement("input");
  picker.type = "file";
  picker.accept = ".json,application/json";
  picker.id = box.id + "File";
  picker.hidden = true;
  picker.style.display = "none";
  const zone = document.createElement("button");
  zone.id = box.id + "Drop";
  zone.type = "button";
  zone.style.cssText = "display:block;width:100%;box-sizing:border-box;white-space:normal;padding:16px 12px;margin:8px 0;border:1px dashed #7694bd;border-radius:10px;background:rgba(74,117,194,.06);color:inherit;line-height:1.6;cursor:pointer;font:inherit";
  zone.textContent = "拖入 " + label + " JSON 文件，或点击选择文件";
  const tip = document.createElement("div");
  tip.id = box.id + "FileStatus";
  tip.setAttribute("role","status");
  tip.style.cssText = "margin:4px 0 10px;font-size:13px;line-height:1.6;overflow-wrap:anywhere";
  tip.textContent = "本地解析 · 支持 .json 和 .research.json · 也可在下方粘贴";
  box.before(zone,picker,tip);
  zone.onclick = () => picker.click();
  async function receive(files) {
    if (zone.disabled || !files.length) return;
    zone.disabled = true;
    tip.style.color = "";
    const before = box.value;
    try {
      if (files.length !== 1) throw Error("请一次选择一个 JSON 文件。");
      const file = files[0];
      if (!/\.json$/i.test(file.name)) throw Error("请选择 .json 文件。");
      if (!file.size) throw Error("文件为空。");
      if (file.size > 2*1024*1024) throw Error("文件超过 2 MB，请按课题拆分。");
      tip.textContent = "正在解析 " + file.name;
      const raw = new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer()).trim();
      let data;
      try {data=JSON.parse(raw)} catch {throw Error("JSON 格式错误，请检查括号、引号及多余逗号。")}
      if(!data || typeof data !== "object") throw Error("文件中没有研究对象或篇章数组。");
      if(!box.isConnected || box.value!==before) throw Error("页面内容已变更，请重新选择文件。");
      const result = apply(data,raw,file.name);
      tip.textContent = result ? file.name + " · " + result : "已取消，原内容保留。";
    } catch (err) {
      tip.style.color = "#b45309";
      tip.textContent = "未导入 · " + (err.message||"请检查文件及浏览器存储空间。");
    } finally { zone.disabled=false; picker.value=""; }
  }
  picker.onchange=()=>receive([...picker.files]);
  for(const el of [zone,box]){
    for(const ev of ["dragover","dragleave","drop"]) el.addEventListener(ev,e=>{
      if(!e.dataTransfer || !Array.from(e.dataTransfer.types).includes("Files")) return;
      e.preventDefault();
      e.stopPropagation();
      zone.style.background = ev==="dragover" ? "rgba(74,117,194,.22)" : "rgba(74,117,194,.06)";
      if(ev==="dragover")e.dataTransfer.dropEffect="copy";
      if(ev==="drop")receive([...e.dataTransfer.files]);
    });
  }
};
