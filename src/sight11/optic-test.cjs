'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {createCanvas:create}=require((process.env.D||process.env.HOME+'/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules')+'/@napi-rs/canvas');
require('../Source/Sky');require('../Source/Stage');
function weaponData(){return require('../AK.cjs')()}
const game=fs.readFileSync('DronGame.js','utf8');
const paintGun=new Function('create','weaponData',game.slice(game.indexOf('function paintGun('),game.indexOf('function smoke('))+';return paintGun')(create,weaponData);
const gun=paintGun(0),hud=gun.img.getContext('2d');
const stage=VitokStage.create({ak:weaponData()},create),v=stage.models.ak.v;
const expected=([a,b,c])=>a[3]===1&&b[3]===2&&c[3]===3;
for(let i=0;i<v.length;i+=3)assert.equal(expected(v.slice(i,i+3)),i>=v.length-51);
let samples=0;for(let y=102;y<=135;y++)for(let x=155;x<=196;x++){
 const [r,g,b,a]=hud.getImageData(x,y,1,1).data;
 assert(a>=40&&a<=125&&r<12&&b>135,'Opaque, missing or unpainted glass at '+[x,y,r,g,b,a]);
 samples++;
}
// Test the model fallback. album-test covers async photo cards.
const canvas=create(336,186),g=canvas.getContext('2d');
const desk=fs.readFileSync('Desk.js','utf8');
const pane={querySelectorAll(selector){
 return selector==='canvas[data-model]'?[Object.assign(canvas,{dataset:{model:'ak'}})]:[]
}};
const render=new Function('create','weaponData','pane','stills',desk.slice(desk.indexOf('function loadThumbnails('),desk.indexOf('let category='))+';return loadThumbnails')(create,weaponData,pane,{});
render();
const visible=g.getImageData(0,0,336,186).data.filter((v,k)=>k%4===3&&v>220).length;
assert(visible>1500,'Missing catalogue thumbnail: '+visible);
if(process.argv.includes('--shots'))fs.writeFileSync(__dirname+'/desk.png',canvas.toBuffer('image/png'));
for(const yaw of [2.4,-2.5,2.86,-3.14]){
 const c=create(420,420).getContext('2d');
 stage.draw(c,{...stage.models.ak,center:[0,103*.00335,-70*.00335],span:.54},210,210,556,yaw,0,0,[246,243,229]);
 const p=c.getImageData(210,210,1,1).data;
 assert(p[3]>28&&p[3]<140&&p[0]<10,'Blocked lens at inspection angle '+yaw+': '+p);
}
console.log('Catalog rendering, rotation and transparent HUD glass OK.',samples,'unobstructed centre pixels');
const geo=require('../geo.json');
geo.saiga=require('../Saiga.cjs')();geo.ak=weaponData();geo.shotgun=require('../MP153.cjs')();
for(const [id,b] of Object.entries(geo)){
 if(typeof b!=='string')continue;
 const v=Buffer.from(b,'base64');let count=0;
 for(let i=0;i<v.length;i+=27)if(v[i+6]===1&&v[i+15]===2&&v[i+24]===3)count++;
 assert.equal(count,id==='ak'?17:0,id+' has unexpected translucent faces');
}
console.log('No false positives across '+Object.keys(geo).length+' model entries');
