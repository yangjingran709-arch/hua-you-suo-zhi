import {PosterRevealMotion,GestureContinuity} from './poster-reveal-motion.mjs?v=poster-stable-20261201';
import {singleHandSignal} from './hand-open-core.mjs?v=poster-stable-20261201';
import {fistShape} from './wochi-core.mjs?v=wochi-20261201';
export const horizontalProgress=x=>Math.max(0,Math.min(1,(x-.20)/.60));
export class FlagController {
 constructor(){this.motion=new PosterRevealMotion({frameCount:29,turnFrame:15});this.continuity=new GestureContinuity();this.reset();}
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
