const fs=require('fs');
eval(fs.readFileSync('DronFleet.js','utf8').replace('/*FLEETSRC*/',()=>fs.readFileSync('FleetSource.js','utf8')).replace('/*VITOKMOTION*/',()=>require('./VitokMotion.cjs')()).replace('/*VITOKBRIDGE*/',()=>fs.readFileSync('FlightBridge.txt','utf8')));
let d=DronFleet.create(require('./geo.json'));
for(let m of ['bed','drone','heli','aircraft','rotor','post','cruise','delta','interceptor'])console.log(m,d[m].length/18);
for(let kind of [0,1,2,3,4,5,7,8])for(let dist of [15,62,151]){
let a=d.vehicle({kind,jam:kind<5,cage:kind>=5,cargo:kind===3?'AA':null},dist);if(!a.every(Number.isFinite))throw Error(kind);console.log(kind,dist,a.length/18)}
