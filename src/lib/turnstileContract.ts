export const TURNSTILE_SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
export const TURNSTILE_SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export function isTurnstileEnabled(siteKey: string | undefined | null): boolean {
  return typeof siteKey === "string" && siteKey.trim().length >= 10;
}

export interface TurnstileVerificationResult {
  ok: boolean;
  errorCodes: string[];
  hostname?: string;
}

/**
 * Contrato server-side para validação de token Cloudflare Turnstile via Siteverify.
 * Falha de forma fechada (fail-closed) quando token ou segredo estão ausentes.
 */
export async function verifyTurnstileToken(
  token: string,
  secretKey: string,
  remoteIp?: string,
  fetchImpl: typeof fetch = fetch
): Promise<TurnstileVerificationResult> {
  if (!token || !token.trim() || !secretKey || !secretKey.trim()) {
    return { ok: false, errorCodes: ["missing-input-secret-or-response"] };
  }
  const params = new URLSearchParams();
  params.set("secret", secretKey.trim());
  params.set("response", token.trim());
  if (remoteIp) params.set("remoteip", remoteIp);

  const res = await fetchImpl(TURNSTILE_SITEVERIFY_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  });
  if (!res.ok) {
    return { ok: false, errorCodes: [`http-${res.status}`] };
  }
  const json = (await res.json()) as { success?: boolean; "error-codes"?: string[]; hostname?: string };
  return {
    ok: json.success === true,
    errorCodes: Array.isArray(json["error-codes"]) ? json["error-codes"] : [],
    hostname: json.hostname,
  };
}
