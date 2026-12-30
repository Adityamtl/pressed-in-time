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
const state={ species:'milkweed', phase:'flowering', year:1892, playing:false, verified:{}, scanResult:null }; // starts on the hero specimen's year
const datasets = JSON.parse(JSON.stringify(window.PIT.DATASETS)); // mutable copy (verified additions)
const SCI_TO_ID={'asclepias syriaca':'milkweed','geranium maculatum':'geranium','podophyllum peltatum':'mayapple'};

/* Community scans (Scan Lab) persist in this browser only. They are labeled
   everywhere, included in the map/table/exports, and EXCLUDED from all trend,
   era, bloom-calendar, and climate calculations (see gbifOnly). */
const LS_KEY='pressed-in-time:community-scans:v1';
const MIN_SCAN_YEAR=1882, MAX_SCAN_YEAR=2026; // Time Machine slider range
const VALID_PHASES=['flowering','fruiting','budding','vegetative'];
function saveCommunityScans(){
  try{
    const mine=Object.values(datasets).flat().filter(r=>r.origin==='community');
    localStorage.setItem(LS_KEY, JSON.stringify(mine));
  }catch(e){ /* storage unavailable (private mode) — scans still work for this session */ }
}
/* Strict YYYY-MM-DD parser: rejects impossible calendar dates (e.g. 2024-02-31). */
function parseIsoDate(s){
  if(typeof s!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y,m,d]=s.split('-').map(Number);
  const dt=new Date(Date.UTC(y,m-1,d));
  if(dt.getUTCFullYear()!==y || dt.getUTCMonth()!==m-1 || dt.getUTCDate()!==d) return null;
  return {y,m,d};
}
function dayOfYearUTC(y,m,d){ return Math.round((Date.UTC(y,m-1,d)-Date.UTC(y,0,0))/864e5); }
/* Exact accepted scientific name -> archive id (the archive covers 3 species only). */
function speciesIdFor(name){
  const norm=String(name||'').trim().toLowerCase().replace(/\s+/g,' ');
  return Object.prototype.hasOwnProperty.call(SCI_TO_ID,norm) ? SCI_TO_ID[norm] : null;
}
function loadCommunityScans(){
  let saved=[];
  try{ saved=JSON.parse(localStorage.getItem(LS_KEY)||'[]'); }catch(e){ saved=[]; }
  if(!Array.isArray(saved)) return;
  for(const rec of saved){
    // Never trust stored JSON blindly: rebuild each community scan from a
    // whitelist of fields. Records claiming a GBIF occurrence key, unknown
    // species, impossible dates, or out-of-range coordinates are dropped;
    // day-of-year is recomputed in UTC and community labels/licenses are
    // forced, so stored data cannot impersonate a GBIF record or inject
    // arbitrary properties.
    if(!rec || typeof rec!=='object' || rec.origin!=='community' || typeof rec.id!=='string' || !rec.id) continue;
    if(rec.gbifKey!==undefined && rec.gbifKey!==null) continue;
    const targetId=speciesIdFor(rec.species);
    if(!targetId) continue;
    const y=rec.year, m=rec.month, d=rec.day;
    if(!Number.isInteger(y)||y<MIN_SCAN_YEAR||y>MAX_SCAN_YEAR) continue;
    const parsed=parseIsoDate(`${String(y).padStart(4,'0')}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`);
    if(!parsed) continue;
    const lat=rec.lat, lng=rec.lng;
    if(typeof lat!=='number'||typeof lng!=='number'||!Number.isFinite(lat)||!Number.isFinite(lng)||lat<-90||lat>90||lng<-180||lng>180) continue;
    if(datasets[targetId].some(r=>r.id===rec.id)) continue;
    const sp=window.PIT.SPECIES[targetId];
    const phase=VALID_PHASES.includes(rec.phenophase)?rec.phenophase:null;
    const str=(v,max)=>typeof v==='string'?v.slice(0,max):'';
    const conf=(typeof rec.confidence==='number' && Number.isFinite(rec.confidence) && rec.confidence>=0 && rec.confidence<=1)
      ? Math.round(rec.confidence*100)/100 : 0;
    datasets[targetId].push({
      id:rec.id, origin:'community', targetId, species:sp.scientific, common:sp.common,
      year:y, month:m, day:d, doy:dayOfYearUTC(y,m,d), lat, lng, phenophase:phase,
      phenophaseBasis:phase?'vision-model assessment, human-verified in Scan Lab':'phenophase not assessed in Scan Lab',
      locality:str(rec.locality,200), collector:str(rec.collector,120)||'Not recorded',
      institution:'Pressed in Time community scan', catalog:str(rec.catalog,80)||'Not recorded',
      license:'Not specified (community scan)', confidence:conf,
      source:str(rec.source,240)||'Pressed in Time Scan Lab — community scan, human-verified (not GBIF)'
    });
  }
}
loadCommunityScans();

/* ---------- helpers ---------- */
function toast(msg){ const t=$('#toast'); t.textContent=msg; t.classList.add('show'); clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove('show'),3400); }
function fmtDate(r){ return `${r.day} ${MONTHS[(r.month||1)-1]} ${r.year}`; }
function doyToLabel(doy){ if(doy>=366) return '31 Dec'; const d=new Date(2001,0,doy); return d.toLocaleDateString('en-GB',{day:'numeric',month:'short'}); }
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
/* Trend + CSV logic lives in lib/stats.js (window.PITStats, unit-tested). */
const PITStats=window.PITStats;
function adjSlope(recs){ return PITStats.adjSlope(recs); }
function bootAdjCI(recs, B){ return PITStats.bootAdjCI(recs, B); }
function isCommunity(r){ return PITStats.isCommunity(r); }
function gbifOnly(recs){ return recs.filter(r=>!isCommunity(r)); }
/* GBIF flowering specimens only, independent of the map/table phenophase
   filter. Trend, era and climate calculations must never pool phenophases. */
