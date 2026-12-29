'use strict';
// Exercise the campaign ledger directly so UI visibility is never the only gate.
const assert=require('node:assert/strict');
require('./Campaign');
const C=Campaign;
const operation=()=>({objects:[{type:'EW',active:true,x:0,z:0}],pending:false,reports:[],open:[]});
const profile={run:operation(),unlocked:{},hangar:[]};
const kit={credit:2400,drone:5,ration:1,kit:2,radio:1};
const run=profile.run;
const decline=()=>{
 const before=JSON.stringify({profile,kit});
 for(const type of ['art','avia']){
  assert.equal(C.support(profile.run,kit,type,4,0,()=>assert.fail('risk roll for blocked order')),null);
  assert.equal(JSON.stringify({profile,kit}),before);
 }
};
// A stale inventory bit, an old save and an unpaid basket must not open the menu.
assert.equal(C.hasRadio(run),false);decline();
C.sanitize(profile,kit);assert.equal(kit.radio,0);
assert(!C.buy(profile,kit,[['radio',1,2]]));decline();
kit.credit=299;assert(!C.buy(profile,kit,'radio',1));decline();
kit.credit=2400;
assert(C.buy(profile,kit,'radio',1));assert.equal(kit.credit,2100);
assert.equal(kit.radio,1);assert.deepEqual(run.open,['radio1']);assert(C.hasRadio(run));
assert(!C.buy(profile,kit,'radio',1));assert.equal(kit.credit,2100);
assert(!profile.hangar.includes('radio1'));assert(!profile.unlocked.radio);
delete kit.radio;C.sanitize(profile,kit);assert.equal(kit.radio,1);
for(const type of ['art','avia']){
 assert(C.support(run,kit,type,140,110,()=>.9));
 assert.equal(run.pending,type==='art'?'Арта':'Вертолёт');
 assert(C.hasRadio(run));assert.equal(kit.radio,1);
}
assert.equal(kit.credit,2100);
run.won=true;decline();run.won=false;run.lost=true;decline();
profile.run=operation();decline();C.sanitize(profile,kit);assert.equal(kit.radio,0);
assert(C.buy(profile,kit,'radio',1));assert.equal(kit.credit,1800);
console.log('Operation-only radio, free support with owned radio, both request types, save recovery and reset OK');
