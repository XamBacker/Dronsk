const p=require('./world-env.cjs'),assert=require('node:assert/strict');
require('./VitokStarts'); VitokStarts.prepare(p);require('./DronWorld');
let near=0,all=0;
const mesh={tri(){},quad(){},box(){},original(d,n){
 assert(n%21===0);all+=n/21;if(this.near)near+=n/21;
 for(let i=0;i<n;i++)if(!Number.isFinite(d[i]))throw Error('non-finite');
}};
console.time('build');const w=DronWorld.build(p,mesh);console.timeEnd('build');
console.log({near,all});let blocked=[];
for(const [i,s]of p.starts.entries()){
 const {x,z,yaw}=s,k=1.65+w.floor(x,z);
 for(let t=0;t<=60;t+=.25){
 const X=x+Math.sin(yaw)*t,Z=z-Math.cos(yaw)*t;
 if(w.hit(X,k+.02*t,Z)){blocked.push([i+1,Math.round(t),X.toFixed(1),Z.toFixed(1)]);break}
 }
}
console.log('blocked',blocked);
