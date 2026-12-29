/* Дронск. Векторная панорама для планшета. Один статический набор контуров,
   палитра и положение светила меняются только с игровым временем. */
(function(G){
'use strict';
const themes=[
[0,'07162b 18315a 334276 7569a0 979bc5 4f5584 303e6b 25365a 192b4d 10203b 071225 040d1d dbeeff'],
[4.4,'071529 17345d 524c83 c27785 f2acab 795d88 5d507c 343c67 252c50 162541 0c1a32 071324 ffe7d2'],
[6,'283468 815e98 f99a99 ffd59a fff3bb ee9983 b97681 955e78 614964 373852 192941 0e1e32 fffedc'],
[8,'335789 5999bc a4cedb ffe0b0 fff3d8 afabaf 8a9eb0 67879c 506879 355061 1d3949 102437 fff8dd'],
[12.5,'1c5d96 3d9bcc 91d3e1 d4eddf fff5d9 a6c9c4 76a8af 588ba0 3e6e82 255267 12394e 0b2238 fffdef'],
[16.9,'364d80 6784ac e9a790 ffd491 fff3b4 e2997d b68585 8b7084 555274 333853 1f2c46 0d1d34 fffff3'],
[19.3,'171e47 604676 cc647c ff995c ffd883 e67662 bc5460 93445e 5e3654 342a4b 171e38 0a1026 fff8cb'],
[20.55,'131738 3e356c 984480 f67063 ffa165 b85964 823e69 63345b 422b53 232343 111932 080f24 ffe696'],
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
 let s='<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="0 0 1600 960" preserveAspectRatio="none" id="panorama"><defs>'+
 grad('vault',[[0,v(0)],[.18,v(1)],[.37,v(2)],[.48,v(3)],[.57,v(4)],[1,v(6)]])+
 grad('flare',[[0,v(12),1],[.12,v(4),.9],[.32,v(3),.56],[.65,v(3),.15],[1,v(3),0]],true)+
 grad('surface',[[0,v(4)],[.13,v(3)],[.35,v(6)],[.66,v(8)],[1,v(10)]])+
 grad('glint',[[0,v(12),.95],[1,v(3),0]],true)+
 grad('bottom',[[0,'#050b20',0],[.42,'#080e23',.2],[1,'#030817',.88]])+
 '<clipPath id="bend"><path d="M785 548H971C945 580 776 568 854 590C941 615 1139 591 1102 625C1069 656 747 642 774 676C802 714 1239 685 1300 743C1380 820 1025 852 1416 969H220C660 797 1176 815 950 760C799 723 469 724 531 673C576 636 1025 631 973 617C922 602 648 593 785 548Z"/></clipPath></defs>';
 s+=rect(0,0,1600,960,'url(#vault)');
 let stars='';for(let j=0;j<125;j++){const x=f(r()*1600),y=f(10+r()*455),a=f(.6+r()*1.8);stars+=rect(x,y,a,a,'#eff9ff',f(.2+.78*r()))}
 s+='<g id="nightStars">'+stars+'</g>';
 function cloud(x,y,w,h,near){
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
 s+='</g><g id="dayStar"><ellipse rx="477" ry="387" fill="url(#flare)"/><circle r="49" fill="'+v(12)+'"/></g>';
 s+='<g id="moonStar"><circle r="102" fill="url(#glint)" opacity=".32"/><path fill="#f3f5ff" d="M11 -34A35 35 0 1 0 34 9A32 32 0 0 1 11 -34"/></g>';
 for(let a of [ [646,479,214,3],[796,486,221,4],[840,488,164,1.3],[764,500,124,3],[817,503,107,2],[793,514,290,5]])s+=rect(...a,v(3),.5);
 let birds='';for(let i=0;i<8;i++){let x=r()*186+757,y=261+r()*68,z=4+7*r();birds+='M'+f(x)+' '+f(y)+'q'+f(z*.65)+' -1 '+f(z)+' 4q'+f(z*.52)+' -5 '+f(z)+' -5'}s+=line(birds,v(9),1.85,.78);
 function hill(Y,amp,ink,n,offset){
 let p='M0 960';for(let x=0;x<=1600;x+=8){let y=Y-amp*(.67*Math.sin(x*.0063+offset)+.12*Math.cos(x*.035+offset)+.26*Math.sin(x*.014-offset)+.11*r())+12*(1-Math.abs(x-830)/830);
 p+='L'+x+' '+f(y)}
 return path(p+'V960Z',v(ink))
 }
 s+=hill(515,42,5,0,.8)+hill(536,35,6,0,.1)+hill(555,23,7,0,-.55);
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
 s+=district(-3,1600,578,36,7);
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
 s+=path('M0 561L284 576L522 562L758 573L856 554L1163 546L1298 563L1600 537V960H0Z',v(8));
 s+='<g clip-path="url(#bend)">'+rect(0,548,1600,412,'url(#surface)')+'<ellipse id="twinkle" cx="868" cy="573" rx="116" ry="212" fill="url(#glint)"/>';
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
 s+=path('M0 589L185 552L365 589L481 575L598 598L700 605L777 636L481 685L791 743L230 960H0Z',v(9))+
 path('M1600 541L1297 559L1184 605L1139 601L1045 635L823 664L1147 693L1285 760L1600 956Z',v(9));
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
 s+=path('M0 629L362 669L654 774L920 795L1164 730L1599 614V969H0Z',v(10))+forest(-30,531,696,130,152,11)+forest(1031,1640,825,-87,167,11);
 s+=rect(0,558,1600,402,'url(#bottom)');
 return s+'</svg>'
}
// Palettes need only minute updates. Celestial positions depend on the exact
// fractional hour, including the moon crossing midnight. No per-frame layout reads.
const scenes=new WeakMap();
const norm=h=>((h%24)+24)%24;
function bind(el){
 const ids=['panorama','dayStar','moonStar','nightStars','twinkle','glares'];
 const refs={};
 for(const id of ids)refs[id]=el.querySelector?.('#'+id)||document.getElementById(id);
 scenes.set(el,refs);
 return refs;
}
function colorize(el,hour){
 const h=norm(hour);
 let i=1;while(themes[i][0]<h&&i<themes.length-1)i++;
 const [t,a]=themes[i-1],[u,b]=themes[i],q=(h-t)/(u-t);
 const refs=scenes.get(el)||bind(el),svg=refs.panorama;
 refs.ratio=svg.clientWidth?Math.max(.5,Math.min(1.7,(svg.clientHeight/svg.clientWidth)*1600/960)):1;
 a.forEach((v,j)=>el.style.setProperty('--p'+j,'rgb('+v.map((x,k)=>Math.round(x+q*(b[j][k]-x))).join(',')+')'));
 move(el,h)
}
function smooth(x){
 const t=Math.max(0,Math.min(1,x));
 return t*t*(3-2*t)
}
function move(el,hour){
 const refs=scenes.get(el)||bind(el),h=norm(hour),ratio=refs.ratio||1;
 const sun=h-13,moon=norm(h+11)-12;
 const daylight=smooth((8.64-Math.abs(sun))/1.21),moonlight=smooth((4.36-Math.abs(moon))/.93);
 const opacity=(obj,a)=>{const s=String(Math.round(a*10000)/10000);if(obj.style.opacity!==s)obj.style.opacity=s};
 function disk(obj,phase,half,mid,reach,rise,alpha){
  const a=phase*Math.PI/(2*half),x=mid+reach*Math.sin(a),y=545-rise*Math.cos(a);
  opacity(obj,alpha);
  if(alpha>0)obj.setAttribute('transform','translate('+x.toFixed(3)+' '+y.toFixed(3)+') scale('+ratio+' 1)');
  return x;
 }
 const sx=disk(refs.dayStar,sun,8,837,106,291,daylight);
 const mx=disk(refs.moonStar,moon,4,838,139,261,moonlight);
 const night=smooth((Math.abs(sun)-6.7)/2.75);
 opacity(refs.nightStars,.87*night);
 opacity(refs.twinkle,.89*daylight+.19*moonlight);
 opacity(refs.glares,.76*daylight+.13*moonlight);
 // Follow the moving light without jumping when both disks pass below the horizon.
 const x=sx*daylight+mx*moonlight+842*(1-daylight-moonlight),shift='translate('+(x-868).toFixed(3)+' 0)';
 refs.twinkle.setAttribute('transform',shift);refs.glares.setAttribute('transform',shift)
}
G.Horizon={scenery,colorize,move}
})(globalThis);
