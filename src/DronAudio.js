/* One cached 24 kHz sound bank for the two eye views. The simulation owns
   the source locations. No synthesis, timers or random draws on frame ticks. */
(function(G){
'use strict';
const {sin,cos,exp,tanh,min,max,abs,hypot}=Math,tau=Math.PI*2;
// Final trim after the limiter preserves the mix even during loud transients.
const outputTrim=.5;
const clamp=v=>max(0,min(1,+v||0)),balance=v=>max(-1,min(1,+v||0));
function create(){
 let ctx=null,bank=null,scene=null,volume=.76,serial=0,idle=0,bus=null;
 const Audio=G.AudioContext||G.webkitAudioContext;
 function prepare(){
  const rate=24000,out={};
  let seed=1209;
  const noise=()=>2*((seed=seed*16807%2147483647)/2147483647)-1;
  function sample(name,length,fn,loop=false){
   const count=Math.round(rate*length),buf=ctx.createBuffer(1,count,rate),data=buf.getChannelData(0);
   let low=0,mid=0,high=0,dc=0;
   for(let j=0;j<count;j++){
    const t=j/rate,white=noise();
    high+=.72*(white-high);mid+=.19*(white-mid);low+=.041*(mid-low);dc+=.009*(low-dc);
    const edge=min(1,j/236,(count-1-j)/236);
    const v=fn(t,(low-dc)*edge,(mid-low)*edge,(high-mid)*edge);
    data[j]=.966*tanh(v)*(loop?1:min(1,j/10,(count-1-j)/320))
   }
   out[name]=buf
  }
  // Early walls echo the crack. Later, darker reflections keep the shot
  // readable across a burst without repeating its high-frequency click.
  function echoes(name,taps){
   const d=out[name].getChannelData(0);
   for(const [delay,gain] of taps){
    const k=Math.round(delay*rate);
    for(let i=d.length-1;i>=k+2;i--)d[i]+=(d[i-k]*.52+d[i-k-1]*.32+d[i-k-2]*.16)*gain*min(1,(d.length-1-i)/480)
   }
   for(let i=0;i<d.length;i++)d[i]=.97*tanh(d[i]*1.48)
  }
  // Motor pairs are intentionally detuned. The close onboard pair sounds
  // lower than the quad out in the air. Whole harmonics wrap seamlessly.
  for(const [name,base,beat,edge] of [['flight',133,5,.078],['sport',172,7,.13],['enemy',209,11,.17]]){
   sample(name,1,(t,l,m,h)=>{
    const a=t*tau,r=base*a+.66*sin(beat*a)+.34*sin(2*a),s=(base+beat)*a+.62*sin(4*a);
    const lift=.86+.094*cos(3*a)+.062*sin(17*a);
    const blades=.35*sin(r)+.25*sin(s)+.17*sin(2*r)+.138*sin(3*s)+edge*(sin(4*r)+.66*sin(5*s)+.33*sin(8*r));
    const buffeting=(.8*l+.56*m+.12*h)*(.78+.36*sin(2*r)+.2*sin(3*s));
    return lift*(blades+buffeting+.042*sin((base*7+19)*a+sin(5*a)))
   },true)
  }
  sample('heli',2,(t,l,m,h)=>{
   const a=t*tau,chop=17*a+.16*sin(a)+.11*sin(3*a);
   const slap=(.5+.5*cos(chop))**5,tail=216*a+.6*sin(3*a);
   return (.23+slap)*(.67*sin(4*chop)+.51*sin(9*chop)+2.86*l+.94*m+.24*h)+
    .135*sin(tail)+.063*sin(3*tail)+.175*sin(2*chop)+.64*l
  },true);
  sample('delta',1,(t,l,m,h)=>{
   const a=t*tau,q=92*a+sin(6*a)+.7*sin(11*a);
   return (.77+.19*sin(18*a))*(.36*sin(q)+.32*sin(2*q)+.24*sin(3*q)+.16*sin(6*q)+.09*sin(8*q)+.88*l+.58*m)
  },true);
  sample('jet',1,(t,l,m,h)=>{
   const a=t*tau,q=453*a+.75*sin(4*a);
   return (.95+.13*sin(3*a))*(3.52*l+1.29*m+.31*h+.082*sin(q)+.05*sin(q*2))
  },true);
  sample('ride',1,(t,l,m,h)=>{
   const a=t*tau,b=39*a+.18*sin(3*a)+.08*sin(9*a);
   return .31*sin(b)+.245*sin(2*b)+.171*sin(3*b+.23)+.128*sin(5*b)+(.91+.42*sin(b))*l+.21*m+.063*h
  },true);
  sample('diesel',1,(t,l,m,h)=>{
   const a=t*tau,b=32*a+.4*sin(3*a),clatter=(.5+.5*sin(2*b))**6;
   return .46*sin(b)+.39*sin(2*b)+.22*sin(4*b)+.09*sin(7*b)+(1.6*l+.43*m+.16*h)*(.84+clatter)+.38*h*clatter
  },true);
  sample('air',2,(t,l,m,h)=>(l*2.88+m*.89+h*.22)*(.85+.112*sin(tau*t)+.06*sin(tau*3*t)),true);
  sample('static',1,(t,l,m,h)=>(h*1.03+.7*m)*(.76+.22*sin(tau*41*t)),true);
  // Transients, pressure, receiver clack and rolling reflections have their
  // own envelopes. A brief upper-mid body remains audible on phone speakers.
  for(const [name,length,f,hiss,weight,tail,lock] of [
   ['shot',.44,126,126,3.8,15,.041],['scatter',.68,78,72,5.2,9,.096],
   ['saiga',.54,94,83,4.7,11,.067],['btr',.62,102,108,5.1,10.5,.055],
   ['tank',1.72,53,60,6.3,4.8,0],['blast',1.85,64,48,5.1,3.45,0],
   ['umpk',4.4,46,34,6.6,1.77,0]
  ]){
   const big=name==='umpk',heavy=!lock;
   sample(name,length,(t,l,m,h)=>{
    const b=tau*(f*t+(heavy?3.37:1.55)*(1-exp(-(heavy?39:83)*t)));
    const pulse=.68*(sin(b)+.48*sin(b*2.04)+.21*sin(b*3.1))*exp(-t*(heavy?6:23));
    const crack=(2.65*h+1.28*m)*exp(-t*hiss);
    const mass=(weight*l+1.26*m+.24*h)*exp(-t*tail);
    const u=t-lock;
    let v=pulse+crack+mass;
    if(lock&&u>0&&u<.1)v+=((h+m)*1.6+.32*sin(u*tau*946))*exp(-u*94)+(.37*h+.29*m)*exp(-abs(u-.029)*152);
    if(heavy){
     const roll=(big?1.86:.86)*(1-exp(-t*8))*exp(-t*tail*.61);
     v+=roll*((1+.32*sin(26*t))*3.4*l+.45*m+.12*sin(2.07*b));
     if(big)v+=exp(-abs(t-.39)*7)*(.62*m+1.74*l)+exp(-abs(t-1.08)*11)*(.33*m+1.05*l)
    }
    return v
   });
   echoes(name,heavy?[[.077,.32],[.169,.22],[.327,.146],[.49,.082]]:[[.042,.22],[.102,.15],[.19,.079]])
  }
  // Descending whistle and wind before the silent interval of the big
  // skyline effect. The original Vitok shock arrives 0.68 s after the flash.
  let p=0,q=0;
  sample('rush',2.2,(t,l,m,h)=>{
   const u=t/2.2,fall=.5+.5*tanh((u-.924)*24),pitch=646+633*u*u-708*fall;
   p+=tau*pitch/rate;q+=tau*(pitch*1.52+17*sin(19*t))/rate;
   return u*u*(.66+.84*u)*min(1,(2.2-t)*15)*((.17*sin(p+l)+.074*sin(q+h))*(1-.5*fall)+1.85*l+1.02*m+.48*h)
  });
  sample('rocket',1.84,(t,l,m,h)=>{
   const ignition=(1.74*m+1.64*h+4.4*l+.5*sin(tau*(87*t+2.25*(1-exp(-55*t)))))*exp(-t*15);
   const thrust=(1-exp(-35*t))*exp(-t*1.68)*(.93+.15*sin(t*106));
   return ignition+thrust*(3.65*l+1.58*m+1.08*h+.14*sin(tau*(512*t+252*t*t)))
  });
  echoes('rocket',[[.074,.25],[.181,.19]]);
  // Short, distinct mechanical cues, independent of the shot tail.
  for(const name of ['load','latch']){
   const shut=name==='latch';
   sample(name,shut?.31:.24,(t,l,m,h)=>{
    const rub=(h*.69+m*.64+l*.76)*sin(Math.PI*Math.min(1,t/.099))**2;
    let v=rub;
    for(const [delay,f,amp] of (shut?[[0,615,.77],[.056,1180,.66],[.099,294,.92]]:[[0,841,.61],[.06,1557,.75],[.087,526,.39]])){
     const q=t-delay;if(q<0)continue;
     const a=tau*q*f;
     v+=amp*((1.5*m+1.6*h+1.4*l)*exp(-107*q)+(.54*sin(a)+.21*sin(a*1.63))*exp(-62*q))
    }
    return Math.tanh(v*1.76)
   })
  }
  for(const [name,notes,length] of [
   ['hit',[[0,1080,.075],[.028,1590,.09]],.14],
   ['ping',[[0,670,.18],[.075,1005,.21]],.32],
   ['alarm',[[0,725,.13],[.164,590,.15]],.34],
   ['success',[[0,523.25,.25],[.102,659.25,.27],[.204,784,.3],[.306,1046.5,.38]],.7]
  ])sample(name,length,(t,l,m,h)=>{
   let sum=0;
   for(const [at,f,d]of notes){
    const u=t-at;if(u<0||u>d)continue;
    const a=tau*u*f;
    sum+=(sin(a)+.21*sin(a*2))*Math.min(1,u/.004,(d-u)/.024)*exp(-u*3.4/d);
   }
   return .46*sum+(name==='hit'?h*.69*exp(-t*48):0)
  });
  // A smoke canister opens with a short, dry pressure pop and an airy
  // release. Append new samples after this to preserve the existing mix.
  sample('smokePop',.185,(t,l,m,h)=>{
   const snap=(2.7*h+1.6*m)*exp(-125*t);
   const body=.79*sin(tau*(147*t+1.28*(1-exp(-88*t))))*exp(-48*t);
   const puff=(.67*m+.26*h+1.33*l)*(1-exp(-165*t))*exp(-26*t);
   return snap+body+puff
  });
  // Short, deep report with a dry mechanical click. A second, separate
  // sample rings against the sheet metal when a falling case reaches it.
  sample('pkp',.315,(t,l,m,h)=>{
   const u=t-.032;
   const crack=(2.8*h+1.6*m)*exp(-118*t);
   const body=.87*sin(tau*(93*t+1.84*(1-exp(-88*t))))*exp(-23*t);
   const click=u>0?(.37*sin(u*tau*1221)+1.4*h+.83*m)*exp(-114*u):0;
   return crack+body+click+(4.1*l+1.58*m+.42*h)*exp(-19*t)
  });
  echoes('pkp',[[.047,.17],[.105,.12],[.189,.068]]);
  sample('brass',.252,(t,l,m,h)=>{
   let v=0;
   for(const [at,volume] of [[0,1],[.068,.49],[.107,.23],[.139,.11]]){
    const u=t-at;if(u<0)continue;
    const a=tau*u;
    const ring=(.35*sin(2921*a)+.24*sin(4413*a)+.16*sin(6132*a))*exp(-58*u);
    const bed=(.38*sin(538*a)+.24*sin(973*a)+.19*sin(1426*a))*exp(-36*u);
    v+=volume*(ring+bed+(2.2*h+m)*exp(-282*u))
   }
   return v
  });
  return out
 }
 function level(value,dest){
  const n=ctx.createGain();n.gain.value=value;n.connect(dest);return n
 }
 function fade(param,value,t,lag){
  if(param.setTargetAtTime)param.setTargetAtTime(value,t,lag);else param.value=value
 }
 // Stereo image is evaluated from the camera, not the heading of the car.
 function direction(pos,cam,d){
  return .88*balance(((pos.x-cam.x)*cos(cam.yaw)+(pos.z-cam.z)*sin(cam.yaw))/max(d,6))
 }
 function separation(a,b){return hypot(a.x-b.x,(a.y||0)-(b.y||0),a.z-b.z)}
 function makeVoice(group,key,loop,vol,rate,pan=null,offset=0){
  const src=ctx.createBufferSource(),stereo=pan!=null&&ctx.createStereoPanner?.();
  if(stereo){stereo.pan.value=balance(pan);stereo.connect(group.out)}
  const gain=level(vol,stereo||group.out);
  src.buffer=bank[key];src.loop=loop;src.playbackRate.value=rate;src.connect(gain);
  const v={src,gain:gain.gain,stereo,key};group.voices.add(v);
  src.onended=()=>{
   group.voices.delete(v);src.disconnect();gain.disconnect();
   if(stereo)stereo.disconnect();
   if(group.loops[key]===v)delete group.loops[key];
   if(!group.voices.size&&group!==scene)group.out.disconnect()
  };
  src.start(0,offset);
  return v
 }
 // Decode the four recorded gestures once per context. The original
 // fallback samples remain available on WebViews that cannot decode MP3.
 function loadMechanics(context,sounds){
  if(!context.decodeAudioData)return;
  ['unclip','insert','load','latch'].forEach((tag,i)=>{
   const uri=G.DronReload?.[i];if(!uri)return;
   try{
    const raw=atob(uri.slice(uri.indexOf(',')+1)),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
    context.decodeAudioData(bytes.buffer,b=>{sounds['ak_'+tag]=b},()=>{})?.catch?.(()=>{})
   }catch{}
  })
 }
 function start(enabled=true){
  if(!enabled){stop();return}
  if(!Audio)return;
  if(idle){clearTimeout(idle);idle=0}
  try{
   if(!ctx||ctx.state==='closed'){
    ctx=new Audio();bank=null;scene=null;
    // Leave room for multiple reflected tails even with hard-panned bursts.
    if(ctx.createWaveShaper){
     const peak=ctx.createWaveShaper();
     // WaveShaper clamps the input to [-1,1]. Allow 24 simultaneous
     // voices into the transfer function before applying the soft knee.
     peak.curve=Float32Array.from({length:8193},(_,i)=>{
      const x=(i/4096-1)*24,s=abs(x);
      return outputTrim*(s<=.71?x:Math.sign(x)*(.71+.24*tanh((s-.71)/.24)))
     });
     peak.connect(ctx.destination);bus=level(1/24,peak)
    }else bus=level(outputTrim,ctx.destination)
   }
   if(ctx.state!=='running')ctx.resume?.()?.catch?.(()=>{});
   if(scene)return;
   if(!bank){bank=prepare();loadMechanics(ctx,bank)}
   const out=level(0,bus);
   scene={out,voices:new Set(),last:-1,lastTag:{},loops:{},vehicles:{},weapon:0};
   fade(out.gain,volume,ctx.currentTime,.022)
  }catch{stop()}
 }
 // Keep a single voice per audible family. Quiet tails retire after half a
 // second. Re-entering the same radius earlier simply reverses the fade.
 function bed(key,gain,rate,pan=null){
  const g=scene,t=ctx.currentTime;
  let v=g.loops[key];
  if(gain<.0005){
   if(!v)return;
   if(v.quiet==null){v.quiet=t;fade(v.gain,0,t,.066)}
   if(t-v.quiet>.5){delete g.loops[key];try{v.src.stop()}catch{}}
   return
  }
  if(!v){
   if(g.voices.size>=22)return;
   v=g.loops[key]=makeVoice(g,key,true,0,rate,pan)
  }
  v.quiet=null;
  fade(v.gain,gain,t,.052);fade(v.src.playbackRate,rate,t,.083);
  if(v.stereo)fade(v.stereo.pan,balance(pan),t,.049)
 }
 function fly(key,cam,q,gain,range,rate){
  const g=scene;
  if(!q||!cam){g.vehicles[key]=null;return bed(key,0)}
  const d=separation(q,cam),k=clamp(1-d/range);
  const slope=g.vehicles[key]==null?0:balance((g.vehicles[key]-d)/max(.4,g.dt*63));
  g.vehicles[key]=d;
  bed(key,gain*k*(.53+.47*k),rate*(1+.14*slope),direction(q,cam,d))
 }
 function update(mode,speed=0,pan=0,threat=0,shot=null,r=null){
  if(!scene)return;
  const t=ctx.currentTime,g=scene;
  if(g.mode===mode&&t-g.last<.032)return;
  g.dt=max(.001,t-g.last);g.last=t;g.mode=mode;g.weapon=r?.pack?.weapon||0;
  const v=clamp(speed/82),a=clamp(threat),riding=mode==='ride',flying=mode==='flight';
  const cam=r?.cam,pilot=r?.pilot,fast=!!r?.pack?.frame;
  const load=clamp(abs(pilot?.roll||0)+.72*abs(pilot?.pitch||0));
  const spin=flying&&r?.t<0?clamp((r.t+.9)/.9):1;
  const l=shot?(shot.age<0?.21:0):flying?(.15+.114*v+.034*load)*spin:0;
  const rate=shot?max(.38,(shot.rate||1)*1.21):(.46+.89*v+.19*load)*(.56+.44*spin);
  bed('flight',fast?0:l,rate);bed('sport',fast?l:0,rate);
  const rough=clamp(abs(r?.chassis?.heave?.v||0)*1.72);
  bed('ride',riding?.233+.096*v+.052*rough:0,.84+.95*v+.09*rough);
  bed('air',flying||riding?.042+.153*v*v:0,.72+.69*v);
  bed('static',mode==='static'?.155:flying?.155*clamp(r?.jam):0,1.14);
  const near=cam&&r?.incoming?clamp(1-separation(cam,r.incoming)/59):a;
  bed('enemy',riding?a*(.22+.24*a+.22*near):0,.79+.37*a+.29*near,pan*.88);
  let vehicle=null,heli=null,best=130;
  if(cam&&!shot&&r.traffic?.cars)for(const car of r.traffic.cars){
   if(car.kind===8){heli=car;continue}
   const d=separation(car,cam)*(car.kind>=3?.78:1);
   if(d<best){best=d;vehicle=car}
  }
  const heavy=vehicle?.kind>=3;
  if(r?.passage)fly('diesel',cam,r.passage.pose,.54,68,1.08+.32*v);
  else fly('diesel',cam,vehicle,heavy?.4:.29,heavy?162:130,(heavy?.8:1.26)+.67*clamp((vehicle?.speed||0)/18));
  fly('heli',cam,heli,.63,465,.92+.15*clamp((heli?.speed||0)/22));
  const flyby=!shot&&r?.air?.flyby,delta=flyby?.tag==='delta';
  fly('delta',cam,delta?flyby:null,.47,435,.99);
  fly('jet',cam,!delta?flyby:null,.44,485,flyby?.tag==='cruise'?1.39:.93);
  // Scripted strikes start a whistle in play(). A normal flight can
  // hear one before its cloud even exists. Keep the same source through
  // the reveal and frame stalls. A fresh audio scene resumes at the cue.
  const cloud=pilot?.cloud,age=cloud?.age??(r?.t-1.65-pilot?.show?.when);
  const event=cloud?.launched?cloud:pilot?.show||cloud;
  if(flying&&!shot&&!r?.result&&age>=-2.2&&age<0&&event!==g.scriptedRush){
   let cue=g.whistle;
   if(!cue||cue.event!==event){
    if(g.voices.size>=24)return;
    silenceCue();
    cue=g.whistle=makeVoice(g,'rush',false,0,1,0,age+2.2);
    cue.event=event;fade(cue.gain,.6,t,.014)
   }

   if(cue.stereo&&cloud?.incoming&&cam){
    const q={x:cloud.x-cloud.incoming.x*age,z:cloud.z-cloud.incoming.z*age};
    fade(cue.stereo.pan,.73*direction(q,cam,hypot(q.x-cam.x,q.z-cam.z)),t,.048)
   }
  }else silenceCue()
 }
 function silenceCue(){
  const v=scene.whistle;
  if(v){
   fade(v.gain,0,ctx.currentTime,.009);
   try{v.src.stop(ctx.currentTime+.05)}catch{}
   scene.whistle=null
  }
 }
 const gains={pkp:.65,brass:.39,unclip:.55,insert:.65,load:.63,latch:.69,scatter:.82,saiga:.76,shot:.65,blast:.88,hit:.56,ping:.48,alarm:.51,success:.55,
  heli:.55,btr:.79,tank:.87,umpk:.98,rush:.6,rocket:.68,smokePop:.45};
 const cool={pkp:.026,brass:0,unclip:.1,insert:.1,load:.075,latch:.14,scatter:.1,saiga:.1,shot:.048,blast:.09,hit:.075,ping:.23,alarm:.37,success:.7,
  heli:.68,btr:.055,tank:.27,umpk:.39,rush:.6,rocket:.12,smokePop:0};
 function play(tag){
  if(!scene||!Object.hasOwn(gains,tag))return;
  if(tag==='scatter'&&scene.weapon===2)tag='saiga';
  const t=ctx.currentTime,pos=arguments[1],cam=arguments[2];
  const sceneFX=tag==='btr'||tag==='tank'||tag==='heli'||tag==='rocket'||tag==='smokePop';
  const incoming=tag==='rush'&&pos?.incoming&&Number.isFinite(pos.age);
  if(incoming&&(pos===scene.scriptedRush||pos.age>=0))return;
  if(t-(scene.lastTag[tag]??-10)<cool[tag]||scene.voices.size>=(sceneFX?18:24))return;
  let pan=null,level=gains[tag];
  if(typeof pos==='number')pan=.6*balance(pos);
  else if(pos&&cam){
   const d=separation(pos,cam),span=tag==='rocket'||tag==='umpk'?550:tag==='tank'?370:tag==='btr'?220:340;
   pan=direction(pos,cam,d);
   level*=1/(1+(d/span)**2)
  }
  if(level<.016)return;
  scene.lastTag[tag]=t;G.DrinDron?.sound(tag);
  const detune=sceneFX||tag==='brass'||tag==='pkp'||tag==='load'||tag==='scatter'||tag==='saiga'||tag==='shot'||tag==='blast';
  // A low release, a heavier magazine seat and a short latch. Reuse
  // the two mechanical samples, keeping the sound bank compact on mobile.
  const key=tag==='unclip'?'load':tag==='insert'?'latch':tag;
  const rate=tag==='unclip'?.78:tag==='insert'?(scene.weapon===2?.86:.95):
   tag==='latch'?1.42:detune?1+.055*sin(++serial*8.46):1;
  try{
   const recorded=bank['ak_'+tag];
   // The scripted approach starts closer to impact than a free-flight
   // approach. Play just the remainder, so the whistle ends at the flash.
   const offset=incoming?max(0,2.2+pos.age):0;
   const voice=makeVoice(scene,recorded?'ak_'+tag:key,false,offset?0:level,recorded?1:rate,pan,offset);
   if(incoming){
    scene.scriptedRush=pos;
    if(offset)fade(voice.gain,level,t,.012)
   }
   if(tag==='heli')fade(voice.gain,0,t+1.31,.11)
  }catch{}
 }
 function stop(){
  const g=scene;if(!g)return;
  scene=null;
  if(!g.voices.size)g.out.disconnect();
  try{
   const t=ctx.currentTime;
   fade(g.out.gain,0,t,.007);
   for(const v of g.voices)try{v.src.stop(t+.045)}catch{}
   if(ctx.suspend&&typeof setTimeout==='function')idle=setTimeout(()=>{
    idle=0;
    if(!scene&&ctx.state==='running')try{ctx.suspend()?.catch?.(()=>{})}catch{}
   },125)
  }catch{}
 }
 function setVolume(value){
  volume=clamp(value);if(scene)fade(scene.out.gain,volume,ctx.currentTime,.018)
 }
 return {start,update,play,stop,setVolume}
}
G.DronAudio={create}
})(globalThis);