function gbifFlowering(spId){
  return gbifOnly(datasets[spId]).filter(r=>r.phenophase==='flowering').sort((a,b)=>a.year-b.year);
}
function escHtml(s){
  return String(s===null||s===undefined?'':s)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

/* ---------- sheet images ----------
   Primary source for archive sheets is GBIF's official occurrence image cache
   (resized 96x for table thumbnails, 600x for the provenance card). The cache
   serves HTTPS and resizes multi-MB originals. Records whose origin is not
   cache-friendly (NYBG), community scans, and cache failures fall back to the
   original HTTPS URL, then to a neutral placeholder — never a broken icon. */
const MAP_BOUNDS={lng0:-98,lng1:-68,lat0:33,lat1:49};
const GBIF_IMAGE_CACHE='https://api.gbif.org/v1/image/cache/';
const IMG_PLACEHOLDER='data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" fill="#efe6d2"/><path d="M48 78V40M48 54c-14 0-22-9-24-22 14 2 22 10 24 22Zm0-8c12 0 21-7 23-19-12 1-21 8-23 19Z" fill="none" stroke="#8aa877" stroke-width="4" stroke-linecap="round"/></svg>');
function directImageUrl(r){
  const u=String((r&&r.imageUrl)||'');
  if(!u) return '';
  return u.startsWith('http://') ? 'https://'+u.slice(7) : u;
}
function imageSources(r, size){
  if(!r || !r.imageUrl) return null;
  const direct=directImageUrl(r);
  const cache=(r.imageMd5 && r.gbifKey && /^[a-f0-9]{32}$/.test(r.imageMd5))
    ? `${GBIF_IMAGE_CACHE}${size}/occurrence/${r.gbifKey}/media/${r.imageMd5}` : '';
  return cache ? {primary:cache, fallback:direct} : {primary:direct, fallback:''};
}

