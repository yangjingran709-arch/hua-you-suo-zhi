import {clamp} from './forward-core.mjs?v=pacific-20261201';
// Adapted from the user's supplied HTML PosterMotion, with zero-based frame indices.
// Explicit website requirements override its original 7/12 defaults with 6/11.
export class PosterRevealMotion {
  constructor({frameCount=11,turnFrame=6}={}){this.lastFrame=frameCount-1;this.turn=turnFrame-1;this.reset();}
  reset(){this.depth=0;this.position=0;this.phase='forward';this.frame=0;}
  update(raw,dt=33){
    raw=clamp(raw);
    if(this.phase==='done'){
      if(raw<=.10)return this.snapshot();
      this.phase='forward';this.frame=0;this.position=0;this.depth=0;
    }
    this.depth+=(raw-this.depth)*(1-Math.exp(-Math.min(dt,90)/65));
    if(this.phase==='forward'&&raw>=.96){
      this.phase='open';this.depth=1;this.position=this.turn;this.frame=this.turn;return this.snapshot();
    }
    if(this.phase==='open'){
      if(this.depth>=.90)return this.snapshot();
      this.phase='return';
    }
    if(this.phase==='return'&&this.depth<=.045){
      this.phase='done';this.position=this.lastFrame;this.frame=this.lastFrame;return this.snapshot();
    }
    this.position=this.phase==='return'?this.turn+(this.lastFrame-this.turn)*(1-this.depth):this.turn*this.depth;
    const min=this.phase==='return'?this.turn:0,max=this.phase==='return'?this.lastFrame-1:this.turn-1;
    while(this.frame<max&&this.position>=this.frame+.62)this.frame++;
    while(this.frame>min&&this.position<=this.frame-.62)this.frame--;
    return this.snapshot();
  }
  snapshot(){return {frame:this.frame,position:this.position,phase:this.phase,depth:this.depth};}
}
