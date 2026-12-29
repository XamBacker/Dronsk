'use strict';
// Regression tests for both rendering paths and the flight/replay bridge.
const fs=require('node:fs'),assert=require('node:assert/strict');
require('./Source/Sky');require('./DronShock');require('./DronAir');
eval(fs.readFileSync('DronRender.js','utf8').replace('G.DronRender={create','G.DronRender={palette,billboards,view,create'));
eval(fs.readFileSync('DronFleet.js','utf8')
 .replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
const world={floor:()=>0,roof:()=>0,hit:()=>false};
global.DronWorld={build:()=>world};
const fleet=DronFleet.create(require('./geo.json')),bridge=DronFleet.flightBridge(world,{play(){}},fleet);
const R=DronRender,shock=bridge.fx;
const length=v=>Math.hypot(v.x,v.y,v.z);
const close=(a,b)=>assert(Math.abs(a-b)<.00001,`${a} vs ${b}`);
// A blast on the left must move and roll the aircraft to the right for
// every heading. Changing yaw after the wave cannot reverse the roll.
let passes=0;
for(const yaw of [0,.5,Math.PI,4.7])for(const side of [-1,1]){
 const rx=Math.cos(yaw),rz=Math.sin(yaw);
 const c={x:400-side*28*rx,y:0,z:400-side*28*rz,age:shock.cue-.01,ring:true};
 const m={show:{},cloud:c,pos:{x:400,y:18,z:400},yaw:Math.PI-yaw};
 shock.advance(m,10,.01);
 const k=c.kick;assert(k);assert.equal(k.sign,side);
 assert(side*(k.x*rx+k.z*rz)>0);
 const mid=k.at+shock.tumble*.5;
 assert(side*shock.gust(c,mid,false).yaw>.1);
 assert(side*shock.roll(c,mid,true)>0&&Math.abs(shock.roll(c,mid,true))<.1);
 let last=0;
 for(let j=1;j<100;j++){
  const t=k.at+shock.tumble*j/100;
  const angle=side*shock.roll(c,t,false);
  assert(angle>=last);last=angle
 }
 assert(last>6.27);assert(!shock.gust(c,k.at+shock.tumble,false));
 for(const fps of [30,60,90]){
  let x=0,y=0,z=0;
  for(let n=0;n<fps*2;n++){
   c.age=k.at+n/fps;
   const q=shock.drift(c,1/fps);
   if(q){x+=q.x;y+=q.y;z+=q.z}
  }
  close(x,k.x);close(y,0);close(z,k.z)
 }
 passes++
}
// Verify the actual first-person exposure and the separately recorded
// model. A VR recording still contains a full roll for outside viewers.
for(const vr of [true,false]){
 const home={x:450,y:17,z:510};
 const r={cam:{...home,yaw:0,vr},home,pack:{load:0},cruise:65,hits:0,t:5,total:5,traffic:{cars:[]},wrecks:[]};
 bridge.begin(r);
 r.pilot.show={};r.pilot.cloud={x:420,y:0,z:510,age:shock.cue-.01,ring:true};
 let maximum=0;
 for(let i=0;i<80;i++){
  r.t+=1/60;r.total+=1/60;
  assert(!bridge.step(r,1/60,()=>{},false));
  maximum=Math.max(maximum,r.cam.roll);
 }
 assert(vr?maximum<.11&&maximum>.04:maximum>6.25);
 assert(r.cam.x>home.x+8);
 bridge.crash(r,{...r.cam,type:'Static'},true);
 const turns=r.clip.frames.map(q=>q.drone.roll);
 assert(Math.min(...turns)<-6.25&&Math.max(...turns)===0);
}
const night=R.palette(1,0),day=R.palette(13,0);
assert(night.black>0&&night.top[2]<10&&night.horizon[2]<25);
assert.equal(day.black,0);
for(const mode of [1,2,3])assert.equal(R.palette(1,mode).black,0);
const p={x:300,y:68,z:300},cam={x:300,y:68,z:455,yaw:0,hour:1,time:42,frameDT:1/60};
const f={yaw:1.55,tag:'delta',scale:.59},wing=[],missile=[];
R.airTrail(wing,p,f,cam,.052);
R.airTrail(missile,p,{yaw:1.55,tag:'cruise',scale:.42},cam);
assert.equal(wing.length,28);assert(wing.every(t=>t.plume==='vortex'));
for(let s=0;s<28;s+=14){
 const start=wing[s],end=wing[s+13];
 assert(start.alpha>end.alpha&&start.scale<end.scale);
 for(let i=s+1;i<s+14;i++)for(const k of ['x','y','z'])close(wing[i][k],wing[i-1][k]+wing[i-1]['d'+k])
}
const trail=missile.find(t=>t.plume==='motor');
close(length({x:trail.x-p.x,y:trail.y-p.y,z:trail.z-p.z}),11.43*.42);
assert(trail.dx<0&&Math.abs(trail.dy)<.0001);
const both=[...wing,...missile],view=R.view(cam,1.8);
const strips=R.billboards(both,view);
assert.equal(strips.length,both.length);
for(const s of strips)if(s.t>2.5)close(Math.hypot(s.nx,s.ny),1);
assert(R.billboards(both,view,true).length>both.length);
const again=[];R.airTrail(again,p,f,null,.052);assert.deepEqual(again,wing);
// The effect has one cached source, identical crops on left and right.
// Both its offset and intensity freeze with the scene, without RNG calls.
let uploads=0;const calls=[];
global.OffscreenCanvas=class {getContext(){return {fillRect(){uploads++}}}};
const context={save(){},restore(){},setTransform(){},drawImage(...args){calls.push(args)},createPattern(){}};
const eye={...cam,grain:.015,vr:true};
R.sensorNoise(context,1600,800,eye,false);
R.sensorNoise(context,1600,800,{...eye,cleanReplay:true},true);
assert.equal(calls.length,0);
R.sensorNoise(context,1600,800,eye,true);
const first=uploads;assert(first>0);assert.equal(calls.length,2);
assert.deepEqual(calls[0].slice(0,5),calls[1].slice(0,5));
assert.equal(calls[0][5],0);assert.equal(calls[1][5],800);
R.sensorNoise(context,1600,800,eye,true);assert.deepEqual(calls[0],calls[2]);
R.sensorNoise(context,1600,800,{...eye,time:43},true);
assert.notDeepEqual(calls[2],calls[4]);assert.equal(uploads,first);
// Verify the actual WebGL attribute request, resolution budget and
// interleaved transparent vertices. Stereo shares one ribbon upload.
let attrs,particles;
const gl=new Proxy({
 TEXTURE0:33984,DYNAMIC_DRAW:35048,MAX_TEXTURE_SIZE:3379,
 getParameter:()=>1024,getShaderParameter:()=>true,getProgramParameter:()=>true,
 getContextAttributes:()=>attrs,getUniformLocation:(p,n)=>n,getAttribLocation:()=>0,
 createProgram:()=>({}),createShader:()=>({}),createBuffer:()=>({}),createTexture:()=>({}),
 bufferData(t,arr,k){if(k===this.DYNAMIC_DRAW)particles=arr}
},{get:(g,k)=>k in g?g[k]:()=>{}});
global.Android={};global.devicePixelRatio=3;
const screen={width:896,height:414,clientWidth:896,clientHeight:414,getContext(tag,a){attrs=a;return gl}};
const gpu=R.create(screen,{});
gpu.draw(cam,both);
assert(attrs.antialias);assert(screen.width*screen.height<1700000);
assert.equal(particles.length,both.length*42);assert(particles.every(Number.isFinite));
const start=screen.width;
for(let i=0;i<20;i++)gpu.draw({...cam,frameDT:1/24},both);
assert(screen.width<start);gpu.dispose();
console.log({passes,ribbons:strips.length,tracking:uploads,msaa:attrs.antialias,adaptive:[start,screen.width]});