/* ---------- hero / proof ---------- */
const HERO_GBIF_KEY=1038931943; // real CC0 Common Milkweed sheet in the archive (Yale Peabody, 1892, HTTPS image)
function renderHero(){
  // Hero = the actual CC0 GBIF specimen sheet, bound to its real metadata.
  const heroRec=(datasets.milkweed||[]).find(r=>r.gbifKey===HERO_GBIF_KEY)
    || (window.PIT.DATASETS.milkweed||[]).find(r=>r.gbifKey===HERO_GBIF_KEY);
  if(heroRec && heroRec.imageUrl){
    $('#heroArt').innerHTML=`<img class="hero-specimen-img" src="${escHtml(heroRec.imageUrl)}" alt="Herbarium sheet of ${escHtml(heroRec.species)} collected ${heroRec.day} ${MONTHS[(heroRec.month||1)-1]} ${heroRec.year} at ${escHtml(heroRec.locality||'')} (real GBIF specimen, ${escHtml(heroRec.license)})" referrerpolicy="no-referrer"/>`;
    const himg=$('#heroArt img');
    if(himg) himg.addEventListener('error',()=>{ $('#heroArt').innerHTML=flowerSVG('milkweed'); });
    $('#heroCatalog').textContent=heroRec.institution+' '+heroRec.catalog;
    $('#heroLabelLine').textContent=`Collected ${fmtDate(heroRec)} · ${heroRec.collector} · ${heroRec.locality||''} · ${heroRec.lat}°N ${Math.abs(heroRec.lng)}°W`;
    const meta=$('#heroMetaLine');
    if(meta) meta.textContent=`${heroRec.dataset||heroRec.institution} · ${heroRec.license} · phenophase: ${heroRec.phenophase} (${heroRec.phenophaseBasis||'as recorded'})`;
    const link=$('#heroGbifLink');
    if(link) link.href='https://www.gbif.org/occurrence/'+heroRec.gbifKey;
  } else {
    $('#heroArt').innerHTML=flowerSVG('milkweed');
  }
  const gbifRecs=Object.values(datasets).flat().filter(r=>!isCommunity(r)); // GBIF only — community scans never change these totals
  const gbifTotal=gbifRecs.length;
  const years=gbifRecs.map(r=>r.year);
  $('#proofStrip').innerHTML=
    `<span><b>${gbifTotal}</b> real GBIF specimens</span><span><b>${Object.keys(window.PIT.SPECIES).length}</b> species</span>
     <span><b>${Math.min(...years)}–${Math.max(...years)}</b> collection years</span><span><b>Every GBIF record</b> cited to its occurrence</span>`;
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
    const val = values[key]===null||values[key]===undefined ? '' : escHtml(values[key]);
    return `<div class="field ${lo?'low':''}">
      <label for="f-${key}">${label}${confLabel(conf)}</label>
      ${key==='phenophase'?`<select id="f-phenophase">${opts}</select>`:`<input id="f-${key}" type="text" autocomplete="off" value="${val}" placeholder="${key==='lat'||key==='lng'?'leave empty unless printed on the label':''}"/>`}
    </div>`;}).join('');
  $('#extractForm').oninput=syncVerifyBtn;
  $('#extractForm').onchange=syncVerifyBtn;
}
function formFields(){
  const get=id=>{const el=document.getElementById('f-'+id); return el?el.value.trim():'';};
  return {species:get('species'), date:get('date'), locality:get('locality'), collector:get('collector'), catalog:get('catalog'), phenophase:get('phenophase'), lat:get('lat'), lng:get('lng')};
}
/* Returns '' when the draft can be verified, else a specific, honest reason. */
function verifyIssue(){
  const v=formFields();
  if(!v.species) return 'To verify: enter the scientific name printed on the label. The archive covers Common Milkweed (Asclepias syriaca), Wild Geranium (Geranium maculatum), and Mayapple (Podophyllum peltatum).';
  if(!speciesIdFor(v.species)) return 'This archive covers three species — Asclepias syriaca (Common Milkweed), Geranium maculatum (Wild Geranium), and Podophyllum peltatum (Mayapple). Correct the scientific name to one of these to verify; nothing is filed under the wrong species.';
  const d=parseIsoDate(v.date);
  if(!d || d.y<MIN_SCAN_YEAR || d.y>MAX_SCAN_YEAR) return `To verify: enter a real collection date as YYYY-MM-DD between ${MIN_SCAN_YEAR} and ${MAX_SCAN_YEAR} (the Time Machine range).`;
  const lat=v.lat===''?NaN:Number(v.lat), lng=v.lng===''?NaN:Number(v.lng);
  if(!Number.isFinite(lat) || lat<-90 || lat>90) return 'To verify: enter a numeric latitude between -90 and 90 (e.g. 41.2). Use coordinates printed on the label, or your own for the collection place — the model never estimates them.';
  if(!Number.isFinite(lng) || lng<-180 || lng>180) return 'To verify: enter a numeric longitude between -180 and 180 (e.g. -81.5). Use coordinates printed on the label, or your own for the collection place — the model never estimates them.';
  return '';
}
function syncVerifyBtn(){
  const btn=$('#verifyBtn'); if(!btn) return;
  const issue=state.scanResult ? verifyIssue() : '';
  btn.disabled=!state.scanResult || !!issue;
  const hint=$('#verifyHint');
  if(hint){ hint.textContent=issue; hint.hidden=!issue; }
}
function resetScanUI(hint){
  state.scanResult=null;
  $('#phenoBox').hidden=true; $('#phenoBars').innerHTML=''; $('#scanNotes').textContent='';
  $('#verifyBtn').disabled=true; hideScanError();
  const vhint=$('#verifyHint'); if(vhint){ vhint.textContent=''; vhint.hidden=true; }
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
  $('#dzHint').innerHTML=`Your sheet: <strong>${escHtml(file.name)}</strong> — sending to the vision function…`;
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
  // Show the phenology box only when the model returned at least one numeric
  // score (all-null / absent phenology means "not assessed" — no empty box).
  const pheno=body.phenology && typeof body.phenology==='object'
    ? Object.entries(body.phenology).filter(([,v])=>typeof v==='number' && Number.isFinite(v)) : [];
  if(pheno.length){
    $('#phenoBox').hidden=false;
    $('#phenoBars').innerHTML=pheno.map(([k,v])=>{
      const pct=Math.round(Math.max(0,Math.min(1,v))*100);
      return `<div class="pheno-bar"><span style="text-transform:capitalize">${escHtml(k)}</span><span class="bar-track"><span class="bar-fill" style="width:${pct}%;background:${PHASE_COLORS[k]||'#8aa877'}"></span></span><span class="mono">${pct}%</span></div>`;
    }).join('');
  } else { $('#phenoBox').hidden=true; $('#phenoBars').innerHTML=''; }
  if(body.notes) $('#scanNotes').textContent='Model notes: '+body.notes;
  const missing=(f.latitude===null||f.latitude===undefined||f.longitude===null||f.longitude===undefined)
    ? ' Coordinates were not printed on the label (the model does not estimate them) — enter latitude/longitude yourself if you want to verify this record.'
    : '';
  $('#extractHint').textContent='Draft record from the vision model ('+body.model+'). Check every field against the photo; “not read” means the model found nothing legible.'+missing;
  $('#labStatus').textContent='Scan complete. Check every field against the photo, correct anything wrong, then verify to record it as a labeled community scan.';
  $('#dzHint').innerHTML=`Your sheet: <strong>${escHtml(file.name)}</strong> — draft record ready for your review.`;
  renderScanSteps('done');
  syncVerifyBtn();
}

