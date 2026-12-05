/* ============================================================
   1. DIAGRAM ENGINE — data in, SVG out
   ============================================================ */
const TONE = {
  core :{fill:'var(--node)',   stroke:'var(--accent)',   text:'var(--text)'},
  isp  :{fill:'var(--node)',   stroke:'var(--accent-2)', text:'var(--text)'},
  vlan :{fill:'var(--node)',   stroke:'var(--violet)',   text:'var(--text)'},
  edge :{fill:'var(--node)',   stroke:'var(--node-line)',text:'var(--muted)'},
  good :{fill:'var(--node)',   stroke:'var(--good)',     text:'var(--text)'},
  bad  :{fill:'var(--node)',   stroke:'var(--bad)',      text:'var(--text)'},
  warn :{fill:'var(--node)',   stroke:'var(--warn)',     text:'var(--text)'}
};
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}

/* Bundled builds expose an ASSETS map of data URIs; loose files just use the path. */
function assetURL(p){
  try{ return (typeof ASSETS !== 'undefined' && ASSETS[p]) || p; }catch(e){ return p; }
}

/* A node picks up an icon from its own title - no per-node wiring needed.
   First match wins, so the specific patterns come before the generic ones. */
const ICON_RULES = [
  [/napbox|olt|fiber drop|distribution/i, 'napbox'],
  [/modem|\bont\b/i,                     'ont'],
  [/pfsense/i,                            'pfsense'],
  [/jetstream|managed switch|t1500g/i,    'switch-managed'],
  [/gl-ax|flint/i,                        'router'],
  [/unmanaged|switch \/ hub|dumb switch|fan-out/i, 'switch-unmanaged'],
  [/litebeam|dish|p2p|point-to-point/i,   'litebeam'],
  [/panel|sector|compass|e314/i,          'antenna-panel'],
  [/tower|mast|pole/i,                    'tower'],
  [/piso/i,                               'pisowifi'],
  [/pisonet|caf|desktop pc/i,             'pc-desktop'],
  [/cctv|nvr|camera/i,                    'cctv'],
  [/internet|cloud|isp [ab]\b|carrier|\bisp\b/i, 'cloud'],
  [/router|gateway/i,                     'router-small'],
  [/client|user|subscriber|browser|admin segment|mediacon|endpoint/i, 'laptop'],
];
function iconFor(node){
  if(node.icon === false) return null;
  if(node.icon) return node.icon;
  const t = String(node.title || '');
  for(const [re, name] of ICON_RULES) if(re.test(t)) return name;
  return null;
}

function diagram({w,h,nodes,edges=[],caption}){
  const map = {}; nodes.forEach(n=>map[n.id]=n);
  let out = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(caption||'network diagram')}">
  <defs>
    <marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="var(--node-line)"/>
    </marker>
    <marker id="ahb" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="var(--bad)"/>
    </marker>
    <marker id="ahg" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="var(--good)"/>
    </marker>
  </defs>`;

  /* A wireless hop draws no cable. Two WiFi symbols face each other across the
     gap and take turns pulsing, so it reads as a link being talked over. */
  function wifiFan(cx, cy, dir){
    const arcs = [7, 12, 17].map(r =>
      `<path d="M${(-0.8*r).toFixed(1)},${(0.25*r*dir).toFixed(1)}
                Q0,${(1.15*r*dir).toFixed(1)} ${(0.8*r).toFixed(1)},${(0.25*r*dir).toFixed(1)}"
             fill="none" stroke="var(--accent)" stroke-width="2.1"
             stroke-linecap="round"/>`).join('');
    return `<g class="wifi ${dir>0?'tx':'rx'}" transform="translate(${cx},${cy})">${arcs}</g>`;
  }

  // edges first (under nodes)
  edges.forEach(e=>{
    const a=map[e.from], b=map[e.to]; if(!a||!b) return;
    const sx=a.x+a.w/2, sy=a.y+a.h, ex=b.x+b.w/2, ey=b.y;
    const my=sy+Math.max(14,(ey-sy)/2);

    if(e.wifi){
      // each fan sits against its own device and radiates into the gap, so the
      // two face each other with clear air between them
      const cx = (sx+ex)/2, mid = (sy+ey)/2;
      out += wifiFan(cx, sy + 4, 1) + wifiFan(cx, ey - 4, -1);
      if(e.label){
        out += `<text x="${cx+30}" y="${mid+3.5}" text-anchor="start"
                 font-family="var(--mono)" font-size="10.5" font-weight="600"
                 fill="var(--muted)">${esc(e.label)}</text>`;
      }
      return;   // no cable, no arrowhead, no flow dashes
    }
    const d = Math.abs(sx-ex)<1 ? `M${sx},${sy} L${ex},${ey-7}`
                                : `M${sx},${sy} L${sx},${my} L${ex},${my} L${ex},${ey-7}`;
    const col = e.tone==='bad'?'var(--bad)':e.tone==='good'?'var(--good)':'var(--node-line)';
    const mk  = e.tone==='bad'?'ahb':e.tone==='good'?'ahg':'ah';
    out += `<path d="${d}" fill="none" stroke="${col}" stroke-width="1.6"
             ${e.dash?'stroke-dasharray="5 4"':''} marker-end="url(#${mk})" opacity=".95"/>`;
    // animated traffic flow: same geometry, opposite dash directions
    if(e.flow!==false){
      out += `<path class="fdn" d="${d}" fill="none" stroke="var(--accent-2)" stroke-width="2.4" opacity=".9"/>`;
      out += `<path class="fup" d="${d}" fill="none" stroke="var(--accent)"   stroke-width="1.8" opacity=".75"/>`;
    }
    if(e.label){
      const lx=(sx+ex)/2, ly=my-6;
      out += `<text x="${lx}" y="${ly}" text-anchor="middle" font-family="var(--mono)" font-size="10.5"
               font-weight="600" fill="${col}">${esc(e.label)}</text>`;
    }
  });

  // nodes
  nodes.forEach(n=>{
    const t = TONE[n.tone||'edge'];
    out += `<g><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="10"
              fill="${t.fill}" stroke="${t.stroke}" stroke-width="1.5"/>`;

    const icon = iconFor(n);
    const lines = [n.title, ...(n.lines||[])].filter(s=>s!=='');
    const lh = 15, total = lines.length*lh;
    let ty = n.y + n.h/2 - total/2 + 11.5;

    let tx = n.x + n.w/2, anchor = 'middle';
    if(icon){
      // icon sits left, text runs beside it
      const size = Math.min(n.h - 10, 46);
      const iy = n.y + (n.h - size)/2;
      out += `<image href="${assetURL('assets/devices/'+icon+'.png')}"
                x="${n.x+9}" y="${iy}" width="${size}" height="${size}"
                preserveAspectRatio="xMidYMid meet"/>`;
      tx = n.x + 9 + size + 11;
      anchor = 'start';
    }

    lines.forEach((ln,i)=>{
      const isTitle = i===0;
      out += `<text x="${tx}" y="${ty}" text-anchor="${anchor}"
               font-family="${isTitle?'var(--sans)':'var(--mono)'}"
               font-size="${isTitle?(icon?'11.8':'12.5'):(icon?'10.2':'10.8')}"
               font-weight="${isTitle?'700':'500'}"
               fill="${isTitle?t.text:'var(--muted)'}">${esc(ln)}</text>`;
      ty += lh;
    });
    if(n.badge){
      out += `<rect x="${n.x+n.w-9}" y="${n.y-9}" width="18" height="18" rx="9" fill="${t.stroke}"/>
              <text x="${n.x+n.w}" y="${n.y+3.5}" text-anchor="middle" font-family="var(--mono)"
               font-size="9.5" font-weight="700" fill="var(--bg)">${esc(n.badge)}</text>`;
    }
    out += `</g>`;
  });
  return out + `</svg>`;
}

/* ---------- Site A ---------- */
/* VLAN ID matches the third octet.  192.168.10.0/24 is deliberately skipped:
   it is the factory default gateway of the E314n antennas (200+ deployed), so
   VLAN 110 / 192.168.110.0/24 takes that first slot instead. */
const VL = [
  {p:'Port 1', v:'VLAN 110', ip:'192.168.110.1'},
  {p:'Port 2', v:'VLAN 20',  ip:'192.168.20.1'},
  {p:'Port 3', v:'VLAN 30',  ip:'192.168.30.1'},
  {p:'Port 4', v:'VLAN 40',  ip:'192.168.40.1'},
  {p:'Port 5', v:'VLAN 50',  ip:'192.168.50.1'}
];
function siteA(){
  const W=1180, colW=214, gap=27, startX=(W-(colW*5+gap*4))/2;
  const nodes=[
    {id:'olt', x:W/2-140, y:8,   w:280, h:50, tone:'isp',  title:'PLDT NAPBOX / OLT', lines:['GPON fiber drop']},
    {id:'mdm', x:W/2-140, y:92,  w:280, h:58, tone:'isp',  title:'PLDT Modem', lines:['UnCGNAT · Bridge mode']},
    {id:'pfs', x:W/2-140, y:184, w:280, h:58, tone:'core', title:'pfSense — edge router', lines:['192.168.2.1 · FQ-CoDel SQM','NAT #1 · the only NAT here'], badge:'1'},
    {id:'sw',  x:W/2-160, y:276, w:320, h:56, tone:'core', title:'TP-Link JetStream T1500G-10PS', lines:['8× GbE + 2× SFP · 802.1Q trunk · STP']}
  ];
  const edges=[
    {from:'olt',to:'mdm'},
    {from:'mdm',to:'pfs',label:'public IP'},
    {from:'pfs',to:'sw',label:'802.1Q trunk'}
  ];
  VL.forEach((v,i)=>{
    const x = startX + i*(colW+gap);
    nodes.push({id:'v'+i, x, y:366, w:colW, h:66, tone:'vlan', title:v.p+' · '+v.v,
                lines:[v.ip, 'DHCP .100–.254', 'routed · no NAT']});
    nodes.push({id:'ap'+i, x:x+16, y:472, w:colW-32, h:44, tone:'edge',
                title:'LiteBeam AC Gen2', lines:['AP']});
    nodes.push({id:'st'+i, x:x+16, y:574, w:colW-32, h:44, tone:'edge',
                title:'LiteBeam AC Gen2', lines:['Station']});
    nodes.push({id:'cl'+i, x:x+16, y:654, w:colW-32, h:46, tone:'edge',
                title: i===4 ? 'Unmanaged fan-out' : 'Client segment',
                lines: i===4 ? ['34 ports · fan-out'] : ['Users · tenants · piso Wi-Fi']});
    edges.push({from:'sw',to:'v'+i});
    edges.push({from:'v'+i,to:'ap'+i});
    edges.push({from:'ap'+i,to:'st'+i,label:'5 GHz P2P',wifi:true});
    edges.push({from:'st'+i,to:'cl'+i});
  });
  let svg = diagram({w:W,h:724,nodes,edges,caption:'Site A production topology'});
  /* the NAT count is the whole point of the slide, so say it on the canvas */
  svg = svg.replace('</svg>',
   `<text x="2" y="718" font-family="var(--mono)" font-size="11.5" font-weight="700"
     fill="var(--good)">1 NAT TOTAL · pfSense — nothing below it translates again</text>
    <text x="${W-2}" y="718" text-anchor="end" font-family="var(--mono)" font-size="11.5" font-weight="700"
     fill="var(--muted)">a router a client plugs in here is their own NAT #2</text></svg>`);
  return svg;
}

/* ---------- Site B — same chain as Site A, minus the JetStream ---------- */
const VLB = [
  {p:'Port 1', v:'VLAN 1',  ip:'192.168.8.1',   d:'Admin / mgmt', e:'Admin + monitoring'},
  {p:'Port 2', v:'VLAN 20', ip:'192.168.20.1',  d:'DHCP .100–.253', e:'Users · tenants · piso Wi-Fi'},
  {p:'Port 3', v:'VLAN 30', ip:'192.168.30.1',  d:'DHCP .100–.253', e:'Users · tenants · piso Wi-Fi'},
  {p:'Port 4', v:'VLAN 40', ip:'192.168.40.1',  d:'DHCP .100–.253', e:'Users · tenants · piso Wi-Fi'}
];
function siteB(){
  const W=980, colW=214, gap=32, startX=(W-(colW*4+gap*3))/2;
  const nodes=[
    {id:'olt', x:W/2-140, y:8,   w:280, h:50, tone:'isp',  title:'PLDT NAPBOX / OLT', lines:['GPON fiber drop']},
    {id:'mdm', x:W/2-140, y:92,  w:280, h:58, tone:'isp',  title:'PLDT Modem', lines:['UnCGNAT done · CPE routed','NAT #1 · owner declines bridge'], badge:'1'},
    {id:'gl',  x:W/2-170, y:184, w:340, h:66, tone:'core', title:'GL-AX1800 (Flint)',
     lines:['router + switch + SQM in one box','FQ-CoDel · STP · GoodCloud','NAT #2 · the last one'], badge:'2'}
  ];
  const edges=[
    {from:'olt',to:'mdm'},
    {from:'mdm',to:'gl',label:'public IP'}
  ];
  VLB.forEach((v,i)=>{
    const x = startX + i*(colW+gap);
    nodes.push({id:'v'+i, x, y:302, w:colW, h:70, tone:'vlan', title:v.p+' · '+v.v, lines:[v.ip, v.d, 'routed · no NAT']});
    nodes.push({id:'ap'+i, x:x+16, y:408, w:colW-32, h:44, tone:'edge', title:'LiteBeam AC Gen2', lines:['AP']});
    nodes.push({id:'st'+i, x:x+16, y:510, w:colW-32, h:44, tone:'edge', title:'LiteBeam AC Gen2', lines:['Station']});
    nodes.push({id:'cl'+i, x:x+16, y:590, w:colW-32, h:46, tone:'edge', title: i===0?'Admin segment':'Client segment', lines:[v.e]});
    edges.push({from:'gl',to:'v'+i});
    edges.push({from:'v'+i,to:'ap'+i});
    edges.push({from:'ap'+i,to:'st'+i,label:'5 GHz P2P',wifi:true});
    edges.push({from:'st'+i,to:'cl'+i});
  });
  let svg = diagram({w:W,h:660,nodes,edges,caption:'Site B topology — GL-AX1800'});
  /* Site 2 is honestly two NATs, not one: the CPE stays routed because the
     property owner declines bridging. Say so rather than quietly claim one. */
  svg = svg.replace('</svg>',
   `<text x="2" y="654" font-family="var(--mono)" font-size="11.5" font-weight="700"
     fill="var(--warn)">2 NAT TOTAL · the CPE is the extra one, not the design</text>
    <text x="${W-2}" y="654" text-anchor="end" font-family="var(--mono)" font-size="11.5" font-weight="700"
     fill="var(--muted)">a router a client plugs in here is their own NAT #3</text></svg>`);
  return svg;
}

/* ---------- CGNAT ---------- */
function cgnatOn(){
  return diagram({w:460,h:400,caption:'behind CGNAT',nodes:[
    {id:'net',x:130,y:6,  w:200,h:44,tone:'edge',title:'Internet',lines:[]},
    {id:'cg', x:90, y:88, w:280,h:58,tone:'bad', title:'Carrier CGNAT gateway',lines:['shared 100.64.0.0/10']},
    {id:'rt', x:110,y:186,w:240,h:52,tone:'warn',title:'Your router',lines:['no public IP of its own']},
    {id:'cl', x:110,y:278,w:240,h:52,tone:'edge',title:'Clients / NVR / server',lines:['unreachable from outside']}
  ],edges:[
    {from:'net',to:'cg',tone:'bad',label:'inbound blocked'},
    {from:'cg',to:'rt'},{from:'rt',to:'cl'}
  ]});
}
function cgnatOff(){
  return diagram({w:460,h:400,caption:'with UnCGNAT',nodes:[
    {id:'net',x:130,y:6,  w:200,h:44,tone:'edge',title:'Internet',lines:[]},
    {id:'mdm',x:90, y:88, w:280,h:58,tone:'good',title:'ISP modem — bridge mode',lines:['public IP passed through']},
    {id:'rt', x:110,y:186,w:240,h:52,tone:'core',title:'pfSense / GL-AX1800',lines:['holds the public IP']},
    {id:'cl', x:110,y:278,w:240,h:52,tone:'edge',title:'NVR · VPN · game host',lines:['reachable · port forward OK']}
  ],edges:[
    {from:'net',to:'mdm',tone:'good',label:'inbound allowed'},
    {from:'mdm',to:'rt',tone:'good'},{from:'rt',to:'cl',tone:'good'}
  ]});
}

