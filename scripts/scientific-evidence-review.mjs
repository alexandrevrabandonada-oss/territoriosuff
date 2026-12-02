import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { diagnoseInstrumentSeries } from './aurassure-instrument-diagnostics.mjs';

/** Offline scientific review. Input bytes and source metadata remain unchanged. */
export function inspectEvidence(bytes) {
  const payload=JSON.parse(bytes.toString('utf8'));
  const {source,series}=payload;
  if(!source || typeof source.id!=='string' || !source.id.trim() || typeof source.provenance!=='string' || !source.provenance.trim() || !Array.isArray(series)) throw Error('invalid_source_metadata');
  const seen=new Set();
  const reports=series.map(item=>{
    if(!item || typeof item.id!=='string' || !item.id.trim() || seen.has(item.id) || typeof item.unit!=='string' || !item.unit.trim()) throw Error('invalid_series_metadata');
    seen.add(item.id);
    const diagnostic=diagnoseInstrumentSeries(item);
    return {id:item.id,unit:item.unit,periodSeconds:diagnostic.period,rows:diagnostic.rows,flags:diagnostic.flags};
  });
  return {version:1,purpose:'exploratory_review_only',publication:'not_authorized',source:{id:source.id,provenance:source.provenance,sha256:createHash('sha256').update(bytes).digest('hex')},series:reports,limitations:['Sinais são candidatos à revisão, não prova de falha, exposição ou causalidade.','Ausência não significa zero nem ausência de poluição.','Medições preliminares e indicadores bloqueados não são homologados por este relatório.']};
}
export function renderBulletin(report) {
  const lines=['# Boletim técnico para revisão interna','',`Fonte: ${report.source.id}`,`Proveniência: ${report.source.provenance}`,`SHA-256: ${report.source.sha256}`,'','Não autorizado para publicação automática.'];
  for(const series of report.series){lines.push('',`## ${series.id}`,`Unidade: ${series.unit}; intervalo: ${series.periodSeconds} s; registros: ${series.rows}.`,`Sinais exploratórios: ${series.flags.length}.`);for(const f of series.flags)lines.push(`- ${f.kind}: ${new Date(f.from*1000).toISOString()} a ${new Date(f.through*1000).toISOString()} (${f.slots} intervalos).`)}
  return [...lines,'','## Limitações',...report.limitations.map(x=>'- '+x),''].join('\n');
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){try{if(process.argv.length!==3)throw Error('usage: node scientific-evidence-review.mjs INPUT.json');const report=inspectEvidence(readFileSync(process.argv[2]));process.stdout.write(renderBulletin(report));}catch(e){console.error('Revisão interrompida:',e.message);process.exitCode=1}}
