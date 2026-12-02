import {createHash} from 'node:crypto';
const variables=['T2M','RH2M','WS10M','WD10M','PRECTOTCORR'];
const hash=x=>createHash('sha256').update(x).digest('hex');
export function compareNasaSnapshots(beforeBytes,afterBytes,{tolerance=0}={}){
 if(!Number.isFinite(tolerance)||tolerance<0)throw Error('invalid_tolerance');
 const before=JSON.parse(beforeBytes.toString('utf8')),after=JSON.parse(afterBytes.toString('utf8'));
 const metadata=x=>({point:x.geometry?.coordinates?.slice(0,2),start:x.header?.start,end:x.header?.end,utc:x.header?.time_standard,variables:Object.keys(x.properties?.parameter||{}).sort(),units:Object.fromEntries(variables.map(k=>[k,x.parameters?.[k]?.units])),sources:x.header?.sources});
 const a=metadata(before),b=metadata(after);const differences=Object.keys(a).filter(key=>JSON.stringify(a[key])!==JSON.stringify(b[key]));if(differences.length)throw Error('metadata_or_unit_mismatch:'+differences.join(','));
 const normalized=x=>variables.map(v=>{const obj=x.properties?.parameter?.[v];if(!obj||typeof obj!=='object'||Array.isArray(obj))throw Error('schema_mismatch');return [v,Object.keys(obj).sort().map(t=>{const value=obj[t];if(!/^\d{10}$/.test(t))throw Error('timestamp_schema_mismatch');if(value===null||value===x.header.fill_value)return [t,null];if(typeof value!=='number'||!Number.isFinite(value))throw Error('invalid_value');return [t,value]})]});
 const old=normalized(before),fresh=normalized(after),counts={becameAvailable:0,becameMissing:0,modified:0,unchanged:0,bothMissing:0},byVariable={},changes=[];
 for(let i=0;i<variables.length;i++){const name=variables[i],left=new Map(old[i][1]),right=new Map(fresh[i][1]);if(left.size!==right.size||[...left.keys()].some(k=>!right.has(k)))throw Error('time_grid_mismatch');const c={becameAvailable:0,becameMissing:0,modified:0,unchanged:0,bothMissing:0};for(const [timestamp,x] of left){const y=right.get(timestamp);let kind=x===null&&y===null?'bothMissing':x===null?'becameAvailable':y===null?'becameMissing':Math.abs(x-y)>tolerance?'modified':'unchanged';c[kind]++;counts[kind]++;if(kind==='becameAvailable'||kind==='becameMissing'||kind==='modified')changes.push({variable:name,timestamp,kind,before:x,after:y})}byVariable[name]=c}
 return {method:'nasa-hourly-diff-v1',tolerance,metadata:a,rawBefore:hash(beforeBytes),rawAfter:hash(afterBytes),normalizedBefore:hash(JSON.stringify(old)),normalizedAfter:hash(JSON.stringify(fresh)),counts,byVariable,changes};
}
