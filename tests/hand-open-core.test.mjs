import test from 'node:test';
import assert from 'node:assert/strict';
import {fingerOpenness,singleHandSignal,HandOpening} from '../hand-open-core.mjs';
import {ForwardMotion} from '../forward-core.mjs';
function landmarks(amount){
 const lm=Array.from({length:21},()=>({x:.5,y:.7,z:0}));lm[0]={x:.5,y:.85,z:0};
 for(const [i,x] of [[5,.35],[9,.45],[13,.55],[17,.65]]){
  const theta=amount*Math.PI;
  lm[i]={x,y:.62,z:0};lm[i+1]={x,y:.48,z:0};
  lm[i+2]={x:x+Math.sin(theta)*.1,y:.48+Math.cos(theta)*.1,z:0};
  lm[i+3]={x:x+Math.sin(theta)*.18,y:.48+Math.cos(theta)*.18,z:0};
 }
 return lm;
}
const hands=(amount,label='Left')=>({multiHandLandmarks:[landmarks(amount)],multiHandedness:[{label,score:.99}]});
test('finger joint extension gives continuous monotonic openness, not binary play/pause',()=>{
 let previous=-1;const values=[];
 for(let i=0;i<=20;i++){const v=fingerOpenness(landmarks(i/20));assert.ok(v>=previous-1e-8);previous=v;values.push(v);}
 assert.equal(values[0],0);assert.equal(values.at(-1),1);assert.ok(new Set(values.map(v=>v.toFixed(3))).size>=10);
});
test('openness is invariant under scale, translation and in-plane hand rotation',()=>{
 const lm=landmarks(.65),value=fingerOpenness(lm);
 const moved=lm.map(p=>({x:p.x*.4+.1,y:p.y*.4+.2,z:0}));assert.ok(Math.abs(value-fingerOpenness(moved))<1e-8);
 const rotated=lm.map(p=>({x:-p.y/(4/3),y:p.x*(4/3),z:0}));assert.ok(Math.abs(value-fingerOpenness(rotated))<1e-8);
});
test('first recognizing a fist is required; starting with an open hand does not drive frames',()=>{
 const t=new HandOpening();for(let i=0;i<10;i++)assert.equal(t.update(singleHandSignal(null,hands(1))).ready,false);
 const fist=singleHandSignal(null,hands(0));t.update(fist);t.update(fist);assert.equal(t.update(fist).progress,0);
 assert.equal(t.update(singleHandSignal(null,hands(1))).progress,1);
});
test('either hand can start, but the other hand cannot take over after fist lock',()=>{
 const t=new HandOpening(),fist=singleHandSignal(null,hands(0,'Right'));t.update(fist);t.update(fist);t.update(fist);assert.equal(t.side,'Left');
 assert.equal(singleHandSignal(null,hands(1,'Left'),t.side).reason,'same-hand');assert.equal(t.update(singleHandSignal(null,hands(1,'Right'),t.side)).progress,1);
});
test('Pose wrist association stabilizes the chosen hand without requiring the head',()=>{
 const pose=Array.from({length:33},()=>({x:0,y:0,visibility:0}));pose[15]={x:.5,y:.85,visibility:1};
 assert.equal(singleHandSignal(pose,hands(0,'Left')).side,'Left');
 assert.equal(singleHandSignal(null,hands(0,'Left')).side,'Right');
});
test('opening reaches frame 7 and closing reaches last frame, visiting every source frame',()=>{
 const tracker=new HandOpening(),motion=new ForwardMotion({frameCount:11,turnFrame:7}),out=new Set(),back=new Set();
 for(let i=0;i<3;i++)tracker.update(singleHandSignal(null,hands(0)));
 for(let i=0;i<=100;i++)out.add(motion.update(tracker.update(singleHandSignal(null,hands(i/100))).progress,50).frame);
 for(let i=0;i<20;i++)motion.update(1,50);assert.equal(motion.frame,6);
 for(let i=100;i>=0;i--)back.add(motion.update(tracker.update(singleHandSignal(null,hands(i/100))).progress,50).frame);
 for(let i=0;i<20;i++)motion.update(0,50);assert.equal(motion.frame,10);
 assert.deepEqual([...out],[0,1,2,3,4,5,6]);assert.deepEqual([...back],[6,7,8,9,10]);
});
test('hand with missing/degenerate points or low confidence pauses instead of inventing progress',()=>{
 assert.equal(fingerOpenness([]),null);assert.equal(fingerOpenness(Array.from({length:21},()=>({x:0,y:0}))),null);
 const h=hands(.5);h.multiHandedness[0].score=.1;assert.equal(singleHandSignal(null,h).reason,'hand');
});
