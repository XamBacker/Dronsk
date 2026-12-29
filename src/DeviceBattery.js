(function(G){
'use strict';
// The desktop and both VR views share this cache. Drawing never calls Android.
const doc=G.document;
let percent=null,charging=false;
function text(){return percent===null?'—':percent+'%'}
function paint(){
 const label=doc?.getElementById?.('devicePercent');
 const meter=doc?.getElementById?.('deviceMeter');
 if(label)label.textContent=text();
 if(meter){
  meter.style?.setProperty?.('--charge',(percent??0)+'%');
  meter.classList?.toggle?.('charging',charging)
 }
}
function set(level,on){
 percent=Number.isFinite(level)&&level>=0&&level<=1?Math.round(level*100):null;
 charging=percent!==null&&on===true;
 paint()
}
G.DeviceBattery=Object.freeze({
 text,level:()=>percent===null?null:percent/100,charging:()=>charging
});
if(doc?.readyState==='loading')doc.addEventListener('DOMContentLoaded',paint,{once:true});
paint();
function bind(refresh){
 G.addEventListener?.('pageshow',refresh);
 G.addEventListener?.('dronskresume',refresh);
 doc?.addEventListener?.('visibilitychange',()=>{if(!doc.hidden)refresh()})
}
if(typeof G.Android?.battery==='function'){
 const refresh=()=>{
  try{
   const value=JSON.parse(G.Android.battery());
   if(Array.isArray(value)&&Number.isFinite(value[0]))return set(value[0]/100,value[1])
  }catch{}
  set(null,false)
 };
 G.addEventListener?.('dronskbattery',refresh);
 bind(refresh);refresh();
}else{
 // A browser can omit or deny this API. Don't invent a value in that case.
 try{
  G.navigator?.getBattery?.().then(b=>{
   const refresh=()=>set(b.level,b.charging);
   b.addEventListener?.('levelchange',refresh);
   b.addEventListener?.('chargingchange',refresh);
   bind(refresh);refresh()
  }).catch(()=>set(null,false))
 }catch{set(null,false)}
}
})(globalThis);
