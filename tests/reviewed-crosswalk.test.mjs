import test from 'node:test';
import assert from 'node:assert/strict';
import {loadReviewedReadings} from '../src/lib/reviewedCrosswalk.ts';
const row={station_id:46560,measured_at:'2026-11-19T00:00:00Z',averaging_period_seconds:900,pm25_ug_m3:0,pm10_ug_m3:null};
const start='2026-11-19T00:00:00Z',end='2026-11-20T00:00:00Z';
function handler(batches,requests){let i=0;return async (url,init)=>{requests.push({url:String(url),cache:init.cache});return new Response(JSON.stringify(batches[i++]??[]),{status:200,headers:{'content-type':'application/json'}})}}
test('only reviewed anonymous endpoint is used, without caching, and zero is preserved',async()=>{const requests=[];const result=await loadReviewedReadings('https://example.supabase.co','anon',46560,start,end,new AbortController().signal,handler([[row],[row]],requests));assert.equal(result[0].pm25_ug_m3,0);assert.equal(requests.length,2);for(const request of requests){assert.match(request.url,/aurassure_public_measurements/);assert.equal(request.cache,'no-store');assert.doesNotMatch(request.url,/preliminary|staging/);}});
test('concurrent revocation invalidates the entire result',async()=>{const requests=[];await assert.rejects(loadReviewedReadings('https://example.supabase.co','anon',46560,start,end,new AbortController().signal,handler([[row],[]],requests)),/public_series_changed/)});
test('an API error does not return prior results',async()=>{const failed=async()=>new Response('unavailable',{status:503});await assert.rejects(loadReviewedReadings('https://example.supabase.co','anon',46560,start,end,new AbortController().signal,failed),/public_series_unavailable/)});
