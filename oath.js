import {PosterRevealMotion,GestureContinuity} from './poster-reveal-motion.mjs?v=poster-stable-20261201';
import {singleHandSignal,HandOpening} from './hand-open-core.mjs?v=poster-stable-20261201';
const $=s=>document.querySelector(s),section=$('#oathExperience'),artwork=$('#oathArtwork'),video=$('#oathVideo'),start=$('#oathStart'),scrub=$('#oathScrub');
let motion,manifest,urls=[],assetsPromise,hands,stream,running=false,busy=false,generation=0,raf=0,videoTime=-1;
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
    artwork.src=image.src;artwork.hidden=false;$('#oathEmpty').hidden=true;
    $('#oathFrame').textContent=`第 ${frame+1} / ${manifest.frames.length} 帧`;
    $('#oathPhase').textContent=motion.phase==='forward'?`握拳 → 张开 · 1—${manifest.turnFrame} 帧`:`张开 → 握拳 · ${manifest.turnFrame}—${manifest.frames.length} 帧`;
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
  assetsPromise=(async()=>{
    const r=await fetch('./assets/poster-reveal/frames.json?v=poster-stable-20261201');if(!r.ok)throw new Error('manifest');const m=await r.json();
    if(m.frames?.length!==11||m.turnFrame!==6||m.frames.some((path,i)=>path!==`./assets/poster-reveal/${i+1}.png`))throw new Error('frames');
    const blobs=await Promise.all(m.frames.map(async path=>{
      if(!/^\.\/assets\/poster-reveal\/[a-zA-Z0-9_.-]+$/.test(path))throw new Error('path');
      const response=await fetch(path);if(!response.ok)throw new Error('image');return response.blob();
    }));
    manifest=m;urls=blobs.map(blob=>URL.createObjectURL(blob));motion=new PosterRevealMotion({frameCount:urls.length,turnFrame:m.turnFrame});
    await imageAt(0);render();scrub.min=1;scrub.max=urls.length;scrub.disabled=false;start.disabled=busy;
    $('#oathStrokeHelp').textContent=`从握拳到张开手：第 1—${m.turnFrame} 帧；从张开手到握拳：第 ${m.turnFrame}—${urls.length} 帧。手停画面停，追踪丢失时保持当前帧。再次识别后，请回到暂停位置继续。`;
  })().catch(error=>{assetsPromise=null;start.disabled=true;say('逐帧素材未能载入，请收起后重新打开重试。');throw error;});return assetsPromise;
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
  const tracked=continuity.observe(signal,now);
  if(!tracked.accepted){motion?.invalidate();say('正在等待连续有效识别，画面与当前阶段保持。');return;}
  lastSignal=now;
  const measured=approach.update(signal);
  if(!measured.ready){say('请先用一只手握拳，识别后慢慢张开；左右手均可。');return;}
  if(tracked.resumed)motion.invalidate();
  const state=motion.update(measured.progress,tracked.elapsed,{fingersClosing:signal.fingersClosing});render(state.frame,state.position);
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
    say('请先用一只手握拳，识别后逐渐张开手掌。');detect(token);
  }catch(e){if(token===generation)stop(e.name==='NotAllowedError'?'摄像头未获允许，可使用逐帧滑杆。':e.name==='NotFoundError'?'未找到摄像头，可使用逐帧滑杆。':'准备失败，请重试；也可使用逐帧滑杆。');}
  finally{if(token===generation){busy=false;start.disabled=!urls.length;}}
});
$('#oathReset').addEventListener('click',()=>{resetTracking();say(running?'已重置，请先握拳，再开始张合手掌。':'已回到第一帧。');});
scrub.addEventListener('input',()=>{if(running||busy)stop('手动逐帧体验中。');const value=Number(scrub.value)-1;motion.frame=Math.round(value);motion.position=value;motion.depth=null;motion.phase=value<=motion.turn?'forward':'return';render(motion.frame,value);});
$('#oathClose').addEventListener('click',()=>{stop();section.hidden=true;document.querySelector('[data-group="oath"]').focus();});
$('#oathArchive').addEventListener('click',()=>{$('[data-filter="oath"]').click();$('#archive').scrollIntoView({behavior:'smooth'});});
$('#oathFullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await section.requestFullscreen();}catch{say('当前浏览器暂不支持全屏。');}});
$('#gestureCards').addEventListener('click',event=>{if(!event.target.closest('[data-group="oath"]'))return;event.stopPropagation();document.dispatchEvent(new CustomEvent('gesture-session-start',{detail:'oath'}));section.hidden=false;section.scrollIntoView({behavior:'smooth'});loadAssets().catch(()=>{});},true);
document.addEventListener('gesture-session-start',event=>{if(event.detail!=='oath'&&(running||busy))stop();});
document.querySelector('[data-group="both"]').addEventListener('click',()=>{if(running||busy)stop();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(running||busy))stop('页面已离开，摄像头已关闭。');});window.addEventListener('pagehide',()=>stop());
const card=document.querySelector('[data-group="oath"]');card.querySelector('.badge').textContent='含已开放体验';card.querySelector('.badge').classList.add('live');card.querySelector('.card-bottom span').textContent='进入体验与档案';