/* ---------- flat vs vlan ---------- */
function flat(){
  const W=520;
  const nodes=[
    {id:'r', x:W/2-130,y:6,  w:260,h:50,tone:'warn',title:'Router',lines:['192.168.1.1 · one /24']},
    {id:'s', x:W/2-140,y:96, w:280,h:50,tone:'bad', title:'Unmanaged switch',lines:['no VLAN · no STP']}
  ];
  const kids=['Piso Wi-Fi A','Piso Wi-Fi B','MediaCon','Admin PC'];
  const cw=112,gp=13,sx=(W-(cw*4+gp*3))/2;
  const edges=[{from:'r',to:'s'}];
  kids.forEach((k,i)=>{
    nodes.push({id:'k'+i,x:sx+i*(cw+gp),y:196,w:cw,h:48,tone:'bad',title:k,lines:['192.168.1.x']});
    edges.push({from:'s',to:'k'+i,tone:'bad'});
  });
  let svg = diagram({w:W,h:296,nodes,edges,caption:'flat network'});
  svg = svg.replace('</svg>',
    `<rect x="14" y="182" width="${W-28}" height="76" rx="12" fill="none"
      stroke="var(--bad)" stroke-width="1.4" stroke-dasharray="6 5" opacity=".85"/>
     <text x="${W/2}" y="278" text-anchor="middle" font-family="var(--mono)" font-size="10.5"
      font-weight="700" fill="var(--bad)">ONE BROADCAST DOMAIN — everyone hears everyone</text></svg>`);
  return svg;
}
function vlan(){
  const W=520;
  const nodes=[
    {id:'r', x:W/2-130,y:6,  w:260,h:50,tone:'core',title:'pfSense',lines:['inter-VLAN firewall']},
    {id:'s', x:W/2-140,y:96, w:280,h:50,tone:'good',title:'JetStream managed',lines:['802.1Q · STP']}
  ];
  const kids=[['Piso A','VLAN 10'],['Piso B','VLAN 20'],['MediaCon','VLAN 30'],['Admin','VLAN 40']];
  const cw=112,gp=13,sx=(W-(cw*4+gp*3))/2;
  const edges=[{from:'r',to:'s'}];
  kids.forEach((k,i)=>{
    nodes.push({id:'k'+i,x:sx+i*(cw+gp),y:196,w:cw,h:48,tone:'good',title:k[0],lines:[k[1]]});
    edges.push({from:'s',to:'k'+i,tone:'good'});
  });
  let svg = diagram({w:W,h:296,nodes,edges,caption:'segmented network'});
  let walls='';
  for(let i=0;i<3;i++){
    const x = sx + cw + gp/2 + i*(cw+gp);
    walls += `<line x1="${x}" y1="188" x2="${x}" y2="252" stroke="var(--good)" stroke-width="1.4" stroke-dasharray="4 4"/>`;
  }
  svg = svg.replace('</svg>', walls +
    `<text x="${W/2}" y="278" text-anchor="middle" font-family="var(--mono)" font-size="10.5"
      font-weight="700" fill="var(--good)">FOUR BROADCAST DOMAINS — walls between groups</text></svg>`);
  return svg;
}

/* ---------- flow paths ---------- */
function flowBad(){
  return diagram({w:520,h:376,caption:'flow without SQM',nodes:[
    {id:'c', x:140,y:6,  w:240,h:46,tone:'edge',title:'Clients',lines:['game + download mixed']},
    {id:'r', x:140,y:88, w:240,h:46,tone:'warn',title:'Router (no shaping)',lines:['forwards blindly']},
    {id:'m', x:110,y:170,w:300,h:62,tone:'bad', title:'ISP modem — dumb FIFO buffer',lines:['QUEUE FORMS HERE','300–1500 ms of stored packets']},
    {id:'i', x:140,y:268,w:240,h:46,tone:'edge',title:'Internet',lines:['']}
  ],edges:[
    {from:'c',to:'r'},{from:'r',to:'m',tone:'bad',label:'link saturated'},{from:'m',to:'i',tone:'bad',label:'+ huge delay'}
  ]});
}
function flowGood(){
  return diagram({w:520,h:376,caption:'flow with SQM',nodes:[
    {id:'c', x:140,y:6,  w:240,h:46,tone:'edge',title:'Clients',lines:['game + download mixed']},
    {id:'r', x:100,y:88, w:320,h:66,tone:'good',title:'pfSense — FQ-CoDel SQM',lines:['QUEUE FORMS HERE','per-flow queues · 5 ms target']},
    {id:'m', x:140,y:190,w:240,h:46,tone:'edge',title:'ISP modem',lines:['stays empty · never bottleneck']},
    {id:'i', x:140,y:268,w:240,h:46,tone:'edge',title:'Internet',lines:['']}
  ],edges:[
    {from:'c',to:'r'},{from:'r',to:'m',tone:'good',label:'shaped ~90% line rate'},{from:'m',to:'i',tone:'good',label:'low, stable delay'}
  ]});
}

/* ---------- typical setup ---------- */
function typical(){
  const W=1080;
  const nodes=[
    {id:'olt',x:W/2-130,y:6,  w:260,h:46,tone:'edge',title:'PLDT fiber / OLT',lines:[]},
    {id:'cg', x:W/2-150,y:84, w:300,h:62,tone:'bad', title:'PLDT modem — CGNAT',
     lines:['NAT #1 · WAN is shared 100.64.x.x','LAN gateway 192.168.1.1'],badge:'1'},
    {id:'r1', x:W/2-150,y:172,w:300,h:62,tone:'bad', title:'Consumer router (NAT)',
     lines:['NAT #2 · 192.168.0.1 — or 192.168.1.1','same subnet as the modem = conflict'],badge:'2'},
    {id:'sw', x:W/2-150,y:260,w:300,h:52,tone:'bad', title:'Unmanaged switch / hub',lines:['no VLAN · no STP']},
    {id:'ap', x:W/2-150,y:348,w:300,h:48,tone:'warn',title:'P2P Gen2 — AP',lines:['bridged, unshaped']},
    {id:'st', x:W/2-150,y:456,w:300,h:48,tone:'warn',title:'P2P Gen2 — Station',lines:['bridged, unshaped']},
    {id:'r2', x:W/2-150,y:538,w:300,h:56,tone:'bad', title:'Far-end router (NAT)',lines:['NAT #3 · 192.168.1.1 again'],badge:'3'},
    {id:'c1', x:W/2-330,y:630,w:280,h:56,tone:'bad', title:'Client router (NAT)',lines:['NAT #4 · another 192.168.1.1'],badge:'4'},
    {id:'c2', x:W/2+50, y:630,w:280,h:56,tone:'bad', title:'Piso Wi-Fi vendo (NAT)',lines:['NAT #4 · own DHCP'],badge:'4'}
  ];
  const edges=[
    {from:'olt',to:'cg'},{from:'cg',to:'r1',tone:'bad'},{from:'r1',to:'sw',tone:'bad'},
    {from:'sw',to:'ap',tone:'bad'},
    {from:'ap',to:'st',label:'5 GHz P2P',wifi:true},
    {from:'st',to:'r2',tone:'bad'},
    {from:'r2',to:'c1',tone:'bad'},{from:'r2',to:'c2',tone:'bad'}
  ];
  let svg = diagram({w:W,h:710,nodes,edges,caption:'typical setup'});
  svg = svg.replace('</svg>',
   `<text x="26" y="118" font-family="var(--mono)" font-size="11" font-weight="700" fill="var(--bad)">NO PUBLIC IP</text>
    <text x="26" y="204" font-family="var(--mono)" font-size="11" font-weight="700" fill="var(--bad)">NO FQ-CODEL</text>
    <text x="26" y="290" font-family="var(--mono)" font-size="11" font-weight="700" fill="var(--bad)">NO VLAN / NO STP</text>
    <text x="26" y="572" font-family="var(--mono)" font-size="11" font-weight="700" fill="var(--bad)">NO VISIBILITY</text>
    <text x="${W-26}" y="684" text-anchor="end" font-family="var(--mono)" font-size="11.5" font-weight="700"
     fill="var(--bad)">4 NAT LAYERS · 1 FLAT NETWORK · 0 QUEUE CONTROL</text></svg>`);
  return svg;
}

/* ---------- uplink / downlink illustration ---------- */
function pillars(){
  const W=760;
  return diagram({w:W,h:514,caption:'uplink and downlink on the same path',nodes:[
    {id:'net',x:W/2-150,y:6,  w:300,h:46,tone:'edge',title:'Internet',lines:[]},
    {id:'isp',x:W/2-150,y:86, w:300,h:52,tone:'isp', title:'ISP fiber · 600 Mbps',lines:['PLDT Plan 1899']},
    {id:'rtr',x:W/2-180,y:178,w:360,h:62,tone:'core',title:'pfSense / GL-AX1800',
     lines:['FQ-CoDel shapes BOTH directions','download queue + upload queue']},
    {id:'ap', x:W/2-150,y:284,w:300,h:46,tone:'edge',title:'LiteBeam AC Gen2',lines:['AP']},
    {id:'st', x:W/2-150,y:390,w:300,h:46,tone:'edge',title:'LiteBeam AC Gen2',lines:['Station']},
    {id:'cli',x:W/2-150,y:462,w:300,h:46,tone:'edge',title:'Clients',lines:['office · home · piso Wi-Fi']}
  ],edges:[
    {from:'net',to:'isp'},
    {from:'isp',to:'rtr',label:'down ▼   up ▲'},
    {from:'rtr',to:'ap',label:'shaped both ways'},
    {from:'ap',to:'st',label:'5 GHz P2P',wifi:true},
    {from:'st',to:'cli'}
  ]});
}


/* ---------- DUAL WAN: load balancing vs failover vs per-VLAN pinning ---------- */
function dualWanLB(){
  const W=520;
  return diagram({w:W,h:410,caption:'two ISPs load balanced',nodes:[
    {id:'a', x:24, y:6,  w:210,h:52,tone:'isp', title:'ISP A — PLDT',  lines:['public IP  A.A.A.A']},
    {id:'b', x:286,y:6,  w:210,h:52,tone:'isp', title:'ISP B — 2nd line',lines:['public IP  B.B.B.B']},
    {id:'lb',x:W/2-170,y:110,w:340,h:62,tone:'bad',title:'Router doing LOAD BALANCING',
     lines:['picks a WAN per connection','source IP changes mid-session']},
    {id:'c', x:W/2-170,y:214,w:340,h:46,tone:'edge',title:'One client · one browser',lines:[]},
    {id:'s1',x:24, y:308,w:210,h:56,tone:'bad',title:'Login sent from A.A.A.A',lines:['bank sees IP #1']},
    {id:'s2',x:286,y:308,w:210,h:56,tone:'bad',title:'Next click from B.B.B.B',lines:['bank sees IP #2 → logout']}
  ],edges:[
    {from:'a',to:'lb',tone:'bad'},{from:'b',to:'lb',tone:'bad'},
    {from:'lb',to:'c',tone:'bad'},
    {from:'c',to:'s1',tone:'bad'},{from:'c',to:'s2',tone:'bad'}
  ]});
}
function dualWanFail(){
  const W=520;
  return diagram({w:W,h:410,caption:'failover only',nodes:[
    {id:'a', x:24, y:6,  w:210,h:52,tone:'good',title:'ISP A — primary', lines:['public IP  A.A.A.A']},
    {id:'b', x:286,y:6,  w:210,h:52,tone:'edge',title:'ISP B — standby', lines:['idle until A dies']},
    {id:'r', x:W/2-170,y:110,w:340,h:62,tone:'good',title:'Router doing FAILOVER',
     lines:['one active WAN at a time','FQ-CoDel owns that one queue']},
    {id:'c', x:W/2-170,y:214,w:340,h:46,tone:'edge',title:'One client · one browser',lines:[]},
    {id:'s', x:W/2-170,y:300,w:340,h:64,tone:'good',title:'Every session from A.A.A.A',
     lines:['stable source IP','banking, games, logins all normal']}
  ],edges:[
    {from:'a',to:'r',tone:'good'},{from:'b',to:'r',dash:true,flow:false,label:'standby'},
    {from:'r',to:'c',tone:'good'},{from:'c',to:'s',tone:'good'}
  ]});
}
function dualWanPin(){
  const W=980;
  const nodes=[
    {id:'a', x:120,y:6,  w:280,h:52,tone:'isp', title:'ISP A',lines:['public IP  A.A.A.A']},
    {id:'b', x:580,y:6,  w:280,h:52,tone:'isp', title:'ISP B',lines:['public IP  B.B.B.B']},
    {id:'r', x:W/2-200,y:112,w:400,h:70,tone:'core',title:'Policy routing — pinned per VLAN',
     lines:['a client group always leaves the same WAN','no IP hopping inside a session','each WAN is the other’s backup']}
  ];
  const groups=[['VLAN 20','→ always ISP A'],['VLAN 30','→ always ISP A'],
                ['VLAN 40','→ always ISP B'],['VLAN 50','→ always ISP B']];
  const cw=196,gp=22,sx=(W-(cw*4+gp*3))/2;
  const edges=[{from:'a',to:'r'},{from:'b',to:'r'}];
  groups.forEach((g,i)=>{
    nodes.push({id:'g'+i,x:sx+i*(cw+gp),y:222,w:cw,h:58,tone:'good',title:g[0],lines:[g[1]]});
    edges.push({from:'r',to:'g'+i,tone:'good'});
  });
  let svg = diagram({w:W,h:300,nodes,edges,caption:'per-VLAN WAN pinning with mutual failover'});
  /* drawn by hand: the two WANs sit side by side, so the normal top-to-bottom
     edge router would route this link the long way round */
  svg = svg.replace('</svg>',
   `<path d="M410,32 L570,32" fill="none" stroke="var(--good)" stroke-width="1.6" stroke-dasharray="5 4"
     marker-start="url(#ahg)" marker-end="url(#ahg)"/>
    <text x="490" y="22" text-anchor="middle" font-family="var(--mono)" font-size="10.5" font-weight="700"
     fill="var(--good)">mutual failover</text>
    <text x="490" y="51" text-anchor="middle" font-family="var(--mono)" font-size="9.5"
     fill="var(--muted)">either way</text></svg>`);
  return svg;
}


/* ---------- what clients actually do to a site, with and without STP ---------- */
function loopBad(){
  const W=520;
  const nodes=[
    {id:'sw', x:W/2-160,y:6,  w:320,h:52,tone:'bad',title:'Unmanaged switch / hub',
     lines:['no STP · no VLAN · no DHCP guard']}
  ];
  const kids=[
    ['Client resets router','DHCP on · 192.168.1.1'],
    ['Modem added as a "router"','2nd DHCP server'],
    ['WAN cable moved to LAN','loop created']
  ];
  const cw=152,gp=14,sx=(W-(cw*3+gp*2))/2;
  const edges=[];
  kids.forEach((k,i)=>{
    nodes.push({id:'k'+i,x:sx+i*(cw+gp),y:130,w:cw,h:56,tone:'bad',title:k[0],lines:[k[1]]});
    edges.push({from:'sw',to:'k'+i,tone:'bad'});
  });
  nodes.push({id:'out',x:W/2-190,y:250,w:380,h:58,tone:'bad',
              title:'Broadcast storm floods every segment',
              lines:['wrong gateways handed out site-wide']});
  kids.forEach((k,i)=>edges.push({from:'k'+i,to:'out',tone:'bad',flow:false}));
  let svg = diagram({w:W,h:360,nodes,edges,caption:'site without loop protection'});
  return svg.replace('</svg>',
    `<text x="${W/2}" y="340" text-anchor="middle" font-family="var(--mono)" font-size="11.5"
      font-weight="700" fill="var(--bad)">WHOLE SITE DOWN — until someone drives out and finds the cable</text></svg>`);
}
function loopGood(){
  const W=520;
  const nodes=[
    {id:'sw', x:W/2-170,y:6,  w:340,h:58,tone:'good',title:'pfSense + JetStream / GL-AX1800',
     lines:['STP on every port · VLAN per group','DHCP served only by the router']}
  ];
  const kids=[
    ['Same reset router','port blocked'],
    ['Same rogue modem','DHCP stays in its VLAN'],
    ['Same miscabled loop','detected in under a second']
  ];
  const cw=152,gp=14,sx=(W-(cw*3+gp*2))/2;
  const edges=[];
  kids.forEach((k,i)=>{
    nodes.push({id:'k'+i,x:sx+i*(cw+gp),y:136,w:cw,h:56,tone:'good',title:k[0],lines:[k[1]]});
    edges.push({from:'sw',to:'k'+i,tone:'good'});
  });
  nodes.push({id:'out',x:W/2-190,y:256,w:380,h:58,tone:'good',
              title:'Damage stops at that one port',
              lines:['every other VLAN keeps working normally']});
  kids.forEach((k,i)=>edges.push({from:'k'+i,to:'out',tone:'good',flow:false}));
  let svg = diagram({w:W,h:360,nodes,edges,caption:'site with loop protection'});
  return svg.replace('</svg>',
    `<text x="${W/2}" y="340" text-anchor="middle" font-family="var(--mono)" font-size="11.5"
      font-weight="700" fill="var(--good)">ONE GROUP AFFECTED — fixed remotely, no site visit</text></svg>`);
}

const DIAGRAMS = {siteA,siteB,cgnatOn,cgnatOff,flat,vlan,flowBad,flowGood,typical,pillars,dualWanLB,dualWanFail,dualWanPin,loopBad,loopGood};
document.querySelectorAll('[data-diagram]').forEach(el=>{
  const fn = DIAGRAMS[el.dataset.diagram];
  if(fn) el.innerHTML = fn();
});

/* ============================================================
   2. DECK NAVIGATION
   ============================================================ */
