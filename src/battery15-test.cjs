'use strict';
// No DOM, device or SDK required. Test both sources and the common VR cache.
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/DeviceBattery.js','utf8');
function boot({navigator,Android}={}){
 const label={},meter={
  style:{setProperty(k,v){assert.equal(k,'--charge');this.fill=v}},
  classList:{toggle(k,v){assert.equal(k,'charging');this.active=v}}
 };
 const events=new EventTarget();
 const doc=Object.assign(new EventTarget(),{hidden:false,getElementById:id=>({devicePercent:label,deviceMeter:meter})[id]});
 const ctx={document:doc,navigator,Android,addEventListener:events.addEventListener.bind(events)};
 vm.runInNewContext(source,ctx);
 const api=ctx.DeviceBattery;
 const check=(p,c=false)=>{
  assert.equal(api.text(),p===null?'—':p+'%');
  assert.equal(api.level(),p===null?null:p/100);
  assert.equal(api.charging(),c);
  assert.equal(label.textContent,api.text());
  assert.equal(meter.style.fill,(p??0)+'%');
  assert.equal(meter.classList.active,c)
 };
 return {api,check,doc,send:n=>events.dispatchEvent(new Event(n))}
}
async function test(){
 let reads=0,webReads=0,data=[48,false];
 const app=boot({Android:{battery(){reads++;return JSON.stringify(data)}},
  navigator:{getBattery(){webReads++;throw Error('Web battery should not be needed')}}});
 app.check(48);
 for(let i=0;i<2000;i++){app.api.text();app.api.level();app.api.charging()}
 assert.equal(reads,1);assert.equal(webReads,0);
 data=[0,false];app.send('dronskbattery');app.check(0);
 data=[100,true];app.send('dronskbattery');app.check(100,true);
 data=[29,true];app.send('dronskresume');app.check(29,true);
 for(const invalid of [null,[null,true],[-1,false],[101,true],['18',false]]){
  data=invalid;app.send('dronskbattery');app.check(null)
 }
 data=[55,false];app.send('pageshow');app.check(55);
 boot().check(null);
 boot({Android:{battery(){throw Error('bridge unavailable')}}}).check(null);
 boot({navigator:{getBattery(){throw Error('unsupported')}}}).check(null);
 const denied=boot({navigator:{getBattery:async()=>{throw Error('denied')}}});
 const browser=Object.assign(new EventTarget(),{level:.84,charging:true});
 const page=boot({navigator:{getBattery:async()=>browser}});
 page.check(null);
 await new Promise(resolve=>setImmediate(resolve));
 denied.check(null);page.check(84,true);
 browser.charging=false;browser.dispatchEvent(new Event('chargingchange'));page.check(84);
 browser.level=.673;browser.dispatchEvent(new Event('levelchange'));page.check(67);
 page.doc.hidden=true;browser.level=.16;page.doc.dispatchEvent(new Event('visibilitychange'));page.check(67);
 page.doc.hidden=false;page.doc.dispatchEvent(new Event('visibilitychange'));page.check(16);
 browser.level=NaN;browser.dispatchEvent(new Event('levelchange'));page.check(null);
 console.log('Device battery OK: native bridge, browser events, resume, charging, unavailable API, cached VR reads')
}
test().catch(error=>{console.error(error);process.exitCode=1});
