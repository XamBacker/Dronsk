'use strict';
// Exercise the same gun sprite, simulation, stereo drawing and audio sink as the game.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {createCanvas:create}=require(process.env.D?process.env.D+'/@napi-rs/canvas':'@napi-rs/canvas');
const tap=require('./audio-test.cjs').install();
for(const f of ['Source/Sky','Source/Stage','DronVolley','DronAudio'])require('./'+f);
const game=fs.readFileSync('DronGame.js','utf8');
const mesh=require('./AK.cjs'),wire=mesh('pkp');
assert.notEqual(wire,mesh());
assert(fs.readFileSync('Dronsk.html','utf8').includes(wire));
const lens=data=>Buffer.from(data,'base64').subarray(-17*27);
assert.deepEqual(lens(wire),lens(mesh()));
// The green tin runs across the receiver, with just the narrow end visible in profile.
const points=VitokStage.create({pkp:wire},create).models.pkp.v;
const tin=points.filter(([x,y,z])=>y<-.26&&z>-.25&&z<.048);
const extent=i=>Math.max(...tin.map(p=>p[i]))-Math.min(...tin.map(p=>p[i]));
assert(tin.length>100&&extent(0)>2*extent(2)&&extent(1)>extent(2));
assert(!points.some(([x,y,z])=>z>.8&&y<-.15),'assault model must have no bipod');
const paint=new Function('create','weaponData',game.slice(game.indexOf('function paintGun('),
 game.indexOf('function smoke('))+';return paintGun')(create,key=>{assert.equal(key,'pkp');return wire});
