// Surface details for the old works. Coordinates are local to Plant, so a
// relocated industrial estate keeps the same joints, apertures and markings.
(function(G){
'use strict';
const {sin,cos,hypot,sqrt,PI,floor}=Math;
const tau=2*PI,iron='#423c35',oxide='#8f5239',chalk='#c5b999',steel='#68675e';
const faded='#bf823c',ink='#292b2b',ash='#625c53',mist='#7c827d';
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
function detail(m,world,{towers,stacks,tanks,halls}){
  // Crossed ribbons preserve the silhouette of slender service rails.
  function rod(a,b,w,c){
    const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2];
    const l=hypot(x,z),d=hypot(x,y,z);
    if(d<1e-5)return;
    const s=l?x/l:1,t=l?z/l:0;
    function strip(i,j,k,col){
      const p=(a,f)=>[a[0]+i*f*w*.5,a[1]+j*f*w*.5,a[2]+k*f*w*.5];
      m.quad(p(a,-1),p(a,1),p(b,1),p(b,-1),col);
    }
    strip(t,0,-s,c);strip(-s*y/d,l/d,-t*y/d,c);
  }
  const plate=(p,x,y,w,h,c)=>m.quad(p(x,y),p(x+w,y),p(x+w,y+h),p(x,y+h),c);
  function digit(p,n,c){
    const bars=[[.05,.82,.9,.18],[.72,.51,.23,.31],[.72,.17,.23,.32],[.05,0,.9,.17],
      [.05,.17,.23,.32],[.05,.51,.23,.31],[.05,.422,.9,.156]];
    for(let i=0;i<7;i++)if(['1111110','0110000','1101101','1111001'][n][i]==='1')plate(p,...bars[i],c);
  }
  // Small vent caps have hollow-looking dark tops and arrestor bands.
  function vent(x,y,z,r,h,c){
    const p=(j,u,k)=>[x+r*k*sin(j*PI/3),y+u*h,z+r*k*cos(j*PI/3)];
    for(let i=0;i<6;i++){
      m.quad(p(i,0,.73),p(i+1,0,.73),p(i+1,1,.73),p(i,1,.73),c);
      m.quad(p(i,.8,1),p(i+1,.8,1),p(i+1,1,1),p(i,1,1),iron);
      m.tri(p(i,1,1),p(i+1,1,1),[x,y+h,z],ink);
    }
  }

  function basin({x,z,r,h,breach},index){
    const step=tau/28;
    // Sample exactly the panel corners from the cooling-tower shell, then
    // interpolate inside the same two triangles to keep paint on the wall.
    function corner(i,k,off){
      const t=k/12,rho=r*.558*sqrt(1+4.78*(t-.684)**2)+off;
      const a=breach+step*(i+.12*sin(i*step*9+k*14.23));
      const y=4.2+t*(h-4.2)+.32*sin(i*step*7-k*13.44)*sin(t*PI);
      return [x+sin(a)*rho,y,z+cos(a)*rho];
    }
    function wall(u,v,off=.07){
      const i=floor(u),k=floor(v),a=u-i,b=v-k;
      const l=corner(i,k,off),r=corner(i+1,k+1,off);
      const p=corner(i+(a>b?1:0),k+(b>a?1:0),off);
      return l.map((x,j)=>x*(1-Math.max(a,b))+r[j]*Math.min(a,b)+p[j]*Math.abs(a-b));
    }
    const number=index?7:21;
    for(let j=0;j<2;j++){
      const to=(s,t)=>wall(number+1.05-j-.97*s,5.9+2.18*t,.115);
      digit(to,j?index+1:0,'#8a4538');
    }
    // Remaining arcs of the upper walkway stop at the torn rim.
    const intact=i=>index?i>=4&&i<25:i<2||i>6;
    for(let i=0;i<28;i++){
      if(!intact(i))continue;
      const p=(j,w,y)=>{const a=corner(j,12,w);a[1]+=y;return a;};
      const s=i===10+index*6,drop=s?-.67:0;
      m.quad(p(i,0,0),p(i,.42,0),p(i+1,.42,drop*.35),p(i+1,0,0),steel);
      m.quad(p(i,.42,0),p(i,.42,-.19),p(i+1,.42,drop*.35-.19),p(i+1,.42,drop*.35),oxide);
      if((i+index)%7!==1){
        rod(p(i,.32,0),p(i,.32,.82),.076,iron);
        rod(p(i,.32,.82),p(i+1,.32,drop+.82),.091,oxide);
      }
      if(i%3===0)rod(p(i,.35,-.1),wall(i,11.67,.02),.085,iron);
      if(i%2!==index){
        m.tri(wall(i+.62,12,.11),wall(i+.93,12,.1),wall(i+.72,10.94,.096),'#62564b');
        m.tri(wall(i+.5,11.94,.09),wall(i+.59,12,.11),wall(i+.52,11.3,.09),'#b2a893');
      }
      if(i%5===0){
        const a=p(i,.09,0),b=p(i,.22,1.86);
        rod(a,b,.091,iron);m.rock(...b,.134,.18,.134,'#d85837',4);
      }
    }
    // A rung ladder following an intact vertical seam from sill to lip.
    const u=index?10:24;
    for(let k=0;k<12;k++){
      const p=(s,v,off=.31)=>wall(u+s*.145,k+v,off);
      for(const s of [-1,1]){
        rod(p(s,0),p(s,1),.093,oxide);
        if(k%2===0)rod(p(s,0,.01),p(s,0),.087,iron);
      }
      for(let j=0;j<4;j++)if(k!==3||j!==2){
        const a=j*.25+.086;
        m.quad(p(-1,a),p(1,a),p(1,a+.031),p(-1,a+.031),steel);
      }
    }
    // Torn flaps of sheet metal and rust at the inner ends of braces.
    // Keep every horizontal opening, including the upper pair, unobstructed.
    for(const i of index?[8,10,12,16,17,25]:[1,3,10,13,22,25]){
      const p=(f,d,y)=>[x+(r-d)*sin((i+f)*step+breach),y,z+(r-d)*cos((i+f)*step+breach)];
      const down=.22+.6*sin(i*2.7)**2;
      m.quad(p(.07,.08,4.14),p(.81,.08,4.14),p(.84,.24,3.52-down),p(.1,.12,3.73),ash);
      m.tri(p(.13,.25,3.81),p(.3,.27,3.76),p(.33,.21,2.64),oxide);
      rod(p(.82,.09,4.11),p(.88,.4,3.29-down),.075,iron);
    }
  }

  function chimney({x,z,r,h},index){
    const p=(a,y,d)=>[x+sin(a)*(r*(1-.46*y/h)+d),y,z+cos(a)*(r*(1-.46*y/h)+d)];
    for(const u of [.5,.83]){
      const y=h*u;
      for(let i=0;i<14;i+=2){
        const a=i*tau/14;
        rod(p(a,y-.93,0),p(a,y-.1,.57),.11,oxide);
        if(i!==index&&i!==index+1){
          const b=a+tau/14;
          m.quad(p(a,y+.41,.61),p(a,y+.47,.61),p(b,y+.47,.61),p(b,y+.41,.61),iron);
        }
      }
    }
    for(let j=0;j<3;j++){
      const a=j*tau/3+index*.8,b=p(a,h+1.23,.23);
      rod(p(a,h-.6,.13),b,.092,iron);
      m.rock(...b,.17,.23,.17,j===index%3?'#fb7843':'#912f25',4);
    }
    // A narrow, damaged cage around the existing access ladder.
    const a=2.2+index*.8;
    const cage=(t,v)=>p(a+cos(t*PI)*.39/r,h*v,.18+.57*sin(t*PI));
    for(let i=0;i<4;i++){
      const u=.52+i*.085;
      if(i===2&&index%2)continue;
      for(let j=0;j<4;j++)
        m.quad(cage(j/4,u),cage((j+1)/4,u),cage((j+1)/4,u+.08/h),cage(j/4,u+.08/h),oxide);
    }
    for(const t of [.25,.75])rod(cage(t,.52),cage(t,.778),.06,steel);
    // Flaked edges leave dark seams in the inspection coats.
    for(let i=0;i<18;i++){
      const j=(i*5+index)%14,u=j*tau/14,v=(j+1)*tau/14;
      const y=h*(.12+((i*13)%17)*.045);
      const paint=i%4?'#75574a':'#aa8465';
      const patch=(s,h)=>mix(p(u,y+h,.086),p(v,y+h,.086),s);
      const f=sin(7.46*i)**2;
      m.quad(patch(.19,.02),patch(.61,-.08),patch(.68+f*.23,-.52),patch(.06,-.27),paint);
      m.tri(patch(.28,-.35),patch(.49,-.35),patch(.32,-.71-.82*f),paint);
    }
    rod(p(a+1.51,.7,.14),p(a+1.51,h-.75,.14),.12,'#684e40');
  }

  function storage({x,z,r,h},index){
    const radial=(u,y,o=0)=>[x+(r+o)*sin(u*PI/8),y,z+(r+o)*cos(u*PI/8)];
    // Align stencilled capacity panels and weathering to the faceted shell.
    const plateAt=(i,o)=>(s,t)=>mix(radial(i,t,o),radial(i+1,t,o),s);
    for(let i=0;i<16;i++){
      const p=plateAt(i,.025);
      plate(p,0,.67,.028,h-.71,'#62554b');
      if(i%2===index%2){
        m.tri(p(.19,h*.61),p(.38,h*.61),p(.31,h*.29),oxide);
        m.tri(p(.29,h*.76),p(.39,h*.76),p(.28,h*.46),ash);
      }
    }
    for(const j of [6,13]){
      const p=plateAt(j,.083),q=plateAt(j,.114);
      plate(p,.055,h*.41,.89,.169*h,'#444948');
      digit((s,t)=>q(.71-s*.41,h*(.429+t*.13)),index+1,chalk);
    }
    const riser=(y,d)=>radial(10,y,d);
    rod(riser(.51,.29),riser(h+.69,.29),.28,oxide);
    rod(riser(h+.69,.29),riser(h+.82,-1.69),.26,oxide);
    rod(riser(h+.82,-1.69),riser(h+.12,-1.69),.24,steel);
    for(const f of [.15,.37,.57,.79,.96])rod(riser(h*f,.01),riser(h*f,.3),.15,iron);
    const hatch=plateAt(9,.172),seam=plateAt(9,.14);
    const disk=(p,i,r)=>p(.5+r*sin(i*PI/5),1.81+r*1.52*cos(i*PI/5));
    for(let i=0;i<10;i++){
      m.quad(disk(seam,i,.44),disk(seam,i+1,.44),disk(hatch,i+1,.35),disk(hatch,i,.35),steel);
      m.tri(disk(hatch,i,.35),disk(hatch,i+1,.35),hatch(.5,1.81),ash);
      plate(plateAt(9,.19),.474+.39*sin(i*PI/5),1.77+.59*cos(i*PI/5),.05,.076,ink);
    }
    vent(x+1.59,h+.37,z+.21,.38,.93,steel);
    vent(x+.54,h+.42,z-1.77,.27,.87,oxide);
    for(let i=0;i<16;i+=2){
      rod(radial(i,h+.04,.03),radial(i,h+.94,-r*.82),.068,ash);
      const a=radial(i,.08,.29);
      if(i!==6&&i!==12)m.rock(...a,.35,.17,.51,i%3?ash:iron,4,i);
    }
    for(const s of [-1,1]){
      const a=[x-r-.21,h+.68,z+s*.24],b=[x-r+.52,h+.68,z+s*.24];
      rod(a,b,.071,oxide);rod(b,[b[0],h,b[2]],.071,steel);
    }
  }

  function workshop({x,z,w,h,d},index){
    const left=x-w*.5,bays=w/6,fall=index?0:4,gate=index?2:1;
    for(const side of [-1,1]){
      const end=z+d*.5*side,plane=off=>(a,b)=>[a,b,end-side*off];
      // Interior clerestories sit between the masonry pillars. The missing
      // bay and open roller door stay free right through to the courtyard.
      for(let i=0;i<bays;i++){
        if(side===1&&(i===fall||i===gate))continue;
        const X=left+6*i;
        const wall=plane(.18),glass=plane(.21),edge=plane(.246);
        plate(wall,X+.29,.27,5.43,2.31,i%3?'#596560':'#504f46');
        plate(wall,X+.29,2.64,5.43,.133,'#a39670');
        plate(wall,X+.42,h*.348,5.16,h*.56,ink);
        for(let l=0;l<4;l++)for(let j=0;j<3;j++){
          const a=X+.55+l*1.24,b=h*(.36+j*.18),t=h*.163;
          const k=(i*47+l*7+j*3+index*2+side)%13;
          if(k===1||k===2)continue;
          const c=k<4?mist:k%2?'#576361':'#465250';
          if(k%3===0)m.tri(glass(a,b+t),glass(a+1.13,b+t),glass(a+.23,b),c);
          else plate(glass,a,b,1.13,t,c);
        }
        plate(edge,X+.39,h*.34,5.2,.094,steel);
        for(let j=0;j<4;j++){
          const a=X+j*1.16+.63;
          m.tri(edge(a,2.61),edge(a+.37,2.53),edge(a+.18,.53+.3*j),j%3?'#3f433d':'#857461');
        }
        // Riveted cheek plates and diagonal braces on the corroded posts.
        const p=plane(.29);
        plate(p,X-.163,.92,.35,h-.99,ash);
        if(i%2===0)rod(p(X,h*.59),p(X+2.92,h-.13),.089,oxide);
        if(i%2!==index){
          const U=X+1.41,Z=end-side*.59;
          m.box(U,1.28,Z,1.15,2.15,.85,'#535756');
          const cover=plane(1.04);
          plate(cover,U-.49,.29,.94,1.94,'#707469');
          plate(cover,U-.39,1.71,.76,.36,'#282d2c');
          for(let j=0;j<4;j++)plate(cover,U-.31,.54+j*.122,.67,.061,iron);
          m.tri(cover(U-.23,1.08),cover(U+.2,1.08),cover(U,1.52),'#d0a444');
        }
        // Rain run-off follows the outside sill, with cracks in brickwork.
        const outside=plane(-.214);
        for(let j=0;j<3;j++){
          const a=X+.53+j*1.73,b=h*.338;
          m.tri(outside(a,b),outside(a+.45,b),outside(a+.09,b-1.64),j?ash:'#523f35');
        }
        if(i%2===0){
          rod([X,h,end+side*.39],[X,.48,end+side*.39],.155,oxide);
          rod([X,.48,end+side*.39],[X,.31,end+side*.76],.152,steel);
        }
      }
      const rail=z+side*(d/2-1.53);
      m.box(x,h-1.4,rail,w-.32,.38,.28,iron);
      m.box(x,h-1.23,rail,w-.3,.11,.46,oxide);
      for(let i=0;i<=bays;i++){
        const X=left+i*6;
        rod([X,h-1.51,end],[X,h-1.51,rail],.16,steel);
        rod([X,h-2.37,end],[X,h-1.48,rail],.139,oxide);
      }
    }
    // A weathered overhead travelling crane, with a seized trolley high
    // above the open through lane. The hook remains above the portal lintel.
    const X=x+(index?3.5:-3.9),Y=h-1.92,D=d-2.5;
    for(const s of [-1,1]){
      const u=X+s*.64;
      m.box(u,Y,z,.43,.63,D,faded);
      m.box(u,Y-.35,z,.63,.1,D+.1,iron);
      const panel=(a,b)=>[u+s*.238,Y+b,z+a];
      for(let i=0;i<16;i++){
        const a=-D*.5+i*D/16;
        m.quad(panel(a,-.27),panel(a+.29,-.27),panel(a+.57,.27),panel(a+.28,.27),i%4?iron:ash);
      }
      m.box(X,Y+.14,z+s*(d*.5-1.58),1.98,.44,.55,oxide);
    }
    const Z=z+(index?-2.4:2.22);
    m.box(X,Y-.41,Z,1.93,.48,1.41,'#6d5743');
    m.box(X,Y-.27,Z+.57,1.07,.31,.52,iron);
    if(!index){
      rod([X-.28,Y-.44,Z],[X-.07,Y-2.04,Z],.06,ink);
      rod([X+.28,Y-.44,Z],[X+.07,Y-2.04,Z],.06,ink);
      m.rock(X,Y-2.12,Z,.25,.32,.2,faded,5);
      rod([X,Y-2.29,Z],[X-.16,Y-2.64,Z],.091,iron);
      rod([X-.16,Y-2.64,Z],[X+.18,Y-2.51,Z],.1,iron);
    }
    // Drooping power lead along the edge of the runway.
    const V=z-d*.5+1.12;
    for(let i=0;i<5;i++){
      const a=left+(X-left)*i/5,b=left+(X-left)*(i+1)/5;
      const mid=[(a+b)/2,Y-.56-.27*cos(i*4.8),V];
      rod([a,Y+.22,V],mid,.056,ink);
      rod(mid,[b,Y+.22,V],.056,ink);
    }
    // Cracked enamel, lintel and brick piers on the inner end walls.
    for(const s of [-1,1]){
      const X=x+s*w*.5;
      const face=offset=>(u,v)=>[X-s*offset,v,z+u];
      const wall=face(.233),rim=face(.415);
      for(const k of [-1,1]){
        const start=k<0?-d*.5+.27:3.72;
        const width=d*.5-3.99;
        plate(wall,start,.15,width,2.4,'#59645e');
        plate(wall,start,2.59,width,.108,'#938c66');
        plate(wall,start,.22,width,.45,'#4e4c44');
        plate(wall,start+.22,3.8,width-.44,1.22,iron);
        for(let i=0;i<5;i++)plate(face(.257),start+.33,3.91+i*.211,width-.66,.083,steel);
        rod(rim(k*3.86,6.45),rim(k*(d/2-.2),h-.82),.148,oxide);
        rod(rim(k*3.86,6.39),rim(k*3.86,h-.36),.17,steel);
        m.tri(wall(k*4.56,h-.05),wall(k*5.25,h-.08),wall(k*4.91,h-2.52),ash);
      }
      plate(rim,-3.69,6.69,7.38,.49,iron);
      for(let j=0;j<12;j++){
        const a=-3.64+j*.605;
        m.quad(rim(a,6.71),rim(a+.25,6.71),rim(a+.56,7.14),rim(a+.31,7.14),faded);
      }
      m.box(X-s*.33,7.72,z,.49,.35,2.38,iron);
      plate(face(.604),-1.03,7.62,2.06,.18,'#e1c897');
      rod(rim(-3.88,h-.41),rim(3.88,h-.41),.167,steel);
    }
    // Roof seams, fan cowls with broken louvres and ducts washed by soot.
    for(let j=0;j<bays;j++){
      const u=left+6*j+3.1;
      for(const side of [-1,1]){
        if(side===1&&(j===fall||j===fall-1))continue;
        const roof=t=>[u,h+2.01-1.84*t,z+side*t*(d*.5+.33)];
        rod(roof(0),roof(1),.112,ash);
      }
      const Z=z-d*.28;
      if((j+index)%2===0){
        m.box(u,h+1.14,Z,2.8,.97,1.73,steel);
        m.box(u,h+1.69,Z,3.03,.15,1.92,'#8b887c');
        for(let i=0;i<4;i++){
          const y=h+1.04+i*.134,v=Z-.89;
          m.quad([u-1.23,y,v],[u+1.23,y,v],[u+1.23,y+.085,v],[u-1.23,y+.085,v],ink);
        }
        m.box(u,h+1.73,Z+1.41,.63,.54,1.52,ash);
        m.box(u,h+1.47,Z+.88,.79,.51,.59,steel);
        m.box(u,h+1.82,Z+2.44,1.01,.31,.89,'#6a5145');
      }else vent(u,h+.68,Z,.55,1.29,ash);
    }
  }
  towers.forEach(basin);stacks.forEach(chimney);tanks.forEach(storage);halls.forEach(workshop);
}
G.Factory={detail};
})(window);
