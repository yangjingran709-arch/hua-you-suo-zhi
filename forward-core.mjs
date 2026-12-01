// Monocular hand landmarks provide a relative depth proxy, not physical distance.
export const clamp = v => Math.max(0, Math.min(1, v));
export function handSignal(lm, aspect = 4 / 3) {
  if (!Array.isArray(lm) || lm.length !== 21 || lm.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return null;
  const distance = (a, b) => Math.hypot((a.x - b.x) * aspect, a.y - b.y);
  const size = (distance(lm[5], lm[17]) + distance(lm[0], lm[9])) / 2;
  if (size < .025 || size > .7) return null;
  const curled = [[5,6,7,8], [9,10,11,12], [13,14,15,16], [17,18,19,20]].filter(([m,p,d,t]) => {
    const a = {x:(lm[m].x-lm[p].x)*aspect, y:lm[m].y-lm[p].y};
    const b = {x:(lm[t].x-lm[p].x)*aspect, y:lm[t].y-lm[p].y};
    const cosine = (a.x*b.x+a.y*b.y) / (Math.hypot(a.x,a.y)*Math.hypot(b.x,b.y) || 1);
    return cosine > -.15 && distance(lm[t],lm[0]) < distance(lm[p],lm[0])*1.12;
  }).length;
  return {size, fist:curled >= 3, x:lm[9].x, y:lm[9].y};
}
export function calibrationRange(far, near) {
  if (!Number.isFinite(far) || !Number.isFinite(near) || near < far * 1.25) return null;
  return {far, near};
}
export const median = values => [...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];
export class ForwardMotion {
  constructor({frameCount=8, turnFrame=4}={}){
    if(!Number.isInteger(frameCount)||!Number.isInteger(turnFrame)||turnFrame<2||turnFrame>=frameCount) throw new RangeError('Invalid frame range');
    this.lastFrame=frameCount-1;this.turn=turnFrame-1;this.reset();
  }
  reset(){ this.depth = null; this.position = 0; this.phase = 'forward'; this.frame = 0; this.peak = false; }
  update(raw, dt = 40) {
    raw = clamp(raw);
    this.depth = this.depth === null ? raw : this.depth + (raw-this.depth)*(1-Math.exp(-Math.min(dt,100)/85));
    const d = this.depth < .035 ? 0 : this.depth > .965 ? 1 : this.depth;
    if (this.phase === 'done') {
      if (d < .07) return this.snapshot();
      this.phase = 'forward'; this.peak = false;
    }
    if (this.phase === 'forward') {
      this.position = this.turn*d;
      if (d >= .97) this.peak = true;
      if (this.peak && d < .90) this.phase = 'return';
    }
    if (this.phase === 'return') {
      this.position = this.turn+(this.lastFrame-this.turn)*(1-d);
      if (d === 0) this.phase = 'done';
    }
    // Hysteresis avoids flickering at frame boundaries while retaining original pixels.
    while(this.frame < this.lastFrame && this.position > this.frame+.60) this.frame++;
    while(this.frame > 0 && this.position < this.frame-.60) this.frame--;
    if (d === 0 && this.phase === 'forward') this.frame=0;
    if (d === 1) this.frame=this.turn;
    if (this.phase === 'done') this.frame=this.lastFrame;
    return this.snapshot();
  }
  snapshot(){return {frame:this.frame, position:this.position, phase:this.phase, depth:this.depth};}
}
