// Open, one-way paths across the town's back gardens and vacant lots.
// They can cross minor streets but never share a lane with through traffic.
(function(G){
'use strict';
const paths=[
  [[84,229],[102,216],[112,201],[125,192],[145,185],[162,186],[174,191],[194,187],[211,191]],
  [[191,169],[184,148],[182,125],[190,103],[207,90],[225,87],[247,96]],
  [[-125,269],[-106,257],[-85,258],[-65,252],[-49,254],[-38,259],[-16,253],[-2,234],[5,213]],
  [[-18,-27],[0,-19],[12,-6],[22,14],[24,29],[19,50],[7,64],[2,77]],
  [[316,13],[307,25],[303,44],[296,55],[293,78],[299,100],[310,116],[322,124]],
  [[318,222],[321,238],[319,254],[314,269],[305,280],[300,297],[288,314],[269,324],[248,322]],
  [[-216,125],[-224,111],[-236,99],[-246,80],[-258,71],[-269,67],[-287,73]],
  [[-234,-267],[-226,-248],[-212,-232],[-195,-223],[-176,-222],[-160,-227],[-150,-243],[-139,-249]],
  [[-93,-294],[-106,-297],[-122,-295],[-141,-300],[-152,-312],[-171,-319],[-191,-321],[-205,-315]],
  [[67,71],[50,85],[30,91],[15,90],[4,80],[-2,68]],
  [[18,-179],[14,-167],[-1,-150],[-14,-144],[-32,-148],[-49,-165]],
  [[-295,-315],[-282,-309],[-260,-312],[-243,-323],[-221,-322],[-206,-313]],
  [[-299,-123],[-303,-111],[-310,-101],[-316,-83],[-315,-60],[-306,-48],[-307,-26]],
  [[-142,-209],[-153,-195],[-166,-187],[-173,-177],[-176,-162],[-174,-143],[-180,-120],[-194,-101]],
  [[102,204],[87,215],[82,231],[84,248],[97,260],[115,267],[125,275]],
  [[46,-208],[63,-205],[78,-214],[99,-216],[115,-212],[132,-213],[144,-220]],
  [[-59,179],[-75,174],[-89,165],[-110,165],[-130,160],[-144,151],[-149,140]],
  [[-47,-15],[-55,-28],[-68,-36],[-84,-35],[-97,-38]],
  [[-43,38],[-40,52],[-43,66],[-42,79],[-33,89],[-18,92]],
  [[122,-318],[135,-314],[155,-301],[162,-287],[163,-273]],
  [[-267,-200],[-261,-189],[-259,-175],[-247,-159],[-243,-146],[-234,-138]],
  [[-255,317],[-264,307],[-270,291],[-277,281],[-283,258],[-281,242]],
  [[315,107],[315,122],[321,136],[318,148],[306,165]],
  [[54,292],[38,303],[27,315],[5,324]],
  [[-65,100],[-79,97],[-94,103],[-111,103],[-125,108]],
  [[148,-138],[154,-126],[157,-109],[154,-96],[157,-78]],
  [[-225,183],[-207,184],[-185,177],[-168,165]],
  [[225,146],[235,153],[258,159],[271,158],[283,166]],
  [[-277,-24],[-289,-14],[-294,-2],[-294,20],[-284,36]],
  [[-208,-31],[-209,-17],[-215,-2],[-213,15],[-216,27]],
  [[-257,178],[-269,167],[-278,149],[-281,132],[-295,115]],
  [[292,240],[310,227],[319,213],[322,192]]
];
const cache=new WeakMap();

// Validate against the actual district, including its current trees and
// fences. Only check shortlisted paths, and only once for a given layout.
function fits(map,r){
  const [width,height,length]=vehicleSize[7];
  const half=width*.5+.52,end=length*.5+.28;
  const p={},q={};
  const n=Math.ceil((r.length+2*end)/.42);
  for(let i=0;i<=n;i++){
    const t=i*(r.length+2*end)/n-end;
    r.sample(p,t);
    const u=Math.cos(p.yaw),v=Math.sin(p.yaw);
    const d=t-Race.clamp(t,0,r.length);
    if(Terrain.cut(p.x,p.z)<-.05)return false;
    for(let k=-5;k<=5;k++){
      q.x=p.x+u*k*half/5+v*d;
      q.z=p.z-v*k*half/5+u*d;
      for(let j=0;j<=7;j++){
        q.y=.17+j*(height+.15)/7;
        if(map.hit(q))return false;
      }
    }
  }
  return true;
}
function occupied(r,wrecks){
  for(const w of wrecks){
    for(const a of r.segments){
      const x=w.x-a.x,z=w.z-a.z;
      const t=Race.clamp(x*a.dx+z*a.dz,0,a.length);
      // Conservative combined hulls leave room for the open doors.
      if((x-a.dx*t)**2+(z-a.dz*t)**2<100)return true;
    }
  }
  return false;
}
function pick(map,wrecks,cars,origin,rnd){
  let checked=cache.get(map);
  if(!checked){checked=new Map();cache.set(map,checked);}
  const choices=[];
  for(let i=0;i<paths.length;i++){
    const points=paths[i];
    for(const back of [0,1]){
      const [x,z]=points[back?points.length-1:0];
      const d=Math.hypot(x-origin.x,z-origin.z);
      if(d<96||cars.some(c=>(x-c.x)**2+(z-c.z)**2<110*110))continue;
      // Most cameos should be visible in the current neighbourhood;
      // prefer the longer paths if several are available.
      const cost=rnd()*145+Math.max(0,d-147)+Math.max(0,7-points.length)*17;
      choices.push({i,back,cost});
    }
  }
  choices.sort((a,b)=>a.cost-b.cost);
  const excluded=new Set();
  for(const {i,back} of choices){
    if(excluded.has(i))continue;
    excluded.add(i);
    if(!checked.has(i)){
      const r=Race.path(paths[i],false,4);
      checked.set(i, fits(map,r)?r:null);
    }
    const route=checked.get(i);
    if(route&&!occupied(route,wrecks)){
      return Race.path(back?paths[i].slice().reverse():paths[i],false,4);
    }
  }
  return null;
}
G.Backlots={pick,lanes:()=>paths.map(nodes=>Race.path(nodes,false,4))};
})(window);
