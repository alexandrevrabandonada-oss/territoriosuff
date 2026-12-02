import { useEffect, useState } from "react";
type Day = { date:string; expected:number; present:number; usable:number; invalid:number; missing:number; zero:number; rainfallMm:number|null; complete:boolean };
type Data = { station:string; municipality:string; sourceSha256:string; timeBasis:string; rows:Day[] };
export function InstrumentalRainfall() {
  const [data,setData]=useState<Data|null>(null);
  const [failed,setFailed]=useState(false);
  const [month,setMonth]=useState("2026-01");
  useEffect(()=>{const controller=new AbortController();fetch("/data/meteorologia/inea-fazenda-escola-diario-2026.json",{signal:controller.signal}).then(r=>{if(!r.ok)throw Error();return r.json() as Promise<Data>}).then(setData).catch(()=>{if(!controller.signal.aborted)setFailed(true)});return()=>controller.abort()},[]);
  const rows=data?.rows.filter(row=>row.date.startsWith(month))??[];
  return <section className="space-y-3 rounded-xl border border-slate-300 bg-white p-4 text-slate-900" aria-labelledby="rainfall-title">
    <h2 id="rainfall-title" className="text-xl font-bold">Chuva instrumental na região</h2>
    <p>Registros INEA da Fazenda Escola UBM, em Barra Mansa. As datas seguem o horário GMT informado na planilha. Não representam chuva medida em Volta Redonda.</p>
    {failed?<p role="status">Série indisponível.</p>:!data?<p role="status">Carregando série…</p>:<>
      <label className="block">Mês <select className="min-h-11 rounded border border-slate-500 p-2" value={month} onChange={e=>setMonth(e.target.value)}>{[...new Set(data.rows.map(r=>r.date.slice(0,7)))].map(m=><option key={m}>{m}</option>)}</select></label>
      <p>O acumulado reúne apenas valores classificados como brutos. Intervalos invalidados ou ausentes não são preenchidos. Dias incompletos não devem ser comparados como totais diários completos.</p>
      <div tabIndex={0} role="region" aria-label="Chuva diária na estação Fazenda Escola UBM" className="max-w-full overflow-x-auto rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"><table><caption>Chuva por dia GMT e disponibilidade dos intervalos de 15 minutos</caption><thead><tr><th>Data</th><th>Chuva observada (mm)</th><th>Intervalos utilizáveis / esperados</th><th>Estado</th></tr></thead><tbody>{rows.map(row=><tr key={row.date}><th scope="row">{row.date}</th><td>{row.rainfallMm===null?"Indisponível":row.rainfallMm.toLocaleString("pt-BR")}</td><td>{row.usable} / {row.expected}</td><td>{row.complete?"Completo":"Parcial"}</td></tr>)}</tbody></table></div>
      <p>Fonte INEA · SHA-256 do arquivo original: <code className="break-all">{data.sourceSha256}</code>.</p>
    </>}
  </section>
}
