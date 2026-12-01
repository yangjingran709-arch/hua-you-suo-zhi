import {ropeHands} from './rope-core.mjs?v=hell-window-20261202';
const outward=x=>Math.max(0,Math.min(1,(Math.abs(x-.5)-.05)/.27));
// Separation from the camera midpoint increases when either hand moves outward.
// Mirroring x or swapping handedness labels cannot reverse the window motion.
export function windowHands(result){
 const hands=ropeHands(result);if(!hands)return null;
 return {left:{...hands.left,p:outward(hands.left.x)},right:{...hands.right,p:outward(hands.right.x)}};
}

// A comfortable closed zone absorbs endpoint jitter; it never supplies animation time.
// Source frames 15 and 1 are byte-identical, so re-arming at rest preserves the artwork.
import {RopeMotion} from './rope-core.mjs?v=hell-window-20261202';
export class WindowMotion extends RopeMotion {
 constructor(){super(15,8);}
 reset(){super.reset();this.closeTime=0;this.closeSamples=0;this.closed=null;}
 missing(){super.missing();this.closeTime=0;this.closeSamples=0;}
 update(left,right,now){
  if(!Number.isFinite(left)||!Number.isFinite(right)||!Number.isFinite(now)){this.missing();return this.snapshot();}
  const dt=this.lastTime===null?0:Math.min(80,Math.max(0,now-this.lastTime));
  if(!this.closed){if(left>.35||right>.35)return this.snapshot();this.closed={left:Math.max(.18,left+.06),right:Math.max(.18,right+.06)};}
  const normalize=(v,side)=>Math.max(0,Math.min(1,(v-this.closed[side])/(1-this.closed[side])));
  super.update(normalize(left,'left'),normalize(right,'right'),now);
  if(this.phase==='done'&&left<=this.closed.left&&right<=this.closed.right){
   if(this.closeSamples>0)this.closeTime+=dt;this.closeSamples++;
   if(this.closeSamples>=3&&this.closeTime>=120){const closed=this.closed;this.reset();this.closed=closed;this.armed=true;this.lastTime=now;}
  }else {this.closeTime=0;this.closeSamples=0;}
  return this.snapshot();
 }
}
