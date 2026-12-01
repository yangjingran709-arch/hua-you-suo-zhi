import test from 'node:test';
import assert from 'node:assert/strict';
import {PosterRevealMotion,GestureContinuity} from '../poster-reveal-motion.mjs';
const lock=m=>{for(let i=0;i<12;i++)m.update(1,50);assert.equal(m.phase,'open');assert.equal(m.frame,5);};
test('enter frame 6 requires 120ms of stable valid open readings, not one high sample',()=>{
 const m=new PosterRevealMotion();m.update(.90,40);m.update(.90,40);assert.notEqual(m.phase,'open');m.update(.90,40);assert.notEqual(m.phase,'open');m.update(.90,40);assert.equal(m.phase,'open');
 const n=new PosterRevealMotion();n.update(1,1000);assert.notEqual(n.phase,'open');n.update(.6,50);assert.equal(n.enterTime,0);
});
test('locked sixth frame survives 3 seconds of wobble, bent fingers and one low reading',()=>{
 const m=new PosterRevealMotion();lock(m);const values=[1,.92,.83,.76,.94,.87];
 for(let i=0;i<60;i++){m.update(i===25?.12:values[i%values.length],50,{fingersClosing:i===25});assert.equal(m.phase,'open');assert.equal(m.frame,5);}
});
test('all four fingers must close for 180ms; unlock stays exactly at 6 then visits 7–11',()=>{
 const m=new PosterRevealMotion();lock(m);
 for(let i=0;i<20;i++)m.update(.5,50,{fingersClosing:false});assert.equal(m.phase,'open');
 for(let i=0;i<4;i++)m.update(.65,50,{fingersClosing:true});assert.equal(m.phase,'open');
 m.update(.65,50,{fingersClosing:true});assert.equal(m.phase,'return');assert.equal(m.frame,5);
 const frames=[];for(let i=0;i<60;i++){m.update(Math.max(0,.65-i*.025),50,{fingersClosing:true});if(frames.at(-1)!==m.frame)frames.push(m.frame);}
 assert.deepEqual(frames,[5,6,7,8,9,10]);assert.equal(m.phase,'done');
});
test('invalid observations clear confirmation times without changing phase, frame or progress',()=>{
 const m=new PosterRevealMotion();lock(m);m.update(.5,80,{fingersClosing:true});m.update(.5,80,{fingersClosing:true});assert.equal(m.exitTime,80);
 const before=m.snapshot();m.invalidate();assert.equal(m.frame,before.frame);assert.equal(m.phase,before.phase);assert.equal(m.depth,before.depth);assert.equal(m.exitTime,0);
 m.update(NaN,10000);assert.equal(m.phase,'open');assert.equal(m.exitTime,0);
 m.update(.5,0,{fingersClosing:true});m.update(.5,50,{fingersClosing:true});m.update(.5,50,{fingersClosing:true});assert.equal(m.phase,'open');
});
test('short hand loss at frame 6 freezes display and recovery requires 3 consistent results',()=>{
 const m=new PosterRevealMotion(),tracking=new GestureContinuity();lock(m);
 const signal=value=>({reason:null,openness:value,point:{x:.5,y:.5}});
 for(let i=0;i<3;i++)tracking.observe(signal(1),i*50);
 tracking.missing();m.invalidate();const frozen=m.snapshot();assert.equal(tracking.observe(signal(.1),1000).accepted,false);assert.equal(tracking.observe(signal(.1),1050).accepted,false);
 assert.deepEqual(m.snapshot(),frozen);const recovered=tracking.observe(signal(.1),1100);assert.equal(recovered.resumed,true);assert.equal(recovered.elapsed,0);
 m.update(.1,recovered.elapsed,{fingersClosing:true});assert.equal(m.phase,'open');assert.equal(m.frame,5);assert.equal(m.exitTime,0);
});
test('single extreme openness or wrist jump is invalid, not a closed fist',()=>{
 const tracking=new GestureContinuity(),s=(openness,x=.5)=>({openness,point:{x,y:.5}});
 tracking.observe(s(1),0);tracking.observe(s(1),50);tracking.observe(s(1),100);
 assert.equal(tracking.observe(s(0),150).accepted,false);assert.equal(tracking.observe(s(1),200).accepted,false);assert.equal(tracking.observe(s(1),250).accepted,false);assert.equal(tracking.observe(s(1),300).resumed,true);
 assert.equal(tracking.observe(s(1,.9),350).accepted,false);
});
test('recovered closed hand cannot skip frames after the sixth-frame lock',()=>{
 const m=new PosterRevealMotion();lock(m);m.invalidate();m.update(0,0);
 const frames=[m.frame];for(let i=0;i<40;i++){m.update(0,50,{fingersClosing:true});if(m.frame!==frames.at(-1))frames.push(m.frame);}
 assert.deepEqual(frames,[5,6,7,8,9,10]);assert.equal(m.phase,'done');
});

test('recovery from a partly-open segment catches up without skipping directly to frame 6',()=>{
 const m=new PosterRevealMotion();for(let i=0;i<20;i++)m.update(.4,50);const start=m.frame;m.invalidate();m.update(1,0);
 const visited=[m.frame];for(let i=0;i<25;i++){const before=m.frame;m.update(1,50);assert.ok(m.frame-before<=1);if(m.frame!==visited.at(-1))visited.push(m.frame);}
 assert.equal(m.frame,5);assert.equal(m.phase,'open');assert.deepEqual(visited,Array.from({length:6-start},(_,i)=>start+i));
});