const allSlides = [...document.querySelectorAll('.slide')];
const rail = document.getElementById('rail');
const counter = document.getElementById('counter');
const prog = document.getElementById('prog');
let slides = allSlides, dots = [], idx = 0;

/* Slides carry data-deck="full" or "budget"; no attribute means "in both decks". */
let deckMode = 'full';
function applyDeck(mode, jumpTo){
  deckMode = mode;
  allSlides.forEach(s=>{
    const d = s.dataset.deck;
    s.classList.toggle('off-deck', !!d && d !== mode);
    s.classList.remove('on');          // never leave a stale active slide behind
  });
  slides = allSlides.filter(s=>!s.classList.contains('off-deck'));

  rail.innerHTML = '';
  slides.forEach((s,i)=>{
    const b = document.createElement('button');
    b.dataset.t = (i+1).toString().padStart(2,'0') + ' · ' + (s.dataset.title||'');
    b.addEventListener('click',()=>go(i));
    rail.appendChild(b);
  });
  dots = [...rail.children];

  document.querySelectorAll('[data-deckbtn]').forEach(b=>{
    b.classList.toggle('on', b.dataset.deckbtn === mode);
  });
  document.body.dataset.deck = mode;
  try{ localStorage.setItem('nt-deck', mode); }catch(e){}
  go(jumpTo ?? 0);
}

function go(i){
  idx = Math.max(0, Math.min(slides.length-1, i));
  slides.forEach((s,k)=>s.classList.toggle('on', k===idx));
  dots.forEach((d,k)=>d.classList.toggle('on', k===idx));
  counter.innerHTML = '<b>'+String(idx+1).padStart(2,'0')+'</b> / '+slides.length;
  prog.style.width = ((idx)/(slides.length-1)*100)+'%';
  slides[idx].scrollTop = 0;
  if(location.hash !== '#'+(idx+1)) history.replaceState(null,'','#'+(idx+1));
}
document.getElementById('nextBtn').onclick = ()=>go(idx+1);
document.getElementById('prevBtn').onclick = ()=>go(idx-1);

addEventListener('keydown', e=>{
  if(e.target.matches('input,textarea')) return;
  const k = e.key;
  if(k==='ArrowRight'||k==='PageDown'||k===' ') {e.preventDefault(); go(idx+1);}
  else if(k==='ArrowLeft'||k==='PageUp'){e.preventDefault(); go(idx-1);}
  else if(k==='Home'){go(0);}
  else if(k==='End'){go(slides.length-1);}
  else if(k.toLowerCase()==='t'){toggleTheme();}
  else if(k.toLowerCase()==='n'){document.body.classList.toggle('notes');}
  else if(k.toLowerCase()==='f'){toggleFs();}
  else if(k.toLowerCase()==='l'){cycleFlow();}
  else if(k.toLowerCase()==='p'){e.preventDefault(); print();}
});

/* No swipe-to-change-slide: on a phone it fights pinch-zoom panning, so a
   zoomed-in read would jump slides. Use the arrows, the rail or the keys. */

function toggleFs(){
  if(!document.fullscreenElement) document.documentElement.requestFullscreen?.();
  else document.exitFullscreen?.();
}
document.getElementById('fsBtn')?.addEventListener('click', toggleFs);
document.getElementById('notesBtn')?.addEventListener('click', ()=>document.body.classList.toggle('notes'));

let startDeck = 'full';
try{ const d = localStorage.getItem('nt-deck'); if(d==='full'||d==='budget') startDeck = d; }catch(e){}
if(document.querySelector('[data-deckbtn]')){
  document.querySelectorAll('[data-deckbtn]').forEach(b=>
    b.addEventListener('click',()=>applyDeck(b.dataset.deckbtn)));
  applyDeck(startDeck, (parseInt(location.hash.slice(1))-1) || 0);
}else{
  applyDeck('full', (parseInt(location.hash.slice(1))-1) || 0);
}

/* deep links: /index.html#7 jumps to slide 7 even without a reload */
addEventListener('hashchange', ()=>{
  const n = parseInt(location.hash.slice(1));
  if(!isNaN(n) && n-1 !== idx) go(n-1);
});

/* ============================================================
   3. THEME
   ============================================================ */
