import {ForwardMotion} from './forward-core.mjs?v=pacific-20261201';
const clamp=v=>Math.max(0,Math.min(1,v));
export class CarForwardReturnMotion {
 constructor(){this.turn=7;this.reset();}
 reset(){this.engine=new ForwardMotion({frameCount:15,turnFrame:8});this.frame=0;this.position=0;this.depth=0;this.phase='wait-start';this.rounds=0;this.completedAt=null;this.origin=0;this.last=null;this.recovering=true;this.buffer=[];this.start=[];}
 invalidate(){this.recovering=true;this.buffer=[];this.start=[];return this.snapshot();}
 snapshot(){return {frame:this.frame,position:this.position,depth:this.depth,phase:this.phase,rounds:this.rounds};}
 tick(now){if(this.phase==='done'&&this.completedAt!==null&&now-this.completedAt>=1000){const rounds=this.rounds+1;this.reset();this.rounds=rounds;}return this.snapshot();}
 update(raw,now,point={x:0,y:0}){
  if(!Number.isFinite(raw)||!Number.isFinite(now)||!Number.isFinite(point.x)||!Number.isFinite(point.y))return this.invalidate();raw=Math.max(0,raw);
  if(this.phase==='done')return this.tick(now);
  if(!this.recovering&&this.last&&(now-this.last.time>240||Math.abs(raw-this.last.raw)>.30||Math.hypot(point.x-this.last.point.x,point.y-this.last.point.y)>.25))this.invalidate();
  let dt=this.last?Math.min(100,now-this.last.time):0;
  if(this.recovering){this.buffer.push({raw,time:now,point});if(this.buffer.length>3)this.buffer.shift();if(this.buffer.length<3||Math.max(...this.buffer.map(v=>v.raw))-Math.min(...this.buffer.map(v=>v.raw))>.22)return this.snapshot();this.recovering=false;this.buffer=[];dt=0;}
  this.last={raw,time:now,point};
  if(this.phase==='wait-start'){
   if(raw<=.20){this.start.push({raw,time:now});if(this.start.length>=3&&now-this.start[0].time>=60){this.origin=raw;this.engine.reset();this.engine.depth=0;this.phase='forward';this.start=[];}}else this.start=[];
   return this.snapshot();
  }
  const d=clamp((raw-this.origin)/(.82-this.origin));const state=this.engine.update(d,dt);
  this.frame=state.frame;this.position=state.position;this.depth=state.depth;this.phase=state.phase;
  if(this.phase==='done')this.completedAt=now;
  return this.snapshot();
 }
}
