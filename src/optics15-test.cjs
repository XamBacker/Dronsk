'use strict';
// Composited sensor colours in both eyes, including the two original particle programs.
const fs=require('node:fs'),assert=require('node:assert/strict');
require('./Source/Sky');require('./DronRender');require('./DronShock');require('./DronVolley');
eval(fs.readFileSync('DronFleet.js','utf8')
 .replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8'))
 .replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')())
 .replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
global.DronWorld={build(){return {floor:()=>0}}};
const width=320,height=136;
const cam={x:390,y:8,z:503,roll:0,yaw:0,pitch:0,fov:1.04,hour:1,time:31,grain:0};
const spot={x:390,y:8,z:445,ground:6,seed:42,span:80};
const blast={...spot,age:.14},shock={cloud:spot,t:.24};
const fx=['fire','glow','dust','smoke','exhaust','trail'].map((plume,i)=>({...spot,x:370+i*8,plume,scale:6,alpha:1}));
let pixels;
const scene=DronRender.create({width,height,getContext(){return {
 createImageData(w,h){return {width:w,height:h,data:new Uint8ClampedArray(w*h*4)}},
 putImageData(u){pixels=u.data}
}}},{},{software:true,adaptive:false});
DronFleet.flightBridge(scene.world,{play(){}},{});const image=(params,optic,items)=>{scene.draw({...cam,...params,optic},items);return Buffer.from(pixels)};
// Capture is taken from the scene before compositing sensor grain on the HUD.
for(const optic of [0,1,2,3]){
 const noisy=image({grain:1},optic,fx),clear=image({grain:0,cleanReplay:true},optic,fx);
 assert(noisy.equals(clear),'noise baked into replay');
}
let checks=0;
for(const vr of [true,false]){
 for(const [extra,items] of [[{blast},[]],[{shock},[]],[{},fx],[{blast,shock,cinema:true},fx]]){
  const params={vr,...extra};
  const green=image(params,1,items),violet=image(params,3,items),thermal=image(params,2,items),plain=image(params,0,items);
  const empty=image({vr,cinema:params.cinema},3,[]);
  for(let eye=0;eye<=(+vr);eye++){
   let changed=0,hot=0,R=0,G=0,B=0,I=0;
   const cols=vr?width/2:width;
   for(let j=0;j<height;j++)for(let i=eye*cols;i<(eye+1)*cols;i++){
    const p=(j*width+i)*4;
    R+=violet[p];G+=violet[p+1];B+=violet[p+2];I+=green[p+1];
    assert(green[p+1]>=green[p+2]&&green[p+1]>=green[p],'orange pixels in green NV');
    assert(thermal[p]===thermal[p+1]&&thermal[p+1]===thermal[p+2],'non-grey thermal particle');
    if(Math.abs(empty[p+1]-violet[p+1])>12)changed++;
    if(plain[p]>plain[p+2]+45)hot++
   }
   assert(Math.abs(B/I-1)<.18&&R>G*1.08&&B>G*1.2,'drone lost NV exposure or violet tint');
   assert(changed>=16&&hot>=16,'effect disappeared from camera');checks++
  }
 }
}
scene.dispose();
const programs=[];
let active;
const gl=new Proxy({
 TEXTURE0:33984,DYNAMIC_DRAW:35048,MAX_TEXTURE_SIZE:3379,
 getParameter:()=>1024,getShaderParameter:()=>true,getProgramParameter:()=>true,
 getUniformLocation:(p,n)=>n,getAttribLocation:()=>0,
 createProgram(){const p={src:[],draw:[]};programs.push(p);return p},
 createShader:()=>({}),createBuffer:()=>({}),createTexture:()=>({}),
 shaderSource(shader,s){shader.s=s},attachShader(p,shader){p.src.push(shader.s)},
 useProgram(p){active=p},
 uniform1f(n,q){active[n]=q},uniform4f(n,...v){active[n]=v},
 drawArrays(){active.draw.push([active.optic,active.channel,active.waterTime])}
},{get:(g,k)=>k in g?g[k]:()=>{}});
const display={width,height,clientWidth:width,clientHeight:height,getContext:()=>gl};
const gpu=DronRender.create(display,{},{adaptive:false});
for(const optic of [0,1,2,3])gpu.draw({...cam,vr:true,blast,shock,optic},fx);
const effects=programs.filter(p=>p.src[1].includes('effectMain()'));
assert.equal(effects.length,2);
for(const {draw,src} of effects){
 assert(src[1].includes('cameraFilm(gl_FragColor.rgb,1.)'));
 assert.deepEqual(draw.map(v=>v[0]),[0,0,1,1,2,2,3,3]);
 for(const [,channel,time] of draw){assert.deepEqual(channel,[2/width,1/height,0,1]);assert.equal(time,cam.time)}
}
if(process.argv.includes('--export-glsl'))fs.writeFileSync('optics15/shaders.json',JSON.stringify(programs.map(p=>p.src)));
gpu.dispose();
// Both eyes use the same noise tile at the same offset. Day and thermal
// use only signal noise. Replay skips the overlay at any signal strength.
const tiles=[],shifts=[],alphas=[],rects=[];
global.OffscreenCanvas=class {getContext(){return {
 createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:({data})=>tiles.push(data)
}}};
const overlay={save(){},restore(){},createPattern(){return {}},translate(x){assert.equal(x,width/2)},
 setTransform(a,b,c,d,x,y){shifts.push([x,y])},fillRect(...r){rects.push(r);alphas.push(this.globalAlpha)}};
for(const optic of [0,1,2,3])DronRender.sensorNoise(overlay,width,height,{optic,grain:.95,cleanReplay:true});
assert.equal(tiles.length,0);
for(const optic of [0,1,3])for(const time of [1,1.1]){
 DronRender.sensorNoise(overlay,width,height,{vr:true,optic,grain:.08,time});
 assert.deepEqual(rects.at(-2),rects.at(-1));
 assert.equal(overlay.globalCompositeOperation,'destination-over');
 if(time>1)assert.notDeepEqual(shifts.at(-1),shifts.at(-2))
}
assert.equal(rects.length,12);assert.equal(tiles.length,3);
assert(alphas[4]>alphas[0]*5&&alphas[8]===alphas[4]);
for(const data of tiles){
 const bins=new Set();
 for(let i=3;i<data.length;i+=4)bins.add(data[i]);
 assert(bins.size>132)
}
const colors=[];
const grad=()=>({addColorStop(o,c){colors.push(c)}});
global.OffscreenCanvas=class {getContext(){return {createRadialGradient:grad,fillRect(){}}}};
const context=new Proxy({createLinearGradient:grad,createRadialGradient:grad,stroke(){colors.push(this.strokeStyle)}},{get:(g,k)=>k in g?g[k]:()=>{}});
for(const weapon of [0,1,2]){
 const r={cam:{...cam,optic:1,vr:true},pack:{weapon},gun:{img:{},ax:.119,ay:.158}};
 const audio={play(){}};
 DronVolley.reset(r);DronVolley.push(r,audio);DronVolley.tick(r,.02,audio,()=>{});
 for(const eye of [-.5,.5])DronVolley.draw(context,r,480,396,1,eye)
}
assert(colors.length>60);
for(const c of colors){
 const [r,g,b]=c.startsWith('#')?c.substring(1,7).match(/../g).map(h=>parseInt(h,16)):c.slice(5).split(',').map(Number);
 assert(g>r&&g>b,'warm colour in goggle overlay '+c);
}
console.log({checks,particlePrograms:effects.length,goggleColours:colors.length})
