/** MP-153-style visual prop for the Vitok inventory. Arbitrary illustration
 * coordinates; the wood grain, checkering and metal trim are part of the skin. */
'use strict';
function makeMP153(){
  const stream=[],rim='69737a',ink='11161b',cast='363c40',steel='51595f',rubber='222225',edge='45484b';
  function tri(a,b,c,hex){
    const tint=Number.parseInt(hex,16);
    // Oiled walnut, weathered bluing and dark brass share a muted value range.
    const R=tint>>16,G=(tint>>8)&255,B=tint&255,tone=.26*R+.57*G+.17*B;
    const wood=R-G>26&&G-B>8;
    const scale=wood?Math.min(.755,108/R):Math.min(.89,91/Math.max(R,G,B));
    const rgb=[R,G,B].map(v=>Math.round(2+(tone+(v-tone)*(wood?.62:.53))*scale));
    for(const [x,y,z] of [a,b,c])stream.push([z*.00335,y*.00335,(x-500)*.00335,...rgb]);
  }
  function quad(a,b,c,d,k){ tri(a,b,c,k);tri(a,c,d,k) }
  function cap(p,k){for(let j=2;j<p.length;j++)tri(p[0],p[j-1],p[j],k)}
  function stitch(a,b,k){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      quad(a[i],a[j],b[j],b[i],Array.isArray(k)?k[i%k.length]:k)
    }
  }
  function body(rows,poly,tints,capColor){
    let last;
    rows.forEach((v,j)=>{
      const row=poly(...v);
      if(last)stitch(last,row,typeof tints==='function'?tints(j-1):tints);
      if(j===0||j===rows.length-1)cap(row,capColor||tints);
      last=row;
    });
  }
  function flat(p,d,k,s=0,border=k){
    const l=p.map(([x,y])=>[x,y,s-d/2]),r=p.map(([x,y])=>[x,y,s+d/2]);
    cap(r,k);cap(l,k);stitch(l,r,border)
  }
  function box(x,y,X,Y,d,k,z=0,border=k){flat([[x,y],[X,y],[X,Y],[x,Y]],d,k,z,border)}
  function stroke(a,b,width,d,k,z=0,edge=k){
    const [x,y]=a,[X,Y]=b,r=width*.5/Math.hypot(X-x,Y-y),u=(y-Y)*r,v=(X-x)*r;
    flat([[x+u,y+v],[X+u,Y+v],[X-u,Y-v],[x-u,y-v]],d,k,z,edge)
  }
  function pin(x,y,z,r,d,col,k=col,n=8){
    const loop=(s,a)=>Array.from({length:n},(_,i)=>[x+a*Math.cos(i*2*Math.PI/n),y+a*Math.sin(i*2*Math.PI/n),s]);
    const q=loop(z+Math.sign(z)*d,r*.92);stitch(loop(z,r),q,k);cap(q,col)
  }
  function bevel(x,y,Y,d,r=4,dx=0){
    return [[x,y,d-r],[x,y+r,d],[x+dx,Y-r,d],[x+dx,Y,d-r],[x+dx,Y,r-d],[x+dx,Y-r,-d],[x,y+r,-d],[x,y,r-d]]
  }
  function spin(rows,k,capCol,n=16){
    body(rows,(x,y,r)=>Array.from({length:n},(_,j)=>[x,y+r*Math.cos((j+.5)*2*Math.PI/n),r*Math.sin((j+.5)*2*Math.PI/n)]),k,capCol)
  }
  // Slim recoil pad and striped spacer.
  body([[0,-103,15,12,4,8],[3,-110,19,17,5,8],[13,-111,20,19,5,8],[16,-110,19,18,4,8]],bevel,i=>[rubber,'292729',ink][i],rubber);
  body([[16,-110,19,18,4,8],[18,-110,19,18,4,8],[20,-110,19,18,4,8]],bevel,i=>i?ink:'b58b59',ink);
  for(let i=0;i<10;i++){
    let x=.78*i+1.5,y=-97+11*i;
    for(let side of [-1,1])box(x+2,y,x+8,y+3,2,ink,side*17)
  }
  const walnut=['422218','582a19','60301c','743a1e','72381e','814422','763e21','7d4122','8c4f26','824626','794022','94522b','844626','98582f','79401f','854522','784122','62311a'];
  function wood(X){
    const grain=(x,y,Y,d,dx=0)=>{
      const section=[];
      for(let j=0;j<=18;j++){
        const t=j/18,
          w=t+t*(1-t)*(.148*Math.sin(x*.038+t*11)+.052*Math.cos(x*.054+t*19)),
          z=d*(1-.38*Math.pow(Math.abs(2*w-1),3.7));
        section.push([x+w*dx,y+(Y-y)*w,z]);
      }
      return section.concat(section.slice().reverse().map(([x,y,z])=>[x,y,-z]));
    };
    const bands=walnut.concat(['854b28'],walnut.slice().reverse(),['5d2815']);
    body(X,grain,bands,'6a371d');
    // Bookmatched streaks. Anchor the long strokes to adjacent grain rows,
    // creating changing colour and spacing as the stock narrows.
    const rings=X.map(r=>grain(...r));
    for(let side of [-1,1]){
      const row=(n,w,u)=>{
        const j=Math.floor(w),v=w-j;
        const A=rings[n][j],B=rings[n][j+1];
        const C=rings[n+1][j],D=rings[n+1][j+1];
        const p=A.map((a,i)=>(a*(1-v)+v*B[i])*(1-u)+(C[i]*(1-v)+v*D[i])*u);
        p[2]=(p[2]+.32)*side;
        return p
      };
      for(let j=0;j<39;j++){
        const w=.85+j*.427;
        for(let n=0;n<rings.length-1;n++){
          const grainAt=i=>w+.35*Math.sin(w*.9+i*.74)+.16*Math.sin(j*3.1+i*.6);
          const A=grainAt(n),B=grainAt(n+1);
          const damp=.5+.5*Math.sin(j*.92+n*.83);
          const d=.05+.22*damp;
          if(damp<.14||X[n+1][0]-X[n][0]<7)continue;
          const tone=['65351e','90562f','753d21','a0683c','542b19','64331d','8c532b'][j%7];
          quad(row(n,A,0),row(n,B,1),row(n,B+d*.69,1),row(n,A+d,0),tone)
        }
      }
      // Fine lash-like fibres cross the brightest stripes.
      for(let n=0;n<rings.length-1;n++){
        const length=X[n+1][0]-X[n][0];
        if(length<11)continue;
        for(let j=0;j<13;j+=2){
          const t=.22+.19*Math.sin(n*21+j*13.4);
          const k=1.27+j*1.23+.46*Math.cos(j*2.35+n);
          const da=.38*Math.sin(n*2+j*4);
          tri(row(n,k,t),row(n,k+da,t+.55),row(n,k+.09,t+.036),j%3?'9f6237':'522e1d');
        }
      }
    }
    // A slim, lighter reflection running over the rounded comb.
    for(let n=0;n<rings.length-1;n++){
      const a=rings[n][18],b=rings[n+1][18];
      let p=(a,t)=>[a[0],a[1]+.25,a[2]*t];
      for(const s of [-1,1]){
        const v=i=>s*(.55+.24*Math.cos(i*.83));
        quad(p(a,v(n)),p(b,v(n+1)),p(b,v(n+1)+.14),p(a,v(n)+.14),n%3?'ae7046':'9c5e38');
        quad(p(a,s*.98),p(b,s*.98),p(b,s*.82),p(a,s*.82),'6d361f')
      }
    }
  }
  wood([[20,-110,19,18,8],[46,-103,20,19,6],[89,-91,24,20],[130,-79,28,20],[169,-68,30,18],[191,-64,30,17],[203,-66,29,17],[213,-73,25,17],[220,-77,17,17],[230,-74,15,16],[240,-73,18,16],[248,-52,23,16],[255,-37,29,17],[267,-25,36,17],[277,-21,39,18],[293,-18,42,18]]);
  body([[215,-77,-71,15,2],[220,-80,-75,16,2],[239,-76,-70,15,2],[242,-74,-69,14,2]],bevel,'342426','4d3222');
  body([[290,-18,42,18],[293,-18,42,18],[296,-17,41,18]],bevel,i=>i?'5d4c38':ink,ink);
  // Pressed walnut panels.
  for(let side of [-1,1]){
    const z=side*16.6;
    const cheek=[[212,-31],[217,-8],[234,5],[272,22],[252,-15],[228,-58],[217,-62]];
    flat(cheek,1,'703218',z,'502614');
    for(let i=0;i<11;i++){
      const x=218+i*4.2;
      stroke([x, -9+i*2.35],[x-i*.5, -55+i*6.25],.9,1,'4c2518',z+side*.65);
    }
    for(let i=0;i<9;i++){
      let x=Math.max(216,212+2.3*i);
      stroke([x,-16-i*4.85],[255-i*4.2,9-i*7.9],.8,1,'9e5830',z+side*.74)
    }
    stroke([218,-7],[266,18],1.6,1,'bc7742',z+side*1.2);
  }
  // Blackened steel with a broad bevel along the top.
  function shell(x,y,Y,d,t){
    const q=[[y,d-6],[y+2,d-2],[y+6,d],[Y-15,d],[Y-9,d-1],[Y-5,d-3],[Y-1,d-8],[Y,d-13]];
    const right=q.map(([j,k])=>[x+t*((j-y)/(Y-y)),j,k]);
    return right.concat(right.slice().reverse().map(([x,y,z])=>[x,y,-z]))
  }
  const sides=['151a1e','383e43','282d32','383f45','4f5c64','353d43','20262a'];
  body([[292,-18,41,18,0],[304,-19,47,19,10],[325,-20,51,19,12],[451,-20,51,19,0],[466,-17,49,18,0]],shell,sides.concat([cast],sides.slice().reverse(),[ink]),cast);
  for(let s of [-1,1]){
    box(316,30,459,31.4,.8,steel,s*19);
    box(347,-15,446,-13,.8,'44494c',s*18.6);
    box(449,-11,451,29,1,ink,s*19);
    box(455,-8,457,29,1,steel,s*18.7);
    for(let [x,y] of [[308,-7],[343,-5],[421,-7],[442,15]]){
      pin(x,y,s*19,3.8,1,ink);pin(x,y,s*20,2.4,.8,steel);
    }
  }
  flat([[352,9],[359,5],[444,5],[445,27],[360,27],[352,22]],1.3,ink,-19.8);
  box(380,6,443,25,2.1,'768084',-20.6,steel);
  box(382,8,443,11,1,'464e53',-21.4);
  box(388,21,441,23,1.3,'a2aaa8',-21.5);
  // Rounded knob on the same right face as the slot. The narrow stem
  // naturally hides behind the cover from the shoulder camera.
  pin(409,16,-19,4.7,15,steel,cast);
  pin(409,16,-33,4.7,13,cast,edge);
  pin(409,16,-43,7.8,11,cast,steel);
  pin(409,16,-54,6.85,2,edge,rim);
  pin(409,16,-56,4.6,.8,ink,steel);
  // A subdued silver inlay on the reverse side.
  for(let a=0;a<3;a++){
    let x=365+a*14,y=15+3*Math.sin(a*2.4);
    tri([x-9,y+6,19.7],[x+1,y,19.7],[x,y-3,19.7],'a48962');
    tri([x+2,y-2,19.7],[x,y-3,19.7],[x+10,y+6,19.7],'cfab73')
  }
  const guard=[[302,-16],[303,-28],[309,-39],[318,-44],[344,-44],[352,-40],[358,-30],[359,-17]];
  for(let j=1;j<guard.length;j++)stroke(guard[j-1],guard[j],4.7,13,ink,0,edge);
  box(302,-23,364,-17,19,rubber);
  stroke([322,-21],[321,-30],5,7,'ac9162');
  stroke([321,-30],[326,-37],3.7,7,'b69761');
  pin(308,-24,-8,3,2,cast);pin(308,-24,-10,2,1,'94382a');
  // Long polished top line and spaced rail.
  const metal=['313940','4b555d','5f686e','363f44','20262a','161c20','212529','2e3439','292e32','212529','161c20','20262a','363f44','5f686e','4b555d','313940'];
  spin([[455,34,14],[491,34,14],[576,34,11.7],[660,34,11.3],[986,34,10.6],[998,34,11]],metal,ink);
  spin([[996,34,11.4],[1000,34,11.4]],cast,'14191b');
  spin([[1000,34,9],[1000.5,34,9]],steel,'070a0d');
  for(let i=0;i<13;i++)box(459+43*i,42,468+43*i,51,6,cast,0,ink);
  box(451,50,994,53,8,cast,0,steel);
  box(981,53,988,56.5,5,'b84f28',0,'dc7942');
  box(982,56.5,987,57.4,4,'ef925d');
  // Front wood and inset textured panels.
  spin([[458,0,15],[666,0,14],[681,0,12]],cast,ink);
  wood([[464,-16,23,17],[468,-20,25,20],[479,-22,27,22],[517,-22,26,22],[552,-21,25,22],[599,-20,25,22],[626,-20,23,22],[645,-17,20,19],[649,-13,15,16]]);
  for(let s of [-1,1]){
    const z=22.3*s;
    flat([[475,14],[488,16],[619,14],[633,8],[624,5],[487,7]],1.5,'623015',z);
    stroke([491,7],[620,5],1,1,'bd7235',z+s*.95);
    flat([[488,-13],[507,2],[616,1],[603,-13]],1,'7b3b1d',z);
    for(let i=0;i<21;i++){
      let x=494+i*5.25;
      stroke([x,-12],[x+13,1],1.3,1,'542815',z+s*.75);
      stroke([x+2,1],[x+12,-12],.8,1,'a55a28',z+s*.92);
    }
    stroke([490,-14],[606,-14],1,1,'bc7742',z);
  }
  spin([[649,0,15],[652,0,16],[668,0,16],[674,0,13]],cast,ink);
  for(let i=0;i<4;i++)spin([[652+i*4,0,16.3],[654+i*4,0,16.3]],'1b2125',ink,12);
  for(let [x,y] of [[72,-99],[661,-17]]){
    box(x-3,y-3,x+3,y+5,9,ink);
    for(let z of [-1,1])pin(x,y,z*4,2.8,1,steel);
    box(x-2,y-7,x+2,y-5,21,cast);
    for(let z of [-1,1])box(x-2,y-6,x+2,y,2,cast,z*9)
  }
  // Blued steel with rolled edges, catch lights and a slender top insert.
  function band(x,X,z,Z,y,c){
    quad([x,y,z],[X,y,z],[X,y,Z],[x,y,Z],c)
  }
  band(330,459,-4.8,4.8,51.09,'1c2226');
  for(const s of [-1,1]){
    band(335,455,4.0*s,4.82*s,51.51,'58646a');
    band(326,459,5.1*s,6.1*s,51.52,'7b8584');
    const strip=(x,X,y,Y,z,Z,c)=>quad([x,y,s*z],[X,y,s*z],[X,Y,s*Z],[x,Y,s*Z],c);
    strip(338,448,48.95,49.94,10.33,9.28,'7c878b');
    strip(337,448,42.01,43.08,17.92,17.48,'232a2f');
    strip(336,448,36.03,37.5,19.22,18.99,'535d61');
    strip(331,448,-14.35,-12.94,19.15,19.24,'1b2226');
    strip(331,448,-13.02,-12.12,19.15,19.24,'5d6668');
    for(let i=0;i<6;i++)strip(341+i*15,349+i*15,28.61,29.3,19.64,19.73,i%2?'636b6e':'727572');
    const plate=(x,y,w,h,z,k)=>cap([[x,y,z*s],[x+w,y,z*s],[x+w,y+h,z*s],[x,y+h,z*s]],k);
    // Fine rolled pin surrounds and small enamel proof marks.
    for(const [x,y] of [[308,-7],[343,-5],[421,-7],[442,15]]){
      pin(x,y,20.84*s,1.58,.39,'222629','181a1d',8);
      plate(x-1,y-.3,2,.56,21.4,'787d7b')
    }
    for(let j=0;j<4;j++)plate(316+j*3,2.4,1.1,2.67,19.42,'968269');
    for(const [x,y,l] of [[312,29,9],[331,31,6],[341,-14,8],[401,-13,15],[421,31,16],[451,27,6]]){
      tri([x,y,s*19.98],[x+l,y,s*19.98],[x+l*.2,y+.91,s*19.98],'929796')
    }
    plate(492,9.5,123,1,23.28,'492317');
    stroke([475,-9],[484,-16],1.3,1,'4c2715',s*21.15);
    plate(496,-15.6,107,1.1,22.17,'492618');
    for(let j=0;j<5;j++)plate(478+j*31,-17.4,14,.91,20.98,'c4884e');
    stroke([24,-100],[31,14],1.2,.7,'b37843',s*15.3)
  }
  // Controlled patina around the upper joint, visible from the back.
  body([[286,-20,42,18,4],[290,-20,43,19,4],[293,-18,42,18,4]],bevel, i=>i?'4b4842':'272323',ink);
  for(let i=0;i<2;i++){
    const x=309+i*6;
    body([[x,-17.5,47.1+i,19.1,11],[x+2,-17.5,47.2+i,19.1,11]],shell,
      i?'4b5458':'1c2123',ink)
  }
  for(let j=0;j<20;j++){
    const x=336+j*5.73;
    band(x,x+1.83,-3.6,3.6,51.22,j%4?'31383b':'414749');
  }
  for(let i=0;i<58;i++){
    const x=458+i*9.18;
    band(x,x+3.1,-3.88,3.88,53.12,'252b2f');
    band(x,x+1,-3.8,3.8,53.17,'69716f');
  }
  for(let s of [-1,1]){
    band(462,989,s*3.22,s*4.05,53.18,'74807f');
    quad([478,43,s*11.88],[594,41.09,s*9.61],[596,42.17,s*8.92],[478,44,s*11.27],'868e8f');
    quad([589,40.31,s*10.24],[985,39.68,s*9.32],[985,40.36,s*8.93],[589,40.98,s*9.87],'667075')
  }
  // Small brass inlays in the dark checkered panels.
  for(let s of [-1,1]){
    let z=s*23.62;
    for(const [x,y] of [[555,-6],[555,-7]]){
      cap([[x-7,y,z],[x,y+5,z],[x+7,y,z],[x,y-4,z]],'512815')
    }
    cap([[548,-6,z],[555,-2,z],[562,-6,z],[555,-9,z]],'96663d');
    cap([[551,-6,z],[555,-3,z],[559,-6,z],[555,-8,z]],'49291a')
  }
  // The rolled spacer catches a thin glint all around the wood joint.
  for(let i=0;i<3;i++){
    const x=274+i*4;
    band(x,x+2,-9.6,9.6,39.2+(i-1)*.8,i===1?'be8d5b':'562f1d')
  }
  for(let s of [-1,1]){
    const p=(x,y)=>[x,y,s*20.73];
    for(let i=0;i<5;i++){
      const x=108-14*i, y=-29-i*4;
      tri(p(x-12,y-2.1),p(x+15,y+1.3),p(x,y+.9),i%2?'a26235':'552b18')
    }
    const e=(x,y)=>[x,y,s*19.56];
    for(let j=0;j<7;j++){
      const x=364+j*4;
      tri(e(x,1),e(x+2,1),e(x+1.5,3.2),'808381')
    }
  }
  const buf=Buffer.alloc(stream.length*9);
  stream.forEach((v,j)=>v.forEach((a,i)=>{
    if(!Number.isFinite(a))throw Error('Missing vertex');
    if(i<3)buf.writeInt16LE(Math.round(a*3600),9*j+2*i);
    else buf[9*j+3+i]=a
  }));
  return buf.toString('base64')
}
module.exports=makeMP153;
