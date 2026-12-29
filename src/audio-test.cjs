'use strict';
// Deterministic 24 kHz test sink for the game's Web Audio graph. It can
// also print a mono WAV for captured frames. No browser shim is shipped
// inside the game and no recording device or host mixer is involved.
const assert=require('node:assert/strict'),fs=require('node:fs');
const rate=24000;
function install({limiter=true}={}){
 let now=0,frames=[],sources=new Set(),buffers=[],instances=[],maxVoices=0;
 let peak=0,l2=0,r2=0;
 class Param{
  constructor(v){this.value=v;this.pending=[];this.k=1;this.goal=v}
  setTargetAtTime(v,t,lag){
   assert(Number.isFinite(v)&&Number.isFinite(t)&&lag>0);
   this.pending.push({v,t:Math.round(t*rate),k:Math.exp(-1/(rate*lag))});
  }
  tick(){
   while(this.pending.length&&this.pending[0].t<=now){
    const q=this.pending.shift();this.goal=q.v;this.k=q.k
   }
   if(this.k!==1)this.value=this.goal+(this.value-this.goal)*this.k;
   return this.value
  }
 }
 class Node{
  connect(target){this.target=target;return target}
  disconnect(){this.target=null}
 }
 class Source extends Node{
  constructor(){super();this.playbackRate=new Param(1);this.end=Infinity}
  start(t=0,offset=0){
   this.time=Math.max(now,t*rate);this.at=offset*rate;
   assert(this.at>=0&&this.at<this.buffer.data.length);
   sources.add(this)
  }
  stop(t=0){this.end=Math.max(now,t*rate)}
 }
 class MockAudio{
  constructor(){
   this.destination=new Node();this.state='running';instances.push(this);
   if(!limiter)this.createWaveShaper=undefined
  }
  get currentTime(){return now/rate}
  createGain(){const g=new Node();g.gain=new Param(1);return g}
  createWaveShaper(){return this.limiter=new Node()}
  createStereoPanner(){const g=new Node();g.pan=new Param(0);return g}
  createBufferSource(){return new Source()}
  createBuffer(ch,n,sr){
   assert.equal(sr,rate);assert.equal(ch,1);
   const v={data:new Float32Array(n),getChannelData(){return this.data}};
   buffers.push(v);return v
  }
 }
 globalThis.AudioContext=MockAudio;
 function step(count){
  const outputs=new Map(),curve=instances[0]?.limiter?.curve;
  assert(instances.length&&(!limiter||curve),'Enable sound before recording');
  function limit(x){
   if(!limiter)return x;
   const f=(Math.min(1,Math.max(-1,x))+1)*.5*(curve.length-1),k=Math.min(curve.length-2,Math.floor(f));
   return curve[k]+(f-k)*(curve[k+1]-curve[k])
  }
  for(const s of sources){
   const amp=s.target,p=amp.target.pan?amp.target:null,out=p?p.target:amp.target;
   assert.equal(out.target.target,limiter?instances[0].limiter:instances[0].destination);
   if(!outputs.has(out))outputs.set(out,{left:0,right:0});
   s.mix=outputs.get(out);s.pan=p?.pan
  }
  maxVoices=Math.max(maxVoices,sources.size);
  for(let i=0;i<count;i++,now++){
   for(const s of sources){
    if(now<s.time)continue;
    const d=s.buffer.data;
    if(s.at>=d.length&&s.loop)s.at%=d.length;
    if(now>=s.end||s.at>=d.length){sources.delete(s);s.onended?.();continue}
    const k=Math.floor(s.at),p=s.at-k,y=d[k]+p*((d[k+1]??(s.loop?d[0]:0))-d[k]);
    const v=y*s.target.gain.tick();s.at+=s.playbackRate.tick();
    if(s.pan){
     const u=(1+s.pan.tick())*Math.PI*.25;
     s.mix.left+=v*Math.cos(u);s.mix.right+=v*Math.sin(u)
    }else{s.mix.left+=v;s.mix.right+=v}
   }
   let left=0,right=0;
   for(const [out,b] of outputs){
    if(!out.target)continue;const gain=out.gain.tick()*out.target.gain.value;
    left+=b.left*gain;right+=b.right*gain;b.left=b.right=0
   }
   const l=limit(left),r=limit(right);
   peak=Math.max(peak,Math.abs(l),Math.abs(r));l2+=l*l;r2+=r*r;
   frames.push(.5*(l+r))
  }
 }
 function reset(){frames=[];peak=l2=r2=maxVoices=0}
 function info(){
  return {samples:frames.length,maxVoices,peak,left:Math.sqrt(l2/frames.length),right:Math.sqrt(r2/frames.length)}
 }
 function wav(path){
  const n=frames.length,w=Buffer.alloc(44+2*n);
  assert(n>0&&peak>.01&&peak<.96,'Empty or distorted mix');
  w.write('RIFF');w.writeUInt32LE(w.length-8,4);w.write('WAVEfmt ',8);
  w.writeUInt32LE(16,16);w.writeUInt16LE(1,20);w.writeUInt16LE(1,22);
  w.writeUInt32LE(rate,24);w.writeUInt32LE(rate*2,28);w.writeUInt16LE(2,32);
  w.writeUInt16LE(16,34);w.write('data',36);w.writeUInt32LE(2*n,40);
  for(let i=0;i<n;i++)w.writeInt16LE(Math.round(32767*frames[i]*Math.min(1,i/880,(n-1-i)/3430)),44+2*i);
  fs.writeFileSync(path,w);console.log('Audio',info())
 }
 return {info,step,wav,reset,sources,buffers,instances}
}
module.exports={install};
if(require.main===module){
 const tap=install();require('./DronAudio');
 const audio=DronAudio.create(),zero={x:0,y:0,z:0,yaw:0};
 audio.start(false);assert(!tap.instances.length);
 const start=performance.now();audio.start();
 const synthesis=performance.now()-start;
 assert.equal(tap.buffers.length,28);
 const bytes=tap.buffers.reduce((sum,b)=>sum+b.data.byteLength,0);
 assert(bytes<3e6);
 for(const b of tap.buffers){
  let peak=0,sum=0;
  for(const s of b.data){peak=Math.max(peak,Math.abs(s));sum+=s*s}
  assert(peak<.98&&sum/b.data.length>.001);
 }
 const clip=(tag,x)=>{
  tap.reset();audio.play(tag,{x,y:0,z:0},zero);tap.step(24000);
  return tap.info()
 };
 const right=clip('btr',18),left=clip('btr',-18),far=clip('btr',-350);
 assert(right.right>3*right.left&&left.left>3*left.right&&far.left<.5*left.left);
 const r={cam:zero,pack:{weapon:2,frame:0},t:2,traffic:{cars:[{x:0,y:10,z:52,kind:8},{kind:5,x:12,y:0,z:-5}]},air:{flyby:{x:50,y:42,z:9,tag:'delta'}}};
 tap.reset();
 for(let i=0;i<330;i++){
  const flying=i>=120;r.t=i/60;r.pack.frame=+(i>205);
  audio.update(flying?'flight':'ride',61,.56,.94,null,r);
  if(i===2){audio.play('scatter');assert([...tap.sources].some(s=>s.buffer.data.length===.54*rate))}
  if(i%7===4)audio.play('btr',{x:3,z:-2},zero);
  if(i%5===1)audio.play('shot');
  if(i===15){audio.play('tank');audio.play('blast');audio.play('rocket')}
  if(i===62)audio.play('umpk',-.7);
  tap.step(400)
 }
 const mix=tap.info();assert(mix.maxVoices<=24&&mix.peak>.45&&mix.peak<=.475);
 // Stereo RMS and peak of this deterministic sequence before final trim (0.27).
 const reference={peak:.94998682,left:.33282601,right:.37815893};
 for(const ch of Object.keys(reference))assert(Math.abs(mix[ch]/reference[ch]-.5)<.0001,'trim: '+ch);
 assert(mix.left>.05&&mix.right>.05);
 if(process.argv[2])tap.wav(process.argv[2]);
 audio.setVolume(0);tap.step(4500);tap.reset();tap.step(500);assert(tap.info().peak<.001);
 audio.stop();tap.step(2400);assert.equal(tap.sources.size,0);
 audio.start();audio.setVolume(.8);r.pilot={show:{when:6}};r.t=6.85;
 audio.update('flight',61,0,0,null,r);
 const rush=[...tap.sources].find(q=>q.buffer.data.length===Math.round(2.2*rate));
 assert(rush&&Math.abs(rush.at-1.4*rate)<.01);
 audio.stop();tap.step(2400);assert.equal(tap.sources.size,0);
 assert.equal(tap.instances.length,1);assert.equal(tap.buffers.length,28);
 // On older WebViews a fixed output gain replaces the shaper.
 const bare=install({limiter:false}),fallback=DronAudio.create();
 fallback.start();fallback.play('ping');bare.step(8000);
 const sample=bare.buffers.find(b=>b.data.length===Math.round(.32*rate)).data;
 const peak=Math.max(...sample.map((s,i)=>Math.abs(s)*.76*(1-Math.exp(-(i+1)/(.022*rate)))*.48));
 assert(Math.abs(bare.info().peak/peak-.5)<.0001,'trim without limiter');
 fallback.stop();bare.step(2400);assert.equal(bare.sources.size,0);
 console.log({buffers:tap.buffers.length,bytes,synthesis,stereo:'OK',mix,muted:'OK',resume:'OK',trim:'-6.02 dB',fallback:'OK'})
}
