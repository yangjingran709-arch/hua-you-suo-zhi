import {clamp} from './gesture-core.mjs';
export class RopeMotion {
 constructor(count=12,turnFrame=7){if(!Number.isInteger(count)||!Number.isInteger(turnFrame)||turnFrame<2||turnFrame>=count)throw new RangeError('Invalid frame range');this.last=count-1;this.turn=turnFrame-1;this.reset();}
 reset(){this.phase='in';this.frame=0;this.position=0;this.p={left:0,right:0};this.armed=false;this.lastTime=null;}
 missing(){this.lastTime=null;}
 update(left,right,now){
  if(!Number.isFinite(left)||!Number.isFinite(right)){this.missing();return this.snapshot();}
  const dt=this.lastTime===null?0:Math.min(80,Math.max(0,now-this.lastTime));this.lastTime=now;
  if(!this.armed){if(left>.12||right>.12)return this.snapshot();this.armed=true;}
  for(const [side,v] of Object.entries({left,right}))this.p[side]+=(clamp(v)-this.p[side])*(1-Math.exp(-dt/65));
  let p=Math.min(this.p.left,this.p.right);if(p<.035)p=0;if(p>.965)p=1;
  if(this.phase==='done'){if(p===0)return this.snapshot();this.phase='in';}
  if(this.phase==='hold'){if(left<.88&&right<.88){this.phase='out';this.anchor=p;}else return this.snapshot();}
  if(this.phase==='in'){this.position=this.turn*p;if(p===1){this.phase='hold';this.position=this.turn;}}
  if(this.phase==='out'){const outward=Math.min(1-this.p.left,1-this.p.right);this.position=this.turn+(this.last-this.turn)*clamp((outward-(1-this.anchor))/this.anchor);if(this.p.left<.035&&this.p.right<.035){this.phase='done';this.position=this.last;}}
  while(this.frame<this.last&&this.position>this.frame+.60)this.frame++;
  while(this.frame>0&&this.position<this.frame-.60)this.frame--;
  if(this.phase==='hold')this.frame=this.turn;if(this.phase==='done')this.frame=this.last;return this.snapshot();
 }
 snapshot(){return {frame:this.frame,phase:this.phase,position:this.position,left:this.p.left,right:this.p.right,armed:this.armed};}
}
// Anatomical left/right: unmirrored camera x grows from the user's right to left.
export function ropeHands(result){
 const found={};for(let i=0;i<(result.multiHandLandmarks||[]).length;i++){
  const lm=result.multiHandLandmarks[i],h=result.multiHandedness?.[i];if(!h||h.score<.65||lm.length!==21||lm.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))continue;
  const side=h.label==='Right'?'left':h.label==='Left'?'right':null;if(!side||found[side])return null;
  const x=[0,5,9,13,17].reduce((s,k)=>s+lm[k].x,0)/5;found[side]={x,p:clamp(side==='left'?(.78-x)/.32:(x-.22)/.32)};
 }return found.left&&found.right?found:null;
}