/* ---------- map ---------- */
let mapPoints=[];
function drawMap(){
  const cv=$('#mapCanvas'), ctx=cv.getContext('2d'); const W=cv.width,H=cv.height;
  ctx.clearRect(0,0,W,H);
  // graticule (matches curation bbox: lat 33-49, lng -98..-68)
  const {lng0:LNG0,lng1:LNG1,lat0:LAT0,lat1:LAT1}=MAP_BOUNDS;
  ctx.strokeStyle='rgba(90,100,70,.18)'; ctx.lineWidth=1;
  for(let lng=-95;lng<=-70;lng+=5){ const x=((lng-LNG0)/(LNG1-LNG0))*W; ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke(); }
  for(let lat=35;lat<=45;lat+=5){ const y=H-((lat-LAT0)/(LAT1-LAT0))*H; ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke(); }
  ctx.fillStyle='rgba(67,80,63,.8)'; ctx.font='11px IBM Plex Mono';
  ctx.fillText('35°N',4,H-((35-LAT0)/(LAT1-LAT0))*H-4); ctx.fillText('45°N',4,H-((45-LAT0)/(LAT1-LAT0))*H-4);
  ctx.fillText('95°W',4,H-14); ctx.fillText('70°W',W-44,H-14);
  const allRecs=filteredRecords(state.species).filter(r=>r.year<=state.year);
  // The map only plots the curated Eastern North America bounds; verified
  // community scans outside them are counted as off-map but remain in the table.
  const recs=allRecs.filter(r=>r.lng>=LNG0&&r.lng<=LNG1&&r.lat>=LAT0&&r.lat<=LAT1);
  mapPoints=[];
  recs.forEach(r=>{
    const x=((r.lng-LNG0)/(LNG1-LNG0))*W, y=H-((r.lat-LAT0)/(LAT1-LAT0))*H;
    const fresh = r.year>state.year-25;
    ctx.beginPath(); ctx.arc(x,y,fresh?5:3.4,0,7);
    ctx.fillStyle=PHASE_COLORS[r.phenophase]||'#888'; ctx.globalAlpha=fresh?0.95:0.55; ctx.fill(); ctx.globalAlpha=1;
    if(isCommunity(r)){ ctx.beginPath(); ctx.arc(x,y,7.5,0,7); ctx.strokeStyle='#1e2b1f'; ctx.lineWidth=2; ctx.stroke(); }
    if(fresh && PHASE_COLORS[r.phenophase]){ ctx.beginPath(); ctx.arc(x,y,9,0,7); ctx.strokeStyle=PHASE_COLORS[r.phenophase]; ctx.globalAlpha=.35; ctx.stroke(); ctx.globalAlpha=1; }
    mapPoints.push({x,y,r});
  });
  const offMap=allRecs.length-recs.length;
  $('#mapCount').textContent=`${recs.length} on map ≤ ${state.year}`+(offMap?` · ${offMap} off-map in table`:'');
  drawBloomCal();
  scheduleRecordsTable();
}
function bloomForYear(){
  // Bloom calendar is a calculation over the archive: GBIF records only.
  // Community scans appear on the map/table but never in calculations.
  return gbifOnly(filteredRecords(state.species).filter(r=>Math.abs(r.year-state.year)<=10));
}
function drawBloomCal(){
  const recs=bloomForYear(); const counts=new Array(12).fill(0);
  recs.forEach(r=>counts[(r.month||1)-1]++);
  const max=Math.max(1,...counts);
  $('#bloomCal').innerHTML=MONTHS.map((m,i)=>{
    const intensity=counts[i]/max;
    return `<div class="bloom-cell" title="${MONTHS[i]}: ${counts[i]} specimens" style="background:rgba(190,72,44,${(intensity*0.92).toFixed(2)});color:${intensity>0.5?'#fff':'#3d3226'};font-weight:${intensity>0.5?'700':'400'}">${m[0]}</div>`;}).join('');
  const label = state.phase==='flowering' ? 'GBIF flowering specimens' : state.phase==='all' ? 'GBIF specimens (all phenophases)' : `GBIF ${state.phase} specimens`;
  $('#bloomNote').textContent = recs.length ? `${recs.length} ${label} within ±10 years of ${state.year}.` : 'No GBIF specimens match the current phenophase filter in this window — try another year or “All phenophases”.';
}

