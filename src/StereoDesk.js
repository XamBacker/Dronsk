/* Each eye uses the real tablet markup, in an isolated CSS viewport. Nothing in
   these two documents executes game logic. All actions go to the original DOM. */
(function(G){
'use strict';
if(!document.importNode||!G.HTMLIFrameElement||!G.MutationObserver)return;
const W=952,H=W;
function create(mapTarget){
 let host,eyes=[],dirty=true,broken=false,route='',selection='',lastSky=0;
 const source=document,by=id=>source.getElementById(id);
 function invalidate(){dirty=true}
 const watch=new MutationObserver(invalidate);
 function dispose(){
  watch.disconnect();host?.remove();host=null;eyes=[];route=selection='';dirty=true;
  source.body.classList.remove('stereoHTML')
 }
 function mount(owner){
  dispose();
  host=source.createElement('div');host.id='stereoTablet';host.setAttribute('aria-hidden','true');
  owner.appendChild(host);
  const css=Array.from(source.head.querySelectorAll('style'),s=>s.textContent).join('\n');
  for(let i=0;i<2;i++){
   const frame=source.createElement('iframe');frame.width=W;frame.height=H;frame.tabIndex=-1;
   host.appendChild(frame);
   const d=frame.contentDocument;
   d.documentElement.lang='ru';
   const style=d.createElement('style');style.textContent=css;d.head.appendChild(style);
   d.body.className='tablet vrGlass';
   const main=d.createElement('main');d.body.appendChild(main);
   const desk=d.importNode(by('fieldDesk'),false);desk.classList.remove('hide');main.appendChild(desk);
   const sky=d.importNode(by('skyline'),true);desk.appendChild(sky);
   eyes.push({frame,d,main,desk,sky,actions:new Map()})
  }
  source.body.classList.add('stereoHTML')
 }
 function render(eye,r,flat){
  const {d,main,desk,sky,actions}=eye;
  actions.clear();desk.replaceChildren(sky);main.replaceChildren(desk);
  eye.focus=null;eye.minute=-1;
  const home=r==='home',mission=r==='mission';
  const base=by(home?'fieldDesk':mission?'mission':'window');
  let root=desk;
  if(!home){
   root=d.importNode(base,false);root.setAttribute('open','');
   (mission?main:desk).appendChild(root)
  }
  // Do not import the enclosing modal, the input canvas or the frame tree.
  for(const node of base.children){
   if(['dronStereo','stereoTablet','skyline','window','tabletPush'].includes(node.id))continue;
   const copy=d.importNode(node,true);root.appendChild(copy);
   const orig=node.matches('button')?[node]:node.querySelectorAll('button');
   const twins=copy.matches('button')?[copy]:copy.querySelectorAll('button');
   twins.forEach((b,j)=>{
    if(b.disabled)return;
    const target=orig[j],id=target.dataset.cmd||target.dataset.go||target.dataset.app||target.id||'action-'+actions.size;
    const command=id==='buy'?'order':id==='dismiss'&&base.classList.contains('large')?'back':id;
    actions.set(b,{id:command,act:()=>target.click()});
    if(GAME&&b.id==='shelf'){
     b.style.visibility='visible';b.textContent='← Экран';
     actions.set(b,{id:'flat',act:flat})
    }
   })
  }
  const originals=home?[]:base.querySelectorAll('canvas:not(#dronStereo)');
  root.querySelectorAll('canvas').forEach((el,i)=>{
   const src=originals[i];if(!src||el.closest('[hidden]')||!src.width||!src.height)return;
   if(el.id==='planMap')el.width=el.height=Math.min(1160,src.width);
   el.getContext('2d').drawImage(src,0,0,el.width,el.height)
  });
  eye.clock=['mainTime','skyPhase','gameDay','demoTime','demoPhase'].map(id=>[by(id),d.getElementById(id)]).filter(([a,b])=>a&&b)
 }
 function bounds(el){
  const p=el.getBoundingClientRect();
  if(p.width<1||p.height<1||el.ownerDocument.defaultView.getComputedStyle(el).visibility!=='visible')return null;
  return {x:p.left+(p.width-W)/2,y:p.top+(p.height-H)/2,w:p.width,h:p.height}
 }
 function regions(buttons){
  const eye=eyes[0];buttons.length=0;
  for(const [b,action] of eye.actions){
   if(b.disabled||b.closest('[hidden]'))continue;
   const box=bounds(b);if(box)buttons.push({...box,...action})
  }
  const map=G.DronGame?.menuMap?.(),sheet=eye.d.getElementById('planMap');
  if(!map||!sheet||G.DronGame.tab()!=='support')return;
  // The tablet wrappers have display:contents. Test the actual label and
  // command rectangles to leave the space between them available for pins.
  const box=bounds(sheet);
  const blocked=[...eye.d.querySelectorAll('#mission button,.stats3,.mapCard p,.mapCard h2')].map(bounds).filter(Boolean);
  if(box)buttons.push(mapTarget(map,box,blocked))
 }
 function tick(eye,hour,time){
  const min=Math.floor(nowMin);
  if(eye.minute!==min){
   eye.minute=min;
   for(const [a,b] of eye.clock)b.textContent=a.textContent;
   const sun=eye.d.getElementById('smallSun');if(sun)sun.innerHTML=by('smallSun').innerHTML;
   Horizon.colorize(eye.sky,hour)
  }
  Horizon.move(eye.sky,hour,time)
 }
 function present(owner,r,buttons,hover,flat,offset,y,sc,w,h){
  if(broken||r==='calibrate'||r==='viewer'||r==='video'){if(host)dispose();return false}
  try{
   if(host?.parentNode!==owner)mount(owner);
   if(route!==r){route=r;dirty=true}
   const moved=selection!==hover||dirty;
   const time=performance.now(),sky=dirty||((r==='home'||r==='time')&&time-lastSky>=33);
   if(sky)lastSky=time;
   const hour=sky?FieldDesk.skyHour(time):0;
   const scale=sc*innerWidth/w,top=y*innerHeight/h-H*scale/2;
   // Same centers and radius as the menu cursor layer and gameplay.
   const lens=[offset*innerWidth/w,y*innerHeight/h,scale*476].join('/');
   if(host.dataset.lens!==lens){
    host.dataset.lens=lens;
    host.style.setProperty('--eyeOffset',offset*innerWidth/w+'px');
    host.style.setProperty('--viewMid',y*innerHeight/h+'px');
    host.style.setProperty('--eyeRadius',scale*476+'px')
   }
   for(const [i,eye] of eyes.entries()){
    const left=innerWidth*(.5+(i?1:-1)*offset/w)-W*scale/2;
    const transform='translate('+left+'px,'+top+'px) scale('+scale+')';
    if(eye.transform!==transform)eye.frame.style.transform=eye.transform=transform;
    if(dirty)render(eye,r,flat);
    if(sky)tick(eye,hour,time);
    if(moved){
     eye.focus?.classList.remove('vrFocus');eye.focus=null;
     if(hover)for(const [el,a] of eye.actions)if(a.id===hover){eye.focus=el;el.classList.add('vrFocus');break}
    }
   }
   selection=hover;
   if(dirty){
    watch.disconnect();regions(buttons);
    const ids=r==='home'?['devicePercent','deviceMeter','widgetPair','dock','toast']:r==='mission'?['captionRow','mBody']:['pane','winBar','topCredits'];
    for(const id of ids){
     const el=by(id);
     if(el?.nodeType===1)watch.observe(el,{childList:true,subtree:true,characterData:true,attributes:true})
    }
    dirty=false
   }
   return true
  }catch(e){
   console.warn('VR tablet fallback',e);broken=true;dispose();return false
  }
 }
 return {dispose,invalidate,present}
}
G.StereoDesk={create}
})(globalThis);
