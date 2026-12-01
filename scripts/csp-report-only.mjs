// Candidate only: evaluated locally in report-only mode. Never modifies deployed headers.
export const reportOnlyPolicy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' https://ojedgswernwbzrcfomqq.supabase.co; frame-src 'self' https:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'";
export function localReportOnlyHeaders(){return {'Content-Security-Policy-Report-Only':reportOnlyPolicy}}
