import test from 'node:test';
import assert from 'node:assert/strict';
import {ForwardMotion, calibrationRange, handSignal} from '../forward-core.mjs';
const settle = (m,depth,n=25) => {for(let i=0;i<n;i++)m.update(depth,50);return m.snapshot();};
test('full outward/return stroke visits original frames 1–4 then 4–8',()=>{
 const m=new ForwardMotion(), outward=new Set(),back=new Set();
 settle(m,0);assert.equal(m.frame,0);
 for(let i=0;i<=100;i++){outward.add(m.update(i/100,50).frame);}
 settle(m,1);outward.add(m.frame);assert.equal(m.frame,3);
 for(let i=100;i>=0;i--){back.add(m.update(i/100,50).frame);}
 settle(m,0);back.add(m.frame);assert.equal(m.frame,7);assert.equal(m.phase,'done');
 assert.deepEqual([...outward],[0,1,2,3]);assert.deepEqual([...back],[3,4,5,6,7]);
});
test('stopping holds frame; incomplete outward stroke reverses without entering return phase',()=>{
 const m=new ForwardMotion();settle(m,0);settle(m,.5);const f=m.frame;
 settle(m,.5,100);assert.equal(m.frame,f);settle(m,0);assert.equal(m.frame,0);assert.equal(m.phase,'forward');
});
test('a completed cycle waits at last frame, then next outward stroke starts a new cycle',()=>{
 const m=new ForwardMotion();settle(m,0);settle(m,1);settle(m,0);
 assert.equal(settle(m,0,100).frame,7);settle(m,.5);assert.equal(m.phase,'forward');assert.ok(m.frame<4);
});
test('tiny depth jitter does not flicker frames or trigger reversal at near endpoint',()=>{
 const m=new ForwardMotion();settle(m,0);settle(m,1);
 for(let i=0;i<100;i++)m.update(i%2?.95:1,30);
 assert.equal(m.frame,3);assert.equal(m.phase,'forward');
});
test('calibration rejects insufficient or reversed depth range',()=>{
 assert.equal(calibrationRange(.1,.11),null);assert.equal(calibrationRange(.2,.1),null);
 assert.deepEqual(calibrationRange(.1,.2),{far:.1,near:.2});
});
function fixture(fist){
 const lm=Array.from({length:21},()=>({x:.5,y:.7}));lm[0]={x:.5,y:.85};
 for(const [i,x] of [[5,.42],[9,.48],[13,.54],[17,.60]]){
  lm[i]={x,y:.68};lm[i+1]={x,y:.55};lm[i+2]={x,y:fist?.63:.43};lm[i+3]={x,y:fist?.72:.32};
 }
 return lm;
}
test('landmark signal distinguishes curled fist and open fingers',()=>{
 assert.equal(handSignal(fixture(true)).fist,true);assert.equal(handSignal(fixture(false)).fist,false);
 assert.equal(handSignal([]),null);
});
test('depth proxy responds to apparent size, not lateral motion',()=>{
 const a=fixture(true),moved=a.map(p=>({x:p.x+.1,y:p.y}));
 assert.ok(Math.abs(handSignal(a).size-handSignal(moved).size)<1e-9);
 const larger=a.map(p=>({x:.5+(p.x-.5)*1.5,y:.7+(p.y-.7)*1.5}));
 assert.ok(Math.abs(handSignal(larger).size/handSignal(a).size-1.5)<1e-9);
});
test('Pacific outward/return stroke visits all nine original frames with fifth-frame turn',()=>{
 const m=new ForwardMotion({frameCount:9,turnFrame:5}),outward=new Set(),back=new Set();
 settle(m,0);
 for(let i=0;i<=100;i++)outward.add(m.update(i/100,50).frame);
 settle(m,1);outward.add(m.frame);assert.equal(m.frame,4);
 for(let i=100;i>=0;i--)back.add(m.update(i/100,50).frame);
 settle(m,0);back.add(m.frame);assert.equal(m.frame,8);assert.equal(m.phase,'done');
 assert.deepEqual([...outward],[0,1,2,3,4]);assert.deepEqual([...back],[4,5,6,7,8]);
 const paused=m.snapshot(),after=settle(m,0,100);assert.equal(after.frame,paused.frame);assert.equal(after.position,paused.position);assert.equal(after.phase,paused.phase);
});
test('custom frame boundaries reject invalid ranges',()=>{
 assert.throws(()=>new ForwardMotion({frameCount:9,turnFrame:9}),RangeError);
 assert.throws(()=>new ForwardMotion({frameCount:9,turnFrame:1}),RangeError);
});
