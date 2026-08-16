let originAddress="Rua Salvador Simões, 1213, São Paulo, SP, Brasil";
let destinationAddress="Av. Juscelino Kubitschek, 1400, São Paulo, SP, Brasil";
const WEATHER_URL="https://api.open-meteo.com/v1/forecast";
const GEOCODE_URL="https://geocoding-api.open-meteo.com/v1/search";
const ROUTE_URL="https://router.project-osrm.org/route/v1/driving/";
let map, routeLayer, markers=[], routePoints=[], forecasts=[];

const $=id=>document.getElementById(id);
const toast=msg=>{const t=$("toast");t.textContent=msg;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2300)};

function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));}

async function geocode(address){
  const queries=[address,address.replace("São Paulo, SP, Brasil","São Paulo, SP"),address.replace("Av. Juscelino Kubitschek","Av. Presidente Juscelino Kubitschek")];
  for(const q of queries){
    try{
      const url="https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=br&addressdetails=1&q="+encodeURIComponent(q);
      const r=await fetch(url,{headers:{"Accept":"application/json"}});
      if(!r.ok) continue;
      const results=await r.json();
      if(results?.length){
        const num=(q.match(/\b(\d{3,5})\b/)||[])[1];
        const exact=results.find(x=>num && String(x.address?.house_number||"")===num)||results[0];
        return {lat:+exact.lat,lon:+exact.lon,name:exact.display_name};
      }
    }catch(e){console.warn("Falha ao localizar",q,e)}
  }
  throw new Error("Não consegui localizar um dos endereços. Confira o endereço e tente novamente.");
}

async function getRoute(a,b){
  const url=ROUTE_URL+`${a.lon},${a.lat};${b.lon},${b.lat}?overview=full&geometries=geojson&steps=false`;
  const r=await fetch(url); if(!r.ok) throw new Error("Falha ao calcular rota");
  const j=await r.json(); if(j.code!=="Ok"||!j.routes?.[0]) throw new Error("Não foi possível encontrar uma rota de bicicleta.");
  return j.routes[0];
}

function getTripMinutes(){const v=parseInt($("tripDuration").value,10);return Number.isFinite(v)&&v>0?v:30;}
function updateRouteUI(){ $("duration").textContent=getTripMinutes()+" min"; }
function updateAddressUI(){
  const points=document.querySelectorAll(".route-point");
  points[0].querySelector("strong").textContent=originAddress.split(", São Paulo")[0];
  points[1].querySelector("strong").textContent=destinationAddress.split(", São Paulo")[0];
}

function sampleLine(coords,n=7){
  const out=[]; for(let i=0;i<n;i++){const idx=Math.round(i*(coords.length-1)/(n-1));out.push(coords[idx]);} return out;
}

async function getWeather(points,tripDate,departure){
  const lats=points.map(p=>p[1]).join(",");
  const lons=points.map(p=>p[0]).join(",");
  const url=WEATHER_URL+"?latitude="+lats+"&longitude="+lons+
    "&hourly=precipitation_probability,precipitation,rain,showers,weather_code,temperature_2m,wind_speed_10m"+
    "&start_date="+encodeURIComponent(tripDate)+"&end_date="+encodeURIComponent(tripDate)+"&timezone=America%2FSao_Paulo";
  const r=await fetch(url); if(!r.ok) throw new Error("Falha na previsão meteorológica");
  const raw=await r.json();
  const arr=Array.isArray(raw)?raw:[raw];
  const dep=new Date(tripDate+"T"+departure+":00");
  const result=[];
  for(let i=0;i<points.length;i++){
    const w=arr[i];
    let best=0,bestDiff=Infinity;
    w.hourly.time.forEach((t,k)=>{const d=Math.abs(new Date(t).getTime()-dep.getTime()-((getTripMinutes()*i/(points.length-1))*60000));if(d<bestDiff){bestDiff=d;best=k;}});
    result.push({
      pct:w.hourly.precipitation_probability[best]??0,
      precip:w.hourly.precipitation[best]??0,
      rain:w.hourly.rain[best]??0,
      showers:w.hourly.showers[best]??0,
      code:w.hourly.weather_code[best]??0,
      temp:w.hourly.temperature_2m[best],
      wind:w.hourly.wind_speed_10m[best]
    });
  }
  return result;
}

