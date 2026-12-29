'use strict';
// Bounds in packed illustration coordinates. A change to a decorative layer
// must not affect the inventory camera or the position of a baked sprite.
const assert=require('node:assert/strict');
const fixtures=[
 ['AK',[-727,386,-2943,1508,-6041,6054],[-151,151,-7,296]],
 ['MP153',[-685,286,-1339,692,-6030,6036],[-106,106,304,516]],
 ['Saiga',[-742,375,-3154,941,-6042,6078],[-193,193,-80,297]]
];
let total=0;
for(const [id,bounds,ring] of fixtures){
 const build=require('./'+id+'.cjs'),wire=build();
 assert.strictEqual(wire===build(),true);
 const art=Buffer.from(wire,'base64'),counts=new Map();
 assert.equal(art.length%27,0);
 const points=[];
 for(let i=0;i<art.length;i+=9){
  points.push([0,2,4].map(dx=>art.readInt16LE(i+dx)));
  const c=art.readUIntBE(i+6,3);counts.set(c,(counts.get(c)||0)+1)
 }
 const extent=v=>[0,1,2].flatMap(n=>{
  const q=v.map(r=>r[n]);return [Math.min(...q),Math.max(...q)]
 });
 assert.deepEqual(extent(points),bounds);
 assert.deepEqual(extent(points.filter(r=>r[2]===bounds[5])).slice(0,4),ring);
 assert(counts.size>=40);
 assert(points.length/3<10000);
 console.log(id,points.length/3,'faces,',counts.size,'surface colours');
 total+=wire.length
}
assert(total<900000);
console.log('Envelope, scale, projected centre, repeatability OK. Total base64 bytes:',total);
