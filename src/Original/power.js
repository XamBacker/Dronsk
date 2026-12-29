// A single skyline landmark shared by the two eyes. All lengths are game units.
(function(G){
'use strict';
const sites=[-326,-250,-164,-83,-3,79,161,241,322].map(x=>({x,z:x}));
// Keep the line's route and tower spacing fixed. All local dimensions,
// including wire sag and collision radii, share one visual scale.
const scale=.8;
const tiers=[[1.35,2.95],[5.6,2.39],[10.45,1.81],[15.4,1.31],[20.1,.88],
             [24.6,.68],[29.1,.55],[33.6,.43]];
const signs=[-1,1],k=Math.SQRT1_2;
const steel='#686862',dark='#383c3b',oxidised='#82503a',light='#919187';
const link='Опора ЛЭП',cable='Провод ЛЭП';
const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
function build(m,world){
  const level=Terrain.level,spans=[],old=m.material;
  const rel=([x,y,z])=>[x,y-level(x,z),z];
  // Thin, double-sided intersecting strips keep a visible silhouette edge-on.
  // Endpoints are formed in world space before undoing the mesh's terrain lift.
  function strip(a,b,axis,col){
    const shift=(p,s)=>rel([p[0]+s*axis[0],p[1]+s*axis[1],p[2]+s*axis[2]]);
    m.quad(shift(a,-1),shift(a,1),shift(b,1),shift(b,-1),col);
  }
  function girder(a,b,w,col){
    w*=scale;
    const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2];
    const l=Math.hypot(x,z),c=l?x/l:k,s=l?z/l:k,t=w/Math.hypot(l,y);
    strip(a,b,[-s*w,0,c*w],col);
    strip(a,b,[c*y*t,-l*t,s*y*t],dark);
    world.line(...rel(a),...rel(b),w,link);
  }
  function tower({x,z},index){
    const base=level(x,z),arms=[];
    const p=(u,h,v=0)=>[x+k*scale*(u+v),base+scale*h,z+k*scale*(v-u)];
    const ring=(y,r)=>[p(-r,y,-r),p(r,y,-r),p(r,y,r),p(-r,y,r)];
    let last;
    for(const [j,[height,radius]] of tiers.entries()){
      const row=ring(height,radius);
      for(let i=0;i<4;i++){
        const next=(i+1)%4;
        const age=(i*3+j+index)%7;
        if(!last){
          const [fx,fy,fz]=row[i],h=fy-level(fx,fz);
          // Separate plinths step down the hillside under a level frame.
          const pad=(r,y)=>[[r,0],[0,r],[-r,0],[0,-r]].map(([u,v])=>rel([fx+u*scale,fy+y,fz+v*scale]));
          m.prism(pad(.91,-h-.42*scale),pad(.91,0),'#898479');
          world.solid(fx,h*.5,fz,1.29*scale,h,1.29*scale,link,Math.PI/4);
          m.prism(pad(.59,0),pad(.59,.13*scale),'#645043');
        }else{
          girder(last[i],row[i],j<4?.147:.11,age===1?oxidised:steel);
          girder(last[i],row[next],.076,age<2?oxidised:light);
          girder(last[next],row[i],.071,age===4?oxidised:steel);
        }
        girder(row[i],row[next],.089,age===0?oxidised:steel);
      }
      last=row;
    }
    // A long middle tier breaks up the outline. Two open trusses per arm
    // leave daylight visible between the upper and lower chords.
    for(const [j,reach] of [5.45,7.17,5.25].entries()){
      const [h,r]=tiers[j+5];
      for(const side of signs){
        const tip=p(side*reach,h),mount=p(side*reach,h-1.6);
        for(const face of signs){
          const [nextH,nextR]=tiers[j+6]||[36.3,0];
          const a=p(side*r,h,face*r);
          const b=blend(a,p(side*nextR,nextH,face*nextR),1.55/(nextH-h));
          const mid=blend(a,tip,.46),high=blend(b,tip,.677);
          girder(a,tip,.11,steel);girder(b,tip,.092,light);
          girder(b,mid,.064,oxidised);girder(mid,high,.064,steel);
        }
        // Ribbed glass suspension strings, in a faded blue-green glaze.
        girder(tip,mount,.057,dark);
        for(let l=0;l<5;l++){
          const y=h-.3-l*.239,u=side*reach,co=l%2?'#607976':'#82948a';
          const rim=[p(u-.203,y),p(u,y,.203),p(u+.203,y),p(u,y,-.203)];
          const top=rel(p(u,y+.112));
          for(let i=0;i<4;i++)m.tri(top,rel(rim[i]),rel(rim[(i+1)%4]),co);
        }
        arms.push(mount);
      }
    }
    const peak=p(0,36.3);
    for(const from of last)girder(from,peak,.092,steel);
    arms.push(peak);
    return arms;
  }
  m.material=0;
  const anchors=sites.map(tower);
  m.material=9; // Like the village wires, skip the low-resolution shadow pass.
  for(let i=1;i<anchors.length;i++){
    const wires=[];
    for(const [j,b] of anchors[i].entries()){
      const a=anchors[i-1][j],dx=b[0]-a[0],dz=b[2]-a[2];
      const length=Math.hypot(dx,dz),steps=Math.ceil(length/6);
      const sag=scale*length*(j===6?.019:.031),r=scale*(j===6?.043:.064);
      const path=[];
      let prev=a;
      for(let l=0;l<=steps;l++){
        const u=l/steps;
        const cur=[a[0]+dx*u,a[1]+(b[1]-a[1])*u-sag*4*u*(1-u),a[2]+dz*u];
        if(l){
          strip(prev,cur,[k*r,0,-k*r],'#2a2927');
          strip(prev,cur,[0,r,0],'#25262a');
          // The visual strand is straight within this interval. Follow the
          // change in relative height when the ground beneath it curves.
          let start=rel(prev);
          for(let n=1;n<=3;n++){
            const end=rel(blend(prev,cur,n/3));
            world.line(...start,...end,r,cable);start=end;
          }
        }
        const [x,y,z]=rel(cur);path.push({x,y,z});
        prev=cur;
      }
      wires.push(path);
    }
    spans.push({from:sites[i-1],to:sites[i],wires});
  }
  m.material=old;
  world.power={sites,spans};
}
G.PowerLine={sites,build};
})(window);
