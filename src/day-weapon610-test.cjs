'use strict';
// Sample a solid swatch in the pickup renderer so that lighting tests
// remain independent of model detail, projection and transparent pixels.
const assert=require('node:assert/strict');
const {createCanvas:create}=require(process.env.D?process.env.D+'/@napi-rs/canvas':'@napi-rs/canvas');
require('./DronVolley');
global.document={createElement:()=>create(1,1)};
const img=create(32,32),g=img.getContext('2d');
g.fillStyle='rgb(200,150,100)';g.fillRect(0,0,32,32);
const gun={img,ax:.119,ay:.158,extent:.84},cam={fov:1},r={pack:{weapon:0},cam,gun};
DronVolley.reset(r);r.ready=1;
const ctx=create(128,128).getContext('2d');
let shown;
ctx.drawImage=sprite=>{shown=sprite};
function sample(hour,optic=0){
 cam.hour=hour;cam.optic=optic;
 DronVolley.draw(ctx,r,128,128,1,0);
 return [...shown.getContext('2d').getImageData(16,16,1,1).data]
}
for(const h of [9,13,17]){sample(h);assert.equal(shown,img)}
assert(!gun.shaded,'Daylight needs no extra buffer');
let previous=200;
for(let minute=0;minute<=90;minute++){
 const dusk=sample(17+minute/60);
 assert.deepEqual(sample(9-minute/60),dusk);
 assert(previous>=dusk[0]&&previous-dusk[0]<=8,'Abrupt change in brightness');
 previous=dusk[0]
}
// Reference swatch measured with the original evening, dark and NV filters.
assert.deepEqual(sample(19.5),[93,68,46,255]);
assert.deepEqual(sample(23),[19,18,17,255]);
assert.deepEqual(sample(13,1),[24,161,55,255]);
assert.deepEqual(sample(13),[200,150,100,255]);
console.log('Pickup daylight, twilight, night and NV passed');
