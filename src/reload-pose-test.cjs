'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {createCanvas:create}=require(process.env.D?process.env.D+'/@napi-rs/canvas':'@napi-rs/canvas');
require('./Source/Sky');require('./Source/Stage');require('./DronVolley');
function weaponData(id){return require('./'+{ak:'AK',shotgun:'MP153',saiga:'Saiga'}[id]+'.cjs')()}
const game=fs.readFileSync('DronGame.js','utf8');
const use=new Function('create','weaponData',game.slice(game.indexOf('function paintGun('),game.indexOf('function smoke('))+';return paintGun');
const paint=use(create,weaponData);
global.document={createElement:()=>create(1,1)};
// Test the same rendered frames that go to the two eyes of the pickup HUD.
const v=DronVolley;
for(let weapon=0;weapon<3;weapon++){
 const r={pack:{weapon},cam:{vr:true,optic:0,fov:1.13},gun:paint(weapon)};
 assert.equal(!!r.gun.magazine,weapon!==1);
 v.reset(r);r.ready=1;r.cool=3;r.spent=5;v.between(r);
 const l=r.loading;
 function at(phase){l.age=phase*l.duration;return v.loadingPose(r)}
 const p=at(.35);
 assert(p.angle<-.53&&p.y<-.15&&p.x<-.16&&p.zoom>1.1);
 assert.equal(p.drop,weapon===1?0:1);
 assert.equal(at(.52).drop,0);
 if(weapon===1){
  assert.equal(l.beats.length,5);
  for(const beat of l.beats){
   const u=beat.at/l.duration;
   assert(at(u).y<at(u+.045).y-.025);
  }
 }else{
  assert(at(.27).drop>0&&at(.27).drop<1);
  assert(at(.47).drop>0&&at(.47).drop<1);
 }
 const w=384,h=256,g=create(w,h).getContext('2d');
 function render(phase,eye){
  at(phase);g.clearRect(0,0,w,h);v.draw(g,r,w,h,1,eye);
  return Buffer.from(g.getImageData(0,0,w,h).data)
 }
 for(const optic of [0,1]){
  r.cam.optic=optic;
  const idle=render(0,-.5),raised=render(.35,-.5);
  assert(raised.equals(render(.35,.5)));
  assert(!idle.equals(raised));
  assert(idle.equals(render(1,.5)));
  if(weapon!==1)assert(r.gun.magazine.img&&(!optic||r.gun.magazine.night));
 }
 at(.31);const start=l.age;r.frozen=true;
 v.tick(r,.05,{play(){assert.fail('paused sound')}});
 assert.equal(l.age,start);r.frozen=false;
 at(0);const heard=[];
 const audio={play(tag){heard.push(tag)}};
 for(let j=0;j<200&&r.loading;j++)v.tick(r,1/60,audio);
 assert.deepEqual(heard,[...l.beats.map(b=>b.tag),'latch']);assert.equal(r.loading,null);
 assert.equal(v.loadingPose(r).zoom,1)
}
console.log('Reload animation OK. Day, night, stereo, sound cues, freeze, recovery.');
