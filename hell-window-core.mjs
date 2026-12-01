import {ropeHands} from './rope-core.mjs?v=hell-window-20261202';
const outward=x=>Math.max(0,Math.min(1,(Math.abs(x-.5)-.05)/.27));
// Separation from the camera midpoint increases when either hand moves outward.
// Mirroring x or swapping handedness labels cannot reverse the window motion.
export function windowHands(result){
 const hands=ropeHands(result);if(!hands)return null;
 return {left:{...hands.left,p:outward(hands.left.x)},right:{...hands.right,p:outward(hands.right.x)}};
}
