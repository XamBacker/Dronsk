// Bundle the actual flight and contact routines, not another simulation.
// The original uses a centred town and height above ground. Dronsk uses a
// 900 m square with absolute render coordinates and the camera looks down -Z.
const fs=require('node:fs'),source=id=>fs.readFileSync('Original/'+id+'.js','utf8');
function slice(s,a,b){
 const start=s.indexOf(a),end=s.indexOf(b,start+1);
 if(start<0||end<=start)throw Error('Missing source section '+a+' / '+b);
 return s.slice(start,end)
}
module.exports=function(){
 const game=source('world'),car=source('maneuvers'),shock=source('aftershock');
 const rules=slice(game,'const PI=','function random(').replace('const speed=20','let speed=20');
 const overlap=slice(car,'function overlap','function valid');
 const lift=slice(game,'const liftTime','function advance');
 const flight=slice(game,'function turnSpeed','G.Race={')
 .replace('Math.max(Math.abs(p.x),Math.abs(p.z))>350','p.x<0||p.z<0||p.x>900||p.z>900')
 .replace('if(touch.guard)','if(touch.guard&&!player.pierce)')
 .replace('guard:true,contactTime','guard:true,car,contactTime')
 .replace('function turnSpeed(current,deltaYaw,deltaPitch,pitch,dt){','function turnSpeed(current,deltaYaw,deltaPitch,pitch,dt,speed=Race.speed){')
 .replace('const maxLoss=10,','const maxLoss=Math.min(10,speed*3.6-57),');
 const check=source('contact').replace('function ground(c,out){','function ground(c,out){if(c.actor){out.ground=c.actor.y;out.gradeX=-Math.tan(c.actor.roll||0);out.gradeZ=Math.tan(c.actor.pitch||0);return out}')
 // Apply the true inverse of the drawing matrix even with simultaneous pitch and roll.
 .replace('if(c.type===8){\n    const dy=p.y-', 'if(c.type===8||c.actor){\n    const dy=p.y-')
 // The APC cage is fixed. The tank canopy turns with the turret.
 .replace('guard:top?', 'guard:type===7?')
 .replace('canopy:top&&', 'canopy:type===7&&')
 .replace('top=type===7?', 'top=(type===5||type===7)?')
 .replace('else if(top)Cameo.build', 'else if(type===5)buildAPC(body,top,false,true);else if(top)Cameo.build')
 .replace('function turn(p,pan=0){','function turn(p,pan=0,type){if(type===5)p={x:p.x,y:p.y,z:p.z-apcPivot};')
 .replaceAll(/turn\((a|probe|b),(c|old)\.pan\)/g,'turn($1,$2.pan,c.type)')
 .replace('let t=body.cast(probe,b);','let t=body.cast(probe,b);if(c.extra)t=min(t,c.type===5?c.extra.cast(start,stop):c.extra.cast(probe,b));')
 .replace('G.Contact={register','G.Contact={surface,register');
 const wreck=source('wrecks').replace('max(abs(x),abs(z))+R>359','min(x,z,900-x,900-z)<R')
 .replace('max(abs(x),abs(z))>335||Terrain.cut(x,z)<-.03||Race.clearance(x,z)<radius','min(x,z,900-x,900-z)<12||!map.verge(x,z,radius)')
 // Preserve the original draw order for the secondary explosion and
 // turret separation. Only the pickup, SUV and van can overturn.
 .replace('const flip=boosted&&random()<.75;', 'const flip=boosted&&random()<.75&&c.type<3;')
 .replace('if(c.type<6){','if(c.type<6||c.type===10){')
 .replace('if(map.plant.routes.some(a=>Drivers.nearRoute(a,{x,z},radius+3.1))||!Utilities.clear(x,z,radius)||map.yards.some(y=>!clearExit(y,{x,z})))continue;', '')
 .replace('Math.floor((z+345)/230)*3+Math.floor((x+345)/230)','Math.floor(z/300)*3+Math.floor(x/300)')
 .replace('return Drivers.scatter(out,map,rand);','return out;')
 .replace('max(abs(col.x),abs(col.z))>359','min(col.x,col.z,900-col.x,900-col.z)<1')
 .replace('max(abs(end.x),abs(end.z))>356','min(end.x,end.z,900-end.x,900-end.z)<4')
 .replace('const h=p.y-cutAt(w,p.x,p.z);','const h=p.y-(w.actor?w.actor.y-Terrain.level(p.x,p.z)-(w.actor.air?HeliFall.support(w.actor.roll||0):0):cutAt(w,p.x,p.z));');
 // The original camera, rotor and tail animation follow Dronsk's
 // airframe trajectory. It remains immutable when the clip is replayed.
 const track=source('replay');
 // Store the full gust attitude for spectator replays, even in VR. The
 // local-airframe roll convention is opposite to the first-person camera.
 const replay=track.replace(slice(track,'    const drone={x,y:y+Terrain.level(x,z),z,yaw:s.yaw','    if(force&&prev'),`    const gust=Aftershock.gust(s.cloud,s.cloud?.age,false);
    const drone={x,y:y+Terrain.level(x,z),z,yaw:s.yaw-(gust?.yaw||0),
      pitch:s.pitch+(gust?.pitch||0),roll:s.roll-(gust?.roll||0)};
`)
 .replace(slice(track,'function drift(c,drop,u)','// Use the last intact attitude'),`
function drift(c,d,u){return d.pose(u*d.time)}
function descent(c){
 const d=HeliFall.plan(c,surfaceWorld,c.climb);
 d.settled=d.settled&&min(d.body.x,d.body.z,900-d.body.x,900-d.body.z)>5;
 return d
}
`)
 .replace('const {body,sign,ground}=drop;', 'const {contact:body,sign,ground}=drop;')
 .replace('body.fragments=parts.map', 'drop.body.fragments=parts.map')
 .replace(slice(track,'  const p=drift(c,d,u),lean=', '  // Reconstruct the short plume'),`
  const p=d.pose(age),landed=age>=d.time;
  const air={...c,...p,worldY:p.y,y:p.y-Terrain.level(p.x,p.z),
    clock:c.clock+age,rotorTime:c.clock+d.time*u*(1-.38*u),
    soot:.61*(1-Math.exp(-age*3)),wreck:landed,touch:age-d.time};
`)
 .replace('if(air.wreck)air.fragments=', 'if(air.wreck&&d.settled)air.fragments=')
 .replace('cam.blast={x:a.x,y:a.worldY+1.28,z:a.z,ground:a.worldY','const strike=clip.drop.contact;cam.blast={x:strike.x,y:strike.y+1.28,z:strike.z,ground:strike.y')
 .replaceAll('AirTraffic.roof(map,','map.ceiling(')
 .replace('if(!frame)return;','if(!frame||!clip.drop)return;')
 .replace('x:c.x,z:c.z,yaw:c.yaw,type:c.type,','x:c.x,z:c.z,edgeId:c.actor?.edgeId,steer:c.actor?.steer||0,backing:c.backing,worldY:c.worldY,pitch:c.pitch,roll:c.roll,yaw:c.yaw,type:c.type,')
 .replace('p.speed=mix(v.speed,c.speed,u);','p.source=c.ref.actor;const road=u<.5?v:c;p.edgeId=road.edgeId;p.backing=road.backing;p.steer=mix(v.steer,c.steer,u);p.worldY=mix(v.worldY,c.worldY,u);p.pitch=mix(v.pitch,c.pitch,u);p.roll=mix(v.roll,c.roll,u);p.speed=mix(v.speed,c.speed,u);')
 .replace('plan:s.cars.air.plan,clock','pose:{...s.cars.air},plan:{duration:Infinity},clock')
 .replace('cars.air=replayAir(clip,age,r.air||l.air);',`cars.air=replayAir(clip,age,r.air||l.air);
  if((age<=0||!clip.drop)&&r.air){
   const b=r.air.pose,a=l.air?.pose||b;
   cars.air={...b,x:mix(a.x,b.x,u),z:mix(a.z,b.z,u),worldY:mix(a.worldY,b.worldY,u),
    yaw:a.yaw+wrap(b.yaw-a.yaw)*u,pitch:mix(a.pitch??0,b.pitch??0,u),roll:mix(a.roll??0,b.roll??0,u)};
  }`)
 .replace('if(c.type===7){','if(c.type===5||c.type===7){')
 .replace('pan:c.pan,flare:c.flare,','pan:c.pan,flare:c.flare,shotPose:c.shotPose,')
 .replace('p.flare=(right<left?', 'p.shotPose=right<left&&u<1?v.shotPose:c.shotPose;p.flare=(right<left?')
 .replace('const travel=struck?0:c.speed*age;','const travel=struck?0:c.speed*(1-Math.exp(-age*2.7))/2.7;')
 .replace('if(!flying){','if(!flying&&!car.fixed){')
 .replace('clip.views=[choose(map,clip,1),choose(map,clip,-1)]','clip.views=[choose(map,clip,1)]')
 // Leave the original visibility tests in place. In narrow streets
 // prefer a different clear viewpoint on a second viewing of this clip.
 .replaceAll('if(mark>best){best=mark;view={eye,',`if(side<0&&clip.views[0]){
        const previous=clip.views[0].eye;
        mark-=Math.max(0,1-length(eye,previous)/7)*9;
      }
      if(mark>best){best=mark;view={eye,`)
 .replace('const {eye,target,finish}=clip.views[angle%2];','const {eye,target,finish}=clip.views[angle%2]??=(clip.drop?fallView:sideView)(map,clip,-1);')
 .replace('if(!clip.drop||age<=0)return AirTraffic.sample(plan,dt);','if(age<=0)return clip.actor;')
 .replace('const size=vehicleSize[actor.type][2]','const size=vehicleSize[actor.type]?.[2]||10.6')
 .replace('Wrecks.fromCar(car);','car.fixed?null:Wrecks.fromCar(car);');
 // Scale both the sprite centres and their sizes in world space before
 // culling. No viewport, camera or time adjustments are needed for stereo.
 const impact=source('impact').replace('if(a<.006||w<.001||h<.001)return;',`
    const size=hit.scale??1;
    if(size!==1){
      x=hit.x+(x-hit.x)*size;y=hit.y+(y-hit.y)*size;z=hit.z+(z-hit.z)*size;
      w*=size;h*=size;bias*=size
    }
    a*=hit.opacity??1;
    if(a<.006||w<.001||h<.001)return;`);
 const controls=source('controls')
 .replace("'gyro','sliders','joystick'","'gyro','joystick'")
 .replace("case 'sliders':",'')
 .replace("(g.w+9)/3","(g.w+9)/2").replace("(i-1)*step","(i-.5)*step")
 .replace("'ПОЛЗУНКИ',",'')
 .replace("trackX:edge-116,trackY:45,range:119,left:null,right:null,",'')
 .replace(/\/\/ Track pointer ownership[\s\S]*?(?=function clear\(st\))/,'')
 .replace("st.left=st.right=null;",'')
 .replace("st.mode='sliders'","st.mode='joystick'")
 .replace("slide,release,spring,",'');
 const hud=source('hud')
 .replace("r.points?'КАСАНИЕ'", "r.kind==='wound'?'РАНЕНИЕ':r.points?'КАСАНИЕ'")
 .replace("'gyro','sliders','joystick'","'gyro','joystick'")
 .replace(/  function sliders\(st\)[\s\S]*?(?=  function gyroIndicator)/,'')
 .replace("s.stick.mode==='sliders'?'Два ползунка':",'')
 .replace("s.stick?.left,s.stick?.right,",'')
 .replace("if(s.stick.mode==='sliders')sliders(s.stick);\n        else if","if")
 .replace("if(s.phase==='flight'&&s.lookUp<=.07){","if(s.phase==='flight'&&s.lookUp<=.07&&!s.underlay&&!(s.jam>.02)){")
 .replace("('Счёт   '+s.score)","(s.balance==null?'Счёт   '+s.score:'Баланс   '+s.balance)")
 .replace("96,-169,19,s.result.friendly?red:lime,800","96,-169,19,s.result.friendly?red:lime,800,'center',98")
 .replace('return {draw};','return {draw,joystick,gyroIndicator};')
 // Use an explicit full turn for full circles, preserving the start angle of arcs.
 .replace('c.arc(x,y,r,start,start+end);','if(end>=TAU)c.arc(x,y,r,0,TAU);else c.arc(x,y,r,start,start+end);')
 // Retain original Vitok layout and contact/replay controls. Scope white
 // ink to the flight instruments, leaving replay and pickup palettes intact.
 .replace(slice(source('hud'),'  function charge(s,x,y){','  function playback(s){'),
    fs.readFileSync('FlightHUD.txt','utf8'))
 .replaceAll('Math.max(Math.abs(p.x),Math.abs(p.z))>310','Math.min(p.x,p.z,900-p.x,900-p.z)<40')
 .replace('const key=[s.stick?.mode','const key=[s.clock,s.delivery,s.stick?.mode')
 .replace('  function line(points',`  let wire=false;
  function outline(width){
    c.lineJoin='round';c.lineWidth=width+1.65;c.strokeStyle='#09090b';c.stroke()
  }
  function line(points`)
 .replace('if(fill){c.closePath()',`if(wire){outline(width);color=color==='#527174'?'#ffffff49':'#fff'}
    if(fill){c.closePath()`)
 .replace('if(w){c.lineWidth=w;',`if(wire){
      if(!w&&col.startsWith('rgba(17'))return;
      outline(w);col=col==='#527174'?'#ffffff49':'#fff'
    }
    if(w){c.lineWidth=w;`)
 .replace("c.fillText(String(str),x,y,max);",`if(wire){
      c.strokeStyle='#09090b';c.lineWidth=2.2;c.lineJoin='round';c.strokeText(String(str),x,y,max);c.fillStyle='#fff'
    }
    c.fillText(String(str),x,y,max);`)
 .replace('const l=x-w/2,r=x+w/2','if(wire)return;const l=x-w/2,r=x+w/2')
 .replace('c.fillStyle=color;c.fillRect(x-3,y-5,6,10);',`if(wire)block(x-3,y-5,6,10,color!=='#527174');
    else{c.fillStyle=color;c.fillRect(x-3,y-5,6,10)}`)
 .replace('c.fillRect(x-3+(i-(n-1)*.5)*11,y-8,6,16);','(wire?block:c.fillRect.bind(c))(x-3+(i-(n-1)*.5)*11,y-8,6,16);')
 .replace("if(s.phase==='menu')menu(s);","wire=s.phase==='countdown'||s.phase==='flight';if(s.phase==='menu')menu(s);")
 .replace("for(const b of list)button", "wire=false;for(const b of list)button")
 .replace('c.clearRect(0,0,canvas.width,canvas.height);','c.clearRect(0,0,canvas.width,canvas.height);if(s.underlay)s.underlay(c);')
 .replace("s.result.friendly?'СВОЯ':'+'+s.result.points","s.result.friendly?'СВОЯ':s.result.blocked?'ЗАЩИТА':'+'+s.result.points")
;
 // The artillery film uses seven staggered small bursts. Keep the
 // shared 480-card batch and one sort even when their clocks overlap.
 const effects=shock.replace('G.Aftershock={plan,','G.Aftershock={fragment,gust,plan,')
 // Ambient strikes keep their camera shake without changing flight positions.
 .replace('scene.kick=impulse(scene,state);','if(!scene.ambient)scene.kick=impulse(scene,state);')
 // In the Dronsk camera the forward yaw is PI - state.yaw. Lock the
 // outward side at the instant the wave reaches the drone, not each frame.
 .replace('at:c.age,sign:(dx*cos(state.yaw)-dz*sin(state.yaw)<0?-1:1)',
   'at:c.age,strength,sign:(dz*sin(state.yaw)-dx*cos(state.yaw)<0?-1:1)')
 .replace(slice(shock,'function roll(c,t,vr){','function advance(state,elapsed,dt){'),`
function gust(c,t,vr){
  const k=c?.kick;
  if(!k||t<=k.at||t>=k.at+tumble)return null;
  const u=(t-k.at)/tumble;
  // A fast asymmetric roll, a slight yaw away and a diminishing rise.
  // Keep the 360-degree roll on the aircraft when wearing a headset.
  const wave=sin(Math.PI*u),gain=(.64+.36*(k.strength??1))*wave*wave;
  const ease=smooth(u)+.14*wave*wave;
  return {roll:k.sign*(vr?.095*gain:2*Math.PI*ease),
    yaw:k.sign*(vr?.025:.32)*gain,pitch:(vr?.013:.19)*gain*cos(Math.PI*u)}
}
function roll(c,t,vr){return gust(c,t,vr)?.roll||0}
`)
 .replace('function sample(c,t,pos,cam,lite){','function sample(event,age,pos,cam,lite){')
 .replace('let used=0,k=0;', `let used=0,k=0;
    if(event.salvo){
      for(const hit of event.salvo)if(hit.age>=0)emit(hit,hit.age)
    }else emit(event,age);
    return flush();
    function emit(c,t){
    const small=c.size||0;`)
 .replace('      return flush();','      return;')
 .replace('    return flush();\n    function flush(){','    }\n    function flush(){')
 .replace('const depth=far+x*F[0]',`if(small){
        x*=small;y*=small;z*=small;w*=small;h*=small;bias*=small;
        id=c.slot*4+(id&3)
      }
      const depth=far+x*F[0]`)
 .replaceAll('ground(c.x+x,c.z+z)-c.y','small?0:ground(c.x+x,c.z+z)-c.y')
 .replace('low?11:20','small?(lite?3:5):low?11:20')
 .replace('low?10:19','small?(lite?3:5):low?10:19')
 .replace('low?14:25','small?(lite?5:7):low?14:25')
 .replace('low?23:37','small?(lite?7:10):low?23:37')
 .replace('low?6:10','small?(lite?3:4):low?6:10')
 .replace('low?3:4','small?2:low?3:4')
 .replace('low?44:97','small?(lite?3:6):low?44:97')
 .replace('low?6:11','small?(lite?3:4):low?6:11')
 .replace('low?3:5','small?2:low?3:5');
 return [
  'const {vehicleSize}=window;const Race=window.Race=(()=>{'+rules+lift+flight+'return {get speed(){return speed},setVelocity:v=>{speed=v},types,regular,clamp,wrap,liftTime,takeoff,turnSpeed,flight,noise}})();',
  'const Maneuvers=(()=>{const {max,min,abs}=Math;'+overlap+'return {overlap}})();',
  fs.readFileSync('HeliFall.js','utf8'),source('airtraffic'),'const {AirTraffic}=window;',check,'const {Contact}=window;',
  source('salvage').replace('G.Salvage={build,','G.Salvage={top,build,'),'const {Salvage}=window;',wreck,'const {Wrecks}=window;',
  effects,'const {Aftershock}=window;',replay,'const {Replay}=window;',impact,controls,'const {Controls}=window;',hud
 ].join('\n;')
};
