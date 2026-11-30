"use strict";

// 1. TERMINAL DATABASE
// Coordinates are WGS84 decimal degrees: la = latitude, lo = longitude.
// Unpad campus coordinate corrected from the university route/map page.
// Terminal Cicaheum coordinate corrected from its published coordinate listing.
// Other Jatinangor stop/pool coordinates were retained from the original file;
// verify them against field GPS/OSM before using this as a live public safety service.

const T = [
  // JATINANGOR
  {n:"Jatos (Jatinangor Town Square) Halte",la:-6.9340094,lo:107.7712516,s:"open",c:"Medium",v:"Angkot Cileunyi-Jatinangor · 3 min",seats:14},
  {n:"Halte Gerbang Utama Unpad",la:-6.9323725,lo:107.7731591,s:"open",c:"High",v:"DAMRI Dipatiukur / Elang · 4 min",seats:7},
  {n:"Halte Gerbang ITB Jatinangor",la:-6.9341825,lo:107.7683814,s:"open",c:"Low",v:"Shuttle ITB / Angkot · 5 min",seats:16},
  {n:"Halte IKOPIN / IPDN A",la:-6.9355515,lo:107.765193,s:"open",c:"Low",v:"Angkot Majalaya-Cicalengka · 4 min",seats:19},
  {n:"IPDN B",la:-6.9358177,lo:107.7651125,s:"open",c:"Low",v:"Angkot Majalaya-Cicalengka · 4 min",seats:19},
  {n:"Pool Travel Cikuda Jatinangor",la:-6.9333253,lo:107.7737468,s:"open",c:"Medium",v:"...",seats:0},

  {n:"Pangkalan Angkot Unpad",la:-6.9312462,lo:107.7758092,s:"open",c:"Medium",v:"Angkot Biru/Hijau · 2 min",seats:22},

//  {n:"Simpang Krystal / Unpad Bawah",la:-6.9280,lo:107.7715,s:"busy",c:"High",v:"Ojek Online / Angkot · 2 min",seats:8},

//  {n:"Halte PPK / Unpad Lama",la:-6.9230,lo:107.7750,s:"open",c:"Low",v:"Campus Shuttle · 6 min",seats:15},

//  {n:"Ciseke Bus & Shuttle Spot",la:-6.9325,lo:107.7650,s:"open",c:"Medium",v:"Student Shuttle · 8 min",seats:10},

//  {n:"Simpang Cileunyi (Tol Access)",la:-6.9422,lo:107.7524,s:"busy",c:"High",v:"Trans Metro Pasundan · 6 min",seats:18},

  // BANDUNG REGENCY
//  {n:"Stasiun Rancaekek",la:-6.9650,lo:107.75583,s:"open",c:"Low",v:"KA Lokal Bandung Raya · 9 min",seats:28},

//  {n:"Terminal Cileunyi",la:-6.939795,lo:107.753497,s:"open",c:"Medium",v:"Intercity Bus / Angkot · 7 min",seats:13},

  // BANDUNG CITY
{n:"Stasiun Bandung",la:-6.91417,lo:107.60250,s:"busy",c:"High",v:"KA Lokal · 6 min",seats:9},

{n:"Terminal Leuwipanjang",la:-6.94544,lo:107.59401,s:"open",c:"Low",v:"Bus DAMRI · 4 min",seats:24},

{n:"Terminal Cicaheum",la:-6.9023037,lo:107.65682,s:"open",c:"Medium",v:"Bus 5 · 7 min",seats:12},

{n:"Stasiun Kiaracondong",la:-6.92477111,lo:107.64628000,s:"open",c:"Low",v:"KA · 10 min",seats:20},

{n:"Terminal Ledeng",la:-6.8591694,lo:107.595111,s:"closed",c:"Closed",v:"Reopens 6 AM",seats:0},

{n:"Terminal Dago",la:-6.8845,lo:107.6133,s:"open",c:"Low",v:"Angkot · 3 min",seats:6},

{n:"Pool DAMRI Dipatiukur",la:-6.8920,lo:107.6170,s:"open",c:"Medium",v:"DAMRI Jatinangor Corridor · 5 min",seats:15}
];


