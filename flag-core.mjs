import {GestureContinuity} from './poster-reveal-motion.mjs?v=poster-stable-20261201';
import {singleHandSignal} from './hand-open-core.mjs?v=poster-stable-20261201';
import {fistShape} from './wochi-core.mjs?v=wochi-20261201';
export const horizontalProgress=x=>Math.max(0,Math.min(1,(x-.20)/.60));
// One position maps to one point in the entire sequence, in either direction.
export class HorizontalFrames {
 constructor(){this.reset();}
 reset(){this.frame=0;this.position=0;this.depth=0;this.phase='horizontal';}
 invalidate(){return this.snapshot();}
 snapshot(){return {frame:this.frame,position:this.position,depth:this.depth,phase:this.phase};}
 update(raw,dt=40){
  if(!Number.isFinite(raw)||!Number.isFinite(dt)||dt<0)return this.snapshot();
  const p=Math.max(0,Math.min(1,raw));this.depth+=(p-this.depth)*(1-Math.exp(-Math.min(dt,80)/65));
  const value=this.depth<.015?0:this.depth>.985?1:this.depth;this.position=28*value;
  while(this.frame<28&&this.position>this.frame+.60)this.frame++;
  while(this.frame>0&&this.position<this.frame-.60)this.frame--;
  if(value===0)this.frame=0;if(value===1)this.frame=28;
  return this.snapshot();
 }
}
export class FlagController {
 constructor(){this.motion=new HorizontalFrames();this.continuity=new GestureContinuity();this.reset();}
 reset(){this.motion.reset();this.continuity.reset();this.lock=null;this.lastSignal=0;}
 missing(reason){this.continuity.missing();this.motion.invalidate();return {...this.motion.snapshot(),reason};}
 update(result,now,aspect=4/3){
  const signal=singleHandSignal(null,result,this.lock?{...this.lock,allowLabelCorrection:!this.continuity.recovering&&now-this.lastSignal<450}:null,aspect);
  if(signal.reason)return this.missing(signal.reason);
  const index=(result.multiHandedness||[]).findIndex(h=>h.label===signal.label),lm=result.multiHandLandmarks[index];
  const x=[0,5,9,13,17].reduce((sum,i)=>sum+lm[i].x/5,0),p=horizontalProgress(x);
  // Camera input is unmirrored: the user's own right is at smaller camera x.
  if(!this.lock){const shape=fistShape(lm,aspect);if(!shape||shape.openness<.75||!shape.frontVisible||p>.12)return this.missing('start');}
  const tracked=this.continuity.observe({...signal,openness:p},now);
  if(!tracked.accepted){this.motion.invalidate();return {...this.motion.snapshot(),reason:'stabilizing'};}
  this.lock={label:signal.label,point:signal.point};this.lastSignal=now;
  if(tracked.resumed)this.motion.invalidate();
  return {...this.motion.update(p,tracked.elapsed),reason:null,progress:p};
 }
}
