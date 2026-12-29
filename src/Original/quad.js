// The replay's sport quad. Both meshes are static, with the propeller pivots
// encoded per vertex so a single spin uniform animates the whole rotor pass.
(function(G){
'use strict';
const X=.242,Z=.222,TAU=Math.PI*2;
const vertex=`
{
  if(aColor.a<.90){
    float hub=floor(aColor.a*5.+.01)-1.;
    vec2 side=vec2(mod(hub,2.),floor(hub*.5))*2.-1.;
    vec2 origin=side*vec2(${X},${Z});
    float angle=spin*side.x*side.y;
    float c=cos(angle),s=sin(angle);
    vertex.xz=origin+mat2(c,s,-s,c)*(vertex.xz-origin);
  }
}`;
function build(m,rotors){
  const old=m.material,oldRotor=rotors.material;
  m.material=255;
  const black='#191b1d',rubber='#24252a',edge='#505658',carbon='#333939';
  const ash='#828c8e',metal='#adc0c8',yellow='#f1c12f',red='#cc3b32';
  const {sin,cos}=Math,signs=[-1,1];
  function band(a,b,color){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      m.quad(a[i],a[j],b[j],b[i],typeof color==='string'?color:color[i%color.length]);
    }
  }
  function cap(ring,color){
    for(let i=2;i<ring.length;i++)m.tri(ring[0],ring[i-1],ring[i],color);
  }
  function cable(points,w,color){
    for(let i=1;i<points.length;i++)m.beam(...points[i-1],...points[i],w,color);
  }
  // Loft the beveled shell over arbitrary outlines in the horizontal plane.
  function shell(points,y0,y1,top,sides,bottom=black){
    const row=y=>points.map(([x,z])=>[x,y,z]);
    const a=row(y0),b=row(y1);
    band(a,b,sides);cap(a,bottom);cap(b,top);
  }
  function lathe(rows,colors,project,n=10){
    let last;
    rows.forEach(([h,r],i)=>{
      const ring=Array.from({length:n},(_,k)=>{
        const a=TAU*(k+.5)/n;
        return project(r*cos(a),h,r*sin(a));
      });
      if(i)band(last,ring,colors[i-1]);
      else cap(ring,black);
      last=ring;
    });
    cap(last,colors[rows.length-1]);
  }

  // Chamfered carbon plates sandwich a dark inset, with a bright edge that
  // stays visible when the aircraft banks against the ground.
  const plate=[[-.031,-.166],[.031,-.166],[.050,-.11],[.050,.092],
    [.031,.161],[-.031,.161],[-.050,.092],[-.050,-.11]];
  shell(plate,-.041,-.033,carbon,edge);
  shell(plate,.021,.029,edge,carbon);
  shell(plate.map(([x,z])=>[x*.6,z*.60]),-.03,.019,'#494c40','#30343a');
  for(const s of signs){
    for(const z of [-.128,-.081,.066,.099])m.box(.035*s,-.005,z,.008,.057,.008,carbon);
    m.box(.034*s,-.016,0,.009,.009,.157,'#9b955e');
    for(let i=-1;i<=1;i++)m.box(.036*s,-.005,i*.039,.011,.014,.026,black);
    m.box(.037*s,-.024,-.128,.01,.015,.017,metal);
    cable([[.035*s,-.015,.113],[.051*s,.005,.087],[.049*s,.013,.047],
      [.035*s,-.006,.010]],.005,s>0?yellow:red);
    cable([[.034*s,-.022,-.016],[.053*s,.004,-.048],[.047*s,.012,-.079],
      [.033*s,-.021,-.11]],.006,edge);
  }

  // A low-profile molded belly fairing with a dark edge and pale ochre
  // highlights. The closed lobes flow into the underside of the body.
  const contour=[[-.218,-.064,.012,.008],[-.195,-.067,.032,.018],
    [-.092,-.069,.052,.034],[.023,-.067,.059,.041],[.118,-.069,.055,.036],
    [.226,-.083,.028,.023],[.262,-.089,.015,.013],[.274,-.089,.007,.007]];
  let lastBelly;
  for(const [z,y,w,h] of contour){
    const row=Array.from({length:12},(_,i)=>[w*cos(i*TAU/12),y+h*sin(i*TAU/12),z]);
    if(lastBelly)band(lastBelly,row,['#b89a56','#d4b768','#c7aa62','#b69a50',
      '#d7bc71','#aa904e','#967d40','#7e693c','#695734','#705d38','#886d39','#ae904d']);
    else cap(row,edge);
    lastBelly=row;
  }
  cap(lastBelly,'#b99b55');
  for(const s of signs){
    m.beam(s*.045,-.037,-.085,s*.05,-.068,-.07,.009,black);
    m.beam(s*.05,-.068,-.07,s*.04,-.093,-.055,.009,black);
    // Flat diagonal bracing has a blue highlight on the upper edge.
    m.beam(s*.191,-.035,-.173,s*.191,-.035,.166,.008,'#47505b');
    m.beam(s*.191,-.03,-.173,s*.191,-.03,.166,.003,'#8ba4ab');
  }

  // Long carbon arms with a bevel, graphite bands and a small metal rim.
  for(let i=0;i<4;i++){
    const sx=(i%2)*2-1,sz=(i>>1)*2-1,x=X*sx,z=Z*sz;
    const dx=x-.026*sx,dz=z-.033*sz,span=Math.hypot(dx,dz);
    const arm=(t,y,u)=>[x+dx*(t-1)+u*dz/span,y,z+dz*(t-1)-u*dx/span];
    const section=(t,width,y)=>[arm(t,y,-width),arm(t,y,width)];
    const lower=[...section(.01,.021,-.036),...section(1,.014,-.031).reverse()];
    const upper=[...section(.01,.021,-.022),...section(1,.014,-.016).reverse()];
    m.prism(lower,upper,carbon);
    for(const s of signs){
      m.beam(...arm(.11,-.023,s*.020),...arm(.92,-.018,s*.014),.003,edge);
      m.beam(...arm(.09,-.019,s*.004),...arm(.91,-.012,s*.004),.005,s>0?'#384149':black);
    }
    for(const t of [.29,.55,.79]){
      const y=t*.008-.016,w=.024-.007*t;
      m.quad(...section(t-.021,w,y),...section(t+.021,w,y+.001).reverse(),rubber);
      m.quad(...section(t-.021,w,y+.001),...section(t-.015,w,y+.002).reverse(),edge);
    }
    const hub=(u,h,v)=>[x+u,h,z+v];
    lathe([[-.036,.017],[-.032,.029],[-.016,.031],[-.01,.021],
      [-.005,.028],[.022,.028],[.027,.023],[.03,.012],[.042,.011]],
      [rubber,carbon,edge,black,[rubber,'#373a3d',black,carbon],edge,
       [black,'#517180'],rubber,black],hub);
    lathe([[.042,.009],[.048,.008]],[edge,ash],hub,6);
    // Three curved blades, each with a slight twist and a short swept arc
    // of translucent paint behind it. The arcs share the blades' pivots.
    const label=(i+1)*51,dir=sx*sz;
    for(let blade=0;blade<3;blade++){
      const phase=blade*TAU/3+i*.437;
      const tip=(r,a,h)=>{
        const t=phase+a*dir;
        return hub(r*cos(t),h,r*sin(t));
      };
      rotors.material=label+12;
      for(let k=0;k<4;k++){
        const a=-.21-.31*k;
        rotors.quad(tip(.034,a,.036),tip(.185,a,.036),tip(.185,a-.31,.036),
          tip(.034,a-.31,.036),'#444b4d');
      }
      rotors.material=label;
      const bladeRows=[[.009,-.36,.51,.004],[.039,-.24,.16,.006],[.092,-.216,.124,.006],
        [.146,-.182,-.006,.004],[.174,-.17,-.07,.003],[.186,-.144,-.118,.001]];
      let last;
      bladeRows.forEach(([r,l,h,q],j)=>{
        const next=[tip(r,l,.039-q),tip(r,h,.039+q)];
        if(last)rotors.quad(last[0],last[1],next[1],next[0],j===5?'#5e6e75':j===4?'#41494f':'#353b40');
        last=next;
      });
    }
  }

  // Irregular charcoal wrapping tapers into the corners. The two fabric
  // bands sit proud of the surface, to remain visible even from overhead.
  const pack=(w,d,r)=>[[-w+r,-d],[w-r,-d],[w,-d+r],[w,d-r],
    [w-r,d],[-w+r,d],[-w,d-r],[-w,-d+r]];
  const ring=(w,d,r,y)=>pack(w,d,r).map(([x,z])=>[x,y,z+.016]);
  const base=ring(.04,.107,.008,.029),mid=ring(.042,.109,.011,.118);
  const top=ring(.037,.106,.011,.129).map(([x,y,z],i)=>[x,y+sin(i*1.7)*.003,z]);
  const crown=ring(.025,.092,.008,.133);
  band(base,mid,['#35373a','#53565b','#454649','#383a3f']);
  band(mid,top,['#515960','#5b6368','#515353','#414344']);
  band(top,crown,['#49515a','#66747b','#4a4b4d','#444649']);
  cap(crown,'#3b4145');cap(base,black);
  for(const s of signs){
    const z=s*.042+.016;
    m.box(0,.134,z,.077,.006,.022,black);
    for(const side of signs){
      m.box(side*.043,.079,z,.005,.098,.021,rubber);
      m.beam(side*.043,.124,z,side*.037,.134,z,.012,black);
      m.box(side*.036,.139,z,.011,.005,.026,edge);
      m.box(side*.044,.074,z+.01,.004,.092,.002,edge);
    }
  }
  m.box(0,.076,.125,.043,.065,.003,black);
  m.box(0,.074,.127,.032,.053,.002,rubber);

  // Hooded glass camera with an off-axis sky glint, framed on both sides.
  m.box(0,-.006,.137,.044,.039,.037,rubber);
  for(const s of signs){
    m.beam(s*.032,-.032,.138,s*.027,.021,.138,.014,edge);
    m.beam(s*.033,-.032,.151,s*.029,.021,.151,.006,ash);
    for(let k=0;k<3;k++)m.box(s*(.04-.001*k),-.019+k*.009,.138,.005,.004,.007,black);
  }
  lathe([[.153,.014],[.162,.017],[.166,.018],[.17,.016],[.171,.014],
    [.173,.011],[.175,.009],[.176,.006]],
    [carbon,metal,rubber,edge,black,'#293b45','#23323a','#101419'],(x,z,y)=>[x,y-.006,z],12);
  m.tri([-.009,-.004,.176],[-.003,-.003,.177],[-.004,.002,.177],'#a2c2d5');

  // Curved lead, marker lights and a white cap for a readable chase view.
  for(const s of signs){
    cable([[s*.006,.114,-.088],[s*.008,.13,-.116],[s*.009,.128,-.136],
      [s*.008,.106,-.149],[s*.005,.067,-.145]],.005,s<0?red:black);
    m.box(s*.023,-.009,-.156,.017,.024,.016,carbon);
    m.box(s*.023,-.009,-.165,.013,.008,.004,'#e74b28');
    m.beam(s*.022,-.02,-.147,s*.013,.025,-.199,.007,carbon);
    m.beam(s*.022,.012,-.145,s*.012,.029,-.196,.006,edge);
  }
  m.box(0,.05,-.145,.024,.039,.021,black);
  m.box(0,.05,-.145,.026,.019,.023,yellow);
  m.box(0,.022,-.195,.029,.012,.015,carbon);
  cable([[0,.022,-.193],[0,.055,-.214],[0,.094,-.232],[0,.131,-.24],
    [0,.163,-.241],[0,.193,-.236],[0,.223,-.222]],.0035,carbon);
  m.beam(0,.024,-.195,0,.037,-.202,.009,'#d7c784');
  lathe([[-.012,.013],[-.008,.021],[.003,.024],[.009,.021],[.015,.013]],
    ['#929d9f','#d3d9d7','#fcfaf2','#ffffff','#ffffff'],
    (x,y,z)=>[x,.228+.93*y-.36*z,-.221+.36*y+.93*z],12);
  m.material=old;rotors.material=oldRotor;
}
G.Quad={build,vertex,lean:.18,nose:.176};
})(window);