// 2. APPLICATION STATE
const base = [];
let Z = [];
let me = {la:-6.9309424,lo:107.7686691};
let report = false;
let routeLine = null;
let routeReq = 0;
let currentBest = null;
const card = document.getElementById("card");

function updateCoordinates(){
  document.getElementById("coordinates").innerHTML =
    `Lat: ${me.la.toFixed(7)}<br>` +
    `Lon: ${me.lo.toFixed(7)}`;
}

// 3. MAP
const map = L.map("map",{zoomControl:false}).setView([-6.9339562,107.7700746],14);
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{
  maxZoom:19,attribution:"© OpenStreetMap contributors"
}).addTo(map);
const G = L.layerGroup().addTo(map);

// 4. GEOGRAPHICAL UTILITIES
const hav = (a,b) => {
  const R=6371000, f=x=>x*Math.PI/180;
  const dl=f(b.la-a.la), dn=f(b.lo-a.lo);
  const h=Math.sin(dl/2)**2+
    Math.cos(f(a.la))*Math.cos(f(b.la))*Math.sin(dn/2)**2;
  return 2*R*Math.asin(Math.sqrt(h));
};
const inZone = p => Z.find(z=>hav(p,z)<z.r);
function reset(){Z=base.map(z=>({...z}));report=false;}

// 5. VALHALLA POLYLINE6 DECODER
function decodePoly6(str){
  let index=0,lat=0,lng=0;
  const coords=[];
  while(index<str.length){
    let b,shift=0,result=0;
    do{b=str.charCodeAt(index++)-63;result|=(b&0x1f)<<shift;shift+=5;}while(b>=0x20);
    lat+=(result&1)?~(result>>1):(result>>1);
    shift=0;result=0;
    do{b=str.charCodeAt(index++)-63;result|=(b&0x1f)<<shift;shift+=5;}while(b>=0x20);
    lng+=(result&1)?~(result>>1):(result>>1);
    coords.push([lat*1e-6,lng*1e-6]);
  }
  return coords;
}

// 6. FILTER TERMINALS
function getCandidates(){
  return T.map((t,index)=>({t,index,zone:inZone(t)}))
    .filter(o=>o.t.s!=="closed"&&!o.zone);
}

// 7. WALKING MATRIX: one origin to all candidates
async function getWalkingMatrix(candidates){
  const payload={
    sources:[{lat:me.la,lon:me.lo}],
    targets:candidates.map(({t})=>({lat:t.la,lon:t.lo})),
    costing:"pedestrian",
    units:"kilometers"
  };
  const url="https://valhalla1.openstreetmap.de/sources_to_targets?json="+
    encodeURIComponent(JSON.stringify(payload));
  const response=await fetch(url);
  if(!response.ok)throw new Error("Valhalla matrix unavailable");
  const data=await response.json();
  const matrix=data.sources_to_targets;
  if(!Array.isArray(matrix))throw new Error("Invalid matrix response");

  // Valhalla matrix responses are normally nested by source.
  const row=Array.isArray(matrix[0])?matrix[0]:matrix;
  return candidates.map((candidate,i)=>{
    const result=Array.isArray(matrix[0])
      ?row[i]
      :matrix.find(x=>x.to_index===i&&x.from_index===0);
    return {
      ...candidate,
      distance:result?.distance==null?Infinity:result.distance*1000,
      duration:result?.time==null?Infinity:result.time
    };
  }).filter(x=>Number.isFinite(x.distance)&&Number.isFinite(x.duration));
}

// 8. OSRM FOOT FALLBACK, batched to avoid a burst of requests
async function getFallbackMatrix(candidates){
  const results=[],batchSize=5;
  for(let i=0;i<candidates.length;i+=batchSize){
    const batch=candidates.slice(i,i+batchSize);
    const batchResults=await Promise.all(batch.map(async candidate=>{
      try{
        const {t}=candidate;
        const url=`https://routing.openstreetmap.de/routed-foot/route/v1/foot/`+
          `${me.lo},${me.la};${t.lo},${t.la}?overview=false`;
        const response=await fetch(url);
        if(!response.ok)return null;
        const data=await response.json();
        const route=data.routes?.[0];
        if(!route)return null;
        return {...candidate,distance:route.distance,duration:route.duration};
      }catch(error){
        console.warn("Fallback route failed:",error);
        return null;
      }
    }));
    results.push(...batchResults.filter(Boolean));
  }
  return results;
}

