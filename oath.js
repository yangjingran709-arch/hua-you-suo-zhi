import {ForwardMotion} from './forward-core.mjs?v=pacific-20261201';
import {singleHandSignal,HandOpening} from './hand-open-core.mjs?v=hand-open6-20261201';
const $=s=>document.querySelector(s),section=$('#oathExperience'),artwork=$('#oathArtwork'),video=$('#oathVideo'),start=$('#oathStart'),scrub=$('#oathScrub');
let motion,manifest,urls=[],assetsPromise,pose,hands,stream,running=false,busy=false,generation=0,raf=0,videoTime=-1;
const approach=new HandOpening();
let reacquire=true,lastSignal=0,lastResult=0,renderGeneration=0,processing=false;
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
    scrub.value=position;
  }).catch(()=>say('本帧未能载入，请重新打开体验。'));
}
function resetTracking(){approach.reset();reacquire=true;lastSignal=0;lastResult=0;motion?.reset();render();}
function stop(message='摄像头已关闭，当前画面保留。'){
  generation++;running=false;busy=false;cancelAnimationFrame(raf);
  stream?.getTracks().forEach(track=>track.stop());stream=null;video.srcObject=null;
  start.disabled=!urls.length;start.textContent='开始单手张合';say(message);
}
function loadAssets(){
  if(assetsPromise)return assetsPromise;
  assetsPromise=(async()=>{
    const r=await fetch('./assets/oath/frames.json?v=hand-open6-20261201');if(!r.ok)throw new Error('manifest');const m=await r.json();
    if(m.frames.length<3||!Number.isInteger(m.turnFrame)||m.turnFrame<2||m.turnFrame>=m.frames.length)throw new Error('frames');
    const blobs=await Promise.all(m.frames.map(async path=>{
      if(!/^\.\/assets\/oath\/[a-zA-Z0-9_.-]+$/.test(path))throw new Error('path');
      const response=await fetch(path);if(!response.ok)throw new Error('image');return response.blob();
    }));
    manifest=m;urls=blobs.map(blob=>URL.createObjectURL(blob));motion=new ForwardMotion({frameCount:urls.length,turnFrame:m.turnFrame});
    await imageAt(0);render();scrub.max=urls.length-1;scrub.disabled=false;start.disabled=busy;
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
function receive(poseResult,handResult,now){
  const signal=singleHandSignal(poseResult.poseLandmarks,handResult,approach.lock?{...approach.lock,allowLabelCorrection:now-lastSignal<450&&!reacquire}:null,video.videoWidth/video.videoHeight||4/3);
  if(signal.reason){
    reacquire=true;
    if(approach.baseline===null){approach.samples=[];approach.pendingSide=null;}
    if(now-lastSignal>450){reacquire=true;say(signal.reason==='one-hand'?'请只保留一只手在镜头内，画面保持当前帧。':signal.reason==='same-hand'?'请让同一只手重新入镜，画面保持当前帧。':'请将一只手清晰放入镜头，画面保持当前帧。');}return;
  }
  const lost=now-lastSignal>450;lastSignal=now;
  const measured=approach.update(signal);
  if(!measured.ready){say('请先用一只手握拳，识别后慢慢张开；左右手均可。');return;}
  const progress=measured.progress;
  if(lost)reacquire=true;
  if(reacquire){const target=motion.depth??0;if(Math.abs(progress-target)>.15){say(target<.15?'请先握拳回到起点。':'请将手恢复到暂停时的开合程度，继续控制画面。');return;}reacquire=false;lastResult=now;}
  const state=motion.update(progress,lastResult?now-lastResult:50);lastResult=now;render(state.frame,state.position);
  say(state.phase==='done'?'已完成一轮。再次张开手可重新开始。':state.phase==='forward'?`慢慢张开手，画面随张开程度推进到第 ${manifest.turnFrame} 帧。`:'慢慢握拳，画面随闭合程度进入回程。');
}
async function detect(token){
  if(!running||token!==generation)return;
  if(processing){raf=requestAnimationFrame(()=>detect(token));return;}
  try{
    if(video.readyState>=2&&video.currentTime!==videoTime){
      videoTime=video.currentTime;processing=true;
      try{
      // Both models see an identical captured frame, avoiding inter-model motion mismatch.
      capture.width=video.videoWidth;capture.height=video.videoHeight;capture.getContext('2d').drawImage(video,0,0);
      let poseResult,handResult;pose.onResults(r=>{poseResult=r;});hands.onResults(r=>{handResult=r;});
      await pose.send({image:capture});if(!running||token!==generation)return;
      await hands.send({image:capture});if(!running||token!==generation)return;
      if(poseResult&&handResult)receive(poseResult,handResult,performance.now());
      }finally{processing=false;}
    }
    if(running&&token===generation)raf=requestAnimationFrame(()=>detect(token));
  }catch{if(token===generation)stop('识别中断，请重新开始，或使用逐帧滑杆。');}
}
const capture=document.createElement('canvas');
start.addEventListener('click',async()=>{
  if(running){stop();return;}if(busy)return;
  if(!navigator.mediaDevices?.getUserMedia){say('摄像头不可用，请通过 HTTPS 打开，或使用逐帧滑杆。');return;}
  document.dispatchEvent(new CustomEvent('gesture-session-start',{detail:'oath'}));busy=true;start.disabled=true;const token=++generation;say('正在准备本地手势与身体识别…');
  try{
    await loadAssets();await Promise.all([loadScript('Hands','./assets/vendor/mediapipe-hands/hands.js'),loadScript('Pose','./assets/vendor/mediapipe-pose/pose.js')]);if(token!==generation)return;
    if(!hands){hands=new window.Hands({locateFile:file=>'./assets/vendor/mediapipe-hands/'+file});hands.setOptions({maxNumHands:2,modelComplexity:0,minDetectionConfidence:.65,minTrackingConfidence:.65});}
    if(!pose){pose=new window.Pose({locateFile:file=>'./assets/vendor/mediapipe-pose/'+file});pose.setOptions({modelComplexity:0,smoothLandmarks:true,enableSegmentation:false,minDetectionConfidence:.65,minTrackingConfidence:.65});}
    const requested=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:20,max:24}}});
    if(token!==generation||section.hidden||document.hidden){requested.getTracks().forEach(t=>t.stop());return;}
    stream=requested;video.srcObject=stream;await video.play();if(token!==generation||document.hidden){requested.getTracks().forEach(t=>t.stop());return;}
    resetTracking();running=true;videoTime=-1;lastSignal=performance.now();start.textContent='结束单手张合';
    say('请先用一只手握拳，识别后逐渐张开手掌。');detect(token);
  }catch(e){if(token===generation)stop(e.name==='NotAllowedError'?'摄像头未获允许，可使用逐帧滑杆。':e.name==='NotFoundError'?'未找到摄像头，可使用逐帧滑杆。':'准备失败，请重试；也可使用逐帧滑杆。');}
  finally{if(token===generation){busy=false;start.disabled=!urls.length;}}
});
$('#oathReset').addEventListener('click',()=>{resetTracking();say(running?'已重置，请先握拳，再开始张合手掌。':'已回到第一帧。');});
scrub.addEventListener('input',()=>{if(running||busy)stop('手动逐帧体验中。');const value=Number(scrub.value);motion.frame=Math.round(value);motion.position=value;motion.depth=null;motion.phase=value<=motion.turn?'forward':'return';render(motion.frame,value);});
$('#oathClose').addEventListener('click',()=>{stop();section.hidden=true;document.querySelector('[data-group="oath"]').focus();});
$('#oathArchive').addEventListener('click',()=>{$('[data-filter="oath"]').click();$('#archive').scrollIntoView({behavior:'smooth'});});
$('#oathFullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await section.requestFullscreen();}catch{say('当前浏览器暂不支持全屏。');}});
$('#gestureCards').addEventListener('click',event=>{if(!event.target.closest('[data-group="oath"]'))return;event.stopPropagation();document.dispatchEvent(new CustomEvent('gesture-session-start',{detail:'oath'}));section.hidden=false;section.scrollIntoView({behavior:'smooth'});loadAssets().catch(()=>{});},true);
document.addEventListener('gesture-session-start',event=>{if(event.detail!=='oath'&&(running||busy))stop();});
document.querySelector('[data-group="both"]').addEventListener('click',()=>{if(running||busy)stop();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(running||busy))stop('页面已离开，摄像头已关闭。');});window.addEventListener('pagehide',()=>stop());
const card=document.querySelector('[data-group="oath"]');card.querySelector('.badge').textContent='含已开放体验';card.querySelector('.badge').classList.add('live');card.querySelector('.card-bottom span').textContent='进入体验与档案';
