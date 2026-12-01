import {RopeScrubMotion} from './rope-scrub-core.mjs?v=rope-stable-20261202';
const clamp=v=>Math.max(0,Math.min(1,v));
export class RopeExitMotion {
 constructor(){this.reset();}
 reset(){this.base=new RopeScrubMotion(17);this.frame=0;this.position=0;this.phase='outward';this.p={left:0,right:0};this.edges={left:-Infinity,right:-Infinity};this.lastTime=null;this.lossSince=null;this.lossSamples=0;this.lastDistances=null;this.returnAnchors=null;}
 get armed(){return this.base.armed;}
 missing(){this.lastTime=null;this.base.missing();}
 snapshot(){return {frame:this.frame,position:this.position,phase:this.phase,armed:this.armed,left:this.p.left,right:this.p.right};}
 setPosition(target,dt,snap=false){this.position=snap?target:this.position+(target-this.position)*(1-Math.exp(-dt/40));while(this.frame<29&&this.position>this.frame+.70)this.frame++;while(this.frame>0&&this.position<this.frame-.70)this.frame--;if(this.position<.03)this.frame=0;}
 update(hands,now){
  const dt=this.lastTime===null?0:Math.min(80,Math.max(0,now-this.lastTime));this.lastTime=now;this.lossSince=null;this.lossSamples=0;
  const d={left:Math.abs(hands.left.x-.5),right:Math.abs(hands.right.x-.5)};
  if(this.phase==='complete'){this.returnAnchors=d;this.phase='return';this.p={left:1,right:1};return this.snapshot();}
  if(this.phase==='return'){
   for(const side of ['left','right']){const closed=.05+.27*this.base.closed[side];this.p[side]=clamp((d[side]-closed)/Math.max(.05,this.returnAnchors[side]-closed));}
   let p=Math.min(this.p.left,this.p.right);if(this.p.left<.025&&this.p.right<.025)p=0;
   this.setPosition(29*p,dt);if(p===0&&this.position<.12){this.reset();return this.snapshot();}return this.snapshot();
  }
  const state=this.base.update(hands.left.p,hands.right.p,now);if(!state.armed)return this.snapshot();
  let extension=1;
  for(const side of ['left','right']){
   const turn=.05+.27*this.base.open[side],closed=.05+.27*this.base.closed[side];
   extension=Math.min(extension,clamp((d[side]-turn)/Math.max(.08,.44-turn)));
   this.p[side]=clamp((d[side]-closed)/(.44-closed));
   if(d[side]>=.38&&(!this.lastDistances||d[side]>=this.lastDistances[side]-.012))this.edges[side]=now;
   else if(d[side]<.36)this.edges[side]=-Infinity;
  }
  this.lastDistances=d;
  const target=extension>.001?16+12*extension:state.position;
  this.setPosition(target,dt);if(extension===0&&state.frame===16&&this.position>15.8){this.position=16;this.frame=16;}
  return this.snapshot();
 }
 absent(result,now){
  this.missing();if(this.phase==='complete'||this.phase==='return')return this.snapshot();
  const exitedBoth=(result.multiHandLandmarks||[]).length===0&&this.frame>=16&&now-this.edges.left<2200&&now-this.edges.right<2200;
  if(!exitedBoth){this.lossSince=null;this.lossSamples=0;return this.snapshot();}
  if(this.lossSince===null)this.lossSince=now;this.lossSamples++;
  if(now-this.lossSince>=120&&this.lossSamples>=3){this.phase='complete';this.position=29;this.frame=29;this.p={left:1,right:1};}
  return this.snapshot();
 }
}