const root = document.documentElement;
const themeIcon = document.getElementById('themeIcon');
const themeLabel = document.getElementById('themeLabel');
function applyTheme(t){
  root.dataset.theme = t;
  if(themeIcon)  themeIcon.src = t==='dark' ? 'assets/sun.png' : 'assets/moon.png';
  if(themeLabel) themeLabel.textContent = t==='dark' ? 'Light' : 'Dark';
  try{ localStorage.setItem('nt-theme', t); }catch(e){}
}
function toggleTheme(){ applyTheme(root.dataset.theme==='dark'?'light':'dark'); }
document.getElementById('themeBtn')?.addEventListener('click', toggleTheme);
let saved = null;
try{ saved = localStorage.getItem('nt-theme'); }catch(e){}
applyTheme(saved || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'));

/* ============================================================
   3b. TRAFFIC-FLOW ANIMATION MODE
   ============================================================ */
const FLOW_MODES = ['both','flow-dn','flow-up','flow-off'];
const FLOW_LABEL = {both:'Flow: both', 'flow-dn':'Flow: down', 'flow-up':'Flow: up', 'flow-off':'Flow: off'};
let flowIdx = 0;
function applyFlow(){
  const m = FLOW_MODES[flowIdx];
  document.body.classList.remove('flow-dn','flow-up','flow-off');
  if(m!=='both') document.body.classList.add(m);
  const lab = document.getElementById('flowLabel');
  if(lab) lab.textContent = FLOW_LABEL[m];
  try{ localStorage.setItem('nt-flow', m); }catch(e){}
}
function cycleFlow(){ flowIdx = (flowIdx+1) % FLOW_MODES.length; applyFlow(); }
document.getElementById('flowBtn')?.addEventListener('click', cycleFlow);
try{
  const sv = localStorage.getItem('nt-flow');
  if(sv && FLOW_MODES.includes(sv)) flowIdx = FLOW_MODES.indexOf(sv);
}catch(e){}
applyFlow();

/* ============================================================
   4. CONSTELLATION BACKGROUND
   ============================================================ */
(function(){
  const cv = document.getElementById('stars'), ctx = cv.getContext('2d');
  let W,H,dpr,stars=[],links=true;

  /* Theme colours were read with getComputedStyle on every frame, for every
     star. They only change when the theme does, so read them then. */
  let COL = {};
  function readColours(){
    const g = v => getComputedStyle(root).getPropertyValue(v).trim();
    const lightTheme = root.dataset.theme === 'light';
    COL = {
      base: g('--star') || '#cfd8ee',
      acc:  g('--accent') || '#FF7A18',
      link: lightTheme ? 'rgba(80,100,140,' : 'rgba(190,210,255,',
      alpha: lightTheme ? .38 : .72
    };
  }
  new MutationObserver(readColours).observe(root, {attributes:true, attributeFilter:['data-theme']});

  function resize(){
    /* A phone gains nothing from a 2× backing store for a few dim dots, and it
       pays for it on every frame. The link mesh is the expensive part, so a
       narrow screen does without it. */
    const narrow = innerWidth < 760;
    dpr = Math.min(devicePixelRatio||1, narrow ? 1 : 2);
    links = !narrow;
    W = cv.width = innerWidth*dpr; H = cv.height = innerHeight*dpr;
    cv.style.width = innerWidth+'px'; cv.style.height = innerHeight+'px';
    const n = Math.round(innerWidth*innerHeight/(narrow ? 22000 : 9000));
    stars = Array.from({length:Math.min(n, narrow ? 46 : 190)},()=>({
      x:Math.random()*W, y:Math.random()*H,
      r:(Math.random()*1.5+.35)*dpr,
      vx:(Math.random()-.5)*.09*dpr, vy:(Math.random()-.5)*.09*dpr,
      ph:Math.random()*Math.PI*2, sp:.6+Math.random()*1.4,
      hot:Math.random()<.16
    }));
    readColours();
  }
  resize();
  let rt; addEventListener('resize',()=>{ clearTimeout(rt); rt=setTimeout(resize,150); });

  if(matchMedia('(prefers-reduced-motion:reduce)').matches){ drawOnce(); return; }

  /* Links used to be one beginPath+stroke each — 400+ draw calls a frame.
     Three alpha buckets give the same fade for three strokes. */
  const BUCKETS = 3;
  function paintLinks(maxD){
    const paths = Array.from({length:BUCKETS},()=>new Path2D());
    for(let i=0;i<stars.length;i++){
      const a = stars[i];
      for(let j=i+1;j<stars.length;j++){
        const b=stars[j], dx=a.x-b.x, dy=a.y-b.y, d2=dx*dx+dy*dy;
        if(d2 >= maxD*maxD) continue;                 /* hypot() per pair, dropped */
        const t = 1 - Math.sqrt(d2)/maxD;
        const p = paths[Math.min(BUCKETS-1, (t*BUCKETS)|0)];
        p.moveTo(a.x,a.y); p.lineTo(b.x,b.y);
      }
    }
    ctx.lineWidth = .6*dpr;
    for(let k=0;k<BUCKETS;k++){
      ctx.strokeStyle = COL.link + (0.16*((k+.5)/BUCKETS)) + ')';
      ctx.stroke(paths[k]);
    }
  }

  function paintStars(t){
    const dots = new Path2D(), hot = new Path2D(), glow = new Path2D();
    let avg = 0;
    for(const a of stars){
      const tw = .45 + .55*Math.abs(Math.sin(a.ph + t*a.sp));
      avg += tw;
      const p = a.hot ? hot : dots, r = a.r*tw;
      p.moveTo(a.x+r, a.y);                 /* each disc needs its own subpath, */
      p.arc(a.x,a.y,r,0,6.2832);            /* or fill() joins it to the last one */
      if(a.hot){ const gr = a.r*4.5; glow.moveTo(a.x+gr, a.y); glow.arc(a.x,a.y,gr,0,6.2832); }
    }
    avg = stars.length ? avg/stars.length : 1;
    ctx.globalAlpha = COL.alpha * avg;
    ctx.fillStyle = COL.base; ctx.fill(dots);
    ctx.fillStyle = COL.acc;  ctx.fill(hot);
    ctx.globalAlpha = .16 * avg;
    ctx.fill(glow);
    ctx.globalAlpha = 1;
  }

  function drawOnce(){ ctx.clearRect(0,0,W,H); if(links) paintLinks(128*dpr); paintStars(0); }

  let t=0;
  (function loop(){
    requestAnimationFrame(loop);
    if(document.hidden) return;              /* a background tab animates nothing */
    t+=.016;
    ctx.clearRect(0,0,W,H);
    for(const a of stars){
      a.x+=a.vx; a.y+=a.vy;
      if(a.x<0)a.x=W; if(a.x>W)a.x=0; if(a.y<0)a.y=H; if(a.y>H)a.y=0;
    }
    if(links) paintLinks(128*dpr);
    paintStars(t);
  })();
})();

/* ============================================================
   5. FQ-CoDel vs FIFO SIMULATOR
   ============================================================ */
(function(){
  if(!document.getElementById('simFifo') || !document.getElementById('simFq')) return;
  const SERVICE_HZ = 46;        // packets the WAN link can drain per second
  const BULK_BASE  = 62;        // normal bulk load (slightly oversubscribed)
  const BULK_HEAVY = 200;       // "add heavy load" button
  let   BULK_HZ    = BULK_BASE;
  const GAME_HZ    = 9;         // interactive flow
  const FIFO_CAP   = 60;        // oversized dumb buffer -> ~1.3 s of bufferbloat
  const CODEL_TGT  = 18;        // CoDel keeps the bulk queue this short
  const GAME_CAP   = 6;

  function Lane(canvasId, mode, out){
    const cv = document.getElementById(canvasId), ctx = cv.getContext('2d');
    return {
      cv, ctx, mode, out,
      q: [], qb: [], qg: [],        // fifo queue / bulk queue / game queue
      moving: [], drops: [],
      clock:0,                      // simulation clock (immune to tab throttling)
      accB:0, accG:0, accS:0,
      latEma: 0, jit: 0, lastLat: null,
      resize(){
        const dpr = Math.min(devicePixelRatio||1,2);
        this.w = cv.clientWidth; this.h = cv.clientHeight;
        cv.width = this.w*dpr; cv.height = this.h*dpr;
        ctx.setTransform(dpr,0,0,dpr,0,0);
      }
    };
  }

  const fifo = Lane('simFifo','fifo',{l:'fifoLat',q:'fifoQ',j:'fifoJit'});
  const fq   = Lane('simFq','fq',    {l:'fqLat', q:'fqQ', j:'fqJit'});
  const lanes=[fifo,fq];
  function sizeAll(){ lanes.forEach(L=>L.resize()); }
  sizeAll(); addEventListener('resize',sizeAll);

  let running = true, last = performance.now();

  function css(v){ return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }

  function spawn(L, flow){
    L.moving.push({flow, t:0, y: flow==='bulk' ? 0.30 : 0.72, x:0, state:'in'});
  }

  function enqueue(L, pkt){
    pkt.t = L.clock;                       // sojourn starts when it hits the queue
    if(L.mode==='fifo'){
      if(L.q.length >= FIFO_CAP){ L.drops.push({x:.44,y:pkt.y,t:L.clock}); return; }
      L.q.push(pkt);
    }else{
      const q = pkt.flow==='bulk' ? L.qb : L.qg;
      // CoDel: drop from the bulk queue once the sojourn target is exceeded
      if(pkt.flow==='bulk' && q.length > CODEL_TGT){ L.drops.push({x:.44,y:pkt.y,t:L.clock}); return; }
      if(pkt.flow==='game' && q.length > GAME_CAP){ L.drops.push({x:.44,y:pkt.y,t:L.clock}); return; }
      q.push(pkt);
    }
  }

  function dequeue(L){
    let pkt=null;
    if(L.mode==='fifo'){
      pkt = L.q.shift();
    }else{
      // fq_codel: sparse (interactive) flow gets priority, bulk fills the rest
      if(L.qg.length) pkt = L.qg.shift();
      else if(L.qb.length) pkt = L.qb.shift();
    }
    if(!pkt) return;
    if(pkt.flow==='game'){
      // measured sojourn of this packet -> feeds the jitter figure
      const ms = L.clock - pkt.t;
      if(L.lastLat!==null) L.jit = L.jit*0.9 + Math.abs(ms - L.lastLat)*0.1;
      L.lastLat = ms;
    }
    pkt.state='out'; pkt.x=0.50;
    L.moving.push(pkt);
  }

  function step(L, dt){
    L.clock += dt;
    L.accB += dt*BULK_HZ/1000; L.accG += dt*GAME_HZ/1000; L.accS += dt*SERVICE_HZ/1000;
    while(L.accB>=1){ L.accB--; spawn(L,'bulk'); }
    while(L.accG>=1){ L.accG--; spawn(L,'game'); }
    while(L.accS>=1){ L.accS--; dequeue(L); }

    // queuing delay an interactive packet would see if it arrived right now:
    // FIFO -> it waits behind the whole buffer.  FQ-CoDel -> only behind its own flow.
    const ahead = L.mode==='fifo' ? L.q.length : L.qg.length + 1;
    const delay = ahead / SERVICE_HZ * 1000;
    L.latEma = L.latEma ? L.latEma*0.92 + delay*0.08 : delay;

    const speedIn = dt/1000*0.55, speedOut = dt/1000*0.75;
    for(let i=L.moving.length-1;i>=0;i--){
      const p=L.moving[i];
      if(p.state==='in'){
        p.x += speedIn;
        if(p.x>=0.42){ L.moving.splice(i,1); enqueue(L,p); }
      }else{
        p.x += speedOut;
        if(p.x>1.05) L.moving.splice(i,1);
      }
    }
    L.drops = L.drops.filter(d=> L.clock-d.t < 550);
  }

  function draw(L){
    const {ctx,w,h} = L; ctx.clearRect(0,0,w,h);
    const acc = css('--accent'), acc2 = css('--accent-2'), bad = css('--bad'),
          dim = css('--dim'), stroke = css('--stroke-strong'), muted = css('--muted');
    const qx = w*0.44, qw = w*0.10;

    // rails
    ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.setLineDash([4,5]);
    [0.30,0.72].forEach(f=>{ ctx.beginPath(); ctx.moveTo(w*0.03,h*f); ctx.lineTo(qx,h*f); ctx.stroke(); });
    ctx.beginPath(); ctx.moveTo(qx+qw,h*0.51); ctx.lineTo(w*0.98,h*0.51); ctx.stroke();
    ctx.setLineDash([]);

    // labels
    ctx.font = '600 9.5px ui-monospace,monospace'; ctx.textAlign='left';
    ctx.fillStyle = acc2; ctx.fillText('BULK DOWNLOAD', w*0.03, h*0.30-9);
    ctx.fillStyle = acc;  ctx.fillText('GAME / VOICE',  w*0.03, h*0.72-9);
    ctx.fillStyle = dim;  ctx.textAlign='right'; ctx.fillText('WAN →', w*0.98, h*0.51-9);

    // buffer box
    const qlen = L.mode==='fifo' ? L.q.length : (L.qb.length + L.qg.length);
    const cap  = L.mode==='fifo' ? FIFO_CAP : CODEL_TGT+GAME_CAP;
    const fill = Math.min(1, qlen/cap);
    ctx.strokeStyle = L.mode==='fifo' ? bad : css('--good'); ctx.lineWidth=1.4;
    ctx.beginPath(); ctx.roundRect(qx, h*0.12, qw, h*0.78, 7); ctx.stroke();
    ctx.fillStyle = (L.mode==='fifo'?bad:css('--good')) + '';
    ctx.globalAlpha = .18;
    const fh = (h*0.78-4)*fill;
    ctx.beginPath(); ctx.roundRect(qx+2, h*0.90-2-fh, qw-4, fh, 5); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.textAlign='center'; ctx.font='600 9px ui-monospace,monospace'; ctx.fillStyle=muted;
    ctx.fillText(L.mode==='fifo'?'FIFO BUFFER':'FQ-CODEL', qx+qw/2, h*0.12-7);

    // queued packets stacked in the box
    const rows = Math.min(qlen, 34);
    for(let i=0;i<rows;i++){
      const src = L.mode==='fifo' ? L.q[i] : (i<L.qg.length ? L.qg[i] : L.qb[i-L.qg.length]);
      if(!src) break;
      ctx.fillStyle = src.flow==='game' ? acc : acc2;
      const yy = h*0.885 - i*(h*0.75/34) - 4;
      ctx.fillRect(qx+3, yy, qw-6, h*0.75/34 - 2.5);
    }

    // moving packets
    L.moving.forEach(p=>{
      ctx.fillStyle = p.flow==='game' ? acc : acc2;
      const px = p.state==='in' ? w*0.03 + p.x*(qx-w*0.03)/0.42 : qx+qw + (p.x-0.50)*(w*0.98-qx-qw)/0.55;
      const py = p.state==='in' ? h*p.y : h*0.51;
      ctx.beginPath(); ctx.roundRect(px-4, py-3.2, 8.5, 6.4, 2); ctx.fill();
    });

    // drops
    L.drops.forEach(d=>{
      const a = 1-(L.clock-d.t)/550;
      ctx.globalAlpha = a; ctx.strokeStyle = bad; ctx.lineWidth=1.6;
      const px = w*d.x, py = h*d.y, s=4+6*(1-a);
      ctx.beginPath(); ctx.moveTo(px-s,py-s); ctx.lineTo(px+s,py+s);
      ctx.moveTo(px+s,py-s); ctx.lineTo(px-s,py+s); ctx.stroke();
      ctx.globalAlpha = 1;
    });
  }

  function readout(L){
    const ms = Math.round(L.latEma);
    document.getElementById(L.out.l).textContent = (ms?ms:'—') + ' ms';
    document.getElementById(L.out.q).textContent =
      L.mode==='fifo' ? L.q.length : (L.qb.length + L.qg.length);
    document.getElementById(L.out.j).textContent = (L.jit?Math.round(L.jit):'—') + ' ms';
  }

  let acc = 0;
  /* Both lanes used to redraw every frame for the whole session, even with the
     simulator thirty slides away. Nothing to show = nothing to do. */
  const simSlide = document.getElementById('simToggle')?.closest('.slide');
  const visible = () => !document.hidden && simSlide && simSlide.classList.contains('on');
  function frame(now){
    requestAnimationFrame(frame);
    const dt = Math.min(60, now-last); last = now;
    if(!visible()) return;
    if(running){ lanes.forEach(L=>step(L, dt)); }
    lanes.forEach(L=>draw(L));
    acc += dt;
    if(acc>140){ acc=0; lanes.forEach(readout); }
  }
  requestAnimationFrame(frame);

  document.getElementById('simToggle').onclick = ()=>{
    running = !running;
    document.getElementById('simToggleLabel').textContent = running ? 'Pause' : 'Resume';
  };
  document.getElementById('simBurst').onclick = ()=>{
    BULK_HZ = BULK_HZ > BULK_BASE ? BULK_BASE : BULK_HEAVY;
    document.getElementById('simBurst').lastChild.textContent =
      BULK_HZ > BULK_BASE ? 'Normal load' : 'Add heavy load';
  };
})();

/* ============================================================
   7. RACK BUILD — a stack assembling itself, one device at a time
   Driven by a spec, so the same engine runs several animations:
   the wireless P2P build for each tier, and the indoor build that
   re-labels itself for a home, an office or a business.
   ============================================================ */
const RK = {
  wan:'#4EA8FF', v10:'#A78BFA', v20:'#34D399', v30:'#FBBF24',
  v40:'#F472B6', pwr:'#FF7A18'
};

/* ---------------------------------------------------------------- specs */
function specP2P(core){
  const isFull = core === 'pfsense';
  /* The GL-AX artwork is two antennas above a body. A cable aimed at the top
     of its box lands in the transparent gap between them, so the WAN run
     stops on the body instead. */
  const coreY   = isFull ? 178 : 168;
  const coreH   = isFull ? 66  : 156;
  const bodyTop = isFull ? coreY : coreY + 90;
  const coreMid = isFull ? coreY + coreH/2 : coreY + 118;

  const D = [
    ['ont','ont', 120, 26, 190, 100, 'PLDT modem', isFull ? 'UnCGNAT · bridge' : 'UnCGNAT · routed'],
    isFull ? ['core','pfsense', 120, coreY, 190, coreH, 'pfSense','192.168.2.1 · SQM']
           : ['core','router',  120, coreY, 170, coreH, 'GL-AX1800','192.168.8.1 · SQM'],
    ['poe1','poe-injector', 420, 157, 74, 90, 'PoE',''],
    ['poe2','poe-injector', 420, 277, 74, 90, 'PoE',''],
    ['poe3','poe-injector', 420, 397, 74, 90, 'PoE',''],
    ['lb1','litebeam', 904, 130, 104, 143, '','',
      ['VLAN 110','192.168.110.100–.254', RK.v10]],
    ['lb2','litebeam', 904, 250, 104, 143, '','',
      ['VLAN 20','192.168.20.100–.254', RK.v20]],
    ['lb3','litebeam', 904, 370, 104, 143, '','',
      ['VLAN 30','192.168.30.100–.254', RK.v30]],
    ['ups1','ups', 120, 640, 78, 118, 'UPS','']
  ];

  const outY = isFull ? 300 : coreMid;          // where VLAN runs leave the core
  const W = [
    ['w-ont-core','v',[215,126,215,bodyTop], RK.wan],
    ['w-c-poe1','s',[isFull?310:290, outY-14, 420,202,344], RK.v10],
    ['w-poe1-lb','v',[494,202,904,202], RK.v10],
    ['w-c-poe2','s',[isFull?310:290, outY,    420,322,362], RK.v20],
    ['w-poe2-lb','v',[494,322,904,322], RK.v20],
    ['w-c-poe3','s',[isFull?310:290, outY+14, 420,442,380], RK.v30],
    ['w-poe3-lb','v',[494,442,904,442], RK.v30],
    /* one power spine up the left edge, so both UPS visibly feed the stack */
    /* one bus up the left edge with a stub into every powered box */
    ['w-ups1','raw', 'M159,640 L159,606 L100,606'
       + (isFull ? ' L100,516 L120,516 M100,516 L100,335 L120,335 M100,335' : ' L100,507 L120,507 M100,507')
       + ' L100,'+Math.round(coreMid)+' L120,'+Math.round(coreMid)
       + ' M100,'+Math.round(coreMid)+' L100,76 L120,76', RK.pwr]
  ];

  const T = [
    [699,192, RK.v10,'VLAN 110'], [699,312, RK.v20,'VLAN 20'],
    [699,432, RK.v30,'VLAN 30'],  [104,628, RK.pwr,'UPS bus']
  ];
  const TAGOF = {'w-c-poe1':'VLAN 110','w-c-poe2':'VLAN 20','w-c-poe3':'VLAN 30'};

  if(isFull){
    D.push(['js','switch-managed', 120, 300, 190, 70, 'JetStream','T1500G-10PS · VLANs']);
    D.push(['usw','switch-unmanaged', 120, 470, 190, 92, 'Unmanaged switch','edge fan-out']);
    D.push(['poe4','poe-injector', 420, 560, 74, 90, 'PoE','']);
    D.push(['lb4','litebeam', 560, 533, 104, 143, '','',
      ['VLAN 40','192.168.40.100–.254', RK.v40]]);
    D.push(['ups2','ups', 218, 640, 78, 118, 'UPS','']);
    W.push(['w-core-js','v',[215,244,215,300], RK.wan]);
    W.push(['w-js-usw','v',[215,370,215,470], RK.v40]);
    W.push(['w-usw-poe4','s',[310,562,420,605,362], RK.v40]);
    W.push(['w-poe4-lb4','v',[494,605,560,605], RK.v40]);
    W.push(['w-ups2','raw','M257,640 L257,606 L100,606', RK.pwr]);
    T.push([228,428, RK.v40,'VLAN 40']);
    TAGOF['w-js-usw'] = 'VLAN 40';
  }else{
    D.push(['pc','pc-desktop', 120, 452, 190, 110, 'Admin PC','VLAN 1 · 192.168.8.x']);
    W.push(['w-core-pc','v',[215,coreY+coreH,215,452], RK.wan]);
  }

  return {
    W:1240, H:800, mast:{x:690,y:88,w:520,h:548},
    dev:D, wire:W, tag:T, tagof:TAGOF,
    busy: isFull ? [318,292,'Configuring VLANs'] : [300,236,'Configuring VLANs'],
    steps: (S, a, api) => {
      const {show, wireOn, flowOn, glow, tagOn, busyOn, busyOff, finishGlow} = api;
      a(200,  ()=> show('ont'));
      a(1000, ()=> wireOn('w-ont-core'));
      a(1700, ()=> show('core'));
      a(2300, ()=> { glow('ont','core'); flowOn('w-ont-core'); });
      let t = 2900;
      if(isFull){
        a(t, ()=> wireOn('w-core-js')); t += 700;
        a(t, ()=> show('js'));          t += 500;
        a(t, ()=> busyOn());            t += 2000;
        a(t, ()=> { busyOff(); glow('js'); flowOn('w-core-js'); }); t += 600;
      }else{
        a(t, ()=> busyOn());  t += 2000;
        a(t, ()=> busyOff()); t += 400;
      }
      a(t, ()=> wireOn('w-c-poe1','w-c-poe2','w-c-poe3'));   t += 800;
      a(t, ()=> show('poe1','poe2','poe3'));                 t += 600;
      a(t, ()=> wireOn('w-poe1-lb','w-poe2-lb','w-poe3-lb'));t += 600;
      a(t, ()=> show('mast'));                               t += 500;
      a(t, ()=> show('lb1','lb2','lb3'));                    t += 700;
      a(t, ()=> { glow('poe1','poe2','poe3','lb1','lb2','lb3','mast');
                  flowOn('w-c-poe1','w-c-poe2','w-c-poe3',
                         'w-poe1-lb','w-poe2-lb','w-poe3-lb'); }); t += 900;
      if(isFull){
        a(t, ()=> wireOn('w-js-usw'));  t += 700;
        a(t, ()=> show('usw'));         t += 500;
        a(t, ()=> { glow('usw'); flowOn('w-js-usw'); }); t += 600;
        a(t, ()=> wireOn('w-usw-poe4'));t += 600;
        a(t, ()=> show('poe4'));        t += 500;
        a(t, ()=> wireOn('w-poe4-lb4'));t += 600;
        a(t, ()=> show('lb4'));         t += 600;
        a(t, ()=> { glow('poe4','lb4'); flowOn('w-usw-poe4','w-poe4-lb4'); }); t += 800;
        a(t, ()=> { show('ups1','ups2'); wireOn('w-ups1','w-ups2'); tagOn('UPS bus'); }); t += 1100;
      }else{
        a(t, ()=> wireOn('w-core-pc')); t += 700;
        a(t, ()=> show('pc'));          t += 500;
        a(t, ()=> { glow('pc'); flowOn('w-core-pc'); }); t += 700;
        a(t, ()=> { show('ups1'); wireOn('w-ups1'); tagOn('UPS bus'); }); t += 1100;
      }
      a(t, ()=> finishGlow());
      return t + 1200;
    }
  };
}

/* four VLANs indoors; only the endpoints and the words change per scenario.
   via  - a device the port has to pass through (a PoE injector)
   wifi - this port is an access point, so it radiates to real clients */
const SCENARIOS = {
  home: {
    blurb: 'One fibre line, four separate networks in the house. The people renting a room never touch your machines, and guests never touch either.',
    rows: [
      {art:'pc-desktop', title:'Your own PC', addr:'VLAN 10 · 192.168.10.x', col:RK.v10,
       why:'Admin only. Reaches the router console; nothing else reaches it.'},
      {art:'router', title:'Family Wi-Fi', addr:'VLAN 20 · 192.168.20.x', col:RK.v20,
       why:'Phones, TVs, consoles. Where FQ-CoDel earns its keep at 8 pm.',
       wifi:['phone','laptop']},
      {art:'router-small', title:'Guest Wi-Fi', addr:'VLAN 30 · 192.168.30.x', col:RK.v30,
       why:'Visitors get internet and nothing else. No shared folders, no printers.',
       wifi:['phone']},
      {art:'router-small', title:'House for rent', addr:'VLAN 40 · 192.168.40.x', col:RK.v40,
       why:'A tenant is a stranger on your network. Their own /24, their own share.',
       wifi:['laptop','phone']}
    ]
  },
  office: {
    blurb: 'The CCTV recorder and the staff laptops have no business seeing each other. Four VLANs make that the default rather than something you have to remember.',
    rows: [
      {art:'pc-desktop', title:'Admin workstation', addr:'VLAN 10 · 192.168.10.x', col:RK.v10,
       why:'Yours. Router, switch and NVR consoles live here and only here.'},
      {art:'laptop', title:'Office 1 · staff', addr:'VLAN 20 · 192.168.20.x', col:RK.v20,
       why:'Work machines and the shared drive. One infected laptop stays in this /24.'},
      {art:'router', title:'Office Wi-Fi', addr:'VLAN 30 · 192.168.30.x', col:RK.v30,
       why:'Phones and visitors, kept away from the machines holding your files.',
       wifi:['phone','laptop']},
      {art:'cctv', title:'CCTV / NVR', addr:'VLAN 40 · 192.168.40.x', col:RK.v40,
       why:'Cameras are the least patched things you own. Isolate them, then port-forward the NVR through UnCGNAT.'}
    ]
  },
  business: {
    blurb: 'Multiple floors or a second building. VLAN 40 leaves the wall and crosses to the annex over a point-to-point link, still tagged, still shaped.',
    rows: [
      {art:'laptop', title:'Meeting rooms / other floor', addr:'VLAN 10 · 192.168.10.x', col:RK.v10,
       why:'Presentation gear and hot desks. Reset it any time without touching the rest.'},
      {art:'router', title:'Worker Wi-Fi', addr:'VLAN 20 · 192.168.20.x', col:RK.v20,
       why:'Comms and handhelds. Capped so a big download never starves the tills.',
       wifi:['phone','phone']},
      {art:'cctv', title:'Records + CCTV', addr:'VLAN 30 · 192.168.30.x', col:RK.v30,
       why:'Documents and cameras behind their own rules. Staff Wi-Fi cannot reach it.'},
      {art:'litebeam', title:'PoE → LiteBeam to the annex', addr:'VLAN 40 · 192.168.40.x', col:RK.v40,
       why:'The same VLAN tag rides the wireless hop, so the far building is a floor of this network.',
       via:'poe-injector'}
    ]
  }
};

function specIndoor(core, scen){
  const S = SCENARIOS[scen];
  const isFull = core === 'pfsense';
  const coreY   = isFull ? 180 : 168;
  const coreH   = isFull ? 66  : 156;
  const bodyTop = isFull ? coreY : coreY + 90;
  const coreMid = isFull ? coreY + coreH/2 : coreY + 118;
  const coreR   = isFull ? 300 : 288;

  const D = [
    ['ont','ont', 110, 26, 190, 100, 'PLDT modem', isFull ? 'UnCGNAT · bridge' : 'UnCGNAT · routed'],
    isFull ? ['core','pfsense', 110, coreY, 190, coreH, 'pfSense','192.168.2.1 · SQM']
           : ['core','router',  118, coreY, 170, coreH, 'GL-AX1800','192.168.8.1 · SQM'],
    /* the UPS sits just under the box it protects, not stranded at the
       bottom of the canvas */
    ['ups1','ups', 126, Math.round(coreY+coreH+78), 78, 118, 'UPS','']
  ];
  /* +78 clears the core's caption and its address line, which sit at +15 and +28 */
  const upsY = Math.round(coreY + coreH + 78);
  const Wr = [
    ['w-ont-core','v',[205,126,205,bodyTop], RK.wan],
    ['w-ups1','raw','M165,'+upsY+' L165,'+(upsY-20)+' L92,'+(upsY-20)
       +' L92,'+Math.round(coreMid)+' L'+(isFull?110:118)+','+Math.round(coreMid)
       +' M92,'+Math.round(coreMid)+' L92,76 L110,76', RK.pwr]
  ];
  const T = [[96, upsY-8, RK.pwr,'UPS bus']];
  const TAGOF = {};
  const y0 = 60, dy = 150;

  S.rows.forEach((r,i)=>{
    const y = y0 + i*dy, cy = y + 59;
    /* each VLAN leaves the core at its own height and turns on its own
       column, so four parallel runs never share a segment */
    const outY = coreMid + (i - 1.5) * 15;
    const busX = 336 + i*18;
    if(r.via){
      D.push(['v'+i, r.via, 396, cy-45, 62, 76, '', '']);
      Wr.push(['w-e'+i, 's', [coreR, outY, 396, cy, busX], r.col]);
      Wr.push(['w-x'+i, 'v', [458, cy, 500, cy], r.col]);
      D.push(['e'+i, r.art, 500, y, 120, 118, '', '',
              [r.title, r.addr, r.col], r.why]);
    }else{
      Wr.push(['w-e'+i, 's', [coreR, outY, 500, cy, busX], r.col]);
      D.push(['e'+i, r.art, 500, y, 120, 118, '', '',
              [r.title, r.addr, r.col], r.why]);
    }
    if(r.wifi){
      D.push(['ap'+i, null, 0,0,0,0, '','', null, null,
              {wifi:[858, cy], clients:r.wifi, cy:cy, col:r.col}]);
    }
    TAGOF['w-e'+i] = r.addr.split(' · ')[0];
    T.push([busX+6, y+40, r.col, r.addr.split(' · ')[0]]);
  });

  return {
    W:1240, H:770, dev:D, wire:Wr, tag:T, tagof:TAGOF,
    busy: isFull ? [300,198,'Configuring VLANs'] : [300,236,'Configuring VLANs'],
    blurb: S.blurb,
    steps: (Sq, a, api) => {
      const {show, wireOn, flowOn, glow, tagOn, busyOn, busyOff, finishGlow} = api;
      a(200,  ()=> show('ont'));
      a(1000, ()=> wireOn('w-ont-core'));
      a(1700, ()=> show('core'));
      a(2300, ()=> { glow('ont','core'); flowOn('w-ont-core'); });
      a(2900, ()=> busyOn());
      let t = 4900;
      a(t, ()=> busyOff()); t += 400;
      S.rows.forEach((r,i)=>{
        a(t, ()=> wireOn('w-e'+i)); t += 560;
        if(r.via){
          a(t, ()=> show('v'+i));                       t += 420;
          a(t, ()=> wireOn('w-x'+i));                   t += 420;
        }
        a(t, ()=> show('e'+i));                         t += 480;
        a(t, ()=> { glow('e'+i); if(r.via) glow('v'+i);
                    flowOn('w-e'+i); if(r.via) flowOn('w-x'+i); }); t += 420;
        if(r.wifi){ a(t, ()=> show('ap'+i)); t += 460; }
      });
      a(t, ()=> { show('ups1'); wireOn('w-ups1'); tagOn('UPS bus'); }); t += 1100;
      a(t, ()=> finishGlow());
      return t + 1200;
    }
  };
}

/* ---------------------------------------------------------------- engine */
function makeRack(host, spec){
  const A = p => assetURL('assets/flat/' + p + '.png');
  const seg = (k, v) => {
    if(k === 'raw') return v;                    // explicit path, for the power spine
    if(k === 'v'){
      const [x1,y1,x2,y2] = v;
      return (Math.abs(x1-x2) < 1 || Math.abs(y1-y2) < 1)
        ? `M${x1},${y1} L${x2},${y2}`
        : `M${x1},${y1} L${x1},${(y1+y2)/2} L${x2},${(y1+y2)/2} L${x2},${y2}`;
    }
    const [x1,y1,x2,y2,mx] = v;
    return `M${x1},${y1} L${mx},${y1} L${mx},${y2} L${x2},${y2}`;
  };

  /* a Wi-Fi fan opening to the right, plus the clients it serves */
  function apGroup(cfg){
    const [x, y] = cfg.wifi;
    let s = '';
    [13,21,29].forEach(r=>{
      s += `<path d="M${(x+0.25*r).toFixed(1)},${(y-0.8*r).toFixed(1)}
                     Q${(x+1.2*r).toFixed(1)},${y} ${(x+0.25*r).toFixed(1)},${(y+0.8*r).toFixed(1)}"
              fill="none" stroke="${cfg.col}" stroke-width="2.1" stroke-linecap="round"/>`;
    });
    let cx = x + 52;
    cfg.clients.forEach(c=>{
      const w = c === 'phone' ? 42 : 96, h = c === 'phone' ? 76 : 78;
      s += `<image href="${A(c)}" x="${cx}" y="${y-h/2}" width="${w}" height="${h}"
              preserveAspectRatio="xMidYMid meet"/>`;
      cx += w + 12;
    });
    return `<g class="wifi tx">${s}</g>`;
  }

  let svg = `<svg viewBox="0 0 ${spec.W} ${spec.H}" role="img"
      aria-label="Network stack assembling itself: each device is wired, powered and brought online before the next one joins">`;

  if(spec.mast){
    svg += `<image class="rk-mast rk-dev" data-id="mast" href="${A('mast')}"
              x="${spec.mast.x}" y="${spec.mast.y}" width="${spec.mast.w}"
              height="${spec.mast.h}" preserveAspectRatio="xMidYMax meet"/>`;
  }

  spec.wire.forEach(([id,kind,v,col])=>{
    const d = seg(kind, v);
    svg += `<path class="rk-wire" data-id="${id}" d="${d}" fill="none" stroke="${col}"
              stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" opacity=".38"/>`
         + `<path class="rk-flow" data-id="${id}" d="${d}" fill="none" stroke="${col}"
              stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>`;
  });

  spec.dev.forEach(([id,art,x,y,w,h,cap,sub,side,why,ap])=>{
    svg += `<g class="rk-dev" data-id="${id}">`;
    if(ap){ svg += apGroup(ap); }
    if(art){
      svg += `<image href="${A(art)}" x="${x}" y="${y}" width="${w}" height="${h}"
                preserveAspectRatio="xMidYMid meet"/>`;
    }
    if(cap){
      svg += `<text x="${x+w/2}" y="${y+h+15}" text-anchor="middle" font-family="var(--sans)"
               font-size="11.5" font-weight="700" fill="var(--text)">${esc(cap)}</text>`;
      if(sub) svg += `<text x="${x+w/2}" y="${y+h+28}" text-anchor="middle"
               font-family="var(--mono)" font-size="9.6" fill="var(--muted)">${esc(sub)}</text>`;
    }
    if(side){
      const cy = y + h/2;
      svg += `<text x="${x+w+12}" y="${cy-(why?10:3)}" text-anchor="start" font-family="var(--sans)"
               font-size="11.5" font-weight="700" fill="${side[2]}">${esc(side[0])}</text>`
           + `<text x="${x+w+12}" y="${cy+(why?4:11)}" text-anchor="start" font-family="var(--mono)"
               font-size="9.6" fill="var(--muted)">${esc(side[1])}</text>`;
      if(why){
        const words = why.split(' ');
        let line = '', lines = [];
        words.forEach(wd=>{
          if((line + ' ' + wd).trim().length > 38){ lines.push(line.trim()); line = wd; }
          else line += ' ' + wd;
        });
        if(line.trim()) lines.push(line.trim());
        lines.slice(0,3).forEach((ln,k)=>{
          svg += `<text x="${x+w+12}" y="${cy+20+k*12}" text-anchor="start"
                   font-family="var(--sans)" font-size="10.2" fill="var(--dim)">${esc(ln)}</text>`;
        });
      }
    }
    svg += `</g>`;
  });

  spec.tag.forEach(([x,y,col,txt])=>{
    svg += `<text class="rk-tag" data-id="tag-${txt}" x="${x}" y="${y}" font-family="var(--mono)"
             font-size="10" font-weight="600" fill="${col}" opacity=".92">${esc(txt)}</text>`;
  });

  if(spec.busy){
    const [bx,by,btxt] = spec.busy;
    svg += `<g class="rk-busy" data-id="busy">
        <rect x="${bx}" y="${by}" width="150" height="30" rx="15"
              fill="var(--panel-solid)" stroke="var(--accent)" stroke-width="1.3"/>
        <g transform="translate(${bx+19},${by+15})"><g class="rk-gear">
          <circle r="6.5" fill="none" stroke="var(--accent)" stroke-width="2"/>
          <path d="M0,-10 V-7 M0,7 V10 M-10,0 H-7 M7,0 H10
                   M-7.1,-7.1 L-5,-5 M5,5 L7.1,7.1 M7.1,-7.1 L5,-5 M-5,5 L-7.1,7.1"
                stroke="var(--accent)" stroke-width="2" stroke-linecap="round"/>
        </g></g>
        <text x="${bx+34}" y="${by+19}" font-family="var(--mono)" font-size="10"
              font-weight="600" fill="var(--accent)">${esc(btxt)}</text>
      </g>`;
  }

  host.innerHTML = svg + `</svg>`;

  const all = s => [...host.querySelectorAll(s)];
  const el  = id => host.querySelector(`[data-id="${id}"]`);

  all('.rk-wire').forEach(p=>{
    const L = p.getTotalLength();
    p.style.strokeDasharray = L; p.style.strokeDashoffset = L;
  });
  all('.rk-flow').forEach(p=>{
    const L = p.getTotalLength(), dash = 13, gap = Math.max(46, L/2);
    p.style.strokeDasharray = dash + ' ' + gap;
    p.style.setProperty('--len', (dash+gap) + 'px');
    p.style.setProperty('--dur', ((dash+gap)/130).toFixed(2) + 's');
  });

  const S = [];
  const a = (t, fn) => S.push([t, fn]);
  const api = {
    show:  (...ids)=> ids.forEach(i=> el(i) && el(i).classList.add('on')),
    glow:  (...ids)=> ids.forEach(i=> el(i) && el(i).classList.add('lit')),
    wireOn:(...ids)=> ids.forEach(i=>{
      const p = host.querySelector(`path.rk-wire[data-id="${i}"]`);
      if(p) p.style.strokeDashoffset = 0;
    }),
    flowOn:(...ids)=> ids.forEach(i=>{
      const p = host.querySelector(`path.rk-flow[data-id="${i}"]`);
      if(p) p.classList.add('on');
      const key = spec.tagof && spec.tagof[i];
      if(key){ const t = el('tag-'+key); if(t) t.classList.add('on'); }
    }),
    tagOn: txt => { const t = el('tag-'+txt); if(t) t.classList.add('on'); },
    busyOn:  ()=> el('busy') && el('busy').classList.add('on'),
    busyOff: ()=> el('busy') && el('busy').classList.remove('on'),
    finishGlow: ()=> host.classList.add('done')
  };
  const total = spec.steps(S, a, api);

  let timers = [], playing = false;
  const panel = host.closest('.rackpanel') || host.parentNode;
  const lbl = panel.querySelector('[data-replay-label]');

  function reset(){
    timers.forEach(clearTimeout); timers = [];
    host.classList.remove('done');
    all('.rk-dev').forEach(e=>e.classList.remove('on','lit'));
    all('.rk-flow').forEach(e=>e.classList.remove('on'));
    all('.rk-tag').forEach(e=>e.classList.remove('on'));
    all('.rk-busy').forEach(e=>e.classList.remove('on'));
    all('.rk-wire').forEach(p=>{ p.style.strokeDashoffset = p.getTotalLength(); });
  }
  function finish(){
    timers.forEach(clearTimeout); timers = [];
    S.forEach(([,fn])=>fn());
    api.busyOff(); host.classList.add('done');
    playing = false; if(lbl) lbl.textContent = 'Replay';
  }
  function play(){
    reset(); playing = true; if(lbl) lbl.textContent = 'Skip to end';
    timers = S.map(([t,fn])=>setTimeout(fn, t));
    timers.push(setTimeout(()=>{ playing = false; if(lbl) lbl.textContent = 'Replay'; }, total));
  }
  return {play, finish, reset, toggle: ()=> playing ? finish() : play()};
}

/* ---------------------------------------------------------------- wiring */
(function(){
  const slides = [...document.querySelectorAll('.rackslide')];
  if(!slides.length) return;

  slides.forEach(root=>{
    const core = root.dataset.core;
    const panels = [...root.querySelectorAll('.rackpanel')];
    const insts = [];
    let scen = 'home';

    function buildPanel(i){
      const host = panels[i].querySelector('.rackwrap');
      const spec = i === 0 ? specP2P(core) : specIndoor(core, scen);
      insts[i] = makeRack(host, spec);
      const note = panels[i].querySelector('[data-blurb]');
      if(note && spec.blurb) note.textContent = spec.blurb;
      return insts[i];
    }

    panels.forEach((p,i)=>{
      const rp = p.querySelector('[data-replay]');
      if(rp) rp.addEventListener('click', ()=> insts[i] && insts[i].toggle());
    });

    root.querySelectorAll('[data-anim]').forEach(b=>{
      b.addEventListener('click', ()=>{
        const i = +b.dataset.anim;
        root.querySelectorAll('[data-anim]').forEach(x=>x.classList.toggle('on', x===b));
        panels.forEach((p,k)=>p.classList.toggle('on', k===i));
        if(!insts[i]) buildPanel(i);
        insts[i].play();
      });
    });

    root.querySelectorAll('[data-scen]').forEach(b=>{
      b.addEventListener('click', ()=>{
        scen = b.dataset.scen;
        root.querySelectorAll('[data-scen]').forEach(x=>x.classList.toggle('on', x===b));
        buildPanel(1).play();
      });
    });

    let started = false;
    const kick = ()=>{
      if(started || !root.classList.contains('on')) return;
      started = true;
      const inst = buildPanel(0);
      if(matchMedia('(prefers-reduced-motion: reduce)').matches) inst.finish();
      else inst.play();
    };
    new MutationObserver(kick).observe(root, {attributes:true, attributeFilter:['class']});
    kick();
  });
})();

/* ============================================================
   4. INK — shared drawing layer (see the INK module below).
   The palette markup is injected here so any deck that carries a
   #drawBtn gets the whole tool from deck.js + deck.css alone.
   ============================================================ */
if(document.getElementById('drawBtn') && !document.getElementById('inkPanel')){
  document.body.insertAdjacentHTML('beforeend', `
<aside class="inkpanel" id="inkPanel" hidden aria-label="Drawing tools">
  <div class="ink-hd">
    <span class="k">Draw</span>
    <button type="button" id="inkMin" title="Minimise">\u2013</button>
    <button type="button" id="inkClose" title="Stop drawing (Esc)">\u2715</button>
  </div>
  <div class="ink-tools" id="inkTools">
    <button type="button" data-tool="taper">Taper pen<small>\u5165\u308a\u629c\u304d \u00b7 thin ends</small></button>
    <button type="button" data-tool="pen">Pen<small>even line</small></button>
    <button type="button" data-tool="marker">Marker<small>see-through</small></button>
    <button type="button" data-tool="eraser">Eraser<small>rub out ink</small></button>
  </div>
  <div class="ink-body">
    <canvas id="inkPreview"></canvas>
    <div class="ink-colors" id="inkColors" data-row="color"></div>
    <label class="ink-sl" data-row="size"><span>Brush size</span><b data-val="size">10</b>
      <input type="range" min="1" max="80" step="1" data-set="size"></label>
    <label class="ink-sl" data-row="opacity"><span>Opacity</span><b data-val="opacity">100%</b>
      <input type="range" min="5" max="100" step="1" data-set="opacity"></label>
    <label class="ink-sl" data-row="stab"><span>Stabilization</span><b data-val="stab">30</b>
      <input type="range" min="0" max="100" step="1" data-set="stab"></label>
    <label class="ink-sl" data-row="taper"><span>Taper in / out</span><b data-val="taper">50</b>
      <input type="range" min="0" max="100" step="1" data-set="taper"></label>
  </div>
  <div class="ink-act">
    <button type="button" id="inkUndo" title="Undo (Ctrl+Z)"><svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 010 10h-3"/></svg>Undo</button>
    <button type="button" id="inkRedo" title="Redo (Ctrl+Y)"><svg viewBox="0 0 24 24"><path d="M15 14l5-5-5-5"/><path d="M20 9H9a5 5 0 000 10h3"/></svg>Redo</button>
    <button type="button" id="inkClear" class="danger" title="Clear this slide (undo brings it back)"><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>Clear</button>
  </div>
  <p class="ink-note">Each slide keeps its own drawing, saved in this browser. Works with a finger, a stylus or a mouse. <b>D</b> draw \u00b7 <b>Ctrl+Z</b> undo \u00b7 <b>Esc</b> stop</p>
</aside>
<div class="inkcursor" id="inkCursor"></div>`);

/* ============================================================
   INK — draw on any slide.
   Strokes are kept as vectors per slide (keyed by data-title) and
   replayed on load, so drawings survive reloads and window resizes.
   Coordinates are stored as fractions of the slide width.
   One canvas pair follows whichever slide is on screen.
   ============================================================ */
(function(){
/* keyed per document: index.html and partner.html both have a "Cover",
   so one shared key would let one deck's drawings land on the other's slides */
const DOC = (location.pathname.split('/').pop() || 'index').replace(/\.html?$/,'');
const INK_KEY = 'nt-ink-v1:' + DOC, BRUSH_KEY = 'nt-brush-v2';
const TOOLS = {
  taper:  {size:8,  opacity:100, stab:100, taper:100},   /* Clip Studio 入り抜き-style: thin in, thin out */
  pen:    {size:5,  opacity:100, stab:20},
  marker: {size:22, opacity:35,  stab:10},
  eraser: {size:30, stab:0}
};
const SWATCHES = ['#5AA9E6','#FF7A18','#EF2B2B','#F87171','#34D399','#FBBF24','#A78BFA','#111827','#FFFFFF'];

let B = {tool:'taper', color:'#5AA9E6', tools:JSON.parse(JSON.stringify(TOOLS))};
try{
  const sv = JSON.parse(localStorage.getItem(BRUSH_KEY) || 'null');
  if(sv && sv.tools){
    if(sv.tool in TOOLS) B.tool = sv.tool;
    if(sv.color) B.color = sv.color;
    for(const k in TOOLS) Object.assign(B.tools[k], sv.tools[k] || {});
  }
}catch(e){}
let INK = {};
try{ INK = JSON.parse(localStorage.getItem(INK_KEY) || '{}') || {}; }catch(e){}
const hist = {};                       /* per slide: {undo:[], redo:[]} — this session only */

const $ = id => document.getElementById(id);
const panel = $('inkPanel'), cursorEl = $('inkCursor'), drawBtn = $('drawBtn');
$('inkColors').innerHTML = SWATCHES.map(c=>'<button type="button" data-color="'+c+'" style="background:'+c+'" title="'+c+'"></button>').join('') +
  '<label class="ink-custom" title="Any colour"><input type="color" id="inkColor"></label>';

/* committed layer (cv), a live layer for the stroke in progress, and a scratch
   layer used once per stroke to composite it at an even opacity */
const cv = document.createElement('canvas'); cv.className = 'inklayer';
const ctx = cv.getContext('2d');
const live = document.createElement('canvas'); live.className = 'inklayer live';
const lctx = live.getContext('2d');
const tmp = document.createElement('canvas'), tctx = tmp.getContext('2d');

let slide = null, key = '', W = 0, H = 0, dpr = 1;
let on = false, cur = null, sp = null, lastRaw = null;
let lp = null, box = null;            /* last drawn live point [x,y,width,dist] and the live dirty box */

const strokes = () => INK[key] || (INK[key] = []);
const hst = () => hist[key] || (hist[key] = {undo:[], redo:[]});
function saveInk(){
  try{ localStorage.setItem(INK_KEY, JSON.stringify(INK)); }
  catch(e){ console.warn('Drawing not saved: browser storage is full.'); }
}
function saveBrush(){ try{ localStorage.setItem(BRUSH_KEY, JSON.stringify(B)); }catch(e){} }

/* ---------- geometry & painting ---------- */
function measure(){
  const wrap = slide.querySelector('.wrap');
  const w = slide.clientWidth;
  const h = Math.max(slide.clientHeight, wrap ? wrap.offsetTop + wrap.offsetHeight + 66 : slide.scrollHeight);
  const r = Math.min(2, window.devicePixelRatio || 1);
  if(w === W && h === H && r === dpr) return false;
  W = w; H = h; dpr = r;
  [cv, live, tmp].forEach(c=>{ c.width = Math.round(W*dpr); c.height = Math.round(H*dpr); });
  [cv, live].forEach(c=>{ c.style.width = W + 'px'; c.style.height = H + 'px'; });
  return true;
}

/* how far the thin start/end of a tapered stroke reaches */
const taperLen = (size, tp) => tp > 0 ? size*(1 + 14*tp) : size*.6;
const taperW = t => Math.max(.07, Math.sin(Math.max(0, Math.min(1, t)) * Math.PI/2));

/* tapered ribbon: a disc at every point plus a quad per segment.
   Discs and quads are filled separately so opposite windings never punch holes. */
function ribbon(c, pts, size, tp){
  const n = pts.length;
  const d = [0];
  for(let i=1;i<n;i++) d[i] = d[i-1] + Math.hypot(pts[i][0]-pts[i-1][0], pts[i][1]-pts[i-1][1]);
  const L = d[n-1];
  if(n < 2 || L < .5){
    const p = pts[0]; c.beginPath(); c.arc(p[0], p[1], Math.max(.5, size*p[2]*(tp ? .3 : .5)), 0, Math.PI*2); c.fill(); return;
  }
  const T = Math.min(L*.45, taperLen(size, tp));
  const w = pts.map((p,i)=>size * p[2] * taperW(Math.min(d[i]/T, (L - d[i])/T)));
  c.beginPath();
  for(let i=0;i<n;i++){ const r = w[i]/2; c.moveTo(pts[i][0]+r, pts[i][1]); c.arc(pts[i][0], pts[i][1], r, 0, Math.PI*2); }
  c.fill();
  c.beginPath();
  for(let i=1;i<n;i++) quad(c, pts[i-1], pts[i], w[i-1], w[i]);
  c.fill();
}
function quad(c, a, b, wa, wb){
  const dx = b[0]-a[0], dy = b[1]-a[1], len = Math.hypot(dx,dy) || 1;
  const nx = -dy/len, ny = dx/len, ra = wa/2, rb = wb/2;
  c.moveTo(a[0]+nx*ra, a[1]+ny*ra); c.lineTo(b[0]+nx*rb, b[1]+ny*rb);
  c.lineTo(b[0]-nx*rb, b[1]-ny*rb); c.lineTo(a[0]-nx*ra, a[1]-ny*ra); c.closePath();
}
function line(c, pts, size){
  c.lineWidth = size; c.lineCap = 'round'; c.lineJoin = 'round';
  if(pts.length === 1){ c.beginPath(); c.arc(pts[0][0], pts[0][1], size/2, 0, Math.PI*2); c.fill(); return; }
  c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
  for(let i=1;i<pts.length-1;i++){
    const mx = (pts[i][0]+pts[i+1][0])/2, my = (pts[i][1]+pts[i+1][1])/2;
    c.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
  }
  const z = pts[pts.length-1]; c.lineTo(z[0], z[1]); c.stroke();
}
function shape(c, s, pts, size){
  if(s.t === 'marker' || s.t === 'eraser') line(c, pts, size);
  else ribbon(c, pts, size, s.t === 'pen' ? 0 : s.tp);
}

/* draw one finished stroke opaque on the scratch layer, then composite it once,
   so opacity is even across the whole stroke (no darker overlaps) */
function paint(dst, s){
  const pts = s.p.map(q=>[q[0]*W, q[1]*W, q[2]]), size = Math.max(.5, s.s*W);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  pts.forEach(p=>{ x0 = Math.min(x0,p[0]); y0 = Math.min(y0,p[1]); x1 = Math.max(x1,p[0]); y1 = Math.max(y1,p[1]); });
  const m = size + 2;
  x0 = Math.max(0, Math.floor((x0-m)*dpr)); y0 = Math.max(0, Math.floor((y0-m)*dpr));
  x1 = Math.min(tmp.width, Math.ceil((x1+m)*dpr)); y1 = Math.min(tmp.height, Math.ceil((y1+m)*dpr));
  const bw = x1-x0, bh = y1-y0;
  if(bw <= 0 || bh <= 0) return;
  tctx.setTransform(1,0,0,1,0,0); tctx.clearRect(x0, y0, bw, bh);
  tctx.setTransform(dpr,0,0,dpr,0,0);
  tctx.fillStyle = tctx.strokeStyle = s.t === 'eraser' ? '#000' : s.c;
  shape(tctx, s, pts, size);
  dst.save(); dst.setTransform(1,0,0,1,0,0);
  dst.globalAlpha = s.t === 'eraser' ? 1 : s.o;
  dst.globalCompositeOperation = s.t === 'eraser' ? 'destination-out' : 'source-over';
  dst.drawImage(tmp, x0, y0, bw, bh, x0, y0, bw, bh);
  dst.restore();
}
function redrawAll(){
  if(!slide) return;
  ctx.setTransform(1,0,0,1,0,0); ctx.clearRect(0, 0, cv.width, cv.height);
  strokes().forEach(s=>paint(ctx, s));
  ui();
}

/* ---------- live stroke: only the newest segment is drawn per move ----------
   Ink goes opaque onto the live layer and the layer's CSS opacity supplies the
   stroke opacity, so nothing is ever redrawn from the start. The eraser cuts
   straight into the committed layer. */
function liveStart(s){
  const c = s.t === 'eraser' ? ctx : lctx;
  live.style.opacity = s.t === 'eraser' ? 1 : s.o;
  c.setTransform(dpr,0,0,dpr,0,0);
  c.globalCompositeOperation = s.t === 'eraser' ? 'destination-out' : 'source-over';
  c.fillStyle = c.strokeStyle = s.t === 'eraser' ? '#000' : s.c;
  c.lineCap = c.lineJoin = 'round';
  lp = null; box = null;
}
function liveSeg(p){
  const s = cur, size = Math.max(.5, s.s*W), c = s.t === 'eraser' ? ctx : lctx;
  const dist = lp ? lp[3] + Math.hypot(p[0]-lp[0], p[1]-lp[1]) : 0;
  const ribbonTool = s.t === 'taper' || s.t === 'pen';
  const w = ribbonTool ? size * p[2] * taperW(dist / taperLen(size, s.t === 'pen' ? 0 : s.tp)) : size;
  c.beginPath();
  if(ribbonTool){
    c.arc(p[0], p[1], w/2, 0, Math.PI*2); c.fill();
    if(lp){ c.beginPath(); quad(c, lp, p, lp[2], w); c.fill(); }
  }else{
    c.lineWidth = size;
    if(lp){ c.moveTo(lp[0], lp[1]); c.lineTo(p[0], p[1]); c.stroke(); }
    else { c.arc(p[0], p[1], size/2, 0, Math.PI*2); c.fill(); }
  }
  lp = [p[0], p[1], w, dist];
  const m = size + 2;
  box = box ? [Math.min(box[0], p[0]-m), Math.min(box[1], p[1]-m), Math.max(box[2], p[0]+m), Math.max(box[3], p[1]+m)]
            : [p[0]-m, p[1]-m, p[0]+m, p[1]+m];
}
function liveEnd(){
  if(box){
    lctx.setTransform(1,0,0,1,0,0);
    lctx.clearRect(Math.floor(box[0]*dpr)-2, Math.floor(box[1]*dpr)-2, Math.ceil((box[2]-box[0])*dpr)+4, Math.ceil((box[3]-box[1])*dpr)+4);
  }
  ctx.globalCompositeOperation = 'source-over';
  lp = box = null;
}

/* ---------- follow the active slide ---------- */
const ro = new ResizeObserver(()=>{ if(slide && measure()) redrawAll(); });
function attach(s){
  if(!s || s === slide) return;
  if(cur) finish();
  slide = s; key = s.dataset.title || String([...document.querySelectorAll('.slide')].indexOf(s));
  s.appendChild(cv); s.appendChild(live);
  W = H = 0; measure(); redrawAll();
  ro.disconnect(); ro.observe(s); const wrap = s.querySelector('.wrap'); if(wrap) ro.observe(wrap);
}
const mo = new MutationObserver(()=>attach(document.querySelector('.slide.on')));
document.querySelectorAll('.slide').forEach(s=>mo.observe(s, {attributes:true, attributeFilter:['class']}));
attach(document.querySelector('.slide.on'));

/* ---------- pointer input ---------- */
const r4 = v => Math.round(v*1e4)/1e4;
function rawPt(e){
  const r = cv.getBoundingClientRect();
  const pr = e.pointerType === 'pen' ? .15 + .85*(e.pressure || .5) : 1;
  return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * W / r.width, pr];
}
function push(p){
  const z = cur.p[cur.p.length-1];
  if(z && Math.hypot(p[0] - z[0]*W, p[1] - z[1]*W) < .8) return;
  cur.p.push([r4(p[0]/W), r4(p[1]/W), r4(p[2])]);
  liveSeg(p);
}
function follow(q){
  const T = B.tools[cur.t];
  const a = Math.pow((T.stab || 0)/100, .6) * .9;           /* 0 = raw, 100 = very smooth */
  sp = [sp[0] + (q[0]-sp[0])*(1-a), sp[1] + (q[1]-sp[1])*(1-a), sp[2] + (q[2]-sp[2])*(1-a)];
  push(sp);
}
function finish(){
  if(!cur) return;
  if(lastRaw){                                                /* let the smoothed tip catch up to the pen */
    for(let k=1;k<=4;k++){ const t = k/4; push([sp[0] + (lastRaw[0]-sp[0])*t, sp[1] + (lastRaw[1]-sp[1])*t, sp[2]]); }
  }
  lastRaw = null;
  const s = cur; cur = null;
  liveEnd();
  const h = hst(); h.undo.push(strokes().slice()); if(h.undo.length > 100) h.undo.shift(); h.redo.length = 0;
  strokes().push(s);
  if(s.t !== 'eraser') paint(ctx, s);                         /* the eraser already cut the committed layer */
  saveInk(); ui();
}

cv.addEventListener('pointerdown', e=>{
  if(!on || e.button > 0) return;
  e.preventDefault(); cv.setPointerCapture(e.pointerId);
  const T = B.tools[B.tool];
  cur = {t:B.tool, c:B.color, o:(T.opacity ?? 100)/100, s:r4(T.size/W), tp:(T.taper ?? 0)/100, p:[]};
  liveStart(cur);
  sp = lastRaw = rawPt(e); push(sp);
});
cv.addEventListener('pointermove', e=>{
  moveCursor(e);
  if(!cur) return;
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
  (evs.length ? evs : [e]).forEach(ev=>{ lastRaw = rawPt(ev); follow(lastRaw); });
});
['pointerup','pointercancel'].forEach(t=>cv.addEventListener(t, ()=>finish()));
cv.addEventListener('pointerleave', ()=>{ cursorEl.style.display = 'none'; });
/* keep finger strokes from turning into slide swipes */
['touchstart','touchend'].forEach(t=>cv.addEventListener(t, e=>{ if(on) e.stopPropagation(); }, {passive:true}));

let cursorSize = 0;
function moveCursor(e){
  if(!on || e.pointerType === 'touch'){ cursorEl.style.display = 'none'; return; }
  const sz = Math.max(4, B.tools[B.tool].size);
  if(sz !== cursorSize){ cursorSize = sz; cursorEl.style.width = cursorEl.style.height = sz + 'px'; }
  cursorEl.style.display = 'block';
  cursorEl.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px) translate(-50%,-50%)';
}

/* ---------- history ---------- */
function undo(){ const h = hst(); if(!h.undo.length) return; h.redo.push(strokes().slice()); INK[key] = h.undo.pop(); redrawAll(); saveInk(); }
function redo(){ const h = hst(); if(!h.redo.length) return; h.undo.push(strokes().slice()); INK[key] = h.redo.pop(); redrawAll(); saveInk(); }
function clearSlide(){
  if(!strokes().length) return;
  const h = hst(); h.undo.push(strokes().slice()); h.redo.length = 0;
  INK[key] = []; redrawAll(); saveInk();
}

/* ---------- palette UI ---------- */

function ui(){
  const T = B.tools[B.tool];
  document.querySelectorAll('#inkTools [data-tool]').forEach(b=>b.classList.toggle('on', b.dataset.tool === B.tool));
  document.querySelectorAll('#inkColors [data-color]').forEach(b=>b.classList.toggle('on', b.dataset.color.toLowerCase() === B.color.toLowerCase()));
  $('inkColor').value = B.color;
  ['size','opacity','stab','taper'].forEach(k=>{
    const row = panel.querySelector('[data-row="'+k+'"]');
    row.hidden = !(k in T);
    if(k in T){
      row.querySelector('input').value = T[k];
      row.querySelector('[data-val]').textContent = k === 'opacity' ? T[k] + '%' : T[k];
    }
  });
  panel.querySelector('[data-row="color"]').hidden = B.tool === 'eraser';
  const h = hst();
  $('inkUndo').disabled = !h.undo.length; $('inkRedo').disabled = !h.redo.length;
  $('inkClear').disabled = !strokes().length;
  preview();
}

/* brush preview strip, like the stroke sample in Clip Studio's tool property */
function preview(){
  const pv = $('inkPreview'), r = Math.min(2, window.devicePixelRatio || 1);
  const w = pv.clientWidth || 212, h = pv.clientHeight || 46;
  pv.width = w*r; pv.height = h*r;
  const c = pv.getContext('2d'); c.setTransform(r,0,0,r,0,0); c.clearRect(0,0,w,h);
  const T = B.tools[B.tool], s = {t:B.tool, tp:(T.taper ?? 0)/100};
  const pts = [];
  for(let i=0;i<=60;i++){ const t = i/60; pts.push([12 + t*(w-24), h/2 + Math.sin(t*Math.PI*2)*(h/2-12)*-1, 1]); }
  c.fillStyle = c.strokeStyle = B.tool === 'eraser' ? '#9AA3B5' : B.color;
  pv.style.opacity = B.tool === 'eraser' ? .6 : (T.opacity ?? 100)/100;
  shape(c, s, pts, Math.min(T.size, h-10), false);
}

$('inkTools').addEventListener('click', e=>{
  const b = e.target.closest('[data-tool]'); if(!b) return;
  B.tool = b.dataset.tool; saveBrush(); ui();
});
$('inkColors').addEventListener('click', e=>{
  const b = e.target.closest('[data-color]'); if(!b) return;
  B.color = b.dataset.color; if(B.tool === 'eraser') B.tool = 'taper'; saveBrush(); ui();
});
$('inkColor').addEventListener('input', e=>{ B.color = e.target.value; saveBrush(); ui(); });
panel.querySelectorAll('[data-set]').forEach(inp=>inp.addEventListener('input', ()=>{
  B.tools[B.tool][inp.dataset.set] = +inp.value; saveBrush(); ui();
}));
$('inkUndo').addEventListener('click', undo);
$('inkRedo').addEventListener('click', redo);
$('inkClear').addEventListener('click', clearSlide);
$('inkMin').addEventListener('click', ()=>{ panel.classList.toggle('min'); $('inkMin').textContent = panel.classList.contains('min') ? '+' : '–'; });
$('inkClose').addEventListener('click', ()=>toggle(false));

function toggle(force){
  on = force ?? !on;
  if(!on && cur) finish();
  document.body.classList.toggle('inking', on);
  panel.hidden = !on;
  drawBtn.classList.toggle('on', on);
  if(!on) cursorEl.style.display = 'none';
  if(on) ui();
}
drawBtn.addEventListener('click', ()=>toggle());

addEventListener('keydown', e=>{
  if(e.target.matches('input,textarea,select')) return;
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if(mod && k === 'z'){ e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if(mod && k === 'y'){ e.preventDefault(); redo(); }
  else if(!mod && !e.altKey && k === 'd'){ toggle(); }
  else if(k === 'escape' && on){ toggle(false); }
});
ui();
})();
}