const gun=paint(3),v=DronVolley;
assert(gun.bolt&&gun.magazine&&gun.bolt.x>gun.ax);
const cam={x:0,y:0,z:0,pitch:0,yaw:0,fov:1.04,optic:0,hour:13,vr:true};
const empty=weapon=>{const r={pack:{weapon},gun,cam,cool:4};v.reset(r);return r};
global.document={createElement:()=>create(1,1)};
const cv=create(640,640),g=cv.getContext('2d'),lines=[];
const stroke=g.stroke.bind(g);
g.stroke=function(){lines.push(this.lineWidth);stroke()};
function thickness(weapon){
 const r=empty(weapon);
 v.push(r,{play(){}});r.shot=0;r.vapour.length=0;
 r.traces[0].t=.067;
 lines.length=0;v.draw(g,r,640,640,1,.5);assert.equal(lines.length,2);
 return lines.slice()
}
const ak=thickness(0),belt=thickness(3);
for(const i of [0,1])assert(Math.abs(ak[i]*1.5-belt[i])<.00001);
// Check the projected side-on case against the identical frame without it.
for(const [w,h,eye,optic] of [[960,540,0,0],[480,540,-.5,1],[480,540,.5,1]]){
 const r=empty(3),c=create(w,h).getContext('2d'),t=.04;
 r.cam={...cam,vr:!!eye,optic};r.ready=1;
 const frame=()=>{c.clearRect(0,0,w,h);v.draw(c,r,w,h,1,eye);return c.getImageData(0,0,w,h).data};
 const scales=[],layer=optic?'shaded':'img';
 const draw=c.drawImage.bind(c);
 c.drawImage=(img,...args)=>{
  if(img===gun[layer]||img===gun.magazine[layer]){
   const tr=c.getTransform(),span=img===gun[layer]?gun.extent:gun.magazine.span;
   scales.push(Math.hypot(tr.a,tr.b)*args[2]/(span*Math.min(w*.96,h)))
  }
  draw(img,...args)
 };
 const base=frame();
 assert.equal(scales.length,2);
 assert(scales.every(x=>Math.abs(x-1.30)<.00001),'PKP and box share the same 1.3x transform');
 r.cases.push({t,phase:-t*20,spin:20,yaw:0,pitch:0,vx:-1.03,lift:.63,fall:.32});
 const active=frame();
 let lo=w,hi=-1;
 for(let j=0;j<w*h;j++)if(base[4*j]!==active[4*j]||base[4*j+1]!==active[4*j+1]){
  lo=Math.min(lo,j%w);hi=Math.max(hi,j%w)
 }
 const later=.18;
 Object.assign(r.cases[0],{t:later,phase:-later*20});
 const next=frame();
 let far=0;
 for(let j=0;j<w*h;j++)if(base[4*j]!==next[4*j]||base[4*j+1]!==next[4*j+1])far=Math.max(far,j%w);
 assert(far>0&&far<lo&&far<w/2,'case should be moving left across the pickup');
 const extent=(hi-lo+1)/Math.min(.96*w,h);
 assert(extent>.049&&extent<.061,'case silhouette in one eye: '+extent);
}
let seed=17;Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
for(const close of [false,true])for(const hz of [30,60,90]){
 const r=empty(3),q={x:0,y:0,z:close?-9:-44};r.incoming=q;
 let age=0,hits=0;
 const bullets=[],shots=[],cases=[];
 const sink={play(tag,pan){
  assert(!['load','unclip','insert','latch'].includes(tag),'no reload sounds for PKP');
  if(tag==='brass')assert(pan<0,'impact should be on the left');
  if(tag==='pkp')assert(r.cases.at(-1).vx<0);
  if(tag==='pkp'){shots.push(age);bullets.push(r.traces.at(-1))}
  if(tag==='brass')cases.push(age)
 }};
 v.push(r,sink);assert.equal(r.salvo.interval,.056);
 for(let i=0;i<4*hz;i++){
  const dt=1/hz;age+=dt;r.shot-=dt;r.lag-=dt;
  v.tick(r,dt,sink,enemy=>{
   assert.equal(enemy,q);hits++;r.incoming=null;v.between(r)
  });
  assert(!r.loading&&v.loadingPose(r).drop===0,'no PKP reload even between attacks');
  if(i===5||i===11){
   const before=JSON.stringify([r.cases,r.traces,r.vapour,cases,shots]);
   for(const eye of [-.5,.5])v.draw(g,r,640,640,1,eye);
   assert.equal(JSON.stringify([r.cases,r.traces,r.vapour,cases,shots]),before)
  }
 }
 assert.equal(hits,1);assert.equal(shots.length,close?16:9);
 assert.equal(cases.length,shots.length);assert(!r.cases.length&&!r.salvo&&!r.loading);
 assert(Math.abs(shots.at(-1)-(shots.length-1)*.056)<1/hz+.0001);
 assert(cases.every((t,j)=>t-shots[j]>.28&&t-shots[j]<.43));
 assert(bullets.every(b=>b.belt&&Math.hypot(b.yaw,b.pitch)<=.071+1e-10));
 assert.equal(Math.hypot(bullets[0].yaw,bullets[0].pitch),0);
 // A burst is a continuous line. Individual rounds no longer have to
 // populate all four quadrants of the original spray.
 let prev=null;
 for(let j=1;j<bullets.length;j++){
  const x=bullets[j].yaw-bullets[j-1].yaw,y=bullets[j].pitch-bullets[j-1].pitch;
  const step=Math.hypot(x,y)/.071;
  assert(step>.12&&step<.17,'neighbouring traces must stay close and distinct');
  if(prev)assert(prev.x*x+prev.y*y>0,'no abrupt turn');
  prev={x,y}
 }
 assert(bullets.some(b=>Math.hypot(b.yaw,b.pitch)>.05),'drift must still travel across the cone');
}
// The last vapour wisp outlives the original .59 s trail, then expires.
// Reserve only the regular inter-burst lag after an encounter.
{
 const r=empty(3),sink={play(){}};
 v.push(r,sink);v.between(r);
 const step=()=>{r.shot-=.01;r.lag-=.01;v.tick(r,.01,sink,()=>{})};
 while(r.salvo)step();
 assert(!r.loading&&!r.spent&&r.lag===.19);
 v.push(r,sink);assert(!r.salvo);
 for(let i=0;i<20;i++)step();
 v.push(r,sink);assert(r.salvo&&r.spent===1);
 while(r.salvo)step();
 for(let i=0;i<65;i++)step();
 assert(r.vapour.length>0);
 for(let i=0;i<25;i++)step();
 assert(!r.vapour.length);
 r.injuryFlash=.64;v.between(r);assert(!r.loading&&!r.spent)
}
const audio=DronAudio.create();audio.start();
const r=empty(3);audio.update('ride',28,0,0,null,r);
v.push(r,audio);
for(let f=0;f<90;f++){
 r.shot-=1/60;v.tick(r,1/60,audio,()=>{});tap.step(400)
}
const mix=tap.info();assert(mix.peak>.02&&mix.peak<.96&&mix.maxVoices<=24);
if(process.env.PKP_WAV)tap.wav(process.env.PKP_WAV);
tap.reset();v.fallCases([{t:.30,fall:.32,phase:0}],.04,audio);tap.step(6600);
assert(tap.info().left>tap.info().right&&tap.info().peak>.005);
audio.stop();
console.log('PKP lens, 9/16 rounds, tracer width, continuous spray, 1.3x body and box, no reload, smoke, left ejection and impacts',mix)
