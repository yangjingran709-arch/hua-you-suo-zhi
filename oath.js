import {fistShape} from './wochi-core.mjs?v=wochi-20261201';
import {PosterRevealMotion,GestureContinuity} from './poster-reveal-motion.mjs?v=poster-stable-20261201';
import {singleHandSignal,HandOpening} from './hand-open-core.mjs?v=poster-stable-20261201';
const $=s=>document.querySelector(s),section=$('#oathExperience'),artwork=$('#oathArtwork'),video=$('#oathVideo'),start=$('#oathStart'),scrub=$('#oathScrub');
let motion,manifest,urls=[],assetsPromise,hands,stream,running=false,busy=false,generation=0,raf=0,videoTime=-1;
let theme='reveal',assetGeneration=0;
const themeAssets={reveal:{directory:'poster-reveal',file:'frames.json?v=poster-stable-20261201',count:11,turn:6},wochi:{directory:'wochi',file:'manifest.json?v=wochi-20261201',count:11,turn:6},revolution:{directory:'revolution-song',file:'manifest.json?v=revolution-20261202',count:13,turn:7}};
const approach=new HandOpening(),continuity=new GestureContinuity();
let lastSignal=0,renderGeneration=0,processing=false;
const decoded=new Map();
const say=text=>{if($('#oathStatus').textContent!==text)$('#oathStatus').textContent=text;};
function imageAt(frame){
  if(decoded.has(frame))return decoded.get(frame);
  const image=new Image();image.src=urls[frame];
  const promise=image.decode().then(()=>image).catch(error=>{decoded.delete(frame);throw error;});decoded.set(frame,promise);
  // Keep only a small decoded window; original high-resolution PNG bytes remain unmodified.
  for(const key of decoded.keys())if(Math.abs(key-frame)>1)decoded.delete(key);
  return promise;
}
function render(frame=motion?.frame??0,position=motion?.position??0){
  if(!manifest||!urls.length)return;
  const token=++renderGeneration;
  imageAt(frame).then(image=>{
    if(token!==renderGeneration)return;
    artwork.src=image.src;if(theme==='wochi')section.querySelector('.oath-stage').style.background=frame===0||frame===10?'#a01819':'#a01816';else if(theme==='revolution')section.querySelector('.oath-stage').style.background=manifest.backgrounds[frame];else section.querySelector('.oath-stage').style.removeProperty('background');artwork.hidden=false;$('#oathEmpty').hidden=true;
    $('#oathFrame').textContent=`第 ${frame+1} / ${manifest.frames.length} 帧`;
    $('#oathPhase').textContent=motion.phase==='forward'?(theme==='wochi'?`张开 → 握拳 · 1—${manifest.turnFrame} 帧`:`握拳 → 张开 · 1—${manifest.turnFrame} 帧`):(theme==='wochi'?`握拳 → 张开 · ${manifest.turnFrame}—${manifest.frames.length} 帧`:`张开 → 握拳 · ${manifest.turnFrame}—${manifest.frames.length} 帧`);
    scrub.value=frame+1;
  }).catch(()=>say('本帧未能载入，请重新打开体验。'));
}
function resetTracking(){approach.reset();continuity.reset();lastSignal=0;motion?.reset();render();}
function stop(message='摄像头已关闭，当前画面保留。'){
  generation++;running=false;busy=false;cancelAnimationFrame(raf);
  stream?.getTracks().forEach(track=>track.stop());stream=null;video.srcObject=null;
  start.disabled=!urls.length;start.textContent='开始手势体验';say(message);
}
function loadAssets(){
  if(assetsPromise)return assetsPromise;
  const assetToken=assetGeneration,selected=theme,config=themeAssets[theme];
  assetsPromise=(async()=>{
    const r=await fetch(`./assets/${config.directory}/${config.file}`);if(!r.ok)throw new Error('manifest');const m=await r.json();
    if(selected!=='reveal'){m.backgrounds=m.frames.map(f=>f.background);m.frames=m.frames.map(f=>f.path);}
    if(m.frames?.length!==config.count||m.turnFrame!==config.turn||m.frames.some((path,i)=>path!==`./assets/${config.directory}/${i+1}.png`))throw new Error('frames');
    const blobs=await Promise.all(m.frames.map(async path=>{
      if(!/^\.\/assets\/(?:poster-reveal|wochi|revolution-song)\/[a-zA-Z0-9_.-]+$/.test(path))throw new Error('path');
      const response=await fetch(path);if(!response.ok)throw new Error('image');return response.blob();
    }));
    if(assetToken!==assetGeneration)return;
    manifest=m;urls=blobs.map(blob=>URL.createObjectURL(blob));motion=new PosterRevealMotion({frameCount:urls.length,turnFrame:m.turnFrame});
    await imageAt(0);if(assetToken!==assetGeneration)return;render();scrub.min=1;scrub.max=urls.length;scrub.disabled=false;start.disabled=busy;
    $('#oathStrokeHelp').textContent=selected==='wochi'?'先张手停在第 1 帧。慢慢握拳：第 1—6 帧；再慢慢张开：第 6—11 帧。半张手停帧，中途反向沿当前段回退；手部丢失时保持当前画面。':`从握拳到张开手：第 1—${m.turnFrame} 帧；从张开手到握拳：第 ${m.turnFrame}—${urls.length} 帧。手停画面停，追踪丢失时保持当前帧。再次识别后，请回到暂停位置继续。`;
  })().catch(error=>{if(assetToken!==assetGeneration)return;assetsPromise=null;start.disabled=true;say('逐帧素材未能载入，请收起后重新打开重试。');throw error;});return assetsPromise;
}
const scripts=new Map();
function loadScript(name,path){
  if(window[name])return Promise.resolve();if(scripts.has(name))return scripts.get(name);
  const promise=new Promise((resolve,reject)=>{
    let script=[...document.scripts].find(s=>s.src===new URL(path,document.baseURI).href);const owned=!script;
    if(!script){script=document.createElement('script');script.src=path;}
    const timer=setTimeout(fail,30000);
    function fail(){clearTimeout(timer);if(owned)script.remove();scripts.delete(name);reject(new Error(name));}
    script.addEventListener('load',()=>{clearTimeout(timer);window[name]?resolve():fail();},{once:true});script.addEventListener('error',fail,{once:true});
    if(owned)document.head.append(script);
  });scripts.set(name,promise);return promise;
}
function receive(handResult,now){
  const signal=singleHandSignal(null,handResult,approach.lock?{...approach.lock,allowLabelCorrection:!continuity.recovering&&now-lastSignal<450}:null,video.videoWidth/video.videoHeight||4/3);
  if(signal.reason){
    continuity.missing();motion?.invalidate();
    if(approach.baseline===null){approach.samples=[];approach.pendingSide=null;}
    say(signal.reason==='one-hand'?'请只保留一只手，当前帧与阶段保持。':'暂未稳定识别到控制手，当前帧与阶段保持。');return;
  }
  if(theme!=='reveal'){
    const index=(handResult.multiHandedness||[]).findIndex(h=>h.label===signal.label);
    const shape=fistShape(handResult.multiHandLandmarks?.[index],video.videoWidth/video.videoHeight||4/3);
    if(!shape||(!approach.lock&&!shape.frontVisible)){continuity.missing();motion?.invalidate();say(theme==='wochi'?'请张开手掌正对镜头，手指清晰入镜；当前帧保持。':'请将握拳的手正对镜头，四指清晰入镜；当前帧保持。');return;}
    signal.openness=theme==='wochi'?shape.fist:shape.openness;signal.fingersClosing=theme==='wochi'?shape.fingers.every(v=>v>=.28):shape.fingers.every(v=>v<=.72);
  }
  const tracked=continuity.observe(signal,now);
  if(!tracked.accepted){motion?.invalidate();say('正在等待连续有效识别，画面与当前阶段保持。');return;}
  lastSignal=now;
  const measured=approach.update(signal);
  if(!measured.ready){say(theme==='wochi'?'请先张开一只手，手掌正对镜头；识别后慢慢握拳。左右手均可。':'请先用一只手握拳，识别后慢慢张开；左右手均可。');return;}
  if(tracked.resumed)motion.invalidate();
  const state=motion.update(measured.progress,tracked.elapsed,{fingersClosing:signal.fingersClosing});render(state.frame,state.position);
  if(theme==='wochi'){say(state.phase==='done'?'已停在第 11 帧；再次握拳开始下一轮。':state.phase==='open'?'文字已相碰，保持第 6 帧；慢慢张开手掌，文字随之分开。':state.phase==='forward'?'慢慢握拳，文字按四指弯曲程度逐帧相碰。':'慢慢张开手掌，画面逐帧推进；反向握拳可沿当前段回退。');return;}
  if(theme==='revolution'){say(state.phase==='done'?'已停在第 13 帧。再次张手开始下一轮。':state.phase==='open'?'第 7 帧已到位并保持。慢慢收拢四指，继续推进后半段。':state.phase==='forward'?'慢慢张开四指，画面随张开程度推进第 1—7 帧。':'慢慢握拳，画面随收拢程度推进第 7—13 帧；反向张手可回退。');return;}
  say(state.phase==='done'?'已停在第 11 帧。再次张手开始下一轮。':state.phase==='open'?'第 6 帧已稳定锁定。四指明显收拢并持续后，再逐步隐去。':state.phase==='forward'?'慢慢张开手；张开稳定约 120 毫秒后锁定第 6 帧。':'慢慢握拳，画面按收拢程度逐帧隐去；反向张手可回退。');
}
async function detect(token){
  if(!running||token!==generation)return;
  if(processing){raf=requestAnimationFrame(()=>detect(token));return;}
  try{
    if(video.readyState>=2&&video.currentTime!==videoTime){
      videoTime=video.currentTime;processing=true;
      try{
      // Capture only for local Hands inference; no camera pixels are uploaded.
      capture.width=video.videoWidth;capture.height=video.videoHeight;capture.getContext('2d').drawImage(video,0,0);
      let handResult;hands.onResults(r=>{handResult=r;});
      await hands.send({image:capture});if(!running||token!==generation)return;
      if(handResult)receive(handResult,performance.now());
      else {continuity.missing();motion?.invalidate();say('等待有效手部数据，当前帧和阶段保持。');}
      }finally{processing=false;}
    }
    if(running&&token===generation)raf=requestAnimationFrame(()=>detect(token));
  }catch{if(token===generation)stop('识别中断，请重新开始，或使用逐帧滑杆。');}
}
const capture=document.createElement('canvas');
start.addEventListener('click',async()=>{
  if(running){stop();return;}if(busy)return;
  if(!navigator.mediaDevices?.getUserMedia){say('摄像头不可用，请通过 HTTPS 打开，或使用逐帧滑杆。');return;}
  document.dispatchEvent(new CustomEvent('gesture-session-start',{detail:'oath'}));busy=true;start.disabled=true;const token=++generation;say('正在准备本地手势识别…');
  try{
    await loadAssets();await loadScript('Hands','./assets/vendor/mediapipe-hands/hands.js');if(token!==generation)return;
    if(!hands){hands=new window.Hands({locateFile:file=>'./assets/vendor/mediapipe-hands/'+file});hands.setOptions({maxNumHands:2,modelComplexity:0,minDetectionConfidence:.65,minTrackingConfidence:.65});}
    const requested=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:20,max:24}}});
    if(token!==generation||section.hidden||document.hidden){requested.getTracks().forEach(t=>t.stop());return;}
    stream=requested;video.srcObject=stream;await video.play();if(token!==generation||document.hidden){requested.getTracks().forEach(t=>t.stop());return;}
    resetTracking();running=true;videoTime=-1;lastSignal=performance.now();start.textContent='结束手势体验';
    say(theme==='wochi'?'请先张开一只手，手掌正对镜头，再慢慢握拳。':'请先用一只手握拳，识别后逐渐张开手掌。');detect(token);
  }catch(e){if(token===generation)stop(e.name==='NotAllowedError'?'摄像头未获允许，可使用逐帧滑杆。':e.name==='NotFoundError'?'未找到摄像头，可使用逐帧滑杆。':'准备失败，请重试；也可使用逐帧滑杆。');}
  finally{if(token===generation){busy=false;start.disabled=!urls.length;}}
});
$('#oathReset').addEventListener('click',()=>{resetTracking();say(running?(theme==='wochi'?'已重置，请先张开手掌，再慢慢握拳。':'已重置，请先握拳，再开始张合手掌。'):'已回到第一帧。');});
scrub.addEventListener('input',()=>{if(running||busy)stop('手动逐帧体验中。');const value=Number(scrub.value)-1;motion.frame=Math.round(value);motion.position=value;motion.depth=null;motion.phase=value<=motion.turn?'forward':'return';render(motion.frame,value);});
$('#oathClose').addEventListener('click',()=>{stop();section.hidden=true;document.querySelector('[data-group="oath"]').focus();});
$('#oathArchive').addEventListener('click',()=>{$('[data-filter="oath"]').click();$('#archive').scrollIntoView({behavior:'smooth'});});
$('#oathFullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await section.requestFullscreen();}catch{say('当前浏览器暂不支持全屏。');}});
$('#gestureCards').addEventListener('click',event=>{if(!event.target.closest('[data-group="oath"]'))return;event.stopPropagation();document.dispatchEvent(new CustomEvent('gesture-session-start',{detail:'oath'}));section.hidden=false;section.scrollIntoView({behavior:'smooth'});loadAssets().catch(()=>{});},true);
document.addEventListener('gesture-session-start',event=>{if(event.detail!=='oath'&&(running||busy))stop();});
document.querySelector('[data-group="both"]').addEventListener('click',()=>{if(running||busy)stop();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(running||busy))stop('页面已离开，摄像头已关闭。');});window.addEventListener('pagehide',()=>stop());
const card=document.querySelector('[data-group="oath"]');card.querySelector('.badge').textContent='含已开放体验';card.querySelector('.badge').classList.add('live');card.querySelector('.card-bottom span').textContent='进入体验与档案';

