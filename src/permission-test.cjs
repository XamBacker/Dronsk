/* Exercise browser permission handling in the bundled tablet using the same DOM
 * harness as cinema-test.cjs. Run after node bundle.cjs. */
'use strict';
const fs=require('node:fs'),{execFileSync}=require('node:child_process');
const scenario=process.argv[2];
if(!scenario){
 for(const mode of ['gyro','vr','denied','missing','http','restore','cancel','desktop','native']){
  execFileSync(process.execPath,[__filename,mode],{stdio:'inherit'})
 }
 console.log('Browser sensor prompts, stored modes, fallback, desktop and native OK');
 process.exit(0)
}
let requests=0;
const setup=fs.readFileSync('cinema-test.cjs','utf8').split('// Submit every frame')[0]
 .replace('const source=fs.readFileSync',`
 Object.defineProperty(global,'navigator',{configurable:true,value:{userAgent:scenario==='desktop'?'Mac':'iPhone Mobile Safari'}});
 if(scenario==='native')global.Android={pose(){},setHeadTracking(){}};
 global.isSecureContext=scenario!=='http';
 if(scenario!=='missing')global.DeviceOrientationEvent={requestPermission(){requests++;return Promise.resolve(scenario==='denied'?'denied':'granted')}};
 if(['restore','cancel','http'].includes(scenario))storage.set('dron.city.v1.pack',JSON.stringify({view:1,control:2}));
 const source=fs.readFileSync`);
async function exercise(){
 const next=()=>new Promise(resolve=>setImmediate(resolve));
 const tap=go=>dom.window.onclick({target:{closest:()=>({dataset:{go}})}});
 const d=FieldDesk;
 const stored=()=>JSON.parse(storage.get('dron.city.v1.pack'));
 function fallback(){
  for(const item of [t.inv,stored()]){assert.equal(item.view,0);assert.equal(item.control,1)}
  assert.match(dom.toast.textContent,/джойстик/);assert(!dom.mission.open)
 }
 assert.equal(requests,0);
 if(scenario==='restore'||scenario==='cancel'){
  assert(dom.mission.open&&game.motionPending());
  assert.match(dom.mBody.innerHTML,/data-cmd="allowMotion"/);
  if(scenario==='cancel'){game.back();fallback();assert.equal(requests,0);return}
  t.actions.allowMotion();assert.equal(requests,1);await next();
  assert.equal(t.inv.view,1);assert(!game.motionPending()&&!dom.mission.open);return
 }
 if(scenario==='http'){fallback();assert.equal(requests,0);assert.match(dom.toast.textContent,/HTTPS/);return}
 d.open('settings');tap(scenario==='gyro'?'set-control-2':'set-view-1');
 assert.equal(requests,0);tap('apply');
 const needs=['gyro','vr','denied'].includes(scenario);
 assert.equal(requests,Number(needs),'request must occur within the save gesture');
 await next();
 if(scenario==='denied'||scenario==='missing'){fallback();return}
 assert.equal(scenario==='gyro'?stored().control:stored().view,scenario==='gyro'?2:1);
 d.open('settings');tap('apply');await next();assert.equal(requests,Number(needs));
}
eval(setup+';('+exercise.toString()+')().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})')