/* ---------- accessible records table (keyboard/screen-reader equivalent of the map) ---------- */
let recordsShown=50, recordsTimer=null;
function recordsInView(){
  return filteredRecords(state.species).filter(r=>r.year<=state.year);
}
function citationFor(r){
  const place=r.locality?String(r.locality):(r.lat+'°N, '+Math.abs(r.lng)+'°W');
  const base=`${r.species} (${r.common||''}) — collected ${fmtDate(r)} by ${r.collector||'unknown'}; ${place}. ${r.institution||''} ${r.catalog||''}. License: ${r.license||'see source'}.`;
  return isCommunity(r)
    ? `${base} Community scan via Pressed in Time Scan Lab (vision-model draft, human-verified; not a GBIF record).`
    : `${base} GBIF occurrence: https://www.gbif.org/occurrence/${r.gbifKey}`;
}
async function copyText(text){
  try{ await navigator.clipboard.writeText(text); return true; }
  catch(e){
    const ta=document.createElement('textarea'); ta.value=text; ta.style.position='fixed'; ta.style.opacity='0';
    document.body.appendChild(ta); ta.select();
    let ok=false; try{ ok=document.execCommand('copy'); }catch(_){ ok=false; }
    ta.remove(); return ok;
  }
}
function renderRecordsTable(){
  const recs=recordsInView();
  state._tableRecs=recs;
  const nCommunity=recs.filter(isCommunity).length;
  const countEl=$('#recordsCount');
  if(countEl) countEl.textContent=`${recs.length} records ≤ ${state.year} · ${recs.length-nCommunity} GBIF · ${nCommunity} community`;
  const exportEl=$('#exportCount');
  if(exportEl) exportEl.textContent=`${recs.length} records in Records in view (${recs.length-nCommunity} GBIF${nCommunity?` + ${nCommunity} community, labeled in export`:''})`;
  const body=$('#recordsBody'); if(!body) return;
  if(!recs.length){
    body.innerHTML='<tr><td colspan="6" class="muted">No records match the current filters and year. Try a later year or “All phenophases”.</td></tr>';
    $('#recordsShowAll').hidden=true; return;
  }
  body.innerHTML=recs.slice(0,recordsShown).map((r,i)=>{
    const community=isCommunity(r);
    const src=imageSources(r,96);
    const thumb=src
      ? `<img class="rec-thumb" src="${escHtml(src.primary)}"${src.fallback?` data-fallback="${escHtml(src.fallback)}"`:''} alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"/>`
      : '<span class="muted" aria-hidden="true">—</span>';
    const source=community
      ? '<span class="badge community">Community scan</span>'
      : `<a href="https://www.gbif.org/occurrence/${r.gbifKey}" target="_blank" rel="noopener noreferrer">GBIF ${r.gbifKey}</a><span class="muted small"> · ${escHtml(r.license||'')}</span>`;
    return `<tr>
      <td>${thumb}</td>
      <td><em>${escHtml(r.species)}</em><br/><span class="muted small">${fmtDate(r)} · ${escHtml(r.collector||'')}</span></td>
      <td>${escHtml(r.locality||'')}<br/><span class="muted small">${r.lat}°N, ${Math.abs(r.lng)}°W</span></td>
      <td>${escHtml(r.phenophase||'—')}<br/><span class="muted small">${escHtml(r.phenophaseBasis||'')}</span></td>
      <td>${source}<br/><span class="muted small">${escHtml(r.institution||'')} ${escHtml(r.catalog||'')}</span></td>
      <td class="rec-actions"><button class="btn small ghost" data-action="view" data-idx="${i}">View</button> <button class="btn small ghost" data-action="copy" data-idx="${i}" aria-label="Copy citation for ${escHtml(r.species)}">Copy citation</button></td>
    </tr>`;
  }).join('');
  const moreBtn=$('#recordsShowAll');
  moreBtn.hidden=recs.length<=recordsShown;
  moreBtn.textContent=`Show more records (${Math.min(recordsShown,recs.length)} of ${recs.length} shown)`;
}
function scheduleRecordsTable(){
  clearTimeout(recordsTimer);
  recordsTimer=setTimeout(renderRecordsTable,200);
}

/* ---------- provenance drawer ---------- */
function openDrawer(r){
  const d=$('#drawer'); d.hidden=false;
  const community=isCommunity(r);
  const isReal = !community && !!window.PIT.REAL_DATA && (r.source||'').includes('GBIF');
  const confRow = community
    ? ['Verification', (r.confidence?Math.round(r.confidence*100)+'% model confidence avg. — ':'')+'human-verified in Scan Lab']
    : ['Record basis', 'Source metadata as published by the holding institution'];
  const originRow = community
    ? ['Origin', '<span class="badge community">Community scan — NOT GBIF · excluded from trends</span>']
    : ['Origin', '<span class="badge">GBIF preserved specimen (real record)</span>'];
  const rows=[['Scientific name',`<em>${escHtml(r.species)}</em>`],['Collection date',fmtDate(r)],['Day of year',r.doy+' ('+doyToLabel(r.doy)+')'],
       ['Phenophase',escHtml(r.phenophase||'not assessed')],['Locality',r.lat+'°N, '+Math.abs(r.lng)+'°W'+(r.locality?' — '+escHtml(r.locality):'')],['Collector',escHtml(r.collector)],
       ['Institution',escHtml(r.institution)],['Catalog',escHtml(r.catalog)],originRow,confRow,['License',escHtml(r.license)]];
  if(r.phenophaseBasis) rows.push(['Phenophase basis', escHtml(r.phenophaseBasis)]);
  if(r.dataset) rows.push(['GBIF dataset', escHtml(r.dataset)]);
  if(isReal && r.gbifKey) rows.push(['GBIF occurrence', `<a href="https://www.gbif.org/occurrence/${r.gbifKey}" target="_blank" rel="noopener noreferrer">gbif.org/occurrence/${r.gbifKey}</a>`]);
  rows.push(['Source', escHtml(r.source)]);
  const src = imageSources(r,600);
  const thumb = src ? `<p style="margin:.4rem 0"><img id="drawerSheetImg" src="${escHtml(src.primary)}" alt="Herbarium sheet image for ${escHtml(r.species)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" style="max-width:100%;max-height:300px;border:1px solid var(--line);border-radius:10px"/></p><p class="muted small" id="drawerImgNote" hidden></p>` : '';
  $('#drawerBody').innerHTML = thumb + `<div class="drawer-grid">
    ${rows.map(([k,v])=>`<div class="kv"><div class="k">${escHtml(k)}</div><div class="v">${v}</div></div>`).join('')}
  </div><p class="muted small" style="margin-top:.6rem">${community
    ? 'Audit trail: your photo → serverless vision model draft → your corrections & verification → saved in this browser only. This is <strong>not</strong> a GBIF record: it appears on the map/table (when the filters match) and in clearly labeled CSV exports, but it is <strong>excluded from every trend, era, bloom-calendar, and climate calculation</strong>.'
    : 'Audit trail: published by the holding herbarium → indexed by GBIF → curated into this archive by backend/curate_real_data.py. Phenophase basis is shown per record; “season proxy” records infer flowering from collection date within the species’ flowering window — see Methods.'}</p>`;
  const dimg=$('#drawerSheetImg');
  if(dimg && src){
    let usedFallback=false;
    const onErr=()=>{
      if(!usedFallback && src.fallback){ usedFallback=true; dimg.src=src.fallback; return; }
      dimg.removeEventListener('error',onErr);
      dimg.src=IMG_PLACEHOLDER;
      const note=$('#drawerImgNote');
      if(note){ note.hidden=false; note.textContent='The holding institution’s image server did not return this sheet image. Use the GBIF occurrence link above to view it at the source.'; }
    };
    dimg.addEventListener('error',onErr);
    if(dimg.complete && dimg.naturalWidth===0) onErr();
  }
  d.scrollIntoView({behavior:'smooth',block:'nearest'});
}