// Theme switch preserves the original poster's wording, display mask and motion controller.
const themeNodes=['#oathTitle','#oathArtwork','.experience-controls .small-label','.experience-controls h3','.experience-controls h3 + p','#oathSequence','#oathArtworkHelp'];
const originalContent=themeNodes.map(selector=>{const el=section.querySelector(selector);return {selector,html:el.innerHTML,alt:el.getAttribute('alt')};});
for(const button of section.querySelectorAll('[data-oath-theme]'))button.addEventListener('click',()=>{
 if(theme===button.dataset.oathTheme)return;stop();theme=button.dataset.oathTheme;assetGeneration++;renderGeneration++;assetsPromise=null;
 urls.forEach(url=>URL.revokeObjectURL(url));urls=[];decoded.clear();manifest=null;motion=null;approach.reset();continuity.reset();
 artwork.hidden=true;$('#oathEmpty').hidden=false;start.disabled=true;scrub.disabled=true;section.dataset.theme=theme;
 for(const saved of originalContent){const el=section.querySelector(saved.selector);if(saved.alt!==null)el.alt=saved.alt;else el.innerHTML=saved.html;}
 if(theme==='wochi'){
  $('#oathTitle').textContent='我耻 · 文字相碰撞';artwork.alt='我耻：文字相碰撞的原始逐帧画面';
  section.querySelector('.small-label').textContent='单手张合 · 张开，再握拳，再张开';
  section.querySelector('.experience-controls h3').innerHTML='握拳相碰，<br>张手分开。';
  section.querySelector('.experience-controls h3 + p').textContent='先张开一只手，手掌正对镜头。慢慢收拢四指握拳，文字由第 1 帧来到第 6 帧；再慢慢张开手掌，从第 6 帧来到第 11 帧。左右手均可，全程使用同一只手。只有手指弯曲控制帧进度，移动手的位置或远近不会控制画面。';
  $('#oathSequence').textContent='先张手：第 1 帧。握拳到位后保持第 6 帧；再逐渐张开：第 6—11 帧。手停画面停，中途反向沿当前帧段回退。';
  $('#oathArtworkHelp').textContent='直接切换上传的 11 张原始 PNG，保留所有文字、图案、边框与背景。不裁剪、不拉伸、不重绘、不叠加遮罩。无需摄像头时可使用逐帧滑杆。';
 }
 if(theme==='revolution'){
  $('#oathTitle').textContent='国民革命歌 · 文字相碰撞';artwork.alt='国民革命歌：文字相碰撞的原始逐帧画面';
  section.querySelector('.small-label').textContent='单手张合 · 握拳，张开，再握拳';
  section.querySelector('.experience-controls h3').innerHTML='张手相碰，<br>握拳收回。';
  section.querySelector('.experience-controls h3 + p').textContent='先将一只握拳的手正对镜头，再慢慢张开四指，画面从第 1 帧推进到第 7 帧；然后慢慢收拢成拳，从第 7 帧推进到第 13 帧。左右手均可，全程使用同一只手。张开程度 0 为握拳、1 为完全张开；只有手指关节弯曲控制进度，手的位置和远近不参与映射。';
  $('#oathSequence').textContent='先握拳：第 1 帧。张开到位并稳定后保持第 7 帧；再逐渐握拳：第 7—13 帧。手停画面停，中途反向沿当前帧段回退。';
  $('#oathArtworkHelp').textContent='直接切换上传的 13 张原始 PNG，保留全部文字、图案、边框、背景及笔触。不裁剪、不拉伸、不重绘、不加遮罩或渐变。无需摄像头时可使用逐帧滑杆。';
 }
 section.querySelectorAll('[data-oath-theme]').forEach(el=>el.setAttribute('aria-pressed',el===button));
 say(theme==='wochi'?'先张开一只手，再慢慢握拳。摄像头图像仅在浏览器本地处理。':'先识别握拳，再用手掌张合控制画面。摄像头图像仅在浏览器本地处理。');loadAssets().catch(()=>{});
});
