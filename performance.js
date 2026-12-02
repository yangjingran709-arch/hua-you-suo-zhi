// Below-the-fold artwork and video metadata must not compete with the first screen.
const pendingAnimations=new WeakSet();
function activate(element){
 if(element.dataset.lazySrc){element.src=element.dataset.lazySrc;delete element.dataset.lazySrc;}
 if(element.dataset.href){element.setAttribute('href',element.dataset.href);delete element.dataset.href;}
 if(element.dataset.poster){element.setAttribute('poster',element.dataset.poster);delete element.dataset.poster;}
 if(element.dataset.animation&&!pendingAnimations.has(element)){
  pendingAnimations.add(element);
  const load=()=>{const image=new Image();image.fetchPriority='low';image.onload=()=>element.setAttribute('href',element.dataset.animation);image.src=element.dataset.animation;};
  const schedule=()=>setTimeout(()=>{
   const box=element.getBoundingClientRect();
   if(!box.width||!box.height||box.bottom<0||box.top>innerHeight){pendingAnimations.delete(element);observer?.observe(element);return;}
   if('requestIdleCallback'in window)requestIdleCallback(load,{timeout:2500});else load();
  },1200);
  Promise.allSettled([...document.querySelectorAll('.home-copy img,.home-nav img')].map(image=>image.decode())).then(schedule);
 }
}
const observer='IntersectionObserver'in window?new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){activate(entry.target);observer.unobserve(entry.target);}},{rootMargin:'150px'}):null;
function observeTree(node){
 const elements=[];if(node.matches?.('[data-href],[data-poster],[data-animation],[data-lazy-src]'))elements.push(node);
 elements.push(...node.querySelectorAll?.('[data-href],[data-poster],[data-animation],[data-lazy-src]')||[]);
 for(const element of elements)if(observer)observer.observe(element);else activate(element);
}
observeTree(document);
const cards=document.querySelector('#gestureCards');
if(cards)new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node.nodeType===1)observeTree(node);}).observe(cards,{childList:true});
