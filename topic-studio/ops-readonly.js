/* INKORA · DAVYLAB read-only operating snapshot. No credentials, storage writes or telemetry. */
(()=>{
'use strict';
// Only the owner's published site may overlay its account data. Forks and local workspaces retain manual growth records.
if(location.origin!=='https://chenzhe223-tech.github.io'||!location.pathname.startsWith('/topic-studio/'))return;
const endpoint='/whimsy-box/api/v1/ops.json';
const num=Number.isFinite,fmt=n=>num(n)?n.toLocaleString('zh-CN'):'—',money=n=>num(n)?'¥'+n.toFixed(2):'—',signed=n=>num(n)?(n>0?'+':'')+n:'—';
const day=ms=>new Date(ms+28800000).toISOString().slice(0,10),stamp=s=>new Date(Date.parse(s)+28800000).toISOString().slice(0,16).replace('T',' ');
const sum=xs=>xs.length?xs.reduce((a,b)=>a+b,0):null;
const ratio=(a,b,k=1000)=>num(a)&&num(b)&&b>0?k*a/b:null;
const valid=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&num(Date.parse(s))&&day(Date.parse(s))===s;
const classify=r=>r.topic?.trim()||(/航空|空客|波音|腾冲|机场|航线|高铁|飞机|旅行/.test(r.title)?'旅行航空':/山姆|宜家|潘通|胖东来|羽绒|苹果|手机|家电|数码|年度色/.test(r.title)?'消费科技':/AI|大模型|OpenAI|Claude|微软|GPT|算力|智能体|英伟达/i.test(r.title)?'AI 效率':/职场|采购|员工|加班|招标|合同/.test(r.title)?'职场采购':/造船|商业|股|房价|利率|消费税|经济|银行|加息|投资|金融|美元|贸易|市场|关税/.test(r.title)?'财经商业':'公共议题');
function parse(d,now=Date.now()){
 if(d?.schema!=='davylab.ops.sync.v1'||d.account!=='DAVYLAB'||d.source!=='wechat-mp'||!num(Date.parse(d.generated_at))||!['rows','daily','fans','traffic','plans'].every(k=>Array.isArray(d[k])))throw Error('快照版本或账号不匹配');
 const today=day(now),last=day(now-86400000),first=day(now-7*86400000),live=d.fans_live||{};
 const at=Date.parse(d.generated_at);
 if(at>now+300000)throw Error('快照时间异常');
 const days=k=>{
 const a=d[k].filter(x=>valid(x.date)&&x.date<today&&(k!=='daily'||x.account==='公众号')).sort((x,y)=>x.date.localeCompare(y.date));
 if(new Set(a.map(x=>x.date)).size!==a.length)throw Error('存在重复日记录');return a};
 const ads=days('daily').filter(x=>num(x.income)),traffic=days('traffic').filter(x=>num(x.traffic?.全部)),fans=days('fans'),fan=fans.filter(x=>num(x.net)).at(-1);
 const paired=ads.filter(a=>a.date>=first&&traffic.some(t=>t.date===a.date)),income=sum(paired.map(x=>x.income)),reads=sum(paired.map(x=>traffic.find(t=>t.date===x.date).traffic.全部));
 const net=fans.filter(x=>x.date>=first&&num(x.net)),month=ads.filter(x=>x.date.startsWith(today.slice(0,7)));
 const works=new Map;
 for(const r of d.rows){
 if(!r.id||!['累计','7天','30天'].includes(r.period)||!Array.isArray(r.v)||r.v.length!==13||!valid(r.date)||typeof r.title!=='string')throw Error('作品口径异常');
 const w=works.get(r.id)||{id:r.id,title:r.title,type:r.type,topic:classify(r),series:r.series||"未归档",date:r.date,url:r.url};
 if(w[r.period]||w.date!==r.date||w.type!==r.type)throw Error('作品编号或周期冲突');
 w[r.period]=r.v;works.set(r.id,w)
 }
 const items=[...works.values()].map(w=>{
 const a=w['累计'],s=w['7天'],m=w['30天'];
 return {...w,read:a?.[0],likes:a?.[7],shares:a?.[5],comments:a?.[8],ad:s?.[1],uv:m?.[0],add:m?.[3],save:m?.[6],share30:m?.[5],comment30:m?.[8],rpm:ratio(s?.[1],s?.[0]),per:ratio(m?.[3],m?.[0]),rate:ratio(m?.[6],m?.[0],100)}
 });
 const current=valid(live.date)&&live.date<=today&&num(live.total)?live.total:null;
 const goal=today<='2027-04-30'?501:1500,deadline=goal===501?'2027-04-30':'2027-12-30',left=num(current)?Math.max(0,goal-current):null;
 const remaining=(Date.parse(deadline)-Date.parse(today))/86400000;
 return {at,stale:now-at>48*3600000,generated:stamp(d.generated_at),today,first,last,current,live,goal,deadline,left,pace:ratio(left,remaining,1),fan,fans,traffic:traffic.at(-1),ad:ads.at(-1),income,reads,paired:paired.length,rpm:ratio(income,reads),net:sum(net.map(x=>x.net)),netDays:net.length,month:sum(month.map(x=>x.income)),monthDays:month.length,overview:d.meta?.income_summary,items,skipped:d.meta?.skipped,rows:d.rows.length,plans:d.plans}
}
const css=document.createElement('style');css.textContent=`
#opsPanel,.opsStrip{font-size:13px;line-height:1.6;overflow-wrap:anywhere;min-width:0}
#opsPanel{margin:16px 0;padding:clamp(13px,2vw,23px);border:1px solid var(--line,#ddd9cf);border-radius:15px;background:var(--panel,#fff)}
.opsLine,.opsStrip{display:flex;align-items:center;gap:8px 15px;flex-wrap:wrap}
.opsStrip{padding-top:10px}.opsStrip b{font-variant-numeric:tabular-nums}.opsLine strong{font-size:17px;margin-right:auto}
#opsPanel .opsCells{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:14px 0}
#opsPanel .opsCells>div{padding:12px;border-radius:10px;background:rgba(142,125,88,.078)}
@media(max-width:820px){#opsPanel .opsCells{grid-template-columns:repeat(2,minmax(0,1fr))}}
#opsPanel{scroll-margin-top:86px}#growthTargetStatus{color:inherit!important;font-size:12px!important}#opsPanel b{display:block;font-size:21px;line-height:1.65}
#opsPanel small,.opsStrip small{font-size:12px;color:var(--muted,#70695e)}
#opsPanel select,#opsPanel input{width:auto;max-width:100%;padding:7px;border-radius:8px;border:1px solid #aaa6;font:inherit;background:transparent;color:inherit}
#opsPanel summary{cursor:pointer;font-weight:600;padding:10px 0}
#opsPanel .opsScroll{overflow:auto;max-height:380px;margin:10px 0}
#opsPanel table{width:100%;font-size:12px;white-space:nowrap;border-collapse:collapse;text-align:right}
#opsPanel th,#opsPanel td{padding:8px;border-bottom:1px solid #9993;text-align:right;font-variant-numeric:tabular-nums}
#opsPanel th{background:#f4f2ed;color:#323130;position:sticky;top:0}
#opsPanel :is(td,th):first-child{white-space:normal;text-align:left;min-width:170px;max-width:300px}
#opsPanel a{color:inherit;text-decoration:underline}
`;document.head.append(css);
function el(parent,tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;parent.append(n);return n}
function button(p,title,cb){const b=el(p,'button',title,'btn small');b.type='button';b.onclick=cb}
const panel=document.createElement('div');panel.id='opsPanel';document.querySelector('#section-growth .growth-hero').before(panel);
const strip=document.createElement('div');strip.className='opsStrip';strip.id='opsStrip';document.querySelector('#edContent')?.before(strip);
const ops=window.InkOps={data:null,parse};
function target(){
 const d=ops.data,q=document.querySelector('#section-growth .growth-target');
 if(!q)return;
 q.querySelector('.eyebrow').textContent='DAVYLAB / 经营目标';
 q.querySelector('h2').textContent=d?(d.goal===501?'4 月底突破 500 位关注者':'12 月 30 日达到 1,500 位关注者'):'公众号增长目标';
 q.querySelector('p').textContent=d?('目标日 '+d.deadline+' · 月收入目标 '+(d.goal===501?'¥1,000':'¥3,000')+'。流量主广告仅为一项收入。'):'实时数据不可用，手工记录仅供参考。';
 $('growthCurrent').textContent=fmt(d?.current);$('growthRemaining').textContent=fmt(d?.left);$('growthPace').textContent=num(d?.pace)?d.pace.toFixed(2):'—';
 $('growthCurrent').nextElementSibling.textContent=d?.stale?'历史快照人数':'当前粉丝 · 首页';
 $('growthRemaining').nextElementSibling.textContent=d?'距离 '+d.goal+' 人':'待同步';
 $('growthTargetStatus').textContent=d?'实时值取自同步中心，手工目标记录独立保存':'等待同步中心';
 q.querySelector('label[for=growthLatest]').textContent='手工订阅记录';
}
ops.target=target;
ops.summary=()=>{
 const d=ops.data;
 if(d)$('growthMetricSummary').textContent='日结趋势 · '+d.fans.length+' 条，截止 '+(d.fans.at(-1)?.date||'—')+'。手工记录独立保留。';
 else $('growthMetricSummary').textContent='同步中心不可达 · 下方仅为手工记录。'
};
function aggregate(items){
 const groups=new Map;
 for(const x of items.filter(x=>num(x.per))){
 const k=x.topic+' · '+x.type.replace('公众号','');
 if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x)}
 const sorted=[...groups].filter(([,a])=>a.length>=3).map(([k,a])=>({k,n:a.length,v:ratio(sum(a.map(r=>r.add)),sum(a.map(r=>r.uv)))})).sort((a,b)=>b.v-a.v);
 const x=sorted[0];return x?'可复测 '+x.k+' · 30 天口径 '+x.n+' 篇，每千阅读新增 '+x.v.toFixed(2)+' 人':'样本不足 · 同领域同形式至少需 3 篇有效详情'
}
function table(d){
 const det=el(panel,'details');det.open=filters.open;det.ontoggle=()=>filters.open=det.open;
 el(det,'summary','作品复盘　'+d.items.length+' 篇 / '+d.rows+' 条周期记录');
 const last=d.items.map(w=>w.date).sort().at(-1);
 el(det,'p','作品最新发布日 '+(last||'—')+' · 快照 '+d.generated+' · 采集跳过 '+Object.entries(d.skipped||{}).map(([k,v])=>k+' '+v).join('、'));
 const controls=el(det,'div',null,'opsLine'),q=el(controls,'input');q.type='search';q.placeholder='按标题搜索';q.value=filters.q;
 function choose(key,values){let s=el(controls,'select');for(const v of values)s.add(new Option(v,v));s.value=values.includes(filters[key])?filters[key]:values[0];s.onchange=()=>{filters[key]=s.value;draw()};return s}
 const f=choose('type',['全部形式','公众号贴图','公众号文章']),g=choose('topic',['全部领域',...new Set(d.items.map(w=>w.topic))]),series=choose('series',['全部栏目',...new Set(d.items.map(w=>w.series))]),sort=choose('sort',['最新发表','累计阅读','累计分享','千读涨粉','收藏率','7天广告','作品 RPM']);
 const note=el(det,'p'),scroll=el(det,'div',null,'opsScroll');
 el(det,'small','— 表示无数据。累计来自发表卡片，30 天指发布后 30 天内的详情，未必已满 30 天。作品 RPM = 同一编号的 7 天广告收入 × 1000 ÷ 同期7天阅读，缺少同期阅读不计算。领域为空时按标题推断。');
 q.oninput=()=>{filters.q=q.value;draw()};
 function draw(){
 const rows=d.items.filter(w=>(!series.selectedIndex||w.series===series.value)&&(!f.selectedIndex||w.type===f.value)&&(!g.selectedIndex||w.topic===g.value)&&w.title.toLowerCase().includes(q.value.trim().toLowerCase()));
 const key=['','read','shares','per','rate','ad','rpm'][sort.selectedIndex];
 rows.sort((a,b)=>key?(b[key]??-1)-(a[key]??-1):b.date.localeCompare(a.date));
 const rates=[['分享','share30'],['收藏','save'],['关注','add']].map(([name,k])=>{
 const valid=rows.filter(w=>num(w[k])&&num(w.uv)&&w.uv>0);
 const v=ratio(sum(valid.map(w=>w[k])),sum(valid.map(w=>w.uv)),100);
 return name+' '+(num(v)?v.toFixed(2)+'%':'—')+' ('+valid.length+'篇)'});
 note.textContent=rows.length+' 篇 · 7天广告 '+rows.filter(w=>num(w.ad)).length+' 篇有记录 · 30天 '+rates.join(' · ')+' · '+aggregate(rows);
 scroll.replaceChildren();let t=el(scroll,'table'),h=el(el(t,'thead'),'tr');
 for(const v of ['作品 / 发表日','累计阅读','累计分享','累计赞','累计留言','7天广告','30天阅读','30天分享','30天留言','30天收藏','30天新增','千读涨粉','收藏率','作品 RPM'])el(h,'th',v);
 const body=el(t,'tbody');
 for(const w of rows){
 const tr=el(body,'tr'),cell=el(tr,'td');
 if(/^https:\/\/mp\.weixin\.qq\.com\//.test(w.url)){const a=el(cell,'a',w.title);a.href=w.url;a.target='_blank';a.rel='noopener noreferrer'}else el(cell,'span',w.title);
 el(cell,'br');el(cell,'small',w.date+' · '+w.topic);
 for(const v of [fmt(w.read),fmt(w.shares),fmt(w.likes),fmt(w.comments),money(w.ad),fmt(w.uv),fmt(w.share30),fmt(w.comment30),fmt(w.save),fmt(w.add),num(w.per)?w.per.toFixed(2):'—',num(w.rate)?w.rate.toFixed(2)+'%':'—',money(w.rpm)])el(tr,'td',v)
 }}
 draw()
}
const filters={q:'',open:false};
function show(d,error){
 ops.data=d;panel.replaceChildren();strip.replaceChildren();
 const header=el(panel,'div',null,'opsLine');el(header,'strong','经营快照');
 const status=error||((d.stale?'超过 48 小时 · ':'')+'生成于 '+d.generated+' 北京时间');
 el(header,'small',status);button(header,'立即同步',()=>sync(true));
 if(d){
 const t=d.traffic,a=d.ad,f=d.fan;
 el(strip,'b',(d.stale?'历史快照':'实时粉丝')+' '+fmt(d.current));el(strip,'span',(f?.date||'日结')+' 净增 '+signed(f?.net));el(strip,'small',status);
 const grid=el(panel,'div',null,'opsCells');
 function cell(s,v,h){let n=el(grid,'div');el(n,'small',s);el(n,'b',v);el(n,'small',h)}
 cell((d.stale?'历史粉丝 · ':'首页粉丝 · ')+(d.live.date||'未提供'),fmt(d.current),d.live.captured_at&&num(Date.parse(d.live.captured_at))?'抓取 '+stamp(d.live.captured_at):'—');
 cell((f?.date||'—')+' 净增',signed(f?.net),'新增 '+fmt(f?.new)+' · 取消 '+fmt(f?.cancel)+' · 日结 '+fmt(f?.total));
 cell((t?.date||'—')+' 阅读人次',fmt(t?.traffic.全部),'分享 '+fmt(t?.share)+' · 收藏 '+fmt(t?.save));
 cell((a?.date||'—')+' 广告',money(a?.income),d.today.slice(0,7)+' 已有 '+d.monthDays+' 天 '+money(d.month));
 cell('近 7 天净增',signed(d.net),d.first.slice(5)+' 至 '+d.last.slice(5)+' · '+d.netDays+'/7 天');
 cell('近 7 天千次阅读收入',money(d.rpm),d.paired+'/7 个配对日 · '+money(d.income)+' / '+fmt(d.reads)+' 人次');
 el(panel,'small','流量主概览累计 '+money(d.overview?.total_income)+' · 各日缺数不补零，作品收入不重复相加。页面打开时和每 15 分钟只读刷新。');
 table(d);
 }else{el(strip,'small',status);button(strip,'重试',()=>sync(true))}
 button(strip,'经营复盘',()=>{changeSection('growth');panel.scrollIntoView({block:'start'})});
 target();renderMetrics();renderGrowthActionPlan()
}
let running=false,lastCheck=0,highest=0;
async function sync(force=false){
 if(running||(!force&&(document.hidden||Date.now()-lastCheck<900000)))return;
 running=true;lastCheck=Date.now();
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),18000);
 try{
 const response=await fetch(endpoint+'?t='+Date.now(),{cache:'no-store',credentials:'omit',redirect:'error',signal:ctl.signal});
 if(!response.ok)throw Error('HTTP '+response.status);
 const d=parse(await response.json());
 if(d.at<highest)throw Error('快照时间倒退');
 highest=d.at;show(d)
 }catch(e){console.warn('INKORA ops',e.message);show(null,'同步中心不可达或数据校验失败 · 未使用旧值')}
 finally{running=false;clearTimeout(timer)}
}
el(strip,'small','正在读取经营快照…');sync(true);
setInterval(()=>sync(),60000);document.addEventListener('visibilitychange',()=>sync());window.addEventListener('pageshow',()=>sync())
})()
