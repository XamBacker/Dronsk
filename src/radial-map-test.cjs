'use strict';
// Exercise the projection twice, once on the phone and once in a VR eye.
// Commands are placed in viewport units, while distances are in map metres.
const assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const p=require('./world-env.cjs');
require('./Campaign');require('./MapMargins');require('./DronMap');
global.document={createElement:()=>createCanvas(8,8)};
global.devicePixelRatio=1;
function close(a,b){assert(Math.abs(a-b)<.001,a+' differs from '+b)}
const cv=createCanvas(900,900);
let frame,bare,chosen,placement;
cv.style={};cv.getBoundingClientRect=()=>frame;
function tap(u,v){
 const e={clientX:u,clientY:v,pointerId:1,type:'pointerup'};
 chosen=null;cv.onpointerdown(e);cv.onpointerup(e);return chosen
}
const objects=[{type:'AA',x:460,z:432,seen:true,active:true},{type:'EW',active:false,destroyedAt:[562,301]}];
let tested=0;
for(const sat of [false,true])for(const vr of [false,true]){
 cv.width=cv.height=900;frame={width:900,height:900,left:0,top:0};
 for(const mode of ['intel','plan','pause','support']){
  bare=false;
  const opts={sat,vr,mode,full:!vr,bare:()=>bare,place:v=>placement=v,selected:true,mark:[450,450]};
  const m=DronMap.show(cv,p,opts,objects,null,(x,y)=>chosen=[x,y]);
  for(const [w,h] of vr?[[900,900]]:[[844,390],[390,844],[568,320],[1080,1080]]){
   frame={width:w,height:h,left:0,top:0};m.resize();
   const {x,y,r,step,scale,buttons,title,stats,note}=m.layout();
   assert.equal(m.layout(),placement);
   assert.equal(x,0);assert.equal(y,0);assert.equal(r,140);
   assert.equal(stats,undefined,'statistics on map');
   const {sat:corner,...actions}=buttons;
   const vw=vr?900:w*900/Math.min(w,h),vh=vr?900:h*900/Math.min(w,h);
   assert(corner.x>0&&corner.y<0,'satellite should be in top right');
   if(vr)assert(Math.hypot(corner.x+corner.w/2,-corner.y+corner.h/2)*952/900<401);
   else{
    close(vw/2-corner.x,corner.w*.82);close(vh/2+corner.y,corner.h*.82);
    assert(corner.w*Math.min(w,h)/900>=40);
   }
   for(const a of Object.values(actions)){
    assert(Math.hypot(Math.max(0,Math.abs(a.x)-a.w/2),Math.max(0,Math.abs(a.y)-a.h/2))>=r,'button intrudes into compass');
    assert(Math.hypot(Math.abs(a.x)+a.w/2,Math.abs(a.y)+a.h/2)<=2*r,'command outside second ring');
   }
   assert.equal(scale,vr ? .56 : 1);close(step*scale,r);
   assert(buttons.back&&buttons.sat&&buttons.focusMap);
   if(mode==='support')assert(buttons.art&&buttons.avia&&buttons.strike);
   const boxes=[...new Set(Object.values(buttons)),title,stats,note].filter(Boolean);
   for(const a of boxes){
    assert(Math.abs(a.x)+a.w/2<vw/2&&Math.abs(a.y)+a.h/2<vh/2);
    for(const b of boxes)if(a!==b)assert(Math.abs(a.x-b.x)>=(a.w+b.w)/2||Math.abs(a.y-b.y)>=(a.h+b.h)/2,'control overlap');
   }
   const unit=Math.min(w,h)/900;
   const a=tap(w/2+x*unit,h/2+y*unit),b=tap(w/2+(x+r)*unit,h/2+y*unit);
   close(b[0]-a[0],step);close(a[1],b[1]);
   m.zoom(2.5);
   close(m.layout().step*scale*2.5,m.layout().r);
   assert.deepEqual(m.layout().buttons,buttons,'zoom shifted a command');close(m.layout().r,r);
   const pan={pointerId:8,clientX:w*.5,clientY:h*.5};
   cv.onpointerdown(pan);cv.onpointermove({...pan,clientX:w*.65});cv.onpointerup({...pan,type:'pointerup',clientX:w*.65});
   assert.notEqual(m.view().x,450);assert.deepEqual(m.layout().buttons,buttons);
   m.center();m.zoom(2.5);
   const before=m.view();
   bare=true;m.resize();
   assert.deepEqual(Object.keys(m.layout().buttons),['focusMap']);assert.deepEqual(m.view(),before);
   const ret=m.layout().buttons.focusMap;
   if(vr)assert(ret.y-ret.h/2>m.layout().area.h/2);
   for(const a of Object.values(buttons))
    assert(Math.abs(a.x-ret.x)>=(a.w+ret.w)/2||Math.abs(a.y-ret.y)>=(a.h+ret.h)/2,'return shortcut still covers a command');
   close(tap(w/2,h/2)[0],450);
   bare=false;m.center();assert(!m.layout().bare);
   if(vr){chosen=null;m.pick(.1,.5);assert(!chosen);m.pick(.64,.5);close(chosen[0],675)}
   tested++
  }
 }
}
// Neither a hidden mark nor a report should move the menu.
const show=list=>DronMap.show(cv,p,{mode:'intel'},list).layout();
assert.deepEqual(show([]),show([{type:'AA',x:450,z:450,active:true,seen:false}]));
assert.deepEqual(show([]),show(objects));
// On the default layer the locked and available icons must be distinct.
function glyph(unlocked,sat){
 cv.width=cv.height=900;
 const m=DronMap.show(cv,p,{satUnlocked:unlocked,sat,mode:'intel'});
 const {x,y}=m.layout().buttons.sat;
 return cv.getContext('2d').getImageData(450+x-29,450+y-29,58,58).data
}
const locked=glyph(false,false),available=glyph(true,false),selected=glyph(true,true);
assert.notDeepEqual(locked,available);
function highlight(data){
 for(let i=0;i<data.length;i+=4)
  if(data[i]<152&&data[i+1]>230&&data[i+2]>168)return true;
 return false
}
assert(!highlight(locked)&&!highlight(available)&&highlight(selected),'mint selection indicator belongs on the active satellite layer');
console.log('DroneMaps radial UI:',tested,'layer, orientation, support, zoom and dial projection cases OK');
