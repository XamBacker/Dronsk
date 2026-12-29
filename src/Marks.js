(function(G){
const dmMark='<path d="M15 27H30C42 27 49 34 49 45S42 63 30 63H15ZM25 36V54H30C36 54 39 51 39 45S36 36 30 36Z"/><path d="M53 27H63L74 43L85 27H95V63H85V43L75 56H73L63 43V63H53Z"/>';
const marks={
 bank:'<path d="M2 9 12 3 22 9H2ZM3 21h18M5 18h14M6 12v4m6-4v4m6-4v4"/>',
 apps:'<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>',
 down:'<path d="m6 9 6 6 6-6"/>',
 back:'<path d="m10 5-7 7 7 7M3 12h18"/>',
 cross:'<path d="m6 6 12 12M6 18 18 6"/>',
 plus:'<path d="M4 12h16M12 4v16"/>',minus:'<path d="M4 12h16"/>',
 check:'<path d="m4 12 5 5L20 6"/>',
 next:'<path d="m9 6 6 6-6 6"/>',
 expand:'<path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/>',
 shrink:'<path d="M3 9h6V3m12 6h-6V3M9 21v-6H3m12 6v-6h6"/>',
 wifi:'<path d="M2 8q10-9 20 0M5.5 12q6.5-6 13 0M9 16q3-3 6 0" stroke-width="2.4"/><circle fill="currentColor" cx="12" cy="19.5" r=".7"/>',
 coin:'<g stroke-width="1.7"><path d="m12 2 9 5v10l-9 5-9-5V7z"/><g fill="currentColor" fill-rule="evenodd" stroke="none" transform="translate(5.32 9) scale(.167) translate(-15 -27)">'+dmMark+'</g></g>',
 pin:'<path d="M19.5 10c0 5-7.5 12-7.5 12S4.5 15 4.5 10a7.5 7.5 0 1 1 15 0Z"/><circle cx="12" cy="10" r="2.6"/>',
 sun:'<circle cx="12" cy="12" r="4.3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
 moon:'<path d="M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z"/>',
 dusk:'<path d="M2 16h20M6 20h12M6.5 16a5.5 5.5 0 0 1 11 0M12 3v3M3.3 7l2 2m15.4-2-2 2"/>',
 lock:'<rect x="5" y="10" height="11" width="14" rx="3" fill="currentColor"/><path d="M8 11V7a4 4 0 0 1 8 0v4" stroke-width="2.5"/>',
 time:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
 kit:'<rect x="2" y="7" width="20" height="14" rx="3"/><path d="M8 7V4h8v3M9 14h6m-3-3v6" stroke-width="2.3"/>',
 drone:'<g stroke-width="1.65"><circle cx="5" cy="5" r="3.3"/><circle cx="19" cy="5" r="3.3"/><circle cx="5" cy="19" r="3.3"/><circle cx="19" cy="19" r="3.3"/><path d="m5 5 5 5m9-5-5 5m5 9-5-5m-9 5 5-5M10 9h4v6h-4z"/></g>',
 ration:'<g stroke-width="1.65"><path d="M14 3h7m-6 0v2l-1 2v13q0 1 1 1h5q1 0 1-1V7l-1-2V3M14 7h7m-3 3-1.6 3H19l-2 3"/><g transform="rotate(-16 7 14)"><path d="M3.6 6h7v15h-7zM4 9h6m-6 9h6"/><path d="m6 15 2-3"/></g></g>',
 truck:'<path d="M2 16V9h8V6h5l4 5 3 1v4h-2M9 16h6"/><circle cx="6" cy="16" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/><path d="M10 9v2h9"/>',
 bag:'<path d="M4 8h16l1.5 13h-19zM8 11V7a4 4 0 1 1 8 0v4"/>',
 box:'<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10m-5-17 9 5"/>',
 arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
 reset:'<path d="M4 11a8 8 0 1 1 2 7M4 5v6h6"/>',
 map:'<path d="m2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15m6-12v15"/>',
 sky:'<path d="M7 19a4.5 4.5 0 1 1 0-9 6 6 0 0 1 12 1 4.1 4.1 0 0 1-1 8Z"/>',
 play:'<path d="m7 4 13 8-13 8Z"/>',
 eye:'<path d="M2 12Q12 -3 22 12 12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>',
 plusbag:'<path d="M8 5a4 4 0 0 1 8 0M3 12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8v9H3zM7 21v-8h10v8M10 16h4"/>',
};
const ice=(n,cls='')=>'<svg class="symbol '+cls+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+marks[n]+'</svg>';
// SVG copies live in the same document (dock, title, avatar) or in an
// independent Image. Keep paint references local to each copy.
let planetId=0;
function marsMark(){
 const id='dmPlanet'+(++planetId);
 return `<defs>
 <linearGradient id="${id}sky" x2=".8" y2="1"><stop stop-color="#502027"/><stop offset="1" stop-color="#200e19"/></linearGradient>
 <radialGradient id="${id}globe" cx=".28" cy=".2" r=".83">
 <stop stop-color="#ffc16c"/><stop offset=".35" stop-color="#ff823d"/><stop offset=".69" stop-color="#ee482b"/><stop offset=".92" stop-color="#b32723"/><stop offset="1" stop-color="#831b25"/></radialGradient>
 <linearGradient id="${id}rim" x2=".33" y2="1"><stop stop-color="#ffedba"/><stop offset=".52" stop-color="#ff9a4c"/><stop offset="1" stop-color="#ff6948" stop-opacity=".25"/></linearGradient>
 <clipPath id="${id}limb"><circle cx="50" cy="50" r="41.5"/></clipPath>
 </defs>
 <rect width="100" height="100" fill="url(#${id}sky)"/>
 <circle cx="50" cy="50" r="41.5" fill="url(#${id}globe)"/>
 <g clip-path="url(#${id}limb)" transform="rotate(-23 50 50)">
 <path fill="#fff1ba" opacity=".65" d="M20 5H79L72 11 54 15 48 13 39 15 23 10Z"/>
 <path fill="#ffc470" opacity=".64" d="M3 32C13 30 20 25 25 25S36 22 45 21L36 24 30 24 18 30 4 35Z"/>
 <path fill="#b23921" opacity=".34" d="M4 40Q13 42 17 38L29 37 33 33 40 33 48 41 36 45 26 44 20 41 12 45 5 45ZM76 26L84 30 88 35 73 32 67 34 61 29Z"/>
 <path fill="#861820" opacity=".38" d="M8 62L16 65 29 60 41 61 64 66 73 63 83 63 94 58V72L77 74 68 70 60 74 50 75 29 70 18 70Z"/>
 <path fill="#ffc37b" opacity=".52" d="M11 49Q24 47 37 54L50 55 64 50 79 53 89 51 84 54 75 55 68 54 59 59 36 61 25 54 14 53Z"/>
 <path fill="#fc7838" opacity=".62" d="M12 73L25 75 39 74 46 79 53 80 66 76 72 77 91 73 88 79 65 83 57 82 48 84 31 79 19 80Z"/>
 <g fill="#8a261c" opacity=".31"><circle cx="23" cy="35" r="3.6"/><circle cx="29" cy="30" r="1.8"/><circle cx="76" cy="43" r="4.3"/><circle cx="82" cy="48" r="1.6"/><circle cx="54" cy="76" r="2.8"/></g>
 </g>
 <circle cx="50" cy="50" r="40.8" fill="none" stroke="url(#${id}rim)" stroke-width="1.4"/>
 <path fill="#9d201a" opacity=".3" transform="translate(0 2)" d="M51 27C38.5 27 28 36.3 28 48.8Q28 56 32.6 62L30.1 71Q29.5 73.3 32 72.6L41.4 69.2Q46 71.2 51 71.2C64 71.2 74 61.8 74 49S64 27 51 27Z"/>
 <path fill="#fffdf7" d="M51 27C38.5 27 28 36.3 28 48.8Q28 56 32.6 62L30.1 71Q29.5 73.3 32 72.6L41.4 69.2Q46 71.2 51 71.2C64 71.2 74 61.8 74 49S64 27 51 27Z"/>`.replace(/\n */g,'')
}
function appImage(k){
 const svgs={
 mars:k==='mars'?marsMark():'',
 video:'<g fill-rule="evenodd">'+['#26ffed','#ff365f','#fff'].map((c,i)=>'<path fill="'+c+'" transform="translate('+[-3,3,0][i]+' '+[-2,2,0][i]+')" d="M27 21q0 -9 9 -6L70 30q14 6 14 20T70 70L36 85q-9 3-9-6zM42 35v30l22-10q6-4 0-10Z"/>').join('')+'</g>',
 market:'<g fill="#fff" fill-rule="evenodd" transform="translate(-5 0)">'+dmMark+'</g><text x="50" y="77" text-anchor="middle" fill="#fff" font-family="Arial,sans-serif" font-size="14" font-weight="700" letter-spacing="1.4">drones</text>',
 maps:'<path d="M0 0h100v100H0Z" fill="#9ad463"/><path d="m-4 75 29-19 24 27 33-27 21 18v34H0Z" fill="#2f9af1"/><path d="M0 60 41 30 8 -4l-11 0zM59 -4h46v25L65 50 42 21Z" fill="#fcda6d"/><path d="M-5 72 105 0M-5 104 90 43l18-1M8 -5l93 106" stroke="#fffcf4" stroke-width="8" fill="none"/><ellipse cx="54" cy="78" rx="15" ry="4" fill="#144c5b55"/><path fill="#dd3542" d="M53 78C48 70 28 51 28 35a25 25 0 0 1 50 0C78 51 58 70 53 78Z"/><g transform="translate(40.52 22.52) scale(1.04)" fill="none" stroke="#fffdf4" stroke-linecap="round" stroke-linejoin="round">'+marks.drone.replace('stroke-width="1.65"','stroke-width="2.15"')+'</g>',
 master:'<path fill="none" stroke="#f8ffff" stroke-width="6" stroke-linecap="round" d="M24 24L76 76M76 24 24 76"/>'+[[25,25],[75,25],[25,75],[75,75]].map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="13" stroke="#f8ffff" stroke-width="5.6" fill="none"/>').join('')+'<rect x="37" y="34" width="26" height="32" rx="8" fill="white"/><circle cx="50" cy="49" r="8" fill="#1464dd"/><circle cx="50" cy="49" r="3.5" fill="#a2ecff"/>',
 settings:'<g fill="#f3f5f8">'+Array.from({length:10},(_,i)=>'<rect x="44" y="10" width="12" height="19" rx="3" transform="rotate('+36*i+' 50 50)"/>').join('')+'<circle cx="50" cy="50" r="32"/></g><circle cx="50" cy="50" r="20" fill="#394154"/><circle cx="50" cy="50" r="15.7" fill="#a6b0bd"/><circle cx="50" cy="50" r="10.8" fill="#555f6f"/>'
 };
 return '<span class="appface face-'+k+'"><svg viewBox="0 0 100 100" aria-hidden="true">'+svgs[k]+'</svg></span>'
}
G.drawIcon=ice;G.appImage=appImage
})(globalThis);