function riskClass(p){return p>=70?"vhigh":p>=50?"high":p>=25?"med":"low"}
function riskLabel(p){return p>=70?"Muito alto":p>=50?"Alto":p>=25?"Moderado":"Baixo"}
function weatherIcon(code,p){
  if(p>=50||[61,63,65,80,81,82,95,96,99].includes(code)) return "🌧️";
  if([51,53,55,56,57].includes(code)) return "🌦️";
  if([1,2,3].includes(code)) return "⛅";
  return "☀️";
}
function timeAt(i){
  const base=$("departure").value.split(":").map(Number);
  const d=new Date($("tripDate").value+"T00:00:00");
  d.setHours(base[0],base[1]+Math.round(getTripMinutes()*i/(forecasts.length-1)),0,0);
  return d.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
}
function setupDate(){
  const input=$("tripDate");
  const today=new Date();
  const iso=d=>d.toISOString().slice(0,10);
  input.min=iso(today);
  const max=new Date(today); max.setDate(max.getDate()+15); input.max=iso(max);
  if(!input.value) input.value=iso(today);
}

function renderForecast(){
  const max=Math.max(...forecasts.map(x=>x.pct),0);
  $("riskPct").textContent=max+"%";
  $("riskLabel").textContent=riskLabel(max);
  $("riskSub").textContent=max<25?"Probabilidade baixa":max<50?"Probabilidade moderada": "Probabilidade elevada";
  $("weatherIcon").textContent=weatherIcon(forecasts[Math.floor(forecasts.length/2)].code,max);
  $("riskText").textContent=max>=70?"Chuva forte provável em parte importante do percurso. Evite sair nesse horário.":max>=50?"Chuva provável no trajeto. Se precisar sair, leve proteção.":max>=25?"Há chance de chuva em parte do trajeto. Vale levar capa de chuva.":"Baixa chance de chuva durante o percurso.";
  $("timeline").innerHTML=forecasts.map((x,i)=>`<div class="row">
    <div><div class="time">${timeAt(i)}</div><div class="place">${i===0?"Saída":i===forecasts.length-1?"Chegada":"Trecho "+i}</div></div>
    <div class="bar ${riskClass(x.pct)}"></div>
    <div class="chance">${x.pct}%</div>
    <div class="detail">${Math.round(x.temp)}°C<br>${Math.round(x.wind)} km/h</div>
  </div>`).join("");
  $("recommendation").textContent=max>=70?"Evite este horário":max>=50?"Leve capa de chuva":"Pode sair sem preocupação com chuva";
  $("bestTime").textContent="Previsão baseada no horário escolhido e nos pontos do trajeto.";
  $("updated").textContent="Atualizado "+new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
}

function renderMap(route){
  if(!map) map=L.map("map",{zoomControl:false});
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap contributors"}).addTo(map);
  if(routeLayer) routeLayer.clearLayers();
  markers.forEach(m=>m.remove());markers=[];
  const coords=route.geometry.coordinates.map(c=>[c[1],c[0]]);
  routeLayer=L.layerGroup().addTo(map);
  for(let i=0;i<coords.length-1;i++){
    const a=coords[i],b=coords[i+1];
    const risk=forecasts[Math.min(forecasts.length-1,Math.floor(i/(coords.length-1)*forecasts.length))]?.pct??0;
    L.polyline([a,b],{color:risk>=70?"#ed4c4c":risk>=50?"#f27822":risk>=25?"#f0ad18":"#19b976",weight:6,opacity:.9}).addTo(routeLayer);
  }
  const start=coords[0],end=coords[coords.length-1];
  markers.push(L.marker(start).addTo(map).bindPopup("<b>Saída</b><br>"+esc(originAddress)));
  markers.push(L.marker(end).addTo(map).bindPopup("<b>Chegada</b><br>"+esc(destinationAddress)));
  map.fitBounds(L.latLngBounds(coords),{padding:[20,20]});
  $("mapStatus").textContent=(route.distance/1000).toFixed(1)+" km";
}