/* ============================================================
   6. DYNAMIC IP vs PPPoE — two lanes, same traffic
   Left lane forwards the packet untouched. Right lane wraps every
   packet in an 8-byte PPPoE header at the router and unwraps it at
   the far end, which is the whole cost difference in one picture.
   ============================================================ */
(function(){
  const dhcpCv = document.getElementById('pppDhcp');
  if(!dhcpCv) return;                         /* deck without this slide */
  const ppCv = document.getElementById('pppPppoe');
  const slide = dhcpCv.closest('.slide');
  const $ = id => document.getElementById(id);

  const CSS = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  let col = {};
  function colours(){
    col = {acc2:CSS('--accent-2')||'#5AA9E6', warn:CSS('--warn')||'#FBBF24',
           good:CSS('--good')||'#34D399', dim:CSS('--dim')||'#6b7694',
           line:CSS('--stroke-strong')||'#2a3350', text:CSS('--muted')||'#9aa5bd'};
  }
  colours();
  new MutationObserver(colours).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});

  /* spacing matters more than it looks: spawn must be slower than travel or
     the packets merge into one solid bar and the picture says nothing */
  const PKT_W = 24, SPEED = 2.2, SPAWN_MS = 700, HDR_W = 7, GATE_HW = 22;
  const gateX = L => L.w*0.47, exitX = L => L.w*0.78;
  /* the width a packet is actually painted at, so it can be centred in a gate
     instead of pausing with its left edge on the gate's centre line */
  const drawnW = (L,p) => (L.pppoe ? PKT_W-3 : PKT_W)
                        + (L.pppoe && p.wrapped && !p.unwrapped ? HDR_W : 0);
  function Lane(cv, pppoe){
    return {cv, ctx:cv.getContext('2d'), pppoe, pkts:[], spawn:0, w:0, h:0, dpr:1};
  }
  const lanes = [Lane(dhcpCv,false), Lane(ppCv,true)];

  function fit(L){
    const r = Math.min(2, devicePixelRatio||1);
    const w = L.cv.clientWidth, h = L.cv.clientHeight;
    if(w===L.w && h===L.h && r===L.dpr) return;
    L.w=w; L.h=h; L.dpr=r;
    L.cv.width = Math.round(w*r); L.cv.height = Math.round(h*r);
    L.ctx.setTransform(r,0,0,r,0,0);
  }

  function step(L, dt){
    L.spawn -= dt;
    if(L.spawn <= 0){ L.spawn = SPAWN_MS; L.pkts.push({x:-PKT_W, wrapped:false, unwrapped:false, hold:0}); }
    for(const p of L.pkts){
      if(p.hold > 0){ p.hold -= dt; continue; }
      /* the gate pauses each packet just long enough to do the work, and parks
         it dead centre in the box while it happens */
      if(L.pppoe && !p.wrapped && p.x + drawnW(L,p)/2 >= gateX(L)){
        p.wrapped = true; p.hold = 150; p.x = gateX(L) - drawnW(L,p)/2; continue;
      }
      if(L.pppoe && p.wrapped && !p.unwrapped && p.x + drawnW(L,p)/2 >= exitX(L)){
        p.unwrapped = true; p.hold = 110; p.x = exitX(L) - drawnW(L,p)/2; continue;
      }
      p.x += SPEED * dt/16;
    }
    L.pkts = L.pkts.filter(p => p.x < L.w + 60);
  }

  function draw(L){
    const c = L.ctx, w = L.w, h = L.h, mid = h*0.5;
    c.clearRect(0,0,w,h);
    /* the wire */
    c.strokeStyle = col.line; c.lineWidth = 1; c.setLineDash([4,5]);
    c.beginPath(); c.moveTo(0, mid); c.lineTo(w, mid); c.stroke(); c.setLineDash([]);
    /* the router, where the work happens (or does not) */
    c.font = '600 9.5px ui-monospace,monospace'; c.textAlign = 'center';
    const gate = (x, label, tone, tint) => {
      c.fillStyle = tint; c.fillRect(x-GATE_HW, mid-34, GATE_HW*2, 68);
      c.strokeStyle = tone; c.lineWidth = 1.3;
      c.strokeRect(x-GATE_HW, mid-34, GATE_HW*2, 68);
      c.fillStyle = tone; c.fillText(label, x, mid-40);
    };
    gate(gateX(L), L.pppoe ? 'WRAP' : 'PASS',
         L.pppoe ? col.warn : col.good,
         L.pppoe ? 'rgba(251,191,36,.13)' : 'rgba(52,211,153,.10)');
    /* the far end of the PPPoE session is where the header comes back off */
    if(L.pppoe) gate(exitX(L), 'UNWRAP', col.warn, 'rgba(251,191,36,.13)');
    c.fillStyle = col.dim; c.textAlign = 'left';
    c.fillText('client', 4, mid+44); c.textAlign='right'; c.fillText('internet', w-4, mid+44);
    /* packets */
    for(const p of L.pkts){
      const payW = L.pppoe ? PKT_W-3 : PKT_W;
      c.fillStyle = col.acc2;
      c.fillRect(p.x, mid-9, payW, 18);
      if(L.pppoe && p.wrapped && !p.unwrapped){
        c.fillStyle = col.warn;                 /* the 8-byte header, drawn big enough to see */
        c.fillRect(p.x+payW, mid-9, 7, 18);
      }
      if(p.hold > 0){                           /* a visible stall = the CPU doing the work */
        c.strokeStyle = L.pppoe ? col.warn : col.good; c.lineWidth = 1.2;
        c.strokeRect(p.x-2.5, mid-12, drawnW(L,p)+5, 24);
      }
    }
  }

  /* illustrative model: DHCP cost is per lease, PPPoE is per session AND per packet */
  function readouts(){
    const n = +$('ppUsers').value;
    $('ppUsersVal').textContent = n;
    $('dhcpCpu').textContent = Math.round(3 + n*0.035) + ' %';
    $('ppCpu').textContent   = Math.min(99, Math.round(9 + n*0.21)) + ' %';
    $('dhcpRam').textContent = (n*0.06).toFixed(1) + ' MB';
    $('ppRam').textContent   = (n*0.55).toFixed(1) + ' MB';
  }
  $('ppUsers').addEventListener('input', readouts);
  readouts();

  let running = true, last = performance.now();
  $('ppToggle').onclick = ()=>{
    running = !running;
    $('ppToggleLabel').textContent = running ? 'Pause' : 'Resume';
  };

  /* same rule as the FQ-CoDel simulator: off screen means no work at all */
  const visible = () => !document.hidden && slide.classList.contains('on');
  (function frame(now){
    requestAnimationFrame(frame);
    const dt = Math.min(60, now-last); last = now;
    if(!visible()) return;
    lanes.forEach(fit);
    if(running) lanes.forEach(L=>step(L, dt));
    lanes.forEach(draw);
  })(last);
})();