/* ---------- trend + then/now ---------- */
function renderTrend(){
  const sp=window.PIT.SPECIES[state.species];
  // Trend/era always use GBIF flowering specimens for the selected species:
  // community scans are excluded and the map/table phenophase filter is ignored
  // (METHODS: fruiting/budding records are never pooled into the flowering trend).
  const recs=gbifFlowering(state.species);
  const nCommunity=datasets[state.species].filter(isCommunity).length;
  const decades=new Set(recs.map(r=>Math.floor(r.year/10))).size;
  const communityNote=nCommunity?`<p class="small muted">${nCommunity} community scan(s) for ${escHtml(sp.common)} appear on the map/table when filters match, but are <strong>excluded from this calculation</strong>.</p>`:'';
  const phaseLabel=state.phase==='flowering'?'flowering only':state.phase==='all'?'all phenophases':state.phase;
  const phaseNote=state.phase==='flowering'?'':`<p class="small muted">The map/table phenophase filter is “${phaseLabel}”; this trend always uses GBIF flowering specimens only.</p>`;
  const card=$('#trendCard');
  if(recs.length<60 || decades<5){
    card.innerHTML=`<p class="muted">Not enough GBIF flowering records for <strong>${escHtml(sp.common)}</strong> (n=${recs.length}, ${decades} decade${decades===1?'':'s'}; minimum 60 records across ≥5 decades). Community scans never count toward this threshold — we won't draw a trend from thin or unverified data.</p>${phaseNote}${communityNote}`;
  } else {
    const adj=adjSlope(recs); const perDecade=adj.perDecade;
    const ci=bootAdjCI(recs,150);
    const early=recs.filter(r=>r.year<1930), late=recs.filter(r=>r.year>=1990);
    const avg=a=>a.reduce((s,r)=>s+r.doy,0)/a.length;
    const dEarly=early.length?avg(early):NaN, dLate=late.length?avg(late):NaN;
    const strongEarlier = ci[1]<0, strongLater = ci[0]>0;
    const evidence = strongEarlier ? '● Evidence: consistent earlier shift'
      : strongLater ? '● Evidence: consistent later shift'
      : '● Evidence: uncertain — CI spans zero';
    const eraDiff = (early.length && late.length)
      ? `<strong>${(dLate-dEarly)>0?'+':''}${(dLate-dEarly).toFixed(1)} days</strong>`
      : '<strong>not computed</strong> (one era has no GBIF flowering records)';
    card.innerHTML=`
      <p class="trend-big">${perDecade>0?'+':''}${perDecade.toFixed(2)} days <span style="font-size:1rem">${perDecade<0?'earlier':'later'} / decade</span></p>
      <p class="ci">Latitude-adjusted OLS slope (day-of-year ~ year + latitude; northern sites flower ~${Math.abs(adj.perLat).toFixed(1)}d later per degree) with bootstrap 95% CI [${ci[0].toFixed(2)}, ${ci[1].toFixed(2)}] days/decade · n=${recs.length} GBIF flowering specimens · ${decades} decades</p>
      <div class="era-compare">
        <div class="era"><div class="cap">Before 1930 (n=${early.length})</div><div class="doy">${early.length?doyToLabel(Math.round(dEarly)):'—'}</div><div class="cap">mean flowering proxy</div></div>
        <div class="era"><div class="cap">1990 onward (n=${late.length})</div><div class="doy">${late.length?doyToLabel(Math.round(dLate)):'—'}</div><div class="cap">mean flowering proxy</div></div>
      </div>
      <p class="small muted">Era difference: ${eraDiff}. Collection date of a flowering specimen is a proxy for bloom time — an association, not proof of cause.</p>
      <span class="evidence ${(strongEarlier||strongLater)?'':'thin'}">${evidence}</span>
      <p class="small muted">Sensitivity: direction holds but size varies across phenophase-basis cuts — see Methods.</p>${phaseNote}${communityNote}`;
  }
}