async function findBestTime(){
  const btn=$("bestTimeBtn");
  const result=$("bestTimeResult");
  if(!routePoints.length){
    toast("Aguarde o carregamento do trajeto.");
    return;
  }

  const date=$("tripDate").value;
  const original=$("departure").value;
  if(!date || !original){
    toast("Informe a data e o horário de saída.");
    return;
  }

  btn.disabled=true;
  btn.textContent="⏳ Analisando…";
  result.style.display="block";
  result.innerHTML="Analisando os próximos 90 minutos…";

  try{
    const [h,m]=original.split(":").map(Number);
    const baseMinutes=h*60+m;
    const candidates=[];

    for(let offset=0;offset<=90;offset+=10){
      const total=baseMinutes+offset;
      if(total>=24*60) break;
      const hh=String(Math.floor(total/60)).padStart(2,"0");
      const mm=String(total%60).padStart(2,"0");
      const t=hh+":"+mm;

      const w=await getWeather(routePoints,date,t);
      const max=Math.max(...w.map(x=>Number(x.pct)||0),0);
      const avg=w.reduce((s,x)=>s+(Number(x.pct)||0),0)/w.length;
      const rain=w.reduce((s,x)=>s+(Number(x.precip)||0),0);

      candidates.push({t,max,avg,rain,w});
    }

    candidates.sort((a,b)=>
      a.max-b.max ||
      a.avg-b.avg ||
      a.rain-b.rain
    );

    const best=candidates[0];
    $("departure").value=best.t;
    forecasts=best.w;
    renderForecast();

    result.innerHTML=`✨ <b>Melhor horário: ${best.t}</b><br>
      Menor risco entre ${original} e ${candidates[candidates.length-1].t}.
      Risco máximo estimado: <b>${Math.round(best.max)}%</b>.`;

    toast("Melhor horário encontrado: "+best.t);
  }catch(e){
    console.error(e);
    result.innerHTML="Não foi possível calcular o melhor horário. Tente novamente.";
    toast("Erro ao calcular o melhor horário.");
  }finally{
    btn.disabled=false;
    btn.textContent="✨ Melhor horário";
  }
}

async function load(){
  try{
    $("refresh").disabled=true;$("refresh").textContent="Consultando…";
    const [a,b]=await Promise.all([geocode(originAddress),geocode(destinationAddress)]);
    const route=await getRoute(a,b);
    $("distance").textContent=(route.distance/1000).toFixed(1)+" km";
    routePoints=sampleLine(route.geometry.coordinates,7);
    forecasts=await getWeather(routePoints,$("tripDate").value,$("departure").value);
    renderForecast();renderMap(route);
    toast("Previsão real atualizada.");
  }catch(e){
    console.error(e);toast(e.message||"Não foi possível atualizar.");
    $("timeline").innerHTML=`<div class="loading">Erro ao atualizar. Verifique sua conexão e tente novamente.</div>`;
  }finally{$("refresh").disabled=false;$("refresh").textContent="↻ Atualizar";}
}

$("refresh").addEventListener("click",load);
$("tripDuration").addEventListener("change",()=>{updateRouteUI();load();});
$("swapRoute").addEventListener("click",()=>{
  const t=originAddress;
  originAddress=destinationAddress;
  destinationAddress=t;
  updateAddressUI();
  load();
  toast("Percurso invertido para a volta.");
});
$("departure").addEventListener("change",load);
$("tripDate").addEventListener("change",load);
$("mapNav").addEventListener("click",()=>document.querySelector(".map-card").scrollIntoView({behavior:"smooth"}));
$("bestNav").addEventListener("click",()=>findBestTime());
$("bestTimeBtn").addEventListener("click",()=>findBestTime());
$("reloadNav").addEventListener("click",load);
$("settingsBtn").addEventListener("click",()=>toast("Configurações personalizadas entram na próxima versão."));
setupDate();
updateAddressUI();
updateRouteUI();
load();
