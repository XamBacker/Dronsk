'use strict';
// Run full app startup in separate Node processes with the persisted save.
const {execFileSync}=require('node:child_process'),fs=require('node:fs'),assert=require('node:assert/strict');
const h=fs.readFileSync('cinema-test.cjs','utf8').split('// Submit every frame')[0]
 .replace('const source=fs.readFileSync', 'for(const [k,v] of JSON.parse(fs.readFileSync(0,"utf8")))storage.set(k,v);\nconst source=fs.readFileSync');
function boot(data=[]){
 const out=execFileSync(process.execPath,['-e','(()=>{'+h+'\nprocess.stdout.write(JSON.stringify([...storage]));process.exit(0)})();'],{input:JSON.stringify([...data]),encoding:'utf8'});
 return new Map(JSON.parse(out))
}
const career='dron.city.v1.career',pack='dron.city.v1.pack';
const seed=boot(),s=JSON.parse(seed.get(career)),inv=JSON.parse(seed.get(pack));
function restart(reserveDrones,pendingVideo){
 Object.assign(s.run,{reserveDrones,pendingVideo,wounds:2,open:[],lost:false});
 Object.assign(inv,{credit:0,drone:0,bag:0,radio:0});
 return boot(new Map([[career,JSON.stringify(s)],[pack,JSON.stringify(inv)]]))
}
const before=restart(2,0),after=boot(before);
for(const data of [before,after]){
 const state=JSON.parse(data.get(career)).run,stock=JSON.parse(data.get(pack));
 assert.equal(state.lost,false,'reserve must be restored before insolvency');
 assert.equal(state.reserveDrones,0);assert.equal(stock.drone,2);assert.equal(stock.radio,0)
}
const video=restart(0,140);
assert.equal(JSON.parse(video.get(career)).run.lost,false);
assert.equal(JSON.parse(boot(video).get(pack)).credit,140);
assert.equal(JSON.parse(restart(0,0).get(career)).run.lost,true);
console.log('Reload: reserve, no reissued radio, single pending payment, actual defeat OK');
