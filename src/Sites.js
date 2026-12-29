(function (G) {
  'use strict';
  // Local coordinates are in metres, with positive y pointing down on the plan.
  const dimensions = {
    plant: [96,84], works: [114,80], elevator: [77,56], hangars: [106,74],
    construction: [86,66], cargo: [145,61], station: [71,24],
    tower: [17,17], barge: [47,12], radio: [48,42], mine: [88,68], spoil: [91,83]
  };
  const admin = {works: [37,23], hangars: [34,22], cargo: [44,21.6]};
  const ink='#4c473d', paper='#f8efd9', roof='#847b6f', trim='#b5aa94', rust='#a15e3e';
  const slate='#747d79', shade='#4a403139', yard='#d0cbbb', ochre='#e9aa4d';
  function draw(c, site, aboveRoad=false, archive=false) {
    const {type,x,y,angle=0} = site;
    if (!Object.hasOwn(dimensions,type)) return false;
    const [W,H] = dimensions[type], a=W/2, b=H/2;
    c.save();
    c.translate(x,y);
    c.rotate(angle);
    c.scale((site.w || W)/W, (site.h || H)/H);
    c.lineJoin='round';
    c.lineCap='butt';
    c.setLineDash([]);
    function rect(x,y,w,h,body,edge=null,lw=.8) {
      if(body){ c.fillStyle=body; c.fillRect(x-w/2,y-h/2,w,h); }
      if(edge){ c.strokeStyle=edge; c.lineWidth=lw; c.strokeRect(x-w/2,y-h/2,w,h); }
    }
    function disk(x,y,r,body,edge=null,lw=.8) {
      c.beginPath(); c.arc(x,y,r,0,Math.PI*2);
      if(body){ c.fillStyle=body; c.fill(); }
      if(edge){ c.strokeStyle=edge; c.lineWidth=lw; c.stroke(); }
    }
    function path(points,col=ink,lw=.8,fill=null) {
      c.beginPath();
      for (const [px,py] of points) c.lineTo(px,py);
      if(fill){ c.closePath(); c.fillStyle=fill; c.fill(); }
      c.lineWidth=lw; c.strokeStyle=col; c.stroke();
    }
    const segment=(x1,y1,x2,y2,col,lw)=>path([[x1,y1],[x2,y2]],col,lw);
    function shed(x,y,w,h,color=roof) {
      rect(x+1.5,y+1.6,w,h,shade);
      rect(x,y,w,h,color,ink,.95);
      rect(x,y-h*.22,w-1,h*.45,'#fff6dd30');
      segment(x-w/2+.5,y,x+w/2-.5,y,ink,.55);
      for(let p=x-w/2+5;p<x+w/2-2;p+=5) segment(p,y-h/2+.6,p,y+h/2-.6,'#493f3559',.48);
      rect(x,y+h/2-1,w*.26,1.3,ink);
    }
    function office() {
      const [x,y]=admin[type];
      rect(x+2,y+2,23,11,shade);
      rect(x,y,23,11,'#645a50',ink,1);
      rect(x,y,20,7,'#98897b',ink,.65);
      rect(x,y-5.8,5.5,2.4,'#655749',ink,.65);
      rect(x+5,y,4.8,3.8,trim,ink,.6);
      for (let k=-9;k<=9;k+=3) rect(x+k,y+4.4,1.4,.75,paper);
    }
    function yardPlan() {
      const concrete=type==='elevator'||type==='hangars';
      rect(0,0,W-1.6,H-1.6,yard);
      // Atlas overlays the live service roads. Preserve the old factory
      // carriageway beneath the wrecks as weathered pavement, not a lane.
      const through=!site.breaches || type==='works';
      if(through) rect(0,0,W,10,archive||type!=='works'?'#faf3e2':'#bcb5a5');
      for(const s of [-1,1]) {
        if(through) segment(-a,s*5,a,s*5,'#aa9f89',.55);
        const Y=s*(b-1.1), X=a-1.1;
        const wall=[[-X,6.25*s],[-X,Y],[X,Y],[X,6.25*s]];
        path(wall,concrete?'#68645b':'#8c8677',concrete?1.65:1);
        if(concrete) {
          path(wall,'#d7d2c2',.72);
          for(let t=-X;t<=X;t+=4) rect(t,Y,.56,1.8,'#676258');
          for(let t=10;t<b-1;t+=4) for(const side of [-1,1]) rect(side*X,s*t,1.8,.56,'#676258');
        }
        for(const side of [-1,1]) {
          rect(side*X,s*6.35,2.1,2.2,ink);
          segment(side*X,6.35*s,side*(X-4.8),s*8.6,ink,.9);
        }
      }
      for(const [u,v] of site.breaches||[]) {
        const end=Math.abs(u)>=a-.1;
        const x=end?u-Math.sign(u)*1.1:u, y=end?v:v-Math.sign(v)*1.1;
        rect(x,y,end?3.5:9,end?9:3.5,yard);
        for(const t of [-1,1]) rect(end?x:x+t*4.6,end?y+t*4.6:y,1.35,1.35,ink);
      }
    }
    function plant() {
      yardPlan();
      for(const x of [-25,4]) {
        const r=x<0?11.42:11.8;
        disk(x+2,-20,r,shade);
        disk(x,-22,r,'#a69b88',ink,1.1);
        for(let i=0;i<20;i++) {
          const u=Math.cos(i*Math.PI/10),v=Math.sin(i*Math.PI/10);
          segment(x+8*u,-22+8*v,x+r*u,-22+r*v,'#665c50',.5);
        }
        disk(x,-22,8.35,'#655e53',paper,1);
        disk(x,-21.5,6.7,'#e6dcc3',ink,.65);
      }
      for(const circuit of site.circuits||[]){
        rect(circuit.supports[0][0],-11.12,3.8,2.52,'#847b6f',ink,.48);
        for(const [x,z,across] of circuit.supports)rect(x,z,across?.72:3.26,across?3.26:.72,'#716255');
        for(const axis of circuit.axes){
          path(axis,archive?'#614830':'#874129',1.22);
          path(axis,archive?'#ecd9ad':'#ffce87',.6)
        }
      }
      shed(33,-26,18,16,slate);
      for(const [x,y] of [[33.2,-14],[39,-14],[39,-8]]) disk(x,y,2.24,'#9b8c75',ink,.65);
      shed(-15,27,48,17);
      shed(21,27,18,17,slate);
      for(const x of [-36,-21,-6,9,24]) {
        rect(x,16,2.8,6,roof,ink,.6);
        disk(x+.9,13,3.5,shade);
        disk(x,12,3.45,rust,ink,.8);
        disk(x,12,1.96,ink,paper,.82);
      }
    }
    function truss(x,y,length,angle) {
      c.save(); c.translate(x,y); c.rotate(angle);
      rect(length/2+1.4,1.9,length,3.8,shade);
      rect(length/2,0,length,3.8,ochre,ink,.85);
      const n=Math.max(2,Math.round(length/3));
      for(let i=0;i<n;i++) {
        const yy=i%2?1.55:-1.55;
        segment(i*length/n,yy,(i+1)*length/n,-yy,'#76532f',.6);
      }
      c.restore();
    }
    function works() {
      yardPlan();
      if(!archive)for(const [kind,x,z,w,d,a] of site.obstacles||[]){
        c.save();c.translate(x,z);c.rotate(a);
        rect(.56,.62,w,d,shade);
        rect(0,0,w,d,kind==='bin'?'#9e563b':kind==='slab'?'#a29c88':'#65574c',ink,.37);
        if(kind==='bin')for(let t=-2.2;t<2.6;t+=.91)segment(t,-d*.42,t,d*.42,'#d7ad8a',.29);
        c.restore()
      }
      shed(-25,-22,30,21,slate);
      shed(21,-22,42,21);
      office();
      for(const y of [12,31]) {
        rect(-15,y,51,2.5,'#b3a78e');
        segment(-40.5,y,10.5,y,ink,1.1);
      }
      for(const x of [-23,-14,5]) for(const y of [15.7,27.3]) rect(x,y,7.6,2.65,'#9e7d64',ink,.5);
      for (const x of [-33,-4]) {
        for(const y of [12,31]) rect(x,y,8,2.8,rust,ink,.7);
        truss(x,8.5,26,Math.PI/2);
        rect(x,x<-10?18:26,6,5,ochre,ink,.85);
      }
    }
    function elevator() {
      yardPlan();
      rect(-26,-15,11,15,'#65594d',ink,1);
      rect(-26,-15,7,10,'#ad9e88',ink,.75);
      for(let i=0;i<6;i++) for(const y of [-20,-11.9]) {
        const x=-14+i*8.2;
        disk(x+.8,y+.7,4.05,shade);
        disk(x,y,3.95,'#b7ac99',ink,.82);
        disk(x,y,1.3,roof);
      }
      rect(4,-16,48,1.5,'#a79c86',ink,.48);
      if(site.breaches){
        shed(-23,16,25,12,slate);
        rect(19,1,2.4,26,'#787f76',ink,.65);
        rect(21,1.54,6.35,2.26,slate,ink,.55);
      }else shed(-15,16,32,12,slate);
      shed(18,16,24,12);
    }
    function hangars() {
      yardPlan();
      for(const [x,y,w,d] of [[-32,-21,25,18],[32,-21,25,18],[-32,21,19,16],[0,11,24,19]]) {
        shed(x,y,w,d,slate);
        rect(x,y,w-5,3,'#bfc1b2',ink,.56);
        for(const t of [-1,1]){
          if(x===0) rect(x+t*w/2,y,1.8,9,ink);
          else rect(x,y+t*d/2,9,1.8,ink);
        }
      }
      for(const x of [-7,0,7]) rect(x,-22,3.18,12.35,'#987b63',ink,.76);
      office();
    }
    function construction() {
      if(!aboveRoad) {
      yardPlan();
      // Open sections of a prefabricated block and a second slab under construction.
      for(const y of [-19,23.5]) {
        rect(-8,y,55,14,'#bfb49d','#746856',.9);
        for(let i=0;i<6;i++) {
          const x=-30.5+i*9;
          rect(x,y,8.7,13.4,y<0?'#aaa290':'#cec3ac',ink,.6);
          segment(x-4,y,x+1,y,'#675d50',.84);
          segment(x+1,y-6,x+1,y+1,'#675d50',.84);
        }
      }
      for(let i=0;i<3;i++) for(let j=0;j<3;j++) rect(23+5*i,15+6*j,4,5.4,'#978b79',ink,.55);
      for(const x of [-34,-28]) rect(x,8.5,4,5,slate,ink,.7);
      if(site.breaches){
        rect(10,0,7.8,3.1,'#968f84',ink,.6);
        shed(10,8.5,10,12,slate);
      }
      }
      const angle=-.49, u=Math.cos(angle),v=Math.sin(angle);
      truss(-9-12*u,10.5-12*v,65,angle);
      rect(-9,10.5,8,8,ochre,ink,1.1);
      disk(-9,10.5,2,ink);
      rect(-9-11*u,10.5-11*v,5,5,'#7c7261',ink,.7);
      disk(-9+51*u,10.5+51*v,1.9,rust,ink,.6);
    }
    function cargo() {
      rect(0,0,W-1,H-1,'#cec9b9');
      if(!site.breaches) rect(0,9.2,W,8.5,'#faf3e2');
      for(const dy of [-1,1]) {
        if(!site.breaches) segment(-a,9.2+dy*4.3,a,9.2+dy*4.3,'#aa9f89',.55);
        if(!site.breaches) segment(-a+1,9.2+dy*5.7,a-1,9.2+dy*5.7,'#8c8677',.75);
        for(const dx of [-1,1])segment(dx*(a-1.1),9.2+dy*6.2,dx*(a-1.1),dy===1?29:-17,'#8c8677',1);
      }
      segment(-a+1.1,29,a-1.1,29,'#8c8677',1);
      rect(-30,21.7,74,12,'#b7b09c','#928b7c',.68);
      shed(-42,21.7,42,10,slate);
      if(site.breaches){
        rect(-42,29,9.3,2.6,'#cec9b9');
        shed(-22,9.1,21.3,13.2,'#787f76');
        rect(13,8.4,10.2,3.38,'#787f76',ink,.6);
      }
      office();
      const tracks=[[[-a,-24],[a,-24]]];
      for(let i=1;i<=3;i++) {
        const y=-24+8.3*i, t=68-(i-1)*11;
        tracks.push([[-t,y-8.3],[-t+11,y],[t-11,y],[t,y-8.3]]);
      }
      for(const p of tracks) path(p,'#a9a495',5.7);
      for(const p of tracks) {
        path(p,ink,2.3);
        c.setLineDash([2.4,1.75]); path(p,paper,1.1); c.setLineDash([]);
      }
      // The historical sheet shows the yard and its sidings without rolling stock.
      if(archive)return;
      for(const [row,start,count] of [[1,-50,5],[1,24,2],[2,-25,5],[3,-29,3]]) {
        const y=-24+8.3*row;
        for(let i=0;i<count;i++) {
          const x=start+i*12;
          rect(x,y,10.8,4.6,[rust,slate,'#836657','#7f8572'][(row+i)%4],ink,.77);
          for(const d of [-3.6,3.6]) rect(x+d,y,.65,3.85,'#d8c6a9');
        }
      }
    }
    function station() {
      rect(0,-8,W,8,'#b8aa91');
      segment(-a,-11.4,a,-11.4,ink,1);
      c.setLineDash([3,1.5]); segment(-a,-10,a,-10,paper,.78); c.setLineDash([]);
      rect(0,3,44,14,'#ded4bf');
      shed(0,2,40,10,'#8e6e55');
      rect(0,2,14,14,'#6d5645',ink,1);
      rect(0,2,10,10,'#aa876b',ink,.65);
      rect(0,10,8,2,trim,ink,.6);
      for(const s of [-1,1]) rect(s*26,-7,8,3,slate,ink,.7);
    }
    function tower() {
      disk(.8,.9,7.1,shade);
      disk(0,0,6.7,paper,ink,1.1);
      disk(0,0,4.9,rust,ink,.74);
      disk(0,0,2.1,'#543f32',paper,.7);
      for(const y of [-2,0,2]) segment(-7.3,y,-4.8,y,ink,.78);
      segment(-7.3,-2.8,-7.3,2.8,ink,.88);
    }
    function barge() {
      const hull=[[-23,0],[-20,-4.3],[-15,-5],[17,-5],[22.7,-2.7],[22.7,2.8],[17,5],[-15,5],[-20,4.4]];
      path(hull,'#4e4b43',.92,'#977459');
      rect(-8,.1,18,6.2,'#64574b',ink,.8);
      rect(8,.1,10,6.2,'#ad8764',ink,.75);
      for(let x=-15;x<=-2;x+=4) rect(x,0,1,6,'#ac8a69');
      // The flooded stern merges into the water, while the raised cabin stays visible.
      path([[4,4.4],[10,-4.3],[17,-4.3],[22,-2],[22,2.5],[17,4.4]],'#608e95',.5,'#78b3c2b9');
      rect(-4,-.8,7.5,5.8,'#ae8264',ink,.85);
      rect(-4,-.8,4,2.6,'#675447');
      for(const [x,y] of [[13,-2.4],[18,.7],[8,3.5],[-17,3.9]]) segment(x-3,y,x+3,y,'#d1e5de',.72);
    }
    function radio() {
      rect(0,0,W-1.6,H-1.6,'#c7c9ae');
      for(const sign of [-1,1]) {
        const yy=sign*(b-1.05);
        path([[-a+1.1,12+sign*6.25],[-a+1.1,yy],[a-1.1,yy],[a-1.1,12+sign*6.25]],'#776f63',1.1);
        if(!site.breaches) segment(-a,12+sign*5,a,12+sign*5,'#aa9f89',.55);
      }
      if(site.breaches){
        rect(10,b-1.05,9.3,2.6,'#c7c9ae');
        rect(-12,8.5,1.93,17,slate,ink,.55);
        rect(-10,17,4.7,2.51,'#787f76',ink,.5);
      }else rect(0,12,W,9.5,'#faf3e2');
      shed(-10,-13,17,7,slate);
      shed(12,-10,11,10);
      rect(-13,0,7,8,'#a69b83',ink,.7);
      const feet=[[0,-7],[6.4,4.3],[-6.4,4.3]];
      disk(0,0,5.6,paper,ink,1);
      for(const [x,y] of feet){ segment(0,0,x,y,ink,1.1); disk(x,y,.95,ink); }
      path([[0,-3.6],[3.3,2.4],[-3.3,2.4]],ink,.9,rust);
      disk(0,0,1,paper);
    }
    function mine() {
      yardPlan();
      if(site.breaches){
        rect(-20,-1,3.34,34,slate,ink,.56);
        rect(5,0,9.12,2.64,rust,ink,.52);
      }
      shed(23,-19,27,17,slate);
      shed(-20,19,32,14);
      shed(10,18,17,12,slate);
      for (const y of [14,23]) {
        disk(30,y,4.2,trim,ink,.85);
        disk(30,y,2.3,slate,ink,.6);
      }
      // Cable run from the shaft to the winding house.
      rect(-3,-19,33,5,'#948675',ink,.8);
      for(let x=-13;x<13;x+=4) rect(x,-19,1,4.6,ink);
      for(const s of [-1,1]) {
        const yy=-19+8*s;
        segment(-22,-19,-2,yy,ink,1.35);
        rect(-2,yy,3,3,slate,ink,.65);
      }
      rect(-20.3,-17,17,18,shade);
      rect(-22,-19,17,18,'#ac9b83',ink,1.15);
      for(const s of [-1,1]) {
        segment(-30,-19+8*s,-14,-19-8*s,ink,1.35);
        for(const t of [-1,1]) rect(-22+8*s,-19+8*t,3.8,3.8,slate,ink,.7);
      }
      disk(-22,-19,5.75,'#72655a',ink,1);
      for(let i=0;i<4;i++) {
        const dx=4.5*Math.cos(i*Math.PI/4),dy=4.5*Math.sin(i*Math.PI/4);
        segment(-22-dx,-19-dy,-22+dx,-19+dy,paper,.64);
      }
      disk(-22,-19,4.85,null,paper,.76);
      disk(-22,-19,1.7,rust,ink,.75);
    }
    function spoil() {
      const rim=[[-43,-7],[-41,-16],[-36,-22],[-34,-28],[-21,-36],[-11,-38],
        [-3,-36],[8,-35],[17,-27],[23,-25],[30,-17],[29,-12],[39,-4],
        [43,6],[39,13],[37,20],[26,29],[17,31],[10,37],[-2,39],[-11,33],
        [-20,32],[-28,23],[-36,20],[-37,9],[-42,2]];
      // The summit sits off-centre, with the longer scree slope toward the southeast.
      const at=(i,t)=>{
        const [px,py]=rim[i%rim.length];
        const k=t*(1+.09*(1-t)*Math.sin(i*3.1+t*10));
        return [-10+(px+10)*k,-7+(py+7)*k];
      };
      const colors=['#c8b99a','#bcb299','#aea590','#bdb59f','#af9f82','#beb092','#a89b84'];
      for (let j=0;j<7;j++) {
        const t=1-j*.14;
        path(rim.map((_,i)=>at(i,t)),'#796d59',j===0||j===5?.95:.53,colors[j]);
      }
      for(let i=0;i<rim.length;i++) {
        if(i%3!==0) path([at(i,.18),at(i,.46),at(i+1,.63),at(i,.83)],'#615a4f15',.1,'#615a4f23');
        const a=at(i,.30),b=at(i+1,.30),d=at(i,.42),e=at(i+1,.42);
        for(let j=0;j<3;j++) {
          const v=j/3;
          path([[a[0]+(b[0]-a[0])*v,a[1]+(b[1]-a[1])*v],
            [d[0]+(e[0]-d[0])*v,d[1]+(e[1]-d[1])*v]],'#695e4a',j===0?.85:.42);
        }
        for (let j=0;j<3;j++) {
          const [px,py]=at(i,.62+.32*Math.abs(Math.sin(i*41+j*7.8)));
          disk(px+j*.7,py-j*.4,.47+.26*Math.cos(i+j),'#5f574aa6');
        }
      }
      path(rim.map((_,i)=>at(i,.30)),'#655940',1.25);
      disk(-10,-7,1.6,ink,paper,.68);
    }
    try {
      ({plant,works,elevator,hangars,construction,cargo,station,tower,barge,radio,mine,spoil})[type]();
    } finally { c.restore(); }
    return true;
  }
  G.CitySites={draw};
})(globalThis);
