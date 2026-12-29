const assert = require('node:assert/strict');
const canvas = new EventTarget();
const win = global.window = new EventTarget();
canvas.ownerDocument = new EventTarget();
canvas.style = {touchAction:'auto'};
let data = null, inputs = false, tracking = false, shots = 0, pauses = 0;
win.Android = {
 pose(){return JSON.stringify(data)},
 setHeadTracking(value){tracking=value},
 setInputActive(value){inputs=value}
};
require('../DronInput.js');
const input = DronInput.create(canvas,()=>shots++,()=>pauses++), cam={yaw:0,pitch:0};
const event = name=>win.dispatchEvent(new Event('dronsk'+name));
const near=(a,b)=>assert(Math.abs(a-b)<1e-8,a+' vs '+b);
const pose=(a)=>{data=a;input.step(1/60,cam)};
input.enable();assert(inputs&&!tracking);
event('fire');assert.equal(shots,1);
input.enable(true);assert(inputs&&tracking);
pose(null);assert.equal(input.sensor(),false);
pose([Math.PI-.1,.23,0,0]);assert.equal(input.sensor(),true);near(cam.yaw,0);
pose([.1-Math.PI,.43,.3,0]);near(cam.yaw,.2);near(cam.pitch,.2);
cam.yaw+=.7;input.center();pose(data);near(cam.yaw,.7);near(cam.pitch,0);
event('pause');assert.equal(pauses,1);event('resume');
pose([1,.9,.6,0]);near(cam.yaw,.7);near(cam.pitch,0);
pose(null);assert.equal(input.sensor(),false);
pose([0,0,.1,1]);near(cam.yaw,.7);
pose([0,.4,.7,1]);assert(cam.yaw>.7);near(cam.pitch,.4);
input.center();pose(data);near(cam.yaw,.7);near(cam.pitch,0);
input.disable();assert(!tracking&&!inputs);
event('fire');event('pause');assert.equal(shots,1);assert.equal(pauses,1);
console.log('Android bridge gyro, tilt, recentering, lifecycle and shutter checks passed');