/* ============================================================
   7. FAILOVER TIMELINE — why a hiccup must not move anybody
   Pure SVG + CSS so it freezes with the slide like every other
   animation, instead of burning a rAF loop in the background.
   ============================================================ */
(function(){
  const host = document.getElementById('foTimeline');
  if(!host) return;
  const W = 1180, H = 186, L = 86, R = W-18, span = R-L, MINS = 30;
  const t = m => L + span*(m/MINS);
  /* ISP A: healthy, then dead 6→17, then healthy but unproven */
  const bands = [
    {a:0,  b:6,  c:'var(--good)', k:'A healthy'},
    {a:6,  b:17, c:'var(--bad)',  k:'A down'},
    {a:17, b:30, c:'var(--good)', k:'A back'}
  ];
  const rows = [
    {y:30, label:'ISP A line', segs:bands},
    {y:78, label:'What the router does', segs:[
      {a:0,  b:6,  c:'var(--good)', k:'on A'},
      {a:6,  b:16, c:'var(--warn)', k:'counting \u2014 still on A'},
      {a:16, b:29, c:'var(--bad)',  k:'switched to B'},
      {a:29, b:30, c:'var(--good)', k:'back on A'}
    ]}
  ];
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="failover timing">`;
  for(const row of rows){
    s += `<text x="8" y="${row.y+19}" font-family="var(--sans)" font-size="12" font-weight="700" fill="var(--muted)">${row.label}</text>`;
    for(const g of row.segs){
      s += `<rect x="${t(g.a)}" y="${row.y}" width="${t(g.b)-t(g.a)}" height="28" rx="5"
              fill="${g.c}" opacity=".20" stroke="${g.c}" stroke-width="1.2"/>`;
      if(t(g.b)-t(g.a) > 74)
        s += `<text x="${(t(g.a)+t(g.b))/2}" y="${row.y+18}" text-anchor="middle"
                font-family="var(--mono)" font-size="10" font-weight="700" fill="${g.c}">${g.k}</text>`;
    }
  }
  /* the two windows that do the actual work */
  const marks = [
    {a:6,  b:16, y:118, c:'var(--warn)', k:'hold-down \u00b7 10 min of continuous loss before anybody moves'},
    {a:17, b:29, y:146, c:'var(--good)', k:'settle \u00b7 12 min of clean probes before moving back'}
  ];
  for(const m of marks){
    s += `<line x1="${t(m.a)}" y1="${m.y}" x2="${t(m.b)}" y2="${m.y}" stroke="${m.c}" stroke-width="1.6" stroke-dasharray="5 4"/>
          <line x1="${t(m.a)}" y1="${m.y-6}" x2="${t(m.a)}" y2="${m.y+6}" stroke="${m.c}" stroke-width="1.6"/>
          <line x1="${t(m.b)}" y1="${m.y-6}" x2="${t(m.b)}" y2="${m.y+6}" stroke="${m.c}" stroke-width="1.6"/>
          <text x="${t(m.a)+8}" y="${m.y-9}" font-family="var(--mono)" font-size="10" font-weight="700" fill="${m.c}">${m.k}</text>`;
  }
  /* a single lost ping, the thing that must NOT trigger anything */
  s += `<line x1="${t(2.5)}" y1="26" x2="${t(2.5)}" y2="60" stroke="var(--bad)" stroke-width="1.4"/>
        <text x="${t(2.5)+6}" y="24" font-family="var(--mono)" font-size="9.5" font-weight="700"
          fill="var(--bad)">one lost ping \u2014 ignored</text>`;
  /* minute ruler */
  for(let m=0;m<=MINS;m+=5)
    s += `<text x="${t(m)}" y="${H-4}" text-anchor="middle" font-family="var(--mono)" font-size="9.5" fill="var(--dim)">${m}m</text>`;
  /* the playhead sweeps the whole window; it pauses with the slide */
  s += `<line class="fo-head" x1="${L}" y1="20" x2="${L}" y2="${H-18}" stroke="var(--accent)" stroke-width="1.6"/>`;
  host.innerHTML = s + `</svg>`;
})();

/* ============================================================
   8. STACKED NAT — a train of clients, five translations each
   Several clients walk the chain one hop apart. Each wears its own
   return address, and every layer rewrites it: same outside IP for
   all of them, a different port each. That is the whole reason the
   top of the stack cannot tell them apart any more.
   ============================================================ */
(function(){
  const cv = document.getElementById('natCv');
  if(!cv) return;                             /* deck without this slide */
  const ctx = cv.getContext('2d');
  const slide = cv.closest('.slide');
  const $ = id => document.getElementById(id);

  const CSS = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  let col = {};
  function colours(){
    col = {acc:CSS('--accent')||'#7C5CFF', acc2:CSS('--accent-2')||'#5AA9E6',
           bad:CSS('--bad')||'#F87171', warn:CSS('--warn')||'#FBBF24',
           good:CSS('--good')||'#34D399', dim:CSS('--dim')||'#6b7694',
           line:CSS('--stroke-strong')||'#2a3350', text:CSS('--muted')||'#9aa5bd',
           panel:CSS('--panel-solid')||'#0e1322'};
  }
  colours();
  new MutationObserver(colours).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});

  const NODES = [
    {t:'CLIENT',  s:'a laptop',          k:'cli'},
    {t:'NAT #4',  s:"client's router",   k:'nat'},
    {t:'NAT #3',  s:'next router up',    k:'nat'},
    {t:'NAT #2',  s:'house router',      k:'nat'},
    {t:'NAT #1',  s:'ISP modem',         k:'nat'},
    {t:'CGNAT',   s:'carrier \u00b7 not yours', k:'cg'},
    {t:'SERVER',  s:'the site opened',   k:'srv'}
  ];
  /* the inside address is the client's own; after that every client wears the
     SAME outside IP as the others and is told apart only by its port */
  const SRC = k => [
    `192.168.1.${50+k}:${4821+k*13}`,
    `192.168.0.23:${51002+k*37}`,
    `10.0.0.14:${40115+k*29}`,
    `192.168.8.7:${33280+k*41}`,
    `100.64.19.88:${62044+k*23}`,
    `203.0.113.9:${18237+k*53}`
  ];
  const HUE = ['#5AA9E6','#A78BFA','#F472B6','#34D399'];

  const MOVE_MS = 820, HOLD_NAT = 660, HOLD_END = 950, HOLD_HOME = 1300;
  /* one stage apart, so the train never piles up on a single column */
  const STAGE = MOVE_MS + HOLD_NAT;
  const ease = f => f < .5 ? 2*f*f : 1 - Math.pow(-2*f+2, 2)/2;

  let trips = [];
  function build(n){
    trips = [];
    for(let k = 0; k < n; k++)
      trips.push({k, src:SRC(k), i:0, dir:1, mode:'hold', e:-k*STAGE, cur:0, rw:0, used:[]});
  }

  function adv(t, dt){
    t.e += dt;
    if(t.mode === 'move'){
      if(t.e < MOVE_MS) return;
      t.e = 0; t.i += t.dir; t.mode = 'hold';
      if(t.i >= 1 && t.i <= 5){
        /* outbound stamps a new address and opens a state entry;
           the reply reuses that entry and peels the address back off */
        if(t.dir > 0){ t.cur = t.i; t.used[t.i] = true; }
        else t.cur = t.i - 1;
        t.rw++;
      }
      return;
    }
    const hold = t.i === 6 ? HOLD_END : t.i === 0 ? HOLD_HOME : HOLD_NAT;
    if(t.e < hold) return;
    t.e = 0;
    if(t.i === 6) t.dir = -1;
    else if(t.i === 0 && t.dir < 0){ t.dir = 1; t.rw = 0; t.cur = 0; t.used = []; }
    t.mode = 'move';
  }

  /* one press of Step finishes whatever stage each client is in */
  function stepAll(){
    for(const t of trips){
      const i = t.i, m = t.mode;
      let guard = 0;
      while(t.i === i && t.mode === m && guard++ < 500) adv(t, 60);
    }
  }

  let w = 0, h = 0, dpr = 1;
  function fit(){
    const r = Math.min(2, devicePixelRatio||1), cw = cv.clientWidth, ch = cv.clientHeight;
    if(cw === w && ch === h && r === dpr) return;
    w = cw; h = ch; dpr = r;
    cv.width = Math.round(cw*r); cv.height = Math.round(ch*r);
    ctx.setTransform(r,0,0,r,0,0);
  }

  const PAD = 8;
  const cx = i => PAD + (i + 0.5) * (w - 2*PAD) / NODES.length;

  function rrect(c,x,y,bw,bh,r){
    c.beginPath();
    c.moveTo(x+r,y); c.arcTo(x+bw,y,x+bw,y+bh,r); c.arcTo(x+bw,y+bh,x,y+bh,r);
    c.arcTo(x,y+bh,x,y,r); c.arcTo(x,y,x+bw,y,r); c.closePath();
  }

  function draw(){
    const c = ctx, mid = h*0.52, BH = 56, BW = Math.min(112, (w-2*PAD)/NODES.length - 8);
    const TOP = mid - BH/2 - 44, BOT = mid + BH/2 + 44;
    c.clearRect(0,0,w,h);
    c.textAlign = 'center';

    c.setLineDash([4,5]); c.lineWidth = 1; c.strokeStyle = col.line;
    [TOP,BOT].forEach(y=>{ c.beginPath(); c.moveTo(PAD,y); c.lineTo(w-PAD,y); c.stroke(); });
    c.setLineDash([]);
    c.font = '700 9px ui-monospace,monospace'; c.fillStyle = col.dim;
    c.textAlign = 'left';  c.fillText('REQUEST  \u2192', PAD+2, TOP-15);
    c.textAlign = 'right'; c.fillText('\u2190  REPLY',   w-PAD-2, BOT+19);
    c.textAlign = 'center';

    /* a node lights up if anybody is being translated there right now */
    const busy = new Map();
    for(const t of trips) if(t.mode === 'hold' && t.e >= 0) busy.set(t.i, t);

    NODES.forEach((nd,i)=>{
      const x = cx(i) - BW/2, y = mid - BH/2, on = busy.has(i);
      const tone = nd.k === 'nat' ? col.bad : nd.k === 'cg' ? col.dim
                 : nd.k === 'srv' ? col.good : col.acc2;
      if(nd.k === 'cg') c.setLineDash([5,4]);
      rrect(c,x,y,BW,BH,9);
      c.fillStyle = on ? (nd.k === 'nat' ? 'rgba(248,113,113,.16)' : 'rgba(90,169,230,.14)')
                       : 'rgba(255,255,255,.02)';
      c.fill();
      c.strokeStyle = on ? tone : col.line; c.lineWidth = on ? 1.8 : 1; c.stroke();
      c.setLineDash([]);

      c.fillStyle = on ? tone : col.text; c.font = '800 11px ui-monospace,monospace';
      c.fillText(nd.t, cx(i), y+21);
      c.fillStyle = col.dim; c.font = '600 8.5px ui-monospace,monospace';
      c.fillText(nd.s, cx(i), y+35);
      /* how many clients this layer is currently holding an entry for */
      if(nd.k === 'nat'){
        const n = trips.reduce((a,t)=> a + (t.used[i] ? 1 : 0), 0);
        c.fillStyle = n ? col.warn : col.line;
        c.font = '700 8px ui-monospace,monospace';
        c.fillText(n ? `table: ${n} ${n===1?'entry':'entries'}` : 'table: empty', cx(i), y+49);
      }
      if(nd.k === 'cg'){
        c.fillStyle = col.dim; c.font = '700 8px ui-monospace,monospace';
        c.fillText('table: theirs', cx(i), y+49);
      }
    });

    /* the train — drawn back to front so the leader sits on top */
    for(let n = trips.length - 1; n >= 0; n--){
      const t = trips[n];
      if(t.mode === 'hold' && t.e < 0) continue;      /* still queued up */
      const from = t.i, to = t.i + t.dir;
      const px = t.mode === 'move'
               ? cx(from) + (cx(to) - cx(from)) * ease(t.e/MOVE_MS)
               : cx(t.i);
      const py = t.dir > 0 ? TOP : BOT;
      const working = t.mode === 'hold' && t.i > 0 && t.i < 6;
      const hue = HUE[t.k % HUE.length];

      if(working){
        c.strokeStyle = col.bad; c.lineWidth = 1; c.setLineDash([2,3]);
        c.beginPath();
        if(t.dir > 0){ c.moveTo(px, py+11); c.lineTo(px, mid - 32); }
        else { c.moveTo(px, mid + 32); c.lineTo(px, py-11); }
        c.stroke(); c.setLineDash([]);
      }

      /* on a narrow canvas the columns sit closer than a full-size pill,
         so the pill tightens rather than colliding with the one behind */
      const tight = (w-2*PAD)/NODES.length < 150;
      c.font = (tight ? '700 9px ' : '700 10px ') + 'ui-monospace,monospace';
      const label = SRC(t.k)[t.cur];
      const lw = c.measureText(label).width + (tight ? 22 : 30);
      rrect(c, px - lw/2, py - 10, lw, 20, 6);
      c.fillStyle = col.panel; c.fill();
      c.strokeStyle = working ? col.warn : hue; c.lineWidth = working ? 1.7 : 1.1; c.stroke();
      /* a colour chip so one client can be followed the whole way round */
      c.fillStyle = hue;
      rrect(c, px - lw/2 + 5, py - 4, 8, 8, 2); c.fill();
      c.fillStyle = working ? col.warn : hue;
      c.fillText(label, px + (tight ? 5 : 7), py+4);
      if(working){
        c.fillStyle = col.warn; c.font = '700 8.5px ui-monospace,monospace';
        c.fillText(t.dir > 0 ? 'rewriting\u2026' : 'looking it back up\u2026',
                   px, t.dir > 0 ? py-16 : py+17);
      }
    }

    c.font = '600 9px ui-monospace,monospace'; c.fillStyle = col.dim;
    c.textAlign = 'left';
    c.fillText('each client keeps its own port at every layer \u00b7 addresses and ports are illustrative', PAD+2, h-4);
    c.textAlign = 'center';
  }

  let shown = '';
  function readouts(){
    const lead = trips[0] ? trips[0].rw : 0;
    const total = trips.reduce((a,t)=> a + t.used.filter(Boolean).length, 0);
    const key = lead + '/' + total;
    if(key === shown) return;
    shown = key;
    $('natRw').textContent = lead;
    $('natEntries').textContent = total;
  }

  /* ---- transport controls ---- */
  let running = true, rate = 1, last = performance.now();
  const RATES = [1, 2, 4];
  $('natToggle').onclick = ()=>{
    running = !running;
    $('natToggleLabel').textContent = running ? 'Pause' : 'Resume';
  };
  $('natSpeed').onclick = ()=>{
    rate = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
    $('natSpeedLabel').textContent = rate + '\u00d7';
  };
  $('natStep').onclick = ()=>{ stepAll(); readouts(); };
  const clients = $('natClients');
  clients.addEventListener('input', ()=>{
    $('natClientsVal').textContent = clients.value;
    build(+clients.value); shown = '';
  });
  build(+clients.value);
  $('natClientsVal').textContent = clients.value;

  const visible = () => !document.hidden && slide.classList.contains('on');
  (function frame(now){
    requestAnimationFrame(frame);
    const dt = Math.min(60, now-last) * rate; last = now;
    if(!visible()) return;
    fit();
    if(running) for(const t of trips) adv(t, dt);
    draw(); readouts();
  })(last);
})();

/* ============================================================
   9. PPPoE SERVER + STACKED NAT — the two problems together
   The grey frame is the wire and never changes width. Every PPPoE
   hop takes 8 bytes of it for a header; the header is stripped one
   hop later but the payload room is gone for good, which is the
   whole reason end-to-end MTU ends up at 1484 and nobody is told.
   Several clients walk it at once, because every one of them pays
   the same toll at the same two boxes.
   ============================================================ */
(function(){
  const cv = document.getElementById('pnCv');
  if(!cv) return;                             /* deck without this slide */
  const ctx = cv.getContext('2d');
  const slide = cv.closest('.slide');
  const $ = id => document.getElementById(id);

  const CSS = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  let col = {};
  function colours(){
    col = {acc2:CSS('--accent-2')||'#5AA9E6', bad:CSS('--bad')||'#F87171',
           warn:CSS('--warn')||'#FBBF24', good:CSS('--good')||'#34D399',
           dim:CSS('--dim')||'#6b7694', line:CSS('--stroke-strong')||'#2a3350',
           text:CSS('--muted')||'#9aa5bd', panel:CSS('--panel-solid')||'#0e1322'};
  }
  colours();
  new MutationObserver(colours).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});

  /* act: what this box does to the packet as it passes through.
     nat = rewrite the return address, wrap/unwrap = the PPPoE header */
  const NODES = [
    {t:'CLIENT',    s:'a laptop',                 act:[]},
    {t:'NAT #4',    s:"client's router",          act:['nat']},
    {t:'NAT #3',    s:'AP \u00b7 PPPoE client',   act:['nat','wrap']},
    {t:'PPPoE SRV', s:'reseller \u00b7 NAT #2',   act:['unwrap','nat']},
    {t:'NAT #1',    s:'modem \u00b7 PPPoE client',act:['nat','wrap']},
    {t:'CGNAT',     s:'carrier PPPoE server',     act:['unwrap','nat']},
    {t:'INTERNET',  s:'the site',                 act:[]}
  ];

  const MOVE_MS = 860, HOLD_MS = 820, HOLD_END = 1400;
  const STAGE = MOVE_MS + HOLD_MS;
  const ease = f => f < .5 ? 2*f*f : 1 - Math.pow(-2*f+2, 2)/2;

  let trips = [];
  function build(n){
    trips = [];
    for(let k = 0; k < n; k++)
      trips.push({k, i:0, mode:'hold', e:-k*STAGE, hdr:0, cuts:0, enc:0, nats:0});
  }

  function adv(t, dt){
    t.e += dt;
    if(t.mode === 'move'){
      if(t.e < MOVE_MS) return;
      t.e = 0; t.i++; t.mode = 'hold';
      for(const a of NODES[t.i].act){
        if(a === 'nat') t.nats++;
        /* the header goes on here and the payload room goes with it; the
           header comes off a hop later but the room never comes back */
        if(a === 'wrap'){ t.hdr = 1; t.cuts++; t.enc++; }
        if(a === 'unwrap') t.hdr = 0;
      }
      return;
    }
    if(t.e < (t.i === NODES.length-1 ? HOLD_END : HOLD_MS)) return;
    t.e = 0;
    if(t.i === NODES.length-1){ t.i = 0; t.hdr = 0; t.cuts = 0; t.enc = 0; t.nats = 0; }
    t.mode = 'move';
  }

  function stepAll(){
    for(const t of trips){
      const i = t.i, m = t.mode;
      let guard = 0;
      while(t.i === i && t.mode === m && guard++ < 500) adv(t, 60);
    }
  }

  let w = 0, h = 0, dpr = 1;
  function fit(){
    const r = Math.min(2, devicePixelRatio||1), cw = cv.clientWidth, ch = cv.clientHeight;
    if(cw === w && ch === h && r === dpr) return;
    w = cw; h = ch; dpr = r;
    cv.width = Math.round(cw*r); cv.height = Math.round(ch*r);
    ctx.setTransform(r,0,0,r,0,0);
  }

  const PAD = 8, CUT = 11;
  const cx = i => PAD + (i + 0.5) * (w - 2*PAD) / NODES.length;

  function rrect(c,x,y,bw,bh,r){
    c.beginPath();
    c.moveTo(x+r,y); c.arcTo(x+bw,y,x+bw,y+bh,r); c.arcTo(x+bw,y+bh,x,y+bh,r);
    c.arcTo(x,y+bh,x,y,r); c.arcTo(x,y,x+bw,y,r); c.closePath();
  }

  function draw(){
    const c = ctx, mid = h*0.60, BH = 54, BW = Math.min(112, (w-2*PAD)/NODES.length - 8);
    const TR = mid - BH/2 - 50;                 /* the packets' track */
    const FRAME = Math.min(104, (w-2*PAD)/NODES.length - 16);
    c.clearRect(0,0,w,h);
    c.textAlign = 'center';

    c.setLineDash([4,5]); c.lineWidth = 1; c.strokeStyle = col.line;
    c.beginPath(); c.moveTo(PAD,TR); c.lineTo(w-PAD,TR); c.stroke(); c.setLineDash([]);

    const busy = new Map();
    for(const t of trips) if(t.mode === 'hold' && t.e >= 0) busy.set(t.i, t);

    NODES.forEach((nd,i)=>{
      const x = cx(i) - BW/2, y = mid - BH/2, on = busy.has(i);
      const doesNat = nd.act.includes('nat');
      const pppoe = nd.act.some(a => a === 'wrap' || a === 'unwrap');
      const tone = doesNat ? col.bad : i === NODES.length-1 ? col.good : col.acc2;
      rrect(c,x,y,BW,BH,9);
      c.fillStyle = on ? (doesNat ? 'rgba(248,113,113,.16)' : 'rgba(90,169,230,.14)')
                       : 'rgba(255,255,255,.02)';
      c.fill();
      c.strokeStyle = on ? tone : col.line; c.lineWidth = on ? 1.8 : 1; c.stroke();

      c.fillStyle = on ? tone : col.text; c.font = '800 10.5px ui-monospace,monospace';
      c.fillText(nd.t, cx(i), y+20);
      c.fillStyle = col.dim; c.font = '600 8.5px ui-monospace,monospace';
      c.fillText(nd.s, cx(i), y+34);
      if(pppoe){
        c.fillStyle = on ? col.warn : col.line; c.font = '700 8px ui-monospace,monospace';
        c.fillText(nd.act.includes('wrap') ? '+8 byte header' : 'header stripped', cx(i), y+47);
      }
      if(on && nd.act.length){
        c.strokeStyle = tone; c.lineWidth = 1; c.setLineDash([2,3]);
        c.beginPath(); c.moveTo(cx(i), TR+22); c.lineTo(cx(i), y-4); c.stroke();
        c.setLineDash([]);
        c.fillStyle = tone; c.font = '700 8.5px ui-monospace,monospace';
        c.fillText(nd.act.map(a=>a==='nat'?'rewrite src':a==='wrap'?'wrap':'unwrap').join(' + '),
                   cx(i), y-9);
      }
    });

    for(let n = trips.length - 1; n >= 0; n--){
      const t = trips[n];
      if(t.mode === 'hold' && t.e < 0) continue;
      const px = t.mode === 'move'
               ? cx(t.i) + (cx(t.i+1) - cx(t.i)) * ease(t.e/MOVE_MS)
               : cx(t.i);
      const fx = px - FRAME/2, fy = TR - 13, FH = 26;
      c.setLineDash([3,3]); c.lineWidth = 1; c.strokeStyle = col.dim;
      rrect(c,fx,fy,FRAME,FH,5); c.stroke(); c.setLineDash([]);

      /* payload room only ever shrinks with the cuts; the header sits on top of
         it, so at the moment of a wrap the frame is exactly full again */
      const payW = FRAME - t.cuts*CUT;
      let bx = fx + 1;
      if(t.hdr){
        rrect(c,bx,fy+2,CUT-2,FH-4,3);
        c.fillStyle = 'rgba(251,191,36,.9)'; c.fill();
        bx += CUT;
      }
      rrect(c,bx,fy+2,payW-2,FH-4,3);
      c.fillStyle = 'rgba(90,169,230,.88)'; c.fill();
      c.fillStyle = col.panel; c.font = '800 9px ui-monospace,monospace';
      c.fillText(String(1500 - t.cuts*8), bx + (payW-2)/2, fy+17);
      if(t.cuts && !t.hdr){
        c.fillStyle = col.dim; c.font = '700 8px ui-monospace,monospace';
        c.fillText('\u2212' + t.cuts*8, fx + FRAME - t.cuts*CUT/2, fy+17);
      }
      /* name the client so one bar can be followed down the chain */
      c.fillStyle = col.dim; c.font = '700 8px ui-monospace,monospace';
      c.fillText('client ' + (t.k+1), px, fy - 6);
    }

    c.font = '600 9px ui-monospace,monospace'; c.fillStyle = col.dim;
    c.textAlign = 'left';
    c.fillText('outbound only \u00b7 the reply does all of it in reverse \u00b7 bar widths exaggerated to be visible',
               PAD+2, h-4);
    c.textAlign = 'center';
  }

  let shown = '';
  function readouts(){
    const t = trips[0]; if(!t) return;
    const key = t.cuts + '/' + t.nats + '/' + t.enc;
    if(key === shown) return;
    shown = key;
    $('pnMtu').textContent = 1500 - t.cuts*8;
    $('pnEnc').textContent = t.enc;
    $('pnNat').textContent = t.nats;
  }

  /* ---- transport controls ---- */
  let running = true, rate = 1, last = performance.now();
  const RATES = [1, 2, 4];
  $('pnToggle').onclick = ()=>{
    running = !running;
    $('pnToggleLabel').textContent = running ? 'Pause' : 'Resume';
  };
  $('pnSpeed').onclick = ()=>{
    rate = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
    $('pnSpeedLabel').textContent = rate + '\u00d7';
  };
  $('pnStep').onclick = ()=>{ stepAll(); readouts(); };
  const clients = $('pnClients');
  clients.addEventListener('input', ()=>{
    $('pnClientsVal').textContent = clients.value;
    build(+clients.value); shown = '';
  });
  build(+clients.value);
  $('pnClientsVal').textContent = clients.value;

  const visible = () => !document.hidden && slide.classList.contains('on');
  (function frame(now){
    requestAnimationFrame(frame);
    const dt = Math.min(60, now-last) * rate; last = now;
    if(!visible()) return;
    fit();
    if(running) for(const t of trips) adv(t, dt);
    draw(); readouts();
  })(last);
})();
