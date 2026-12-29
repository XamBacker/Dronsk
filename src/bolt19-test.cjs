'use strict';
// Render the real workshop and the same two-layer sprite as the pickup.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {createCanvas:create}=require(process.env.D?process.env.D+'/@napi-rs/canvas':'@napi-rs/canvas');
require('./Source/Sky');require('./Source/Stage');require('./DronVolley');
function weaponData(id){return require('./'+{ak:'AK',shotgun:'MP153',saiga:'Saiga'}[id]+'.cjs')()}
const game=fs.readFileSync('DronGame.js','utf8');
const use=new Function('create','weaponData',game.slice(game.indexOf('function paintGun('),game.indexOf('function smoke('))+';return paintGun');
const paint=use(create,weaponData);
global.document={createElement:()=>create(1,1)};
let seed=2417;Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
const sheet=create(1500,1120),g=sheet.getContext('2d');
const label=(v,x,y,sz=23,color='#edd9be')=>{g.fillStyle=color;g.font='600 '+sz+'px Arial';g.fillText(v,x,y)};
g.fillStyle='#19232c';g.fillRect(0,0,sheet.width,sheet.height);
label('ДРОНСК',27,46,28,'#edf6ff');
label('ПРАВАЯ СТОРОНА',258,46,22,'#adc1c9');
label('В КУЗОВЕ',765,46,22,'#adc1c9');
label('ПРИ ВЫСТРЕЛЕ',1129,46,22,'#adc1c9');
const size=850;
for(const [i,id] of ['ak','shotgun','saiga'].entries()){
 const obj=VitokStage.create({[id]:weaponData(id)},create);
 const model=obj.models[id];
 // In the workshop the barrel points to the right in profile. The
 // handle must be on the near face (increasing projected depth).
 const tips=model.v.filter(v=>v[0]<-.171 && v[2]>-.43 && v[2]<-.25);
 assert(tips.length>6);
 assert(!model.v.some(v=>v[0]>.171&&v[2]>-.43&&v[2]<-.25),'duplicate handle');
 const gun=paint(i);
 assert(gun.bolt);
 const {x,y}=gun.bolt;
 assert(x>gun.ax*y/gun.ay+.034,'handle must project right of bore');
 const y0=i*349+73;
 g.fillStyle='#8c989b';g.fillRect(22,y0,714,325);
 g.save();g.beginPath();g.rect(22,y0,714,325);g.clip();
 obj.draw(g,{...model,span:1.55,center:[0,.036,-.32]},376,y0+179,717,1.97,.23);
 g.restore();g.fillStyle='#303c43';g.fillRect(22,y0,143,41);
 label(['АК','МР-153','Сайга'][i],37,y0+29,24,'#f9f2da');
 const r={pack:{weapon:i},cam:{x:0,y:0,z:0,pitch:0,yaw:0,fov:1.13,optic:0},gun},audio={play(){}};
 DronVolley.reset(r);
 function render(eye=0){
  const c=create(size,size),ctx=c.getContext('2d');
  ctx.fillStyle='#b8c5c6';ctx.fillRect(0,0,c.width,c.height);
  const positions=[],vapor=[],real=ctx.drawImage;
  ctx.drawImage=function(img,x,y,w,h){
   if(img===gun.bolt.img||img===gun.bolt.night)positions.push([x+w/2,y+h/2]);
   else if(img!==gun.img&&img!==gun.night)vapor.push([x+w/2,y+h/2]);
   return real.apply(this,arguments)
  };
  DronVolley.draw(ctx,r,size,size,1,eye);
  assert.equal(positions.length,1);
  return {c,bolt:positions[0],vapor}
 }
 const idle=render();
 const show=(a,x)=>g.drawImage(a.c,480,456,352,325,x,y0,352,325);
 show(idle,752);
 DronVolley.push(r,audio);DronVolley.tick(r,i===1?.4*.146:.034,audio,()=>{});
 const rear=render();
 show(rear,1121);
 assert(rear.bolt[0]>idle.bolt[0]+10&&rear.bolt[1]>idle.bolt[1]+10,'handle must slide towards the stock');
 assert.deepEqual(render(.5).bolt,render(-.5).bolt);
 if(i!==1){
  const cloud=render(.5).vapor;
  assert(cloud.length>1&&cloud.at(-1)[0]>size*.78,'right-side vapour');
 }
 r.cam.optic=1;
 assert.deepEqual(render(.5).bolt,rear.bolt);
 assert(gun.bolt.night&&gun.night);
 DronVolley.tick(r,.5,audio,()=>{});
 assert.deepEqual(render().bolt,idle.bolt);
 if(i===1){
  r.cool=3;r.spent=5;DronVolley.between(r);
  DronVolley.tick(r,1.75,audio,()=>{});
  assert.deepEqual(render().bolt,rear.bolt);
  DronVolley.tick(r,.42,audio,()=>{});
  assert.equal(r.loading.close,true);
  assert.deepEqual(render().bolt,idle.bolt)
 }
 console.log(id, 'right-side handle, cycle and smoke OK');
}
if(process.argv.includes('--preview'))fs.writeFileSync('../weapons19.jpg',sheet.toBuffer('image/jpeg',96));
