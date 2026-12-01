import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { pairSeries, summarize, type Crosswalk, type Pollutant, type WeatherReading } from '../../lib/environmentalCrosswalk.mjs';
import { loadReviewedReadings } from '../../lib/reviewedCrosswalk';
import { AURASSURE_STATION_REFERENCES } from '../../lib/aurassure/stationReferenceLocations';

type ModelRow={hourUtc:string;temperature:number|null;relativeHumidity:number|null;precipitation:number|null;windSpeed:number|null;windDirection:number|null};
type Props={source:string; sourceLabel:string; day:string; rows:ModelRow[]};
const metrics=[['wind_speed_ms','Velocidade do vento (m/s)'],['temperature_c','Temperatura (°C)'],['relative_humidity_pct','Umidade (%)'],['precipitation_mm','Precipitação modelada (mm)']] as const;
const fmt=(x:number|null)=>x===null?'—':x.toLocaleString('pt-BR',{maximumFractionDigits:2});
export function EnvironmentalCrosswalk({source,sourceLabel,day,rows}:Props){
 const [station,setStation]=useState(46560),[pollutant,setPollutant]=useState<Pollutant>('pm25_ug_m3'),[data,setData]=useState<Crosswalk|null>(null),[state,setState]=useState<'loading'|'ready'|'error'>('loading'),[revision,setRevision]=useState(0),[metric,setMetric]=useState<(typeof metrics)[number][0]>('wind_speed_ms');
 useEffect(()=>{const refresh=()=>{setData(null);setState('loading');setRevision(n=>n+1)};window.addEventListener('focus',refresh);const timer=window.setInterval(refresh,60000);return()=>{window.removeEventListener('focus',refresh);window.clearInterval(timer)}},[]);
 useEffect(()=>{
  const abort=new AbortController();setData(null);setState('loading');
  const base=import.meta.env.VITE_SUPABASE_URL as string|undefined,key=import.meta.env.VITE_SUPABASE_ANON_KEY as string|undefined;
  if(!base||!key){setState('error');return()=>abort.abort()}
  const start=`${day}T00:00:00.000Z`,end=new Date(Date.parse(start)+86400000).toISOString();
  const weather:WeatherReading[]=rows.map(r=>({timestamp:r.hourUtc,source,temperature_c:r.temperature===-999?null:r.temperature,relative_humidity_pct:r.relativeHumidity,precipitation_mm:r.precipitation,wind_speed_ms:r.windSpeed,wind_direction_deg:r.windDirection}));
  loadReviewedReadings(base,key,station,start,end,abort.signal).then(readings=>{if(abort.signal.aborted)return;setData(pairSeries({readings,weather,stationId:station,source,publication:'reviewed',start,end,pollutant}));setState('ready')}).catch(()=>{if(!abort.signal.aborted){setData(null);setState('error')}});
  return()=>abort.abort();
 },[station,pollutant,source,day,rows,revision]);
 const summary=data?summarize(data):null,ref=AURASSURE_STATION_REFERENCES.find(x=>x.id===station);
 return <section className="space-y-3 rounded-xl border border-slate-300 p-4" aria-labelledby="crosswalk-title"><h3 id="crosswalk-title" className="text-lg font-bold">Meteorologia e medições revisadas</h3>
 <p>Comparação exploratória por rótulo horário UTC; os intervalos físicos podem não ser equivalentes. Modelo em grade e estação têm localizações distintas. Correlação não demonstra causalidade. Resultados preliminares permanecem desativados.</p>
 <label>Estação <select className="min-h-11 rounded border p-2" value={station} onChange={e=>{setData(null);setState('loading');setStation(Number(e.target.value))}}>{AURASSURE_STATION_REFERENCES.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>{' '}
 <label>Poluente <select className="min-h-11 rounded border p-2" value={pollutant} onChange={e=>{setData(null);setState('loading');setPollutant(e.target.value as Pollutant)}}><option value="pm25_ug_m3">PM2,5</option><option value="pm10_ug_m3">PM10</option></select></label>{' '}
 <button className="min-h-11 underline" onClick={()=>{setData(null);setState('loading');setRevision(n=>n+1)}}>Atualizar consulta</button>
 <p>Referência institucional: {ref?.name}, {ref?.neighborhood}. Não equivale à coordenada aferida do sensor. <Link className="underline" to="/mapa">Consultar contexto territorial no Atlas</Link>. Nenhuma concentração é atribuída aos bairros.</p>
 {state==='loading'?<p role="status">Consultando série revisada…</p>:state==='error'?<p role="status">Série revisada indisponível. Atualize a consulta quando houver conexão.</p>:!data?.completePmHours?<p role="status">Não há horas completas com medições aprovadas neste recorte.</p>:summary&&<><p>Fonte meteorológica: {sourceLabel}; {day} UTC. {data.completePmHours} de {data.expectedHours} horas têm quatro leituras válidas de {pollutant==='pm25_ug_m3'?'PM2,5':'PM10'} (µg/m³).</p>
 <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tabela com rolagem horizontal"><table><caption>Estatísticas exploratórias por variável; cobertura sobre horas do recorte</caption><thead><tr><th>Variável</th><th>Pares</th><th>Cobertura</th><th>Pearson</th><th>Spearman</th></tr></thead><tbody>{metrics.map(([key,label])=>{const m=summary.metrics[key];return <tr key={key}><th scope="row">{label}</th><td>{m.n}</td><td>{fmt(m.coverage*100)}%</td><td>{fmt(m.pearson)}</td><td>{fmt(m.spearman)}</td></tr>})}</tbody></table></div>
 <label>Variável para dispersão <select className="min-h-11 rounded border p-2" value={metric} onChange={e=>setMetric(e.target.value as typeof metric)}>{metrics.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
 <Scatter pairs={summary.metrics[metric].pairs} label={metrics.find(([key])=>key===metric)?.[1]||metric}/>
 <button type="button" className="min-h-11 underline" onClick={()=>{const cells=(a:(string|number|null)[])=>a.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(';');const csv=[cells(['fonte','estacao','data_utc','poluente','unidade','variavel','valor_meteorologico','concentracao_ug_m3','alinhamento']),...summary.metrics[metric].pairs.map(p=>cells([sourceLabel,ref?.name||station,p.timestamp,pollutant,'µg/m³',metric,p.x,p.y,'exploratorio_por_rotulo_utc']))].join('\r\n');const u=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download='cruzamento-revisado.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}}>Exportar pares revisados CSV</button>
 <p>Chuva: {summary.rain.dry.n} pares sem chuva, {summary.rain.subthreshold.n} abaixo de {summary.rain.thresholdMm} mm e {summary.rain.rainy.n} no limiar ou acima; {summary.rain.missing} sem chuva informada. O limiar é exploratório.</p>
 <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tabela com rolagem horizontal"><table><caption>Concentração por setor de origem do vento, sem calmarias</caption><thead><tr><th>Centro do setor</th><th>Pares</th><th>Média (µg/m³)</th></tr></thead><tbody>{summary.wind.sectors.map(s=><tr key={s.sector}><th scope="row">{s.centerDegrees}°</th><td>{s.n}</td><td>{fmt(s.mean)}</td></tr>)}</tbody></table></div><p>{summary.wind.calm} calmarias; {summary.wind.missing} ventos indisponíveis entre horas com concentração.</p>
 </>}
 </section>
}

function Scatter({pairs,label}:{pairs:{timestamp:string;x:number;y:number}[];label:string}){
 if(!pairs.length)return <p>Sem pares válidos para {label}.</p>;
 const xmin=Math.min(...pairs.map(p=>p.x)),xmax=Math.max(...pairs.map(p=>p.x)),ymin=Math.min(...pairs.map(p=>p.y)),ymax=Math.max(...pairs.map(p=>p.y));
 return <figure><figcaption>Dispersão: {label} e concentração (µg/m³); {pairs.length} pares</figcaption><svg viewBox="0 0 320 160" role="img" aria-label={`Dispersão de ${label} e concentração. Valores na tabela seguinte.`}>{pairs.map(p=><circle key={p.timestamp} cx={15+290*(p.x-xmin)/(xmax-xmin||1)} cy={145-130*(p.y-ymin)/(ymax-ymin||1)} r="3" fill="#075985"/>)}</svg><div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tabela com rolagem horizontal"><table><caption>Pares horários para {label}</caption><thead><tr><th>Hora UTC</th><th>{label}</th><th>Concentração (µg/m³)</th></tr></thead><tbody>{pairs.map(p=><tr key={p.timestamp}><th scope="row">{p.timestamp}</th><td>{fmt(p.x)}</td><td>{fmt(p.y)}</td></tr>)}</tbody></table></div></figure>
}
