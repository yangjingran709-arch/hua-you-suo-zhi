import {clamp} from './forward-core.mjs?v=pacific-20261201';
function angle(a,b,c,aspect){
  const vector=p=>[(p.x-b.x)*aspect,p.y-b.y,((p.z??0)-(b.z??0))*aspect];
  const u=vector(a),v=vector(c),norm=Math.hypot(...u)*Math.hypot(...v);
  if(norm<1e-8)return null;
  return Math.acos(Math.max(-1,Math.min(1,u.reduce((s,x,i)=>s+x*v[i],0)/norm)))*180/Math.PI;
}
export function fingerOpenness(lm,aspect=4/3){
  if(!Array.isArray(lm)||lm.length!==21||lm.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))return null;
  const values=[];
  for(const [m,p,d,t]of [[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]]){
    const pip=angle(lm[m],lm[p],lm[d],aspect),dip=angle(lm[p],lm[d],lm[t],aspect);
    if(pip===null||dip===null)return null;
    values.push(clamp((pip-65)/95)*(.75+.25*clamp((dip-65)/95)));
  }
  // Joint extension changes with finger curl, not hand size, camera distance or ear position.
  return values.reduce((a,b)=>a+b,0)/4;
}
export function singleHandSignal(pose,hands,side=null,aspect=4/3){
  const distance=(a,b)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
  const visible=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&(p.visibility??0)>=.6;
  const span=visible(pose?.[11])&&visible(pose?.[12])?distance(pose[11],pose[12]):.25;
  const candidates=(hands.multiHandLandmarks||[]).map((lm,i)=>{
    const info=hands.multiHandedness?.[i],openness=fingerOpenness(lm,aspect);
    if(!info||info.score<.65||openness===null)return null;
    let physicalSide=info.label==='Left'?'Right':info.label==='Right'?'Left':null;
    const wrists=[15,16].filter(index=>visible(pose?.[index])).map(index=>({index,distance:distance(lm[0],pose[index])})).sort((a,b)=>a.distance-b.distance);
    // Pose stabilizes the anatomical wrist association when visible; Hands still works with just a hand in frame.
    if(wrists[0]?.distance<Math.max(.08,span*.6))physicalSide=wrists[0].index===16?'Right':'Left';
    if(!physicalSide)return null;
    return {reason:null,side:physicalSide,openness,score:info.score,point:{x:lm[0].x,y:lm[0].y}};
  }).filter(Boolean).filter(h=>!side||h.side===side);
  candidates.sort((a,b)=>side?b.score-a.score:(a.openness<=.22?0:1)-(b.openness<=.22?0:1)||b.score-a.score);
  return candidates[0]??{reason:side?'same-hand':'hand'};
}
export class HandOpening {
  constructor(){this.reset();}
  reset(){this.side=null;this.baseline=null;this.samples=[];this.pendingSide=null;}
  update(signal){
    if(signal.reason||(this.side&&signal.side!==this.side))return {ready:false,progress:null};
    if(this.baseline===null){
      if(signal.openness>.22){this.samples=[];this.pendingSide=null;return {ready:false,progress:null};}
      if(this.pendingSide!==signal.side){this.samples=[];this.pendingSide=signal.side;}
      this.samples.push(signal.openness);
      if(this.samples.length<3)return {ready:false,progress:null};
      this.baseline=[...this.samples].sort((a,b)=>a-b)[1];this.side=signal.side;
      return {ready:true,progress:0};
    }
    return {ready:true,progress:clamp((signal.openness-this.baseline)/(.85-this.baseline))};
  }
}
