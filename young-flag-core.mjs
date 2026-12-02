import {GestureContinuity} from './poster-reveal-motion.mjs?v=poster-stable-20261201';
import {singleHandSignal} from './hand-open-core.mjs?v=poster-stable-20261201';
import {fistShape} from './wochi-core.mjs?v=wochi-20261201';
const clamp=v=>Math.max(0,Math.min(1,v));
export class YoungFlagMotion {
 constructor(){this.reset();}
 reset(){this.frame=0;this.position=0;this.depth=0;this.phase='right-first';this.anchor=0;this.pending=0;}
 invalidate(){this.pending=0;return this.snapshot();}
 snapshot(){return {frame:this.frame,position:this.position,depth:this.depth,phase:this.phase};}
 update(raw,dt=40){
  if(!Number.isFinite(raw)||!Number.isFinite(dt)||dt<0)return this.invalidate();raw=clamp(raw);this.depth+=(raw-this.depth)*(1-Math.exp(-Math.min(dt,80)/65));
  const p=this.depth<.025?0:this.depth>.975?1:this.depth;
  if(this.phase==='done'){if(p===0)this.reset();return this.snapshot();}
  if(this.phase==='hold-first'){
   this.pending=raw<.90?this.pending+1:0;if(this.pending>=2){this.phase='left';this.anchor=Math.max(.1,this.depth);this.pending=0;}return this.snapshot();
  }
  if(this.phase==='hold-second'){
   this.pending=raw>.10?this.pending+1:0;if(this.pending>=2){this.phase='right-last';this.anchor=Math.min(.9,this.depth);this.pending=0;}return this.snapshot();
  }
  if(this.phase==='right-first'){this.position=5*p;if(p===1){this.phase='hold-first';this.position=5;this.frame=5;return this.snapshot();}}
  if(this.phase==='left'){this.position=5+8*clamp((this.anchor-p)/this.anchor);if(p===0){this.phase='hold-second';this.position=13;this.frame=13;return this.snapshot();}}
  if(this.phase==='right-last'){this.position=13+4*clamp((p-this.anchor)/(1-this.anchor));if(p===1){this.phase='done';this.position=17;this.frame=17;return this.snapshot();}}
  const min=this.phase==='left'?5:this.phase==='right-last'?13:0,max=this.phase==='right-first'?5:this.phase==='left'?13:17;
  while(this.frame<max&&this.position>this.frame+.60)this.frame++;
  while(this.frame>min&&this.position<this.frame-.60)this.frame--;
  return this.snapshot();
 }
}
export class YoungFlagController {
 constructor(){this.motion=new YoungFlagMotion();this.continuity=new GestureContinuity();this.reset();}
 reset(){this.motion.reset();this.continuity.reset();this.lock=null;this.lastSignal=0;}
 missing(reason){this.continuity.missing();this.motion.invalidate();return {...this.motion.snapshot(),reason};}
 update(result,now,aspect=4/3){
  const signal=singleHandSignal(null,result,this.lock?{...this.lock,allowLabelCorrection:!this.continuity.recovering&&now-this.lastSignal<450}:null,aspect);if(signal.reason)return this.missing(signal.reason);
  const i=(result.multiHandedness||[]).findIndex(h=>h.label===signal.label),lm=result.multiHandLandmarks[i],x=[0,5,9,13,17].reduce((sum,k)=>sum+lm[k].x/5,0);
  // The camera input is unmirrored: the user's own left is at greater camera x.
  const p=clamp((.8-x)/.6);
  if(!this.lock){const shape=fistShape(lm,aspect);if(!shape||shape.openness<.75||!shape.frontVisible||p>.12)return this.missing('start');}
  const valid=this.continuity.observe({...signal,openness:p},now);if(!valid.accepted){this.motion.invalidate();return {...this.motion.snapshot(),reason:'stabilizing'};}
  this.lock={label:signal.label,point:signal.point};this.lastSignal=now;if(valid.resumed)this.motion.invalidate();return {...this.motion.update(p,valid.elapsed),reason:null};
 }
}
