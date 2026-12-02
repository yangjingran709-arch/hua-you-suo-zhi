'use strict';
const groups={both:{name:'双手左右挥舞',description:'从双手的开合与摆动，发现画面中的力量。',action:'左右摆动双手，回应画面的变化。',ids:[12,13,14,15]},forward:{name:'向前挥动',description:'沿着人物的动作方向，理解前进的动势。',action:'将手向前挥动，回应画面中的前进动作。',ids:[8,10,17]},flag:{name:'单手左右挥舞',description:'追随旗帜的方向，观察图像中的号召。',action:'单手左右挥舞，呼应画报中的举旗动作。',ids:[1,16]},oath:{name:'单手张合',description:'从手掌的张合，走近画报的文字与情绪。',action:'张开与握紧单手，观察图像与文字的呼应。',ids:[5,6,7]}};
let records=[],filter='all',query='',current=null,currentPage=0,lastFocus=null;
const $=s=>document.querySelector(s),escapeHTML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function illustration(type){if(type==='oath')return `<svg class="ppt-gesture hand-open-graphic" viewBox="182 116 137 734" width="137" height="734" role="img" aria-label="单手张合动作示意"><image data-href="./assets/optimized/figure-3.webp" width="482" height="968"/></svg>`;return `<img class="ppt-gesture" data-lazy-src="./assets/gesture-${type}.svg" alt="${groups[type].name}，PPT原图动作示意">`;}
$('#gestureCards').innerHTML=Object.entries(groups).map(([key,g],i)=>`<button class="gesture-card" data-group="${key}"><span class="card-top"><span>0${i+1}</span><span class="badge ${key==='both'?'live':''}">${key==='both'?'含已开放体验':'动作示意 · 交互筹备中'}</span></span><span class="hand-illustration">${illustration(key)}</span><h3>${g.name}</h3><p>${g.description}</p><span class="card-bottom"><span>${key==='both'?'进入体验与档案':'查看示意与画报'}</span><span>↗</span></span></button>`).join('');
document.querySelectorAll('[data-group]').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.group==='both'){ $('#experience').hidden=false;$('#experience').scrollIntoView({behavior:'smooth'});}else openGroup(b.dataset.group);}));
function openGroup(key){setFilter(key);$('#archive').scrollIntoView({behavior:'smooth'});}
function setFilter(key){filter=key;document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===key)));render();}
document.querySelectorAll('[data-filter]').forEach(b=>b.addEventListener('click',()=>setFilter(b.dataset.filter)));
$('#search').addEventListener('input',e=>{query=e.target.value.trim().toLowerCase();render();});
function inGroup(record,key){return groups[key].ids.includes(record.id);}
function archiveNumber(record){return String(records.indexOf(record)+1).padStart(2,'0');}
function archiveTitle(record){return record.id===12?escapeHTML(record.title).replace('：','：<br>'):escapeHTML(record.title);}
function render(){const shown=records.filter(r=>(filter==='all'||inGroup(r,filter))&&JSON.stringify([r.title,r.fields]).toLowerCase().includes(query));$('#resultCount').textContent=`${filter==='all'?'全部画报':groups[filter].name} / 共 ${shown.length} 组${filter==='all'?'':' · '+groups[filter].action+((filter==='both'||filter==='forward'||filter==='oath'||filter==='flag')?'':'（交互设想，当前可阅读原件）')}`;$('#emptyResults').hidden=shown.length>0;$('#archiveGrid').innerHTML=shown.map(r=>`<button class="archive-card" data-record="${r.id}" aria-label="查看${escapeHTML(r.title)}原件与出处"><span class="archive-image"><img src="${r.images[0]}" alt="${escapeHTML(r.title)}原件扫描图" loading="lazy"><span class="image-tag">原件扫描 / ${archiveNumber(r)}</span></span><span class="archive-caption"><span>${escapeHTML(r.fields['时间']==='无'?'年代未详':r.fields['时间'])}</span><span>${groups[r.group].name}</span></span><h3>${archiveTitle(r)}</h3><span class="read-link">原件与出处 ↗</span></button>`).join('');document.querySelectorAll('[data-record]').forEach(b=>b.addEventListener('click',()=>openRecord(Number(b.dataset.record))));}
const formatValue=v=>!v||v==='无'||v==='无明确信息'?'原资料未注明':escapeHTML(v);
function fieldsHTML(r,names){return '<dl>'+names.map(n=>`<dt>${n==='时间'?'作品时间':n}</dt><dd>${formatValue(r.fields[n])}</dd>`).join('')+'</dl>';}
function openRecord(id){current=records.find(r=>r.id===id);currentPage=0;lastFocus=document.activeElement;const r=current;$('#recordContent').innerHTML=`<div class="record-layout"><div class="record-visual"><button class="record-image-button" id="zoomOpen" aria-label="放大查看原件"><img id="recordImage" src="${r.images[0]}" alt="${escapeHTML(r.title)}原件扫描图"></button><span class="hint">原件扫描图 · 点击放大阅读</span>${r.images.length>1?'<div class="page-thumbs">'+r.images.map((src,i)=>`<button data-page="${i}" aria-pressed="${i===0}">原件 ${i+1}</button>`).join('')+'</div>':''}</div><article class="record-info"><span class="small-label">档案 ${archiveNumber(r)} / ${groups[r.group].name}</span><h2 id="recordTitle">${escapeHTML(r.title)}</h2><h3>基本信息</h3>${fieldsHTML(r,['时间','发行单位','发行地点'])}<h3>历史背景 · 据项目资料</h3><p>${formatValue(r.fields['相关事件'])}</p><h3>手势设计说明 · 本项目设想</h3><p>${groups[r.group].action} 手势归类为本项目的设计处理，不属于原件史料记载。</p><section class="source-section"><h3>档案出处</h3>${fieldsHTML(r,['薄册档案名','薄册档案号','子档案名','子档案号','档案做成时间'])}</section>${r.note?`<p class="record-note">待核对：${escapeHTML(r.note)}</p>`:''}<p class="source-footnote">图像与信息据《日本馆藏中国共产党宣传漫画史料汇编（1921—1945）· 交互制作筛选3版》整理。本页保留所供文档的作品名称和档案著录；未提供可核查的原档直达链接。</p><div class="record-actions"><a id="downloadOriginal" href="${r.images[0]}" download="${escapeHTML(r.title)}-原件.png">下载当前原件 ↓</a></div></article></div>`;$('#zoomOpen').addEventListener('click',openZoom);document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>{currentPage=Number(b.dataset.page);$('#recordImage').src=r.images[currentPage];$('#downloadOriginal').href=r.images[currentPage];document.querySelectorAll('[data-page]').forEach(t=>t.setAttribute('aria-pressed',String(t===b)));}));$('#recordDialog').showModal();document.body.classList.add('no-scroll');}
function closeRecord(){$('#recordDialog').close();}
$('#closeRecord').addEventListener('click',closeRecord);$('#recordDialog').addEventListener('close',()=>{document.body.classList.remove('no-scroll');lastFocus?.focus();});
function openZoom(){$('#zoomImage').src=current.images[currentPage];$('#zoomImage').alt=current.title+'原件放大图';$('#zoomRange').value=100;$('#zoomImage').style.width='100%';$('#zoomDialog').showModal();}
$('#zoomRange').addEventListener('input',e=>{$('#zoomImage').style.width=e.target.value+'%';});$('#closeZoom').addEventListener('click',()=>$('#zoomDialog').close());
for(const dialog of [$('#recordDialog'),$('#zoomDialog')])dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
$('#experienceArchive').addEventListener('click',()=>openGroup('both'));
let videoPromise=null,videoURL=null;
async function loadVideo(){
 if(videoURL)return videoURL;const existing=$('#showcase').getAttribute('src')||$('#showcase').dataset.src;if(existing){videoURL=existing;return videoURL;}if(videoPromise)return videoPromise;
 const button=$('#playVideo');button.disabled=true;button.querySelector('strong').textContent='正在载入视频…';
 videoPromise=(async()=>{
  const response=await fetch('./assets/video.json?v=showcase-v2-20261202');if(!response.ok)throw new Error('无法载入视频');
  const manifest=await response.json();
  if(manifest.src){
   // A local fast-start MP4 lets the browser buffer progressively and seek using HTTP ranges.
   videoURL=manifest.src;
  }else{
   let completed=0;const parts=await Promise.all(manifest.parts.map(async p=>{
    const r=await fetch(p);if(!r.ok)throw new Error('视频载入失败');const bytes=await r.arrayBuffer();completed++;
    button.querySelector('small').textContent='已载入 '+Math.round(completed/manifest.parts.length*100)+'%';return bytes;
   }));videoURL=URL.createObjectURL(new Blob(parts,{type:'video/mp4'}));
  }
  $('#showcase').src=videoURL;button.hidden=true;button.disabled=false;return videoURL;
 })().catch(error=>{videoURL=null;videoPromise=null;button.disabled=false;button.querySelector('strong').textContent='载入失败，点击重试';button.querySelector('small').textContent='请检查网络连接';throw error;});
 return videoPromise;
}
$('#showcase').addEventListener('error',()=>{
 videoURL=null;videoPromise=null;const button=$('#playVideo');button.hidden=false;button.disabled=false;
 button.querySelector('strong').textContent='载入失败，点击重试';button.querySelector('small').textContent='请检查网络连接';
});
$('#playVideo').addEventListener('click',()=>{
 const video=$('#showcase'),button=$('#playVideo');
 const source=video.getAttribute('src')||video.dataset.src;
 if(source){
  videoURL=source;if(!video.getAttribute('src'))video.src=source;if(video.error)video.load();
  // Call play directly from the user gesture, including Safari's activation policy.
  button.hidden=true;video.play().catch(()=>{button.hidden=false;button.disabled=false;});return;
 }
 loadVideo().then(()=>video.play()).catch(()=>{});
});
function prepareVideoSource(){const video=$('#showcase');if(!video.getAttribute('src')&&video.dataset.src)video.src=video.dataset.src;}
$('#showcase').addEventListener('pointerdown',prepareVideoSource,{passive:true});
$('#showcase').addEventListener('keydown',event=>{if([' ','Enter','MediaPlayPause'].includes(event.key))prepareVideoSource();});
$('#showcase').addEventListener('play',()=>{$('#playVideo').hidden=true;});
$('#downloadVideo').addEventListener('click',async()=>{const button=$('#downloadVideo');button.disabled=true;try{const url=await loadVideo();const a=document.createElement('a');a.href=url;a.download='画有所指-展示视频.mp4';a.click();}catch{}finally{button.disabled=false;}});
fetch('./data.json?v=shanghai-flag-20261202').then(r=>{if(!r.ok)throw new Error('资料载入失败');return r.json();}).then(data=>{records=data;render();}).catch(()=>{$('#resultCount').textContent='画报资料暂时未能载入，请刷新页面重试。';});
