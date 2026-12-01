import {ForwardMotion,median} from './forward-core.mjs?v=pacific-20261201';
import {oathSignal,oathRange,oathProgress} from './oath-core.mjs?v=oath-20261201';
const $=s=>document.querySelector(s),section=$('#oathExperience'),artwork=$('#oathArtwork'),video=$('#oathVideo'),start=$('#oathStart'),scrub=$('#oathScrub');
let motion,manifest,urls=[],assetsPromise,pose,hands,stream,running=false,busy=false,generation=0,raf=0,videoTime=-1;
let far=null,near=null,collecting=null,reacquire=true,lastSignal=0,lastResult=0,renderGeneration=0,processing=false;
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
    $('#oathPhase').textContent=motion.phase==='forward'?'举拳靠耳 · 1—7 帧':`离耳放下 · 7—${manifest.frames.length} 帧`;
    scrub.value=position;
  }).catch(()=>say('本帧未能载入，请重新打开体验。'));
}
function clearCalibration(){far=near=null;collecting=null;reacquire=true;lastSignal=0;lastResult=0;motion?.reset();
  for(const id of ['oathFar','oathNear'])$('#'+id).setAttribute('aria-pressed','false');render();}
function stop(message='摄像头已关闭，当前画面保留。'){
  generation++;running=false;busy=false;collecting=null;cancelAnimationFrame(raf);
  stream?.getTracks().forEach(track=>track.stop());stream=null;video.srcObject=null;
  start.disabled=!urls.length;start.textContent='开始抬手宣誓';$('#oathFar').disabled=true;$('#oathNear').disabled=true;say(message);
}
function loadAssets(){
  if(assetsPromise)return assetsPromise;
  assetsPromise=(async()=>{
    const r=await fetch('./assets/oath/frames.json');if(!r.ok)throw new Error('manifest');const m=await r.json();
    if(m.frames.length<8||m.turnFrame!==7)throw new Error('frames');
    const blobs=await Promise.all(m.frames.map(async path=>{
      if(!/^\.\/assets\/oath\/[a-zA-Z0-9_.-]+$/.test(path))throw new Error('path');
      const response=await fetch(path);if(!response.ok)throw new Error('image');return response.blob();
    }));
    manifest=m;urls=blobs.map(blob=>URL.createObjectURL(blob));motion=new ForwardMotion({frameCount:urls.length,turnFrame:7});
    await imageAt(0);render();scrub.max=urls.length-1;scrub.disabled=false;start.disabled=busy;
    $('#oathStrokeHelp').textContent=`右拳从下方举向右耳：第 1—7 帧；离开右耳并放下：第 7—${urls.length} 帧。手停画面停，松拳或追踪丢失时保持当前帧。再次识别后，请回到暂停位置继续。`;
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
function calibrate(kind){if(!running)return;if(kind==='near'&&far===null){say('请先记录下方起点。');return;}
  collecting={kind,samples:[],since:performance.now()};say(kind==='far'?'请将右拳放在右肩下方，停稳约一秒。':'请将右拳举到右耳旁，停稳约一秒。');}
function receive(poseResult,handResult,now){
  const signal=oathSignal(poseResult.poseLandmarks,handResult,video.videoWidth/video.videoHeight||4/3);
  if(signal.reason){
    if(collecting){collecting.samples=[];collecting.since=now;}
    if(now-lastSignal>450){reacquire=true;say(signal.reason==='body'?'请让头部、双肩和右腕清晰入镜，画面保持。':signal.reason==='fist'?'请握紧右拳，画面保持。':'请将右拳和右腕清晰放入镜头，左手不控制动画。');}return;
  }
  const lost=now-lastSignal>450;lastSignal=now;
  if(collecting){
    if(collecting.kind==='far'&&!signal.lowered){collecting.samples=[];collecting.since=now;say('请先将右拳放低至右肩下方。');return;}
    if(collecting.kind==='near'&&(signal.verticalGap>.45||signal.distance>.85)){collecting.samples=[];collecting.since=now;say('请继续举起右拳，靠近右耳侧面，避免遮住耳朵。');return;}
    collecting.samples.push(signal.distance);if(collecting.samples.length>30)collecting.samples.shift();
    if(now-collecting.since<1000||collecting.samples.length<8)return;
    const value=median(collecting.samples);if(Math.max(...collecting.samples)-Math.min(...collecting.samples)>.20){collecting.samples=[];collecting.since=now;say('请保持头部与右拳稳定约一秒。');return;}
    const kind=collecting.kind;collecting=null;
    if(kind==='far'){far=value;near=null;motion.reset();render();$('#oathFar').setAttribute('aria-pressed','true');$('#oathNear').setAttribute('aria-pressed','false');say('下方起点已记录。请举拳至右耳，记录耳旁终点。');}
    else if(oathRange(far,value)){near=value;motion.reset();render();reacquire=true;$('#oathNear').setAttribute('aria-pressed','true');say('校准完成。请先放下右拳回到下方起点，再举向右耳。');}
    else say('起点和终点差距不足，请重新放低右拳记录起点，再记录右耳旁位置。');return;
  }
  const range=oathRange(far,near);if(!range){say(far===null?'请握紧右拳放低，点击「记录下方」。':'请举起右拳至右耳，点击「记录耳旁」。');return;}
  let progress=oathProgress(signal,range);
  // Reaching the near endpoint requires actual elevation to the ear, not just moving toward the lens.
  if(signal.verticalGap>.45)progress=Math.min(progress,.90);
  if(lost)reacquire=true;
  if(reacquire){const target=motion.depth??0;if(Math.abs(progress-target)>.15){say(target<.15?'请先放下右拳，回到下方起点。':'请将右拳回到暂停时的位置，画面会继续跟随。');return;}reacquire=false;lastResult=now;}
  const state=motion.update(progress,lastResult?now-lastResult:50);lastResult=now;render(state.frame,state.position);
  say(state.phase==='done'?'已完成一轮。再次举起右拳可重新开始。':state.phase==='forward'?'右拳逐渐靠近右耳，图像与文字随动作显现。':'右拳离开右耳并放下，画面随动作进入回程。');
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
    clearCalibration();running=true;videoTime=-1;lastSignal=performance.now();start.textContent='结束抬手宣誓';$('#oathFar').disabled=false;$('#oathNear').disabled=false;
    say('请让头部、双肩和右拳入镜，先记录下方起点。');detect(token);
  }catch(e){if(token===generation)stop(e.name==='NotAllowedError'?'摄像头未获允许，可使用逐帧滑杆。':e.name==='NotFoundError'?'未找到摄像头，可使用逐帧滑杆。':'准备失败，请重试；也可使用逐帧滑杆。');}
  finally{if(token===generation){busy=false;start.disabled=!urls.length;}}
});
$('#oathFar').addEventListener('click',()=>calibrate('far'));$('#oathNear').addEventListener('click',()=>calibrate('near'));
$('#oathReset').addEventListener('click',()=>{clearCalibration();say(running?'已重置，请重新记录下方与右耳旁位置。':'已回到第一帧。');});
scrub.addEventListener('input',()=>{if(running||busy)stop('手动逐帧体验中。');const value=Number(scrub.value);motion.frame=Math.round(value);motion.position=value;motion.depth=null;motion.phase=value<=motion.turn?'forward':'return';render(motion.frame,value);});
$('#oathClose').addEventListener('click',()=>{stop();section.hidden=true;document.querySelector('[data-group="oath"]').focus();});
$('#oathArchive').addEventListener('click',()=>{$('[data-filter="oath"]').click();$('#archive').scrollIntoView({behavior:'smooth'});});
$('#oathFullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await section.requestFullscreen();}catch{say('当前浏览器暂不支持全屏。');}});
$('#gestureCards').addEventListener('click',event=>{if(!event.target.closest('[data-group="oath"]'))return;event.stopPropagation();document.dispatchEvent(new CustomEvent('gesture-session-start',{detail:'oath'}));section.hidden=false;section.scrollIntoView({behavior:'smooth'});loadAssets().catch(()=>{});},true);
document.addEventListener('gesture-session-start',event=>{if(event.detail!=='oath'&&(running||busy))stop();});
document.querySelector('[data-group="both"]').addEventListener('click',()=>{if(running||busy)stop();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(running||busy))stop('页面已离开，摄像头已关闭。');});window.addEventListener('pagehide',()=>stop());
const card=document.querySelector('[data-group="oath"]');card.querySelector('.badge').textContent='含已开放体验';card.querySelector('.badge').classList.add('live');card.querySelector('.card-bottom span').textContent='进入体验与档案';
