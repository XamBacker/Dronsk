(function(G){
const keys=[
// hour, zenith, horizon, sun, upper clouds, lower clouds, light applied to scene
 [0,'071324','313f58','acbedb','11192c','2f3c55','526994'],
 [4.6,'10172a','414258','b5c3de','19182d','4c4655','627091'],
 [5.4,'1c294d','e37059','ffc484','352744','b65859','b28183'],
 [6.8,'395a86','ffb970','fff5cc','574359','fc9467','efab83'],
 [9,'4180a3','ffe4bb','fff3d4','8991a2','f7cbac','ffedca'],
 [13,'407fab','d1e0e0','fffbed','8394a0','e5e9e7','fffcf5'],
 [17,'3d6386','ffd7a3','ffe0aa','787483','ddb78f','fdd19f'],
 [19.25,'262f57','ff934e','fff2bf','4c354d','f57348','f99b64'],
 [20.4,'241734','ed5658','ff9854','291f38','9c3d56','bb6871'],
 [21.4,'111732','555073','c2bee0','1a1d34','4d4569','6a6b98'],
 [24,'071324','313f58','acbedb','11192c','2f3c55','526994']];
const rgb=x=>x.match(/../g).map(v=>parseInt(v,16)),mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),sat=v=>Math.min(1,Math.max(0,v)),css=(v,a=1)=>'rgba('+v.map(Math.round).join(',')+','+a+')';
function lighting(h){h=(h%24+24)%24;let i=keys.findIndex(q=>q[0]>h),a=keys[i-1],b=keys[i];return a.slice(1).map((v,j)=>mix(rgb(v),rgb(b[j+1]),(h-a[0])/(b[0]-a[0])))}
let seed=1302;const rnd=()=>((seed=seed*16807%2147483647)/2147483647),grid=Float32Array.from({length:65536},rnd);
function noise(u,v){let x=Math.floor(u),y=Math.floor(v),a=u-x,b=v-y;a=a*a*(3-2*a);b=b*b*(3-2*b);const row=j=>grid[((j&255)<<8)+(x&255)]*(1-a)+grid[((j&255)<<8)+((x+1)&255)]*a;return row(y)*(1-b)+row(y+1)*b}
const stars=Array.from({length:350},()=>[rnd(),rnd(),rnd()]);
function sky(ctx,buffer,W,H,h,t,az=0){
 let [zen,hor,sun,deep,cloud,light]=lighting(h),night=h>=21||h<5,arc=night?((h+3)%24)/8:(h-5)/16;
 let X=W*(.18+.65*arc-az),Y=H*(.97-.82*Math.sin(Math.PI*arc)),w=buffer.width,bh=buffer.height,bc=buffer.getContext('2d'),im=bc.createImageData(w,bh),p=im.data;
 for(let y=0;y<bh;y++){let v=y/bh,s=1/(1.22-v),c=mix(zen,hor,v**1.55);
 for(let x=0;x<w;x++){
 let u=x/w+az,a=(u-.5)*s*3+.014*t+3.4,b=s*2.7+.004*t,fb=0,r=.52;
 for(let j=0;j<6;j++){fb+=noise(a,b)*r;a=a*2.07-1.4;b=b*2.01+5;r*=.5}
 let d=Math.hypot((u-az-X/W)*W/H,v-Y/H),f=sat((fb-.423)*6)*sat((1-v)*6),g=sat((.68-fb)*4+.13*v),glow=.62*Math.exp(-d*4.8)+.6*Math.exp(-d*25);
 let k=(y*w+x)*4;
 for(let z=0;z<3;z++){let cc=deep[z]+(cloud[z]-deep[z])*g;p[k+z]=c[z]+(cc-c[z])*f+glow*sun[z]*(1-.65*f)*(night?.44:1)}p[k+3]=255}}
 bc.putImageData(im,0,0);ctx.drawImage(buffer,0,0,W,H);
 if(night){for(let [x,y,a] of stars){ctx.fillStyle=css(sun,a*.75);ctx.fillRect(x*W,y*H*.79,1+a,1+a)}}
 ctx.fillStyle=css(sun,.93);ctx.beginPath();ctx.arc(X,Y,H*(night?.023:.035),0,Math.PI*2);ctx.fill();return light
}
G.SkyCycle={sky,lighting,css,mix,sat};
})(globalThis);
