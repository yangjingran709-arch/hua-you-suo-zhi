import test from 'node:test';
import assert from 'node:assert/strict';
import {PosterRevealMotion} from '../poster-reveal-motion.mjs';
const settle=(m,p,n=25)=>{for(let i=0;i<n;i++)m.update(p,50);return m.snapshot();};
test('opening 1–6 and closing 6–11 visits all original images and waits closed',()=>{
 const m=new PosterRevealMotion(),out=new Set(),back=new Set();settle(m,0);
 for(let i=0;i<=100;i++)out.add(m.update(i/100,50).frame);
 settle(m,1);assert.equal(m.frame,5);
 for(let i=100;i>=0;i--)back.add(m.update(i/100,50).frame);
 settle(m,0);assert.equal(m.frame,10);assert.equal(m.phase,'done');
 assert.deepEqual([...out],[0,1,2,3,4,5]);assert.deepEqual([...back],[5,6,7,8,9,10]);
 assert.equal(settle(m,0,100).frame,10);settle(m,.5);assert.equal(m.phase,'forward');assert.ok(m.frame<5);
});
test('partial reversal stays in current opening or closing segment',()=>{
 const m=new PosterRevealMotion();settle(m,0);settle(m,.6);const opening=m.position;settle(m,.3);assert.ok(m.position<opening);assert.equal(m.phase,'forward');
 settle(m,1);settle(m,.4);const closing=m.position;assert.equal(m.phase,'return');settle(m,.7);assert.ok(m.position<closing);assert.equal(m.phase,'return');assert.ok(m.position>=5);
});
test('holding a partial hand holds the frame; no timer plays the sequence',()=>{
 const m=new PosterRevealMotion();settle(m,0);settle(m,.55);const frame=m.frame;settle(m,.55,100);assert.equal(m.frame,frame);
 const paused=m.snapshot();assert.deepEqual(m.snapshot(),paused);
});
