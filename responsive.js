// Measure the actual CSS viewport (excluding OS scrollbar width), never camera coordinates.
const root=document.documentElement,nav=document.querySelector('.home-nav');
let previousWidth=0,previousHeight=0;
function syncLayout(){
 const width=root.clientWidth,height=nav?.getBoundingClientRect().height||0;
 if(width!==previousWidth){previousWidth=width;root.style.setProperty('--site-width',`${width}px`);}
 if(height!==previousHeight){previousHeight=height;root.style.setProperty('--nav-space',`${Math.ceil(height)+16}px`);}
}
new ResizeObserver(syncLayout).observe(root);
if(nav)new ResizeObserver(syncLayout).observe(nav);
window.addEventListener('resize',syncLayout,{passive:true});
window.addEventListener('fullscreenchange',syncLayout);
syncLayout();
