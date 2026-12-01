import {clamp} from './forward-core.mjs?v=pacific-20261201';
// Confirmation times count valid observation intervals only, never wall time without a hand.
export class PosterRevealMotion {
  constructor({frameCount=11,turnFrame=6,enter=.88,exit=.70,enterMs=120,exitMs=180}={}){
    this.lastFrame=frameCount-1;this.turn=turnFrame-1;this.enter=enter;this.exit=exit;this.enterMs=enterMs;this.exitMs=exitMs;this.reset();
  }
  reset(){this.depth=0;this.position=0;this.phase='forward';this.frame=0;this.enterTime=0;this.exitTime=0;this.enterSamples=0;this.exitSamples=0;this.returnAnchor=1;this.previousRaw=null;this.resumeSlew=false;}
  invalidate(){this.resumeSlew=true;this.enterTime=0;this.exitTime=0;this.enterSamples=0;this.exitSamples=0;this.previousRaw=null;return this.snapshot();}
  update(raw,dt=33,{fingersClosing=true}={}){
    if(!Number.isFinite(raw)||!Number.isFinite(dt)||dt<0)return this.invalidate();
    raw=clamp(raw);dt=Math.min(dt,80);
    if(this.phase==='done'){
      if(raw<=.12)return this.snapshot();
      this.phase='forward';this.frame=0;this.position=0;this.depth=0;this.invalidate();
    }
    this.depth+=(raw-this.depth)*(1-Math.exp(-dt/65));
    if(this.phase==='open'){
      this.frame=this.turn;this.position=this.turn;
      if(raw<=this.exit&&fingersClosing){if(this.exitSamples>0)this.exitTime+=dt;this.exitSamples++;}
      else {this.exitTime=0;this.exitSamples=0;}
      if(this.exitTime>=this.exitMs&&this.exitSamples>=3){
        this.phase='return';this.returnAnchor=Math.max(.08,this.depth);this.exitTime=0;this.exitSamples=0;
        // Start this segment exactly at frame 6, even if a closed fist was recovered after occlusion.
      }
      this.previousRaw=raw;return this.snapshot();
    }
    const canLock=this.phase==='forward'||(this.phase==='return'&&this.position<=this.turn+.05);
    const stable=this.previousRaw===null||Math.abs(raw-this.previousRaw)<=.12;
    if(canLock&&raw>=this.enter&&stable){if(this.enterSamples>0)this.enterTime+=dt;this.enterSamples++;}
    else {this.enterTime=0;this.enterSamples=0;}
    this.previousRaw=raw;
    if(this.enterTime>=this.enterMs&&this.enterSamples>=3&&(!this.resumeSlew||this.frame>=this.turn-1)){
      this.phase='open';this.depth=1;this.frame=this.turn;this.position=this.turn;this.enterTime=0;this.enterSamples=0;return this.snapshot();
    }
    let target=this.phase==='return'?this.turn+(this.lastFrame-this.turn)*clamp((this.returnAnchor-this.depth)/this.returnAnchor):this.turn*this.depth;
    if(this.phase==='return'&&raw<=.06&&this.depth<=.08)target=this.lastFrame;
    // Small catch-up limit after recovery/transition; updates still require a new valid hand observation.
    const maxMove=dt*.014;
    this.position+=Math.max(-maxMove,Math.min(maxMove,target-this.position));
    const min=this.phase==='return'?this.turn:0,max=this.phase==='return'?this.lastFrame:this.turn-1;
    if(this.frame<max&&this.position>=this.frame+.62)this.frame++;
    else if(this.frame>min&&this.position<=this.frame-.62)this.frame--;
    if(Math.abs(target-this.position)<.10&&Math.abs(raw-this.depth)<.10)this.resumeSlew=false;
    if(this.phase==='return'&&this.position>=this.lastFrame-.015&&this.frame===this.lastFrame&&raw<=.06){this.phase='done';this.position=this.lastFrame;}
    return this.snapshot();
  }
  snapshot(){return {frame:this.frame,position:this.position,phase:this.phase,depth:this.depth,locked:this.phase==='open',enterTime:this.enterTime,exitTime:this.exitTime};}
}
export class GestureContinuity {
  constructor(){this.reset();}
  reset(){this.recovering=true;this.buffer=[];this.last=null;}
  missing(){this.recovering=true;this.buffer=[];return {accepted:false};}
  observe(signal,now){
    if(!Number.isFinite(now)||signal.reason||!Number.isFinite(signal.openness)||!signal.point||!Number.isFinite(signal.point.x)||!Number.isFinite(signal.point.y))return this.missing();
    const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
    if(!this.recovering&&this.last&&(now-this.last.time>600||Math.abs(signal.openness-this.last.signal.openness)>.45||distance(signal.point,this.last.signal.point)>.25))this.missing();
    if(this.recovering){
      this.buffer.push({signal,time:now});if(this.buffer.length>3)this.buffer.shift();
      const values=this.buffer.map(v=>v.signal.openness);
      if(this.buffer.length<3||Math.max(...values)-Math.min(...values)>.18||this.buffer.some(v=>distance(v.signal.point,signal.point)>.12))return {accepted:false};
      this.recovering=false;this.last={signal,time:now};this.buffer=[];return {accepted:true,resumed:true,elapsed:0};
    }
    const elapsed=Math.min(80,Math.max(0,now-this.last.time));this.last={signal,time:now};return {accepted:true,resumed:false,elapsed};
  }
}
