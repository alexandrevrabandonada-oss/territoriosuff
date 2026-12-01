export type Pollutant = 'pm25_ug_m3' | 'pm10_ug_m3';
export type PublicReading = { station_id: number; measured_at: string; averaging_period_seconds: number; pm25_ug_m3: number | null; pm10_ug_m3: number | null };
export type WeatherReading = { timestamp: string; source: string; temperature_c: number | null; relative_humidity_pct: number | null; precipitation_mm: number | null; wind_speed_ms: number | null; wind_direction_deg: number | null };
export type PairedHour = WeatherReading & { pm: number | null; quarterRows: number; validQuarters: number };
export type Crosswalk = {stationId:number;source:string;publication:'reviewed'|'preliminary';pollutant:Pollutant;unit:string;alignment:string;expectedHours:number;completePmHours:number;hours:PairedHour[]};
export function pairSeries(args:{readings:PublicReading[];weather:WeatherReading[];stationId:number;source:string;publication:'reviewed'|'preliminary';start:string;end:string;pollutant:Pollutant;timestampMode?:'label'|'start'|'end';weatherTimestampMode?:'label'|'start'|'end'}):Crosswalk;
export type MetricSummary = {n:number;expected:number;coverage:number;pearson:number|null;spearman:number|null;pairs:{timestamp:string;x:number;y:number}[]};
export function summarize(result:Crosswalk):{metrics:Record<string,MetricSummary>;rain:{thresholdMm:number;dry:{n:number;mean:number|null};rainy:{n:number;mean:number|null};subthreshold:{n:number;mean:number|null};missing:number};wind:{calm:number;missing:number;sectors:{sector:number;centerDegrees:number;n:number;mean:number|null}[]}};
