// Reference implementation, no production data or network side effects at import.
const H = 3600000, Q = 900000;
const POLLUTANTS = ['pm25_ug_m3','pm10_ug_m3'];
export const METRICS = ['temperature_c','relative_humidity_pct','precipitation_mm','wind_speed_ms','wind_direction_deg'];
const valid = v => typeof v === 'number' && Number.isFinite(v);
function utc(s) {
  if (typeof s !== 'string' || !/(Z|[+-]00:00)$/i.test(s)) throw Error('Explicit UTC timestamp required');
  const t = Date.parse(s); if (!Number.isFinite(t)) throw Error('Invalid timestamp'); return t;
}
const iso = t => new Date(t).toISOString();
const mean = a => a.length ? a.reduce((s,v)=>s+v,0)/a.length : null;
const nonnegative = v => valid(v) && v>=0 ? v : null;
function metValue(k,v) {
  if (!valid(v)) return null;
  if (k==='temperature_c') return v;
  if (k==='relative_humidity_pct') return v>=0 && v<=100 ? v:null;
  if (k==='wind_direction_deg') return v>=0 && v<=360 ? v%360:null;
  return nonnegative(v);
}
function windowBounds(start,end) {
  const a=utc(start), b=utc(end);
  if (a%H || b%H || b<=a || (b-a)/H>24*31) throw Error('Require hourly UTC boundaries, max 31 days');
  return [a,b];
}
// Only accepts public API projected rows, one selected station, 15-minute duration.
// timestampMode='label' is explicitly NOT a physical interval match.
export function pairSeries({readings,weather,stationId,source,publication,start,end,timestampMode='label',weatherTimestampMode='label',pollutant}) {
  if (!POLLUTANTS.includes(pollutant)) throw Error('Unsupported pollutant/unit');
  if (!['preliminary','reviewed'].includes(publication)) throw Error('Public provenance required');
  if (!['label','start','end'].includes(timestampMode)||!['label','start','end'].includes(weatherTimestampMode)) throw Error('Invalid timestamp semantics');
  if (!Number.isInteger(stationId)||!source) throw Error('Station and source required');
  const [a,b]=windowBounds(start,end), buckets=new Map(), seen=new Set(), met=new Map();
  for (const r of readings) {
    if (r.station_id!==stationId || r.averaging_period_seconds!==900) throw Error('Mixed station or interval');
    const t=utc(r.measured_at)-(timestampMode==='end'?Q:0);
    if(t<a||t>=b) continue;
    if(t%Q) throw Error('Unaligned quarter-hour');
    if(seen.has(t)) throw Error('Duplicate quarter-hour'); seen.add(t);
    const h=Math.floor(t/H)*H, arr=buckets.get(h)||[]; arr.push(nonnegative(r[pollutant])); buckets.set(h,arr);
  }
  for (const r of weather) {
    // One selected source; caller normalizes each provider's units and missing sentinel first.
    if(r.source!==source) throw Error('Mixed meteorological sources');
    const t=utc(r.timestamp)-(weatherTimestampMode==='end'?H:0);
    if(t<a||t>=b) continue;
    if(t%H||met.has(t)) throw Error('Duplicate or unaligned weather hour');
    met.set(t,r);
  }
  const hours=[];
  for(let t=a;t<b;t+=H){
    const q=buckets.get(t)||[], m=met.get(t), values={};
    for(const k of METRICS) values[k]=metValue(k,m?.[k]);
    const pm=q.length===4&&q.every(valid)?mean(q):null;
    hours.push({timestamp:iso(t),pm,quarterRows:q.length,validQuarters:q.filter(valid).length,...values});
  }
  // Meteorological variables may represent instantaneous samples, not hourly means.
  // Never infer physical equivalence even when both timestamp conventions are known.
  return {stationId,source,publication,pollutant,unit:'µg/m³',alignment:'exploratory_utc_label',timestampMode,weatherTimestampMode,expectedHours:hours.length,completePmHours:hours.filter(h=>valid(h.pm)).length,hours};
}
function corr(xs,ys){
  if(xs.length<10) return null; // conservative presentation policy, not a significance test
  const mx=mean(xs),my=mean(ys);let xx=0,yy=0,xy=0;
  for(let i=0;i<xs.length;i++){const x=xs[i]-mx,y=ys[i]-my;xx+=x*x;yy+=y*y;xy+=x*y;}
  return xx>0&&yy>0?Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy))):null;
}
function rank(xs){const s=xs.map((x,i)=>({x,i})).sort((a,b)=>a.x-b.x), out=[];for(let i=0;i<s.length;){let j=i+1;while(j<s.length&&s[j].x===s[i].x)j++;for(let k=i;k<j;k++)out[s[k].i]=(i+1+j)/2;i=j;}return out;}
function stats(a){return {n:a.length,mean:mean(a),min:a.length?Math.min(...a):null,max:a.length?Math.max(...a):null};}
export function summarize(result,{rainThresholdMm=0.1,calmThresholdMs=0.5}={}){
  if(!valid(rainThresholdMm)||rainThresholdMm<=0||!valid(calmThresholdMs)||calmThresholdMs<0)throw Error('Invalid analysis threshold');
  const summaries={};
  for(const k of METRICS.filter(k=>k!=='wind_direction_deg')){
    const p=result.hours.filter(h=>valid(h.pm)&&valid(h[k]));const x=p.map(h=>h[k]),y=p.map(h=>h.pm);
    summaries[k]={n:p.length,expected:result.expectedHours,coverage:p.length/result.expectedHours,pearson:corr(x,y),spearman:corr(rank(x),rank(y)),pairs:p.map(h=>({timestamp:h.timestamp,x:h[k],y:h.pm}))};
  }
  const rainy=[],dry=[],subthreshold=[],direction=Array.from({length:16},(_,i)=>({sector:i,centerDegrees:i*22.5,values:[]}));let calm=0,windMissing=0,rainMissing=0;
  for(const h of result.hours){if(!valid(h.pm))continue;
    if(!valid(h.precipitation_mm))rainMissing++;else if(h.precipitation_mm===0)dry.push(h.pm);else if(h.precipitation_mm>=rainThresholdMm)rainy.push(h.pm);else subthreshold.push(h.pm);
    if(!valid(h.wind_speed_ms))windMissing++;else if(h.wind_speed_ms<calmThresholdMs)calm++;else if(!valid(h.wind_direction_deg))windMissing++;else direction[Math.floor((h.wind_direction_deg+11.25)/22.5)%16].values.push(h.pm);
  }
  return {metrics:summaries,rain:{thresholdMm:rainThresholdMm,dry:stats(dry),rainy:stats(rainy),subthreshold:stats(subthreshold),missing:rainMissing},wind:{calmThresholdMs,calm,missing:windMissing,sectors:direction.map(({values,...d})=>({...d,...stats(values)}))}};
}
// Fetch only public projected rows. No persistent cache, no privileged key.
// An explicit editorial enablement is required for preliminary mode; caller must own that gate.
export async function fetchPublicReadings(client,{stationId,start,end,publication='reviewed',allowPreliminary=false,timestampMode='label'}){
  if(!Number.isInteger(stationId)||!['reviewed','preliminary'].includes(publication)||!['label','start','end'].includes(timestampMode))throw Error('Invalid query');
  if(publication==='preliminary'&&!allowPreliminary)throw Error('Preliminary analysis disabled');
  const [a,b]=windowBounds(start,end),shift=timestampMode==='end'?Q:0;
  const table=publication==='reviewed'?'aurassure_public_measurements':'aurassure_preliminary_readings';
  const rows=[],pageSize=500,seen=new Set();
  for(let offset=0;offset<4000;offset+=pageSize){
    const {data,error}=await client.from(table).select('station_id,measured_at,averaging_period_seconds,pm25_ug_m3,pm10_ug_m3').eq('station_id',stationId).eq('averaging_period_seconds',900).gte('measured_at',iso(a+shift)).lt('measured_at',iso(b+shift)).order('measured_at',{ascending:true}).range(offset,offset+pageSize-1);
    if(error||!Array.isArray(data))throw Error('Public series unavailable');
    for(const r of data){const t=utc(r.measured_at);if(r.station_id!==stationId||r.averaging_period_seconds!==900||t<a+shift||t>=b+shift||seen.has(t))throw Error('Public series changed or invalid during pagination');seen.add(t);rows.push(r);}
    if(data.length<pageSize)return rows;
  }
  throw Error('Public series exceeded query limit');
}