// 9. DETAILED ROUTE GEOMETRY
async function getWalkingRoute(destination){
  const payload={
    locations:[
      {lat:me.la,lon:me.lo},
      {lat:destination.la,lon:destination.lo}
    ],
    costing:"pedestrian",
    shape_format:"polyline6"
  };
  const url="https://valhalla1.openstreetmap.de/route?json="+
    encodeURIComponent(JSON.stringify(payload));

  // Primary: Valhalla
  try{
    const response=await fetch(url);
    if(!response.ok)throw new Error("Valhalla route unavailable");
    const data=await response.json();
    const leg=data.trip?.legs?.[0];
    if(!leg?.shape)throw new Error("Missing route geometry");
    return {
      points:decodePoly6(leg.shape),
      distance:data.trip.summary.length*1000,
      duration:data.trip.summary.time
    };
  }catch(error){
    console.warn("Valhalla route failed:",error);
  }

  // Backup: OSRM Foot
  const fallbackURL=`https://routing.openstreetmap.de/routed-foot/route/v1/foot/`+
    `${me.lo},${me.la};${destination.lo},${destination.la}`+
    `?overview=full&geometries=geojson`;
  const response=await fetch(fallbackURL);
  if(!response.ok)throw new Error("Both routing services unavailable");
  const data=await response.json();
  const route=data.routes?.[0];
  if(!route)throw new Error("No pedestrian route found");
  return {
    points:route.geometry.coordinates.map(([lon,lat])=>[lat,lon]),
    distance:route.distance,
    duration:route.duration
  };
}

// 10. CARD AND CONTROLS
function show(content){
  card.innerHTML=content+`
    <div class="row">
      <button id="gp">📡 My GPS</button>
      <button id="rp" class="${report?'on':''}">${report?'Tap map…':'🚨 Report'}</button>
      <button id="bl" class="pri">Block nearest</button>
      <button id="rs">Reset</button>
    </div>
    <p style="font-size:12px">Tap the map to move yourself · Zoom out to view Jatinangor-Bandung corridor.</p>`;

  document.getElementById("gp").onclick=()=>{
    if(!navigator.geolocation){alert("GPS is not supported by this browser.");return;}
    navigator.geolocation.getCurrentPosition(
      p=>{
        me={la:p.coords.latitude,lo:p.coords.longitude};
        map.setView([me.la,me.lo],16);
        draw();
      },
      ()=>alert("GPS unavailable. Check location permission and try again."),
      {enableHighAccuracy:true,timeout:15000,maximumAge:10000}
    );
  };

  document.getElementById("rp").onclick=()=>{report=!report;draw();};

  document.getElementById("bl").onclick=()=>{
    if(!currentBest){alert("No reachable terminal selected yet.");return;}
    Z.push({
      t:"danger",la:currentBest.t.la,lo:currentBest.t.lo,
      r:50,why:"Reported blockage"
    });
    draw();
  };

  document.getElementById("rs").onclick=()=>{reset();draw();};
}

// 11. RESULT CARD
function updateCard(best,alternatives,m,min){
  const distance=m>=1000?(m/1000).toFixed(2)+" km":m+" m";
  let content=`
    <h2>📍 ${best.t.n}</h2>
    <p>${distance} · ${min} min walk · Crowd: ${best.t.c}</p>
    <p class="ok">Next: ${best.t.v} · ${best.t.seats} seats</p>`;
  if(alternatives.length){
    content+=`<p>${alternatives.length} other reachable terminal(s) available.</p>`;
  }
  show(content);
}

