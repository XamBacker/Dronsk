// Street-level insertions into occupied, intact ground-floor bays. All
// offsets are local to the original facade, with positive depth outward.
(function(G){
'use strict';
const {sin,cos,min}=Math;
const iron='#414645',stone='#928d81',black='#242525',paper='#c7bfa6';
// Enamel, faded facing, base tiles, edge trim, surviving sign paint.
const schemes=[
  ['#33726c','#95ada0','#475e59','#d6d2b9','#d9cdab'],
  ['#9a5837','#ccac7a','#825742','#edc591','#e8bf82'],
  ['#873b32','#b5977c','#6f4640','#d3c7ac','#ddb98c'],
  ['#375675','#83928e','#41515a','#bcb7a4','#bac6bb'],
  ['#557b88','#b4b6a2','#687269','#ddd8c3','#d6d7bf']
];
// Storefronts occupy one continuous group of window bays, clear of the
// stairs of neighbouring flats. The first six retain their own pitched roof.
const sites=[
  ['cottage',53,1],['cottage',118,2],['cottage',136,3],['cottage',128,0],
  ['cottage',108,4],['cottage',54,2],
  ['panel',20,2,2.25,10.98],['panel',45,0,-4.88,9.23],['panel',58,3,-11.98,1.31],
  ['wing',1,3,-.24,10.28],['wing',6,1,-2.84,10.38],['wing',9,4,.21,13.8],
  ['slab',16,4,-9.88,3.98],['slab',51,0,-11.74,-2.46]
];
const hasStorefront=(id,building='wing')=>sites.some(([kind,i])=>kind===building&&i===id);
function build(m,world,surface){
  const shops=world.shops=[];
  for(const [kind,id,style,left,right] of sites){
    const a=kind==='wing'?world.courts.wings[id]:world.lots[id];
    if(!a)continue;
    const rural=kind==='cottage',panel=kind==='panel';
    const yaw=a.yaw,c=cos(yaw),s=sin(yaw),w=rural?a.w-.64:right-left,L=w*.5;
    const u=rural?0:(left+right)*.5,depth=a.d*.5;
    const x=a.x+c*u-s*depth,z=a.z-s*u-c*depth;
    const grade=Terrain.level(a.x,a.z);
    const front=rural?.55:panel?1.88:kind==='slab'?1.76:1.39;
    const inset=rural?front:kind==='wing'?.51:.68;
    const p=(u,y,v)=>{
      const X=x+u*c-v*s,Z=z-u*s-v*c;
      // A plinth takes up the slope instead of tilting the panes.
      return [X,rural?y:grade+y-Terrain.level(X,Z),Z];
    };
    // These are scenery only. A reserved line of sight or a new rail spur
    // takes priority over placing the storefront.
    if(!Rail.clear(x,z,L+front+.28))continue;
    let blocked=false;
    for(let i=0;i<=w+.5;i+=.5){
      const [X,,Z]=p(min(L,i-L),1,front+.29);
      if(Race.clearance(X,Z)<1.07||!Utilities.clear(X,Z,.39)||
        world.plant.routes.some(r=>Drivers.nearRoute(r,{x:X,z:Z},3.7)))blocked=true;
    }
    if(blocked)continue;
    let seed=id*3331+style*4177;
    const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const [paint,faded,base,trim,chalk]=schemes[style];
    const top=panel?3.29:kind==='wing'?3.16:3.03;
    const band=top-.367;
    const rec={kind,id,x,z,yaw,w,style,front,inset};
    shops.push(rec);
    function rect(x,y,b,h,t,col){
      m.quad(p(x-b/2,y-h/2,t),p(x+b/2,y-h/2,t),p(x+b/2,y+h/2,t),p(x-b/2,y+h/2,t),col);
    }
    function slash(x,y,u,v,b,t,col){
      const f=b*.5/Math.hypot(u-x,v-y),dx=(v-y)*f,dy=(x-u)*f;
      m.quad(p(x-dx,y-dy,t),p(x+dx,y+dy,t),p(u+dx,v+dy,t),p(u-dx,v-dy,t),col);
    }
    function box(x,y,z,b,h,d,col,label){
      const ring=v=>[p(x-b/2,v,z-d/2),p(x+b/2,v,z-d/2),p(x+b/2,v,z+d/2),p(x-b/2,v,z+d/2)];
      m.prism(ring(y-h/2),ring(y+h/2),col);
      if(label)world.solid(...p(x,y,z),b,h,d,label,yaw);
    }
    const bays=rural?5:Math.max(4,Math.round(w/2.26));
    const step=(w-.58)/bays,door=kind==='wing'?bays-2:rural?2:id%2?1:bays-2;
    const center=i=>(i+.5-bays*.5)*step;
    const entrance=center(door),head=top-.79;
    rec.entrance=entrance;rec.doorWidth=step;
    // The full-depth masonry and collision boxes stop at both jambs.
    // The shop door sits back from the two glazed bays on a short landing.
    const bottom=rural?-.1:-.42;
    function plinth(l,r,t){
      const size=r-l,u=(l+r)/2;
      box(u,(top+bottom)/2,t/2,size,top-bottom,t,faded,'Магазин');
      rect(u,.29,size,.85,t+.016,base);
      rect(u,.105,size,.22,t+.027,iron);
      rect(u,.66,size,.08,t+.036,trim);
      for(let j=l+.16;j<r;j+=.55)rect(j,.42,.023,.404,t+.039,iron);
    }
    const l=entrance-step/2,r=entrance+step/2;
    plinth(-L,l,front);plinth(l,r,inset);plinth(r,L,front);
    if(!rural){
      // A continuous narrow roof edge follows the stepped glass facade.
      const span=front-inset;
      box(entrance,top-.38,inset+span/2,step,.76,span,paint,'Вывеска');
      m.flat(...p(0,top+.018,front*.5),w+.08,front+.17,'#595954',yaw);
      rect(0,top-.026,w+.1,.079,front+.11,iron);
      function side(u,normal,back){
        const z0=back+.08,z1=front-.046;
        const q=(z,y,d)=>p(u+normal*d,y,z);
        const panel=(a,b,y,Y,d,color)=>m.quad(q(a,y,d),q(b,y,d),q(b,Y,d),q(a,Y,d),color);
        panel(back,front,-.15,.72,.012,base);
        panel(back,front,.62,.695,.026,trim);
        panel(z0,z1,.733,head,.017,iron);
        panel(z0+.045,z1-.035,.766,head-.04,.03,trim);
        panel(z0+.11,z1-.11,.819,head-.107,.046,back>.25?'#303a3f':'#48585b');
        m.tri(q(z0+.105,head-.39,.055),q(z1-.128,head-.39,.055),
          q(z1-.128,.92,.055),back>.25?'#414d4c':'#65706c');
        panel(z0,z1,head-.375,head-.31,.067,trim);
        panel(z0,z1,1.03,1.09,.064,iron);
        if(z1-z0>1.16)panel((z0+z1)/2-.035,(z0+z1)/2+.035,.73,head,.068,trim);
        panel(0,front,head+.05,top,.013,paint);
        panel(back,front,top-.08,top,.03,iron);
      }
      side(-L,-1,.075);side(L,1,.075);
      side(l,1,inset);side(r,-1,inset);
      for(const u of [-L+.126,L-.126])rect(u,1.55,.085,1.77,front+.054,iron);
    }
    for(let i=0;i<bays;i++){
      const u=center(i),d=step-.135,edge=u-d*.5;
      const isDoor=i===door,low=isDoor?.2:.73,h=head-low,mid=(low+head)*.5;
      const cracked=!isDoor&&(i+id)%4===1;
      const face=isDoor?inset:front;
      rect(u,mid,d+.11,h+.075,face+.037,iron);
      rect(u,mid,d,h,face+.054,trim);
      rect(u,mid,d-.15,h-.15,face+.073,cracked?black:['#384147','#465657','#343d3d'][(i+style)%3]);
      rect(u,head-.349,d,.067,face+.115,trim);
      if(isDoor){
        rect(u,.51,d-.06,.58,face+.09,paint);
        rect(u,mid,.11,h,face+.102,trim);
        rect(u-.186,1.16,.061,.41,face+.13,'#c7c0a3');
        rect(u+.186,1.16,.061,.41,face+.13,'#c7c0a3');
        // One curling notice in a window, its ink almost washed away.
        rect(u+.39,1.58,.36,.48,face+.13,paper);
        for(let l=0;l<3;l++)rect(u+.39,1.7-l*.065,.29-l*.03,.027,face+.148,'#625f55');
      }else if(cracked){
        for(let j=0;j<4;j++){
          const a=edge+.1+j*(d-.2)/4,b=a+(d-.2)/4;
          m.tri(p(a,head-.39,front+.12),p(b,head-.39,front+.12),
            p(b-rnd()*.41,head-.5-rnd()*.68,front+.12),'#808987');
        }
        for(const sig of [-1,1])slash(edge,mid-.35*sig,edge+d,mid+.32*sig,.135,
          front+.144+sig*.011,sig===1?'#967452':'#755b46');
      }else{
        m.tri(p(edge+.1,head-.39,front+.092),p(u+.39,head-.39,front+.092),
          p(edge+.1,low+.24,front+.092),'#596669');
        rect(u,mid,.066,h,front+.122,trim);
        if((i+style)%3===1){
          // A buckled roller shutter in the old hardware shop.
          const H=style===3?h-.46:h*.41;
          rect(u,head-.366-H/2,d-.18,H,front+.127,'#6d7370');
          for(let t=.11;t<H;t+=.136)rect(u,head-.37-t,d-.18,.032,front+.141,'#494f4c');
        }else{
          rect(u,1.08,d-.08,.067,front+.118,iron);
          for(let j=0;j<5;j++){
            const H=.13+.33*rnd();
            rect(edge+.22+(d-.5)*j/4,.801+H/2,.12+rnd()*.13,H,front+.104,
              [base,'#9b8261','#5d6e65',paint][(i+j)%4]);
          }
        }
      }
    }
    // Old enamel fascia. Only isolated strokes of letters remain; missing
    // tubes, oxidised gaps and long leaks break up the original rhythm.
    box(0,band,front+.10,w+.105,.726,.253,paint,'Вывеска');
    const F=front+.23,writing=F+.039;
    for(const dir of [-1,1])rect(0,band+dir*.313,w,.04,F+.012,trim);
    const n=Math.floor((w-2.7)/.81),spacing=(w-2.7)/n;
    for(let i=0;i<n;i++){
      const u=-L+1.64+spacing*(i+.5),v=band+.04*(rnd()-.5);
      const ink=rnd()<.48?chalk:faded;
      if(rnd()<.17)continue;
      rect(u-.188,v+.04,.091,.20+.25*rnd(),writing,ink);
      if(rnd()<.75)rect(u+.17,v-.054,.097,.2+.18*rnd(),writing,ink);
      if(rnd()<.73)rect(u,v+(rnd()>.5?.167:-.06),.25+.21*rnd(),.074,writing,ink);
      if(rnd()<.41)slash(u-.12,v+.13,u+.13,v-.175,.065,writing,ink);
    }
    for(let j=0;j<21;j++){
      const b=(rnd()-.5)*(w-.51),h=band+.27-rnd()*.52;
      m.tri(p(b-.15,h,F+.055),p(b+.32,h+.039,F+.056),
        p(b+.087,band+(rnd()-.5)*.51,F+.055),j%4?paint:base);
    }
    const crest=-L+.72;
    if(style===0){
      rect(crest,band,.55,.18,writing,trim);
      rect(crest,band,.18,.55,writing,trim);
    }else if(style===1){
      for(const d of [-1,1])for(let i=0;i<3;i++)
        slash(crest,band-.22+i*.147,crest+d*.18,band-.04+i*.147,.087,writing,chalk);
    }else{
      for(const t of [-1,1])for(const d of [-1,1])
        m.tri(p(crest,band+d*.26,writing),p(crest+t*.26,band,writing),p(crest+.06*t,band+.06*d,writing),trim);
    }
    const run=front-inset+.58;
    box(entrance,.095,inset+run/2,step+.16,.19,run,stone,'Крыльцо');
    box(entrance,.055,front+.70,step+.36,.11,.31,base,'Крыльцо');
    surface.flat(...p(entrance,.022,front+.9),step+.95,1.64,'#786d59',yaw);
    if(rural&&(style===1||style===2)){
      // An abandoned slatted produce bin and a crooked price card.
      const e=id===118?L-1.77:-L+1.79,Z=front+.75;
      box(e,.26,front+.39,2.13,.53,.69,'#514137','Ящик');
      for(let j=0;j<3;j++)rect(e,.097+j*.17,2.14,.136,Z,j?'#8f6c4b':'#746043');
      for(const d of [-1,1])rect(e+.95*d,.26,.11,.54,Z+.018,'#a5895e');
      for(let j=0;j<7;j++){
        const x=e-.86+.28*j;
        m.rock(...p(x,.52,front+.26+rnd()*.23),.17,.146,.155,j%3?'#725438':'#998050',4,j);
      }
      slash(e+.64,.49,e+.79,.99,.043,front+.67,iron);
      rect(e+.79,.938,.46,.249,front+.684,paper);
      for(let j=0;j<3;j++)rect(e+.7+.08*j,.931,.04,.097,front+.701,base);
    }else if(style===3||style===4){
      // A faded local announcement with strips of paper still hanging.
      const e=center(door===1?bays-1:0)+step*.21;
      rect(e,1.43,.597,.75,front+.158,'#9b7955');
      rect(e,1.687,.521,.143,front+.167,'#b74537');
      for(let i=0;i<5;i++){
        rect(e,1.55-i*.06,.51-rnd()*.22,.027,front+.168,iron);
        const x=e-.27+.11*i;
        m.tri(p(x,1.16,front+.169),p(x+.08,1.16,front+.169),
          p(x+.07,.956+rnd()*.097,front+.203),paper);
      }
    }
    if(style===0||style===3){
      // A small double-sided enamel blade on a bent arm.
      const e=L-.61,Y=2.167;
      box(e,Y,front+.522,.115,.706,.95,paint,'Вывеска');
      for(const d of [-1,1]){
        const u=e+.07*d;
        for(const [a,b] of style===0?[[.55,.18],[.18,.54]]:[[.6,.096],[.42,.27]]){
          const q=(x,y)=>p(u,Y+y*b,front+.55+x*a);
          m.quad(q(-.5,-.5),q(.5,-.5),q(.5,.5),q(-.5,.5),paper);
        }
      }
    }
  }
}
G.Shops={build,hasStorefront};
})(window);
