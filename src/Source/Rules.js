(function(G){
'use strict';
const DAY=86400, cycle=840, odds=[.40,.50,2/3,.70,1];
// Wheeled traffic in km/h: cruise, first acceleration, repeat peak, trough.
// Deliveries, tracks and aircraft run on their own clocks.
const speed={
 pickup:[60,84,70,45],suv:[57,84,69,47],van:[53,85,69,44],
 truck:[49,87,68,32],lorry:[47,87,68,39],apc:[44,86,68,45],
 loaded:[43,54],tank:[36,48],helicopter:[59,65],player:[57,65],racing:[62,72]
};
const costs={satellite:600,kit:200,ration:75,fpv:100};
function enter(state,now,rng=Math.random){
 const count=Math.floor((now-state.left)/DAY);let events=[];
 if(count<=0||state.won)return events;
 let missed=0;
 for(let d=1;d<=count;d++){
 const elig=state.objects.filter(o=>!o.active&&!o.delivery&&state.clock+cycle*d>=(o.allowed??0));
 if(!elig.length)continue;
 if(rng()<odds[missed]){
 let item=elig[Math.floor(rng()*elig.length)];item.active=true;item.allowed=0;events.push([d,item.id]);missed=0
 }else missed++;
 if(state.objects.every(o=>o.active||o.delivery))break;
 }
 for(let o of state.objects)if(o.allowed)o.allowed=Math.max(0,o.allowed-cycle*count);
 state.left=now;return events
}
function lostCargo(o,clock){o.active=false;o.delivery=false;o.allowed=clock+cycle}
// Unlock the last sortie. The city is taken only after the withdrawal.
function victory(objects){
 const down=type=>objects.filter(o=>o.type===type&&o.active===false).length;
 return down('AA')===2&&down('Radar-A')===1&&down('Radar-B')===1
}
function distance(a,b){return Math.hypot(a.x-b.x,a.z-b.z)}
function covered(object,objects,unit){
  return objects.some(e=>e.type==='EW'&&e.active&&distance(object,e)<=45*unit)
}
// The short-range interference used by cars and by the three types
// of installation degrades the picture without creating a blackout.
const videoNoise=[.87,.46,.17];
function mobileJam(drone,source,video=0){
  return Math.max(0,Math.min(1,(35-distance(drone,source))/33))*(videoNoise[video]??videoNoise[0])
}
function sense(drone,object,unit,objects,video=0){
  if(!(unit>0)||!Array.isArray(objects))throw Error('Missing world or scale');
  const d=distance(drone,object)/unit,ew=object.type==='EW';
  const blackout=covered(drone,objects,unit),shield=!ew&&covered(object,objects,unit);
  return {mark:!!object.active&&(ew?d<60:!shield&&!blackout&&d<15),
    jam:!object.active?0:ew?(d>=60?0:d<=45?1:(60-d)/15):
      (object.type==='AA'||object.type==='Radar-A'||object.type==='Radar-B')?mobileJam(drone,object,video):0};
}
function scan(drone,objects,unit,known){
  for(const o of objects){
    if(known.has(o.id)||!sense(drone,o,unit,objects).mark)continue;
    known.set(o.id,{type:o.type,x:o.x,z:o.z});
  }
  return known;
}
function reply(state,rng=Math.random){
 state.pending=true;state.countdown=null;
}
function launch(state,rng=Math.random){
 if(!state.pending)return;
 state.countdown=1+rng();state.pending=false
}
function tick(state,dt){
 if(state.countdown==null)return false;
 state.countdown-=dt;
 if(state.countdown>0)return false;state.countdown=null;return true
}
function buy(profile,run,id,price){
 if(run.mode!=='operation'||run.balance<price||run.unlocked.includes(id))return false;
 run.balance-=price;run.unlocked.push(id);if(!profile.unlocked.includes(id))profile.unlocked.push(id);return true
}
function wound(s){
 if(s.kits<1){s.lost=true;return}
 s.kits--;s.balance=Math.max(0,s.balance-100);s.returned=true
}
function assist(s){if(s.aid||s.drones<1||s.balance>=400||s.injured)return false;
 s.kits=Math.min(3,s.kits+1);s.rations=Math.min(2,s.rations+1);s.aid=true;return true}
function clock(t){let p=((t%cycle)+cycle)%cycle;let h=p<180?5+p/45:p<420?9+(p-180)/30:p<600?17+(p-420)/45:21+(p-600)/30;return (h%24)}
function uv(x,z,framed=false){return framed?[(2048+x*5)/4096,(2048+z*5)/4096]:[.5+x/736,.5+z/736]}
G.VitokRules={speed,costs,odds,enter,lostCargo,victory,sense,mobileJam,clock,uv,assist,covered,scan,reply,launch,tick,buy,wound};
})(globalThis);
