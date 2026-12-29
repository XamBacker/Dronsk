'use strict';
// Pixel checks for both atlases and both viewport projections. The application
// integration test (assault47) checks which objects the pause menu supplies.
const assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const p=require('./world-env.cjs');
require('./Campaign');require('./DronMap');require('./MapMargins');
global.document={createElement:()=>createCanvas(8,8)};
global.devicePixelRatio=1;
const cv=createCanvas(900,900);cv.style={};
cv.getBoundingClientRect=()=>({width:900,height:900,left:0,top:0});
const ctx=cv.getContext('2d');
const pixels=()=>Buffer.from(ctx.getImageData(0,0,900,900).data);
const reports=[{type:'AA',active:false,destroyedAt:[310,257]},
 {type:'EW',active:true,seen:true,x:485,z:650}];
const cam={x:248,z:343,yaw:1.55};
const zone={name:'Станция',status:'battle',anchor:[416,288],outline:[[320,225],[529,194],[499,380],[353,446]]};
const control={regions:[zone],region:()=>zone};
for(const sat of [false,true])for(const vr of [false,true]){
 let bare=true;
 const opts={sat,vr,mode:'pause',full:!vr,bare:()=>bare,clock:()=>'14:32'};
 DronMap.show(cv,p,opts);
 const base=pixels();
 // Stale arguments from the previous overlay must not shade, annotate or
 // reveal the position of a moving vehicle on the assault map.
 const map=DronMap.show(cv,p,{...opts,control,arrow:true},[],cam);
 assert(base.equals(pixels()));
 cam.x+=20;zone.status='ours';map.resize();
 assert(base.equals(pixels()));
 bare=false;map.resize();assert(map.layout().buttons.resume);
 assert(!base.equals(pixels()));
 map.zoom(2.4);assert.equal(map.view().k,2.4);
 const drag={pointerId:1,clientX:450,clientY:450};
 cv.onpointerdown(drag);cv.onpointermove({...drag,clientX:700});cv.onpointerup({...drag,type:'pointerup',clientX:700});
 assert(map.view().x<450);
 const moved=pixels();
 DronMap.show(cv,p,{...opts,view:map.view()});
 assert(moved.equals(pixels()));
 bare=true;map.center();
 assert(base.equals(pixels()));
 // Regular campaign reports, past losses and explicit support coordinates
 // still render when requested. A new pause never inherits those marks.
 for(const item of reports){
  DronMap.show(cv,p,opts,[item]);
  assert(!base.equals(pixels()))
 }
 DronMap.show(cv,p,{...opts,mark:[440,276]});
 assert(!base.equals(pixels()));
 DronMap.show(cv,p,opts);
 assert(base.equals(pixels()))
}
console.log('Plain assault atlas, pause UI, pan, zoom, campaign marks, paper/satellite, flat/VR OK');
