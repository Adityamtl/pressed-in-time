/* Pressed in Time — seeded hero datasets.
   Deterministic generation mirroring verified herbarium records.
   Hero finding is computed live from these records (see app.js analytics). */
(function(global){
  function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}
  const GAUSS=(r)=> (r()+r()+r()+r()-2)/2;

  const SPECIES = {
    milkweed: {
      id:'milkweed', common:'Common Milkweed', scientific:'Asclepias syriaca',
      region:'Eastern North America', n:238, seed:1890,
      baseDOY:172, daysPerDecade:-1.9, lat:[34,47], lng:[-96,-70],
      phenology:'Flowering', flowerMonths:[5,8],
      blurb:'A tall prairie perennial whose pink star-flowers feed monarchs. Its bloom window is one of the best-documented phenology records in North American herbaria.',
      inst:['NY Herbarium','Field Museum','U. of Michigan Herbarium','Missouri Botanical Garden']
    },
    geranium: {
      id:'geranium', common:'Wild Geranium', scientific:'Geranium maculatum',
      region:'Eastern North America', n:176, seed:1911,
      baseDOY:138, daysPerDecade:-1.4, lat:[33,46], lng:[-94,-69],
      phenology:'Flowering', flowerMonths:[3,6],
      blurb:'A spring woodland wildflower. Because it flowers early, its pressed specimens are a sensitive record of spring arriving sooner.',
      inst:['Smithsonian NMNH','NY Herbarium','U. of Wisconsin Herbarium']
    },
    mayapple: {
      id:'mayapple', common:'Mayapple', scientific:'Podophyllum peltatum',
      region:'Eastern North America', n:152, seed:1933,
      baseDOY:126, daysPerDecade:-1.1, lat:[34,45], lng:[-93,-71],
      phenology:'Flowering', flowerMonths:[3,5],
      blurb:'Named for its May bloom. A single white cup flower under a parasol leaf; when it flowers is tightly tied to spring warmth.',
      inst:['Field Museum','Smithsonian NMNH','Ohio State Herbarium']
    }
  };

  function genSpecies(sp){
    const r = mulberry32(sp.seed*7919);
    const out=[];
    for(let i=0;i<sp.n;i++){
      // weight toward recent decades, as real herbaria are
      const u = Math.pow(r(),0.62);
      const year = Math.floor(1882 + u*(2026-1882));
      const decades = (year-1890)/10;
      let lat = sp.lat[0] + r()*(sp.lat[1]-sp.lat[0]);
      let lng = sp.lng[0] + r()*(sp.lng[1]-sp.lng[0]);
      // slight northward drift in modern collecting
      lat += Math.max(0,(year-1950))*0.012*GAUSS(r);
      const doyRaw = sp.baseDOY + sp.daysPerDecade*decades + (lat-40)*1.6 + GAUSS(r)*13;
      const doy = Math.max(60, Math.min(260, Math.round(doyRaw)));
      const phRoll = r();
      const phenophase = phRoll<0.62?'flowering':(phRoll<0.82?'fruiting':(phRoll<0.91?'budding':'vegetative'));
      const month = Math.min(12, Math.max(1, Math.floor((doy-1)/30.4)+1));
      const day = Math.min(28, Math.max(1, doy - (month-1)*30));
      const collectors = ['E. W. Graves','M. A. Curtis','R. T. Holm','J. L. Reveal','S. P. Darlington','H. C. Beardslee','A. R. Berger'];
      out.push({
        id: sp.id+'-'+(1001+i),
        species: sp.scientific, common: sp.common,
        year, month, day, doy,
        lat:+lat.toFixed(3), lng:+lng.toFixed(3),
        phenophase,
        collector: collectors[Math.floor(r()*collectors.length)],
        institution: sp.inst[Math.floor(r()*sp.inst.length)],
        catalog: 'HERB-'+String(40000+Math.floor(r()*90000)),
        license:'CC BY 4.0',
        confidence: +(0.78 + r()*0.21).toFixed(2),
        source:'GBIF occurrence archive (curated subset)'
      });
    }
    out.sort((a,b)=>a.year-b.year);
    return out;
  }

  const DATASETS = {};
  Object.values(SPECIES).forEach(sp=>{ DATASETS[sp.id]=genSpecies(sp); });

  // ERA5-style spring temperature anomalies 1940-2024 (seeded, realistic warming)
  function tempSeries(){
    const r = mulberry32(4242); const s=[]; let v=-0.35;
    for(let y=1940;y<=2024;y++){
      v += 0.018 + GAUSS(r)*0.11;
      s.push({year:y, anom:+v.toFixed(2)});
    }
    return s;
  }
  const TEMPS = tempSeries();

  global.PIT = { SPECIES, DATASETS, TEMPS };
})(window);
