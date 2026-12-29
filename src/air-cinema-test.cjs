'use strict';
// Regression checks for the workshop aircraft and the two imported Vitok flyovers.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
require('./DronAir.js');
const geo=require('./geo.json'),fleet={},ctx={window:{}};
vm.runInNewContext(fs.readFileSync('Original/skyshow.js','utf8').replace('G.SkyShow={','G.airframe=airframe;G.SkyShow={'),ctx);
for(const name of ['interceptor','aircraft','delta','cruise']){
 const bin=Buffer.from(geo[name],'base64'),mesh=fleet[name]=new Float32Array(bin.length/9*6);
 const factor=name==='cruise'?2000:3600;
 const source=['delta','cruise'].includes(name)?new Float32Array(ctx.window.airframe(name==='delta').buffer):null;
 if(source)assert.equal(source.length*9,bin.length*4);
 for(let i=0,k=0;i<bin.length;i+=9,k+=6)for(let j=0;j<3;j++){
  const raw=bin.readInt16LE(i+j*2);
  if(source)assert(raw===Math.round(source[i/9*4+j]*factor),'Vitok mesh position changed');
  mesh[k+j]=raw/factor*(j===1?1:-1);mesh[k+j+3]=bin[i+j+6]
 }
}
const camera={x:390,y:201,z:510,yaw:0,pitch:-.87,fov:.37,hour:15,optic:0};
const origin={x:400,y:5,z:322},aa=[{...origin,type:'AA',active:true}];
const city={size:900},world={floor:()=>3};
let frames=0;
function cinema(fps,tag,speed,scale,parts,land=world){
 const sounds=[],air=DronAir.create(city,land,fleet,{play(k){sounds.push(k)}},{cinema:true});
 const target={x:390,y:101,z:440,mesh:fleet[tag],speed,scale,yaw:Math.PI*.56,tag};
 const from={...origin},dt=1/fps;
 assert(!air.intercept(from,target,0,camera));assert(air.intercept(from,target,2,camera));assert(!air.intercept(from,target,2,camera));
 from.x=4000;target.z=-9999;
 let originX,prevX,previousSpeed,landed,drift,still=0,scene;
 for(let i=1;i<=16*fps;i++){
  const fx=[];scene=[];frames++;
  air.step(dt,aa,scene,fx,camera);
  assert(!air.flyby&&!scene.some(o=>o.mesh===fleet.aircraft||o.mesh===fleet.cruise||o.mesh===fleet.delta));
  const missile=scene.find(o=>o.mesh===fleet.interceptor);
  for(const item of scene){
   assert([item.x,item.y,item.z,item.scale].every(Number.isFinite));
   assert(item.scale>0)
  }
  if(i<2*fps){
   assert(missile&&missile.x<=401&&!air.focus);continue
  }
  assert(!missile);
  const q=air.focus;
  if(i===2*fps){
   assert(q&&Math.abs(q.z-440)<6);
   const shards=scene.filter(o=>o.tilt!=null&&!o.life);
   assert.equal(shards.length,parts);
   assert(shards.reduce((a,b)=>a+b.mesh.length,0)>fleet[tag].length,'seam caps missing');
   assert(scene.some(o=>o.plume==='fire'));
   assert.deepEqual(sounds,['rocket','blast']);
   prevX=originX=q.x;previousSpeed=q.vx;continue
  }
  if(!q)continue;
  if(q.ground!=null){
   if(!landed){
    landed=q.t;
    assert.deepEqual(sounds,['rocket','blast','blast']);
    assert(scene.some(o=>o.plume==='fire'))
   }else assert.equal(q.x,prevX);
   still++
  }else{
   assert(q.x>prevX&&q.vx<previousSpeed);
   assert(q.pitch<0&&q.roll<0);
   previousSpeed=q.vx;
   if(i===4*fps){
    drift=q.x-originX;
    assert(drift>1.75*speed&&drift<2*speed);
    assert(scene.filter(o=>o.plume==='smoke').length>24)
   }
  }
  prevX=q.x
 }
 assert(landed>2&&still/fps>=1.35&&!air.focus);
 assert.equal(scene.length,0);assert.equal(sounds.length,3);
 return {landed,drift}
}
const samples=[['aircraft',54,1.26,10],['delta',32,.59,7],['cruise',43,.42,8]];
for(const opts of samples){
 const results=[24,30,60,72,90,120].map(fps=>cinema(fps,...opts));
 for(const r of results){
  assert(Math.abs(r.drift-results[0].drift)<1e-6);
  assert(Math.abs(r.landed-results[0].landed)<.05)
 }
}
assert(cinema(60,...samples[0],{...world,hit:(x,y)=>y<=37}).landed<4);
const ambient=DronAir.create(city,world,fleet);
assert(!ambient.intercept(origin,{mesh:fleet.aircraft},2,camera));
const tags=new Set();
for(let i=0;i<60*155;i++){
 const scene=[];
 ambient.step(1/60,aa,scene,[],camera);
 assert(!scene.some(o=>o.mesh===fleet.aircraft));
 if(ambient.flyby)tags.add(ambient.flyby.tag)
}
assert.deepEqual(tags,new Set(['cruise','delta']));
console.log({frames,ambient:[...tags],geometry:'Vitok OK',jet:'cinema only',collision:'terrain, roof',fps:'24–120'});
// Confirm every visible blade vertex was tagged as a pusher in Vitok, and
// that the fixed mesh no longer contains folded-in copies of those blades.
const original=ctx.window.airframe(true);
const fixed=[],prop=[];
for(let i=0;i<original.length/16;i++){
 const dst=original[i*16+15]===255?prop:fixed;
 dst.push(...fleet.delta.subarray(i*6,(i+1)*6))
}
assert.equal(prop.length/18,76);
const hz=[24,30,60,72,90,120],scene=[],previous=[],cached=new Set();
let checks=0;
for(const fps of hz){
 const air=DronAir.create(city,world,fleet);
 const dt=1/fps;
 let frames=0,last;
 previous.length=0;
 for(let i=0;i<80*fps;i++){
  scene.length=0;
  air.step(dt,aa,scene,[],camera);
  if(air.flyby?.tag!=='delta'){
   if(!frames)continue;
   const stopped=[];air.replay(stopped,0);
   assert.equal(stopped.length,0,'intact mesh after interception');
   assert(!scene.some(q=>cached.has(q.mesh)));
   break
  }
  frames++;
  const [body,blades]=scene;
  assert.equal(body.mesh.length,fixed.length);
  assert.equal(blades.mesh.length,prop.length);
  cached.add(body.mesh);cached.add(blades.mesh);
  if(frames===1){
   assert.deepEqual([...body.mesh],fixed);
   assert.deepEqual([...blades.mesh],prop)
  }
  for(const key of ['x','y','z','yaw','pitch','scale'])assert.equal(blades[key],body[key]);
  const offset=blades.roll-body.roll;
  if(frames>1)assert(Math.abs(offset-last+32*dt)<1e-8);
  last=offset;
  if(frames>fps&&frames%5===0){
   const replay=[];air.replay(replay,-1);
   const oneSecondAgo=previous[frames%fps];
   assert.equal(replay.length,2);
   assert.equal(replay[1].mesh,blades.mesh);
   for(const key of ['x','y','z','yaw','roll'])assert(Math.abs(replay[1][key]-oneSecondAgo[key])<1e-7);
   checks++
  }
  previous[frames%fps]=blades
 }
 assert(frames>fps*10)
}
assert.equal(cached.size,2);
console.log('Pusher propeller: 2 shared meshes, 76 rotating faces, synchronized 24–120 Hz replays:',checks);
