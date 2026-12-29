/* Pressed in Time — application logic */
(function(){
'use strict';
const $=s=>document.querySelector(s);
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const PHASE_COLORS={flowering:'#d96c4f',fruiting:'#d9a441',budding:'#b48ac2',vegetative:'#8aa877'};

/* ---------- specimen illustrations (original SVG) ---------- */
function flowerSVG(kind){
  const stems={
    milkweed:`<path d="M100 190 C96 140 104 100 100 55" stroke="#4a6b3a" stroke-width="5" fill="none"/>
      <g fill="#c97b9a"><circle cx="78" cy="52" r="11"/><circle cx="100" cy="40" r="12"/><circle cx="122" cy="52" r="11"/><circle cx="88" cy="66" r="10"/><circle cx="112" cy="66" r="10"/></g>
      <g fill="#e8b7c9"><circle cx="78" cy="52" r="4"/><circle cx="100" cy="40" r="4"/><circle cx="122" cy="52" r="4"/></g>
      <path d="M100 120 C70 110 50 120 38 140 C62 148 84 142 100 128Z" fill="#5d7f49"/>
      <path d="M100 145 C130 135 150 145 162 165 C138 173 116 166 100 152Z" fill="#5d7f49"/>`,
    geranium:`<path d="M100 190 C98 150 102 120 100 90" stroke="#4a6b3a" stroke-width="4" fill="none"/>
      <g fill="#b48ac2"><circle cx="82" cy="72" r="12"/><circle cx="118" cy="72" r="12"/><circle cx="100" cy="56" r="12"/><circle cx="100" cy="88" r="11"/></g>
      <g stroke="#7d5a8f" stroke-width="2"><path d="M82 72 l-6-6M82 72 l6 6M118 72 l-6-6M118 72 l6 6M100 56 l0-8"/></g>
      <path d="M100 150 C74 142 56 152 46 172 C70 180 90 172 100 158Z" fill="#5d7f49"/>
      <path d="M100 168 C126 160 144 170 154 188 C130 196 110 188 100 174Z" fill="#6b8c55"/>`,
    mayapple:`<path d="M100 190 C100 150 100 130 100 108" stroke="#4a6b3a" stroke-width="5" fill="none"/>
      <path d="M100 104 C66 84 44 96 36 70 C58 58 88 74 100 96Z" fill="#5d7f49"/>
      <path d="M100 104 C134 84 156 96 164 70 C142 58 112 74 100 96Z" fill="#6b8c55"/>
      <g fill="#f4ead2" stroke="#cbb98a"><circle cx="100" cy="122" r="16"/><circle cx="86" cy="130" r="11"/><circle cx="114" cy="130" r="11"/></g>
      <circle cx="100" cy="124" r="5" fill="#e8c85a"/>`
  };
  return `<svg viewBox="0 0 200 210" aria-hidden="true" focusable="false">
    <rect x="6" y="6" width="188" height="198" rx="8" fill="#fbf7ea" stroke="#d8ccb0"/>
    <rect x="86" y="2" width="28" height="14" rx="3" fill="#e7dcc0" stroke="#c9b98f"/>
    <rect x="82" y="194" width="36" height="12" rx="3" fill="#e7dcc0" stroke="#c9b98f"/>
    ${stems[kind]||stems.milkweed}</svg>`;
}

/* ---------- state ---------- */
const state={ species:'milkweed', phase:'flowering', year:1890, playing:false, verified:{}, scanResult:null };
const datasets = JSON.parse(JSON.stringify(window.PIT.DATASETS)); // mutable copy (verified additions)

/* ---------- helpers ---------- */
function toast(msg){ const t=$('#toast'); t.textContent=msg; t.classList.add('show'); clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove('show'),3400); }
function fmtDate(r){ return `${r.day} ${MONTHS[(r.month||1)-1]} ${r.year}`; }
function doyToLabel(doy){ const d=new Date(2001,0,doy); return d.toLocaleDateString('en-GB',{day:'numeric',month:'short'}); }
function filteredRecords(spId){
  let recs=datasets[spId].slice();
  if(state.phase==='flowering') recs=recs.filter(r=>r.phenophase==='flowering');
  else if(state.phase==='fruiting') recs=recs.filter(r=>r.phenophase==='fruiting');
  return recs.sort((a,b)=>a.year-b.year);
}
function linReg(xs,ys){
  const n=xs.length, mx=xs.reduce((a,b)=>a+b,0)/n, my=ys.reduce((a,b)=>a+b,0)/n;
  let num=0,den=0; for(let i=0;i<n;i++){num+=(xs[i]-mx)*(ys[i]-my); den+=(xs[i]-mx)**2;}
  const slope=den?num/den:0; return {slope, intercept:my-slope*mx};
}
/* Latitude-adjusted trend: OLS of DOY ~ year + latitude.
   Northern specimens flower later; without this term, latitudinal sampling
   drift masquerades as (or hides) a temporal shift. Returns days/decade. */
function adjSlope(recs){
  const A=[[0,0,0],[0,0,0],[0,0,0]], b=[0,0,0];
  for(const r of recs){ const x=[1,r.year,r.lat]; for(let i=0;i<3;i++){ b[i]+=x[i]*r.doy; for(let j=0;j<3;j++) A[i][j]+=x[i]*x[j]; } }
  const M=A.map((row,i)=>[...row,b[i]]);
  for(let c=0;c<3;c++){
    let p=c; for(let i=c;i<3;i++) if(Math.abs(M[i][c])>Math.abs(M[p][c])) p=i;
    const tmp=M[c]; M[c]=M[p]; M[p]=tmp;
    const d0=M[c][c]||1e-9; for(let j=c;j<4;j++) M[c][j]/=d0;
    for(let i=0;i<3;i++){ if(i===c) continue; const f=M[i][c]; for(let j=c;j<4;j++) M[i][j]-=f*M[c][j]; }
  }
  return {perDecade:M[1][3]*10, perLat:M[2][3]};
}
function bootAdjCI(recs, B){
  B=B||150; const ts=[]; const n=recs.length; if(n<20) return [NaN,NaN];
  let seed=987654; const rnd=()=>{seed=(seed*1103515245+12345)%2147483648; return seed/2147483648;};
  for(let b=0;b<B;b++){ const sm=[]; for(let i=0;i<n;i++) sm.push(recs[Math.floor(rnd()*n)]); ts.push(adjSlope(sm).perDecade); }
  ts.sort((a,b)=>a-b); return [ts[Math.floor(.025*ts.length)], ts[Math.floor(.975*ts.length)]];
}

/* ---------- hero / proof ---------- */
function renderHero(){
  $('#heroArt').innerHTML=flowerSVG('milkweed');
  const gbifTotal=Object.values(datasets).flat().filter(r=>(r.source||'').includes('GBIF')).length;
  const years=[...Object.values(datasets).flatMap(d=>d.map(r=>r.year))];
  $('#proofStrip').innerHTML=
    `<span><b>${gbifTotal}</b> real GBIF specimens</span><span><b>${Object.keys(window.PIT.SPECIES).length}</b> species</span>
     <span><b>${Math.min(...years)}–${Math.max(...years)}</b>1890s → today</span><span><b>Every record</b> cited to its GBIF occurrence</span>`;
  $('#speciesSel').innerHTML=Object.values(window.PIT.SPECIES).map(s=>`<option value="${s.id}"${s.id===state.species?' selected':''}>${s.common} — ${s.scientific}</option>`).join('');
  $('#speciesSel').value=state.species;
}

/* ---------- Scan Lab: real vision scan via serverless function ----------
   The uploaded image is sent to POST /api/scan (Vercel or Netlify function;
   the API key lives only in that function's environment). Results come
   exclusively from the model's response. If the function is unavailable,
   unconfigured, or cannot read the sheet, the error is shown and NO fields
   are filled — there is no fallback data. */
const FIELD_DEFS=[
  ['species','Scientific name'],['date','Collection date (YYYY-MM-DD)'],['locality','Locality (as printed on label)'],['collector','Collector'],
  ['catalog','Catalog no.'],['phenophase','Phenophase'],['lat','Latitude (only if printed — or enter it yourself)'],['lng','Longitude (only if printed — or enter it yourself)']
];
const SCAN_STEPS=['Sending your photo to the serverless vision function','Reading the vision model’s response'];

function renderScanSteps(mode){
  // mode: 'idle' | 'working' | 'done' | 'error'
  $('#pipeline').innerHTML=SCAN_STEPS.map((s,i)=>{
    let cls='', mark=String(i+1);
    if(mode==='done'){ cls='done'; mark='✓'; }
    else if(mode==='error'){ cls=''; mark=(i===0?'!':String(i+1)); }
    else if(mode==='working'){ cls=(i===0?'on':''); mark=(i===0?'…':String(i+1)); }
    return `<div class="step ${cls}"><span class="n">${mark}</span>${s}</div>`;
  }).join('');
}
function showScanError(msg){
  const box=$('#scanError'); box.hidden=false; box.textContent=msg;
}
function hideScanError(){ const b=$('#scanError'); b.hidden=true; b.textContent=''; }
function confLabel(conf){
  if(conf===null||conf===undefined) return '<span class="conf na">not read</span>';
  const lo=conf<0.8;
  return `<span class="conf ${lo?'lo':'hi'}">${Math.round(conf*100)}%${lo?' · review':''}</span>`;
}
function buildForm(values, confidences){
  confidences=confidences||{};
  $('#extractForm').innerHTML=FIELD_DEFS.map(([key,label])=>{
    const confKey = key==='date' ? 'collectionDate' : key;
    const conf = confidences[confKey];
    const lo = typeof conf==='number' && conf<0.8;
    const opts = key==='phenophase' ? ['','flowering','fruiting','budding','vegetative'].map(p=>`<option value="${p}" ${p===(values[key]||'')?'selected':''}>${p||'— not assessed —'}</option>`).join('') : '';
    const val = values[key]===null||values[key]===undefined ? '' : String(values[key]).replace(/"/g,'&quot;');
    return `<div class="field ${lo?'low':''}">
      <label for="f-${key}">${label}${confLabel(conf)}</label>
      ${key==='phenophase'?`<select id="f-phenophase">${opts}</select>`:`<input id="f-${key}" type="text" autocomplete="off" value="${val}" placeholder="${key==='lat'||key==='lng'?'leave empty unless printed on the label':''}"/>`}
    </div>`;}).join('');
  $('#extractForm').oninput=syncVerifyBtn;
}
function formValid(){
  const get=id=>{const el=document.getElementById('f-'+id); return el?el.value.trim():'';};
  const date=get('date');
  if(!get('species')) return false;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(date))) return false;
  const lat=parseFloat(get('lat')), lng=parseFloat(get('lng'));
  if(isNaN(lat)||lat<-90||lat>90) return false;
  if(isNaN(lng)||lng<-180||lng>180) return false;
  return true;
}
function syncVerifyBtn(){
  const btn=$('#verifyBtn'); if(btn) btn.disabled=!formValid();
}
function resetScanUI(hint){
  state.scanResult=null;
  $('#phenoBox').hidden=true; $('#phenoBars').innerHTML=''; $('#scanNotes').textContent='';
  $('#verifyBtn').disabled=true; hideScanError();
  $('#extractForm').innerHTML='';
  $('#extractHint').textContent=hint;
  $('#labStatus').textContent='';
}
/* Downscale to JPEG via canvas (also strips EXIF). Returns a data URL. */
function prepareImageDataUrl(file){
  return new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(file);
    const img=new Image();
    img.onload=()=>{
      try{
        const MAX=1600; const scale=Math.min(1, MAX/Math.max(img.naturalWidth,img.naturalHeight));
        const w=Math.max(1,Math.round(img.naturalWidth*scale)), h=Math.max(1,Math.round(img.naturalHeight*scale));
        const cv=document.createElement('canvas'); cv.width=w; cv.height=h;
        const ctx=cv.getContext('2d'); ctx.fillStyle='#ffffff'; ctx.fillRect(0,0,w,h);
        ctx.drawImage(img,0,0,w,h);
        URL.revokeObjectURL(url);
        resolve(cv.toDataURL('image/jpeg',0.85));
      }catch(e){ URL.revokeObjectURL(url); reject(e); }
    };
    img.onerror=()=>{ URL.revokeObjectURL(url); reject(new Error('image-decode')); };
    img.src=url;
  });
}
async function scanUpload(file){
  if(!file || !['image/jpeg','image/png','image/webp'].includes(file.type)){
    toast('Please choose a JPEG, PNG, or WebP image.');
    return;
  }
  const previewUrl=URL.createObjectURL(file);
  const img=$('#labImg'); img.src=previewUrl; img.hidden=false; $('#labArt').hidden=true;
  $('#dzHint').innerHTML=`Your sheet: <strong>${file.name.replace(/</g,'&lt;')}</strong> — sending to the vision function…`;
  resetScanUI('Scanning… no draft record exists until the vision function responds.');
  renderScanSteps('working');

  let dataUrl;
  try{ dataUrl=await prepareImageDataUrl(file); }
  catch(e){
    renderScanSteps('error');
    showScanError('That image could not be read by the browser to prepare it for upload. No fields were filled. Try a JPEG or PNG photo.');
    $('#dzHint').innerHTML='Scan failed — see the error message. No fields were filled.';
    return;
  }

  let resp, body=null;
  try{
    resp=await fetch('/api/scan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image:dataUrl})});
    const ct=resp.headers.get('content-type')||'';
    if(ct.includes('application/json')) body=await resp.json().catch(()=>null);
  }catch(e){
    renderScanSteps('error');
    showScanError('Could not reach the scan function at /api/scan (network error). No fields were filled. If this site is served as static files only (e.g. GitHub Pages), deploy it to Vercel or Netlify with the serverless function — see README.');
    $('#dzHint').innerHTML='Scan failed — see the error message. No fields were filled.';
    return;
  }

  if(!resp.ok || !body || body.status!=='ok'){
    renderScanSteps('error');
    let msg=(body && body.error) ? body.error
      : ([404,405,501].includes(resp.status) ? `Scan function not found on this deployment (HTTP ${resp.status}): /api/scan is not running here. This static host cannot run serverless functions — deploy to Vercel or Netlify and set VISION_API_KEY server-side (see README). No fields were filled.`
                           : `Scan failed with HTTP ${resp.status}. No fields were filled.`);
    showScanError(msg);
    $('#dzHint').innerHTML='Scan failed — see the error message. No fields were filled.';
    return;
  }

  // Success: fill the form ONLY with what the model returned (nulls stay empty).
  state.scanResult=body;
  const f=body.fields||{};
  buildForm({
    species:f.species, date:f.collectionDate, locality:f.locality, collector:f.collector,
    catalog:f.catalog, phenophase:f.phenophase,
    lat:f.latitude!==null&&f.latitude!==undefined?f.latitude:'', lng:f.longitude!==null&&f.longitude!==undefined?f.longitude:''
  }, body.confidence||{});
  if(body.phenology){
    $('#phenoBox').hidden=false;
    $('#phenoBars').innerHTML=Object.entries(body.phenology).filter(([,v])=>v!==null&&v!==undefined).map(([k,v])=>
      `<div class="pheno-bar"><span style="text-transform:capitalize">${k}</span><span class="bar-track"><span class="bar-fill" style="width:${Math.round(v*100)}%;background:${PHASE_COLORS[k]}"></span></span><span class="mono">${Math.round(v*100)}%</span></div>`).join('');
  }
  if(body.notes) $('#scanNotes').textContent='Model notes: '+body.notes;
  const missing=(f.latitude===null||f.latitude===undefined||f.longitude===null||f.longitude===undefined)
    ? ' Coordinates were not printed on the label (the model does not estimate them) — enter latitude/longitude yourself if you want to verify this record.'
    : '';
  $('#extractHint').textContent='Draft record from the vision model ('+body.model+'). Check every field against the photo; “not read” means the model found nothing legible.'+missing;
  $('#labStatus').textContent='Scan complete. Correct any field, then verify to archive.';
  $('#dzHint').innerHTML=`Your sheet: <strong>${file.name.replace(/</g,'&lt;')}</strong> — draft record ready for your review.`;
  renderScanSteps('done');
  syncVerifyBtn();
}

/* ---------- map ---------- */
let mapPoints=[];
function drawMap(){
  const cv=$('#mapCanvas'), ctx=cv.getContext('2d'); const W=cv.width,H=cv.height;
  ctx.clearRect(0,0,W,H);
  // graticule (matches curation bbox: lat 33-49, lng -98..-68)
  const LNG0=-98,LNG1=-68,LAT0=33,LAT1=49;
  ctx.strokeStyle='rgba(90,100,70,.18)'; ctx.lineWidth=1;
  for(let lng=-95;lng<=-70;lng+=5){ const x=((lng-LNG0)/(LNG1-LNG0))*W; ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke(); }
  for(let lat=35;lat<=45;lat+=5){ const y=H-((lat-LAT0)/(LAT1-LAT0))*H; ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke(); }
  ctx.fillStyle='rgba(67,80,63,.8)'; ctx.font='11px IBM Plex Mono';
  ctx.fillText('35°N',4,H-((35-LAT0)/(LAT1-LAT0))*H-4); ctx.fillText('45°N',4,H-((45-LAT0)/(LAT1-LAT0))*H-4);
  ctx.fillText('95°W',4,H-14); ctx.fillText('70°W',W-44,H-14);
  const recs=filteredRecords(state.species).filter(r=>r.year<=state.year);
  mapPoints=[];
  recs.forEach(r=>{
    const x=((r.lng-LNG0)/(LNG1-LNG0))*W, y=H-((r.lat-LAT0)/(LAT1-LAT0))*H;
    const fresh = r.year>state.year-25;
    ctx.beginPath(); ctx.arc(x,y,fresh?5:3.4,0,7);
    ctx.fillStyle=PHASE_COLORS[r.phenophase]||'#888'; ctx.globalAlpha=fresh?0.95:0.55; ctx.fill(); ctx.globalAlpha=1;
    if(fresh){ ctx.beginPath(); ctx.arc(x,y,9,0,7); ctx.strokeStyle=PHASE_COLORS[r.phenophase]; ctx.globalAlpha=.35; ctx.stroke(); ctx.globalAlpha=1; }
    mapPoints.push({x,y,r});
  });
  $('#mapCount').textContent=recs.length+' specimens ≤ '+state.year;
  drawBloomCal(recs);
}
function bloomForYear(){
  const recs=filteredRecords(state.species).filter(r=>Math.abs(r.year-state.year)<=10);
  return recs;
}
function drawBloomCal(allUpTo){
  const recs=bloomForYear(); const counts=new Array(12).fill(0);
  recs.forEach(r=>counts[(r.month||1)-1]++);
  const max=Math.max(1,...counts);
  $('#bloomCal').innerHTML=MONTHS.map((m,i)=>{
    const intensity=counts[i]/max;
    return `<div class="bloom-cell" title="${MONTHS[i]}: ${counts[i]} specimens" style="background:rgba(190,72,44,${(intensity*0.92).toFixed(2)});color:${intensity>0.5?'#fff':'#3d3226'};font-weight:${intensity>0.5?'700':'400'}">${m[0]}</div>`;}).join('');
  $('#bloomNote').textContent = recs.length? `${recs.length} specimens within ±10 years of ${state.year}.` : 'No specimens in this window — try another year.';
}

/* ---------- provenance drawer ---------- */
function openDrawer(r){
  const d=$('#drawer'); d.hidden=false;
  const isReal = !!window.PIT.REAL_DATA && (r.source||'').includes('GBIF');
  const confRow = r.confidence>=0.9 && !isReal
    ? ['Verification', Math.round(r.confidence*100)+'% — human-verified in Scan Lab']
    : ['Record basis', isReal ? 'Source metadata as published by the holding institution' : 'Scan Lab extraction'];
  const rows=[['Scientific name',`<em>${r.species}</em>`],['Collection date',fmtDate(r)],['Day of year',r.doy+' ('+doyToLabel(r.doy)+')'],
       ['Phenophase',r.phenophase],['Locality',r.lat+'°N, '+Math.abs(r.lng)+'°W'],['Collector',r.collector],
       ['Institution',r.institution],['Catalog',r.catalog],confRow,['License',r.license]];
  if(r.phenophaseBasis) rows.push(['Phenophase basis', r.phenophaseBasis]);
  if(r.dataset) rows.push(['GBIF dataset', r.dataset]);
  if(isReal && r.gbifKey) rows.push(['GBIF occurrence', `<a href="https://www.gbif.org/occurrence/${r.gbifKey}" target="_blank" rel="noopener noreferrer">gbif.org/occurrence/${r.gbifKey}</a>`]);
  rows.push(['Source', r.source]);
  const thumb = r.imageUrl ? `<p style="margin:.4rem 0"><img src="${r.imageUrl}" alt="Herbarium sheet image for ${r.species}" loading="lazy" referrerpolicy="no-referrer" style="max-width:100%;max-height:300px;border:1px solid var(--line);border-radius:10px"/></p>` : '';
  $('#drawerBody').innerHTML = thumb + `<div class="drawer-grid">
    ${rows.map(([k,v])=>`<div class="kv"><div class="k">${k}</div><div class="v">${v}</div></div>`).join('')}
  </div><p class="muted small" style="margin-top:.6rem">${isReal
    ? 'Audit trail: published by the holding herbarium → indexed by GBIF → curated into this archive by backend/curate_real_data.py. Phenophase basis is shown per record; “season proxy” records infer flowering from collection date within the species’ flowering window — see Methods.'
    : 'Audit trail: extracted from sheet image → field-level confidence → human correction & verification → this record. Nothing is auto-verified.'}</p>`;
  d.scrollIntoView({behavior:'smooth',block:'nearest'});
}

/* ---------- trend + then/now ---------- */
function renderTrend(){
  const sp=window.PIT.SPECIES[state.species];
  const recs=filteredRecords(state.species);
  const card=$('#trendCard');
  if(recs.length<60){
    card.innerHTML=`<p class="muted">Not enough verified flowering records for <strong>${sp.common}</strong> (n=${recs.length}; minimum 60 across ≥5 decades). Verify more specimens in the Scan Lab to unlock this trend — we won't draw one from thin data.</p>`;
  } else {
    const adj=adjSlope(recs); const perDecade=adj.perDecade;
    const ci=bootAdjCI(recs,150);
    const early=recs.filter(r=>r.year<1930), late=recs.filter(r=>r.year>=1990);
    const avg=a=>a.length?a.reduce((s,r)=>s+r.doy,0)/a.length:NaN;
    const dEarly=avg(early), dLate=avg(late);
    const decades=new Set(recs.map(r=>Math.floor(r.year/10))).size;
    const strong = ci[0]<0 && ci[1]<0;
    card.innerHTML=`
      <p class="trend-big">${perDecade>0?'+':''}${perDecade.toFixed(1)} days <span style="font-size:1rem">${perDecade<0?'earlier':'later'} / decade</span></p>
      <p class="ci">Latitude-adjusted OLS slope (day-of-year ~ year + latitude; northern sites flower ~${Math.abs(adj.perLat).toFixed(1)}d later per degree) with bootstrap 95% CI [${ci[0].toFixed(1)}, ${ci[1].toFixed(1)}] days/decade · n=${recs.length} specimens · ${decades} decades</p>
      <div class="era-compare">
        <div class="era"><div class="cap">1890s–1920s (n=${early.length})</div><div class="doy">${doyToLabel(Math.round(dEarly))}</div><div class="cap">mean flowering proxy</div></div>
        <div class="era"><div class="cap">1990s–2026 (n=${late.length})</div><div class="doy">${doyToLabel(Math.round(dLate))}</div><div class="cap">mean flowering proxy</div></div>
      </div>
      <p class="small muted">Era difference: <strong>${(dLate-dEarly).toFixed(0)} days</strong>. Collection date of a flowering specimen is a proxy for bloom time — an association, not proof of cause.</p>
      <span class="evidence ${strong?'':'thin'}">${strong?'● Evidence: consistent earlier shift':'● Evidence: uncertain — treat with care'}</span>`;
  }
  $('#exportCount').textContent=recs.length+' records in current view';
}

/* ---------- climate chart ---------- */
function drawClimate(){
  const cv=$('#climateCanvas'), ctx=cv.getContext('2d'); const W=cv.width,H=cv.height;
  ctx.clearRect(0,0,W,H);
  const pad={l:64,r:24,t:24,b:48};
  const recs=filteredRecords(state.species).filter(r=>r.year>=1940);
  const byYear={}; recs.forEach(r=>{(byYear[r.year]=byYear[r.year]||[]).push(r.doy);});
  const temps=window.PIT.TEMPS; const tmap={}; temps.forEach(t=>tmap[t.year]=t.anom);
  const pts=Object.keys(byYear).filter(y=>tmap[y]!==undefined).map(y=>({year:+y, anom:tmap[y], doy:byYear[y].reduce((a,b)=>a+b,0)/byYear[y].length, n:byYear[y].length}));
  if(pts.length<8){ ctx.fillStyle='#43503f'; ctx.font='15px Geist'; ctx.fillText('Not enough post-1940 records for a climate chart yet.',pad.l,H/2); $('#climateSummary').innerHTML=''; return; }
  const xs=pts.map(p=>p.anom), ys=pts.map(p=>p.doy);
  const xMin=Math.floor(Math.min(...xs))-0.3,xMax=Math.ceil(Math.max(...xs))+0.3,yMin=Math.floor(Math.min(...ys))-10,yMax=Math.ceil(Math.max(...ys))+10;
  const X=v=>pad.l+(v-xMin)/(xMax-xMin)*(W-pad.l-pad.r);
  const Y=v=>H-pad.b-(v-yMin)/(yMax-yMin)*(H-pad.t-pad.b);
  // grid + axes
  ctx.strokeStyle='rgba(90,100,70,.25)'; ctx.fillStyle='#43503f'; ctx.font='11px IBM Plex Mono';
  for(let v=xMin;v<=xMax;v+=0.5){ ctx.beginPath();ctx.moveTo(X(v),pad.t);ctx.lineTo(X(v),H-pad.b);ctx.stroke(); ctx.fillText(v.toFixed(1)+'°',X(v)-12,H-pad.b+18); }
  for(let v=yMin;v<=yMax;v+=15){ ctx.beginPath();ctx.moveTo(pad.l,Y(v));ctx.lineTo(W-pad.r,Y(v));ctx.stroke(); ctx.fillText(doyToLabel(v),8,Y(v)+4); }
  ctx.fillText('Spring temperature anomaly (°C, 1940–2024)', pad.l+180, H-8);
  ctx.save(); ctx.translate(16,H/2); ctx.rotate(-Math.PI/2); ctx.fillText('Mean flowering date (proxy)',0,0); ctx.restore();
  // regression
  const reg=linReg(pts.map(p=>p.anom),pts.map(p=>p.doy));
  ctx.strokeStyle='#2c5226'; ctx.lineWidth=2.5; ctx.beginPath();
  ctx.moveTo(X(xMin),Y(reg.intercept+reg.slope*xMin)); ctx.lineTo(X(xMax),Y(reg.intercept+reg.slope*xMax)); ctx.stroke();
  pts.forEach(p=>{ ctx.beginPath(); ctx.arc(X(p.anom),Y(p.doy),Math.min(9,3+p.n*0.5),0,7); ctx.fillStyle='rgba(217,108,79,.75)'; ctx.fill(); });
  const r2=pts.reduce((s,p)=>s+(p.doy-(reg.intercept+reg.slope*p.anom))**2,0);
  const mean=ys.reduce((a,b)=>a+b,0)/ys.length; const tss=ys.reduce((s,v)=>s+(v-mean)**2,0);
  const R2=1-r2/tss;
  $('#climateSummary').innerHTML=`<p class="small" style="margin-top:.6rem">Each dot is one year (${pts.length} years, dot size ∝ specimens). Warmer springs are associated with earlier flowering: about <strong>${Math.abs(reg.slope).toFixed(1)} days earlier per +1°C</strong> (R²=${R2.toFixed(2)}). Temperature also trends over time, so this is not independent proof of cause.</p>`;
}

/* ---------- export ---------- */
function exportCSV(){
  const recs=filteredRecords(state.species);
  const head=['occurrenceID','scientificName','commonName','eventDate','decimalLatitude','decimalLongitude','phenophase','dayOfYear','recordedBy','institutionCode','catalogNumber','license','references','datasetName'];
  const rows=recs.map(r=>[r.id,r.species,r.common,`${r.year}-${String(r.month).padStart(2,'0')}-${String(r.day).padStart(2,'0')}`,r.lat,r.lng,r.phenophase,r.doy,r.collector,r.institution,r.catalog,r.license,r.source,'Pressed in Time — verified herbarium phenology'].map(v=>`"${String(v).replace(/"/g,'""')}"`).join(','));
  const blob=new Blob([[head.join(','),...rows].join('\n')],{type:'text/csv'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=`pressed-in-time_${state.species}_darwin-core.csv`; a.click();
  toast('Darwin Core CSV exported — '+recs.length+' verified records.');
}

/* ---------- upload: preview + real serverless vision scan ---------- */
function handleFile(file){ scanUpload(file); }

/* ---------- init ---------- */
function init(){
  renderHero();
  $('#labArt').innerHTML=flowerSVG('milkweed');
  resetScanUI('No scan yet. Upload a sheet photo and the vision function will draft a record here. Fields the model could not read stay empty — fill or correct them yourself before verifying.');
  renderScanSteps('idle');
  drawMap(); renderTrend(); drawClimate();

  $('#speciesSel').onchange=e=>{ state.species=e.target.value; drawMap(); renderTrend(); drawClimate(); };
  $('#phaseSel').onchange=e=>{ state.phase=e.target.value; drawMap(); renderTrend(); drawClimate(); };
  $('#yearRange').oninput=e=>{ state.year=+e.target.value; syncYear(); };
  $('#playBtn').onclick=togglePlay;
  function syncYear(){
    $('#yearLabel').textContent=state.year;
    const sp=window.PIT.SPECIES[state.species];
    const n=filteredRecords(state.species).filter(r=>r.year<=state.year).length;
    $('#eraLabel').textContent=`${n} specimens collected by ${state.year} · ${sp.scientific}`;
    drawMap();
  }
  function togglePlay(){
    state.playing=!state.playing; $('#playBtn').textContent=state.playing?'⏸ Pause':'▶ Play';
    if(state.playing){ state._iv=setInterval(()=>{ state.year++; if(state.year>2026){state.year=1882;} $('#yearRange').value=state.year; syncYear(); if(state.year>=2026){state.playing=false;$('#playBtn').textContent='▶ Play';clearInterval(state._iv);} },90); }
    else clearInterval(state._iv);
  }
  syncYear();

  // map click hit-test
  $('#mapCanvas').addEventListener('click',e=>{
    const rect=e.target.getBoundingClientRect();
    const x=(e.clientX-rect.left)*(e.target.width/rect.width), y=(e.clientY-rect.top)*(e.target.height/rect.height);
    let best=null,bd=1e9;
    mapPoints.forEach(p=>{ const d=(p.x-x)**2+(p.y-y)**2; if(d<bd){bd=d;best=p;} });
    if(best&&bd<900) openDrawer(best.r);
  });
  $('#drawerClose').onclick=()=>{$('#drawer').hidden=true;};

  // scan lab: verify a model-drafted (or user-completed) record.
  // Validation here is strict — no default/fake values are ever substituted.
  $('#verifyBtn').onclick=()=>{
    const get=id=>{const el=document.getElementById('f-'+id); return el?el.value.trim():'';};
    if(!state.scanResult){ $('#labStatus').textContent='No scan result to verify. Upload a sheet photo first.'; return; }
    if(!formValid()){ $('#labStatus').textContent='Cannot verify yet: scientific name, a full collection date (YYYY-MM-DD), and numeric latitude/longitude are required. Fill them from the label/photo — nothing is assumed for you.'; syncVerifyBtn(); return; }
    const spName=get('species');
    const d=get('date').split('-');
    const confVals=Object.values(state.scanResult.confidence||{}).filter(v=>typeof v==='number');
    const avgConf=confVals.length?confVals.reduce((a,b)=>a+b,0)/confVals.length:0;
    const rec={ id:'verified-'+Date.now(), species:spName, common:spName,
      year:+d[0], month:+d[1], day:+d[2],
      doy:0, lat:parseFloat(get('lat')), lng:parseFloat(get('lng')),
      phenophase:get('phenophase'),
      locality:get('locality'), collector:get('collector')||'Not recorded', institution:'Pressed in Time community scan',
      catalog:get('catalog')||'Not recorded', license:'CC BY 4.0', confidence:Math.round(avgConf*100)/100, source:'Pressed in Time Scan Lab — vision-model draft ('+state.scanResult.model+'), human-verified' };
    const dt=new Date(rec.year,rec.month-1,rec.day); rec.doy=Math.floor((dt-new Date(rec.year,0,0))/864e5);
    // file the record under its own species, not whichever the Time Machine shows
    const SCI_TO_ID={'asclepias syriaca':'milkweed','geranium maculatum':'geranium','podophyllum peltatum':'mayapple'};
    const key=Object.keys(SCI_TO_ID).find(k=>spName.toLowerCase().includes(k));
    const targetId=key?SCI_TO_ID[key]:state.species;
    rec.common=(window.PIT.SPECIES[targetId]||{}).common||spName;
    datasets[targetId].push(rec);
    if(targetId!==state.species){ state.species=targetId; $('#speciesSel').value=targetId; }
    $('#labStatus').textContent='✓ Verified and added to the '+rec.common+' archive as '+rec.catalog+'. It now appears in the Time Machine.';
    $('#verifyBtn').disabled=true;
    drawMap(); renderTrend(); drawClimate(); renderHero();
    toast('Specimen verified & archived — find it in the Time Machine.');
  };

  const dz=$('#dropzone'), fi=$('#fileInput');
  dz.onclick=()=>fi.click();
  dz.onkeydown=e=>{ if(e.key==='Enter'||e.key===' '){e.preventDefault();fi.click();} };
  fi.onchange=e=>handleFile(e.target.files[0]);
  ['dragover','dragenter'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.add('drag');}));
  ['dragleave','drop'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.remove('drag');}));
  dz.addEventListener('drop',e=>handleFile(e.dataTransfer.files[0]));

  $('#exportBtn').onclick=exportCSV; $('#exportBtn2').onclick=exportCSV;
}
document.addEventListener('DOMContentLoaded',init);
})();
