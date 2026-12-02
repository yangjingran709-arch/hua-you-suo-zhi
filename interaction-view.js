// Interaction panels are reached only through the four gesture cards.
const sections={both:document.querySelector('#experience'),forward:document.querySelector('#forwardExperience'),flag:document.querySelector('#flagExperience'),oath:document.querySelector('#oathExperience')};
let active=null,opener=null;
function stopCameras(){document.dispatchEvent(new CustomEvent('gesture-session-start',{detail:'navigation'}));}
function leave({focus=false}={}){
 if(!active)return;
 stopCameras();
 if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
 for(const panel of Object.values(sections)){panel.hidden=true;panel.classList.remove('interaction-current');}
 document.body.classList.remove('interaction-active');active=null;
 if(history.state?.huayouInteraction)history.replaceState(null,'',location.href);
 if(focus)requestAnimationFrame(()=>{document.querySelector('#gestures').scrollIntoView({behavior:'instant'});opener?.focus({preventScroll:true});});
}
function enter(key,card){
 leave();stopCameras();active=key;opener=card;
 for(const entry of document.querySelectorAll('#gestureCards [data-group]')){
  entry.classList.toggle('is-selected',entry===card);
  entry.setAttribute('aria-pressed',String(entry===card));
 }
 for(const [name,panel]of Object.entries(sections)){panel.hidden=name!==key;panel.classList.toggle('interaction-current',name===key);}
 document.body.classList.add('interaction-active');
 history.pushState({huayouInteraction:key},'',location.href);
 requestAnimationFrame(()=>{const title=sections[key].querySelector('h2');title.tabIndex=-1;title.focus({preventScroll:true});sections[key].scrollIntoView({behavior:'instant'});});
}
for(const panel of Object.values(sections))panel.hidden=true;
// Capture before the per-theme card handlers; those still load the original assets.
document.addEventListener('click',event=>{
 const card=event.target.closest('#gestureCards [data-group]');
 if(card){enter(card.dataset.group,card);return;}
 if(!active)return;
 if(event.target.closest('#forwardClose,#oathClose,#flagClose,.close-experience')){leave({focus:true});return;}
 if(event.target.closest('.home-nav a,button[id$="Archive"]'))leave();
},true);
window.addEventListener('popstate',()=>leave({focus:true}));
window.addEventListener('hashchange',()=>{if(active)leave();});