// 12. MAIN ROUTING
async function draw(){
  const reqId=++routeReq;
  currentBest=null;
  G.clearLayers();
  routeLine=null;

  // Danger/restriction zones
  Z.forEach(z=>{
    const d=z.t==="danger",col=d?"#ff3b4e":"#ff8a3d";
    L.circle([z.la,z.lo],{
      radius:z.r,color:col,weight:2,fillColor:col,
      fillOpacity:d?.35:.25,dashArray:d?"6 5":null
    }).bindTooltip((d?"⚠ ":"🚗 ")+z.why,{className:"zl"}).addTo(G);
  });

  // Terminal markers
  T.forEach(t=>{
    const col=t.s==="closed"?"#ff3b4e":t.s==="busy"?"#facc15":"#2cff9a";
    const marker=L.marker([t.la,t.lo],{
      icon:L.divIcon({
        className:"",
        html:`<div class="pin" style="background:${col};color:${col}"></div>`,
        iconSize:[16,16]
      })
    }).bindTooltip(t.n,{
      permanent:map.getZoom()>=13,direction:"top",
      offset:[0,-8],className:"tl"
    }).addTo(G);
    marker._terminalLabel=true;
  });

  // User marker
  L.marker([me.la,me.lo],{
    icon:L.divIcon({
      className:"",html:'<div class="me"></div>',iconSize:[16,16]
    })
  }).addTo(G);

  const candidates=getCandidates();
  if(!candidates.length){
    show(`<h2>No available terminals</h2><p class="warn">All terminals are closed or inside reported danger zones.</p>`);
    return;
  }

  show(`<h2><span class="status loading"></span>Finding nearest walkable terminal...</h2><p>Calculating pedestrian-network distances.</p>`);

  let ranked;
  try{
    ranked=await getWalkingMatrix(candidates);
  }catch(error){
    console.warn("Valhalla matrix failed:",error);
    if(reqId!==routeReq)return;
    show(`<h2><span class="status loading"></span>Trying backup routing service...</h2><p>Valhalla is currently unavailable.</p>`);
    try{
      ranked=await getFallbackMatrix(candidates);
    }catch(fallbackError){
      console.error(fallbackError);
      if(reqId!==routeReq)return;
      show(`<h2>Routing unavailable</h2><p class="warn">Could not calculate pedestrian routes. Try again later.</p>`);
      return;
    }
  }

  if(reqId!==routeReq)return;

  ranked.sort((a,b)=>a.distance-b.distance);
  const best=ranked[0];

  if(!best){
    show(`<h2>No reachable terminal</h2><p class="warn">No pedestrian route was found to any available terminal.</p>`);
    return;
  }

  currentBest=best;

  // Temporary straight connector while route geometry loads.
  routeLine=L.polyline([[me.la,me.lo],[best.t.la,best.t.lo]],{
    color:"#38bdf8",weight:4,dashArray:"8 8"
  }).addTo(G);

  try{
    const route=await getWalkingRoute(best.t);
    if(reqId!==routeReq)return;

    if(routeLine)G.removeLayer(routeLine);
    routeLine=L.polyline(route.points,{
      color:"#38bdf8",weight:5,opacity:.95
    }).addTo(G);

    updateCard(
      best,ranked.slice(1),
      Math.round(route.distance),
      Math.max(1,Math.round(route.duration/60))
    );
  }catch(error){
    console.error("Route geometry failed:",error);
    if(reqId!==routeReq)return;

    // Matrix distance remains valid even if route geometry fails.
    updateCard(
      best,ranked.slice(1),
      Math.round(best.distance),
      Math.max(1,Math.round(best.duration/60))
    );

    // Keep the temporary connector but label it honestly.
    show(`
      <h2>📍 ${best.t.n}</h2>
      <p>${Math.round(best.distance)} m · ${Math.max(1,Math.round(best.duration/60))} min walk</p>
      <p class="warn">Detailed route geometry unavailable. Dashed line is a direct connector, not a walking path.</p>
    `);
  }
}

// 13. MAP INTERACTION
map.on("click",e=>{
  const p={la:e.latlng.lat,lo:e.latlng.lng};

  if(report){
    Z.push({t:"danger",...p,r:100,why:"Reported by user"});
    report=false;
  }else{
    me=p;
    updateCoordinates();
  }

  draw();
});

// Update only tooltip visibility on zoom. Do not rerun routing.
map.on("zoomend",()=>{
  G.eachLayer(layer=>{
    if(layer._terminalLabel){
      if(map.getZoom()>=13)layer.openTooltip();
      else layer.closeTooltip();
    }
  });
});

// 14. START
reset();
draw();
