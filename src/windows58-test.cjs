'use strict';
// Use real building openings and collision geometry, including rotated blocks.
const assert=require('node:assert/strict');
const p=require('./world-env.cjs');
for(const f of ['Source/Rules','Source/Sky','DronWorld','DronFires','DronRender'])require('./'+f);
const world=DronWorld.build(p,{tri(){},quad(){},box(){},original(){}});
const fires=DronFires.create(p,world);
const key=(q,n=0)=>[q.x+n*(q.nx||0),q.y,q.z+n*(q.nz||0)].map(v=>v.toFixed(5)).join(',');
const panes=new Set(world.windows.map(q=>key(q)));
const muzzles=new Set(world.windows.map(q=>key(q,.18)));
const burning=new Set(fires.rooms.map(q=>key(q,.18)));
const kinds=new Set(fires.rooms.map(q=>q.kind));
assert(fires.rooms.length>=39&&kinds.size>=15);
assert.deepEqual(kinds,new Set(world.windows.map(q=>q.kind)));
assert.equal(fires.sites.length,8,'ordinary play has the original ruins');
for(const q of fires.rooms){
 assert(panes.has(key(q)));
 assert(q.w>0&&q.h>0&&Math.abs(Math.hypot(q.nx,q.nz)-1)<1e-6);
 const hit=n=>world.hit(q.x+n*q.nx,q.y,q.z+n*q.nz);
 assert(hit(-.18)&&!hit(.17)&&!hit(.7)&&!hit(1.42),q.kind+' must face clear space');
 const v={x:q.x+6*q.nx,y:q.y,z:q.z+6*q.nz,F:[-q.nx,0,-q.nz],R:[q.nz,0,-q.nx],
          U:[0,1,0],hx:1,hy:.6,xr:1.415,yr:1.17};
 for(const lite of [true,false]){
  const a={points:[],clouds:[],time:1,day:.5,dark:.5};
  const normal={points:[],clouds:[],time:1,day:.5,dark:.5};
  fires.append(v,normal,undefined,lite,false);
  fires.append(v,a,undefined,lite,true);
  assert.equal(fires.sites.length,24);
  const onPane=b=>Math.abs(b.x)+Math.abs(b.d-5.79)<.00001;
  assert(!normal.clouds.some(onPane),'window fire outside assault');
  assert(a.clouds.some(b=>onPane(b)&&b.t===.65&&Math.abs(b.y)<.00001),'halo off pane');
  assert(a.clouds.some(b=>onPane(b)&&b.t>=.86&&b.y>0),'flame missing');
  assert(a.clouds.some(b=>b.t<.24&&b.d<6&&b.y>0),'smoke missing');
  assert(a.points.length<=4)
 }
}
const camera={x:450,y:35,z:450},seen=new Set();
let high=0,sparks=0,peak=0;
const rand=Math.random;
Math.random=()=>{throw Error('ambient effect changed simulation RNG')};
try{
 const sample=fires.tracers(camera,8.35);
 assert(sample.length>0);
 for(let i=0;i<600;i++){
  const out=fires.tracers(camera,i/30);
  peak=Math.max(peak,out.length);
  for(const q of out){
   assert(q.windowShot&&q.scale>0&&q.alpha>0&&q.alpha<=1);
   assert([q.x,q.y,q.z].every(Number.isFinite));
   if(q.plume==='motor'){
    assert([q.dx,q.dy,q.dz].every(Number.isFinite));
    if(q.ricochet)sparks++;
    else if(q.y>45)high++
   }else if(q.scale===1.31){
    assert(muzzles.has(key(q))&&!burning.has(key(q)),'muzzle is not on a free opening');
    seen.add(key(q))
   }
  }
 }
 assert(high>0&&sparks>0&&seen.size>40);
 assert.deepEqual(fires.tracers(camera,8.35),sample,'time seeking displaced bursts')
}finally{Math.random=rand}
// Verify assault gating and a shared single particle generation for both eyes.
let frames=0,pixels;const fireModes=[];
global.DronWorld={build(){return {floor:()=>0}}};
global.DronFires={create(){return {append(v,a,w,lite,full){fireModes.push(full)},tracers(){
 frames++;
 return [{x:2,y:24,z:0,dx:-5,dy:1,dz:0,plume:'motor',scale:.27,alpha:1,windowShot:true}]
}}}};
const context={
 createImageData(w,h){return {width:w,height:h,data:new Uint8ClampedArray(w*h*4)}},
 putImageData(img){pixels=Buffer.from(img.data)}
};
const canvas={width:428,height:232,getContext(){return context}};
const scene=DronRender.create(canvas,{}, {software:true,adaptive:false});
const items=Object.freeze([]);
function draw(assault,vr=false){
 scene.draw({x:0,y:24,z:32,hour:3,fov:1.02,time:1,optic:0,assault,vr},items,[]);
 return pixels
}
const base=draw(false);
assert.equal(frames,0);
assert(!draw(true).equals(base),'no visible tracer');
draw(true,true);
assert.equal(frames,2,'stereo rendered shots twice');
assert(draw(false).equals(base),'tracers leaked out of assault');
assert.deepEqual(fireModes,[false,true,true,false]);
console.log(JSON.stringify({panes:world.windows.length,kinds:kinds.size,rooms:fires.rooms.length,origins:seen.size,high,sparks,peak}));
