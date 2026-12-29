// A repeatable, tileable close-up material. R = directional relief of grit
// and stones, G = straw and dead leaves, B = fractures, A = upright grass.
// Generated once, then filtered by the GPU for the entire district.
(function(G){
'use strict';
const size=512,mask=size-1;
function make(){
  const data=new Uint8ClampedArray(size*size*4);
  let seed=298159;
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  const at=(x,y)=>4*((x&mask)+size*(y&mask));
  for(let i=0;i<data.length;i+=4)data[i]=125+(rand()+rand()-1)*88;
  function dot(x,y,k,ink){
    const j=at(x,y)+k;
    data[j]=Math.max(ink,data[j]);
  }
  function line(a,b,c,d,k,amount){
    const n=Math.max(Math.abs(c-a),Math.abs(d-b),1);
    for(let i=0;i<=n;i++){
      const x=a+(c-a)*i/n,y=b+(d-b)*i/n,X=Math.floor(x),Y=Math.floor(y),u=x-X,v=y-Y;
      dot(X,Y,k,(1-u)*(1-v)*amount);dot(X+1,Y,k,u*(1-v)*amount);
      dot(X,Y+1,k,(1-u)*v*amount);dot(X+1,Y+1,k,u*v*amount);
    }
  }
  function crack(x,y,a,n,depth){
    for(let i=0;i<n;i++){
      a+=rand()*.83-.415;
      const length=2+rand()*5;
      const u=x+Math.sin(a)*length,v=y+Math.cos(a)*length;
      line(x,y,u,v,2,330*(1-i/(n+2))**.45);
      if(depth&&rand()<.13)crack(u,v,a+(rand()<.5?1:-1)*1.23,3+rand()*7,depth-1);
      x=u;y=v;
    }
  }
  for(let i=0;i<32;i++)crack(rand()*size,rand()*size,6.28*rand(),7+rand()*28,2);
  // A stone has a shaded side, a small cast shadow and a glint on its lip.
  for(let i=0;i<6750;i++){
    const x=rand()*size,y=rand()*size,r=.49+4.7*rand()**7,b=r*(.43+.64*rand());
    const albedo=rand()*95+86;
    for(let z=Math.floor(y-b-1);z<y+b+1;z++)for(let u=Math.floor(x-r-1);u<x+r+2;u++){
      const px=(u-x)/r,py=(z-y)/b,rr=px*px+py*py;
      const j=at(u,z);
      if(rr<1)data[j]=albedo-px*71+py*48-rr*32;
      else if((px-.42)**2+(py+.21)**2<1.38)data[j]*=.49;
    }
  }
  for(let i=0;i<460;i++){
    const x=rand()*size,y=rand()*size,dir=rand()*6.28;
    for(let j=0;j<20;j++){
      const a=dir+rand()*2.9,l=2+rand()*14;
      const u=x+(rand()-.5)*34,v=y+(rand()-.5)*34;
      line(u,v,u+Math.cos(a)*l,v+Math.sin(a)*l,1,80+rand()*320);
    }
  }
  // Fine, split silhouettes prevent the crossed grass cards from forming
  // a solid wall when the headset is close to the verge.
  for(let i=0;i<64;i++){
    const x=rand()*size,h=30+rand()**2*248;
    for(let j=0;j<14;j++){
      const length=h*(.41+rand()*.58);
      let u=x+rand()*19,v=0;
      const lean=(rand()-.47)*length*.77;
      for(let k=1;k<=8;k++){
        const a=k/8,c=x+lean*a*(.43+a*.57),d=a*length;
        line(u,v,c,d,3,420-k*18);
        if(k<6)line(u+1,v,c+1,d,3,350-k*21);
        if(k===6&&j%3===0)line(c,d,c+lean*.19+2,d+15,3,305);
        u=c;v=d;
      }
    }
  }
  // Two additional silhouettes in the unused upper half of the alpha
  // channel. Stems bifurcate into fans with small, uneven leaf clusters.
  for(let atlas=0;atlas<2;atlas++){
    const base=atlas*256+128;
    for(let i=0;i<31;i++){
      const side=rand()*2-1;
      const age=.38+Math.pow(rand(),.72)*.61;
      const h=185*age*(1-(atlas?.21:.50)*side*side);
      const width=(atlas?86:95)*side;
      let x=base+side*25,y=281;
      for(let j=1;j<=7;j++){
        const t=j/7;
        const a=base+width*(.23+.77*t)+(rand()-.5)*8,b=281+t*h;
        for(let k=0;k<3-t*2;k++)line(x+k,y,a+k,b,3,300);
        const tips=j<2?1:3;
        for(let f=0;f<tips;f++){
          const dx=(rand()-.5)*47,dy=rand()*25+5;
          line(a,b,a+dx,b+dy,3,260);
          for(let l=0;l<24;l++){
            const u=rand(),px=Math.floor(a+dx*u+(rand()+rand()-1)*18);
            const py=Math.floor(b+dy*u+(rand()+rand()-1)*14);
            if(Math.abs(px-base)>119||py>503||py<282)continue;
            const ink=141+rand()*120;
            const s=rand()<.5?1:-1;
            for(let k=-2;k<=2;k++)for(let v=-1;v<=1;v++){
              dot(px+k,py+v+Math.round(k*.62*s),3,ink*(1-.09*Math.abs(k)));
            }
          }
        }
        x=a;y=b;
      }
    }
  }
  return new Uint8Array(data.buffer);
}
G.Soil={size,make};
})(window);
