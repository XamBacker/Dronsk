'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {createCanvas}=require(process.env.D?process.env.D+'/@napi-rs/canvas':'@napi-rs/canvas');
const p=require('./world-env.cjs');
require('./MapMargins');require('./DronMap');
global.document={createElement:()=>createCanvas(8,8)};
global.devicePixelRatio=1;
const canvas=createCanvas(2,2);
let area={width:820,height:380,left:0,top:0},place=null;
canvas.style={};canvas.getBoundingClientRect=()=>area;
function tap(clientX,clientY){
 place=null;
 const e={clientX,clientY,pointerId:1,type:'pointerup'};
 canvas.onpointerdown(e);canvas.onpointerup(e);return place
}
for(const sat of [false,true]){
 const data=[{type:'AA',x:20,z:50,active:false,destroyedAt:[310,257]}];
 const m=DronMap.show(canvas,p,{full:true,sat},data,null,(x,y)=>place=[x,y]);
 for(const [width,height,left=0,top=0]of [[640,320],[820,380],[360,780],[1024,1024],[2400,1080],
  [820-288,380,288],[360,780-242,0,64]]){
  area={width,height,left,top};m.resize();
  assert.equal(canvas.height,height);assert.equal(canvas.width,width);
  for(const [x,y] of [[.5,.5],[.01,.01],[.99,.99],[.348,.817]]){
   const q=tap(left+width/2+(x-.5)*Math.min(width,height),top+height/2+(y-.5)*Math.min(width,height));
   assert(q&&Math.abs(q[0]-x*900)<.01&&Math.abs(q[1]-y*900)<.01)
  }
  if(width!==height)assert.equal(tap(left+4,top+4),null);
  if(width===820&&process.argv.includes('--preview'))fs.writeFileSync('testmap-'+Number(sat)+'.png',canvas.toBuffer('image/png'));
  const r=canvas.getContext('2d').getImageData(0,0,width,height).data;
  for(let i=3;i<r.length;i+=4012)assert.equal(r[i],255,'transparent area');
  m.zoom(1.75);assert.deepEqual(tap(left+width/2,top+height/2),[450,450]);m.center();
 }
}
console.log('Full atlas: two layers, five aspect ratios, native orientation, offset rails, 70 position checks and outer bounds OK.');