/* ---------- climate chart ---------- */
function drawClimate(){
  const cv=$('#climateCanvas'), ctx=cv.getContext('2d'); const W=cv.width,H=cv.height;
  ctx.clearRect(0,0,W,H);
  const pad={l:64,r:24,t:24,b:48};
  // Climate fit: GBIF flowering specimens only, independent of the map/table
  // phenophase filter; community scans are never included.
  const recs=gbifFlowering(state.species).filter(r=>r.year>=1940);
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
  for(let v=yMin;v<=yMax;v+=15){ ctx.beginPath();ctx.moveTo(pad.l,Y(v));ctx.lineTo(W-pad.r,Y(v));ctx.stroke(); ctx.fillText(doyToLabel(v),28,Y(v)+4); }
  ctx.fillText('Spring temperature anomaly (°C, 1940–2024)', pad.l+180, H-8);
  ctx.save(); ctx.translate(16,H/2); ctx.rotate(-Math.PI/2); ctx.fillText('Mean flowering date (proxy)',0,0); ctx.restore();
  // regression
  const reg=linReg(pts.map(p=>p.anom),pts.map(p=>p.doy));
  ctx.strokeStyle='#2c5226'; ctx.lineWidth=2.5; ctx.beginPath();
  ctx.moveTo(X(xMin),Y(reg.intercept+reg.slope*xMin)); ctx.lineTo(X(xMax),Y(reg.intercept+reg.slope*xMax)); ctx.stroke();
  pts.forEach(p=>{ ctx.beginPath(); ctx.arc(X(p.anom),Y(p.doy),Math.min(9,3+p.n*0.5),0,7); ctx.fillStyle='rgba(217,108,79,.75)'; ctx.fill(); });
  const r2=pts.reduce((s,p)=>s+(p.doy-(reg.intercept+reg.slope*p.anom))**2,0);
  const mean=ys.reduce((a,b)=>a+b,0)/ys.length; const tss=ys.reduce((s,v)=>s+(v-mean)**2,0);
  const R2=tss?1-r2/tss:NaN;
  $('#climateSummary').innerHTML=`<p class="small" style="margin-top:.6rem">Each dot is one year (${pts.length} years, dot size ∝ specimens). Warmer springs are associated with earlier flowering: about <strong>${Math.abs(reg.slope).toFixed(1)} days earlier per +1°C</strong> (R²=${Number.isFinite(R2)?R2.toFixed(2):'—'}). Temperature also trends over time, so this is not independent proof of cause.</p><p class="small muted">Uses GBIF flowering specimens only (${recs.length} records, 1940+); community scans and other phenophases are excluded regardless of the map filter.</p>`;
}

