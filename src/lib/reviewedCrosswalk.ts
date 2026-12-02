import type { PublicReading } from './environmentalCrosswalk.mjs';

// Public anonymous access only. A second identical read detects changes during pagination;
// requests are aborted on view changes and data is never persisted locally.
export async function loadReviewedReadings(baseUrl:string, anonKey:string, stationId:number, start:string, end:string, signal:AbortSignal, fetcher:typeof fetch=fetch):Promise<PublicReading[]> {
  const read = async () => {
    const rows:PublicReading[]=[];
    for(let offset=0;offset<4000;offset+=500){
      const url=new URL('/rest/v1/aurassure_public_measurements',baseUrl);
      const q=url.searchParams;
      q.set('select','station_id,measured_at,averaging_period_seconds,pm25_ug_m3,pm10_ug_m3');
      q.set('station_id',`eq.${stationId}`);q.set('averaging_period_seconds','eq.900');
      q.append('measured_at',`gte.${start}`);q.append('measured_at',`lt.${end}`);
      q.set('order','measured_at.asc');q.set('limit','500');q.set('offset',String(offset));
      const response=await fetcher(url,{signal,cache:'no-store',headers:{apikey:anonKey,Authorization:`Bearer ${anonKey}`,Accept:'application/json'}});
      if(!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw Error('public_series_unavailable');
      const batch:unknown=await response.json();
      if(!Array.isArray(batch)) throw Error('invalid_public_series');
      rows.push(...batch as PublicReading[]);
      if(batch.length<500) return rows;
    }
    throw Error('public_series_limit');
  };
  const first=await read();const second=await read();
  if(JSON.stringify(first)!==JSON.stringify(second)) throw Error('public_series_changed');
  return second;
}
