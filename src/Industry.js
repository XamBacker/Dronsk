(function(G){
'use strict';
// All positions refer to the current plan in metres, not to the pixel grid.
function local(s,u,v){
  return [s.x+u*Math.cos(s.angle)-v*Math.sin(s.angle),s.y+v*Math.cos(s.angle)+u*Math.sin(s.angle)];
}
function prepare(p){
  if(p.industrialGates)return p;
  const site=t=>p.sites.find(s=>s.type===t),xy=(x,y)=>[x+100,y+100];
  const lane=(...pts)=>p.roads.push({i:3,pts});
  const cargo=site('cargo'),radio=site('radio'),construction=site('construction');
  const gable=(s,side,v)=>local(s,side*s.w/2,v);
  // Keep the crossing segments exactly square to their respective overhead spans.
  for(const [type,x,y] of [['plant',90,501],['works',608,102],['hangars',505,507]]){
    const s=site(type),street=p.roads.find(r=>r.pts[0][0]===100+x&&r.pts[0][1]===100+y);
    if(street)street.pts.splice(1,street.pts.length-2,gable(s,-1,0),gable(s,1,0));
  }
  // A station-side road between the administration building and the parked wagons.
  cargo.lane=9.2;
  lane(xy(404,602.16),gable(cargo,1,cargo.lane),gable(cargo,-1,cargo.lane),xy(447,768),xy(457,773),xy(496.5,772));
  // The tower has its own fenced site. Its original axis and the local approach stay fixed.
  radio.w=48; radio.h=42; radio.lane=12;
  const southRoad=p.roads.find(r=>r.pts.some(([x,y])=>x===741&&y===309));
  if(southRoad)southRoad.pts[southRoad.pts.length-1]=xy(647.2,220.65);
  lane(xy(575,204),gable(radio,-1,12),gable(radio,1,12),xy(650.88,205));
  lane(xy(275.3,30),xy(303,35),gable(construction,-1,0),gable(construction,1,0),xy(428.16,38.75));
  const crane=p.high.find(h=>h.type==='construction');
  if(crane){
    crane.v=local(construction,-9,10.5);
    crane.targets=[local(construction,0,-8),local(construction,28,-18)];
  }
  const mast=p.high.find(h=>h.type==='radio');
  if(mast)mast.targets=[local(radio,14,1),local(radio,2,-13)];
  const office=p.high.find(h=>h.type==='cargo');
  if(office){
    office.v=local(cargo,44,21.6);
    office.targets=[local(cargo,-11,21),local(cargo,14,21)];
  }
  // The launch marker used to obscure the east portal of the elevator.
  p.yards[7]=local(site('elevator'),0,0);
  const portalTypes={
    plant:['gate','heat'],works:['gas','gate'],cargo:['gate','gate'],radio:['gate','gate'],
    mine:['gate','gate'],construction:['gate','gate'],hangars:['heat','gate'],elevator:['gate','gate']
  };
  p.industrialGates=[];
  for(const [type,types] of Object.entries(portalTypes)){
    const s=site(type);
    for(const sign of [-1,1]){
      const u=sign*(s.w/2-1.1),v=s.lane||0,kind=types[+(sign>0)];
      p.industrialGates.push({site:type,kind,sign,angle:s.angle,q:local(s,u,v)});
    }
  }
  // The short pipe spans and the network layer share their exact centre lines.
  const plant=site('plant'),hangars=site('hangars'),works=site('works');
  p.heat[0].splice(0,1,local(plant,34,8),local(plant,46.9,8),local(plant,46.9,-12));
  p.heat.push([xy(539,538),local(hangars,-51.9,28),local(hangars,-51.9,-10),local(hangars,-43,-10)]);
  const plantGas=p.gas.find(route=>route.some(([x,y])=>x===716&&y===240));
  if(plantGas){
    const j=plantGas.findIndex(([x,y])=>x===716&&y===240);
    plantGas.splice(j,2,local(works,-55.9,38),local(works,-55.9,-17));
  }
  function foundry(p,site,local,lane){
    // Keep the original mouth of each service street. The internal lanes use
    // the same local datum as the 3D machinery, including the rotated CHP.
    function network(s,west,east,main,branches,holes){
      const xy=([u,v])=>local(s,u,v);
      const old=p.roads.find(r=>r.i===3&&r.pts[0][0]===west&&r.pts[0][1]===east);
      old.pts.splice(2,0,...main.map(xy));
      old.serviceSite=s.type;
      for(const path of branches){
        lane(...path.map(xy));
        Object.assign(p.roads.at(-1),{serviceSite:s.type,serviceBranch:true});
      }
      s.breaches=holes;
    }
    // Cranes on the south rail apron, parallel path beneath both shop
    // cranes on the north. There is deliberately no link across the wrecks.
    network(site('works'),708,202,
      [[-46.5,0],[-46.5,21.5],[16.5,21.5],[16.5,0],[49,0]],[
        [[-46.5,0],[-46.5,-22],[49,-22],[49,0]],
        [[49,-22],[49,-65.2]],
        [[16.5,21.5],[16.5,54.1]]
      ],[[49,-40],[16.5,40]]);
    // Cross the two open basins below the shells and curve between the tank
    // farm and the low damper house. The boiler sheds serve the western road.
    network(site('plant'),190,601,
      [[-38,0],[-38,-22],[18.5,-22],[18.5,-7],[25.5,0],[37,0]],[
        [[-38,-22],[-38,-57.85]],
        [[-73.2,27],[37,27],[37,0]]
      ],[[-38,-42],[-48,27]]);
    // Two arched hangars share a north-south door line. The covered
    // loading bay in the centre is transverse to the older sheds.
    network(site('hangars'),605,607,
      [[-32,0],[-23,0],[-18,6],[-18,11],[18,11],[18,6],[24,0],[32,0]],[
        [[-32,-48.6],[-32,0],[-32,71.5]],
        [[32,-49.6],[32,0]]
      ],[[-32,-37],[-32,37],[32,-37]]);
  }
  function services(p,site,local,lane){
    // Keep service roads in parcel coordinates so end gates, overpasses
    // and the gaps on the long sides stay aligned when a site rotates.
    function yard(s,from,via,branch,opening){
      const xy=([u,v])=>local(s,u,v);
      const old=p.roads.find(r=>r.pts.some(([x,z])=>x===from[0]&&z===from[1]));
      const idx=old.pts.findIndex(([x,z])=>x===from[0]&&z===from[1]);
      let road=old;
      if(s.type==='mine'){
        // Keep the two public approaches at their original speed and width.
        const tail=old.pts.splice(idx+1);
        p.roads.push({i:1,pts:tail});
        lane(old.pts.at(-1),tail[0]);
        road=p.roads.at(-1);
      }
      road.pts.splice(s.type==='mine'?1:idx+1,0,...via.map(xy));
      road.serviceSite=s.type;
      lane(...branch.map(xy));
      Object.assign(p.roads.at(-1),{serviceSite:s.type,serviceBranch:true});
      s.breaches=[opening];
    }
    const mine=site('mine'),elevator=site('elevator');
    // Cut across the winding house and beneath the trestle of the mine.
    yard(mine,[191,763],
      [[33,0],[25,5.3],[-10,5.3],[-22,-4.3],[-30,-4.3],[-36,0]],
      [[23,5.3],[23,-40.3]],[23,-34]);
    // The pickup stop is on the old loading apron by the silo.
    yard(elevator,[334,655],
      [[-30,0],[-24,-3.3],[-19,-3.3],[-8,0],[0,0],[10,0],[17,-3.6],[25,-3.6],[32,0]],
      [[-23,-3.3],[-23,46.6]],[-23,28]);
    // The long straight between parked wagons and the warehouse is
    // diverted around stacked containers and under the loading canopy.
    yard(cargo,local(cargo,cargo.w/2,cargo.lane),
      [[29,9.2],[19,15.4],[8,15.4],[-1,10],[-33,8.4],[-53,8.4],[-62,9.2]],
      [[-42,8.4],[-42,67.1]],[-42,30.5]);
    yard(radio,local(radio,-radio.w/2,radio.lane),
      [[-17,12],[-12,9.5],[-7,9.5],[4,15.8],[13,15.8],[19,12]],
      [[10,15.8],[10,30.2]],[10,21]);
    // The centre of the north opening is exactly between the second
    // and third columns of the unfinished housing frame.
    yard(construction,local(construction,-construction.w/2,0),
      [[-33,0],[-27,-4.4],[-15,-4.4],[-6,0],[4,8.5],[15,8.5],[25,0]],
      [[-21.35,-4.4],[-21.35,-42.9]],[-21.35,-33]);
    p.high.find(g=>g.type==='mine').targets[1]=local(mine,31,-6.8);
  }
  // House lots follow the public street fronts laid out before internal access roads.
  // Keep the same point references so snapped intersections stay aligned.
  p.frontages=p.roads.map(r=>r.i===0?r:{i:r.i,pts:r.pts.slice()});
  foundry(p,site,local,lane);
  services(p,site,local,lane);
  // Vehicle shells are separate from baked concrete and freight so the
  // level, replay, smoke sources and the modern aerial all use the same poses.
  p.blockade=[
    [-15,-1,.25,3],[-10,1.8,.86,0],[-4,-.5,-.36,5],
    [-36,-1,-.38,3],[-30.5,1.6,.53,5],[-25.65,-2.96,-.54,0],
    [2.4,-3.3,1.18,3],[7.95,2.1,.37,0],[-17.85,6.45,1.16,0]
  ].map(([u,v,yaw,kind])=>{
    const [x,z]=local(works,u,v);
    return {x,z,kind,yaw:yaw+works.angle,birth:-60,static:true,blockade:true}
  });
  works.obstacles=[
    ['bin',-21,.95,6.05,2.45,1.18],['bin',.85,4.35,6.05,2.45,-.29],
    ['beam',-27.9,6.55,5.7,1.8,.12],['beam',9.4,-5.7,4.6,1.8,-.25],
    ['slab',-40.8,3.55,3.2,.84,1.33],['slab',-40.35,.04,3.2,.84,1.62],
    ['slab',-33.8,-5.75,3.2,.84,.17],['slab',-30,-5.28,3.2,.84,.03],
    ['slab',-9.75,-2.75,3.2,.84,-1.34],['slab',-5.7,5.6,3.2,.84,-.19],
    ['slab',11.3,.14,3.2,.84,1.45],['slab',10.64,-3.12,3.2,.84,1.95]
  ];
  // Two independent pairs. Connect the basins to solid wall bays, not
  // the open ends of the boiler sheds. The bend is mitred for each pipe.
  plant.circuits=[[-25,-13,-.45,1.29],[4,14,2.4,1.48]].map(([x,X,v,rise])=>{
    const line=off=>[[x+off,-12.7],[x+off,v-off],[X+off,v-off],[X+off,18.93]];
    return {rise,axes:[line(-.71),line(.71)],supports:[
      [x,-8,0],[x,v-2.2,0],[x+2.6,v,1],[X-2.6,v,1],
      [X,v+2.32,0],[X,8.35,0],[X,14.4,0],[X,17.4,0]
    ]}
  });
  return p;
}
function draw(c,p){
  const ink='#46463e',paper='#f7f1d8',shadow='#38332745';
  function rect(x,y,w,h,body,stroke,lw=.6) {
    c.fillStyle=body;c.fillRect(x-w/2,y-h/2,w,h);
    if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.strokeRect(x-w/2,y-h/2,w,h)}
  }
  function line(a,b,col,w){
    c.beginPath();c.moveTo(...a);c.lineTo(...b);c.strokeStyle=col;c.lineWidth=w;c.stroke();
  }
  function headroom(){
    // Concrete portal, turquoise metal fascia and a small checkpoint cabin.
    rect(1.6,.6,3.8,15.2,shadow);
    for(const side of [-1,1]){
      rect(0,side*6.2,3.6,3.1,'#b3b0a7',ink,.85);
      rect(0,side*6.2,1.8,2,'#696b6b',ink,.45);
      line([-1.9,side*4.8],[1.9,side*4.8],paper,1);
    }
    rect(-2,-9.6,5.1,4.7,shadow);
    rect(-3,-10.7,5.2,4.9,'#457c76',ink,.8);
    rect(-3,-10.7,3.8,3.4,'#7eaca1',ink,.52);
    rect(-3,-8.55,3,.6,paper);
    rect(0,0,2.4,16.3,'#bcbdb3',ink,.79);
    rect(.47,0,1.27,13.4,'#256d60');
    for(let i=-5;i<6;i+=2)rect(.5,i,.72,1.2,'#85c4a8');
  }
  function pipe(kind){
    const gas=kind==='gas',dark=gas?'#14665a':'#934e28',stripe=gas?'#aff1cc':'#ffd197';
    rect(1.6,.4,4.9,14.4,shadow);
    for(const side of [-1,1]){
      rect(0,side*6.8,5.8,2.4,'#b5b2a1',ink,.95);
      rect(0,side*6.8,4.6,1.6,'#6f7067');
    }
    for(const i of [-1.34,1.34]){
      line([i,-7.4],[i,7.4],dark,2.54);
      line([i-.2,-7.4],[i-.2,7.4],stripe,.96);
      for(const side of [-1,1]){
        rect(i,side*6.9,2.7,1.65,dark);
        rect(i,side*6.9,2.1,.56,stripe);
      }
    }
  }
  const crane=p.sites.find(s=>s.type==='construction');
  if(crane&&G.CitySites)CitySites.draw(c,crane,true);
  for(const a of p.industrialGates||[]){
    c.save();c.translate(...a.q);c.rotate(a.angle);c.scale(a.sign,1);c.lineCap='butt';c.setLineDash([]);
    if(a.kind==='gate')headroom();else pipe(a.kind);
    c.restore()
  }
}
G.CityIndustry={prepare,draw};
})(globalThis);
