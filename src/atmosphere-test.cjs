'use strict';
// Pixel tests for the portable renderer. No head tracking hardware or
// graphics dependency is needed. The GLES path uses the same mode IDs.
const assert=require('node:assert/strict');
require('./Source/Sky');require('./DronRender');
global.DronWorld={build(){return {floor:()=>0}}};
const width=224,height=112;
let image;
const canvas={width,height,getContext(){
 return {
  createImageData(w,h){return {width:w,height:h,data:new Uint8ClampedArray(w*h*4)}},
  putImageData(u){image=u}
 }
}};
const scene=DronRender.create(canvas,{}, {software:true,adaptive:false});
const base={x:390,y:8,z:503,roll:0,yaw:0,pitch:.28,fov:1.04,hour:1,optic:0,time:31,grain:0};
function draw(q={},items=[]){
 scene.draw({...base,...q},items,[]);
 assert.equal(image.width,width);assert.equal(image.height,height);
 return Buffer.from(image.data)
}
function mean(b,x=0,y=0,w=width,h=height){
 const c=[0,0,0];
 for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
  const p=(j*width+i)*4;
  for(let k=0;k<3;k++)c[k]+=b[p+k];
  assert.equal(b[p+3],255)
 }
 return c.map(t=>t/(w*h))
}
function change(a,b){
 let sum=0;
 for(let i=0;i<a.length;i+=4)sum+=Math.abs(a[i+1]-b[i+1]);
 return sum/(width*height)
}
let winds=[];
for(const hour of [1,6.1,13,19.1,23]){
 const ref=draw({hour,time:7});
 assert.deepEqual(ref,draw({hour,time:7}),'animation must pause with scene clock');
 const drift=change(ref,draw({hour,time:14}));
 assert(drift>.45,'wind must also be present at dawn, dusk and night');
 assert(change(ref,draw({hour,time:7.016}))<drift*.36,'sky jumps on a short step');
 winds.push(+drift.toFixed(1))
}
for(const optic of [0,1,2,3]){
 const vr=draw({optic,vr:true});
 for(let j=0;j<height;j++){
  const p=j*width*4;
  assert(vr.subarray(p,p+width*2).equals(vr.subarray(p+width*2,p+width*4)),'background and lens centre must coincide between stereo eyes')
 }
}
const dark=draw({pitch:-1}),tube=draw({pitch:-1,optic:1}),cam=draw({pitch:-1,optic:3});
const a=mean(dark),b=mean(tube),c=mean(cam);
assert(b[1]>2*b[2]&&b[1]>3*b[0]&&b[1]>a[1]*2);
assert(Math.abs(c[2]/b[1]-1)<.18&&c[0]>c[1]*1.05&&c[0]<c[1]*1.18&&c[2]>c[0]);
assert(mean(cam,100,44,24,24)[2]>mean(cam,2,2,24,24)[2]*2,'drone lost vignette');
assert(mean(tube,100,44,24,24)[1]>mean(tube,2,2,24,24)[1]*2);
for(const optic of [1,3]){
 const shot=draw({optic,pitch:-1});
 assert.deepEqual(shot,draw({optic,pitch:-1}));
 assert.deepEqual(shot,draw({optic,pitch:-1,time:31.07}),'recorded ground polluted by display noise')
}
const plate={hour:1,time:1,pitch:0};
const item={x:base.x,y:base.y,z:base.z-471,scale:92,alpha:1,plume:'exhaust'};
const still=draw(plate),smoke=draw(plate,[item]),light=draw(plate,[{...item,plume:'glow'}]);
const patch=b=>mean(b,110,54,4,4);
assert(Math.abs(patch(smoke)[0]-patch(still)[0])>7&&patch(light)[0]>230);
assert(patch(light)[0]>patch(light)[1]&&patch(light)[1]>patch(light)[2]);
assert.deepEqual(draw(plate,[{...item,z:base.z-548}]),still);
scene.dispose();
console.log({winds,tube:b.map(Math.round),drone:c.map(Math.round),eyes:'matched',motion:'stable',range:'471 visible, 548 clipped'});
// Feed a synthetic frame cadence to the GL command stream. The driver
// script additionally checks that particles are uploaded once for both eyes.
const events={uploads:0,lenses:[],eyes:[],pixelSize:[]};
let count=0;
const gl=new Proxy({
 TEXTURE0:33984,DYNAMIC_DRAW:35048,MAX_TEXTURE_SIZE:3379,
 getParameter:()=>1024,getShaderParameter:()=>true,getProgramParameter:()=>true,
 getUniformLocation:(p,n)=>n,getAttribLocation:()=>0,
 createProgram:()=>++count,createShader:()=>++count,createBuffer:()=>++count,createTexture:()=>++count,
 viewport(x,y,w,h){events.eyes.push([x,w,h])},
 uniform1f(n,q){if(n==='eyeOffset')events.lenses.push(q)},
 uniform4f(n,x,y){if(n==='channel')events.pixelSize.push([x,y])},
 bufferData(target,data,usage){if(usage===this.DYNAMIC_DRAW)events.uploads++}
},{get:(g,k)=>k in g?g[k]:()=>{}});
const display={width:1920,height:1080,clientWidth:1920,clientHeight:1080,getContext:()=>gl};
const gpu=DronRender.create(display,{});
assert(gpu.gl);
const camera={...base,vr:true,frameDT:1/60,pitch:0};
gpu.draw(camera,[item]);
assert.equal(events.uploads,1);
assert.deepEqual(events.lenses,[-.032,.032]);
assert.deepEqual(events.eyes.map(v=>v[0]),[0,display.width/2]);
for(const [x,y] of events.pixelSize){
 assert.equal(x,2/display.width);
 assert.equal(y,1/display.height)
}
const full=display.width;
function step(dt,n){for(let i=0;i<n;i++)gpu.draw({...camera,frameDT:dt});return display.width}
assert.equal(step(.15,75),full,'pauses are not poor frame pacing');
assert.equal(step(1/45,96),full);
assert.equal(step(1/26,12),full,'occasional frame drops are ignored');
assert.equal(step(.15,1),full);
const lower=step(1/26,33);
assert(lower<full);
const minimum=step(1/27,224);
assert(minimum<lower&&minimum>=.6*full-2);
assert.equal(step(1/60,64),minimum,'hysteresis avoids frame-by-frame resizing');
assert(step(1/60,32)>minimum);
assert.equal(step(1/60,800),full);
gpu.dispose();
console.log({full,lower,minimum,restored:display.width,oneParticleUploadForTwoEyes:true});
