/* Exercise actual indexed city draws, including the fallback used on older WebViews.
   The GL fixture records the bytes and dispatches submitted, not device FPS. */
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const p=require('./world-env.cjs');
require('./Source/Sky');require('./DronWorld');
eval(fs.readFileSync('DronRender.js','utf8').replace('G.DronRender={create','G.DronRender={geometry,solids,view,webgl,palette,object,create'));
const R=DronRender,{cells}=R.geometry(p,true);
// Use the very same map and camera framing for the comparison, so new
// buildings, roads and vegetation can be added without invalidating the test.
const {min,max,abs}=Math,NEAR=.12,flat=[1,0,0,0,1,0,0,0,1];
const prior=eval('('+R.solids.toString().replace('gpu&&b===flat&&!v.cinema','false')+')');
const cam={x:450,z:470,y:10,hour:15,fov:1.28};
const a=R.palette(15,0,[]);Object.assign(a,{vr:1,time:31,grain:0,clouds:[]});
function check(useArrays){
 const buffers=new Set(),arrays=new Set(),plain={};let vao=plain,program,bound,vertexBuffer,uploaded=0;
 let frameJobs,submitted=new Set(),draws=0,commands=0,actors=0;
 const ext={
  createVertexArrayOES(){const a={};arrays.add(a);return a},
  bindVertexArrayOES(a){vao=a||plain},deleteVertexArrayOES(a){assert(arrays.delete(a))}
 };
 const multi={
  multiDrawElementsWEBGL(mode,counts,ci,type,offsets,oi,size){
   assert(program.relief&&type===3&&size>0);
   commands++;draws+=size;
   for(let j=0;j<size;j++){
    const key=vao.index.cells.get(offsets[oi+j]);
    assert(key&&frameJobs.has(key)&&!submitted.has(key));
    assert.equal(counts[ci+j],key.n/5);
    assert(vao.vertices===key.page.buffer,'incorrect page vertices');submitted.add(key)
   }
  }
 };
 const gl=new Proxy({
  ARRAY_BUFFER:1,ELEMENT_ARRAY_BUFFER:2,UNSIGNED_SHORT:3,MAX_TEXTURE_SIZE:4,
  getExtension:id=>id==='WEBGL_multi_draw'?multi:useArrays?ext:null,
  getParameter:()=>1024,getShaderParameter:()=>true,getProgramParameter:()=>true,
  getUniformLocation:(p,n)=>n,getAttribLocation:(p,n)=>(p[n]=n),
  createProgram:()=>({}),createShader:()=>({}),createTexture:()=>({}),
  createBuffer(){const b={};buffers.add(b);return b},
  deleteBuffer(b){assert(buffers.delete(b))},
  useProgram(p){program=p},
  bindBuffer(target,b){bound=b;if(target===2)vao.index=b;else vertexBuffer=b},
  bufferData(target,data){bound.data=data.slice();uploaded+=data.byteLength},
  vertexAttribPointer(n,size,type,norm,stride){if(stride===20)vao.vertices=vertexBuffer},
  drawArrays(type,first,count){if(program.relief){assert.equal(count,3);actors++}},
  drawElements(){assert.fail('static draw bypassed batching')}
 },{get:(g,k)=>k in g?g[k]:()=>{}});
 const engine=R.webgl(gl,cells,p);
 // Decode every triangle once. Positions, colour, material and local height
 // must all be bit-for-bit identical to the original geometry.
 for(const o of cells){
  const indices=o.page.index,vertices=o.page.buffer.data;
  (indices.cells??=new Map()).set(o.byteOffset,o);
  for(let i=0;i<o.n;i+=5){
   const u=indices.data[(o.byteOffset>>1)+i/5]*5;
   for(let k=0;k<5;k++)if(o.rgba[i+k]!==vertices[u+k])assert.fail('page changed vertex')
  }
 }
 const mesh=new Float32Array([0,0,0,0,0,0,1,1,0,10,10,10,0,1,0,20,20,20]);
 const obj=R.object(mesh);let triangles=0,before=0,bytes;
 for(let i=0;i<32;i++){
  const v=R.view({...cam,yaw:i*.63,pitch:(i%4-2)*.34,roll:i*.029,y:4+i*2},i%2?1.1:2.2);
  const items=[{mesh,x:v.x+v.F[0]*12,y:v.y+v.F[1]*12,z:v.z+v.F[2]*12}];
  const jobs=R.solids(cells,v,items,()=>obj,true);
  for(const job of prior(cells,v,[],null,true))before+=job.o.n/15;
  frameJobs=new Set(jobs.filter(j=>j.o!==obj).map(j=>j.o));
  for(const o of frameJobs)triangles+=o.n/15;
  engine.begin(2400,1080,v,a);
  for(const x of [0,1200]){
   submitted.clear();v.off=x?.032:-.032;
   engine.eye(x,1200,1080,v,a,jobs);
   assert.equal(submitted.size,frameJobs.size);
   if(bytes!==undefined)assert.equal(uploaded,bytes,'second eye or camera turn re-uploaded geometry');
   bytes=uploaded
  }
 }
 assert.equal(actors,64);assert(commands*5<draws);assert(triangles<before*.96);
 console.log({useArrays,eyes:64,before,triangles,unbatched:draws,commands,uploaded});
 engine.dispose();assert.equal(buffers.size+arrays.size,0);
 assert(cells.every(o=>!o.page))
}
check(true);check(false)
