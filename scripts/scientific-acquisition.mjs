import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { verifyNasaPowerHourly } from './nasa-power-hourly-contract.mjs';
const digest=b=>createHash('sha256').update(b).digest('hex');
const sourceKey=/^[a-z0-9][a-z0-9-]*$/;
export function assessFreshness(sourceTimestamp,maxAgeSeconds,now) {
 if(!sourceTimestamp||!Number.isFinite(Date.parse(sourceTimestamp))||!Number.isFinite(maxAgeSeconds)||maxAgeSeconds<=0||!Number.isFinite(Date.parse(now)))return {status:'unknown'};
 const age=(Date.parse(now)-Date.parse(sourceTimestamp))/1000;if(age<0)return {status:'unknown'};
 return {status:age>maxAgeSeconds?'stale':'current',ageSeconds:age,maxAgeSeconds};
}
// JSON.parse otherwise silently discards duplicate object keys, including hourly labels.
export function rejectDuplicateJsonKeys(raw){
 JSON.parse(raw); // Validate syntax before scanning.
 const tokens=raw.match(/"(?:\\.|[^"\\])*"|[{}[\]:,]|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/g)||[];let i=0;
 function value(){const token=tokens[i++];if(token==='{'){const keys=new Set();if(tokens[i]==='}'){i++;return}for(;;){const key=JSON.parse(tokens[i++]);if(keys.has(key))throw Error('duplicate_json_key');keys.add(key);i++;value();if(tokens[i]==='}'){i++;break}i++}}else if(token==='['){if(tokens[i]===']'){i++;return}for(;;){value();if(tokens[i]===']'){i++;break}i++}}}
 value();
}
export function validatePayload(source,bytes,type){
 if(!type?.toLowerCase().includes('application/json'))throw Error('content_type_not_json');
 const raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes);if(/^\s*</.test(raw))throw Error('html_not_json');
 rejectDuplicateJsonKeys(raw);const data=JSON.parse(raw);
 if(source.adapter==='ibge-municipality'){if(data.id!==3306305||typeof data.nome!=='string'||!data.nome.trim())throw Error('schema_ibge');return {municipalityId:data.id,name:data.nome}}
 if(source.adapter==='inea-stations'){if(typeof data.dataset!=='string'||!Array.isArray(data.items)||!Number.isInteger(data.total)||data.total!==data.items.length)throw Error('schema_inea');return {dataset:data.dataset,count:data.total}}
 if(source.adapter==='nasa-power-window'){
  const quality=verifyNasaPowerHourly(Buffer.from(bytes),{sha256:digest(bytes),bytes:bytes.length,standard:'UTC'},{requestStart:'20261119',requestEnd:'20261126',gridStartUtc:'2026-11-19T00:00:00Z',gridEndExclusive:'2026-11-27T00:00:00Z',expectedSources:['GEOSIT','POWER']});
  const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
  return {...quality,seriesSha256:digest(Buffer.from(JSON.stringify(canonical(data.properties.parameter))))};
 }
 throw Error('unrecognized_adapter');
}
export async function acquire(source,options={}){
 const {fetcher=fetch,timeoutMs=15000,retries=1,sleep=ms=>new Promise(r=>setTimeout(r,ms))}=options;
 if(!sourceKey.test(source.id)||source.access!=='public-get'||!['ibge-municipality','inea-stations','nasa-power-window'].includes(source.adapter))throw Error('source_not_allowed');
 const url=new URL(source.url);if(url.protocol!=='https:'||url.username||url.password)throw Error('invalid_source_url');const allowed={'ibge-municipality':'servicodados.ibge.gov.br','inea-stations':'www.semearsf.org','nasa-power-window':'power.larc.nasa.gov'};if(url.hostname!==allowed[source.adapter])throw Error('source_host_not_allowed');
 if(!Number.isInteger(retries)||retries<0||retries>2||timeoutMs<1||timeoutMs>30000)throw Error('invalid_retry_policy');
 let last;
 for(let attempt=0;attempt<=retries;attempt++)try{
  let response;try{response=await fetcher(url,{method:'GET',redirect:'error',cache:'no-store',headers:{accept:'application/json'},signal:AbortSignal.timeout(timeoutMs)})}catch(e){if(e instanceof TypeError)e.retryable=true;throw e}
  if(!response.ok){const error=Error(`http_${response.status}`);error.retryable=response.status===429||response.status>=500;throw error}
  const declared=Number(response.headers.get('content-length'));if(Number.isFinite(declared)&&declared>2_000_000)throw Error('response_too_large');
  const bytes=Buffer.from(await response.arrayBuffer());if(bytes.length>2_000_000)throw Error('response_too_large');
  const quality=validatePayload(source,bytes,response.headers.get('content-type'));
  return {sourceId:source.id,status:'valid',hash:digest(bytes),bytes:bytes.length,quality,body:bytes};
 }catch(e){last=e;if(attempt===retries||!(e.retryable||e.name==='TimeoutError'||e.name==='AbortError'))break;await sleep(300*(attempt+1))}
 return {sourceId:source.id,status:'unavailable',error:String(last?.message||'unknown_error')};
}
export async function persistValid(root,result,observedAt=new Date().toISOString()){
 if(result.status!=='valid'||!sourceKey.test(result.sourceId)||!Buffer.isBuffer(result.body)||digest(result.body)!==result.hash)throw Error('invalid_evidence');
 const dir=path.join(root,'objects');await mkdir(dir,{recursive:true});const destination=path.join(dir,result.hash+'.json');
 try{const old=await readFile(destination);if(digest(old)!==result.hash)throw Error('stored_hash_mismatch')}catch(e){
  if(e.code!=='ENOENT')throw e;
  const tmp=path.join(dir,`.${result.hash}.${process.pid}.${Math.random().toString(16).slice(2)}.tmp`);
  try{await writeFile(tmp,result.body,{flag:'wx'});await rename(tmp,destination)}finally{await unlink(tmp).catch(error=>{if(error.code!=='ENOENT')throw error})}
 }
 const pointer=path.join(root,result.sourceId+'.latest.json'),draft=pointer+`.${process.pid}.tmp`;
 await writeFile(draft,JSON.stringify({sourceId:result.sourceId,hash:result.hash,bytes:result.bytes,observedAt,quality:result.quality},null,2)+'\n');await rename(draft,pointer);
}
