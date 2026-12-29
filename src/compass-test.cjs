/* node compass-test.cjs · same optional canvas setup as vrmenu-test.cjs */
'use strict';
const assert=require('node:assert/strict');
const {createCanvas}=require(process.env.D?process.env.D+'/@napi-rs/canvas':'@napi-rs/canvas');
require('./RideCompass.js');
const {bearing,draw}=globalThis.RideCompass;
const deg=Math.PI/180,cam={x:452,y:6,z:318,yaw:0,pitch:.03,fov:1.13,roll:0,optic:0};
function drone(azimuth,hidden=false){
 const a=azimuth*deg;
 return {x:cam.x+24*Math.sin(a),z:cam.z-24*Math.cos(a),y:cam.y+6,
  a:Math.atan2(Math.sin(a),Math.cos(a)),hidden,t:2,limit:4}
}
assert.equal(bearing(cam,null),null);
// DronRender's north is -Z and east is +X. The actor can face any direction.
for(const [yaw,target,want] of [[0,0,0],[0,90,90],[0,270,-90],[0,179,179],
 [0,181,-179],[90,0,-90],[-90,0,90],[359,1,2],[1,359,-2],[179,-179,2],
 [-179,179,-2],[3*360+45,90,45],[-2*360-45,270,-45]]){
 const angle=bearing({...cam,yaw:yaw*deg},{...drone(target),yaw:2.2});
 assert(Math.abs(angle-want*deg)<1e-8,'azimuth '+target+' / view '+yaw+' gave '+angle);
}
assert(Math.abs(Math.abs(bearing(cam,drone(180)))-Math.PI)<1e-8);
let renders=0;
for(const [w,h,vr] of [[640,320,false],[820,380,false],[360,780,false],[320,320,true],[540,540,true],[1080,1080,true]]){
 const eyes=vr?2:1,ty=Math.max(h*.064,29),k=Math.max(.69,Math.min(1.42,h/495,w/815));
 const canvas=createCanvas(w*eyes,h),g=canvas.getContext('2d');
 const r={cam:{...cam,vr},total:3.14,mode:'ride',threat:.65};
 const rows=Math.ceil(ty+94*k);
 function render(incoming,result=null){
  r.incoming=incoming;r.result=result;
  g.clearRect(0,0,w*eyes,h);
  for(let eye=0;eye<eyes;eye++){
   g.save();g.translate(w*eye,0);g.beginPath();g.rect(0,0,w,h);g.clip();
   draw(g,r,w,h,ty,k);
   g.restore();
  }
  renders++;
  return new Uint32Array(g.getImageData(0,0,w*eyes,rows).data.buffer)
 }
 let blank=render(null);
 assert(blank.some(Boolean),'empty compass');
 function mark(target,hidden=false){
  const pixels=render(drone(target,hidden)),centres=[];
  for(let eye=0;eye<eyes;eye++){
   let n=0,xsum=0;
   for(let y=0;y<rows;y++)for(let x=0;x<w;x++){
    const i=y*eyes*w+eye*w+x;
    if(pixels[i]!==blank[i]){xsum+=x+.5;n++}
   }
   assert(n>5,'missing marker '+[target,hidden,w,h,eye]);
   centres.push(xsum/n)
  }
  if(vr)assert(Math.abs(centres[0]-centres[1])<1.5,'unequal eye offsets');
  return centres[0]-w/2
 }
 assert(Math.abs(mark(0))<3,'directly ahead');
 assert(mark(-15)<-2&&mark(15)>2,'left/right');
 assert(mark(-90)<-2&&mark(90)>2,'side');
 assert(mark(-145)<-2&&mark(145)>2,'behind');
 assert(Math.abs(mark(180))<3,'direct rear must not pick either side');
 mark(23,true);
 const same=(lhs,rhs)=>Buffer.from(lhs.buffer).equals(Buffer.from(rhs.buffer));
 const close={...drone(0),z:r.cam.z-8};
 assert(!same(render(close),render(drone(0))),'distance cue did not change');
 assert(!same(render(drone(0)),render(drone(180))),'rear confused with front');
 assert(!same(render(drone(85)),render(drone(140))),'side confused with rear');
 assert(same(render({...close,scraped:true}),blank),'marker after scenery collision');
 r.cam.yaw=359*deg;blank=render(null);
 assert(Math.abs(mark(359))<3&&mark(11)>2&&mark(347)<-2,'north crossing');
 r.cam.yaw=91*deg;blank=render(null);
 assert(Math.abs(mark(91))<3&&mark(70)<-2&&mark(112)>2,'camera yaw ignored');
 assert(Buffer.from(render(null).buffer).equals(Buffer.from(blank.buffer)),'stale marker');
 assert(Buffer.from(render(drone(23),{kind:'wound',t:.1}).buffer).equals(Buffer.from(blank.buffer)),'marker after ride');
}
console.log('Compass: north wrap, left/right, rear, occlusion, cleanup and stereo OK. Rendered',renders,'frames.');
