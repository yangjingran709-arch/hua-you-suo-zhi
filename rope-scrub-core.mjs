export class RopeScrubMotion {
 constructor(count=30){this.last=count-1;this.reset();}
 reset(){this.frame=0;this.position=0;this.phase='horizontal';this.p={left:0,right:0};this.armed=false;this.closed=null;this.lastTime=null;}
 missing(){this.lastTime=null;}
 snapshot(){return {frame:this.frame,position:this.position,phase:this.phase,left:this.p.left,right:this.p.right,armed:this.armed};}
 update(left,right,now){
  if(!Number.isFinite(left)||!Number.isFinite(right)||!Number.isFinite(now)){this.missing();return this.snapshot();}
  const dt=this.lastTime===null?0:Math.min(80,Math.max(0,now-this.lastTime));this.lastTime=now;
  if(!this.armed){if(left>.35||right>.35)return this.snapshot();this.closed={left:Math.max(.18,left+.06),right:Math.max(.18,right+.06)};this.armed=true;}
  for(const [side,raw]of Object.entries({left,right})){
   const value=Math.max(0,Math.min(1,(raw-this.closed[side])/(1-this.closed[side])));
   this.p[side]+=(value-this.p[side])*(1-Math.exp(-dt/65));
  }
  let p=Math.min(this.p.left,this.p.right);if(p<.015)p=0;if(p>.985)p=1;this.position=this.last*p;
  while(this.frame<this.last&&this.position>this.frame+.60)this.frame++;
  while(this.frame>0&&this.position<this.frame-.60)this.frame--;
  if(p===0)this.frame=0;if(p===1)this.frame=this.last;
  return this.snapshot();
 }
}
