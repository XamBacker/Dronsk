'use strict';
// Invoke with Node. `D` may point to a node_modules directory containing
// @napi-rs/canvas. The shipped application uses the browser's own canvas.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {createCanvas:create}=require(process.env.D?process.env.D+'/@napi-rs/canvas':'@napi-rs/canvas');
require('./Source/Sky');require('./Source/Stage');
function weaponData(id){return require('./'+{ak:'AK',shotgun:'MP153',saiga:'Saiga'}[id]+'.cjs')()}
const game=fs.readFileSync('DronGame.js','utf8');
const use=new Function('create','weaponData',game.slice(game.indexOf('function paintGun('),game.indexOf('function smoke('))+';return paintGun');
const pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
function stats(tex,flat){
 let count=0,speckled=0,silhouette=0,light=0,warm=0,dark=0;
 for(let j=0;j<tex.length;j+=4){
  const r=tex[j],g=tex[j+1],b=tex[j+2];
  if(tex[j+3]!==flat[j+3])silhouette++;
  if(tex[j+3]<255)continue;
  count++;
  light+=.24*r+.63*g+.13*b;
  if(Math.abs(r-flat[j])+Math.abs(g-flat[j+1])+Math.abs(b-flat[j+2])>30)speckled++;
  if(r>g+18&&g>b+6)warm++;
  if(r<37&&g<37&&b<37)dark++;
 }
 assert.equal(silhouette,0);
 assert(count>7000&&light/count<74&&light/count>25);
 assert(speckled>count*.05&&speckled<count*.65);
 return {luma:Math.round(light/count),patina:Math.round(speckled/count*100),walnut:Math.round(warm/count*100),shadow:Math.round(dark/count*100)}
}
for(const [i,id] of ['ak','shotgun','saiga'].entries()){
 const obj=VitokStage.create({[id]:weaponData(id)},create);
 const model=obj.models[id];
 assert(model.skin.uv.length===2*model.v.length&&model.skin.uv.every(Number.isFinite));
 const profile=(skin,yaw)=>{
  const panel=create(840,360);
  obj.draw(panel.getContext('2d'),{...model,skin},420,180,774,yaw,.12,0,[262,261,261]);
  return pixels(panel)
 };
 const a=profile(model.skin,1.56);
 profile(model.skin,2.1);
 assert.deepEqual(a,profile(model.skin,1.56));
 const desk=stats(a,profile(null,1.56));
 if(id==='shotgun')assert(desk.walnut>15);
 const original=globalThis.VitokStage;
 const gun=use(create,weaponData)(i).img;
 try{
  globalThis.VitokStage={create(...args){
   const stage=original.create(...args);
   stage.models[id].skin=null;
   return stage
  }};
  const flat=use(create,weaponData)(i).img;
  const hud=stats(pixels(gun),pixels(flat));
  console.log(id,{desk,hud})
 }finally{globalThis.VitokStage=original}
}
