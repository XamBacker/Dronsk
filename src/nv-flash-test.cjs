'use strict';
// Exercise the renderer against the production explosion systems. No phone
// required. The CPU check reads pixels, the GL check records actual draws.
const assert=require('node:assert/strict'),fs=require('node:fs');
require('./Source/Sky');require('./DronVolley');require('./DronShock');require('./DronPursuit');require('./DronAir');
let bare=false;
eval(fs.readFileSync('DronRender.js','utf8').replace('G.DronRender={create','G.DronRender={film,tubeFlash,create')
 .replace('a.veil=tubeFlash(', 'a.veil=!bare&&tubeFlash('));
eval(fs.readFileSync('DronFleet.js','utf8')
 .replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
const world={floor:()=>0,roof:()=>0,hit:()=>false};
global.DronWorld={build:()=>world};
const width=304,height=160,aspect=width/height;
const camera={x:390,y:8,z:503,roll:0,yaw:0,pitch:0,fov:1.04,hour:1,time:31,optic:1,grain:0};
const origin={x:390,y:8,z:462,ground:0,seed:42,span:80,dx:0,dz:0};
const blast={...origin,age:.037},shock={cloud:origin,t:.044};
const flash=(fields={},scene=world)=>DronRender.tubeFlash({...camera,blast,...fields},aspect/(fields.vr?2:1),scene);
const base=flash();
assert(base.power>.60&&base.power<.84);
assert.equal(base.power,flash({optic:3}).power);
assert(flash({vr:true}).power<base.power);
for(const fields of [{optic:0},{optic:2},{yaw:Math.PI},
 {yaw:1.32},{pitch:.75},{pitch:-.78},{blast:null},{blast:{...blast,age:-.01}},
 {blast:{...blast,age:.34}},{blast:null,shock:{...shock,t:-.03}}])assert.equal(flash(fields),null);
// Even a blocked impact that still produces a visible flash overloads NV.
assert(flash({deflected:true})&&flash({cinema:true}));
assert(flash({vr:true,blast:{...blast,x:408,y:26}}),'uncropped VR corner must be exposed');
const edge={...blast,x:423};
assert(flash({blast:edge})&&!flash({blast:edge,vr:true}));
assert(!flash({blast:edge,roll:Math.PI*.5}));
assert.equal(flash({yaw:Math.PI*.55}),null);
assert(flash({blast:{...blast,age:.25}}).power<.08);
assert.equal(flash({blast:{...blast,age:.48},yaw:0}),null);
assert(flash({blast:{...blast,age:.48}})===null);
assert(flash({blast:{...blast,age:.65,secondary:true}}));
assert.equal(flash({blast:{...blast,age:.16},replayRate:.32}),null);
assert(flash({blast:null,shock}));
assert(!flash({blast:null,shock:{...shock,t:.5}}));
assert(!flash({blast:null,shock:{cloud:{salvo:[{...origin,age:-1,size:1/6}]}}}));
assert(flash({blast:null,shock:{cloud:{salvo:[{...origin,age:.033,size:1/6}]}}}));
const wall={...world,hit:(x,y,z)=>z>471&&z<476};
assert.equal(flash({},wall),null);assert.equal(flash({blast:null,shock},wall),null);
const pool=DronFleet.create(require('./geo.json')),audio={play(){}};
DronFleet.flightBridge(world,audio,pool);
const run={cam:{...camera},total:2,falls:[]};
DronPursuit.down(run,{...origin,phase:0},world,audio,()=>.9);
DronPursuit.draw([],run,pool);
assert(!flash(run.cam));
DronPursuit.down(run,{...origin},world,audio,()=>.4);
run.total+=.035;DronPursuit.draw([],run,pool);
assert(flash(run.cam));run.total+=.4;DronPursuit.draw([],run,pool);assert(!flash(run.cam));
let pixels;
const scene=DronRender.create({width,height,getContext(){return {
 createImageData(w,h){return {width:w,height:h,data:new Uint8ClampedArray(w*h*4)}},
 putImageData(u){pixels=u.data}
}}},{},{software:true,adaptive:false});
const image=(params,skip=false)=>{
 bare=skip;
 try{scene.draw({...camera,...params});return Buffer.from(pixels)}
 finally{bare=false}
};
for(const optic of [0,1,2,3])for(const vr of [true,false]){
 const test={optic,vr,blast},frame=image(test),without=image(test,true);
 const changed=optic===1||optic===3;
 assert.equal(!frame.equals(without),changed);
 const eye=vr?width/2:width,channel=optic===3?2:1;
 let first=0;
 for(let e=0;e<=+vr;e++){
  let brighter=0;
  for(let j=0;j<height;j++)for(let i=0;i<eye;i++){
   const k=(j*width+e*eye+i)*4+channel;
   if(frame[k]>without[k]+4)brighter++
  }
  if(changed)assert(brighter>eye*height*.3);
  if(e)assert(Math.abs(brighter-first)<eye*height*.03);
  first=brighter
 }
 assert(image({...test,yaw:Math.PI}).equals(image({...test,yaw:Math.PI},true)));
 assert(image({...test,blast:{...blast,age:.43}}).equals(image({...test,blast:{...blast,age:.43}},true)))
}
image({optic:1,blast,time:40});
const delayed=image({optic:1,time:40.43});
const recovered=image({optic:1,time:40.9});
assert(!delayed.equals(image({optic:1,time:40.43},true)));
assert(recovered.equals(image({optic:1,time:40.9},true)));
scene.dispose();
const draws=[];let active;
const gl=new Proxy({
 TEXTURE0:33984,DYNAMIC_DRAW:35048,MAX_TEXTURE_SIZE:3379,
 getParameter:()=>1024,getShaderParameter:()=>true,getProgramParameter:()=>true,
 getUniformLocation:(p,n)=>n,getAttribLocation:()=>0,
 createProgram:()=>({}),createShader:()=>({}),createBuffer:()=>({}),createTexture:()=>({}),
 useProgram(p){active=p},
 uniform1f(n,q){active[n]=q},uniform4f(n,...v){active[n]=v},
 drawArrays(){if(active.pulse)draws.push([...active.pulse,active.rose])}
},{get:(g,k)=>k in g?g[k]:()=>{}});
const display={width,height,clientWidth:width,clientHeight:height,getContext:()=>gl};
const gpu=DronRender.create(display,{},{adaptive:false});
const cam={...camera,vr:true};
gpu.draw(cam,[{...origin,plume:'fire',scale:4,alpha:1}],[{...origin,power:4}]);
gpu.draw({...cam,blast,optic:2});
gpu.draw({...cam,blast,yaw:Math.PI});
assert(!draws.length);
let airBursts=0;
const air=DronAir.create({size:900},world,pool,{play(tag){if(tag==='blast')airBursts++}},{cinema:true});
assert(air.intercept({...origin,x:326},{...origin,yaw:0,scale:.76,speed:30,mesh:pool.aircraft},.8,cam));
for(let j=0;j<200;j++){
 const items=[],lights=[];air.step(1/40,null,items,lights,cam);
 if(lights.length)gpu.draw(cam,items,lights)
}
assert(airBursts>=2&&draws.length>=4,'air interception or wreck did not trigger overload');
assert.equal(draws.length%2,0);
for(let i=0;i<draws.length;i+=2)assert.deepEqual(draws[i],draws[i+1]);
draws.length=0;
gpu.draw({...cam,blast});gpu.draw({...cam,shock,optic:3});
assert.equal(draws.length,4);assert.deepEqual(draws[0],draws[1]);assert.deepEqual(draws[2],draws[3]);
assert.equal(draws[0][4],0);assert.equal(draws[2][4],1);
draws.length=0;
// Real moving muzzle light and independently visible tracer.
for(const kind of [5,7]){
 for(const flare of [.025,.09,.43]){
  const lights=[],items=[];
  pool.draw(items,{kind,x:390,y:6,z:465,yaw:0,pan:0,flare},38,3,lights);
  const effect=(args={},scene=world)=>DronRender.tubeFlash({...cam,...args},aspect/2,scene,lights);
  assert.equal(!!effect(),flare<.12,'missing NPC flash '+kind+' '+flare);
  if(flare===.09&&kind===5)assert(lights[0]?.tracer&&!lights[0].power);
  assert(!effect({yaw:Math.PI})&&!effect({optic:2})&&!effect({optic:0})&&!effect({},wall));
  gpu.draw(cam,items,lights);
  assert.equal(draws.length,flare<.12?2:0);draws.length=0
 }
}
const lights=Array.from({length:6},()=>({...origin,power:4}));
lights.push({...origin,power:1,nvAge:.029,reach:112,gain:.81});
assert(DronRender.tubeFlash(cam,aspect/2,world,lights),'light budget culled visible explosion');
lights[6].nvAge=.35;assert(!DronRender.tubeFlash(cam,aspect/2,world,lights));
gpu.dispose();
// RGB pass and software path use the same phosphor response. The primary
// channel of the drone camera is now dimmer than the original.
const tone=(l,m)=>DronRender.film(l,l,l,m,0,0,1);
function oldGain(l){
 const raw=3.57+1.44*Math.sqrt(255*l)+.63*l,t=Math.min(1,Math.max(0,(raw-56.1)/211.65));
 const gain=raw*(.60+.412*t*t*(3-2*t))*1.155,x=Math.max(0,gain-221.85);
 return gain-.66*x*x/(33.15+x)
}
for(const l of [4,8,12,16,24,40]){
 const g=tone(l,1),v=tone(l,3),blue=v>>>16&255;
 assert(blue<oldGain(l)*.88&&blue>oldGain(l)*.81);
 assert(blue>(v&255)&&(v&255)>(v>>>8&255));
 assert((v>>>8&255)>.61*blue);
}
// Same luminance, different hues. Only the drone retains the colour signal.
const warm=[24,16,8],cool=[15,16,24.8];
const channel=(rgb,s)=>(DronRender.film(...rgb,3,0)>>>s)&255;
assert.equal(DronRender.film(...warm,1,0),DronRender.film(...cool,1,0));
assert(channel(warm,0)>channel(cool,0)+12&&channel(warm,16)+22<channel(cool,16));
const old=l=>(3.57+23*Math.sqrt(l)+.63*l)*1.155;
assert((tone(49,1)>>>8&255)-(tone(25,1)>>>8&255)>1.2*(old(49)-old(25)));
// Check the wash drawn after the weapon and before HUD. Stamp once
// for a whole spread, including the tail after the muzzle has faded.
const wash=(r,eye)=>{
 const gradients=[],fills=[],g=new Proxy({
  createRadialGradient(...a){gradients.push(a);return{addColorStop(){}}},
  createLinearGradient(){return{addColorStop(){}}},
  fillRect(x,y,w,h){if(w===480&&h===440)fills.push(this.globalAlpha)}
 },{get:(g,k)=>k in g?g[k]:()=>{}});
 DronVolley.draw(g,r,480,440,1,eye);
 assert(fills.length<=1);
 return fills[0]||0
};
for(const weapon of [0,1,2]){
 const r={cam:{...cam},gun:{ax:.119,ay:.158,img:{}},pack:{weapon}};
 DronVolley.reset(r);DronVolley.push(r,audio);
 assert(wash(r,-.5)>0);
 const dt=.080;r.shot-=dt;DronVolley.tick(r,dt,audio,()=>{});
 assert(r.shot<=0&&r.traces.length);
 const p=wash(r,-.5);
 assert(p>0&&p<.39);assert.equal(p,wash(r,.5));
 r.cam.yaw=Math.PI;assert.equal(wash(r,.5),0);
 r.cam.yaw=0;r.cam.optic=0;assert.equal(wash(r,.5),0);
 r.cam.optic=1;r.cam.vr=false;assert(wash(r,0)>p);
 r.traces=[];assert(wash(r,0)>0);
 r.salvo=null;DronVolley.tick(r,.36,audio,()=>{});assert.equal(wash(r,0),0)
}
console.log('NV flash OK. Both eyes, colour, contrast, muzzle, pellets, tracers, air, impact, visibility and decay.');
