export class RopeScrubMotion {
 constructor(count=30){this.last=count-1;this.reset();}
 reset(){this.frame=0;this.position=0;this.phase='horizontal';this.p={left:0,right:0};this.armed=false;this.closed=null;this.open=null;this.history={left:[],right:[]};this.lastTime=null;}
 missing(){this.lastTime=null;this.history={left:[],right:[]};}
 snapshot(){return {frame:this.frame,position:this.position,phase:this.phase,left:this.p.left,right:this.p.right,armed:this.armed};}
 update(left,right,now){
  if(!Number.isFinite(left)||!Number.isFinite(right)||!Number.isFinite(now)){this.missing();return this.snapshot();}
  const dt=this.lastTime===null?0:Math.min(80,Math.max(0,now-this.lastTime));this.lastTime=now;
  if(!this.armed){if(left>.35||right>.35)return this.snapshot();this.closed={left:Math.max(.18,left+.06),right:Math.max(.18,right+.06)};this.open={left:Math.min(.90,this.closed.left+.50),right:Math.min(.90,this.closed.right+.50)};this.armed=true;}
  for(const [side,raw]of Object.entries({left,right})){
   const recent=this.history[side];recent.push(raw);if(recent.length>3)recent.shift();
   const sorted=[...recent].sort((a,b)=>a-b),filtered=sorted[Math.floor(sorted.length/2)];
   const value=Math.max(0,Math.min(1,(filtered-this.closed[side])/(this.open[side]-this.closed[side]))),difference=value-this.p[side];
   if(Math.abs(difference)>.012)this.p[side]+=difference*(1-Math.exp(-dt/(Math.abs(difference)>.06?32:75)));
  }
  let p=Math.min(this.p.left,this.p.right);if(p<.015)p=0;if(p>.985)p=1;this.position=this.last*p;
  while(this.frame<this.last&&this.position>this.frame+.70)this.frame++;
  while(this.frame>0&&this.position<this.frame-.70)this.frame--;
  if(p===0)this.frame=0;if(p===1)this.frame=this.last;
  return this.snapshot();
 }
}

// Pair by spatial side instead of frame-by-frame handedness labels, which can flip during motion.
// Only palm x enters progress: vertical motion, scale and finger posture cannot drive frames.
export function ropeScrubHands(result){
 const candidates=(result.multiHandLandmarks||[]).map((lm,i)=>{
  if(lm.length!==21||lm.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y))||(result.multiHandedness?.[i]?.score??0)<.50)return null;
  const x=[0,5,9,13,17].reduce((sum,k)=>sum+lm[k].x/5,0);
  return {x,p:Math.max(0,Math.min(1,(Math.abs(x-.5)-.05)/.27))};
 }).filter(Boolean).sort((a,b)=>a.x-b.x);
 if(candidates.length!==2||candidates[1].x-candidates[0].x<.06)return null;
 return {left:candidates[1],right:candidates[0]};
}
