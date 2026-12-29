(function (G) {
  'use strict';
  const sizes={school:[49,32],nursery:[38,27],court:[80,60],slab:[32,24]};
  const ink='#534b40', shade='#4a403134', clay='#ad7c55', slate='#787975';
  const lawn='#c6ccab', footway='#eee3c9', street='#faf3e2', boundary='#a89d83';
  function draw(c,s) {
    if(!Object.hasOwn(sizes,s.type)) return false;
    const [w,h]=sizes[s.type], court=s.type==='court',detached=s.type==='slab';
    // Courts change their outer walls, never the clearances or marker positions.
    const W=(court||detached)?(s.w||w):w, H=(court||detached)?(s.h||h):h, a=W/2, b=H/2;
    c.save();
    c.translate(s.x,s.y); c.rotate(s.angle||0);
    if(!court&&!detached) c.scale((s.w||w)/w,(s.h||h)/h);
    c.setLineDash([]); c.lineJoin='round'; c.lineCap='butt';
    function box(x,y,w,h,body,edge=null,lw=.8) {
      if(body){ c.fillStyle=body; c.fillRect(x-w/2,y-h/2,w,h); }
      if(edge){ c.strokeStyle=edge; c.lineWidth=lw; c.strokeRect(x-w/2,y-h/2,w,h); }
    }
    function line(x,y,u,v,col,lw=.65) {
      c.beginPath(); c.moveTo(x,y); c.lineTo(u,v);
      c.strokeStyle=col; c.lineWidth=lw; c.stroke();
    }
    function disk(x,y,r,body,edge=null,lw=.5) {
      c.beginPath(); c.arc(x,y,r,0,Math.PI*2);
      if(body){c.fillStyle=body; c.fill();}
      if(edge){c.strokeStyle=edge; c.lineWidth=lw; c.stroke();}
    }
    function tree(x,y,r=2) {
      disk(x+.45,y+.55,r,shade);
      disk(x,y,r,'#92ae80','#768d68',.45);
      disk(x-r*.23,y-r*.27,r*.59,'#aec396');
    }
    function roof(x,y,w,h,color) {
      box(x+1.15,y+1.2,w,h,shade);
      box(x,y,w,h,color,ink,.88);
      box(x,y-h*.21,w-1,h*.42,'#fff6dd35');
      line(x-w/2+.5,y,x+w/2-.5,y,'#67533d',.5);
    }
    function campus() {
      box(0,0,W-1.6,H-1.6,lawn,'#918c74',.65);
      box(0,-b+3.5,4.2,7,footway);
      for(const sign of [-1,1]) box(sign*2.35,-b+1,1,1.35,ink);
      if(s.type==='school') {
        box(-3,4,34,2,footway);
        box(-5,7,2,11,footway);
        // Sports field and the smaller gym to its west.
        box(9,8,21,10,'#9b7955','#89765b',.5);
        box(9,8,18,8,'#829969','#f8ebc9',.47);
        line(9,4,9,12,'#f8ebc9',.45);
        disk(9,8,1.45,null,'#f8ebc9',.47);
        for(const x of [1.4,16.6]) box(x,8,2.7,4,null,'#f8ebc9',.43);
        roof(-13,6.2,10,9,slate);
        roof(0,-6,32,8,clay);
        roof(-14,-3.6,7,13,clay);
        roof(14,-5,7,10,clay);
        box(0,-10.5,7,2.2,'#765c47',ink,.65);
        for(const x of [-7,6]) box(x,-7,3,1.8,'#876141',ink,.5);
        for(const [x,y] of [[-20.5,9],[-20.8,-7],[-8,-12.7],[10,-12.6],[20.7,-8],[20.6,-2]]) tree(x,y,1.75);
      } else {
        box(-3,4,22,2.5,footway);
        box(4,4,3,8.5,footway);
        // Sandpit, swing frame and sheltered play area.
        box(-6,7.9,14,6.3,'#e1cc9f','#aa9573',.57);
        box(-9,7.8,4.4,3.8,'#f0d48d','#9e6d44',.55);
        for(const x of [-5,-1.7]) line(x,5.9,x,9.7,ink,.75);
        line(-5.4,7.8,-1.3,7.8,'#9f5a3f',1.25);
        roof(10,7.5,7,4.9,slate);
        roof(0,-5,22,7,clay);
        for(const x of [-9,9]) roof(x,-3.7,6,9.6,clay);
        box(0,-9,5,2,'#775f48',ink,.65);
        for(const [x,y] of [[-15,-8],[-15,-2],[-15,5],[14.5,-7],[14.6,.6],[5,-10.7]]) tree(x,y,1.65);
      }
    }
    // A row of attached panel sections. The small dark projections face the courtyard.
    function row(start,end,sections,color,depth=8) {
      const length=end-start, step=length/sections;
      box((start+end)/2,-.68,length,depth+.1,shade);
      box((start+end)/2,0,length,depth,color,ink,.78);
      for(let i=0;i<sections;i++) {
        const x=start+(i+.5)*step;
        if(i) line(start+step*i,-depth/2,start+step*i,depth/2,ink,.7);
        box(x,.2,step-1.8,5.9,'#fff1d32c','#574f445c',.48);
        box(x,.15-depth/2,3.2,1.65,'#645a4f',ink,.52);
        box(x+step*.23,.45,2.3,1.65,'#776b59',ink,.45);
      }
    }
    function portal(left,right,half,sections,color,depth) {
      // The dashed lintels sit beyond the edges of the traversable street.
      row(left,-half-.11,sections,color,depth);
      row(half+.11,right,sections,color,depth);
      for(const sign of [-1,1]) {
        box(sign*(half+.25),0,.72,depth+.35,ink);
        c.setLineDash([1.25,.78]);
        line(-half,sign*depth/2,half,sign*depth/2,'#655a47',.76);
        c.setLineDash([]);
      }
    }
    function separateHouse() {
      box(0,0,W-1,H-1,'#e1d8be');
      box(0,5,W-3,11,'#ddd2b7');
      box(0,1.5,W-2,2.1,footway);
      c.save(); c.translate(0,-6); c.scale(1,-1);
      row(-a+1,a-1,W>36?3:2,['#776e62','#837769','#757670'][s.flavor]);
      c.restore();
      for(let x of [-8,8])box(x,5,7,7,'#e1d9c6',boundary,.35);
      box(0,6.6,6,7.3,lawn);
      tree(-1,5.3,1.65);tree(1,8.35,1.4);
      line(-a+2,10,a-2,10,boundary,.53);
    }
    function block() {
      const flavor=s.flavor||0;
      const color=['#776e62','#837769','#757670'][flavor%3];
      box(0,0,W-1.6,H-1.6,'#ded6bb');
      box(0,0,W-23,H-23,footway);
      const through=s.through===true;
      box(0,0,W,9,street);
      if(through) box(0,0,8,H,street);
      for(const side of [-1,1]) {
        // Keep the 7 × 7 pads at (−13,−9) and (13,9) free of trees and walls.
        const center=side*13;
        box(center,9*side,7,7,'#ded4ba');
        box(-center,9.7*side,12,7.4,lawn);
        tree(-center-3.25*side,9.4*side,1.96);
        if(flavor===2) box(-center+2.6*side,9.6*side,4.7,3.3,'#b8936f','#78674d',.55);
        else tree(-center+2.4*side,9.7*side,1.64);
        if(!s.square)tree(side*(a-14),side*8.7,1.65);
        if(b>30) tree(-side*(a-15),side*(b-15),1.85);
      }
      for(const part of CityCourts.wings(s)){
        const {x,z,turn,half,portal:r,depth}=part;
        if(!part.side)for(const k of [-1,1]){
          const u=k*(half+part.gap/2);
          box(u,z,1.55,13.2,footway)
        }
        c.save();c.translate(x,z);c.rotate(turn);
        if(part.open)portal(-half,half,r,half>21?2:1,color,depth);
        else row(-half,half,Math.max(2,Math.round(half/8)),color,depth);
        c.restore()
      }
      // Pavement edges stop at the archways and the intersection.
      for(const sign of [-1,1]) {
        const y=sign*4.82, x=sign*4.32;
        for(const end of [-1,1]) {
          line(through?end*4.3:0,y,end*(a-11),y,boundary,.55);
          if(through) line(x,end*4.8,x,end*(b-11),boundary,.55);
        }
      }
    }
    try { if(court) block(); else if(detached) separateHouse(); else campus(); }
    finally { c.restore(); }
    return true;
  }
  // Cartographic symbol for a traversable lintel, painted after the street.
  function archways(c,p){
    c.save();c.lineCap='butt';
    for(let s of p.sites)if(s.type==='court'){
      c.save();c.translate(s.x,s.y);c.rotate(s.angle||0);
      for(const {x,z,turn,portal:r,depth} of CityCourts.wings(s)){
        if(!r)continue;
        c.save();c.translate(x,z);c.rotate(turn);
        c.fillStyle='#755f4826';c.fillRect(-r,-depth/2,2*r,depth);
        c.strokeStyle='#66513c';c.lineWidth=.65;c.setLineDash([1.2,.9]);
        for(let v of [-depth/2,depth/2]){
          c.beginPath();c.moveTo(-r,v);c.lineTo(r,v);c.stroke();
        }
        c.setLineDash([]);c.fillStyle='#564937';
        for(let u of [-r,r])c.fillRect(u-.34,-depth/2-.2,.68,depth+.4);
        c.restore()
      }
      c.restore();
    }
    c.restore();
  }
  G.CityResidential={draw,archways};
})(globalThis);
