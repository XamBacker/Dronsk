'use strict';
// Exercise the simulation and capture the actual Canvas commands without
// a GPU, browser or native prerequisites. Each eye sees the same shot.
const assert=require('node:assert/strict');
require('./DronVolley');
const v=DronVolley,audio={play(){}},gun={img:{},ax:.119,ay:.158};
const gradient=()=>({addColorStop(){}});
let stamps=0;
global.document={createElement(type){
 assert.equal(type,'canvas');stamps++;
 return {getContext:()=>({createRadialGradient:gradient,fillRect(){}})}
}};
function run(kind){
 const r={pack:{weapon:kind},gun,cam:{x:0,y:0,z:0,pitch:.1,yaw:-.31,fov:1.13}};
 v.reset(r);v.push(r,audio);return r
}
function draw(r,eye,w,h){
 const vapor=[],rays=[],front=[];
 const ctx={createRadialGradient:gradient,createLinearGradient:gradient,
 save(){},restore(){},translate(x,y){this.x=x;this.y=y},rotate(a){this.a=a},scale(){},
 drawImage(img,x,y,d){if(img!==gun.img){assert(d>0);vapor.push([x+d/2,y+d/2,d])}else this.placement=[this.x,this.y,this.a]},
 fillRect(x,y,w,h){this.flash=[this.x,this.y,this.a];front.push(x,x+w)},
 beginPath(){},moveTo(x,y){this.start=[x,y]},lineTo(x,y){this.end=[x,y]},
 stroke(){rays.push([...this.start,...this.end])},closePath(){},fill(){front.push(this.start[0],this.end[0])}};
 const before=JSON.stringify(r),rand=Math.random;
 try{
  Math.random=()=>{throw Error('Render must have no random state')};
  v.draw(ctx,r,w,h,1,eye)
 }finally{Math.random=rand}
 assert.equal(before,JSON.stringify(r));
 return {vapor,rays,front,flash:ctx.flash,placement:ctx.placement}
}
let checks=0;
for(const kind of [0,1,2]){
 for(let n=0;n<128;n++){
  const r=run(kind);
  assert.equal(r.vapour.length,1);assert.equal(r.vapour[0].vent,kind!==1);
  const reach=Math.max(...r.traces.map(b=>Math.hypot(b.yaw-r.cam.yaw,b.pitch-r.cam.pitch)));
  const radius=[0,.146,.119][kind]*.5;
  assert(reach<=radius);assert(reach>=radius*.95);checks++
 }
 for(const [w,h] of [[960,540],[419,393],[390,844]]){
  const r=run(kind),dt=.03;
  r.shot-=dt;v.tick(r,dt,audio,()=>{});
  assert(r.recoil>.25);
  for(const eye of [0,.5,-.5]){
   const {flash,front,rays}=draw(r,eye,w,h);
   assert.equal(rays.length,2*r.traces.length);
   const k=r.recoil*[1,1.38,1.14][kind]*(eye?.77:1),f=Math.min(.96*w,h);
   const a=.106*k,c=Math.cos(a),s=Math.sin(a),z=1+.026*k;
   const x0=w/2+f*(.300+.012*k+z*(c*(gun.ax-.300)-s*(gun.ay-.423)));
   const y0=h/2+f*(.423+.006*k+z*(s*(gun.ax-.300)+c*(gun.ay-.423)));
   assert(Math.hypot(flash[0]-x0,flash[1]-y0)<1e-6);
   assert(Math.abs(flash[2]-a-Math.atan2(-gun.ay,-gun.ax))<1e-6);
   assert(Math.min(...front)>.01*f); // all light is ahead of the animated lip
   checks++
  }
  v.tick(r,.048,audio,()=>{});r.shot-=.048;
  const left=draw(r,-.5,w,h),right=draw(r,.5,w,h);
  assert.deepEqual(left,right);assert.equal(left.flash,undefined);
  assert.equal(left.vapor.length,4+(kind===1?0:4));
  r.cam.yaw+=.15;
  const pan=draw(r,.5,w,h);
  assert(pan.vapor[0][0]<right.vapor[0][0]-.06*h);
  r.cam.yaw+=Math.PI;
  assert.equal(draw(r,.5,w,h).vapor.length,0);
  for(let i=0;i<120;i++)v.tick(r,1/60,audio,()=>{});
  assert.equal(r.vapour.length,0);
 }
 const r=run(kind);
 r.incoming={x:0,y:0,z:-10};
 for(let i=0;i<2400;i++){
  r.shot-=1/120;r.lag-=1/120;v.tick(r,1/120,audio,()=>{});v.push(r,audio);
  assert(r.vapour.length<=7)
 }
 v.reset(r);assert.equal(r.vapour.length,0)
}
assert.equal(stamps,1);
console.log({checks,smokeSprites:stamps,angularSpread:'50%',eyes:'matched',recoil:'clear',panning:'ok'});

// A stance updates once per simulation step. It never advances between eyes
// and cannot skew the muzzle during a manual shot from low ready.
for(const kind of [0,1,2]){
 const r=run(kind);
 r.cam.vr=true;v.reset(r);
 const pose=()=>{
  const left=draw(r,-.5,454,420),right=draw(r,.5,454,420);
  assert.deepEqual(left,right);
  return left
 };
 const idle=pose().placement;
 r.incoming={x:r.cam.x+Math.sin(r.cam.yaw)*50,y:Math.tan(r.cam.pitch)*50,z:-Math.cos(r.cam.yaw)*50};
 v.tick(r,.04,audio,()=>{});
 const halfway=pose().placement;
 v.tick(r,.04,audio,()=>{});
 const raised=pose().placement;
 assert(idle[1]>halfway[1]&&halfway[1]>raised[1]);
 assert(idle[2]<halfway[2]&&halfway[2]<raised[2]);
 assert.equal(raised[2],0);
 r.incoming=null;
 for(let i=0;i<35;i++)v.tick(r,.01,audio,()=>{});
 assert.deepEqual(pose().placement,idle);
 v.push(r,audio);const manual=pose();
 assert.deepEqual(manual.placement,raised);
 const f=420;
 assert(Math.hypot(manual.flash[0]-227-f*gun.ax,manual.flash[1]-210-f*gun.ay)<1e-6);
 assert.equal(manual.flash[2],Math.atan2(-gun.ay,-gun.ax));
}
console.log('Stereo idle, lift, release and muzzle registration OK');
