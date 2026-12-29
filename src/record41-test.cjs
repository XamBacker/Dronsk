'use strict';
const {createCanvas,Image}=require(process.env.D?process.env.D+'/@napi-rs/canvas':'@napi-rs/canvas');
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync('DrinDron.js','utf8');
function page(width,height,vr,deviceMemory=8,phone=false,tiny=false){
 let list=[],store=[],jpegs=[];
 const indexedDB={ open(){
  const db={transaction:()=>({objectStore:()=>({
   getAll(){const q={};queueMicrotask(()=>{q.result=[];q.onsuccess()});return q},
   delete(id){},put(c){store.push(c)}
  })})};
  const q={result:db};queueMicrotask(()=>q.onsuccess());return q
 }};
 const env={document:{createElement(){
  const c=tiny?{getContext:()=>({drawImage(){}})}:createCanvas(8,8);
  c.toBlob=(fn,type,q)=>{
   list.push([c.width,c.height,type,q]);if(tiny)return fn(1);
   const img=c.toBuffer('image/jpeg',Math.round(q*100));
   jpegs.push(img);fn(img)
  };return c
 }},navigator:{userAgent:phone?'iPhone':'Desktop',deviceMemory},indexedDB};
 vm.runInNewContext(script,env);
 const r={cam:{vr,hour:8},mode:'flight',t:1,total:0,traffic:{cars:[]}};
 const scene=tiny?{width,height}:createCanvas(width,height);
 if(!tiny){
  const g=scene.getContext('2d');
  g.fillStyle='red';g.fillRect(0,0,width,height);
  if(vr){g.fillStyle='blue';g.fillRect(width/2,0,width/2,height)}
 }
 return {r,scene,list,store,jpegs,d:env.DrinDron}
}
async function run(){
 for(const [w,h,vr,mobile,mem,expected] of [
  [2560,1440,false,false,8,[1920,1080]],[2240,1260,false,true,8,[1600,900]],[1920,1080,false,true,4,[1280,720]],
  [2400,1200,true,true,8,[1200,1200]],[1132,517,false,true,4,[1132,517]],[390,844,false,true,6,[390,844]]
 ]){
  const {r,d,scene,list,jpegs}=page(w,h,vr,mem,mobile);d.hit(r,'hilux','test');
  r.result={};r.playback={age:.11};r.elapsed=2;
  d.frame(r,scene,null);d.flush();
  assert.deepEqual(list[0].slice(0,2),expected);assert.equal(list[0][2],'image/jpeg');assert.equal(list[0][3],.92);
  const img=new Image();await new Promise((ok,err)=>{img.onload=ok;img.onerror=err;img.src=jpegs[0]});
  assert.deepEqual([img.width,img.height],expected);
  const g=createCanvas(8,8).getContext('2d');g.drawImage(img,0,0,8,8);
  const [red,green,blue]=g.getImageData(6,4,1,1).data;assert(red>245&&blue<5);
  console.log(w,h,vr?'VR':'flat',mobile?'phone':'desktop',mem,'→',img.width,img.height)
 }
 for(const [m,mem,fps,imax] of [[false,8,20,250],[true,8,15,200],[true,4,12,166]]){
  for(const hz of [30,60,90,120]){
   for(const kind of ['hit','ride','cinema']){
    const {r,scene,list,d,store}=page(2560,1440,false,mem,m,true);
    if(kind==='hit'){d.hit(r,'test');r.elapsed=0;r.result={};r.playback={age:-1};r.clip={total:7}}
    if(kind==='ride'){d.intercept(r);r.elapsed=0}
    if(kind==='cinema')r.cinema={duration:16,key:'art',t:0,result:{hit:true}};
    const duration=kind==='cinema'?16:kind==='ride'?1:7;
    for(let i=0;i<duration*hz;i++){
     if(r.playback)r.playback.age=i/hz-1;
     if(r.cinema)r.cinema.t=i/hz;
     r.elapsed=r.total=i/hz;
     d.frame(r,scene,null);
    }
    d.flush();await new Promise(done=>setImmediate(done));
    assert(store.length===1);const [shot]=store;assert(shot.frames.length<=imax);
    assert(Math.abs(shot.frames.at(-1).t-duration)<.17);
    if(kind!=='cinema')assert.equal(shot.frames.length,fps*duration);
    if(hz===60)console.log(m,mem,hz,kind,shot.frames.length,shot.frames.at(-1).t.toFixed(2));
   }
  }
 }
}
run().catch(err=>{console.error(err);process.exitCode=1});
