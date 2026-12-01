import test from 'node:test';
import assert from 'node:assert/strict';
import {oathSignal,oathRange,oathProgress} from '../oath-core.mjs';
import {ForwardMotion} from '../forward-core.mjs';
function fixture(raised=false,left=false){
 const pose=Array.from({length:33},()=>({x:.5,y:.5,visibility:1}));
 pose[8]={x:.4,y:.2,visibility:1};pose[11]={x:.6,y:.45,visibility:1};pose[12]={x:.4,y:.45,visibility:1};pose[16]={x:.4,y:raised?.32:.8,visibility:1};
 const x=left?.75:.4,y=raised?.32:.8;const lm=Array.from({length:21},()=>({x,y:y-.15}));lm[0]={x,y};
 for(const [i,dx] of [[5,-.08],[9,-.02],[13,.04],[17,.1]]){lm[i]={x:x+dx,y:y-.17};lm[i+1]={x:x+dx,y:y-.30};lm[i+2]={x:x+dx,y:y-.22};lm[i+3]={x:x+dx,y:y-.13};}
 return {pose,hands:{multiHandLandmarks:[lm],multiHandedness:[{label:'Left',score:.99}]}};
}
test('right-fist raise reduces shoulder-normalized distance to anatomical right ear',()=>{
 const a=fixture(),b=fixture(true),far=oathSignal(a.pose,a.hands),near=oathSignal(b.pose,b.hands);
 assert.equal(far.reason,null);assert.equal(near.reason,null);assert.equal(far.lowered,true);assert.ok(near.verticalGap<.45);
 const range=oathRange(far.distance,near.distance);assert.ok(range);assert.equal(oathProgress(far,range),0);assert.equal(oathProgress(near,range),1);
});
test('left-hand-only signal cannot control right-wrist-matched animation',()=>{
 const f=fixture(true,true);assert.equal(oathSignal(f.pose,f.hands).reason,'right');
});
test('low-confidence head/right wrist pauses tracking instead of guessing',()=>{
 for(const i of [8,11,12,16]){const f=fixture();f.pose[i].visibility=.1;assert.equal(oathSignal(f.pose,f.hands).reason,'body');}
});
test('open right hand is rejected even at the right ear',()=>{
 const f=fixture(true);for(const tip of [8,12,16,20])f.hands.multiHandLandmarks[0][tip].y=f.hands.multiHandLandmarks[0][tip-2].y-.2;
 assert.equal(oathSignal(f.pose,f.hands).reason,'fist');
});
test('normalization tolerates whole-body scale and translation',()=>{
 const f=fixture(true),a=oathSignal(f.pose,f.hands);
 const transform=p=>({...p,x:p.x*.7+.1,y:p.y*.7+.1});const b=oathSignal(f.pose.map(transform),{...f.hands,multiHandLandmarks:f.hands.multiHandLandmarks.map(lm=>lm.map(transform))});
 assert.ok(Math.abs(a.distance-b.distance)<1e-8);
});
test('range rejects insufficient movement or endpoint far from ear',()=>{
 assert.equal(oathRange(1,.9),null);assert.equal(oathRange(.5,.3),null);assert.equal(oathRange(null,.1),null);assert.ok(oathRange(1.5,.2));
});
test('11 supplied frames map outward 1–7 then return 7–11 without autoplay',()=>{
 const m=new ForwardMotion({frameCount:11,turnFrame:7}),out=new Set(),back=new Set();m.update(0);
 for(let i=0;i<=100;i++)out.add(m.update(i/100,50).frame);
 for(let i=0;i<20;i++)m.update(1,50);assert.equal(m.frame,6);
 for(let i=100;i>=0;i--)back.add(m.update(i/100,50).frame);
 for(let i=0;i<20;i++)m.update(0,50);assert.equal(m.frame,10);
 assert.deepEqual([...out],[0,1,2,3,4,5,6]);assert.deepEqual([...back],[6,7,8,9,10]);
});
