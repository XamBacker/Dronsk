(function(G){
  'use strict';
  function prepare(p){
    if(p.sites.some(s=>s.type==='slab'))return;
    const loc=(x,y)=>[x+100,y+100];
    const local=(s,u,v)=>[s.x+u*Math.cos(s.angle)-v*Math.sin(s.angle),s.y+v*Math.cos(s.angle)+u*Math.sin(s.angle)];
    // The existing east-west lane is maintained through each lot.
    // Two perpendicular gates lead to the streets on its opposite sides.
    function square(name,x,y,width,angle,front,back,west,east,yard,lateral){
      const s=p.sites.find(t=>t.name===name);
      const old=p.roads.find(r=>r.i===3 && r.pts.some(([a,b])=>Math.hypot(s.x-a,s.y-b)<3));
      if(!old)throw Error('Missing courtyard road '+name);
      Object.assign(s,{x:x+100,y:y+100,w:width,h:width,angle,through:true,square:true});
      const center=local(s,0,0);
      old.pts=[local(s,west,0),center,local(s,east,0),...old.pts.slice(3)];
      p.roads.push({i:3,pts:[local(s,0,front),center.slice(),local(s,0,back)]});
      if(yard!=null)p.yards[yard-1]=local(s,lateral,0);
    }
    // Give the block opposite the southern courtyard enough frontage.
    const side=p.roads.find(r=>r.i===2 && r.pts[0][0]===227 && r.pts[0][1]===656);
    if(side)side.pts=[loc(134,554),loc(154,648)];
    square('Дворы',173.5,120,62,0,-48,70,-36,45,2,-10);
    square('Южный двор',182,592,62,-.265,-56,46,-39,41,6,10);
    square('Панельки',542,610,54,.26,-43,36,-32,37);
    function slab(name,x,y,angle,w,flavor) {
      p.sites.push({type:'slab',name,x:x+100,y:y+100,w,h:24,angle,flavor,anchor:[0,-6],targetsLocal:[[-8,5],[8,5]]});
    }
    slab('Дом напротив двора 2',122,134,-1.607,26,0);
    slab('Дом напротив двора 6',122.5,581,-1.78,28,2);
    slab('Панельки · южный дом',525.9,659.9,-2.993,44,1);
    slab('Панельки · восточный дом',592,637.8,1.851,26,0);
  }
  // One plan for the physical hulls, the map and its portal symbols. Keep
  // the arch axes fixed as a property of the road graph. Shorten the
  // perpendicular rows at their gables so the four corners stay open.
  function wings(s){
    const x=s.w/2-6.3,z=s.h/2-6.3,d=9.6,style=s.flavor||0;
    const out=[];
    for(const k of [-1,1]){
      const gap=s.w<58?(k<0?3.35:3.55):3.6+((style+1)*(k+2)%5)*.15;
      const run=s.h/2-2.5-((style+1)*(k+3)%5)*.47;
      const vertical={x:k*x,z:0,turn:-k*Math.PI/2,half:run,side:true};
      const across={x:0,z:k*z,turn:k<0?Math.PI:0,half:x-d/2-gap,side:false,gap};
      for(const row of [vertical,across]){
        row.depth=d;row.sign=k;
        row.street=9.25;
        row.open=row.side||!!s.through;
        row.portal=row.open?(row.street/2+1.91)/1.5*.70:0;
        // Remove one facade bay per side, without moving the arch, the road
        // or the other wings. Let each house retain its original bay rhythm.
        if(row.open){
          row.bays=2+Math.max(0,Math.round((row.half-14.52)/3.45));
          row.pitch=Math.min(3.45,(row.half-row.portal)/(row.bays+1));
          row.half-=row.pitch;
          if(!row.side)row.gap+=row.pitch
        }
        out.push(row)
      }
    }
    return out
  }
  G.CityCourts={prepare,wings};
})(globalThis);