/* ---------- export ---------- */
function exportCSV(){
  const recs=recordsInView(); // exactly the records shown in “Records in view” (species + phenophase + year ≤ selected)
  const csv=PITStats.buildDarwinCoreCsv(recs); // community rows labeled via recordOrigin/references
  const nCommunity=recs.filter(isCommunity).length;
  const blob=new Blob([csv],{type:'text/csv'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=`pressed-in-time_${state.species}_darwin-core.csv`; a.click();
  toast('Darwin Core CSV exported — '+recs.length+' records'+(nCommunity?` (${nCommunity} community scan${nCommunity===1?'':'s'}, labeled in the file)`:'')+'.');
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

  $('#speciesSel').onchange=e=>{ state.species=e.target.value; recordsShown=50; drawMap(); renderTrend(); drawClimate(); };
  $('#phaseSel').onchange=e=>{ state.phase=e.target.value; recordsShown=50; drawMap(); renderTrend(); drawClimate(); };
  $('#yearRange').oninput=e=>{ state.year=+e.target.value; syncYear(); };
  $('#playBtn').onclick=togglePlay;
  function syncYear(){
    $('#yearLabel').textContent=state.year;
    const sp=window.PIT.SPECIES[state.species];
    const n=filteredRecords(state.species).filter(r=>r.year<=state.year).length;
    $('#eraLabel').textContent=`${n} records collected by ${state.year} · ${sp.scientific}`;
    drawMap();
  }
  function togglePlay(){
    state.playing=!state.playing; $('#playBtn').textContent=state.playing?'⏸ Pause':'▶ Play';
    if(state.playing){ state._iv=setInterval(()=>{ state.year++; if(state.year>MAX_SCAN_YEAR){state.year=MIN_SCAN_YEAR;} $('#yearRange').value=state.year; syncYear(); if(state.year>=MAX_SCAN_YEAR){state.playing=false;$('#playBtn').textContent='▶ Play';clearInterval(state._iv);} },90); }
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
  document.addEventListener('keydown',e=>{ if(e.key==='Escape' && !$('#drawer').hidden) $('#drawer').hidden=true; });

  // records table actions (event delegation)
  const recordsBody=$('#recordsBody');
  if(recordsBody) recordsBody.addEventListener('click', async e=>{
    const btn=e.target.closest('button[data-action]'); if(!btn) return;
    const rec=(state._tableRecs||[])[+btn.dataset.idx]; if(!rec) return;
    if(btn.dataset.action==='view') openDrawer(rec);
    else if(btn.dataset.action==='copy'){
      const ok=await copyText(citationFor(rec).replace(/<[^>]+>/g,''));
      toast(ok?'Citation copied to clipboard.':'Copy failed — select the citation from the provenance card.');
    }
  });
  // Image error events do not bubble: capture them so cached thumbnails fall
  // back to the original HTTPS sheet, then to a neutral placeholder.
  if(recordsBody) recordsBody.addEventListener('load', e=>{
    const img=e.target;
    if(img && img.tagName==='IMG' && img.dataset && img.dataset.stage==='retrying') img.dataset.stage='primary';
  }, true);
  if(recordsBody) recordsBody.addEventListener('error', e=>{
    const img=e.target;
    if(!img || img.tagName!=='IMG' || !img.classList.contains('rec-thumb')) return;
    const stage=img.dataset.stage||'primary';
    if(stage==='placeholder') return;
    if(stage==='primary'||stage==='retrying'){
      // GBIF's image cache can 500 transiently under a cold parallel burst
      // while its resizer fetches origins; retry twice with backoff (the
      // staggered retries also warm the cache) before falling back.
      const retries=+(img.dataset.retries||0);
      if(retries<2){
        img.dataset.retries=retries+1;
        img.dataset.stage='retrying';
        const retrySrc=img.getAttribute('src');
        setTimeout(()=>{ if(img.dataset.stage==='retrying') img.src=retrySrc; }, (retries===0?600:1800)+Math.random()*500);
        return;
      }
      if(img.dataset.fallback){ img.dataset.stage='fallback'; img.src=img.dataset.fallback; return; }
    }
    img.removeAttribute('data-fallback');
    img.dataset.stage='placeholder';
    img.classList.add('placeholder');
    img.src=IMG_PLACEHOLDER;
  }, true);
  const showAllBtn=$('#recordsShowAll');
  if(showAllBtn) showAllBtn.onclick=()=>{ recordsShown+=100; renderRecordsTable(); };

  // scan lab: verify a model-drafted (or user-completed) record.
  // Validation here is strict — no default/fake values are ever substituted.
  $('#verifyBtn').onclick=()=>{
    if(!state.scanResult){ $('#labStatus').textContent='No scan result to verify. Upload a sheet photo first.'; return; }
    const issue=verifyIssue();
    if(issue){ $('#labStatus').textContent='Cannot verify yet: '+issue; syncVerifyBtn(); return; }
    const v=formFields();
    const targetId=speciesIdFor(v.species);
    const sp=window.PIT.SPECIES[targetId];
    const d=parseIsoDate(v.date);
    const lat=Number(v.lat), lng=Number(v.lng);
    const phase=VALID_PHASES.includes(v.phenophase)?v.phenophase:null;
    const modelName=state.scanResult.model||'vision model';
    const confVals=Object.values(state.scanResult.confidence||{}).filter(n=>typeof n==='number' && Number.isFinite(n));
    const avgConf=confVals.length?confVals.reduce((a,b)=>a+b,0)/confVals.length:0;
    const rec={ id:'verified-'+Date.now(), species:sp.scientific, common:sp.common, origin:'community', targetId,
      year:d.y, month:d.m, day:d.d, doy:dayOfYearUTC(d.y,d.m,d.d), lat, lng,
      phenophase:phase, phenophaseBasis:phase?'vision-model assessment, human-verified in Scan Lab':'phenophase not assessed in Scan Lab',
      locality:v.locality, collector:v.collector||'Not recorded', institution:'Pressed in Time community scan',
      catalog:v.catalog||'Not recorded', license:'Not specified (community scan)', confidence:Math.round(avgConf*100)/100,
      source:'Pressed in Time Scan Lab — vision-model draft ('+modelName+'), human-verified (community scan, not GBIF)' };
    datasets[targetId].push(rec);
    saveCommunityScans(); // persists in this browser (localStorage), labeled community
    // Prevent a second verification of the same draft unless a new scan is run.
    state.scanResult=null;
    syncVerifyBtn();
    // Adjust the Time Machine filters so the new record is actually visible in
    // Records in view (its own species, a phenophase the filter offers that
    // matches the record, and a year at least as late as the record's).
    state.species=targetId;
    state.phase=(phase==='flowering'||phase==='fruiting')?phase:'all';
    if(rec.year>state.year) state.year=rec.year;
    $('#yearRange').value=state.year;
    $('#phaseSel').value=state.phase;
    recordsShown=50;
    const pos=recordsInView().findIndex(r=>r.id===rec.id);
    if(pos>=recordsShown) recordsShown=pos+1;
    syncYear();               // updates labels/year and redraws map (schedules table)
    renderRecordsTable();     // immediate table render with the adjusted filters
    renderTrend(); drawClimate(); renderHero();
    const onMap=lat>=MAP_BOUNDS.lat0 && lat<=MAP_BOUNDS.lat1 && lng>=MAP_BOUNDS.lng0 && lng<=MAP_BOUNDS.lng1;
    const where=onMap
      ? 'It appears on the map and in Records in view'
      : 'Its coordinates are outside the map’s Eastern North America bounds (33–49°N, 98–68°W), so it appears in Records in view but not on the map';
    const filterText=`species ${rec.common}, phenophase filter “${state.phase==='all'?'All phenophases':state.phase}”${(state.phase==='all'&&phase)?` (new scan is ${phase})`:''}, through ${state.year}`;
    $('#labStatus').textContent=`✓ Verified and added to your Time Machine as a ${rec.common} community scan (catalog ${rec.catalog}; saved in this browser, labeled in exports, excluded from trend and climate calculations). ${where} — filters set to ${filterText}. It remains after reload in this browser.`;
    toast('Specimen verified & archived — filters adjusted to show it in the Time Machine.');
  };

  const dz=$('#dropzone'), fi=$('#fileInput');
  dz.onclick=()=>fi.click();
  dz.onkeydown=e=>{ if(e.key==='Enter'||e.key===' '){e.preventDefault();fi.click();} };
  fi.onchange=e=>{ const f=e.target.files[0]; e.target.value=''; handleFile(f); };
  ['dragover','dragenter'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.add('drag');}));
  ['dragleave','drop'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.remove('drag');}));
  dz.addEventListener('drop',e=>handleFile(e.dataTransfer.files[0]));

  $('#exportBtn').onclick=exportCSV; $('#exportBtn2').onclick=exportCSV;
}
document.addEventListener('DOMContentLoaded',init);
})();
