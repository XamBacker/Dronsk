/* Дронск. Векторная панорама для планшета. Статичный ландшафт, живая группа
   дронов и дым. Освещение следует игровым часам. */
(function(G){
'use strict';
const themes=[
[0,'07162b 18315a 334276 7569a0 979bc5 4f5584 303e6b 25365a 192b4d 10203b 071225 040d1d dbeeff'],
[4.4,'071529 17345d 524c83 c27785 f2acab 795d88 5d507c 343c67 252c50 162541 0c1a32 071324 ffe7d2'],
[6,'283468 815e98 f99a99 ffd59a fff3bb ee9983 b97681 955e78 614964 373852 192941 0e1e32 fffedc'],
[8,'335789 5999bc a4cedb ffe0b0 fff3d8 afabaf 8a9eb0 67879c 506879 355061 1d3949 102437 fff8dd'],
[12.5,'1c5d96 3d9bcc 91d3e1 d4eddf fff5d9 a6c9c4 76a8af 588ba0 3e6e82 255267 12394e 0b2238 fffdef'],
[16.9,'364d80 6784ac e9a790 ffd491 fff3b4 e2997d b68585 8b7084 555274 333853 1f2c46 0d1d34 fffff3'],
[18.4,'44162d 9c2331 ef4923 ff982d ffd778 e19674 bd5e4d 8a3c48 58283b 342139 171b32 0b1123 fff2b1'],
[19.3,'300e21 8d0b1c df2711 ff7317 ffbc55 db7850 b84631 822937 522034 30172a 191323 090d1c ffe28d'],
[20.55,'190e25 650a21 b71714 ff5515 ff932c ae4d36 862734 621e32 40182e 22152b 121326 080c1a ffb047'],
[21.6,'10162d 293361 543e7b a36291 f99187 87517e 634375 493965 302950 1c2141 0c172e 090f21 fee9cf'],
[24,'07162b 18315a 334276 7569a0 979bc5 4f5584 303e6b 25365a 192b4d 10203b 071225 040d1d dbeeff']
].map(([t,s])=>[t,s.split(' ').map(x=>x.match(/../g).map(n=>parseInt(n,16)))]);
function scenery(){
 let seed=4391;
 const r=()=>((seed=seed*16807%2147483647)/2147483647),f=v=>Math.round(v*10)/10;
 const path=(p,c,o=1)=>'<path d="'+p+'" fill="'+c+'" opacity="'+o+'"/>',
 line=(d,c,w=1,o=1)=>'<path d="'+d+'" stroke="'+c+'" fill="none" stroke-width="'+w+'" opacity="'+o+'"/>',
 rect=(x,y,w,h,c,o=1)=>'<rect x="'+f(x)+'" y="'+f(y)+'" width="'+f(w)+'" height="'+f(h)+'" fill="'+c+'" opacity="'+o+'"/>',
 group=(d,body)=>'<g transform="'+d+'">'+body+'</g>',v=j=>'var(--p'+j+')';
 const grad=(id,stops,rad=false)=>'<'+(rad?'radialGradient':'linearGradient x1="0" x2="0" y1="0" y2="1"')+' id="'+id+'">'+stops.map(([offset,c,a=1])=>'<stop offset="'+offset+'" stop-color="'+c+'" stop-opacity="'+a+'"/>').join('')+'</'+(rad?'radialGradient':'linearGradient')+'>';
 // A single foreshortened quad seen from below. Reuse its outline at every
 // distance so the flight adds no canvases, image requests or animation timers.
 function quad(){
  const ink=v(11),edge=v(4),steel=v(9);
  let d=path('M-65 -3L-23 -1L31 -20L38 -15L-3 3L65 8L67 14L-13 9L-43 21L-49 14L-26 5L-66 3Z',ink);
  for(const [x,y,a] of [[-65,-1,1],[37,-17,4],[67,10,1],[-46,18,4]]){
   const blades='M-39 1Q-32 -3 -12 -2L-3 -1H3L18 -2L39 -1Q32 3 12 2H-11Z';
   d+=group('translate('+x+' '+y+')',path('M-7 -7L-5 -10H-2L-1 -15H1L2 -10H5L7 -7V2L4 5H-5L-7 2Z',ink)+
    line('M-5 -6H4M-5 -4V0',edge,1,.46)+
    group('translate(0 -13) rotate('+a+')',path(blades,ink)+'<ellipse rx="39" ry="3.3" fill="'+ink+'" opacity=".22"/>'))
  }
  // Twin aerials, strapped battery, open camera cage and suspended payload.
  d+=line('M16 -6L31 -31M24 -15L47 -26M-20 -9Q-19 -25 -6 -15',ink,2.1)+
    line('M28 -26L32 -33M41 -23L50 -28',ink,4)+
    path('M-30 -6L-19 -10V-17L-14 -20L14 -19L20 -14V-10L29 -8L25 1L12 5L10 15L-14 16L-22 11L-30 9Z',ink)+
    path('M-20 -14L-14 -20L14 -19L-13 -17L-13 -12L-17 -12ZM3 -17H8V-10H3Z',steel)+
    line('M-14 -19H11M-25 -9L-15 -11H11M-29 -6V-1M8 11L13 5',edge,1.3,.73)+
    path('M-18 17Q-28 17 -31 24Q-27 30 -18 31L9 30L22 26L30 26L39 31H45L42 25L45 18H39L30 22H22L10 17Z',ink)+
    path('M-14 17V31H-10V17ZM6 17L4 30H8L10 17Z',steel)+
    line('M-28 22Q-24 18 -17 18H8M-10 14L-10 18M10 15V18M-14 19V26M9 18L8 24',edge,1.15,.63)+
    '<circle cx="-24" cy="0" r="5" fill="'+steel+'"/><circle cx="-24" r="3.3" fill="#060d1a"/><circle cx="-25" cy="-1" r="1.1" fill="'+edge+'"/>';
  return '<g id="fpvShape">'+d+'</g>'
 }
 // The two banks meet at the saddle. The same contour clips the reflections
 // and outlines the wet edge, so neither can end on a horizontal seam.
 const river='M880 463C907 466 852 469 885 473S951 477 929 482C902 488 781 492 834 501'+
  'C884 509 1064 505 984 522C939 531 761 542 835 557C916 573 1142 572 1116 610'+
  'C1094 643 792 646 771 670C740 703 1264 686 1300 743C1380 820 1025 852 1416 969'+
  'H220C660 797 1176 815 950 760C799 723 469 724 531 673C576 636 1025 631 973 607'+
  'C941 592 659 582 721 551C754 535 956 522 917 517C872 512 741 503 807 493'+
  'C850 487 934 482 905 479C883 476 855 474 868 471C878 468 897 467 880 463Z';
 let s='<svg xmlns:xlink="http://www.w3.org/1999/xlink" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="0 0 1600 960" preserveAspectRatio="none" id="panorama"><defs>'+
 quad()+
 grad('poleShade',[[0,v(10),0],[.21,v(11),.65],[.42,v(11),1]])+
 grad('sunDisc',[[0,v(12)],[.71,v(12)],[1,v(4)]])+
 // Cool ambient light in the shadow of the foreground trees.
 grad('signShadow',[[0,v(10),.68],[.35,v(11),.69],[.73,v(11),.73],[1,v(11),.81]])+
 grad('enamel',[[0,v(4)],[.18,v(3)],[.62,v(4)],[1,v(6)]])+
 grad('slopes',[[0,v(5)],[.25,v(5)],[.74,v(6)],[1,v(7)]])+
 grad('mist',[[0,v(4),.47],[.42,v(3),.25],[1,v(3),0]],true)+
 grad('foothills',[[0,v(5),0],[.35,v(6),.42],[.73,v(7),.87],[1,v(8)]])+
 grad('townShade',[[0,v(7),0],[.072,v(7),.12],[.15,v(8)],[1,v(8)]])+
 grad('shore',[[0,v(5),.05],[.16,v(6),.45],[.29,v(8),.64],[.46,v(9),1]])+
 grad('plume',[[0,v(9),0],[.26,v(9),.05],[.53,v(9),.16],[.79,v(10),.29],[1,v(10),.47]])+
 grad('wisp',[[0,v(7),0],[.57,v(7),.15],[.88,v(8),.31],[1,v(9),.21]])+
 grad('puff',[[0,v(8),.48],[.6,v(9),.22],[1,v(9),0]],true)+
 grad('vault',[[0,v(0)],[.18,v(1)],[.37,v(2)],[.48,v(3)],[.57,v(4)],[1,v(6)]])+
 grad('flare',[[0,v(12),1],[.18,v(4),.98],[.4,v(3),.68],[.65,v(3),.15],[1,v(3),0]],true)+
 grad('surface',[[0,v(4),.4],[.078,v(4),.88],[.17,v(4)],[.25,v(3)],[.36,v(6)],[.57,v(8)],[1,v(10)]])+
 grad('glint',[[0,v(12),.95],[1,v(3),0]],true)+
 grad('bottom',[[0,'#050b20',0],[.42,'#080e23',.2],[1,'#030817',.88]])+
 '<clipPath id="bend"><path d="'+river+'"/></clipPath></defs>';
 s+=rect(0,0,1600,960,'url(#vault)');
 let stars='';for(let j=0;j<125;j++){const x=f(r()*1600),y=f(10+r()*455),a=f(.6+r()*1.8);stars+=rect(x,y,a,a,'#eff9ff',f(.2+.78*r()))}
 s+='<g id="nightStars">'+stars+'</g>';
 function cloud(x,y,w,h,near){
 if(y>330)h*=.24;
 let up=[],bottom=[];
 for(let j=0;j<=32;j++){
  const t=j/32,b=Math.pow(Math.sin(Math.PI*t),.8),yy=(.16-.37*t+.12*Math.sin(t*7))*h;
  up.push([f(t*w),f(yy-h*b*(.6+.24*Math.cos(17*t)+.18*Math.cos(25*t)+.35*r()))]);
  bottom.unshift([f(t*w),f(yy+h*b*(.12+r()*.13))])
 }
 let d=path('M'+up.join('L')+'L'+bottom.join('L')+'Z',near?v(0):v(1),near?.30:.19);
 d+=path('M'+bottom.join('L')+'L'+bottom.slice(1,-1).reverse().map(([a,b],i)=>[a,f(b+r()*h*.12)]).join('L')+'Z',v(4),.57);
 for(let i=0;i<5;i++){let a=f(r()*w),b=f(h*(.2+.22*r())-.25*h*a/w);d+=path('M'+a+' '+b+'l'+f(w*.23*r())+' '+f(-1-h*.09)+'l'+f(w*.16)+' 0z',v(4),.5)}
 return group('translate('+x+' '+y+')',d)
 }
 s+='<g class="frontClouds">';
 for(let a of [[-130,188,586,90],[31,222,461,18],[301,270,276,24],[830,134,902,91],[1190,261,534,72],[1049,296,575,35],[-88,400,631,70],[85,424,528,28],[510,394,159,9],[983,389,341,16],[1291,407,402,54],[677,222,191,8],[484,336,199,9]])s+=cloud(...a,a[1]<210);
 s+='</g><g class="distantClouds">';
 for(let j=0;j<24;j++)s+=cloud(f(r()*1750-200),f(372+r()*140),f(58+226*r()),f(3+14*r()),false);
 s+='</g><g id="dayStar"><ellipse rx="477" ry="387" fill="url(#flare)"/><circle r="81" fill="url(#sunDisc)"/>'+path('M-97 29L-57 27L27 29L-54 31ZM31 52L104 50L120 55L-19 53ZM-76 6L-130 4L-29 5Z',v(3),.59)+'</g>';
 s+='<g id="moonStar"><circle r="102" fill="url(#glint)" opacity=".32"/><path fill="#f3f5ff" d="M11 -34A35 35 0 1 0 34 9A32 32 0 0 1 11 -34"/></g>';
 // One opaque pair of rounded slopes descends towards the river. Keep
 // the perspective of each row of fields tied to that same valley floor.
 function slope(x,t){
  const u=x-880,width=(u<0?514:439)+72*t;
  const arc=Math.min(1,Math.abs(u)/width);
  const fall=(1-Math.cos(arc*Math.PI))*.5;
  const roll=(u<0?36:31)-11*Math.sin(Math.max(0,Math.abs(u)-width)*.005)**2;
  return f(463+132*t-fall*(1-.46*t)*roll+4*Math.sin(u*.012+t*3)*t)
 }
 function contour(l,u,t,end=t){
  const points=[],n=Math.ceil((u-l)/18);
  for(let i=0;i<=n;i++){
   const x=f(l+(u-l)*i/n);
   points.push([x,slope(x,t+(end-t)*i/n)])
  }
  return points
 }
 function belt(l,u,t,end){
  const h=3+8*t,base=contour(l,u,t,end);
  let edge='M'+base[0];
  for(let x=l;x<u;){
   const b=slope(x,t+(end-t)*(x-l)/(u-l)),a=h*(.22+.78*r()),w=f(h*(.32+.54*r()));
   edge+='Q'+f(x+w*.45)+' '+f(b-1.6*a)+' '+f(x+w)+' '+f(b-.18*a);
   x+=w+(r()<.08?3*h*r():0)
  }
  return path(edge+'L'+base.reverse().join('L')+'Z',v(8),.11+.12*t)
 }
 s+='<g id="farmland">'+path('M'+contour(0,1600,0).join('L')+'V597H0Z','url(#slopes)');
 const levels=[0,.075,.18,.33,.53,.78,1.08];
 for(let i=0;i<levels.length-1;i++){
  const t=levels[i],next=levels[i+1],project=x=>f(x+(x-880)*(next-t)*.62);
  for(let x=-60;x<1600;){
   const end=f(x+(102+180*t)*(.58+r()));
   const a=project(x),b=project(end),ink=[3,4,5,6,7,8][Math.floor(r()*6)];
   s+=path('M'+contour(x,end,t).join('L')+'L'+contour(a,b,next).reverse().join('L')+'Z',v(ink),.055+.06*t);
   if(i>1&&r()<.46){
    let rows='';
    for(let j=1;j<=4;j++)rows+='M'+contour(x,end,t+(next-t)*j/5).join('L');
    s+=line(rows,v(4),.85,.1)
   }
   if(r()<.73&&i>0)s+=belt(x+1,end-2,t,t);
   x=end
  }
 }
 for(const row of [[20,262,.24,.46],[380,620,.55,.3],[526,747,.72,.47],[1021,1342,.38,.6],[1290,1600,.7,.36]])
  s+=belt(...row);
 s+='<ellipse cx="876" cy="466" rx="462" ry="104" fill="url(#mist)"/></g><!--drift-->';
 // Smoke rises from the tree lines. Each column has a different profile;
 // its outer edge and core disperse separately. No blur filters or particle loop.
 function smoke(index,x,t,w,h,drift,alpha){
  const y=slope(x,t);
  const pos=(t,side)=>[f(-drift*t*t+w*side),f(-h*t)];
  function ribbon(width,ink,lean){
   const left=[],right=[];
   for(let i=0;i<=16;i++){
    const t=i/16,mid=lean*t+.1*Math.sin(t*18+x)+.14*(r()-.5);
    const spread=width*(.12+Math.pow(t,.77)*1.12);
    left.push(pos(t,mid-spread*(.56+.64*r())));
    right.push(pos(t,mid+spread*(.59+.62*r())))
   }
   function flank(points,direction){
    let d='';
    for(let i=1;i<points.length;i++){
     const [a,b]=points[i-1],[u,v]=points[i];
     const bulge=w*(.025+.15*r());
     d+='Q'+f((a+u)/2+direction*bulge)+' '+f((b+v)/2)+' '+points[i]
    }
    return d
   }
   right.reverse();
   return path('M'+left[0]+flank(left,-1)+'L'+right[0]+flank(right,1)+'Z','url(#'+ink+')')
  }
  let body=ribbon(1.26,'wisp',.22)+ribbon(.87,'plume',-.24)+ribbon(.46,'plume',.16);
  // Thin, soft pockets of soot break up the sides and fade with height.
  for(let i=0;i<13;i++){
   const t=(i+1)/14,[cx,cy]=pos(t,(r()-.5)*t),size=w*(.3+t*(.58+r()));
   body+='<ellipse cx="'+cx+'" cy="'+cy+'" rx="'+f(size)+'" ry="'+f(size*.87)+'" fill="url(#puff)" opacity="'+f(.92*(1-t))+'"/>'
  }
  return '<g class="fieldSmoke" opacity="'+alpha+'" transform="translate('+x+' '+y+')"><g id="smokeMotion'+index+'">'+body+'</g></g>'
 }
 const columns=[[218,.33,23,151,62,.51],[346,.18,14,92,25,.38],[666,.33,30,193,90,.63],
   [709,.18,13,91,32,.39],[1124,.33,22,160,40,.5],[1323,.33,38,235,114,.62],[1362,.33,15,111,39,.43]];
 columns.forEach((a,i)=>{s+=smoke(i,...a)});
 // Stagger the pairs vertically and leave gaps across the sun. Fixed offsets
 // avoid jitter when the view changes size or a VR eye is redrawn.
 const flight=[
  [-188,2,.22,-13,.60],[-145,-24,.31,17,.75],[-118,-15,.18,4,.56],
  [-111,22,.39,9,.83],[-74,11,.25,-14,.72],[-45,-25,.42,-8,.88],
  [-14,20,.51,13,.95],[58,-6,.93,-11,1],[111,25,.28,18,.8],[151,-24,.34,7,.86]
 ];
 s+='<g id="fpvFlight" transform="translate(888 442) scale(.47 .44)">';
 flight.forEach(([x,y,k,bank,a],i)=>{
  s+='<g id="airMotion'+i+'">'+group('translate('+x+' '+y+') rotate('+bank+') scale('+(k*.5)+')','<use xlink:href="#fpvShape" opacity="'+a+'"/>')+'</g>'
 });
 s+='</g><!--town-->';
 // Faces of damaged blocks. The tops of the broken bays also clip
 // the window rows, leaving open air visible through the gaps.
 function district(a,b,y,h,c){
 let blocks='',sides='',cuts='',windows='',iron='';
 for(let x=a;x<b;){
  const w=Math.round(h*(.35+.85*r())),hh=Math.round(h*(.24+.74*r())),top=f(y-hh),edge=Math.round(w*.2);
  const ruined=w>18&&hh>16&&r()>.26,wall=Math.min(w-8,edge+2+(r()*w*.25|0));
  let roof='M'+x+' '+y+'V'+top;
  let gap=0,brokenEnd=0;
  if(ruined){
   gap=Math.ceil((.26+.41*r())*hh);
   brokenEnd=Math.min(w,wall+Math.floor(w*(.36+.5*r())));
   const nib=wall+Math.floor((brokenEnd-wall)*.38);
   roof+='h'+wall+'l-1 3 2 1 -3 1V'+(top+gap-3)+'l3 -2 1 4L'+(x+nib)+' '+(top+gap)+'l2 -3 1 1L'+(x+brokenEnd)+' '+(top+Math.floor(gap*.44));
   if(brokenEnd<w)roof+='l-1 -2 2 -1V'+(top+2)+'H'+(x+w);
   if(w>33){
    const L=x+wall-1,T=top+gap;
    iron+='M'+(L-4)+' '+top+'l-2 -6M'+L+' '+(top+3)+'l2 -9M'+(L-1)+' '+(T-4)+'l5 -8M'+(L+4)+' '+T+'v-6';
    if(gap>13)iron+='M'+L+' '+(top+7)+'l'+Math.floor(w*.19)+' 2M'+L+' '+(top+11)+'l'+Math.floor(w*.1)+' 2';
   }
   cuts+='M'+(x+wall-4)+' '+(top+3)+'l1 3 -2 3 3 4v'+Math.floor(gap*.64)+'l-2 -1 -2 3 3 1 4 -2v-'+Math.floor(gap*.64)+'l-3 -3 1 -6z';
  }else{
   roof+='h'+w;
   if(w>30&&r()>.43)blocks+='M'+(x+3)+' '+top+'v-3h'+(w*.29|0)+'v3z';
  }
  blocks+=roof+'V'+y+'z';
  sides+='M'+x+' '+top+'h'+edge+'v'+hh+'h-'+edge+'z';
  if(h>40)for(let i=top+5;i<y-3;i+=8)for(let j=x+edge+3;j<x+w-4;j+=7){
   if(ruined&&j+5>=x+wall&&j<x+brokenEnd+3&&i<top+gap+1)continue;
   windows+='M'+j+' '+i+'h'+(r()<.21?5:3)+'v4h-'+(j+4>=x+w?2:3)+'z';
  }
  x+=w+2+Math.floor(r()*6)
 }
 return path(blocks,v(c))+path(sides,v(c-1),.59)+path(windows,v(c+1),.86)+path(cuts,v(c+1),.79)+line(iron,v(c),1.2)
 }
 // A partly collapsed slab block with exposed floors, tilted masonry and lintels.
 function ruin(x,y,k,ink,sign=1){
  const wall=v(ink),dark=v(ink+1),edge=v(ink-1);
  let d=path('M0 0V-97H19V-103H36V-98H44L41 -93H47V-87H44V-72L46 -69H43V-55L48 -52V-48L55 -47L58 -38L66 -35L75 -38L81 -46L84 -43V-58H90L89 -65H95V-79H112V-76H128V0Z',wall);
  d+=path('M0 0V-97H16V0ZM112 0V-76H128V0Z',edge,.5);
  d+=path('M39 -89L44 -87V-72L46 -69L43 -68L43 -55L48 -52V-48L55 -47L58 -38L66 -35L75 -38L80 -44H84V-58H90V-48H94V-36H85L82 -23L73 -14L55 -22L49 -31L46 -42L34 -52L37 -61L35 -67L39 -75Z',dark);
  let floors='M42 -89l11 1M42 -80l18 1M43 -70l11 2M45 -59l12 4M83 -56L73 -55M85 -47L71 -44';
  floors+='M44 -70L63 -40M83 -54L62 -33M84 -64l-16 9 -3 17';
  let wire='M29 -101v-10M31 -102l2 -4M41 -98l1 -9M44 -96l5 -8M52 -79l2 -10M48 -70l-1 -17M85 -58l2 -16M94 -77l-3 -12M100 -78v-11M112 -77l3 -5M5 -95v-9M35 -96L30 -110M109 -78V-94h12';
  d+=line(floors,wall,2.4)+line(wire,wall,1.3);
  let grid='';
  for(let i=0;i<8;i++)for(let j=0;j<13;j++){
   let x=3+j*9,y=-90+i*11;
   if(x>31&&x<94||x>94&&y<-70||x>20&&x<39&&y>-50)continue;
   grid+='M'+x+' '+y+'h5v7h-5z'
  }
  d+=path(grid,dark,.88)+path('M-3 -4L13 -12L25 -10L33 -24L40 -23L48 -38L53 -33L58 -35L72 -25L76 -28L83 -24L91 -31L100 -19L109 -20L131 -6V0H-3Z',dark,.82);
  d+=line('M16 -91V-12M112 -75V-23M108 -62H128M38 -78H16',dark,1.3,.7);
  return group('translate('+x+' '+y+') scale('+(k*sign)+' '+k+')',d)
 }
 // Beyond the third visible bend there are only fields and tree lines.
 // The continuous near skyline is drawn once, around the damaged bridge.
 s+=rect(0,507,1600,106,'url(#foothills)');
 // Silhouettes of willow groves soften the edges of the town at each bend.
 function grove(l,u,y,dy,h,ink,alpha){
  let d='M'+l+' '+y;
  for(let x=l;x<u;){
   const t=(x-l)/(u-l),a=h*Math.sin(t*Math.PI)*(.27+.9*r());
   const w=f(2+r()*h*.9),base=y+dy*t;
   d+='Q'+f(x+w*.44)+' '+f(base-1.6*a)+' '+f(x+w)+' '+f(base-.3*a);
   x+=w
  }
  return path(d+'L'+u+' '+(y+dy+h*.4)+'L'+l+' '+(y+h*.4)+'Z',v(ink),alpha)
 }
 s+=grove(562,758,541,-7,7,7,.24)+grove(973,1192,533,6,6,7,.25)+
  grove(870,1150,561,-4,10,7,.4)+grove(494,742,553,4,9,7,.53)+
  grove(533,767,567,8,15,8,.74)+grove(969,1176,579,-11,14,8,.63);
 // Keep the original foreground buildings stable if the landscape changes.
 seed=2049222185;
 function tower(x,y,scale,c){
 let k=v(c),d='M-26 0L-6 -121L0 -211L6 -121L26 0M-13 -121H13L0 -222Z';
 for(let i=0;i<10;i++){let z=i*20,w=25-.117*z,u=w-2.34;d+='M-'+f(w)+' -'+z+'L'+f(u)+' -'+(z+20)+'H-'+f(u)+'L'+f(w)+' -'+z}
 d=line(d,k,2.1)+rect(-1.6,-258,3.2,63,k)+rect(-9,-171,18,8,k)+rect(-17,-117,34,10,k)+rect(-4,-236,8,21,k);
 return group('translate('+x+' '+y+') scale('+scale+')',d)
 }
 s+=tower(449,589,.87,8);
 function works(x,y,scale){
 let k=v(8),d=path('M0 0V-45H27V-67H80V-59L110 -78V-59L143 -78V-55H190V0Z',k);
 d+=path('M105 -10c13 -26 18 -59 12 -84h14l2 13 3 -2 5 7 3 -5 5 -1 1 -12h8c-4 23 -4 45 14 84Z',k);
 d+=path('M177 -10q17 -37 14 -75l6 -5 6 6 4 -2 1 8 4 2 5 9 10 -3 7 4q-3 29 10 56Z',k);
 for(let [a,h] of [[22,178],[66,122],[214,137]]){
 d+=path('M'+a+' 0l4 -'+h+(a===66?'l2 3 2 -2 2 7 2 -2':'h8')+'L'+(a+17)+' 0Z',k);
 for(let j=1;j<5;j++)d+=rect(a+3.5,-h+j*15,10,6,v(7));
 if(a===66)d+=line('M71 -118l-1 -10M74 -117l4 -10',k,1.3)
 }
 return group('translate('+x+' '+y+') scale('+scale+')',d)
 }
 s+=works(50,582,.93)+district(8,600,598,68,8)+district(1115,1600,587,76,8)+ruin(284,592,.94,8)+ruin(1314,589,.95,8,-1);
 s+=path('M0 537Q327 561 534 551T742 563C811 584 1029 560 1126 555S1349 554 1600 529V960H0Z','url(#townShade)');
 s+=path('M0 589L185 552L365 589Q523 566 602 599T827 628Q540 646 479 678C404 728 771 714 866 789L230 960H0Z',v(9))+
  path('M1600 541L1297 559Q1238 577 1184 605C1096 600 1093 628 998 644S766 670 835 685L1285 760L1600 956Z',v(9));
 s+=line(river,'url(#shore)',7,.86)+line(river,v(4),1.2,.26);
 s+='<g clip-path="url(#bend)">'+rect(0,463,1600,497,'url(#surface)')+'<ellipse id="twinkle" cx="868" cy="573" rx="116" ry="212" fill="url(#glint)"/>';
 s+=line('M865 482h66M815 497h60M889 511h68M912 514h83M914 522h60M828 536h55M753 547h43m-24 2h54M753 558h75M798 567h92',v(12),1.15,.42);
 let glint='',wave='';
 for(let j=0;j<318;j++){
  let t=r()**1.5,x=f(440+r()*880),y=f(548+t*310);
  wave+='M'+x+' '+y+'h'+f(12+90*r())+'l-10 '+f(1+t*2)+'z';
  let k=f(846+(.5-r())*(54+t*228));glint+='M'+k+' '+y+'h'+f(12+78*r())+'l-20 '+f(1+t*2.7)+'z'
 }
 s+=path(wave,v(9),.16)+'<g id="glares">'+path(glint,v(12),.67)+'</g></g>';
 // Broken rail truss. The gap in the girders also exposes the river behind the train.
 function railwayRuin(){
  const ink=v(10),rust=v(8),rim=v(7),shadow=v(9);
  function wagon(x,y,angle,length,color){
   const w=length;
   let d=path('M1 -6V-21L5 -23H'+(w-5)+'l4 2V-6Z',color);
   d+=rect(1,-22,w-2,2,rim)+rect(0,-7,w,3,ink);
   for(let x=3;x<w-1;x+=8)d+=rect(x,-20,1.4,12,ink,.68);
   for(let x of [3,w-12])d+=path('M'+x+' -5h10l-1 5h-8Z',ink);
   d+=rect(w*.47,-15,6,3,rim,.8)+rect(w-3,-19,2,12,ink);
   return group('translate('+x+' '+y+') rotate('+angle+')',d)
  }
  function girder(x,y,a,w,broken){
   const top=broken?'M0 0L10 -19L30 -19L35 -15L42 -19L'+(w-4)+' -9':'M0 0L11 -19H'+(w-11)+'L'+w+' 0';
   let truss=top;
   for(let j=11;j<w-15;j+=20)truss+='M'+j+' -19l10 19 10 -'+(broken&&j>22?14:19);
   return group('translate('+x+' '+y+') rotate('+a+')',rect(-1,0,w+1,5,ink)+line(truss,ink,2.1))
  }
  let d=path('M735 608h16v6h-3v20h-10v-20h-3ZM834 608h15v5h-3v21h-9v-21h-3ZM979 608h16v5h-3v28h-10v-28h-3ZM1088 608h15v5h-3v18h-10v-18h-3Z',shadow);
  d+=rect(530,600,110,7,ink)+rect(1094,600,189,7,ink);
  d+=wagon(635,607,0,45,shadow)+wagon(683,607,0,48,rust)+wagon(733,607,0,49,shadow)+wagon(784,607,1,51,rust);
  d+=wagon(839,607,32.5,50,rust)+wagon(891,629,-8,40,shadow);
  d+=wagon(948,648,-48,54,rust)+wagon(990,607,0,48,shadow)+wagon(1040,607,0,47,rust);
  d+=girder(640,607,0,103)+girder(743,607,0,99)+girder(842,607,31,56,true);
  d+=girder(931,645,-33,65,true)+girder(986,607,0,110);
  d+=line('M842 609l51 32 12 -4M870 627l18 17M935 627l-6 10 9 4M917 638l13 -2 15 -14M956 623l13 -21M935 641l18 -5M864 620l6 -23',ink,2);
  d+=path('M884 639L889 630L893 639L902 629L922 625L935 638L951 641Z',ink);
  d+='<g clip-path="url(#bend)">'+path('M877 636h26l-5 2h24l10 1h20l-5 6h-89Z',v(3),.87)+line('M856 638h44m9 2h36m-65 3h47m24 -8h21',v(4),1.6,.89)+'</g>';
  return d
 }
 s+=railwayRuin();
 s+=district(0,457,655,98,9)+district(1107,1610,655,108,9)+ruin(129,658,1.08,9)+ruin(581,626,1.03,9,-1)+ruin(1303,639,1.07,9);
 let crane='M0 0V-120L7 -153L14 -120V0M0 -120H14M-39 -110L6 -149L114 -110M-42 -111H126V-104H-42Z';
 for(let j=0;j<8;j++)crane+='M0 -'+(j*15)+'l14 -15h-14l14 15';
 for(let j=-40;j<120;j+=15)crane+='M'+j+' -110l8 6 7 -6';
 s+=group('translate(1158 591) scale(.8)',line(crane,v(9),2.1)+rect(-42,-106,20,12,v(9))+rect(-3,-107,23,15,v(9))+line('M90 -106v36l-2 4h4',v(9),1.5));
 function forest(from,to,y,dy,heights,c){
 let d='M'+from+' 980';
 for(let x=from;x<to;){
 let h=heights*(.24+.76*r()),w=f(h*(.12+r()*.17)),base=f(y+Math.sin(x*.035)*heights*.15+Math.sin(x*.012)*heights*.25+dy*(x-from)/(to-from));
 d+='L'+f(x-w)+' '+base;
 for(let j=5;j>=1;j--)d+='L'+f(x-w*j*.15)+' '+f(base-h*(1-.165*j))+'l'+f(-w*j*.058)+' 3';
 d+='L'+f(x)+' '+f(base-h);
 for(let j=1;j<6;j++)d+='L'+f(x+w*j*.21)+' '+f(base-h*(1-.175*j))+'l-'+f(w*j*.067)+' -2';
 d+='L'+f(x+w)+' '+base;x+=Math.max(3,Math.floor(w*1.35))}
 return path(d+'V980Z',v(c))
 }
 s+=forest(-18,536,663,35,62,10)+forest(1074,1635,696,-50,64,10);
 function pylon(x,y,size,c){
 const d='M-52 0L-13 -153L-6 -279L-21 -321L-18 -346L0 -306L18 -346L21 -321L6 -279L13 -153L52 0M-49 -7L23 -95H-23L49 -7ZM-24 -95L13 -155H-13L24 -95M-13 -155L11 -202H-11L13 -155M-10 -202L7 -251H-7L10 -202M-8 -251L6 -279H-6L8 -251M-18 -327H18M-64 -204H65L10 -217M-65 -204L-10 -217M-54 -250H55L8 -262M-54 -250L-8 -262M-45 -288H45L0 -304L-45 -288Z';
 let b=line(d,v(c),3.7);
 for(let k of [-1,1])for(let [z,a] of [[204,64],[250,54],[288,44]]){b+=line('M'+(k*a)+' -'+z+'v19',v(c),3.5);for(let n=0;n<4;n++)b+=rect(k*a-4,2-z+n*4,8,2,v(c))}
 return group('translate('+x+' '+y+') scale('+size+')',b)
 }
 let cables='';for(let [z,a] of [[204,64],[250,54],[288,44]])for(let k of [-1,1]){
 let x=1433+k*a*1.04,y=722-(z-19)*1.04,X=1091+k*a*.38,Y=634-(z-19)*.38;
 cables+='M'+f(X)+' '+f(Y)+'Q1258 '+f(106+(y+Y)/2)+' '+f(x)+' '+f(y)+'Q1570 '+f(y+73)+' 1820 '+f(y-186)
 }
 s+=pylon(1091,634,.38,9)+line(cables,v(10),1.55,.91)+pylon(1433,722,1.04,10);
 s+=path('M0 629Q305 629 512 730C743 842 906 814 1122 741S1415 664 1600 614V969H0Z',v(10))+forest(-30,531,696,130,152,11)+forest(1031,1640,825,-87,167,11);
 s+=rect(0,558,1600,402,'url(#bottom)');
 // A battered enamel sign, in the same picture plane as the foreground.
 // Outline the road lettering so it stays identical in both VR renderers.
 function entrance(){
  const ink=v(11),rim=v(8),light=v(4),rust='#673b31';
  let posts='';
  for(const [x,k] of [[-89,1],[93,-.7]]){
   const pipe='M0 10L1 '+(k>0?109:81)+'L'+f(k*17)+' '+(k>0?151:123)+'L'+f(k*23)+' 1410';
   posts+=group('translate('+x+' 0)',line(pipe,ink,13)+line(pipe,rim,9,.33)+
    group('translate(-3 0)',line(pipe,light,2,.14))+line(pipe,'url(#poleShade)',11)+line('M0 57V68M0 82v3M0 99v8',rust,8,.78)+
    path('M-6 44H6V80L-6 56Z',ink,.65))
  }
  const plate='M-150 -32Q-149 -43 -140 -43L69 -43L95 -47L139 -42L147 -38L151 -27L147 13L149 26L137 38L116 40L93 45L61 41L-122 43L-146 39L-151 29L-147 19Z';
  let face=group('translate(2 5)',path(plate,ink))+
   '<path d="'+plate+'" fill="url(#enamel)" stroke="'+rim+'" stroke-width="2"/>'+
   line('M-143 22L-143 -28Q-143 -36 -135 -36H68L95 -40L137 -35Q144 -33 143 -26L140 12L142 25L134 32L93 38L60 34L-122 36L-138 33Z',ink,3.8);
  const road='M0 34H3Q7 24 7 11V0H34V34H38V49H31V41H7V49H0ZM11 34H26V7H15V12Q15 25 11 34Z'+
   'M45 41V0H61Q76 0 76 13Q76 27 61 27H53V41ZM53 7V20H61Q68 20 68 13Q68 7 61 7Z'+
   'M81 20Q81 -1 99 -1Q117 -1 117 20Q117 42 99 42Q81 42 81 20ZM89 20Q89 35 99 35Q109 35 109 20Q109 6 99 6Q89 6 89 20Z'+
   'M124 0H132V16H148V0H156V41H148V23H132V41H124Z'+
   'M197 12L189 14Q187 6 180 6Q171 6 171 20Q171 35 180 35Q188 35 189 26L197 28Q195 42 180 42Q163 42 163 20Q163 -1 180 -1Q194 -1 197 12Z'+
   'M204 0H212V17H216L227 0H237L223 20L238 41H228L216 24H212V41H204Z';
  face+='<path transform="translate(-122 -22) scale(1.02 1)" d="'+road+'" fill="'+ink+'" fill-rule="evenodd"/>';
  // Crimped corner, folds, chipped paint, scratches and oxidised edges.
  face+=path('M69 -43L95 -47L92 44L57 41Z',rim,.23)+
   path('M70 -43L95 -47L66 -20ZM95 -47L139 -42L111 -37L92 44ZM-150 27L-118 42L-146 39Z',light,.64)+
   path('M116 40L147 13L148 26L137 38ZM-150 -31L-142 -42L-132 -42L-147 -20Z',v(8),.9)+
   path('M116 40L138 37L148 26L145 22ZM-150 29L-134 39L-146 39Z',ink,.67)+
   line('M-148 -31Q-147 -42 -136 -41H63M69 -39L92 -45M117 38L146 13M93 -40L92 29',light,1.8,.78)+
   path('M-149 -9L-143 -13L-139 -5L-141 1L-137 6L-147 19ZM-129 39L-116 32L-111 35L-100 33L-95 37L-77 37L-83 42H-126ZM-80 -43L-69 -38L-66 -41L-51 -38L-47 -42ZM114 -44L125 -33L130 -36L131 -27L138 -29L146 -20V-36ZM137 5L147 -5L147 11L138 16L132 12Z',rust,.9);
  let chips='',flecks='';
  for(let i=0;i<145;i++){
   const x=f(r()*280-140),y=f((r()<.5?1:-1)*(36-32*r()**4)),w=f(.6+r()**3*6);
   chips+='M'+x+' '+y+'l'+w+' -1 -1 '+f(.7+w*.3)+'Z';
   if(i%3===0)flecks+='M'+x+' '+f(y-1.6)+'l'+f(w*1.6)+' -.6'
  }
  face+=path(chips,rust,.62)+line(flecks,light,1.1,.9);
  for(const x of [-89,93])for(const y of [-28,28]){
   face+=group('translate('+x+' '+y+')',path('M-3 -1H3V5L1 11L0 3L-2 7Z',rust,.7)+
    '<circle r="2.7" fill="'+ink+'"/>'+line('M-1 -1H1',light,1.4))
  }
  for(const [x,y,z,angle] of [[-132,-16,1.12,-6],[-124,-7,.6,28],[-50,18,.72,13],[25,-28,.76,-27],[64,27,.56,70],[126,4,1.1,14],[113,-24,.66,51]]){
   face+=group('translate('+x+' '+y+') scale('+z+')',
    path('M-3 3L-2 13L0 6L2 17L3 2Z',rust,.52)+
    group('rotate('+angle+')',path('M-11 -6L-5 -5L-2 -10L0 -6L8 -8L6 -3L10 2L5 3L6 10L1 6L-5 9L-5 4L-10 4L-7 -1Z',rust,.82)+
     path('M-7 -4L-3 -4L-2 -7L2 -4L6 -5L5 -2L7 1L3 5L-3 6L-6 3L-5 -1Z',ink)+
     line('M-6 2L-3 6L2 5M3 -3L6 -6',light,1.4)))
  }
  face+=path(plate,'url(#signShadow)');
  return '<g id="dronskSign" transform="translate(430 499) scale(.52 .485)"><title>ДРОНСК</title>'+
   group('rotate(-8)',posts+face)+'</g>'
 }
 s+=entrance();
 return s+'</svg>'
}
// Palettes need only minute updates. Celestial positions depend on the exact
// fractional hour, including the moon crossing midnight. No per-frame layout reads.
const scenes=new WeakMap();
const norm=h=>((h%24)+24)%24;
// Lay out foreground artwork in screen space, then map it back to the
// panorama. The picture overflows the screen on tall devices and in VR.
function arrange(el,refs){
 const doc=el.ownerDocument,svg=refs.panorama;
 if(!svg?.getBoundingClientRect||!el.getBoundingClientRect||!doc?.querySelector)return;
 const view=el.getBoundingClientRect(),box=svg.getBoundingClientRect();
 const measure=selector=>doc.querySelector(selector)?.getBoundingClientRect();
 const mars=measure('#dock [data-app="mars"] .iconFit');
 if(!box.width||!box.height||!mars?.width)return;
 const W=view.width,H=view.height,X=1600/box.width;
 const clock=measure('#faceTime'),panel=measure('#widgetPair');
 if(!clock?.width||!panel?.width)return;
 const vr=doc.body?.classList?.contains('vrGlass'),stacked=panel.left<=clock.right;
 const bottom=Math.max(clock.bottom,panel.bottom);
 // On short portrait screens reveal sky below the tall widget stack by
 // cropping a little dark foreground. The dock and controls never move.
 const crop=stacked&&!vr?Math.max(1,Math.min(1.34,((bottom-box.top)/box.height+.085)*960/462)):1;
 const visibleHeight=Math.round(960/crop),Y=visibleHeight/box.height;
 if(refs.visibleHeight!==visibleHeight){
  refs.visibleHeight=visibleHeight;
  svg.setAttribute('viewBox','0 0 1600 '+visibleHeight)
 }
 refs.ratio=X/Y;
 function place(node,x,y,k){
  const px=(x-box.left)*X,py=(y-box.top)*Y;
  node.setAttribute('transform','translate('+px.toFixed(2)+' '+py.toFixed(2)+') scale('+(k*X).toFixed(5)+' '+(k*Y).toFixed(5)+')')
 }
 // In a narrow margin, the panel rises above the dock and the posts
 // continue behind the icons. The menu always remains the top layer.
 const room=mars.left-view.left;
 const narrow=room<Math.min(.31*H,142);
 const width=vr ? .17*W : narrow ? Math.min(.38*H,.36*W) : Math.min(room*.99,H*.38);
 const right=Math.max(view.left+width*1.057,mars.left+width*.076);
 const x=right-width*.5,y=mars.top+(narrow?-.127*width:mars.height*.21);
 place(refs.dronskSign,x,y,width/300);
 // The low flight occupies the strip just above the horizon. Keep the sunset
 // in that same opening when the supplies widget reaches into the sky.
 const horizon=box.top+462/Y,level=box.top+416/Y;
 let scale=Math.min(H*.00110,W*.00076);
 let cx=box.left+944/X,cy=level;
 if(vr||stacked){
  const band=Math.max(.02*H,horizon-bottom);
  scale=Math.min(W*.00168,H*.00105,band/91);
  cy=Math.min(horizon-40*scale,Math.max(level,bottom+45*scale))
 }else if(panel.bottom>level-44*scale){
  const gap=Math.max(1,panel.left-clock.right);
  scale=Math.min(scale,gap/393);
  cx=Math.min(cx,panel.left-181*scale)
 }
 cx=Math.min(cx,view.left+W-181*scale);
 place(refs.fpvFlight,cx,cy,scale);
 refs.sunOffset=(cx-box.left)*X-944;
}
function bind(el){
 const ids=['panorama','dayStar','moonStar','nightStars','twinkle','glares','fpvFlight','dronskSign'];
 const refs={};
 for(const id of ids)refs[id]=el.querySelector?.('#'+id)||document.getElementById(id);
 // The legacy canvas renderer calls colorize with a palette-only stub.
 if(el.ownerDocument){
  refs.planes=Array.from({length:10},(_,i)=>el.querySelector('#airMotion'+i));
  refs.plumes=Array.from({length:7},(_,i)=>el.querySelector('#smokeMotion'+i))
 }
 scenes.set(el,refs);
 const Observer=el.ownerDocument?.defaultView?.ResizeObserver;
 if(Observer){
  refs.observer=new Observer(()=>arrange(el,refs));
  refs.observer.observe(el);
  const dock=el.ownerDocument.getElementById('dock');
  if(dock)refs.observer.observe(dock)
 }
 return refs;
}
function colorize(el,hour){
 const h=norm(hour);
 let i=1;while(themes[i][0]<h&&i<themes.length-1)i++;
 const [t,a]=themes[i-1],[u,b]=themes[i],q=(h-t)/(u-t);
 const refs=scenes.get(el)||bind(el),svg=refs.panorama;
 refs.ratio=svg.clientWidth?Math.max(.5,Math.min(1.7,(svg.clientHeight/svg.clientWidth)*1600/960)):1;
 arrange(el,refs);
 a.forEach((v,j)=>el.style.setProperty('--p'+j,'rgb('+v.map((x,k)=>Math.round(x+q*(b[j][k]-x))).join(',')+')'));
 move(el,h)
}
function smooth(x){
 const t=Math.max(0,Math.min(1,x));
 return t*t*(3-2*t)
}
// Real seconds, independent of the accelerated day/night clock. All views
// sample the same phase. Smoke shears around its fixed point on the hillside.
function drift(index,seconds,smoke){
 const p=index*2.39,t=seconds*(.31+.019*index);
 if(smoke)return [.043*Math.sin(t+p)+.014*Math.sin(2.2*t-p),1+.043*Math.sin(.82*t-p)];
 return [5*Math.sin(.29*seconds)+6*Math.sin(t+p),2.6*Math.sin(1.34*t-p)+1.2*Math.sin(.88*t+p)]
}
function move(el,hour,ms=G.performance?.now?.()||0){
 const refs=scenes.get(el)||bind(el),h=norm(hour),ratio=refs.ratio||1;
 const frame=Math.floor(ms/50);
 if(refs.planes&&refs.frame!==frame){
  refs.frame=frame;
  refs.planes.forEach((plane,i)=>{
   const [x,y]=drift(i,frame*.05,false);
   plane?.setAttribute('transform','translate('+x.toFixed(2)+' '+y.toFixed(2)+')')
  });
  refs.plumes.forEach((plume,i)=>{
   const [x,y]=drift(i,frame*.05,true);
   plume?.setAttribute('transform','matrix(1 0 '+x.toFixed(4)+' '+y.toFixed(4)+' 0 0)')
  })
 }
 const sun=h-13,moon=norm(h+11)-12;
 const daylight=smooth((8.64-Math.abs(sun))/1.21),moonlight=smooth((4.36-Math.abs(moon))/.93);
 const opacity=(obj,a)=>{const s=String(Math.round(a*10000)/10000);if(obj.style.opacity!==s)obj.style.opacity=s};
 function disk(obj,phase,half,mid,reach,rise,alpha){
  const a=phase*Math.PI/(2*half),x=mid+reach*Math.sin(a),y=545-rise*Math.cos(a);
  opacity(obj,alpha);
  if(alpha>0)obj.setAttribute('transform','translate('+x.toFixed(3)+' '+y.toFixed(3)+') scale('+ratio+' 1)');
  return x;
 }
 const alignment=smooth((sun-2.8)/3);
 const sx=disk(refs.dayStar,sun,8,837+(refs.sunOffset||0)*alignment,106,291,daylight);
 const mx=disk(refs.moonStar,moon,4,838,139,261,moonlight);
 const night=smooth((Math.abs(sun)-6.7)/2.75);
 opacity(refs.nightStars,.87*night);
 opacity(refs.twinkle,.89*daylight+.19*moonlight);
 opacity(refs.glares,.76*daylight+.13*moonlight);
 // Follow the moving light without jumping when both disks pass below the horizon.
 const x=sx*daylight+mx*moonlight+842*(1-daylight-moonlight),shift='translate('+(x-868).toFixed(3)+' 0)';
 refs.twinkle.setAttribute('transform',shift);refs.glares.setAttribute('transform',shift)
}
G.Horizon={scenery,colorize,move,drift}
})(globalThis);
