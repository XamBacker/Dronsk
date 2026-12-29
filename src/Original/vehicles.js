// Local +Z points forward. The same geometry is reused across the two eyes.
(() => {
    'use strict';
    const sizes = window.vehicleSize = [
        [2.02, 1.86, 5.32], [2.10, 2.06, 4.84], [2.06, 2.17, 4.48],
        [2.78, 3.11, 8.44], [2.70, 3.48, 7.84], [3.04, 2.53, 7.04],
        [3.48, 2.80, 6.72], [3.48, 2.80, 6.72]
    ];
    // Keep the length and midpoint on each panel. Halve the width and
    // the centre-to-centre distance of paired stripes at both LODs.
    const stripeScale = window.vehicleStripeScale = .4;
    window.vehicleMarks = (friendly, spacing, mid=0) =>
        friendly ? [mid] : [mid-spacing/2, mid+spacing/2];
    const sides = [-1, 1], black = '#212323', rubber = '#302f2b', steel = '#62635f';
    const dust = '#857762', oxide = '#734c35', seal = '#282c2e', glass = '#36454b';
    const rim = '#898b80', white = '#ffffff', silver = '#aaa699';
    const amber = '#ba763c', head = '#e5d7b6', tail = '#a13729';
    // Restrained variations of the same sun-faded olive paint.
    const paints = [
        ['#727852', '#51583c', '#858962'], ['#686f51', '#464e3a', '#818769'],
        ['#7a8061', '#585f47', '#919675'], ['#686e46', '#4f5339', '#7f845c'],
        ['#777a54', '#51583b', '#8c8e66'], ['#646d50', '#464e38', '#78815f'],
        ['#72764b', '#4b523b', '#878b62']
    ];
    window.buildVehicle = function (m, type, friendly, detail=true) {
        const [width, height, length] = sizes[type], end = length / 2, side = width / 2;
        const [paint, low, high] = paints[type], marks = window.vehicleMarks(friendly, .226);
        const box = (...args) => m.box(...args);
        const flat = (...args) => m.flat(...args);
        function panel(x, y, z, w, h, color) {
            const l = x - w / 2, r = x + w / 2, b = y - h / 2, t = y + h / 2;
            m.quad([l,b,z], [r,b,z], [r,t,z], [l,t,z], color);
        }
        function flank(x, y, z, d, h, color) {
            const l = z - d / 2, r = z + d / 2, b = y - h / 2, t = y + h / 2;
            m.quad([x,b,l], [x,b,r], [x,t,r], [x,t,l], color);
        }
        // Small, three-sided sections catch a line of sky light even when
        // the eye sees an otherwise edge-on handrail or folded window trim.
        function rod(a,b,d,col) {
            const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2];
            const len=Math.hypot(x,y,z),k=Math.hypot(x,z);
            if(len<.00001)return;
            const dx=k?z*d/k:d,dz=k?-x*d/k:0;
            const u=dz*y/len,v=(dx*z-dz*x)/len,w=-dx*y/len;
            const ring=([x,y,z])=>[[x+dx,y,z+dz],[x-.5*dx+.86*u,y+.86*v,z-.5*dz+.86*w],
              [x-.5*dx-.86*u,y-.86*v,z-.5*dz-.86*w]];
            const r=ring(a),t=ring(b);
            for(let i=0;i<3;i++){const j=(i+1)%3;m.quad(r[i],r[j],t[j],t[i],col);}
        }
        function line(points,r,c) {
            for(let i=1;i<points.length;i++)rod(points[i-1],points[i],r,c);
        }
        // Irregular, dried streaks. Both liveries use the same positions.
        function stains(x,y,z,h,d,n){
            const q=(u,v)=>[x,y+v*h,z+u*d];
            for(let i=0;i<n;i++){
                const v=.26+.19*Math.sin(i*7.77+type);
                const u=.91*((i*.618034+type*.37)%1)-.445;
                const f=.28+.13*Math.cos(i*13.73);
                m.tri(q(u,v),q(u+.024,-.449),q(u+.039,-.398),i%4?'#625d48':'#615140');
                if(i%2===0)m.tri(q(u,-.28),q(u+.051,-.41),q(u+.014,f-.4),'#897860');
            }
        }
        function detailsWheel(s,z,cy,r,inner,edge) {
            const truck=type===3||type===4,heavy=type>=3;
            const a=(u,k,x)=>[s*x,cy+r*k*Math.cos(u),z+r*k*Math.sin(u)];
            const n=heavy?8:12;
            // Dished steel centre with outward-facing catches. The light
            // tyre edge is broken at the bottom where mud collects.
            for(let i=0;i<n;i++){
                const j=i*2*Math.PI/n,t=(i+1)*2*Math.PI/n;
                const f=heavy?.51:.57;
                m.quad(a(j,f,side-.014),a(t,f,side-.014),
                       a(t,f-.05,side-.003),a(j,f-.05,side-.003),i%4?rim:'#716350');
                if(!heavy){
                    m.quad(a(j,.79,side-.018),a(t,.79,side-.018),
                           a(t,.764,side-.014),a(j,.764,side-.014),i%4?'#4c463a':'#695d4e');
                    m.quad(a(j,.926,side-.014),a(j+.22,.913,side-.014),
                           a(j+.23,.833,side-.014),a(j+.081,.844,side-.014),i%3?'#3e3a34':'#564e43');
                }
            }
            m.wheel();
            if(type===5)return;
            // A flared, stepped wheel-arch and flexible rubber mud flap.
            const lip=truck?1.12:1.13;
            for(let i=0;i<10;i++){
                const j=(i-5)*Math.PI/10,t=j+Math.PI/10,wide=lip+(truck?.07:.105);
                const p=(u,k,x)=>a(u,k,side+x);
                m.quad(p(j,lip,-.012),p(t,lip,-.012),p(t,wide,-.031),p(j,wide,-.031),i%4?low:'#606041');
                m.quad(p(j,wide,-.031),p(t,wide,-.031),p(t,wide,-.119),p(j,wide,-.119),i%3?paint:high);
                if(!truck)m.quad(p(j,lip-.033,-.006),p(t,lip-.033,-.006),p(t,lip,-.012),p(j,lip,-.012),seal);
            }
            if(truck)return;
            const back=z-r*1.206;
            const p=(x,t,d=0)=>[s*x,cy*(.412+.698*t),back-.075*(1-t)+d];
            m.quad(p(inner,0),p(side-.018,0),p(side-.021,1),p(inner,1),rubber);
            for(let i=0;i<4;i++){
                const x=inner+.033+i*.057;
                m.tri(p(x,.056,-.004),p(x+.014,.049,-.004),p(x+.024,.431+i*.083,-.004),'#635848');
            }
            for(let j=0;j<10;j++){
                const u=-1.52+j*.099,dx=.018*Math.sin(j*11.2);
                m.tri(a(u,.989,side-.004),a(u+.021,1.119,side-.004),
                      a(u+.082+dx,1.037,side-.004),j%3?'#645848':'#736756');
            }
        }
        // Horizontal rings with clipped corners, for pressed steel and rounded roofs.
        function loft(rows, colors) {
            const ring = ([y,x,a,b,r]) => [
                [-x+r,y,a],[x-r,y,a],[x,y,a+r],[x,y,b-r],
                [x-r,y,b],[-x+r,y,b],[-x,y,b-r],[-x,y,a+r]
            ];
            let last;
            rows.forEach((row,i)=>{
                const next=ring(row);
                if(i)for(let k=0;k<8;k++){
                    const j=(k+1)%8;
                    m.quad(last[k],last[j],next[j],next[k],colors[i-1]);
                }
                last=next;
            });
            for(let i=1;i<7;i++)m.tri(last[0],last[i],last[i+1],colors[colors.length-1]);
        }
        function diskZ(x,y,z,r,color,n=12){
            const p=t=>[x+r*Math.cos(t*2*Math.PI/n),y+r*Math.sin(t*2*Math.PI/n),z];
            for(let i=1;i<n-1;i++)m.tri(p(0),p(i),p(i+1),color);
        }
        function lamp(x,y,z,r,bulb=head) {
            diskZ(x,y,z,r*1.25,black);
            diskZ(x,y,z+.006,r*1.09,silver);
            diskZ(x,y,z+.012,r*.86,bulb);
            panel(x,y+.017,z+.017,r*1.24,r*.14,'#f1e7d2');
        }
        function spare(x,y,z,r) {
            const n=16, depth=r*.61;
            const pt=(i,d,k=1)=>[x+r*k*Math.cos(i*2*Math.PI/n),y+r*k*Math.sin(i*2*Math.PI/n),z+d];
            for(let i=0;i<n;i++){
                m.quad(pt(i,0),pt(i+1,0),pt(i+1,depth),pt(i,depth),i%2?rubber:'#414039');
                m.quad(pt(i,0),pt(i+1,0),pt(i+1,-.027,.88),pt(i,-.027,.88),'#46453f');
            }
            diskZ(x,y,z+depth,r,rubber,n);
            diskZ(x,y,z-.03,r*.89,rubber,n);
            diskZ(x,y,z-.035,r*.577,rim);
            diskZ(x,y,z-.04,r*.485,low);
            diskZ(x,y,z-.045,r*.236,black,8);
            for(let i=0;i<5;i++){
                const a=i*Math.PI*.4;
                diskZ(x+Math.cos(a)*r*.338,y+Math.sin(a)*r*.338,z-.048,r*.089,black,6);
            }
        }
        // Each section is [height, longitudinal position, half-width].
        function shell(points, base, edges = []) {
            const make = s => points.map(([y,z,w]) => [s*w,y,z]);
            const l = make(-1), r = make(1);
            for (let i=0; i<points.length; i++) {
                const j=(i+1)%points.length;
                m.quad(l[i],r[i],r[j],l[j],edges[i]||base);
                if (i && j) {
                    m.tri(l[0],l[i],l[j],base);
                    m.tri(r[0],r[i],r[j],base);
                }
            }
        }
        function disc(x, y, z, r, color, n = 10) {
            const ring = Array.from({length:n}, (_,i) => {
                const t = (i+.5)*Math.PI*2/n;
                return [x, y+Math.cos(t)*r, z+Math.sin(t)*r];
            });
            for (let i=1;i<n-1;i++) m.tri(ring[0],ring[i],ring[i+1],color);
        }
        function wheelset(r, tread, axles) {
            const heavy=type>=3, n=heavy?18:20, cy=r+.038;
            for (const z of axles) {
                box(0,cy,z,width-tread,.15,.19,'#22231f');
                for (const s of sides) {
                    const edge=side-.061, inner=edge-tread;
                    const track=(inner+edge)*.5;
                    if(detail){
                        m.wheel(cy,z,r,track);
                        detailsWheel(s,z,cy,r,inner,edge);
                    }
                    m.wheel(cy,z,r,track);
                    const point=(i,x,k=1)=>{
                        const t=(i+.5)*Math.PI*2/n, radius=r*k/Math.cos(Math.PI/n);
                        return [s*x,cy+Math.cos(t)*radius,z+Math.sin(t)*radius];
                    };
                    const ring=(i,a,x,ra,b,y,rb,color)=>{
                        m.quad(point(i,x,ra),point(i+a,x,ra),point(i+b+a,y,rb),point(i+b,y,rb),color);
                    };
                    // Chamfered sidewalls, with alternating diagonal grooves wrapping
                    // round the shoulder. The lowest tread stays clear of the shadow.
                    for(let i=0;i<n;i++){
                        ring(i,1,inner,1,0,edge,1,'#262722');
                        ring(i,1,edge,1,0,side-.027,.865,'#34332e');
                        ring(i,.71,inner,1.008,i%2?.24:-.24,edge+.005,1.008,i%3?'#4a473b':'#565143');
                        ring(i,.71,edge+.005,1.008,i%2?-.08:.08,side-.023,.889,i%2?'#524e41':'#423e37');
                    }
                    if(type===5)for(let i=0;i<n;i+=2){
                        ring(i,.379,side-.022,.979,.523,side-.019,.705,i%3?'#4c4840':'#3e3a32');
                    }
                    disc(s*inner,cy,z,r,black,n);
                    disc(s*(side-.036),cy,z,r*1.061,'#1d1c19',n);
                    disc(s*(side-.027),cy,z,r*.9,'#292926',n);
                    // Recessed split steel rim and proud hub. The holes and fasteners
                    // sit on two circles so the pattern survives a side-on view.
                    const alloy=type===1,rimRad=heavy?.575:.632,holes=alloy?5:heavy?8:6;
                    disc(s*(side-.024),cy,z,r*rimRad,alloy?'#bebeb4':heavy?'#8f8570':'#837e6e',14);
                    disc(s*(side-.021),cy,z,r*(rimRad-.042),'#3c3b35',14);
                    disc(s*(side-.018),cy,z,r*(rimRad-.089),alloy?'#2e2f2c':heavy?'#6c6857':'#636359',14);
                    disc(s*(side-.013),cy,z,r*.261,alloy?silver:'#2a2a27',10);
                    disc(s*(side-.009),cy,z,r*.192,alloy?'#bcbdb3':'#555248',10);
                    disc(s*side,cy,z,r*.101,alloy?'#666964':'#24231f',8);
                    const p=(t,x,k)=>[s*x,cy+r*k*Math.cos(t),z+r*k*Math.sin(t)];
                    for(let j=0;j<holes;j++){
                        const a=2*Math.PI*j/holes, co=r*Math.cos(a), si=r*Math.sin(a);
                        if(alloy){
                            // Five split silver spokes around the recessed centre.
                            for(const sign of sides){
                                const t=a+sign*.161;
                                m.quad(p(t-.131,side-.01,.194),p(t+.131,side-.01,.194),
                                    p(t+.084,side-.012,.61),p(t-.084,side-.012,.61),sign>0?'#cbcbbf':'#a9aaa0');
                            }
                        }else{
                            const k=rimRad-.18;
                            disc(s*(side-.015),cy+k*co,z+k*si,r*.073,'#161712',5);
                        }
                        disc(s*(side-.004),cy+.202*co,z+.202*si,r*.039,alloy?'#494a44':silver,4);
                    }
                    // Irregular dried mud keeps the rolling phase legible at speed.
                    const patch=2.31+z*1.72;
                    m.quad(p(patch,side-.008,.705),p(patch+.346,side-.007,.747),
                        p(patch+.188,side-.008,.91),p(patch+.072,side-.008,.841),'#786954');
                    m.wheel();
                    for(let j=-4;j<4;j++){
                        const a=j*.3927,b=a+.3927;
                        m.quad(p(a,side-.022,1.004),p(b,side-.022,1.004),p(b,side-.022,1.09),p(a,side-.022,1.09),black);
                        m.quad(p(a,side-.016,1.09),p(b,side-.016,1.09),p(b,side-.035,1.205),p(a,side-.035,1.205),type===5?seal:low);
                        m.quad(p(a,side-.035,1.205),p(b,side-.035,1.205),
                            p(b,inner,1.205),p(a,inner,1.205),type===5?'#46453f':j===-2?high:paint);
                    }
                    const flap=cy*.57;
                    m.quad([s*inner,flap*1.94,z-r*1.09],[s*edge,flap*1.94,z-r*1.09],
                        [s*edge,flap*.54,z-r*1.18],[s*inner,flap*.56,z-r*1.18],black);
                    panel(s*(edge-tread*.5),flap*.61,z-r*1.18-.005,tread*.95,flap*.12,'#665e4e');
                }
            }
        }
        function roof(z,w,d,base=low) {
            loft([[height-.121,w*.519,z-.506*d,z+.506*d,.075],
                  [height-.066,w*.506,z-.497*d,z+.5*d,.091],
                  [height-.014,w*.464,z-.479*d,z+.479*d,.149]],
                 [base,type<=1?high:paint]);
            for(const x of marks)flat(w*x,height,z,w*.2096*stripeScale,d*.935,white);
            for(const s of sides) {
                flat(s*w*.438,height-.007,z,w*.017,d*.841,low);
                for(let i=0;i<4;i++)flat(s*w*.42,height-.006,z+(i-1.6)*d*.21,.031,.13+i*.025,i%2?dust:oxide);
            }
        }
        function rear(y,w,h,z=-end+.052,x=0) {
            panel(x,y,z,w,h,low);
            for(const u of marks) panel(x+u*w,y,z-.018,w*.2064*stripeScale,h*.961,white);
            for(const s of sides) {
                panel(x+s*w*.47,y,z-.014,.035,h,seal);
                panel(x+s*w*.437,y+h*.32,z-.022,.062,.047,silver);
            }
        }
        // Recessed windows with raised pillars, dusty glass and faded reflection strips.
        function cabin(back, front, bottom, top, half, rake, panes, color=paint) {
            const left=back+.123, right=front-rake, upper=half-.096;
            const y = t => bottom+(top-bottom)*t, split=type===3||type===4?.018:0;
            shell([[bottom,back,half],[top,left,upper],[top,right,upper],[bottom,front,half]],
                color,[seal,high,seal]);
            for(const s of sides){
                const win = (t,u) => [s*(half-.096*t+.012),y(t),back+.123*t+u*(front-back-t*(rake+.123))];
                for(let i=0;i<panes;i++){
                    // The long-box cab has a narrow rear quarterlight.
                    const cuts=type===0?[0,.341,1]:type===1?[0,.309,.616,1]:null;
                    const edge=type===1?.009:.014;
                    const a=(cuts?cuts[i]:i/panes)+edge,b=(cuts?cuts[i+1]:(i+1)/panes)-edge;
                    const bevel=.066;
                    const port=(v,t,off=0)=>{
                        const p=win(t,a+(b-a)*v);p[0]+=s*off;return p;
                    };
                    const lo=type===1?.04:.069, hi=type===1?.954:.93;
                    const pts=[[0,lo+.105],[bevel,lo],[1-bevel,lo],[1,lo+bevel],[1,.81],[.923,hi],[.082,hi],[0,.804]];
                    for(let k=1;k+1<pts.length;k++)m.tri(port(...pts[0]),port(...pts[k]),port(...pts[k+1]),'#131918');
                    const pane=(v,t,d=0)=>port(.055+v*.89,.066+t*.868,.005+d);
                    for(let k=1;k+1<pts.length;k++)m.tri(pane(...pts[0]),pane(...pts[k]),pane(...pts[k+1]),type===1?(i===panes-1?'#354553':'#26333e'):i===panes-1?glass:'#242e31');
                    m.quad(pane(.066,.81,.005),pane(.093,.909,.005),pane(.93,.909,.005),pane(.93,.673,.005),'#4f5c60');
                    m.tri(pane(.081,.716,.005),pane(.529,.79,.005),pane(.25,.414,.005),'#424e53');
                    m.quad(port(0,.046,.006),port(1,.046,.006),port(1,.014,.006),port(0,.014,.006),high);
                    if(detail){
                        // Folded, bevelled surrounds separate panes from
                        // the body at glancing angles, especially in VR.
                        const lip=(u,t,off=0)=>port(.009+u*.978,.016+t*.963,.011+off);
                        for(let j=0;j<pts.length;j++){
                            const a=pts[j],b=pts[(j+1)%pts.length];
                            m.quad(port(a[0],a[1],.005),port(b[0],b[1],.005),
                                   lip(...b),lip(...a),j===1?steel:j>4?low:seal);
                        }
                        const a=(u,v)=>pane(u,v,.013);
                        // Reflections of the cloud break and two faceted
                        // silhouettes just behind the side glass.
                        m.quad(a(.124,.728),a(.595,.649),a(.765,.711),a(.191,.786),'#627073');
                        m.tri(a(.626,.621),a(.92,.56),a(.909,.692),'#4a5759');
                        m.quad(a(.109,.13),a(.894,.13),a(.862,.216),a(.282,.294),'#283337');
                        m.quad(a(.39,.224),a(.473,.199),a(.409,.623),a(.379,.583),'#394645');
                        if(type!==2||i===3){
                            rod(port(.056,.981,.027),port(.959,.981,.027),.022,seal);
                            rod(port(.056,.957,.037),port(.959,.957,.037),.009,rim);
                        }
                    }
                    if(type===2||type===3||type===4){
                        const v=type===2?.521:.77;
                        m.quad(port(v,.046,.019),port(v+.034,.046,.019),port(v+.034,.934,.019),port(v,.934,.019),seal);
                    }
                }
                const mirror=Math.min(side,half+.196),reach=mirror-half;
                if(type!==3 && type!==4){
                    box(s*(half+.5*reach-.026),bottom+.079,front-.14,reach+.047,.054,.071,seal);
                    box(s*(mirror-.091),bottom+.127,front-.169,.18,.172,.143,low);
                    panel(s*(mirror-.091),bottom+.127,front-.247,.133,.123,'#829093');
                }
                const frontP = (u,t,off) => [u*(half-t*.096),y(t),front-t*rake+off];
                m.quad(frontP(s*split,.07,.009),frontP(s*.93,.07,.009),
                    frontP(s*.93,.924,.009),frontP(s*split,.924,.009),'#46575e');
                m.quad(frontP(s*split,.91,.016),frontP(s*.918,.91,.016),
                    frontP(s*.918,s===1?.60:.79,.016),frontP(s*split,.697,.016),'#657276');
                m.quad(frontP(s*.093,.099,.022),frontP(s*.74,.226,.022),
                    frontP(s*.74,.26,.022),frontP(s*.093,.13,.022),black);
                if(detail){
                    const a=(u,v,d=.031)=>frontP(s*u,v,d);
                    // Recessed windscreen seals, rain channels and separate
                    // wiper pivots against a reflection of the skyline.
                    line([a(.931,.087),a(.941,.798),a(.896,.935),a(split,.935)],.022,seal);
                    rod(a(.967,.081),a(.969,.912),.019,high);
                    rod(a(.078,.08),a(.938,.079),.008,rim);
                    rod(a(.247,.04,.05),a(.462,.188,.041),.015,black);
                    rod(a(.104,.12,.044),a(.721,.245,.044),.015,'#1d2426');
                    m.quad(a(.059,.133,.02),a(.869,.133,.02),a(.867,.283,.02),a(.51,.258,.02),'#333e40');
                    m.tri(a(.932,.306,.02),a(.345,.418,.02),a(.929,.527,.02),'#526366');
                    m.quad(a(.105,.628,.019),a(.319,.544,.019),a(.818,.614,.019),a(.52,.638,.019),'#617071');
                    m.tri(a(.419,.77,.024),a(.834,.682,.024),a(.876,.798,.024),'#748082');
                    // Shallow visor lip. Both halves meet at the centre.
                    m.quad(a(0,.962,.024),a(.951,.951,.024),a(.891,1.006,.082),a(0,1.013,.09),low);
                    if(type<3){
                        const x=s*(mirror-.087),z=front-.162;
                        // Rounded corners and a small amber mirror repeater.
                        for(const dir of sides){
                            const p=(v,t,off)=>[x+s*v,bottom+.123+dir*t,z+off];
                            m.quad(p(-.061,.082,.041),p(.072,.082,.044),p(.048,.051,.094),p(-.059,.038,.094),paint);
                        }
                        panel(x,bottom+.123,z+.096,.129,.076,paint);
                        panel(x+s*.033,bottom+.131,z+.098,.072,.022,amber);
                        rod([x,bottom+.054,z],[s*(half-.082),bottom+.036,front-.087],.026,seal);
                    }
                }
                if(s===1 && type===3){
                    const base = frontP(.577,.584,.027);
                    for(const [a,b] of [[.35,.76],[.71,.884],[.77,.5],[.29,.24],[.43,.585]]){
                        m.tri(base,frontP(.557,.593,.027),frontP(a,b,.027),'#94a1a0');
                    }
                }
                // A dark lip just inside the glass, a dust line, and two slim wiper arms.
                for (const [t,col] of [[.078,black],[.902,seal],[.828,'#758183']]) {
                    const d=t===.828?.017:.026;
                    m.quad(frontP(s*split,t,.019),frontP(s*.935,t,.019),
                        frontP(s*.935,t+d,.019),frontP(s*split,t+d,.019),col);
                }
                m.quad(frontP(s*.241,.05,.024),frontP(s*.288,.054,.024),
                    frontP(s*.48,.187,.024),frontP(s*.435,.197,.024),seal);
                const backP = (u,t) => [u*(half-t*.096),y(t),back+t*.123-.007];
                const seam=type===2?.049:0;
                m.quad(backP(.903*s,.084),backP(seam*s,.084),backP(seam*s,.891),backP(s*.903,.891),glass);
                const reflect=(u,t)=>{const a=backP(u*s,t);a[2]-=.006;return a;};
                m.quad(reflect(.875,.707),reflect(seam,.56),reflect(seam,.851),reflect(.875,.851),'#5c686b');
                if(type<=2)for(let k=0;k<4;k++){
                    const t=.16+k*.136;
                    m.quad(reflect(.856,t),reflect(seam,t),reflect(seam,t+.009),reflect(.856,t+.009),'#272f32');
                }
            }
            box(0,top+.018,(left+right)*.5,2*upper+.1,.098,right-left+.055,color);
            return [(left+right)*.5,2*upper,right-left];
        }
        function doors(x, bottom, top, start, stop, count) {
            const cuts=type===0?[0,.341,1]:null;
            for(const s of sides){
                for(let i=0;i<count;i++){
                    const z=start+(stop-start)*(cuts?cuts[i]:i/count);
                    const span=(stop-start)*(cuts?cuts[i+1]-cuts[i]:1/count);
                    const handle=z+Math.min(span*.26,.194);
                    flank(s*(x+.006),(top+bottom)/2,z,.023,top-bottom,low);
                    flank(s*(x+.008),(top+bottom)/2,z+.021,.009,top-bottom,high);
                    for(let j=0;j<4;j++){
                        const y=bottom+.035+j*.006, zz=z+.071+j*.112;
                        const x2=s*(x+.011);
                        m.tri([x2,y,zz],[x2,y,zz+.128],[x2,y+.178-.04*j,zz+.058],j%2?low:'#706151');
                    }
                    flank(s*(x+.011),top-.112,handle,.197,.061,black);
                    box(s*(x+.028),top-.096,handle,.038,.033,.157,seal);
                    flank(s*(x+.048),top-.087,handle,.135,.009,rim);
                    if(detail){
                        const X=s*(x+.021),v=top-bottom;
                        flank(X,bottom+.086,z+span*.49,span*.854,.043,low);
                        flank(X,bottom+.11,z+span*.49,span*.833,.014,high);
                        flank(X,bottom+v*.345,z+span-.036,.018,v*.596,seal);
                        flank(X,bottom+v*.325,z+span-.057,.008,v*.537,rim);
                        // Black handle recess, hinge studs and the shallow
                        // crease under the window catch different highlights.
                        flank(s*(x+.052),top-.109,handle,.141,.024,steel);
                        flank(s*(x+.054),top-.101,handle,.109,.019,'#949682');
                        flank(s*(x+.055),top-.127,handle+.064,.02,.013,black);
                        const p=(a,h,u)=>[s*(x+u),bottom+h*v,z+span*a];
                        m.quad(p(.089,.46,.02),p(.899,.46,.02),p(.917,.526,.027),p(.061,.528,.027),paint);
                        m.quad(p(.091,.46,.02),p(.899,.46,.02),p(.862,.441,.021),p(.114,.427,.021),low);
                        m.tri(p(.081,.63,.023),p(.171,.896,.017),p(.094,.832,.029),high);
                        if(type<3){
                            rod(p(.032,.077,.023),p(.032,.841,.023),.012,seal);
                            stains(s*(x+.033),bottom+.297*v,z+span*.536,v*.39,span*.81,9);
                        }
                    }
                    if(type>=2)for(const y of [bottom+.083,top-.176]){
                        box(s*(x+.025),y,z+span-.058,.045,.086,.093,low);
                        flank(s*(x+.052),y,z+span-.059,.018,.091,rim);
                    }
                }
                flank(s*(x+.009),top-.028,(start+stop)/2,stop-start,.041,low);
                flank(s*(x+.008),bottom+.03,(start+stop)/2,stop-start,.052,dust);
                // A fixed pattern of flaked paint makes both team meshes identical.
                for(let i=0;i<14;i++){
                    const v=Math.sin(i*7.37+s*22+type)*.5+.5, z=start+.14+v*(stop-start-.38);
                    const y=bottom+.065+Math.abs(Math.cos(i*2.23))*.163;
                    const x1=s*(x+.014);
                    m.tri([x1,y,z],[x1,y+.032+(i%3)*.035,z-.033],[x1,y+.006,z+.17],i%4?dust:oxide);
                }
            }
        }
        // Faceted wraparound fascia for the tall SUV. The black grille,
        // hood lip and folded bumper follow the same shallow shoulder curve.
        function wagonFace(x,face,top){
            const z=end-.078;
            const fall=u=>Math.max(0,Math.abs(u)-.734)*.52;
            const front=(u,y,v=0)=>[u,y,z+v-fall(u)];
            loft([[.358,x-.123,face-.23,face+.033,.063],
                  [.452,x-.044,face-.265,face+.082,.115],
                  [.681,x-.018,face-.239,face+.072,.132],
                  [.785,x-.025,face-.242,face+.057,.154]],
                 ['#313431',paint,paint]);
            // Recessed plate in the lower intake, with a narrow satin edge.
            for(const s of sides){
                const p=(u,y,v=0)=>front(s*u,y,v);
                m.quad(p(0,.413,.069),p(.613,.413,.069),p(.489,.66,.067),p(0,.66,.067),'#171b19');
                m.quad(p(.517,.66,.069),p(.632,.413,.074),p(.61,.411,.074),p(.492,.66,.069),steel);
                const q=(u,y,d)=>[s*u,y,end-.014+d-Math.max(0,u-.796)*.727];
                m.quad(q(.591,.634,-.01),q(.849,.666,-.011),q(.803,.458,-.007),q(.665,.474,-.004),low);
                m.quad(q(.604,.626,0),q(.841,.648,0),q(.793,.495,0),q(.672,.498,.002),black);
                diskZ(s*.741,.552,end-.009,.067,steel,10);
                diskZ(s*.741,.552,end-.007,.05,silver,10);
                diskZ(s*.741,.554,end-.005,.031,head,8);
                // The trim follows the shallow V of the grille.
                m.quad(p(0,.765,.029),p(.387,.777,.029),p(.478,top-.036,.031),p(0,top-.051,.031),'#161c1d');
                m.quad(p(0,top-.05,.036),p(.476,top-.035,.036),p(.473,top+.008,.026),p(0,top-.011,.025),low);
                m.quad(p(0,top-.171,.042),p(.452,top-.062,.039),p(.449,top-.097,.041),p(0,top-.201,.042),'#42483e');
                m.quad(p(0,.812,.038),p(.401,.821,.037),p(.407,.843,.036),p(0,.844,.039),'#343838');
                m.quad(p(0,.753,.043),p(.395,.768,.041),p(.397,.79,.039),p(0,.777,.041),low);
                if(detail)for(let i=1;i<=6;i++){
                    const u=.061*i;
                    m.quad(p(u,.849,.034),p(u+.013,.849,.034),p(u+.025,top-.077,.034),p(u+.016,top-.077,.034),'#292929');
                }
                // Swept projector lamps blend into the edge of the wing.
                const bezel=[[.394,.783],[.628,.794],[.702,.887],[.899,.927],[.844,1.052],[.476,1.064],[.413,.946]];
                const pt=([u,y],k,d)=>p(.617+k*(u-.617),.923+k*(y-.923),d);
                for(let i=0;i<bezel.length;i++){
                    const a=bezel[i],b=bezel[(i+1)%bezel.length];
                    m.quad(pt(a,1.14,.017),pt(b,1.14,.017),pt(b,1,.038),pt(a,1,.038),low);
                    m.tri(pt(a,1,.039),pt(b,1,.039),p(.606,.944,.039),'#3c4548');
                    m.quad(pt(a,1,.041),pt(b,1,.041),pt(b,.942,.042),pt(a,.942,.042),silver);
                }
                const lens=(u,y,r)=>{
                    diskZ(s*u,y,z+.046,r,rim,10);
                    diskZ(s*u,y,z+.051,r*.83,'#d7d7c8',10);
                    diskZ(s*u,y,z+.054,r*.592,'#777e78',10);
                    diskZ(s*u,y,z+.057,r*.33,head,8);
                };
                lens(.531,.928,.097);lens(.655,.936,.052);
                m.quad(p(.452,.822,.055),p(.62,.834,.053),p(.639,.853,.051),p(.454,.84,.055),head);
                m.quad(p(.706,.935,.052),p(.872,.962,.038),p(.832,1.03,.04),p(.706,1.014,.054),amber);
                m.quad(p(.874,.964,.038),[s*(x+.004),.949,face-.216],[s*(x+.005),1.032,face-.298],p(.832,1.03,.04),'#ae6f37');
                m.quad(p(.461,1.062,.019),p(.84,1.073,.022),[s*(x-.122),1.126,face-.192],[s*.474,1.147,face-.096],paint);
                // Rounded, painted lips sit proud of the black wheel liner.
                for(const axle of [-1.22,1.573]){
                    const arch=(i,r,u)=>{
                        const a=(i-6)*Math.PI/12;
                        return [s*(side-u),.471+.438*r*Math.cos(a),axle+.464*r*Math.sin(a)];
                    };
                    for(let i=0;i<12;i++){
                        m.quad(arch(i,1,.013),arch(i+1,1,.013),arch(i+1,1.148,.021),arch(i,1.148,.021),paint);
                        m.quad(arch(i,1.148,.021),arch(i+1,1.148,.021),arch(i+1,1.204,.094),arch(i,1.204,.094),high);
                    }
                }
            }
            panel(0,.612,end-.007,.911,.012,steel);
            panel(0,.547,end-.006,.457,.109,silver);
            for(let i=-3;i<=3;i++)panel(.057*i,.55,end-.004,.022,.053,'#333839');
        }
        // Forward-control cab: the front axle sits below the doors. A high
        // engine cover separates the lower ventilation slots and the glass.
        function cabOver(back,front,x){
            const sill=2.305,top=3.204;
            const face=front+.069;
            loft([[1.222,x-.075,back+.04,face-.114,.146],
                  [1.357,x-.027,back,face-.052,.094],
                  [1.518,x,back,face,.073],
                  [2.216,x,back,face-.036,.072],
                  [sill,x-.021,back,front,.057]],[low,paint,paint,high]);
            cabin(back,front,sill,top,x-.025,.262,1);
            // Rolled eaves and three projecting marker lights.
            loft([[top-.019,x-.063,back+.061,front-.194,.095],
                  [top+.041,x-.073,back+.06,front-.226,.099],
                  [top+.091,x-.149,back+.102,front-.308,.118]],[low,paint]);
            for(const i of [-1,0,1]){
                panel(i*.202,top+.064,front-.21,.116,.061,seal);
                panel(i*.202,top+.066,front-.205,.089,.048,amber);
            }
            // Flat nose and the distinct, low twin-slot grille.
            const apron=end-.164;
            box(0,1.197,front-.112,2.184,.452,.277,paint);
            box(0,.841,apron,2.623,.283,.258,'#333633');
            panel(0,.902,end-.031,2.584,.033,steel);
            panel(0,.723,end-.028,2.612,.026,'#20211c');
            panel(0,.848,end-.025,.452,.122,'#a49d83');
            panel(0,1.260,face+.004,1.489,.354,low);
            for(const y of [1.179,1.335]){
                panel(0,y,face+.012,1.442,.101,'#131911');
                panel(0,y+.056,face+.015,1.448,.013,high);
                for(const k of [-.526,-.219,0,.219,.526])panel(k,y,face+.018,.025,.11,'#414635');
            }
            panel(0,1.849,face-.009,2.107,.023,low);
            panel(0,1.880,face-.01,2.107,.027,high);
            for(const s of sides){
                const p=(u,y,v)=>[s*u,y,v];
                // Short section beneath the flush front avoids a bonnet.
                box(s*.917,1.261,front-.03,.354,.387,.219,low);
                lamp(s*.917,1.256,face+.015,.131);
                box(s*(x-.059),1.622,front-.196,.123,.418,.421,paint);
                panel(s*1.126,1.697,face-.023,.094,.069,amber);
                diskZ(s*.829,.856,end-.025,.056,oxide,8);
                diskZ(s*.829,.856,end-.021,.04,'#50463b',8);
                flank(s*(x+.013),1.604,front-.314,.107,.086,amber);
                // Inner sill above the front wheel with a charcoal rubber lip.
                const axis=end-1.159;
                const shape=[[-.811,.847],[-.685,1.178],[-.524,1.358],[-.271,1.473],
                   [.224,1.473],[.471,1.358],[.648,1.167],[.747,.87]];
                const q=(i,u,h=0)=>p(u,shape[i][1]+h,axis+shape[i][0]);
                for(let i=0;i<shape.length-1;i++){
                    m.quad(q(i,1.286),q(i+1,1.286),q(i+1,1.304,-.094),q(i,1.304,-.094),seal);
                    m.quad(q(i,1.286),q(i+1,1.286),q(i+1,.898,.016),q(i,.898,.016),i===3?high:low);
                    if(detail)m.quad(q(i,1.286),q(i+1,1.286),q(i+1,1.304,-.016),q(i,1.304,-.016),steel);
                }
                // Shallow pressed door. Steps just behind the wheel, and
                // offset cantilevered mirrors on both sides of the nose.
                box(s*1.043,1.226,back+.253,.232,.511,.459,paint);
                box(s*1.024,.839,back+.234,.353,.083,.46,low);
                box(s*1.038,.581,back+.224,.346,.067,.417,steel);
                for(const v of [.367,front-back-.219])flank(s*(x+.012),1.919,back+v,.021,.767,low);
                flank(s*(x+.014),1.784,(front+back)*.5+.043,1.434,.027,high);
                flank(s*(x+.015),1.748,(front+back)*.5+.043,1.432,.027,low);
                flank(s*(x+.016),2.027,back+.556,.258,.081,seal);
                flank(s*(x+.027),2.052,back+.556,.224,.029,silver);
                flank(s*(x+.019),1.727,back+.436,.111,.063,amber);
                const stem=front-.281;
                line([p(x-.021,2.089,front-.196),p(1.307,2.137,stem),
                  p(1.309,2.963,stem),p(x-.086,3.012,stem)],.029,seal);
                box(s*1.253,2.628,stem,.157,.427,.088,black);
                panel(s*1.251,2.626,stem-.049,.134,.369,'#789296');
                box(s*1.249,2.298,stem,.139,.163,.088,low);
                if(detail){
                    for(let i=0;i<5;i++)flat(s*1.067,.888,back+.058+i*.092,.255,.042,seal);
                    for(let i=0;i<4;i++)flank(s*(x+.017),2.15+i*.104,back+.152,.151,.041,low);
                    rod(p(1.12,.612,back+.057),p(1.12,1.18,back+.057),.027,seal);
                    rod(p(1.12,.612,back+.394),p(1.12,1.18,back+.394),.027,seal);
                    stains(s*(x+.022),1.696,back+.994,.282,1.509,14);
                }
            }
            // Raised spare immediately behind the driver. Its side wall
            // faces outwards, leaving the full rear cargo bed unobstructed.
            const z=back-.596;
            const p=(i,x,d=1)=>[x,2.18+.571*d*Math.cos(i*Math.PI/8),z+.571*d*Math.sin(i*Math.PI/8)];
            for(let i=0;i<16;i++){
                m.quad(p(i,-.836),p(i+1,-.836),p(i+1,-1.192),p(i,-1.192),i%2?rubber:'#504c41');
                m.quad(p(i,-1.192),p(i+1,-1.192),p(i+1,-1.236,.911),p(i,-1.236,.911),'#403e34');
            }
            disc(-.836,2.18,z,.571,black,16);
            disc(-1.238,2.18,z,.531,rubber,16);
            disc(-1.241,2.18,z,.338,low,12);
            disc(-1.247,2.18,z,.277,black,12);
            disc(-1.253,2.18,z,.193,steel,10);
            if(detail)for(let i=0;i<8;i++){
                const v=p(2*i,-1.257,.238);disc(...v,.027,black,5);
            }
            box(-.825,1.54,z,.573,.16,1.143,low);
            // The cradle wraps around the spare tyre. Backing plates under
            // the canvas and the intake support the opposite side.
            box(-.788,2.079,z,.103,.974,.088,low);
            for(const sign of sides){
                rod([-1.202,1.636,z+sign*.389],[-1.222,1.809,z+sign*.446],.039,steel);
                rod([-.781,2.524,z],[-.636,1.404,z+.462*sign],.048,low);
            }
            box(.093,2.19,z-.324,1.24,1.688,.092,low);
            // Cooling intake and an equipment box fill the far recess.
            box(.934,2.308,z,.214,1.781,.254,seal);
            box(.935,3.168,z,.286,.248,.353,'#292924');
            for(let j=0;j<4;j++)flank(1.084,3.105+j*.042,z,.292,.018,steel);
            box(.431,1.62,z,.879,.43,.658,low);
            for(let k=0;k<4;k++)box(.531,1.981+k*.218,z-.195,.124,.103,.241,low);
            box(1.039,1.187,z+.074,.421,.477,.895,low);
            flank(1.258,1.196,z+.094,.841,.384,'#494c39');
            for(const dir of sides)flank(1.271,1.196,z+.094+dir*.329,.054,.369,steel);
        }
        // An older split windscreen with a riveted middle post, and a
        // narrow raised bonnet above the broad, detached front wings.
        function bonnetCab(back,front,x){
            const cabTop=height-.168, bumper=end-.122,brow=2.037;
            const bonnet=.769,grille=.677;
            loft([[.974,x-.085,back+.023,front-.016,.111],
                  [1.223,x,back,front,.103],
                  [1.94,x,back,front,.09]],[low,paint]);
            const [rz,rw,rd]=cabin(back,front,1.94,cabTop,x-.008,.151,1);
            roof(rz,rw,rd,paint);
            doors(x,1.064,1.939,back,front-.05,1);
            loft([[1.091,bonnet,front-.037,bumper,.089],
                  [brow-.209,bonnet,front-.038,bumper,.124],
                  [brow-.073,grille+.026,front-.012,bumper-.033,.104],
                  [brow,grille-.043,front-.012,bumper-.107,.101]], [low,paint,high]);
            // Narrow side louvers, grille inset, rolled seams and the lamp boxes.
            panel(0,1.501,bumper+.008,grille*2,.854,'#141914');
            for(let i=-9;i<=9;i++){
                const k=i*.067;
                panel(k,1.501,bumper+.016,.041,.832,low);
                panel(k+.019,1.501,bumper+.025,.011,.832,'#959077');
            }
            panel(0,1.929,bumper+.028,grille*2,.039,low);
            panel(0,1.111,bumper+.029,grille*2,.026,steel);
            box(0,.841,bumper,2.669,.304,.223,'#35392e');
            panel(0,.716,end-.005,2.637,.038,steel);
            panel(0,.938,end-.006,2.621,.027,steel);
            panel(0,.842,end-.002,.449,.126,'#a5a18e');
            rod([0,1.977,front+.029],[0,cabTop-.062,front-.097],.039,low);
            rod([0,brow+.016,front+.031],[0,brow+.016,bumper-.11],.026,low);
            for(const s of sides){
                const l=s*(side-.299),p=(u,y,v)=>[u*s,y,v];
                box(s*grille,1.501,bumper+.023,.067,.871,.075,paint);
                panel(s*(grille-.041),1.511,bumper+.065,.017,.802,rim);
                flat(s*.496,brow+.011,(bumper+front)*.5,.034,bumper-front-.166,low);
                // Folded, convex leading edge extends well past the lamp.
                const point=(u,y,v)=>p(u,y,end-v);
                const profile=[[.101,1.363],[.191,1.51],[.345,1.568],[1.488,1.568],[1.768,1.459],[1.973,.901]];
                for(let j=0;j<profile.length-1;j++){
                    const [v,y]=profile[j],[vv,yy]=profile[j+1];
                    const left=bonnet-.031,right=side-.026,mid=right-.058;
                    m.quad(point(left,y,v),point(mid,y,v),point(mid,yy,vv),point(left,yy,vv),paint);
                    m.quad(point(mid,y,v),point(right,y-.038,v),point(right,yy-.038,vv),point(mid,yy,vv),high);
                    m.quad(point(right,y-.038,v),point(right,y-.138,v),point(right,yy-.138,vv),point(right,yy-.038,vv),low);
                }
                panel(l,1.208,end-.083,.46,.399,'#30342c');
                for(const u of [-.099,.099]){
                    panel(l+u,.814,end-.01,.076,.062,'#151616');
                    diskZ(l+u,.814,end-.004,.021,rim,6);
                }
                panel(s*.549,.765,end-.01,.238,.077,'#171911');
                for(const t of [.918,.166])rod(p(x+.043,1.012,back+t),p(side-.107,.765,back+t),.041,steel);
                for(let j=0;j<7;j++)flat(s*1.103,.844,back+.098+j*.112,.274,.028,seal);
                box(l,1.202,end-.171,.461,.396,.172,low);
                lamp(l,1.181,end-.077,.142);
                panel(l,1.407,end-.068,.135,.071,amber);
                for(let i=0;i<10;i++){
                    const z=front+.152+i*.096;
                    flank(s*(bonnet+.008),1.696,z,.056,.235,black);
                    flank(s*(bonnet+.013),1.696,z+.032,.021,.236,high);
                }
                box(s*1.09,.791,back+.469,.354,.091,1.204,steel);
                box(s*1.066,.612,back+.468,.264,.081,1.092,low);
                line([p(x-.129,1.916,front-.244),p(side-.085,2.099,front-.309),
                    p(side-.085,2.618,front-.307),p(x-.128,2.713,front-.268)],.025,seal);
                box(s*(side-.088),2.369,front-.314,.164,.434,.084,low);
                panel(s*(side-.088),2.37,front-.364,.136,.383,'#829093');
                if(detail){
                    const h=side-.166;
                    line([point(h,1.353,.112),point(h,1.574,.246),point(h,1.595,1.429),
                          point(h,1.495,1.745),point(h,.951,1.943)],.026,low);
                    for(const sign of sides){
                        const dx=side-.299+sign*.195;
                        line([point(dx,1.009,.12),point(dx,1.049,.021),
                              point(dx,1.419,.026),point(dx,1.425,.132)],.022,steel);
                    }
                    for(let i=0;i<3;i++)rod(point(side-.499,1.071+i*.118,.017),point(side-.096,1.071+i*.118,.017),.012,steel);
                    line([p(x+.024,1.353,back+.172),p(x+.071,1.422,back+.17),
                        p(x+.071,2.366,back+.205),p(x-.021,2.425,back+.214)],.039,steel);
                    rod(p(x-.081,cabTop-.011,front-.166),p(x-.131,cabTop+.057,back+.173),.041,low);
                    m.quad(p(.029,cabTop-.008,front-.092),p(x-.102,cabTop-.008,front-.092),
                           p(x-.153,cabTop+.018,front+.078),p(.029,cabTop+.018,front+.078),high);
                    rod(p(.029,cabTop+.012,front+.079),p(x-.153,cabTop+.012,front+.079),.021,low);
                }
            }
            // Round filter and dark curved inlet at the side of the cab.
            const stack=(y,x,r)=>Array.from({length:10},(_,i)=>[x+r*Math.cos(i*.628319),y,front+.161+r*Math.sin(i*.628319)]);
            let a=stack(1.601,-.958,.157);
            for(const [h,r,c] of [[2.093,.16,low],[2.124,.083,steel],[2.769,.083,seal],
                  [2.78,.149,black],[2.854,.166,low],[2.941,.013,paint]]){
                const b=stack(h,-.958,r);
                for(let i=0;i<a.length;i++){
                    let j=(i+1)%a.length;m.quad(a[i],a[j],b[j],b[i],c);
                }
                a=b;
            }
            for(const i of [-1,0,1])panel(i*.177,cabTop+.044,front-.102,.092,.057,amber);
        }
        // A slightly softened perimeter and a dark core keep the wheels grounded.
        for(const [w,d,y,color] of [[.979,.954,.061,'#4e4c44'],[.947,.911,.067,'#3d3b35'],
                                     [.89,.869,.071,'#2d2e2b'],[.78,.818,.074,'#222422']]){
            const p=t=>{
                const e=u=>Math.sign(u)*Math.pow(Math.abs(u),.372);
                const x=side*w*e(Math.cos(t*Math.PI/12)),z=end*d*e(Math.sin(t*Math.PI/12));
                if(type===5)return [x*(1-.085*Math.max(0,z-1.304)),y,z*.816-.188];
                return [x,y,z];
            };
            for(let i=1;i<23;i++)m.tri(p(0),p(i),p(i+1),color);
        }
        if(type===0||type===1){
            const pickup=type===0;
            const x=side-.081,h=pickup?1.192:1.266,r=pickup?.407:.416;
            const front=pickup?1.403:1.249, back=pickup?-.419:-end+.39;
            const aft=pickup?-end+.108:back-.049, face=end-.094;
            wheelset(r,.277,pickup?[-1.67,1.628]:[-1.22,1.573]);
            box(0,.419,0,x*1.82,.198,length-.677,black);
            // Faceted sill, shoulder and sloping nose. The pickup has a separate cargo box.
            loft([[.374,x-.062,aft+.08,face-.091,.133],
                  [.522,x, aft,face,.107],[.852,x,aft,face,.116]],
                 [low,paint]);
            const cabinRear=pickup?back: aft;
            loft([[.844,x,cabinRear,face,.116],[h-.111,x,cabinRear,face-.034,.115],
                  [h,x-.036,cabinRear+.045,front,.077]], [paint,high]);
            const hood=(u,t,off)=>[u,h-.111*t+off,front+t*(face-.034-front)];
            for(const sign of sides){
                // Raised swage lines either side of the bonnet.
                const p=(u,t,off)=>hood(sign*u,t,off);
                m.quad(p(.64,0,.009),p(.717,0,.019),p(.587,1,.019),p(.548,1,.009),paint);
                m.quad(p(.639,0,.01),p(.647,0,.021),p(.558,1,.021),p(.55,1,.01),low);
                m.quad(p(.041,0,.011),p(.69,0,.011),p(.69,.068,.011),p(.041,.068,.011),seal);
                // Stamped rocker, boxed running board and a thin chrome rub strip.
                const step=pickup?.214:.168;
                box(sign*(side-.137),.367,step,.197,.09,1.861,low);
                box(sign*(x+.017),.552,step,.055,.094,1.844,low);
                flank(sign*(x+.048),.579,step,1.832,.011,silver);
                flank(sign*(x+.009),h-.195,(back+front)*.5,front-back-.165,.024,high);
                flank(sign*(x+.009),h-.222,(back+front)*.5,front-back-.165,.019,low);
                for(let j=0;j<12;j++)flat(sign*(side-.095),.429,step-.781+j*.142,.152,.025,'#42443e');
                if(!pickup){
                    // Wider belt and satin trim on the station wagon.
                    box(sign*(x+.017),.727,-.89,.034,.137,2.127,paint);
                    flank(sign*(x+.035),.758,-.89,2.12,.025,'#a7a78e');
                    flank(sign*(x+.03),.896,-1.62,.297,.205,low);
                    flank(sign*(x+.036),.897,-1.62,.269,.18,paint);
                }
                box(sign*(side-.101),.411,step,.151,.02,1.705,dust);
                const z0=pickup?-end+.11:aft;
                // Tall, stacked rear lamps.
                const tx=sign*(x-.147);
                panel(tx,.87,z0-.007,.186,.47,seal);
                panel(tx,.937,z0-.013,.147,.289,tail);
                panel(tx,.698,z0-.014,.147,.096,tail);
                panel(tx,.764,z0-.02,.151,.059,silver);
                flank(sign*(x+.007),.894,z0+.196,.145,.32,tail);
                flank(sign*(x+.013),.856,z0+.196,.144,.059,silver);
            }
            const [rz,rw,rd]=cabin(back,front,h,height-.177,x-.03,pickup?.463:.46,pickup?2:3);
            roof(rz,rw-.012,rd-.011,paint);
            doors(x,.504,h,pickup?back:back+.309*(front-back),front-.082,2);
            box(0,.424,aft+.043,2*x,.186,.235,low);
            panel(0,.442,aft-.083,1.286,.052,steel);
            panel(0,.462,aft-.093,.453,.11,black);
            panel(0,.462,aft-.098,.418,.078,silver);
            if(pickup){
                const bed=(aft+back)/2,depth=back-aft;
                flat(0,.862,bed,2*x-.15,depth,seal);
                for(let i=-5;i<=5;i++)flat(i*.144,.873,bed,.042,depth-.118,steel);
                for(const sign of sides){
                    box(sign*(x-.062),1.011,bed,.124,.386,depth,paint);
                    box(sign*(x-.062),1.218,bed,.135,.041,depth,low);
                    flank(sign*(x+.009),1.109,bed,depth-.18,.024,high);
                    flank(sign*(x+.011),1.027,back-.276,.181,.137,low);
                    // Rolled lip, inner wheel housings and recessed tie points.
                    box(sign*(x-.091),1.255,back-.138,.06,.053,.106,steel);
                    box(sign*(x-.215),.922,-1.67,.262,.188,.67,low);
                    box(sign*(x-.215),1.024,-1.67,.233,.037,.578,'#464a38');
                    flank(sign*(x+.012),.817,back-.039,.031,.78,seal);
                    flank(sign*(x+.016),.851,back-.37,.257,.153,low);
                    flank(sign*(x+.019),.851,back-.37,.224,.128,paint);
                    flat(sign*(x-.066),1.239,bed,.129,depth-.025,'#30342c');
                    for(let k=0;k<4;k++){
                        const p=aft+.19+k*.57;
                        flat(sign*(x-.066),1.241,p,.072,.089,rim);
                        flat(sign*(x-.066),1.244,p,.048,.067,black);
                    }
                }
                box(0,.996,aft+.059,2*x-.235,.398,.118,paint);
                box(0,1.217,aft+.057,2*x-.124,.046,.138,low);
                panel(0,1.142,aft-.012,.36,.078,seal);
                rear(.883,1.262,.418,aft-.014);
                // Open bed with separate internal front wall.
                box(0,1.016,back-.045,2*x-.215,.36,.083,low);
            } else {
                for(const sign of sides){
                    box(sign*(rw*.494),height-.039,rz,.047,.063,rd*.967,seal);
                    for(const v of sides) box(sign*(rw*.49),height-.089,rz+v*rd*.425,.067,.117,.141,black);
                    box(sign*.76,.535,aft+.019,.269,.151,.206,seal);
                }
                // Offset spare wheel on the side-hinged tailgate.
                box(-.321,1.021,aft-.042,.451,.401,.219,black);
                spare(-.321,1.043,-end+.052,.399);
                rear(.925,.638,.538,aft-.029,.435);
                panel(0,1.86,back+.069,.313,.048,tail);
            }
            if(detail){
                for(const s of sides){
                    // Wrap the formerly square shoulder into a slightly
                    // crowned hood with raised longitudinal pressings.
                    const at=(u,t,y)=>hood(s*u,t,y);
                    const edge=(u,t)=>at(.071+.55*u-.089*t,t,.037-.047*(u-.5)**2);
                    for(let i=0;i<5;i++){
                        const a=i/5,b=(i+1)/5;
                        m.quad(edge(a,.091),edge(a,.902),edge(b,.902),edge(b,.091),i===4?high:paint);
                    }
                    for(const t of [.091,.902]){
                        const d=t<.4?.07:.986;
                        m.quad(at(.068,d,.016),at(.633-.07*d,d,.019),edge(1,t),edge(0,t),t<.4?high:paint);
                    }
                    for(let i=0;i<11;i++){
                        const u=.162+.047*i;
                        m.quad(at(u,.017,.024),at(u+.028,.017,.024),at(u+.031,.058,.024),at(u,.058,.024),steel);
                    }
                    rod(at(.53,.113,.034),at(.449,.828,.035),.009,high);
                    line([[s*(x-.084),h-.004,front+.011],[s*(x-.126),height-.158,front-(pickup?.47:.46)],
                          [s*(x-.142),height-.101,front-(pickup?.5:.476)]],.026,low);
                    const base=pickup?-.423:-1.961;
                    stains(s*(x+.021),.582,(base+front)*.5,.196,front-base,22);
                    for(let i=0;i<4;i++){
                        const u=front+.143+.051*i;
                        flank(s*(x+.013),h-.286,u,.026,.057,i%2?steel:low);
                    }
                    // Raised mudguards, two small lenses set into the lower
                    // fascia and a front bumper with separate corner caps.
                    const z0=face+.046,axle=pickup?1.628:1.573;
                    const wing=[[axle-.564,.521],[axle-.473,.786],[axle-.28,.958],[axle,.991],
                                [axle+.28,.936],[axle+.421,.814],[axle+.53,.512]];
                    const p=(j,d)=>[s*(x+d),wing[j][1],wing[j][0]];
                    for(let i=0;i+1<wing.length;i++){
                        m.quad(p(i,.016),p(i+1,.016),p(i+1,.038),p(i,.038),high);
                        const a=p(i,.038),b=p(i+1,.038);
                        m.quad(a,b,[b[0],b[1]-.041,b[2]],[a[0],a[1]-.041,a[2]],paint);
                    }
                    if(pickup){
                        box(s*.824,.45,z0-.061,.195,.184,.103,low);
                        panel(s*.828,.443,z0-.006,.167,.035,dust);
                        panel(s*.672,h-.19,z0+.014,.239,.014,rim);
                    }
                    const top=height-.021;
                    for(const dz of [-.351,.351]){
                        const v=rz+dz*rd;
                        flat(s*(rw*.412),top-.004,v,.051,.157,'#625f50');
                    }
                    if(pickup){
                        // Bed hoop, corner stays, ribbed side wall and
                        // a folded canvas roll strapped to one side.
                        const p=(u,y,v)=>[u*s,y,back+v];
                        line([p(.771,1.067,-.237),p(.766,1.607,-.206),
                              p(.678,1.713,-.219),p(0,1.713,-.219)],.049,'#373b35');
                        rod(p(.763,1.552,-.207),p(.777,1.163,-.98),.038,steel);
                        rod(p(.676,1.157,-.206),p(.631,1.705,-.212),.027,seal);
                        for(let i=0;i<3;i++){
                            const y=1.28+i*.115;
                            rod(p(0,y,-.217),p(.661,y,-.217),.017,steel);
                        }
                        box(s*.539,1.735,back-.216,.269,.093,.092,seal);
                        panel(s*.54,1.733,back-.264,.217,.037,tail);
                        for(let i=0;i<4;i++){
                            const z=aft+.202+i*.543;
                            box(s*(x-.139),1.104,z,.045,.086,.036,steel);
                            flat(s*(x-.149),1.154,z,.059,.055,black);
                        }
                        stains(s*(x+.022),.731,(aft+back)*.5,.271,(back-aft)*.948,17);
                        for(const v of [.232,.498]){
                            panel(s*v,.364,aft-.082,.104,.033,black);
                            panel(s*v,.36,aft-.085,.062,.015,rim);
                        }
                    }else{
                        // Side rails follow the roof without covering the
                        // painted bands. Three feet and a rear spoiler.
                        const rx=rw*.492;
                        line([[s*rx,height-.068,rz-.485*rd],[s*rx,height-.029,rz-.415*rd],
                          [s*rx,height-.027,rz+.381*rd],[s*rx,height-.061,rz+.459*rd]],.027,'#363a33');
                        box(s*rx,height-.051,rz,.049,.097,.192,low);
                        box(s*.654,1.893,back+.148,.105,.093,.23,low);
                        const z=back+.117;
                        rod([s*.32,1.317,z-.152],[s*.637,1.344,z-.128],.018,seal);
                        rod([s*.62,1.318,z-.128],[s*.749,1.317,z-.095],.027,low);
                        panel(s*.592,.701,back-.035,.13,.048,steel);
                        if(s===1)for(let i=0;i<8;i++){
                            const a=i*.7854;
                            diskZ(-.321+.28*Math.sin(a),1.043+.28*Math.cos(a),-end+.015,.026,black,6);
                            diskZ(-.321+.28*Math.sin(a),1.043+.28*Math.cos(a),-end+.011,.012,rim,5);
                        }
                    }
                }
                if(pickup){
                    const z=back-.885;
                    loft([[.869,.364,z-.299,z+.317,.046],[.965,.357,z-.274,z+.301,.076],
                        [1.052,.298,z-.221,z+.285,.098]],[low,'#786849']);
                    for(let i=0;i<6;i++)flat(.036+i*.041,1.056,z+.015,.021,.379,i%2?'#63543c':'#88744c');
                    for(const u of [-.233,.233])line([[u,.881,z-.306],[u,1.065,z-.228],
                        [u,1.065,z+.29],[u,.864,z+.316]],.022,'#3b3b33');
                    panel(0,1.161,aft-.026,.236,.039,steel);
                }else{
                    box(0,1.926,back+.047,1.537,.054,.184,paint);
                    panel(0,1.908,back-.048,.456,.034,tail);
                    rod([-.433,1.412,back-.047],[.332,1.686,back+.014],.019,black);
                    box(.579,1.229,back-.012,.193,.041,.045,seal);
                    panel(.572,1.241,back-.036,.149,.011,rim);
                }
                for(let j=0;j<5;j++){
                    const u=.078*(j-2);
                    panel(u,.464,aft-.101,.029,.052,'#474b43');
                }
            }
            if(!pickup){
                wagonFace(x,face,h-.158);
                return;
            }
            // Wide grille insert with a recessed centre and folded corner panels.
            const fascia=face+.028;
            const y0=.518;
            loft([[.333,x-.141,face-.133,face+.033,.055],
                  [.427,x-.022,face-.161,face+.08,.067],
                  [y0,x-.019,face-.154,face+.061,.063]],
                 ['#313431','#41463a']);
            const gz=fascia, top=h-.158, bottom=.559;
            const band=(y,u)=>[u*(.415+.194*(y-bottom)/(top-bottom)),y,gz];
            m.quad(band(bottom,-1),band(bottom,1),band(top,1),band(top,-1),black);
            for(let j=-4;j<=4;j++)panel(j*.086,(top+bottom)/2,gz+.005,.016,top-bottom,'#40433c');
            for(let i=0;i<4;i++){
                const y=bottom+(top-bottom)*(.16+.224*i);
                panel(0,y,gz+.009,.827+i*.086,.028,steel);
            }
            for(const sign of sides){
                const lip=(y,u)=>{const a=band(y,sign*u);a[2]+=.017;return a;};
                m.quad(lip(bottom,.937),lip(bottom,1),lip(top,1),lip(top,.937),silver);
                const p=(u,y,v)=>[sign*u,y,gz+v];
                const w=.546, hh=.151;
                m.quad(p(w,top-.028,.019),p(.829,top+.018,.019),p(.792,top-hh,.019),p(w-.038,top-hh-.026,.019),seal);
                m.quad(p(w+.01,top-.048,.024),p(.806,top-.004,.024),p(.776,top-hh+.021,.024),p(w-.006,top-hh-.006,.024),head);
                panel(sign*.794,top-.078,gz+.03,.043,.082,amber);
                panel(sign*.684,top-.067,gz+.031,.163,.024,'#fff5ce');
                panel(sign*.64,top-.085,gz+.035,.018,hh-.075,rim);
                m.quad(p(.801,top+.018,.025),p(.846,top-.027,-.039),p(.925,top-.132,-.168),p(.79,top-hh,.024),'#946641');
                m.quad(p(.587,top-.023,.019),p(.818,top+.018,.025),p(.781,top+.083,-.12),p(.587,top+.036,-.12),high);
                flank(sign*(x+.007),top-.039,face-.231,.173,.076,amber);
                // Boxed fog lamp pockets set in a wrap-around lower valance.
                const inset=.126;
                m.quad(p(.602,.548,.02),p(.586,.762,.02),p(.779,.762,.02),p(.769,.548,.02),low);
                m.quad(p(.661-inset*.5,.544,.023),p(.641,.718,.023),p(.753,.695,.023),p(.727,.544,.023),seal);
            }
            panel(0,top,gz+.027,1.199,.046,silver);
            box(0,.465,face-.026,2*x-.097,.209,.198,low);
            panel(0,.44,end-.017,1.149,.113,black);
            panel(0,.471,end-.011,.464,.105,silver);
            for(const sign of sides){
                panel(sign*.677,.632,end-.019,.166,.146,seal);
                lamp(sign*.677,.634,end-.017,.044);
            }
        } else if(type===2){
            // Short-wheelbase forward-control van with a rolled roof edge.
            const x=.934, back=-end+.082, front=end-.094, sill=1.233;
            wheelset(.366,.258,[-1.182,1.149]);
            box(0,.369,0,1.78,.148,3.98,black);
            loft([[.358,x-.071,back+.044,front-.057,.144],
                  [.458,x,back,front,.121],[1.121,x,back,front,.144],
                  [1.209,x-.008,back,front,.118],[sill,x-.016,back,front,.119]],
                 [low,paint,high,paint]);
            cabin(back+.012,front-.024,sill,1.874,.913,.241,4,high);
            loft([[1.891,.882,back+.062,front-.211,.097],
                  [1.957,.878,back+.083,front-.207,.115],
                  [2.068,.836,back+.113,front-.238,.167],
                  [2.139,.731,back+.262,front-.391,.15],
                  [height-.012,.573,back+.394,front-.53,.143]],
                 [low,paint,high,paint]);
            for(const k of marks)flat(k*1.442,height,-.074,.2576*stripeScale,3.057,white);
            for(const sign of sides){
                box(sign*.881,1.919,-.068,.039,.043,3.79,low);
                // Folded roof gutter wrapping a rounded corner, side corrugations,
                // external rear hinges and a projecting metal step.
                for(let j=0;j<7;j++){
                    const u=j/7*Math.PI*.5,v=(j+1)/7*Math.PI*.5;
                    const pt=(a,y)=>[sign*(.749+.147*Math.sin(a)),y,front-.36+.152*Math.cos(a)];
                    m.quad(pt(u,1.903),pt(v,1.903),pt(v,1.938),pt(u,1.938),low);
                }
                for(let i=0;i<2;i++){
                    const y=.833+i*.132;
                    flank(sign*(x+.014),y,.128,3.474,.037,low);
                    flank(sign*(x+.015),y+.025,.128,3.474,.012,high);
                }
                for(const y of [.612,1.056])box(sign*.752,y,back-.023,.113,.082,.068,low);
                box(sign*.705,.517,front+.023,.121,.152,.119,'#30352f');
                box(sign*.63,.324,back+.023,.489,.073,.197,seal);
                box(sign*.64,.922,front-.002,.347,.342,.023,paint);
                for(let j=0;j<5;j++)flank(sign*(x+.018),1.047,.195+j*.093,.039,.131,seal);
                for(let j=0;j<2;j++)flat(sign*(.528+j*.104),2.154-.018*j,-.05,.026,3.301,low);
                box(0,.41,sign*(end-.086),1.881,.151,.158,low);
                panel(0,.433,sign*(end-.003),1.758,.027,steel);
                const x1=sign*(x+.012);
                flank(x1,1.167,-.03,3.93,.057,high);
                flank(x1,.894,-end+.594,.544,.332,low);
                for(let i=0;i<6;i++)flank(x1+sign*.004,.77+i*.05,-end+.598,.483,.024,seal);
                flank(x1,.678,.48,.083,.392,steel);
                box(sign*.872,.364,.194,.248,.041,.938,steel);
                box(sign*.699,.936,back-.021,.14,.399,.046,seal);
                panel(sign*.699,.999,back-.053,.109,.149,tail);
                panel(sign*.699,.853,back-.053,.109,.083,amber);
                lamp(sign*.64,.923,front+.011,.136);
                lamp(sign*.64,.689,front+.014,.058,amber);
                for(const y of [.654,1.09])panel(sign*.604,y,back-.026,.106,.066,steel);
            }
            doors(x,.459,1.109,-.049,1.938,2);
            panel(0,1.904,front-.20,1.51,.045,low);
            panel(0,1.228,front+.008,1.701,.032,high);
            box(0,.864,front,.977,.481,.025,seal);
            panel(0,.864,front+.013,.966,.461,low);
            for(let j=0;j<7;j++){
                panel(0,.704+j*.055,front+.019,.874-.019*Math.abs(j-3),.038,black);
            }
            for(let j=-1;j<=1;j++)panel(j*.235,.869,front+.023,.025,.401,paint);
            panel(0,.502,front+.033,.434,.102,silver);
            panel(0,.914,back-.009,.026,.577,seal);
            if(detail){
                // The old van has a pressed, rounded nose and short,
                // external rear hinges with narrow rubber door stops.
                const p=(u,y,v)=>[u,y,front+v];
                for(const s of sides){
                    const pt=(j,y,offset=0)=>{
                        const a=j*.15707963;
                        return [s*(.722+(.214+offset)*Math.sin(a)),y,front-.197+(.212+offset)*Math.cos(a)];
                    };
                    for(let j=0;j<10;j++){
                        const a=j,b=a+1;
                        for(const [lo,hi,col] of [[.458,.617,low],[.618,1.122,paint],[1.122,1.188,high]]){
                            m.quad(pt(a,lo),pt(b,lo),pt(b,hi),pt(a,hi),col);
                        }
                        for(const y of [.652,1.153])m.quad(pt(a,y,.008),pt(b,y,.008),
                            pt(b,y+.021,.009),pt(a,y+.021,.009),j%3?high:paint);
                    }
                    line([p(s*.852,1.216,-.041),p(s*.756,1.911,-.206),p(s*.703,1.969,-.273)],.026,high);
                    rod(p(.071*s,1.228,.021),p(s*.798,1.219,.012),.019,low);
                    box(.711*s,.552,front+.027,.224,.103,.071,low);
                    panel(s*.711,.559,front+.064,.191,.032,dust);
                    const x=(side-.056)*s;
                    line([[s*.936,.431,-.393],[x,.283,-.324],[x,.283,.777],
                          [s*.936,.394,.836]],.037,steel);
                    for(let j=0;j<7;j++){
                        flat(s*.916,.389,-.236+j*.138,.145,.041,low);
                        flank(s*.955,.754,.17+j*.058,.033,.091,paint);
                    }
                    stains(s*.961,.593,-.294,.317,3.319,24);
                    for(const k of [-.974,.948]){
                        const p=(u,y,d)=>[u*s,y,k+d];
                        line([p(.908,1.919,-.061),p(.929,1.993,-.052),p(.901,2.053,.052),
                              p(.807,2.091,.089)],.025,low);
                    }
                    rod([s*.846,2.042,-1.709],[s*.846,2.042,1.712],.023,seal);
                    for(const y of [.684,1.531,1.778]){
                        box(s*.758,y,back-.041,.127,.067,.041,low);
                        panel(s*.747,y,back-.066,.041,.053,steel);
                        diskZ(s*.717,y,back-.067,.011,silver,6);
                    }
                    panel(.813*s,.565,back-.046,.157,.041,tail);
                    panel(.749*s,.967,back-.048,.02,.172,steel);
                    rod([s*.149,1.443,back-.025],[s*.617,1.73,back+.036],.02,seal);
                    panel(.641*s,1.171,back-.046,.118,.026,steel);
                    panel(.639*s,.925,front+.036,.123,.051,'#e1cf9f');
                    for(let j=0;j<6;j++){
                        const u=s*(.143+.048*j);
                        panel(u,1.172,front+.029,.025,.054,low);
                    }
                    // Uneven headlamp surrounds and exposed lower bumper seams.
                    for(let j=0;j<8;j++){
                        const q=(j,r,y)=>[s*.64+r*Math.cos(j*Math.PI/4),y+r*Math.sin(j*Math.PI/4),front+.041];
                        m.quad(q(j,.137,.923),q(j+1,.137,.923),q(j+1,.155,.923),q(j,.155,.923),j%2?rim:steel);
                    }
                    box(s*.806,.378,front+.034,.108,.251,.1,seal);
                    panel(s*.806,.391,front+.086,.073,.118,rubber);
                }
                // A short rear step-ladder sits to one side of the door,
                // leaving both painted strips fully visible.
                for(const u of [.496,.828]){
                    const a=(y,d)=>[u,y,back+d];
                    line([a(.393,.016),a(.458,-.056),a(1.809,-.056),a(1.909,.081),
                          a(1.931,.159)],.023,steel);
                    for(const y of [.882,1.278])rod(a(y,-.052),a(y,.019),.025,low);
                }
                for(let i=0;i<5;i++){
                    const y=.573+i*.266;
                    rod([.496,y,back-.056],[.828,y,back-.056],.025,i%2?steel:rim);
                }
                panel(-.165,1.131,back-.032,.131,.037,black);
                panel(-.149,1.141,back-.037,.094,.021,steel);
            }
            rear(.877,1.065,.591,back-.015);
        } else if(type<=4){
            const covered=type===4, x=covered?1.171:1.094;
            const front=end-(covered?.235:1.937),back=front-(covered?1.826:1.669);
            const radius=covered?.574:.601;
            wheelset(radius,.413,[-end+1.179,-end+2.617,end-1.159]);
            box(0,.91,0,1.77,.483,length-.519,seal);
            if(covered)cabOver(back,front,x);
            else bonnetCab(back,front,x);
            const stop=back-(covered?1.199:.212), start=-end+.147, depth=stop-start, z=(start+stop)/2;
            for(const s of sides){
                // Saddle tanks, straps and heavy U-section chassis rails.
                const p=(u,y,v)=>[u*s,y,v],tank=covered?.46:back-.89,span=covered?1.764:1.226;
                box(s*1.038,.886,tank,.444,.535,span,low);
                for(const dir of sides)flank(s*1.264,.873,tank+dir*.343*span,.078,.524,steel);
                if(detail){
                    box(s*1.262,.961,tank,.051,.233,.391,paint);
                    flank(s*1.292,.963,tank,.351,.189,low);
                    for(const k of [-1,1])flank(s*1.299,.978,tank+.128*k,.029,.137,steel);
                    rod(p(1.146,.71,tank-.475*span),p(1.172,.751,tank+.475*span),.022,steel);
                }
            }
            const frame=covered?'#565c42':'#51583e';
            box(0,1.315,z,2.543,.198,depth+.025,low);
            box(0,.714,-end+.123,2.489,.149,.174,seal);
            for(const s of sides){
                box(s*1.184,1.805,z,.139,.803,depth,frame);
                box(s*1.119,.61,-end+.266,.358,.58,.084,rubber);
                panel(s*.814,.881,-end+.073,.28,.138,tail);
                panel(s*.931,.884,-end+.067,.078,.119,amber);
                for(let i=0;i<4;i++){
                    flank(s*1.257,1.509+i*.198,z,depth-.017,.171,i%2?paint:high);
                    flank(s*1.106,1.509+i*.198,z,depth-.017,.171,i%2?low:'#706548');
                }
                for(let i=0;i<6;i++){
                    const u=start+.057+i*(depth-.114)/5;
                    const x=s*1.264;
                    m.quad([x,1.398,u-.036],[x,1.398,u+.036],[x,2.214,u+.036],[x,2.214,u-.036],low);
                    flank(s*1.273,1.805,u-.024,.018,.812,high);
                    if(!covered)box(s*1.192,2.232,u,.142,.077,.071,low);
                }
                box(0,1.804,z+s*(depth/2-.052),2.34,.799,.1,frame);
            }
            if(detail)for(const s of sides){
                const p=(u,y,v)=>[u*s,y,v];
                for(let i=0;i<6;i++){
                    const u=start+.057+i*(depth-.114)/5;
                    const X=1.307*s;
                    for(const y of [1.521,2.113]){
                        flank(X,y,u,.059,.069,steel);
                        flank(X+s*.007,y,u,.032,.031,rim);
                    }
                    flat(s*1.185,2.215,u,.178,.065,steel);
                }
                stains(1.259*s,1.69,z,.479,depth-.132,28);
                line([p(1.243,1.168,start+.189),p(1.313,1.035,start+.223),
                     p(1.314,1.039,start+2.571),p(1.245,1.148,start+2.641)],.034,steel);
                for(let i=0;i<5;i++){
                    const t=start+.321+i*.797;
                    flank(s*1.258,1.336,t,.196,.072,seal);
                    flank(s*1.268,1.342,t,.171,.043,amber);
                }
                if(covered){
                    for(let i=0;i<6;i++){
                        const v=start+.054+(depth-.108)*i/5;
                        rod(p(1.239,2.189,v),p(1.222,3.021,v+.009),.021,'#78755b');
                        rod(p(1.222,3.021,v+.009),p(.888,3.352,v),.018,'#737351');
                    }
                }else{
                    // Corner ribs with rusty tie-down loops along the wood.
                    for(let i=0;i<4;i++){
                        const t=start+.592+i*.888;
                        line([p(1.184,2.187,t),p(1.184,2.253,t+.014),
                              p(1.184,2.253,t+.174),p(1.184,2.187,t+.188)],.021,steel);
                    }
                }
            }
            if(covered){
                // Rounded, uneven tarp, segmented by hooped supports and stitched ties.
                const cap=[[2.141,1.217],[height-.431,1.197],[height-.206,1.068],
                    [height-.041,.791],[height-.041,-.791],[height-.206,-1.068],
                    [height-.431,-1.197],[2.141,-1.217]];
                for(let j=0;j<5;j++){
                    const u=start+depth*j/5,v=u+depth/5;
                    const pt=(i,t,slack)=>[cap[i][1]*(1-slack*.02),cap[i][0]-.042*slack,t];
                    for(let i=0;i<cap.length-1;i++){
                        const canvas=i===3?'#747f61':i===1||i===5?'#71785d':'#5f6b51';
                        // A raised seam follows each hoop over the sagging canvas.
                        const seam=(k,t)=>[cap[k][1]*1.008,cap[k][0]+.009,t];
                        m.quad(seam(i,u),seam(i+1,u),seam(i+1,u+.028),seam(i,u+.028),'#434e3c');
                        for(const [a,b] of [[0,.5],[.5,1]]){
                            const p=(i,t)=>pt(i,u+(v-u)*t,t===.5?1:0);
                            m.quad(p(i,a),p(i+1,a),p(i+1,b),p(i,b),canvas);
                        }
                        if(j===0||j===4){
                            const y=j===0?u:v;
                            m.tri(pt(i,y,0),pt(i+1,y,0),[0,2.141,y],frame);
                        }
                    }
                    for(const s of sides){
                        const x1=s*1.294;
                        for(let i=0;i<3;i++){
                            const a=u+.084+i*.115;
                            m.tri([s*1.234,2.155,a],[s*1.236,2.155,a+.069],
                                [s*1.202,2.64+(i%2)*.267,u+.097],'#505a43');
                        }
                        flank(s*1.233,2.212,(u+v)*.5,v-u,.041,'#7f8064');
                        const tag=(f,h,w)=>[s*(1.281+w),h,u+(v-u)*f];
                        for(let i=0;i<3;i++){
                            const a=i/3,b=(i+.5)/3,c=(i+1)/3;
                            m.quad(tag(a,2.209,0),tag(a,2.188,0),tag(b,2.08,.015),tag(b,2.101,.015),'#a19677');
                            m.quad(tag(c,2.209,0),tag(c,2.188,0),tag(b,2.08,.015),tag(b,2.101,.015),'#94876d');
                        }
                        flank(s*1.239,2.163,u+.071,.091,.073,black);
                        m.quad([x1,2.192,u],[x1,2.192,u+.042],[x1,2.028,u+.38],[x1,2.028,u+.338],black);
                        m.quad([x1,2.028,u+.338],[x1,2.028,u+.38],[x1,2.192,v],[x1,2.192,v-.042],black);
                        m.quad([s*1.227,2.152,u],[s*1.227,2.152,u+.037],
                            [s*1.209,height-.416,u+.037],[s*1.209,height-.416,u],frame);
                    }
                    for(const q of marks){
                        const bar=(a,t)=>[(q+a*.1008*stripeScale)*1.82,height-.026-.042*(t===.5?1:0),u+(v-u)*t];
                        for(const [a,b] of [[0,.5],[.5,1]])m.quad(bar(-1,a),bar(1,a),bar(1,b),bar(-1,b),white);
                    }
                }
                rear(2.049,1.967,1.505,start-.014);
                for(const s of sides){
                    panel(s*.83,2.934,start-.013,.592,.142,'#48513b');
                    panel(s*.834,2.949,start-.018,.541,.04,'#828569');
                }
            } else {
                flat(0,1.423,z,2.222,depth-.167,'#3b3e31');
                for(let i=-5;i<=5;i++)flat(.193*i,1.435,z,.177,depth-.237,i%2?'#685f47':'#716b50');
                for(let j=0;j<5;j++){
                    const p=start+.501+j*(depth-1)/4;
                    box(0,1.439,p,2.15,.023,.064,low);
                    for(const s of sides){
                        flat(s*.93,1.452,p,.042,.042,silver);
                        box(s*1.101,1.779,p,.053,.761,.046,low);
                    }
                }
                for(let i=0;i<4;i++)panel(0,1.51+i*.196,start-.007,2.296,.167,i%2?paint:high);
                for(const s of sides){
                    box(s*1.033,1.821,start-.06,.074,.846,.049,low);
                    const z=stop-.388;
                    for(let i=0;i<12;i++){
                        const p=(j,d,k=1)=>[s*.569+.504*k*Math.cos(j*Math.PI/6),1.943+.504*k*Math.sin(j*Math.PI/6),z+d];
                        m.quad(p(i,0),p(i+1,0),p(i+1,.258),p(i,.258),i%2?rubber:'#414039');
                    }
                    diskZ(s*.569,1.943,z,.504,rubber);
                    diskZ(s*.569,1.943,z-.014,.282,steel);
                    diskZ(s*.569,1.943,z-.024,.238,low);
                    diskZ(s*.569,1.943,z-.034,.099,black,8);
                    diskZ(s*.569,1.943,z+.258,.504,rubber);
                }
                rear(1.808,1.54,.719,start-.016);
            }
        } else if(type===5){
            // Four paired axles sit aft of a long, sharply swept bow. Hull
            // stations carry two folded shoulders and a narrower raised deck.
            wheelset(.445,.353,[-1.95,-.866,.504,1.598]);
            const clay='#70604b',pale='#8a8969',trim='#333a30',shadow='#22271f';
            const hull=[
                // z, floor y/x, upper rim y/x, deck y/x
                [ 3.49,.97,.927,1.176,.987,1.209,.945],
                [ 3.11,.75,1.01,1.216,1.163,1.262,1.103],
                [ 2.71,.62,1.01,1.216,1.384,1.664,.861],
                [ 2.24,.43,.951,1.216,1.445,1.664,1.113],
                [ 1.61,.43,.951,1.216,1.445,1.664,1.113],
                [ 1.18,.43,.951,1.216,1.445,1.735,1.113],
                [-2.84,.43,.951,1.216,1.445,1.735,1.113],
                [-3.34,.69,1.021,1.216,1.335,1.735,1.036]
            ];
            function section([z,b,x,h,r,t,q]){
                return [[-x,b,z],[x,b,z],[r,h,z],[q,t,z],[-q,t,z],[-r,h,z]];
            }
            const rings=hull.map(section);
            for(let i=1;i<rings.length;i++){
                const a=rings[i-1],b=rings[i];
                const colors=[shadow,i===1?paint:low,paint,i===2?paint:high,paint,i===1?paint:low];
                for(let j=0;j<a.length;j++){
                    const k=(j+1)%a.length;
                    m.quad(a[j],a[k],b[k],b[j],colors[j]);
                }
            }
            for(const a of [rings[0],rings[rings.length-1]])
                for(let i=1;i<a.length-1;i++)m.tri(a[0],a[i],a[i+1],low);

            // Very thin raised fittings have open ends. Their three visible
            // sides catch light without the cost of a full prism per segment.
            function rail(a,b,w,color){
                const [x,y,z]=a,[u,v,q]=b;
                const dx=u-x,dy=v-y,dz=q-z,k=Math.hypot(dx,dz);
                const ax=k?w*dz/k:w,az=k?-w*dx/k:0,len=Math.hypot(k,dy);
                const bx=az*dy/len,by=(ax*dz-az*dx)/len,bz=-ax*dy/len;
                const end=([x,y,z])=>[[x+ax,y,z+az],[x-ax*.5+bx,y+by,z-az*.5+bz],[x-ax*.5-bx,y-by,z-az*.5-bz]];
                const p=end(a),r=end(b);
                for(let j=0;j<3;j++){
                    const l=(j+1)%3;m.quad(p[j],p[l],r[l],r[j],color);
                }
            }
            function puck(x,y,z,rx,rz,col,n=10){
                const p=i=>[x+rx*Math.sin(i*2*Math.PI/n),y,z+rz*Math.cos(i*2*Math.PI/n)];
                for(let i=1;i<n-1;i++)m.tri(p(0),p(i),p(i+1),col);
            }
            // Inset trapezoidal windows wrap onto the angled front corners.
            function pane(p){
                function frame(u,v,offset,col){
                    m.quad(p(u,v,offset),p(1-u,v,offset),p(.924-u,1-v,offset),p(.052+u,1-v,offset),col);
                }
                frame(0,0,0,trim);frame(.017,.041,.004,pale);frame(.04,.081,.008,black);frame(.071,.13,.012,glass);
                m.quad(p(.108,.842,.016),p(.853,.842,.016),p(.875,.56,.016),p(.094,.66,.016),'#728181');
                m.quad(p(.207,.211,.016),p(.563,.35,.016),p(.565,.39,.016),p(.206,.247,.016),seal);
                rail(p(-.01,1,.028),p(.936,1,.028),.027,low);
            }
            panel(0,1.09,3.498,1.824,.196,paint);
            panel(0,1.006,3.503,1.831,.028,low);
            panel(0,1.185,3.511,1.821,.018,high);
            flat(0,1.278,3.117,1.375,.054,low);
            for(const s of sides){
                const q=(x,y,z)=>[x*s,y,z];
                pane((u,v,d)=>q(.084+u*.631,1.293+v*.335,3.094-.333*v+d));
                // Window at the break between bow and broadside.
                pane((u,v,d)=>q(1.438-.28*v+d,1.248+.379*v,2.161-.436*u+.067*v));
                const windowEdge=q(1.349,1.264,2.669);
                rail(q(.048,1.694,2.705),q(.75,1.694,2.705),.022,trim);
                rail(q(.918,1.265,3.106),q(.819,1.681,2.694),.032,high);
                rail(q(1.08,1.232,3.113),windowEdge,.023,pale);
                rail(windowEdge,q(1.456,1.237,2.132),.026,low);
                // Twin front lights with wire brows and rubber seals.
                box(s*.878,1.307,3.146,.278,.219,.189,trim);
                lamp(s*.878,1.308,3.25,.079);
                panel(s*1.028,1.285,3.198,.053,.08,amber);
                for(const dx of [-.118,.118])
                    rail(q(.876+dx,1.228,3.302),q(.876+dx,1.437,3.228),.018,low);
                rail(q(.744,1.435,3.225),q(1.008,1.435,3.225),.022,high);
                panel(s*.726,1.089,3.515,.16,.053,trim);
                rail(q(1.026,.766,3.109),q(.946,.97,3.489),.019,dust);
                rail(q(1.056,.782,3.112),q(1.325,1.142,2.311),.026,low);
                // Round covers set into the foredeck.
                puck(.398*s,1.672,2.235,.322,.325,trim,14);
                puck(.398*s,1.681,2.235,.291,.294,paint,14);
                flat(.409*s,1.687,2.03,.185,.049,dust);
                rail(q(.76,1.691,2.28),q(.76,1.798,2.291),.018,trim);
                rail(q(.76,1.798,2.291),q(.76,1.798,1.825),.025,pale);
                rail(q(.76,1.798,1.825),q(.76,1.64,1.823),.018,trim);
                rail(q(1.013,1.694,2.289),q(1.067,1.679,1.536),.023,low);
                flat(.43*s,1.671,1.787,.858,.021,trim);
                flat(.883*s,1.674,1.831,.049,.4,low);
                flat(.401*s,1.689,2.407,.174,.059,seal);
                flat(.401*s,1.693,2.405,.139,.028,pale);
                // Raised continuous lip, shallow shoulder recesses and
                // hanging steps occupy the extra space between axle pairs.
                box(1.376*s,1.181,-.277,.212,.085,5.727,low);
                flank(s*1.486,1.194,-.262,5.691,.044,high);
                flank(s*1.487,1.17,-.262,5.665,.012,dust);
                const wall=(z,t,d=.011)=>q(1.445-.332*t+d,1.216+.519*t,z);
                for(const [z,d] of [[-2.332,.837],[-1.41,.907],[-.489,.894],[.437,.906]]){
                    const a=z-d/2,b=z+d/2;
                    m.quad(wall(a,.128),wall(b,.128),wall(b,.965),wall(a,.965),trim);
                    m.quad(wall(a+.018,.161,.018),wall(b-.018,.161,.018),
                        wall(b-.018,.944,.018),wall(a+.018,.944,.018),paint);
                    m.quad(wall(a+.032,.908,.023),wall(b-.024,.908,.023),
                        wall(b-.024,.941,.023),wall(a+.032,.941,.023),high);
                    const port=(r,col,x)=>{
                        const p=t=>wall(z+.083*r*Math.cos(t*Math.PI/4),.571+.221*r*Math.sin(t*Math.PI/4),x);
                        for(let i=1;i<7;i++)m.tri(p(0),p(i),p(i+1),col);
                    };
                    port(1,high,.026);port(.842,seal,.032);port(.636,'#4e5850',.038);
                }
                for(const z of [-2.674,-1.815,-.907,.009,.873]){
                    rail(wall(z,.236,.014),wall(z,.332,.123),.017,low);
                    rail(wall(z,.332,.123),wall(z+.525,.332,.123),.018,pale);
                    rail(wall(z+.525,.332,.123),wall(z+.525,.236,.016),.017,low);
                }
                for(let j=0;j<9;j++){
                    const z=-2.73+.578*j;
                    flank(s*1.49,1.184,z,.049,.081,trim);
                    flank(s*1.493,1.193,z,.031,.023,rim);
                }
                const edge=(z,t,d=.013)=>q(1.445-.494*t+d,1.216-.786*t,z);
                m.quad(edge(-.477,.121),edge(.099,.121),edge(.023,.893),edge(-.411,.893),trim);
                m.quad(edge(-.45,.144,.019),edge(.07,.144,.019),edge(-.01,.867,.019),edge(-.382,.867,.019),paint);
                for(const z of [-.314,-.047]){
                    rail(q(1.37,.997,z),q(1.343,.52,z),.023,trim);
                    rail(q(1.255,.519,z),q(1.355,.519,z),.024,low);
                }
                for(let j=0;j<3;j++)rail(q(1.356,.497+j*.171,-.336),q(1.356,.497+j*.171,-.029),.025,steel);
                for(let i=0;i<28;i++){
                    const z=-2.711+4.878*(.5+.5*Math.sin(i*5.31+s*1.42));
                    const v=.026+.095*Math.abs(Math.sin(z*12));
                    m.tri(wall(z,.03,.021),wall(z+.073,.023,.023),wall(z+.051,v,.022),i%4?clay:dust);
                }
                // Bolt strips, grilles and a divided tail panel frame the
                // high-contrast markings on the deck and rear face.
                flat(.913*s,1.747,-.796,.312,3.891,low);
                flat(.921*s,1.751,-.801,.273,3.858,paint);
                for(let j=0;j<8;j++){
                    const z=-2.548+.498*j;
                    flat(s*.978,1.756,z,.101,.034,trim);
                    flat(s*.978,1.758,z+.014,.085,.014,silver);
                }
                flat(.901*s,1.76,-2.678,.302,.954,trim);
                for(let j=0;j<8;j++)flat(.904*s,1.766,-3.09+.117*j,.282,.063,high);
                box(s*.924,1.198,-3.392,.422,.933,.134,low);
                for(let j=0;j<8;j++){
                    panel(s*.924,.819+j*.096,-3.468,.383,.082,black);
                    panel(s*.924,.826+j*.096,-3.475,.376,.036,paint);
                }
                panel(s*.928,1.603,-3.478,.295,.088,seal);
                panel(s*.991,1.609,-3.484,.102,.069,tail);
                panel(s*.881,1.609,-3.484,.072,.062,amber);
                box(s*.835,.687,-3.404,.312,.112,.171,steel);
                box(s*1.29,.657,-2.539,.418,.694,.073,rubber);
                panel(s*1.302,.344,-2.584,.381,.03,clay);
            }
            // Low faceted cupola, raised seam, slim roof silhouette.
            loft([[1.723,.677,-1.912,-.098,.361],[1.815,.698,-1.92,-.087,.385],
                [1.894,.623,-1.811,-.136,.334]], [trim,paint]);
            loft([[1.878,.631,-1.787,-.224,.201],[1.973,.698,-1.842,-.092,.232],
                [2.364,.603,-1.846,-.234,.204],[2.442,.553,-1.793,-.341,.208]],
                [low,paint,high]);
            for(const s of sides){
                const lip=(z,t,d)=>[s*(.698-.095*t+d),1.973+.391*t,z];
                m.quad(lip(-1.543,.121,.011),lip(-.538,.121,.011),lip(-.63,.824,.011),lip(-1.543,.824,.011),low);
                m.quad(lip(-1.511,.178,.018),lip(-.596,.178,.018),lip(-.664,.77,.018),lip(-1.511,.77,.018),paint);
                for(const z of [-1.43,-.838]){
                    rail(lip(z,.131,.028),lip(z,.873,.028),.021,low);
                    rail(lip(z,.887,.011),lip(z,.887,.119),.021,trim);
                }
                rail(lip(-1.43,.887,.115),lip(-.838,.887,.115),.025,pale);
                rail(lip(-1.53,.1,.018),lip(-.412,.1,.018),.019,dust);
                box(s*.466,2.19,-1.847,.238,.264,.098,low);
                panel(s*.466,2.193,-1.901,.188,.201,paint);
                panel(s*.466,2.265,-1.906,.096,.036,trim);
                box(s*.494,2.25,-.28,.238,.17,.254,trim);
                panel(s*.494,2.251,-.147,.176,.095,glass);
                panel(s*.494,2.284,-.141,.163,.019,'#7e8f91');
            }
            puck(0,2.455,-1.272,.3,.294,low,12);
            puck(0,2.463,-1.272,.27,.273,friendly?white:paint,12);
            box(0,2.483,-1.37,.201,.066,.094,low);
            loft([[2.054,.304,-.298,.062,.047],[2.255,.267,-.316,.133,.036],
                [2.348,.231,-.336,-.016,.031]],[low,high]);
            rail([0,2.207,.056],[0,2.223,1.403],.054,'#514f44');
            rail([0,2.223,1.366],[0,2.231,1.971],.037,steel);
            if(detail)for(const s of sides){
                // Surface seams, faded paint chips and handgrips on the upper fold.
                const p=(u,y,v)=>[u*s,y,v];
                const at=(z,t,d=.016)=>p(1.445-.332*t+d,1.216+.519*t,z);
                for(let j=0;j<7;j++){
                    const z=-2.793+j*.562;
                    rod(at(z,.083),at(z+.028,.952),.014,j%3?low:trim);
                    m.tri(at(z+.014,.211),at(z+.024,.522),at(z+.214,.223),clay);
                    m.tri(at(z+.06,.817),at(z+.119,.89),at(z+.275,.801),pale);
                    for(let i=0;i<5;i++){
                        const t=.051+.184*i;
                        m.quad(at(z,t,.021),at(z+.038,t,.022),at(z+.038,t+.057,.021),at(z,t+.057,.022),rim);
                    }
                }
                line([p(1.048,1.696,-2.698),p(1.054,1.82,-2.614),p(1.054,1.82,-1.839),
                      p(1.054,1.722,-1.785)],.021,low);
                for(const z of [-2.156,-1.76,-.614,.109,.826]){
                    rod(p(1.201,1.602,z),p(1.056,1.79,z+.023),.019,steel);
                }
                line([p(.71,1.647,2.447),p(.726,1.734,2.419),p(.726,1.732,1.859),
                      p(.713,1.646,1.821)],.022,trim);
                rod(p(.083,1.29,3.126),p(.574,1.387,3.018),.015,seal);
                rod(p(.326,1.287,3.132),p(.393,1.354,3.07),.022,steel);
                for(const z of [-3.321,-2.52]){
                    flat(s*.796,1.782,z,.298,.094,steel);
                    flat(s*.795,1.786,z,.257,.056,low);
                }
                for(let j=0;j<4;j++){
                    const z=[-1.95,-.866,.504,1.598][j];
                    for(let i=0;i<9;i++){
                        const a=.69813*i;
                        const x=s*1.516,y=.483+.327*Math.cos(a),v=z+.327*Math.sin(a);
                        m.tri([x,y-.027,v-.016],[x,y+.035,v+.082],[x,y+.039,v-.017],(i+j)%3?'#4a4638':'#655942');
                    }
                    const x=s*1.461;
                    m.quad([x,.988,z-.318],[x,1.045,z-.355],[x,1.102,z+.302],[x,1.019,z+.326],j%2?low:steel);
                }
                for(let j=0;j<4;j++){
                    const y=.899+j*.127;
                    panel(s*.937,y,-3.489,.254,.024,'#504a3c');
                }
                // A visible gasket on either side of the rear deck seam.
                flat(s*.759,1.748,-2.582,.054,1.36,trim);
                flat(s*.764,1.751,-2.592,.026,1.365,pale);
                for(let j=0;j<12;j++){
                    const z=-3.134+j*.104;
                    flat(s*.774,1.754,z,.044,.026,steel);
                }
            }
            rear(1.213,1.342,.925,-3.358);
            for(const u of marks){
                const x=1.612*u;
                flat(x,1.752,-2.597,.3088*stripeScale,1.414,white);
                flat(x,1.75,.562,.3088*stripeScale,1.132,white);
                flat(x,2.449,-1.066,.2624*stripeScale,1.308,white);
            }
        } else {
            // Tracked industrial carrier with a raised glass cabin and ventilated deck.
            for(const s of sides){
                const x=s*1.277, outer=s*1.715;
                const track=[[.04,-2.434],[.169,-2.786],[.69,-3.216],[1.289,-3.088],
                    [1.289,3.088],[.69,3.216],[.169,2.786],[.04,2.434]];
                const p=(j,offset)=>[x+offset,track[j][0],track[j][1]];
                for(let i=0;i<track.length;i++){
                    const j=(i+1)%track.length;
                    m.quad(p(i,-.412),p(i,.412),p(j,.412),p(j,-.412),rubber);
                    if(i&&j)for(const k of [-.412,.412])m.tri(p(0,k),p(i,k),p(j,k),black);
                }
                for(let i=-3;i<=3;i++){
                    const z=i*.863;
                    disc(s*1.697,.635,z,.417,rubber,12);
                    disc(s*1.706,.635,z,.334,low,10);
                    disc(outer,.635,z,.243,steel,8);
                    disc(s*1.728,.635,z,.124,rubber,8);
                    for(let j=0;j<5;j++){
                        const a=j*Math.PI*.4;
                        disc(s*1.721,.635+.185*Math.cos(a),z+.185*Math.sin(a),.038,black,5);
                    }
                }
                // Individual links wrap around the track profile, including the rising
                // ends. The outer pin plates and forked ribs share each local frame.
                for(let j=0;j<track.length;j++){
                    const [y0,z0]=track[j],[y1,z1]=track[(j+1)%track.length];
                    const d=Math.hypot(y1-y0,z1-z0),ny=(z1-z0)/d,nz=-(y1-y0)/d;
                    const count=Math.max(1,Math.round(d/.223));
                    for(let i=0;i<count;i++){
                        const q=(u,v,r)=>{
                            const k=(i+.5+v)/count;
                            return [x+s*u,y0+(y1-y0)*k+ny*r,z0+(z1-z0)*k+nz*r];
                        };
                        const base=j===7?'#554f41':i%4?'#5c564e':'#625946';
                        m.quad(q(.422,-.394,.027),q(.422,.394,.027),
                            q(.422,.394,-.085),q(.422,-.394,-.085),base);
                        if(j===7||j===3)continue;
                        for(const dir of sides){
                            const u=.408*dir;
                            m.quad(q(u,-.277,.032),q(0,-.013,.032),q(0,.21,.032),q(u,-.068,.032),i%3?steel:base);
                            m.quad(q(u,-.277,.032),q(0,-.013,.032),q(0,-.013,0),q(u,-.277,0),seal);
                        }
                    }
                }
                box(x,1.342,0,.901,.123,6.46,low);
                for(let i=-3;i<=3;i++){
                    const z=i*.88;
                    box(s*1.338,1.469,z,.804,.131,.816,i%2?paint:high);
                    box(s*1.672,1.265,z,.119,.391,.823,paint);
                    const corner=(u,h,v)=>[s*u,h,z+v];
                    m.quad(corner(1.732,1.383,-.407),corner(1.732,1.383,.407),
                        corner(1.739,.853+(i%2)*.064,.35),corner(1.739,.877,-.35),i%2?'#565942':'#494c3a');
                    for(let k=0;k<4;k++){
                        const v=-.279+.177*k;
                        flank(s*1.74,1.027,v+z,.147-.023*(k%2),.141,k%3?low:paint);
                    }
                    flank(s*1.739,1.142,z,.8,.036,low);
                    for(const q of sides){
                        flank(s*1.738,1.403,z+q*.244,.107,.041,steel);
                        flat(s*1.381,1.545,z+q*.333,.492,.043,low);
                    }
                }
                for(let i=0;i<8;i++)flat(s*1.337,1.549,-2.939+.128*i,.599,.075,seal);
                for(let j=0;j<2;j++){
                    const z=-1.42+j*.95;
                    box(s*1.337,1.727,z,.531,.346,.895,paint);
                    box(s*1.337,1.927,z,.568,.069,.94,low);
                    flank(s*1.608,1.774,z,.28,.066,black);
                    for(const v of sides){
                        flank(s*1.611,1.728,z+v*.316,.068,.326,dust);
                        flat(s*1.337,1.969,z+v*.316,.543,.068,dust);
                    }
                }
            }
            box(0,1.192,0,2.212,.974,length-.286,paint);
            shell([[1.554,-2.773,1.036],[1.934,-2.468,1.031],[1.934,2.58,.956],[1.561,3.214,1.041]],high);
            // Faceted silhouette for the heavy class. The projecting detail
            // is strictly decorative. All contact tests use the original body.
            loft([[1.859,1.176,-1.521,2.079,.407],[2.12,1.402,-1.413,1.986,.526],
                [2.499,1.243,-1.21,1.614,.467],[2.669,1.012,-1.073,1.402,.286]],
                [low,paint,high]);
            const rz=.146,rw=1.782,rd=2.49;
            box(0,2.669,rz,1.654,.059,2.176,seal);
            const band=(z,h,r,col)=>{
                const at=(d,i)=>[Math.sin(i*Math.PI/5)*r,2.242+Math.cos(i*Math.PI/5)*r,z+d];
                for(let i=0;i<10;i++){
                    m.quad(at(0,i),at(0,i+1),at(h,i+1),at(h,i),col);
                    m.tri(at(h,i),at(h,i+1),[0,2.242,z+h],low);
                }
            };
            band(1.71,.66,.264,low);band(2.34,2.57,.108,paint);
            band(2.53,.54,.144,high);band(3.21,.152,.135,low);
            band(4.53,.282,.134,low);band(4.88,.18,.129,steel);
            panel(0,2.242,5.064,.146,.146,black);
            for(const s of sides){
                // Wedge-shaped blocks pick up different sky and soil tones.
                for(let i=0;i<3;i++){
                    const x=.29+.341*i,z=2.083-.183*i;
                    const section=(d,y,r)=>[s*(x+d+.47*r),y,z-.533*d+r];
                    const q=[[2.039,-.104],[2.234,.107],[2.54,-.227],[2.512,-.444]];
                    const a=q.map(([y,r])=>section(0,y,r)),b=q.map(([y,r])=>section(.321,y,r));
                    for(let j=0;j<4;j++)m.quad(a[j],b[j],b[(j+1)%4],a[(j+1)%4],j===1?(i===1?paint:high):low);
                    m.quad(...a,low);m.quad(...b,paint);
                    rod(section(.047,2.262,.085),section(.259,2.262,.085),.027,steel);
                }
                for(let i=0;i<5;i++){
                    const z=-.989+i*.455;
                    box(s*1.352,2.239,z,.178,.371,.431,i%2?low:paint);
                    box(s*1.335,2.437,z,.205,.048,.431,high);
                    flank(s*1.448,2.234,z,.33,.198,i===3?dust:low);
                    flank(s*1.452,2.344,z,.228,.033,steel);
                }
                box(s*.917,2.639,-.579,.378,.21,.507,low);
                box(s*.927,2.754,-.579,.405,.071,.549,paint);
                panel(s*.92,2.657,-.318,.291,.083,glass);
                // Ribbed rear shelf and raised cast-iron lifting eyes.
                for(let j=0;j<7;j++)panel(s*.472,2.123+j*.051,-1.329+j*.024,.759,.032,seal);
                for(const u of [-.377,.377]){
                    const x=s*1.283+u*.738;
                    box(x,1.291,3.224,.073,.288,.253,low);
                }
                box(s*1.281,1.348,3.319,.629,.073,.069,steel);
                box(s*1.238,1.471,3.146,.84,.127,.225,low);
                panel(s*1.174,1.474,3.262,.18,.065,head);
                for(let j=0;j<4;j++)panel(s*1.149,1.294-j*.11,3.232,.677,.067,'#30342c');
                flat(s*.403,2.012,2.299,.696,.576,low);
                box(s*.408,1.963,2.299,.741,.084,.623,paint);
                for(let j=0;j<3;j++)flat(s*.404,2.015,2.142+j*.147,.598,.096,paint);
            }
            roof(rz,rw,rd-.139);
            for(const sign of sides){
                box(sign*.531,1.961,-1.92,.887,.064,.957,paint);
                for(let i=0;i<8;i++)flat(sign*.531,2,-1.565-i*.101,.745,.059,seal);
                for(let i=0;i<6;i++)flat(sign*1.372,1.553,2.817-i*.116,.45,.049,low);
                panel(sign*.874,1.615,-end+.128,.272,.098,tail);
            }
            if(detail)for(const s of sides){
                const p=(u,y,v)=>[s*u,y,v];
                line([p(1.235,2.442,-1.204),p(1.487,2.453,-.981),
                    p(1.487,2.452,.845),p(1.242,2.433,1.199)],.038,steel);
                for(const z of [-.639,.219,.677])rod(p(1.266,2.484,z),p(1.479,2.44,z),.024,low);
                for(let j=0;j<5;j++)stains(s*1.454,2.199,-.989+j*.455,.302,.383,4);
                for(let i=0;i<7;i++){
                    const v=(i-3)*.863;
                    // Recessed rim and alternating patches of packed clay.
                    const at=(t,r,d)=>p(d,.635+r*Math.cos(t),v+r*Math.sin(t));
                    for(let j=0;j<10;j++){
                        const a=.6283185*j,b=a+.6283185;
                        m.quad(at(a,.345,1.716),at(b,.345,1.716),at(b,.309,1.724),at(a,.309,1.724),
                            (j+2*i)%4?steel:'#786953');
                        if(j%2)m.tri(at(a,.366,1.718),at(a+.264,.344,1.718),
                            at(b,.406,1.718),(i+j)%3?'#514c40':'#655644');
                    }
                    disc(s*1.731,.635,v,.076,steel,8);
                    disc(s*1.734,.635,v,.049,low,8);
                    const z=(i-3)*.88;
                    for(const k of sides){
                        const v=z+k*.339;
                        box(s*1.677,1.423,v,.094,.123,.062,low);
                        flank(s*1.734,1.45,v,.036,.053,rim);
                        flat(s*1.37,1.562,v,.402,.048,steel);
                    }
                    flank(s*1.739,1.184,z,.598,.034,low);
                    stains(s*1.739,1.128,z,.387,.722,7);
                    for(let j=0;j<6;j++){
                        const u=z-.241+j*.094;
                        flank(s*1.739,1.28,u,.027,j%2?.13:.041,j%3?paint:high);
                    }
                }
                for(let i=0;i<6;i++){
                    const z=-2.341+i*.146;
                    box(s*.487,2.017,z,.804,.049,.081,low);
                    flat(s*.48,2.047,z,.709,.038,i%2?rim:steel);
                }
                line([p(1.565,1.582,-2.819),p(1.6,1.735,-2.721),p(1.6,1.742,-1.974),p(1.556,1.549,-1.866)],.029,steel);
                for(let j=0;j<8;j++){
                    const z=-.946+.304*j;
                    flat(s*.719,2.702,z,.179,.062,low);
                    flat(s*.712,2.706,z,.134,.034,steel);
                }
                for(const v of [-1.242,.168,.961]){
                    box(s*1.259,1.817,v,.12,.324,.139,low);
                    flank(s*1.326,1.879,v,.064,.148,rim);
                }
            }
            rear(1.18,1.851,.829);
            loft([[.661,.779,2.779,3.16,.124],[1.083,1.068,2.791,3.352,.109],
                [1.513,1.037,2.689,3.24,.099]],[low,paint]);
            for(const s of sides){
                box(s*.813,1.204,3.318,.227,.162,.065,low);
                lamp(s*.812,1.201,3.342,.058);
                panel(s*.417,1.168,3.338,.459,.084,low);
            }
        }
    };
})();
