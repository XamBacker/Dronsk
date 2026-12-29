'use strict';
// Exercise the production WebGL submission path, without requiring a GPU.
const assert=require('node:assert/strict'),fs=require('node:fs');
const p=require('./world-env.cjs');
require('./Source/Sky');require('./DronWorld');
eval(fs.readFileSync('DronRender.js','utf8').replace('G.DronRender={create','G.DronRender={geometry,solids,view,webgl,palette,create'));
const R=DronRender,{cells}=R.geometry(p,true);
function fixture(withArrays){
 let bound=null,program=null,last=null;
 const attr={},buffers=new Set(),arrays=new Set();
 const ext=withArrays?{
  createVertexArrayOES(){const a={};arrays.add(a);return a},
  bindVertexArrayOES(a){last=a},
  deleteVertexArrayOES(a){assert(arrays.delete(a))}
 }:null;
 const stats={bytes:0,pointers:0,draws:0};
 const gl=new Proxy({
  ARRAY_BUFFER:1,ELEMENT_ARRAY_BUFFER:2,UNSIGNED_SHORT:3,MAX_TEXTURE_SIZE:4,
  getExtension:()=>ext,getParameter:()=>1024,getShaderParameter:()=>true,getProgramParameter:()=>true,
  getUniformLocation:(p,n)=>n,getAttribLocation:(p,n)=>(p[n]=n),
  createProgram:()=>({}),createShader:()=>({}),createTexture:()=>({}),
  createBuffer(){const b={};buffers.add(b);return b},
  deleteBuffer(b){assert(buffers.delete(b))},
  useProgram(p){program=p},
  bindBuffer(target,b){bound=b;if(target===2)(last||attr).index=b},
  bufferData(target,data){bound.data=data.slice();stats.bytes+=data.byteLength},
  vertexAttribPointer(n,size,type,norm,stride){if(stride===20){stats.pointers++;(last||attr).buffer=bound}},
  drawArrays(type,first,count){if(program.relief){assert.equal((last||attr).buffer.data.length,count*5);stats.draws++}},
  drawElements(type,n,k,offset){
   assert(program.relief);assert.equal(offset,0);assert.equal(k,3);
   const v=last||attr;
   assert.equal(v.index.data.length,n);assert(v.buffer.data.length<n*5);
   stats.draws++
  }
 },{get:(g,k)=>k in g?g[k]:()=>{}});
 return {gl,stats,buffers,arrays}
}
const cam={x:450,y:12,z:470,yaw:0,pitch:-.12,roll:.08,fov:1.28,hour:15};
const v=R.view(cam,1.1);v.off=0;
const a=R.palette(15,0,[]);Object.assign(a,{vr:1,time:31,grain:0,clouds:[]});
const jobs=cells.map(o=>({o,b:[1,0,0,0,1,0,0,0,1],x:0,y:0,z:0,hot:0}));
const baseline=cells.reduce((sum,o)=>sum+o.n*4,0);
for(const vao of [true,false]){
 const f=fixture(vao),engine=R.webgl(f.gl,cells,p);
 const bytes=f.stats.bytes;
 const list=R.solids(cells,v,[],null,true);
 for(const q of jobs)q.b=list[0].b;
 engine.begin(1800,900,v,a);
 engine.eye(0,900,900,v,a,jobs);
 let shared=0;
 for(const o of cells)if(o.index){
  const indices=o.index.data,bits=o.buffer.data;shared+=indices.length-bits.length/5;
  for(let n=0;n<indices.length;n++){
   const j=indices[n]*5;
   for(let c=0;c<5;c++)assert.equal(bits[j+c],o.rgba[n*5+c],'packed vertex changed');
  }
 }
 const first=f.stats.pointers;
 engine.eye(900,900,900,v,a,jobs);
 assert.equal(f.stats.pointers,vao?first:2*first);
 assert.equal(f.stats.draws,cells.length*2);
 assert(f.stats.bytes-bytes<baseline*.84);
 console.log({vao,baseline,bytes:f.stats.bytes-bytes,shared,secondEyePointers:f.stats.pointers-first});
 engine.dispose();assert.equal(f.buffers.size+f.arrays.size,0)
}
// Compare the new boxes with the same prior sphere visibility checks.
const {max,min,abs}=Math,NEAR=.12,flat=[1,0,0,0,1,0,0,0,1];
const sphere=eval('('+R.solids.toString().replace('b===flat&&outside(o,dx,dy,dz)','false')+')');
let old=0,current=0,draws=0,oldDraws=0;
for(let i=0;i<32;i++){
 const v=R.view({...cam,yaw:i*.63,pitch:(i%4-2)*.34,roll:i*.029,y:4+i*2},i%2?1.1:2.2);
 const before=sphere(cells,v,[],null,true),after=R.solids(cells,v,[],null,true);
 old+=before.reduce((n,q)=>n+q.o.n/15,0);current+=after.reduce((n,q)=>n+q.o.n/15,0);
 oldDraws+=before.length;draws+=after.length
}
assert(current<old&&draws<oldDraws);
console.log({old,current,oldDraws,draws});
global.Android={};global.DronWorld={build(){return {floor:()=>0}}};
require('./DrinDron');
global.devicePixelRatio=3;
for(const vr of [true,false]){
 const {gl}=fixture(false);
 const display={width:2400,height:1080,clientWidth:800,clientHeight:360,getContext:()=>gl};
 const gpu=R.create(display,{});
 function frames(n,dt){for(let i=0;i<n;i++)gpu.draw({...cam,vr,frameDT:dt});return display.width}
 const full=2400,start=frames(1,1/60);
 console.log({vr,start,h:display.height,full});
 assert(start<full&&start>(vr?1666:1920));
 assert.equal(frames(1,.15),start);
 assert.equal(frames(16,1/24),start);assert(frames(1,1/24)<start);
 assert.equal(frames(840,1/60),full);assert.equal(display.height,1080);
 // A smaller viewport must still produce a high-resolution WebGL replay.
 global.devicePixelRatio=1;
 display.clientWidth=vr?1200:960;display.clientHeight=vr?600:540;
 gpu.draw({...cam,vr,cleanReplay:true,frameDT:1/30});
 assert.equal(display.width,vr?2400:1600);
 assert.equal(display.height,vr?1200:900);
 assert.equal(frames(1,1/60),display.clientWidth,'resume normal adaptive rendering');
 global.devicePixelRatio=3;gpu.dispose()
}
