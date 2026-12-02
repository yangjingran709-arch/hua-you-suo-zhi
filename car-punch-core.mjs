const clamp=v=>Math.max(0,Math.min(1,v));
export class CarPunchMotion {
 constructor(options={}){this.options={reach:.96,reachMs:60,reachSamples:3,reachJitter:.06,start:.12,maxGap:100,recoverySpan:.10,progressEnd:1,...options};this.turn=7;this.reset();}
 reset(){this.rounds=0;this.frame=0;this.position=0;this.depth=0;this.phase='wait-start';this.startDepth=0;this.front=null;this.forwardMax=0;this.last=null;this.recovering=true;this.buffer=[];this.history=[];this.startSamples=[];this.frontSamples=[];this.pull=[];}
 invalidate(){this.recovering=true;this.buffer=[];this.pull=[];this.frontSamples=[];this.startSamples=[];return this.snapshot();}
 completeRound(){const rounds=this.rounds+1;this.reset();this.rounds=rounds;return this.snapshot();}
 snapshot(){return {rounds:this.rounds,frame:this.frame,position:this.position,depth:this.depth,phase:this.phase,front:this.front,retreatTime:this.pull.length?this.pull.at(-1).time-this.pull[0].time:0};}
 update(raw,now,point={x:0,y:0}){
  if(!Number.isFinite(raw)||!Number.isFinite(now)||!Number.isFinite(point.x)||!Number.isFinite(point.y))return this.invalidate();raw=Math.max(0,raw);
  if(!this.recovering&&this.last&&(now-this.last.time>this.options.maxGap||Math.abs(raw-this.last.raw)>.24||Math.hypot(point.x-this.last.point.x,point.y-this.last.point.y)>.25))this.invalidate();
  if(this.recovering){this.buffer.push({raw,time:now,point});if(this.buffer.length>3)this.buffer.shift();if(this.buffer.length<3||Math.max(...this.buffer.map(v=>v.raw))-Math.min(...this.buffer.map(v=>v.raw))>this.options.recoverySpan)return this.snapshot();this.recovering=false;this.history=this.buffer.map(v=>v.raw);this.buffer=[];this.pull=[];}
  const previousRaw=this.last?.raw;this.last={raw,time:now,point};this.history.push(raw);if(this.history.length>3)this.history.shift();this.depth=[...this.history].sort((a,b)=>a-b)[Math.floor(this.history.length/2)];
  if(this.phase==='wait-start'){
   if(this.depth<=this.options.start){this.startSamples.push({raw:this.depth,time:now});if(this.startSamples.length>=3&&now-this.startSamples[0].time>=60){this.startDepth=this.depth;this.forwardMax=this.depth;this.phase='forward';this.startSamples=[];}}else this.startSamples=[];
   return this.snapshot();
  }
  if(this.phase==='forward'){
   if(this.depth>this.forwardMax+.006&&(previousRaw===undefined||raw>previousRaw+.002)){this.forwardMax=this.depth;this.position=7*clamp((this.forwardMax-this.startDepth)/(this.options.progressEnd-this.startDepth));this.frame=Math.max(this.frame,Math.min(6,Math.floor(this.position+.40)));}
   if(this.depth>=this.options.reach){this.frontSamples.push({raw:this.depth,time:now});if(this.frontSamples.length>5)this.frontSamples.shift();if(this.frontSamples.length>=this.options.reachSamples&&now-this.frontSamples[0].time>=this.options.reachMs&&Math.max(...this.frontSamples.map(v=>v.raw))-Math.min(...this.frontSamples.map(v=>v.raw))<this.options.reachJitter){this.front=this.frontSamples.reduce((s,v)=>s+v.raw,0)/this.frontSamples.length;this.phase='locked';this.frame=7;this.position=7;this.pull=[];this.frontSamples=[];}}else this.frontSamples=[];
   return this.snapshot();
  }
  if(this.depth>this.front+.01){this.frontSamples.push({raw:this.depth,time:now});if(this.frontSamples.length>5)this.frontSamples.shift();if(this.frontSamples.length>=this.options.reachSamples&&now-this.frontSamples[0].time>=this.options.reachMs&&Math.max(...this.frontSamples.map(v=>v.raw))-Math.min(...this.frontSamples.map(v=>v.raw))<this.options.reachJitter){this.front=Math.max(this.front,this.frontSamples.reduce((sum,v)=>sum+v.raw,0)/this.frontSamples.length);this.frontSamples=[];this.pull=[];}}else this.frontSamples=[];
  const distance=Math.max(.2,this.front-this.startDepth),threshold=this.front-.30*distance;
  // Timers use new valid observations only; loss or rejected jumps clear this window.
  if(this.depth<=threshold){
   this.pull.push({raw:this.depth,time:now});while(this.pull.length>2&&now-this.pull[1].time>=100)this.pull.shift();
   if(this.pull.length>=3&&now-this.pull[0].time>=100){
    const first=this.pull[0],last=this.pull.at(-1),trend=first.raw-last.raw;
    const noForwardSpike=this.pull.every((v,i)=>i===0||v.raw-this.pull[i-1].raw<=distance*.05);
    if(trend>=distance*.01&&noForwardSpike)return this.completeRound();
   }
  }else this.pull=[];
  return this.snapshot();
 }
}

// Only the completed end pose is timed; forward frames remain gesture-controlled.
export class TimedCarPunchMotion extends CarPunchMotion {
 constructor(){super({reach:.82,reachMs:40,reachSamples:2,reachJitter:.14,start:.20,maxGap:240,recoverySpan:.22,progressEnd:.82});}
 reset(){super.reset();this.lockedAt=null;}
 tick(now){if(this.phase==='locked'&&this.lockedAt!==null&&now-this.lockedAt>=1000)return this.completeRound();return this.snapshot();}
 update(raw,now,point){
  if(this.phase==='locked')return this.tick(now);
  const state=super.update(raw,now,point);if(this.phase==='locked')this.lockedAt=now;return state;
 }
}
