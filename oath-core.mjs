import {handSignal,clamp} from './forward-core.mjs?v=pacific-20261201';
export function oathSignal(pose, hands, aspect=4/3){
  if(!Array.isArray(pose)||pose.length<33)return {reason:'body'};
  const valid=i=>pose[i]&&Number.isFinite(pose[i].x)&&Number.isFinite(pose[i].y)&&(pose[i].visibility??0)>=.6;
  if(![8,11,12].every(valid))return {reason:'body'};
  const distance=(a,b)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
  const span=distance(pose[11],pose[12]);
  if(span<.12)return {reason:'body'};
  const candidates=(hands.multiHandLandmarks||[]).map((lm,i)=>({lm,score:hands.multiHandedness?.[i]?.score??0,signal:handSignal(lm,aspect)}))
    .filter(h=>h.score>=.65&&h.signal).sort((a,b)=>distance(a.lm[0],pose[16])-distance(b.lm[0],pose[16]));
  // Coordinates are from the same unmirrored camera frame. Pose wrist 16 is anatomical right.
  let hand;
  if(valid(16)){
    hand=candidates[0];
    if(!hand||distance(hand.lm[0],pose[16])/span>.55)return {reason:'right'};
  }else{
    // Hands labels assume a mirrored selfie input; capture here is unmirrored.
    hand=candidates.find(h=>hands.multiHandedness[(hands.multiHandLandmarks||[]).indexOf(h.lm)]?.label==='Left');
    if(!hand)return {reason:'right'};
  }
  if(!hand.signal.fist)return {reason:'fist'};
  const center=[0,5,9,13,17].reduce((p,i)=>({x:p.x+hand.lm[i].x/5,y:p.y+hand.lm[i].y/5}),{x:0,y:0});
  return {palmScale:hand.signal.size/span,distance:distance(center,pose[8])/span,verticalGap:(center.y-pose[8].y)/span,
    lowered:(center.y-pose[12].y)/span>.30,reason:null};
}
export function oathRange(far,near){
  return Number.isFinite(far)&&Number.isFinite(near)&&far-near>=.45&&near<=.85?{far,near}:null;
}
export const oathProgress=(signal,range)=>clamp((range.far-signal.distance)/(range.far-range.near));
// Automatic front-of-camera starting point: no shoulder-down or ear calibration.
export class OathApproach {
  constructor(){this.reset();}
  reset(){this.front=null;this.samples=[];}
  update(signal){
    if(signal.reason)return {ready:false,progress:null};
    if(!this.front){
      // A close fist is larger relative to the shoulders. Starting by the ear is not a start pose.
      if(signal.palmScale<.60 || (signal.distance<.85&&signal.palmScale<.95)){
        this.samples=[];return {ready:false,progress:null};
      }
      this.samples.push({scale:signal.palmScale,distance:signal.distance});
      if(this.samples.length<3)return {ready:false,progress:null};
      const middle=values=>values.sort((a,b)=>a-b)[1];
      this.front={scale:middle(this.samples.map(v=>v.scale)),distance:middle(this.samples.map(v=>v.distance))};
      return {ready:true,progress:0};
    }
    const depth=clamp((this.front.scale-signal.palmScale)/(this.front.scale*.32));
    const spatial=this.front.distance>.70?clamp((this.front.distance-signal.distance)/Math.max(.30,this.front.distance-.40)):depth;
    const atEar=signal.distance<=.65&&Math.abs(signal.verticalGap)<=.55&&signal.palmScale<=this.front.scale*.70;
    // Depth shrinkage and right-ear proximity must agree before reaching the seventh frame.
    let progress=atEar?1:Math.min(.90,depth*.65+spatial*.35);
    // Preserve the original downward return gesture, without using it for setup.
    if(signal.verticalGap>.55)progress=Math.min(progress,clamp(1-(signal.verticalGap-.55)/.85));
    return {ready:true,progress};
  }
}
