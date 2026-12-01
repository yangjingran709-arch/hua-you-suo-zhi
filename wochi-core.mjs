// Dimensionless joint angles: translation, camera distance and hand size are not progress inputs.
export function fistShape(lm,aspect=4/3){
 if(!Array.isArray(lm)||lm.length!==21||lm.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))return null;
 const length=(a,b)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
 const joint=(a,b,c)=>{const ux=(a.x-b.x)*aspect,uy=a.y-b.y,vx=(c.x-b.x)*aspect,vy=c.y-b.y,n=Math.hypot(ux,uy)*Math.hypot(vx,vy);return n<1e-9?null:Math.acos(Math.max(-1,Math.min(1,(ux*vx+uy*vy)/n)))*180/Math.PI;};
 const clamp=v=>Math.max(0,Math.min(1,v)),fingers=[];
 for(const [m,p,d,t]of [[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]]){
  const pip=joint(lm[m],lm[p],lm[d]),dip=joint(lm[p],lm[d],lm[t]);if(pip===null||dip===null)return null;
  fingers.push(clamp((pip-90)/75)*.85+clamp((dip-110)/60)*.15);
 }
 const sorted=[...fingers].sort((a,b)=>a-b),openness=(sorted[1]+sorted[2])/2*.65+fingers.reduce((a,b)=>a+b,0)/4*.35;
 return {openness,fist:1-openness,fingers,frontVisible:length(lm[5],lm[17])>length(lm[0],lm[9])*.45};
}
