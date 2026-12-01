import {clamp} from './forward-core.mjs?v=pacific-20261201';
function angle(a,b,c,aspect){
  const vector=p=>[(p.x-b.x)*aspect,p.y-b.y];
  const u=vector(a),v=vector(c),norm=Math.hypot(...u)*Math.hypot(...v);
  if(norm<1e-8)return null;
  return Math.acos(Math.max(-1,Math.min(1,u.reduce((s,x,i)=>s+x*v[i],0)/norm)))*180/Math.PI;
}
export function handShape(lm,aspect=4/3){
  if(!Array.isArray(lm)||lm.length!==21||lm.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))return null;
  const distance=(a,b)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
  const palmSize=(distance(lm[0],lm[9])+distance(lm[5],lm[17]))/2;
  if(palmSize<1e-5)return null;
  const center=[0,5,9,13,17].reduce((c,i)=>({x:c.x+lm[i].x/5,y:c.y+lm[i].y/5}),{x:0,y:0});
  const fingers=[];
  for(const [m,p,d,t]of [[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]]){
    const pip=angle(lm[m],lm[p],lm[d],aspect),dip=angle(lm[p],lm[d],lm[t],aspect);
    if(pip===null||dip===null)return null;
    const joint=clamp((pip-95)/70)*.88+clamp((dip-125)/45)*.12;
    const reach=clamp((distance(lm[t],center)/palmSize-.65)/.65);
    const value=clamp((joint*.80+reach*.20-.10)/.80);
    fingers.push(value<.06?0:value);
  }
  const sorted=[...fingers].sort((a,b)=>a-b),mean=fingers.reduce((a,b)=>a+b,0)/4;
  // The middle pair carries most weight, so a single bad fingertip cannot dominate the hand.
  const openness=clamp((sorted[1]+sorted[2])/2*.65+mean*.35);
  return {openness,fingers,fingersClosing:fingers.every(value=>value<=.72)};
}
export const fingerOpenness=(lm,aspect=4/3)=>handShape(lm,aspect)?.openness??null;
export function singleHandSignal(pose,hands,lock=null,aspect=4/3){
  const distance=(a,b)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
  const visible=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&(p.visibility??0)>=.6;
  const span=visible(pose?.[11])&&visible(pose?.[12])?distance(pose[11],pose[12]):.25;
  const candidates=(hands.multiHandLandmarks||[]).map((lm,i)=>{
    const info=hands.multiHandedness?.[i],shape=handShape(lm,aspect),openness=shape?.openness;
    if(!info||!Number.isFinite(info.score)||info.score<.5||openness===null||!Number.isFinite(openness))return null;
    let physicalSide=info.label==='Left'?'Right':info.label==='Right'?'Left':null;
    const wrists=[15,16].filter(index=>visible(pose?.[index])).map(index=>({index,distance:distance(lm[0],pose[index])})).sort((a,b)=>a.distance-b.distance);
    // Pose supplies an initial anatomical name only. Its wrist estimates never change the locked Hands identity.
    if(wrists[0]?.distance<Math.max(.08,span*.6))physicalSide=wrists[0].index===16?'Right':'Left';
    if(!physicalSide)return null;
    return {reason:null,side:physicalSide,label:info.label,openness,fingers:shape.fingers,fingersClosing:shape.fingersClosing,score:info.score,point:{x:lm[0].x,y:lm[0].y}};
  }).filter(Boolean);
  if(candidates.length>1)return {reason:'one-hand'};
  const eligible=candidates.filter(h=>{
    if(!lock)return true;
    if(typeof lock==='string')return h.side===lock;
    if(h.label===lock.label)return true;
    // Fist/open transitions can flip handedness labels. Correct that only during continuous nearby tracking.
    if(lock.allowLabelCorrection&&lock.point&&distance(h.point,lock.point)<.12){h.sameTrack=true;return true;}
    return false;
  });
  eligible.sort((a,b)=>lock?(typeof lock==='object'&&lock.point?distance(a.point,lock.point)-distance(b.point,lock.point):b.score-a.score):(a.openness<=.22?0:1)-(b.openness<=.22?0:1)||b.score-a.score);
  return eligible[0]??{reason:lock?'same-hand':'hand'};
}
export class HandOpening {
  constructor(){this.reset();}
  reset(){this.side=null;this.lock=null;this.baseline=null;this.samples=[];this.pendingSide=null;}
  update(signal){
    if(signal.reason||(this.lock&&signal.label!==this.lock.label&&!signal.sameTrack))return {ready:false,progress:null};
    if(this.baseline===null){
      if(signal.openness>.22){this.samples=[];this.pendingSide=null;return {ready:false,progress:null};}
      if(this.pendingSide!==signal.label){this.samples=[];this.pendingSide=signal.label;}
      this.samples.push(signal.openness);
      if(this.samples.length<3)return {ready:false,progress:null};
      this.baseline=[...this.samples].sort((a,b)=>a-b)[1];this.side=signal.side;this.lock={label:signal.label,point:signal.point};
      return {ready:true,progress:0};
    }
    this.lock.point=signal.point;if(signal.sameTrack)this.lock.label=signal.label;
    return {ready:true,progress:clamp((signal.openness-this.baseline)/(.85-this.baseline))};
  }
}
