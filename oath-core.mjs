import {handSignal,clamp} from './forward-core.mjs?v=pacific-20261201';
export function oathSignal(pose, hands, aspect=4/3){
  if(!Array.isArray(pose)||pose.length<33)return {reason:'body'};
  const valid=i=>pose[i]&&Number.isFinite(pose[i].x)&&Number.isFinite(pose[i].y)&&(pose[i].visibility??0)>=.6;
  if(![8,11,12,16].every(valid))return {reason:'body'};
  const distance=(a,b)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
  const span=distance(pose[11],pose[12]);
  if(span<.12)return {reason:'body'};
  const candidates=(hands.multiHandLandmarks||[]).map((lm,i)=>({lm,score:hands.multiHandedness?.[i]?.score??0,signal:handSignal(lm,aspect)}))
    .filter(h=>h.score>=.65&&h.signal).sort((a,b)=>distance(a.lm[0],pose[16])-distance(b.lm[0],pose[16]));
  // Coordinates are from the same unmirrored camera frame. Pose wrist 16 is anatomical right.
  const hand=candidates[0];
  if(!hand||distance(hand.lm[0],pose[16])/span>.55)return {reason:'right'};
  if(!hand.signal.fist)return {reason:'fist'};
  const center=[0,5,9,13,17].reduce((p,i)=>({x:p.x+hand.lm[i].x/5,y:p.y+hand.lm[i].y/5}),{x:0,y:0});
  return {distance:distance(center,pose[8])/span,verticalGap:(center.y-pose[8].y)/span,
    lowered:(center.y-pose[12].y)/span>.30,reason:null};
}
export function oathRange(far,near){
  return Number.isFinite(far)&&Number.isFinite(near)&&far-near>=.45&&near<=.85?{far,near}:null;
}
export const oathProgress=(signal,range)=>clamp((range.far-signal.distance)/(range.far-range.near));
