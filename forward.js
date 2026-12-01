import {ForwardMotion, handSignal, calibrationRange, median, clamp} from './forward-core.mjs';
const $ = s => document.querySelector(s);
const section = $('#forwardExperience'), artwork = $('#forwardArtwork'), status = $('#forwardStatus');
const start = $('#forwardStart'), scrub = $('#forwardScrub'), video = $('#forwardVideo');
const motion = new ForwardMotion();
let images = [], assetsPromise, detector, modelPromise, stream, running = false, busy = false;
let generation = 0, raf = 0, videoTime = -1, lastSignal = 0, lastResult = 0;
let selectedHand = null, far = null, near = null, collecting = null, reacquire = false;
let lastPosition = null;
const say = message => {if(status.textContent !== message) status.textContent = message;};
function render(frame = motion.frame, position = motion.position) {
  if (!images.length) return;
  artwork.src = images[frame].src;
  artwork.hidden = false;
  $('#forwardEmpty').hidden = true;
  $('#forwardFrame').textContent = `第 ${frame+1} / 8 帧`;
  $('#forwardPhase').textContent = motion.phase === 'forward' ? '后 → 前 · 1—4 帧' : '前 → 后 · 4—8 帧';
  scrub.value = position;
}
function stop(message='体验已结束，画面已保留。') {
  generation++;running=false;busy=false;collecting=null;cancelAnimationFrame(raf);
  stream?.getTracks().forEach(track=>track.stop());stream=null;video.srcObject=null;
  start.textContent='开始手势体验';start.disabled=!images.length;
  $('#forwardFar').disabled=true;$('#forwardNear').disabled=true;say(message);
}
function clearCalibration(){
  far=null;near=null;selectedHand=null;lastPosition=null;lastResult=0;reacquire=false;collecting=null;
  motion.reset();render();
  $('#forwardFar').setAttribute('aria-pressed','false');$('#forwardNear').setAttribute('aria-pressed','false');
}
function loadModel(){
  if(window.Hands)return Promise.resolve();
  if(modelPromise)return modelPromise;
  modelPromise=new Promise((resolve,reject)=>{
    let script=[...document.scripts].find(s=>s.src.endsWith('/assets/vendor/mediapipe-hands/hands.js'));
    const owned=!script;
    if(!script){script=document.createElement('script');script.src='./assets/vendor/mediapipe-hands/hands.js';}
    const timer=setTimeout(()=>fail(),20000);
    function fail(){clearTimeout(timer);script.remove();modelPromise=null;reject(new Error('model'));}
    script.addEventListener('load',()=>{clearTimeout(timer);window.Hands?resolve():fail();},{once:true});
    script.addEventListener('error',fail,{once:true});
    if(owned)document.head.append(script);
  });
  return modelPromise;
}
function loadAssets() {
  if(assetsPromise) return assetsPromise;
  assetsPromise = (async()=>{
    const response = await fetch('./assets/forward/frames.json');
    if(!response.ok) throw new Error('frames');
    const manifest = await response.json();
    if(manifest.frames?.length !== 8) throw new Error('frames');
    const loaded = await Promise.all(manifest.frames.map(async path=>{
      if(!/^\.\/assets\/forward\/[a-zA-Z0-9_.-]+$/.test(path)) throw new Error('path');
      const image = new Image(); image.src = path; await image.decode(); return image;
    }));
    if(loaded.some(im=>im.naturalWidth!==loaded[0].naturalWidth || im.naturalHeight!==loaded[0].naturalHeight)) throw new Error('size');
    images=loaded;render();scrub.disabled=false;start.disabled=false;
  })().catch(error=>{assetsPromise=null;start.disabled=true;say('逐帧原图暂未载入，请稍后重试。');throw error;});
  return assetsPromise;
}
function calibrate(kind){
  if(!running) return;
  if(kind==='near' && far===null){say('请先记录后方起点。');return;}
  collecting={kind,samples:[],since:performance.now()};
  say(kind==='far'?'请在离镜头较远处握拳，保持不动约一秒。':'请将同一只拳头移近镜头，保持不动约一秒。');
}
function results(result){
  if(!running)return;
  const now=performance.now(), hands=result.multiHandLandmarks||[];
  const candidates=hands.map((lm,i)=>({signal:handSignal(lm,video.videoWidth/video.videoHeight||4/3), label:result.multiHandedness?.[i]?.label,score:result.multiHandedness?.[i]?.score||0})).filter(h=>h.signal?.fist&&h.score>=.65);
  const hand=candidates.find(h=>!selectedHand||h.label===selectedHand);
  if(!hand){
    if(collecting){collecting.samples=[];collecting.since=now;}
    if(now-lastSignal>450){reacquire=true;say(hands.length?'请握紧拳头，画面保持当前帧。':'未识别到拳头，画面保持当前帧。');}
    return;
  }
  if(!selectedHand)selectedHand=hand.label;
  const signal=hand.signal;
  const lost=now-lastSignal>450;lastSignal=now;
  if(collecting){
    collecting.samples.push(signal.size);
    if(collecting.samples.length>35)collecting.samples.shift();
    if(now-collecting.since<1000 || collecting.samples.length<12)return;
    const value=median(collecting.samples);
    const deviation=Math.max(...collecting.samples)-Math.min(...collecting.samples);
    if(deviation>value*.16){collecting.samples=[];collecting.since=now;say('请保持拳头位置和朝向稳定，再记录一秒。');return;}
    const kind=collecting.kind;collecting=null;
    if(kind==='far'){
      far=value;near=null;motion.reset();render();
      $('#forwardFar').setAttribute('aria-pressed','true');$('#forwardNear').setAttribute('aria-pressed','false');
      say('后方起点已记录。请将拳头移近镜头，记录前方终点。');
    }else if(calibrationRange(far,value)){
      near=value;$('#forwardNear').setAttribute('aria-pressed','true');
      motion.reset();reacquire=true;say('校准完成。请收回拳头到后方起点，再向前挥动。');
    }else say('前后距离差太小，请保持拳头朝向，靠近一些再记录前方终点。');
    return;
  }
  if(far===null || near===null){say(far===null?'请在后方握拳，点击「记录后方」。':'请靠近镜头，点击「记录前方」。');return;}
  // Reacquisition cannot jump the artwork to a different point in the gesture.
  if(!calibrationRange(far,near)){say('请先记录后方起点与前方终点。');return;}
  const depth=clamp((signal.size-far)/(near-far));
  const target=motion.depth===null?0:motion.depth;
  if(lost)reacquire=true;
  if(reacquire){
    if(Math.abs(depth-target)>.15){say(target<.15?'请收回拳头至后方起点。':'请将拳头回到暂停位置，画面会继续跟随。');return;}
    reacquire=false;lastPosition={x:signal.x,y:signal.y};lastResult=now;
  }
  // Reject a newly appearing hand or a sudden tracking jump.
  if(lastPosition && Math.hypot(signal.x-lastPosition.x,signal.y-lastPosition.y)>.3){reacquire=true;return;}
  lastPosition={x:signal.x,y:signal.y};
  const state=motion.update(depth,lastResult?now-lastResult:40);lastResult=now;render(state.frame,state.position);
  say(state.phase==='done'?'已完成一轮。再次向前挥拳可开始下一轮。':state.phase==='return'?'收回拳头，画面随距离进入第 4—8 帧。':'握拳向镜头靠近，画面随距离进入第 1—4 帧。');
}
async function detect(token){
  if(!running||token!==generation)return;
  try{
    if(video.readyState>=2&&video.currentTime!==videoTime){videoTime=video.currentTime;await detector.send({image:video});}
    if(running&&token===generation)raf=requestAnimationFrame(()=>detect(token));
  }catch{if(token===generation)stop('手势识别中断，请重新开始；也可用下方滑杆逐帧体验。');}
}
start.addEventListener('click',async()=>{
  if(running){stop();return;}if(busy)return;
  if(!navigator.mediaDevices?.getUserMedia){say('摄像头不可用，请通过 HTTPS 打开网站，或使用逐帧滑杆。');return;}
  document.dispatchEvent(new CustomEvent('gesture-session-start',{detail:'forward'}));
  busy=true;start.disabled=true;const token=++generation;say('正在准备本地手势识别…');
  try{
    await loadAssets();await loadModel();if(token!==generation)return;
    if(!detector){
      detector=new window.Hands({locateFile:file=>'./assets/vendor/mediapipe-hands/'+file});
      detector.setOptions({maxNumHands:1,modelComplexity:0,minDetectionConfidence:.65,minTrackingConfidence:.65});detector.onResults(results);
    }
    const requested=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:24,max:30}}});
    if(token!==generation||section.hidden||document.hidden){requested.getTracks().forEach(t=>t.stop());return;}
    stream=requested;video.srcObject=stream;await video.play();
    if(token!==generation||document.hidden){requested.getTracks().forEach(t=>t.stop());return;}
    clearCalibration();running=true;videoTime=-1;lastSignal=performance.now();lastResult=0;
    start.textContent='结束手势体验';$('#forwardFar').disabled=false;$('#forwardNear').disabled=false;
    say('请在后方握拳，然后点击「记录后方」。');detect(token);
  }catch(error){if(token===generation)stop(error.name==='NotAllowedError'?'摄像头未获允许，可使用逐帧滑杆体验。':error.name==='NotFoundError'?'未找到摄像头，可使用逐帧滑杆体验。':'准备失败，请重试；也可使用逐帧滑杆体验。');}
  finally{if(token===generation){busy=false;start.disabled=!images.length;}}
});
$('#forwardFar').addEventListener('click',()=>calibrate('far'));
$('#forwardNear').addEventListener('click',()=>calibrate('near'));
$('#forwardReset').addEventListener('click',()=>{clearCalibration();say(running?'已重置，请重新记录后方和前方位置。':'已回到第一帧。');});
scrub.addEventListener('input',()=>{
  if(running||busy)stop('手动逐帧体验中。');
  const value=Number(scrub.value);motion.position=value;motion.frame=Math.round(value);motion.depth=null;motion.phase=value<=3?'forward':'return';render(motion.frame,value);
});
$('#forwardClose').addEventListener('click',()=>{stop();section.hidden=true;document.querySelector('[data-group="forward"]').focus();});
$('#forwardArchive').addEventListener('click',()=>{$('[data-filter="forward"]').click();$('#archive').scrollIntoView({behavior:'smooth'});});
$('#forwardFullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await section.requestFullscreen();}catch{say('浏览器暂不支持全屏，可使用浏览器自带全屏。');}});
// Capture before the existing card listener; the original archive filter remains accessible below.
$('#gestureCards').addEventListener('click',event=>{
  const card=event.target.closest('[data-group="forward"]');if(!card)return;
  event.stopPropagation();document.dispatchEvent(new CustomEvent('gesture-session-start',{detail:'forward'}));
  section.hidden=false;section.scrollIntoView({behavior:'smooth'});loadAssets().catch(()=>{});
},true);
document.addEventListener('gesture-session-start',event=>{if(event.detail!=='forward'&&(running||busy))stop();});
document.querySelector('[data-group="both"]').addEventListener('click',()=>{if(running||busy)stop();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(running||busy))stop('页面已离开，摄像头已关闭。');});
window.addEventListener('pagehide',()=>stop());
const card=document.querySelector('[data-group="forward"]');
card.querySelector('.badge').textContent='含已开放体验';card.querySelector('.badge').classList.add('live');
card.querySelector('.card-bottom span').textContent='进入体验与档案';
