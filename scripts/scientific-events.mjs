import {createHash} from 'node:crypto';
const idFor=(source,kind,key)=>createHash('sha256').update(JSON.stringify([source,kind,key])).digest('hex').slice(0,24);
export function deriveEvents(results, previous=[], observedAt=new Date().toISOString(),analytical=[]){
 if(!Number.isFinite(Date.parse(observedAt)))throw Error('invalid_observation_time');
 const events=[],statuses=new Map(results.map(r=>[r.sourceId,r.status]));
 function add(source,kind,key,detail,evidence){events.push({id:idFor(source,kind,key),source,kind,key,detail,evidence,review:'exploratory_only'});}
 for(const r of results){
  if(r.status!=='valid'){add(r.sourceId,'source_unavailable','http',r.error,null);continue}
  if(r.freshness?.status==='stale')add(r.sourceId,'source_stale','freshness',`Fonte desatualizada segundo limite declarado: ${r.freshness.ageSeconds}s.`,r.hash);
  if(r.comparison?.seriesChanged===true)add(r.sourceId,'source_series_revision','historical_baseline',`Série reconsultada difere da referência preservada; horas completas ${r.comparison.baselineCompleteHours}/${r.comparison.totalHours} → ${r.comparison.currentCompleteHours}/${r.comparison.totalHours}.`,r.hash);
  if(r.quality?.counts&&Number.isInteger(r.quality.slots))for(const [variable,counts] of Object.entries(r.quality.counts))if(counts.missing>0)add(r.sourceId,'missing_model_values',variable,`${counts.missing}/${r.quality.slots} horários sem valor; modelo, não medição.`,r.hash);
 }
 for(const e of analytical){if(!e.id||!e.source||!e.kind)throw Error('invalid_analytical_event');events.push(e)}
 const old=new Map(previous.map(e=>[e.id,e])),current=new Set(events.map(e=>e.id));if(current.size!==events.length)throw Error('duplicate_event_identity');
 const updated=events.map(e=>{const prior=old.get(e.id);return {...e,state:prior?(prior.state==='closed'?'reopened':prior.detail!==e.detail?'corrected':'open'):'opened',firstObserved:prior?.firstObserved||observedAt,lastObserved:observedAt}});
 for(const p of previous)if(!current.has(p.id)&&p.state!=='closed'){
  const sourceIsAvailable=statuses.get(p.source)==='valid';
  updated.push({...p,state:sourceIsAvailable?'closed':'unknown',lastObserved:sourceIsAvailable?observedAt:p.lastObserved});
 }
 return updated.sort((a,b)=>a.id.localeCompare(b.id));
}

/** Detect only observations meeting a supplied, documented analytical threshold.
 * Missing data split episodes; no legal or causal inference is made. */
export function detectThresholdEpisodes({source,variable,unit,threshold,thresholdReference,periodSeconds,rows,evidence}) {
 if(!source||!variable||!unit||!thresholdReference||!Number.isFinite(threshold)||!Number.isSafeInteger(periodSeconds)||periodSeconds<1||!Array.isArray(rows)||!evidence)throw Error('invalid_episode_contract');
 let previous=null,run=[],events=[];
 const flush=()=>{if(!run.length)return;const first=run[0],last=run.at(-1);events.push({id:idFor(source,'observed_threshold_episode',JSON.stringify([variable,unit,threshold,thresholdReference,first.epochSeconds])),source,kind:'observed_threshold_episode',variable,unit,threshold,thresholdReference,from:first.epochSeconds,through:last.epochSeconds,intervals:run.length,evidence,review:'exploratory_only'});run=[]};
 for(const row of rows){if(!Number.isSafeInteger(row.epochSeconds)||row.epochSeconds%periodSeconds||(previous!==null&&row.epochSeconds<=previous)||(row.value!==null&&(typeof row.value!=='number'||!Number.isFinite(row.value))))throw Error('invalid_or_duplicate_slot');if(previous!==null&&row.epochSeconds-previous!==periodSeconds)flush();if(row.value!==null&&row.value>=threshold)run.push(row);else flush();previous=row.epochSeconds}flush();return events;
}
/** Compare like-defined indicators; never infer exposure or population from geometry. */
export function territorialContrast({indicator,unit,definition,reference,a,b}){
 if(!indicator||!unit||!definition||!reference||![a,b].every(x=>x&&typeof x.name==='string'&&Number.isFinite(x.value)&&Number.isFinite(x.denominator)&&x.denominator>0&&x.unit===unit&&x.definition===definition&&x.reference===reference))throw Error('incompatible_territorial_contract');
 return {indicator,unit,definition,reference,areas:[a,b],difference:a.value-b.value,interpretation:'descriptive_association_not_causality_or_exposure'};
}
