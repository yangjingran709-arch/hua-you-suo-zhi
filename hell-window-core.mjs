import {ropeHands} from './rope-core.mjs?v=hell-window-20261202';
// Window starts with both hands inside: anatomical left moves left, right moves right.
export function windowHands(result){
 const hands=ropeHands(result);if(!hands)return null;
 return {left:{...hands.left,p:Math.max(0,Math.min(1,(hands.left.x-.55)/.27))},right:{...hands.right,p:Math.max(0,Math.min(1,(.45-hands.right.x)/.27))}};
}
