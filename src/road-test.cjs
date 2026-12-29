const assert=require('node:assert/strict');
for(let f of ['Geo','Industry','Courts','Layouts','Sites','Residential','Atlas','Overlay','Trips','Bridges'])require('./'+f);
console.time('settle');const p=Geo.prepare(plans[0]); console.timeEnd('settle');
console.log(p.homes.length,p.beltTrees.length,p.wildTrees.length,p.exits.map(e=>[e.name,e.trees.length]));
assert.equal(p.disconnected.length,0);
assert.equal(p.gates.length,13);
assert.equal(p.rails.length,5);
assert(!p.wet.length);
assert.equal(p.nodesList.filter(n=>n.e.length===1).length,13);
assert.equal(p.nodesList.filter(n=>n.e.length===1&&!n.a.some(k=>k===0||k===900)).length,0);
assert.equal(p.exits.filter(e=>e.trees.length===0).length,2);
assert.equal(p.exits.filter(e=>e.sides.length===1).length,6);
assert.equal(p.exits.filter(e=>e.sides.length===2).length,5);
for(let [n,e] of p.exits.entries()){
 let path=Geo.runs(e.path);
 assert(Geo.distanceTo(p.gates[n],path)<.01)
 assert(e.path.at(-1).some(v=>v===0||v===900))
 for(let [a,b] of path)for(let k=0;k<=100;k++)assert(Geo.distanceTo(Geo.mix(a,b,k/100),p.raw.map(r=>[r.a,r.b]))<.01);
 let sides=new Set(e.trees.map(q=>{
  let [a,b]=path.find(pair=>Geo.distanceTo(q,[pair])===Geo.distanceTo(q,path));
  return Math.sign((b[0]-a[0])*(q[1]-a[1])-(b[1]-a[1])*(q[0]-a[0]))
 }))
 assert.deepEqual(new Set(e.sides),sides);
 for(let a of p.beltTrees.concat(p.wildTrees))if(!e.trees.includes(a))assert(Geo.distanceTo(a,path)>25);
}
assert.equal(p.trusses.length,3);
for(const [index,t]of p.trusses.entries()){
 const demo=CityBridges.example(p,index);
 assert(demo&&CityTrips.valid(p,demo),'No demonstration for '+t.name);
 const {inlet,yard,outlet,variant,bridge}=demo;
 assert.equal(bridge,t);
 const [a,b]=CityTrips.trips(p,inlet,yard,outlet,variant,[],bridge);
 assert(t.upper.every(id=>a.ids.includes(id)));
 assert(t.lower.some(id=>b.ids.includes(id)));
 assert(!t.upper.some(id=>b.ids.includes(id)));
 assert(Geo.distanceTo(t.underpass,Geo.runs(a.points))<.01);
 assert(Geo.distanceTo(t.underpass,Geo.runs(b.points))<.01);
 console.log(t.name,[inlet,yard,outlet,variant]);
}
console.log(CityTrips.test(p,6));
let {createCanvas}=require(process.env.D+'/@napi-rs/canvas');
const canvas=createCanvas(1800,1800),ctx=canvas.getContext('2d');ctx.scale(2,2);
const o={inlet:10,outlet:12,yard:3,variant:0,names:true,build:true,relief:true,power:true,gas:true,heat:true,points:true,paths:false};
Atlas.render(ctx,p,o);Overlay.plot(ctx,p,o);
require(process.env.D+'/sharp')(canvas.toBuffer('image/png')).resize(1120).jpeg({quality:95}).toFile('road-layout.jpg')
