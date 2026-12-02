import {TimedCarPunchMotion as CarPunchMotion} from './car-punch-core.mjs?v=car-responsive-20261202';
import {ForwardMotion, handSignal, calibrationRange, median, clamp} from './forward-core.mjs?v=pacific-20261201';
const $ = s => document.querySelector(s);
const section = $('#forwardExperience'), artwork = $('#forwardArtwork'), status = $('#forwardStatus');
const start = $('#forwardStart'), scrub = $('#forwardScrub'), video = $('#forwardVideo');
const themes={
  qianjin:{title:'前进月刊 · 挥锤向前',alt:'前进月刊：骑马人物挥舞锤子的原始逐帧画面',manifest:'./assets/forward/frames.json',count:8,turn:4,red:'#7b0715',ratio:'3/4',heading:'手向前，<br>画面随之向前。'},
  car:{title:'革命画报第七十期 · 车被砸坏',alt:'革命画报第七十期：车被砸坏、坏人飞出的原始逐帧画面',manifest:'./assets/forward/car-smash/frames.json',count:8,turn:8,red:'#9b1312',ratio:'1116/836',heading:'挥拳向前，<br>冲击画面。',mode:'car'},
  pacific:{title:'太平洋劳动者 · 挥锤向下',alt:'太平洋劳动者：锤子向下砸去的原始逐帧画面',manifest:'./assets/forward/pacific/frames.json',count:9,turn:5,red:'#961717',ratio:'4/3',heading:'握拳向前，<br>锤子随之向下。'}
};
let theme=themes.qianjin, motion = new ForwardMotion();
const imageCache=new Map();
let images = [], detector, modelPromise, stream, running = false, busy = false;
let generation = 0, raf = 0, videoTime = -1, lastSignal = 0, lastResult = 0;
let selectedHand = null, far = null, near = null, collecting = null, reacquire = false;
let lastPosition = null,carCalibration=null,carResetTimer=null;
const say = message => {if(status.textContent !== message) status.textContent = message;};
function cancelCarReset(){if(carResetTimer!==null){clearTimeout(carResetTimer);carResetTimer=null;}}
function syncCarReset(){
 if(theme.mode!=='car'||!running||motion.phase!=='locked'){cancelCarReset();return;}
 if(carResetTimer!==null)return;const current=motion,token=generation;
 carResetTimer=setTimeout(()=>{carResetTimer=null;if(!running||token!==generation||motion!==current||theme.mode!=='car')return;motion.tick(performance.now());render();if(motion.phase==='wait-start')say('本轮已完成，画面与进度条已自动归零。前后位置已保留，收回起点后可直接开始下一轮。');},Math.max(1,1000-(performance.now()-motion.lockedAt)));
}
function render(frame = motion.frame, position = motion.position) {
  if (!images.length) return;
  artwork.src = images[frame].src;
  artwork.hidden = false;
  $('#forwardEmpty').hidden = true;
  $('#forwardFrame').textContent = `第 ${frame+1} / ${theme.count} 帧`;
  $('#forwardPhase').textContent = theme.mode==='car'?(motion.phase==='locked'?'第 8 帧 · 约 1 秒后自动归零':motion.phase==='wait-start'?'先回到后方起点':'有效前推 · 1—8 帧'):motion.phase === 'forward' ? `后 → 前 · 1—${theme.turn} 帧` : `前 → 后 · ${theme.turn}—${theme.count} 帧`;
  scrub.value = position;syncCarReset();
}
function stop(message='体验已结束，画面已保留。') {
  cancelCarReset();
  generation++;running=false;busy=false;collecting=null;if(theme.mode==='car')motion.invalidate();cancelAnimationFrame(raf);
  stream?.getTracks().forEach(track=>track.stop());stream=null;video.srcObject=null;
  start.textContent='开始手势体验';start.disabled=!images.length;
  $('#forwardFar').disabled=true;$('#forwardNear').disabled=true;say(message);
}
function clearCalibration(){
  far=null;near=null;selectedHand=null;lastPosition=null;lastResult=0;reacquire=false;collecting=null;
  motion.reset();render();
  $('#forwardFar').setAttribute('aria-pressed','false');$('#forwardNear').setAttribute('aria-pressed','false');
}
function restoreCarCalibration(){
 if(theme.mode!=='car'||!carCalibration||!calibrationRange(carCalibration.far,carCalibration.near))return false;
 far=carCalibration.far;near=carCalibration.near;selectedHand=carCalibration.hand;lastPosition=null;lastResult=0;collecting=null;reacquire=false;motion.reset();render();
 $('#forwardFar').setAttribute('aria-pressed','true');$('#forwardNear').setAttribute('aria-pressed','true');return true;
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
  const requestedTheme=theme;
  let promise=imageCache.get(requestedTheme);
  if(!promise){
    promise=(async()=>{
      const response=await fetch(requestedTheme.manifest);
      if(!response.ok)throw new Error('frames');
      const manifest=await response.json();
      if(manifest.frames?.length!==requestedTheme.count)throw new Error('frames');
      const loaded=await Promise.all(manifest.frames.map(async path=>{
        if(!/^\.\/assets\/forward\/(?:(?:pacific|car-smash)\/)?[a-zA-Z0-9_.-]+$/.test(path))throw new Error('path');
        const image=new Image();image.src=path;await image.decode();return image;
      }));
      if(loaded.some(im=>im.naturalWidth!==loaded[0].naturalWidth||im.naturalHeight!==loaded[0].naturalHeight))throw new Error('size');
      return loaded;
    })().catch(error=>{imageCache.delete(requestedTheme);throw error;});
    imageCache.set(requestedTheme,promise);
  }
  return promise.then(loaded=>{
    if(theme!==requestedTheme)return;
    images=loaded;render();scrub.disabled=false;start.disabled=busy;
  }).catch(error=>{
    if(theme===requestedTheme){start.disabled=true;say('逐帧原图暂未载入，请重新选择本主题重试。');}
    throw error;
  });
}
function selectTheme(key){
  const next=themes[key];if(!next)return;
  stop();theme=next;images=[];motion=theme.mode==='car'?new CarPunchMotion():new ForwardMotion({frameCount:theme.count,turnFrame:theme.turn});clearCalibration();const restored=restoreCarCalibration();
  start.disabled=true;scrub.disabled=true;scrub.max=theme.count-1;scrub.value=0;
  artwork.hidden=true;artwork.alt=theme.alt;
  $('#forwardEmpty').hidden=false;$('#forwardEmpty').textContent='正在载入原图…';
  $('#forwardTitle').textContent=theme.title;
  $('#forwardHeading').innerHTML=theme.heading;
  $('#forwardReset').textContent=theme.mode==='car'?'回到首帧（保留位置）':'回到首帧 / 重新校准';
  $('#forwardFrame').textContent=`第 1 / ${theme.count} 帧`;
  $('#forwardPhase').textContent=`后 → 前 · 1—${theme.turn} 帧`;
  $('#forwardStrokeHelp').textContent=theme.mode==='car'?'前推只增加第 1—8 帧，轻微回摆保持。到达第 8 帧后停留约 1 秒，画面和进度条自动回到初始状态，不需要点击按钮或确认收拳。前后位置保持记录，拳头回到起始区域后即可继续下一轮。中途丢手或突变保持进度，末帧的自动复位不依赖手继续留在镜头中。':`后方向前：第 1—${theme.turn} 帧。到达前方后收回：第 ${theme.turn}—${theme.count} 帧。手停时画面停，松拳或离开镜头时保留当前帧。一轮结束后，再向前挥拳即可重复。`;
  $('#forwardImageHelp').textContent=`仅切换提供的 ${theme.count} 张原图，不重绘、裁剪、混合或修改原图。无需摄像头时，可拖动滑杆或用方向键逐帧查看。`;
  section.dataset.mode=theme.mode||'original';
  $('#forwardInstructions').textContent=theme.mode==='car'?'保持握拳与拳头朝向，用同一只手从后方向镜头推进，接近已记录的前方位置即可完成。第 8 帧停留约 1 秒后会自动切回首帧、进度条归零，无需手动操作。收拳回到起点即可继续下一轮，前后位置会保留。左右手任选一只，图像仅在浏览器本地处理。':'保持握拳与拳头朝向，将手从离镜头较远的位置挥向镜头，再慢慢收回。左右手任选一只，全程用同一只手。';
  section.style.setProperty('--forward-red',theme.red);section.style.setProperty('--forward-ratio',theme.ratio);
  document.querySelectorAll('[data-forward-theme]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.forwardTheme===key)));
  say(restored?'已记住前后两个位置，点击开始后收回起始区域即可连续挥拳。':'先记录后方与前方位置，再开始挥拳。摄像头图像仅在浏览器本地处理。');
  loadAssets().catch(()=>{});
}
document.querySelectorAll('[data-forward-theme]').forEach(button=>button.addEventListener('click',()=>selectTheme(button.dataset.forwardTheme)));
function calibrate(kind){
  if(!running) return;
  if(kind==='near' && far===null){say('请先记录后方起点。');return;}
  collecting={kind,samples:[],since:performance.now()};
  say(kind==='far'?'请在离镜头较远处握拳，保持不动约一秒。':'请将同一只拳头移近镜头，保持不动约一秒。');
}
function results(result){
  if(!running)return;
  const now=performance.now(), hands=result.multiHandLandmarks||[];
  const candidates=hands.map((lm,i)=>({signal:handSignal(lm,video.videoWidth/video.videoHeight||4/3), label:result.multiHandedness?.[i]?.label,score:result.multiHandedness?.[i]?.score||0})).filter(h=>h.signal?.fist&&h.score>=(theme.mode==='car'?.55:.65));
  let hand=candidates.find(h=>!selectedHand||h.label===selectedHand);
  if(!hand&&theme.mode==='car'&&candidates.length===1&&lastPosition&&now-lastSignal<300&&Math.hypot(candidates[0].signal.x-lastPosition.x,candidates[0].signal.y-lastPosition.y)<.15){hand=candidates[0];selectedHand=hand.label;if(carCalibration)carCalibration.hand=hand.label;}
  if(!hand){
    if(theme.mode==='car')motion.invalidate();
    if(collecting){collecting.samples=[];collecting.since=now;}
    if(now-lastSignal>450){reacquire=true;say(hands.length?'请握紧拳头，画面保持当前帧。':'未识别到拳头，画面保持当前帧。');}
    return;
  }
  if(!selectedHand)selectedHand=hand.label;
  const signal=hand.signal;if(theme.mode==='car')lastPosition={x:signal.x,y:signal.y};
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
      far=value;near=null;if(theme.mode==='car')carCalibration=null;motion.reset();render();
      $('#forwardFar').setAttribute('aria-pressed','true');$('#forwardNear').setAttribute('aria-pressed','false');
      say('后方起点已记录。请将拳头移近镜头，记录前方终点。');
    }else if(calibrationRange(far,value)){
      near=value;if(theme.mode==='car')carCalibration={far,near,hand:selectedHand};$('#forwardNear').setAttribute('aria-pressed','true');
      motion.reset();reacquire=true;say('校准完成。请收回拳头到后方起点，再向前挥动。');
    }else say('前后距离差太小，请保持拳头朝向，靠近一些再记录前方终点。');
    return;
  }
  if(far===null || near===null){say(far===null?'请在后方握拳，点击「记录后方」。':'请靠近镜头，点击「记录前方」。');return;}
  if(theme.mode==='car'){
    const depth=Math.max(0,(signal.size-far)/(near-far));
    const state=motion.update(depth,now,{x:signal.x,y:signal.y});render(state.frame,state.position);
    say(state.phase==='locked'?'本轮动作已完成，停留约 1 秒后自动回到首帧、进度条归零。无需点击按钮。':state.phase==='wait-start'?(state.rounds?`第 ${state.rounds} 轮已完成，画面与进度条已归零。前后位置保留；收回起点后直接开始下一轮。`:'已在首帧，前后位置已保留。收回起点后即可向前挥拳。'):'有效向前推进中 · 轻微回摆保持当前帧。');return;
  }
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
  say(state.phase==='done'?'已完成一轮。再次向前挥拳可开始下一轮。':state.phase==='return'?`收回拳头，画面随距离进入第 ${theme.turn}—${theme.count} 帧。`:`握拳向镜头靠近，画面随距离进入第 1—${theme.turn} 帧。`);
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
      detector.onResults(results);
    }
    detector.setOptions({maxNumHands:1,modelComplexity:0,minDetectionConfidence:theme.mode==='car'?.55:.65,minTrackingConfidence:theme.mode==='car'?.55:.65});
    const requested=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:24,max:30}}});
    if(token!==generation||section.hidden||document.hidden){requested.getTracks().forEach(t=>t.stop());return;}
    stream=requested;video.srcObject=stream;await video.play();
    if(token!==generation||document.hidden){requested.getTracks().forEach(t=>t.stop());return;}
    clearCalibration();const restored=restoreCarCalibration();running=true;videoTime=-1;lastSignal=performance.now();lastResult=0;
    start.textContent='结束手势体验';$('#forwardFar').disabled=false;$('#forwardNear').disabled=false;
    say(restored?'前后位置已恢复。请收回后方起点，再向前挥拳；每轮结束自动归零，无需重复记录。':'请在后方握拳，然后点击「记录后方」。');detect(token);
  }catch(error){if(token===generation)stop(error.name==='NotAllowedError'?'摄像头未获允许，可使用逐帧滑杆体验。':error.name==='NotFoundError'?'未找到摄像头，可使用逐帧滑杆体验。':'准备失败，请重试；也可使用逐帧滑杆体验。');}
  finally{if(token===generation){busy=false;start.disabled=!images.length;}}
});
$('#forwardFar').addEventListener('click',()=>calibrate('far'));
$('#forwardNear').addEventListener('click',()=>calibrate('near'));
$('#forwardReset').addEventListener('click',()=>{if(restoreCarCalibration()){say('已回到首帧，前后位置已保留。收回起点后可继续挥拳；需要更换位置时再次点击记录按钮。');return;}clearCalibration();say(running?'已重置，请重新记录后方和前方位置。':'已回到第一帧。');});
scrub.addEventListener('input',()=>{
  if(running||busy)stop('手动逐帧体验中。');
  const value=Number(scrub.value);motion.position=value;motion.frame=Math.round(value);motion.depth=null;motion.phase=value<=motion.turn?'forward':'return';render(motion.frame,value);
});
$('#forwardClose').addEventListener('click',()=>{stop();section.hidden=true;document.querySelector('[data-group="forward"]').focus();});
$('#forwardArchive').addEventListener('click',()=>{if(theme.mode==='car'){$('[data-filter="flag"]').click();$('#archive').scrollIntoView({behavior:'smooth'});document.querySelector('[data-record="2"]')?.click();return;}$('[data-filter="forward"]').click();$('#archive').scrollIntoView({behavior:'smooth'});});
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
