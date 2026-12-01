export const TURNSTILE_SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
export const TURNSTILE_SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export const DEFAULT_ALLOWED_TURNSTILE_HOSTNAMES = [
  "www.semearsf.org",
  "semearsf.org",
  ".semearsf-resgate-20261112.pages.dev",
  "localhost",
  "127.0.0.1",
] as const;

export function isTurnstileEnabled(siteKey: string | undefined | null): boolean {
  return typeof siteKey === "string" && siteKey.trim().length >= 10;
}

export function isAllowedTurnstileHostname(
  hostname: string | undefined,
  allowedList: readonly string[] = DEFAULT_ALLOWED_TURNSTILE_HOSTNAMES
): boolean {
  if (!hostname) return false;
  const norm = hostname.trim().toLowerCase();
  return allowedList.some((entry) => {
    const e = entry.toLowerCase();
    return e.startsWith(".") ? norm.endsWith(e) : norm === e;
  });
}

export interface TurnstileVerificationOptions {
  remoteIp?: string;
  expectedAction?: string;
  allowedHostnames?: readonly string[];
  replayCache?: Map<string, number>;
  replayTtlMs?: number;
  nowMs?: number;
  fetchImpl?: typeof fetch;
}

export interface TurnstileVerificationResult {
  ok: boolean;
  errorCodes: string[];
  hostname?: string;
  action?: string;
}

const DEFAULT_REPLAY_CACHE = new Map<string, number>();
const DEFAULT_REPLAY_TTL_MS = 10 * 60 * 1000;

function pruneReplayCache(cache: Map<string, number>, nowMs: number) {
  for (const [k, exp] of cache.entries()) {
    if (exp <= nowMs) cache.delete(k);
  }
}

/**
 * Contrato server-side para validação de token Cloudflare Turnstile via Siteverify.
 * Falha de forma fechada (fail-closed) para token/segredo ausente, inválido, expirado,
 * reutilizado (replay), hostname não autorizado ou action divergente.
 */
export async function verifyTurnstileToken(
  token: string,
  secretKey: string,
  options: TurnstileVerificationOptions = {}
): Promise<TurnstileVerificationResult> {
  const cleanToken = typeof token === "string" ? token.trim() : "";
  const cleanSecret = typeof secretKey === "string" ? secretKey.trim() : "";
  if (!cleanToken || !cleanSecret) {
    return { ok: false, errorCodes: ["missing-input-secret-or-response"] };
  }

  const nowMs = options.nowMs ?? Date.now();
  const cache = options.replayCache ?? DEFAULT_REPLAY_CACHE;
  const ttlMs = options.replayTtlMs ?? DEFAULT_REPLAY_TTL_MS;
  pruneReplayCache(cache, nowMs);

  if (cache.has(cleanToken)) {
    return { ok: false, errorCodes: ["token-replayed"] };
  }

  const params = new URLSearchParams();
  params.set("secret", cleanSecret);
  params.set("response", cleanToken);
  if (options.remoteIp) params.set("remoteip", options.remoteIp);

  const fetchImpl = options.fetchImpl ?? fetch;
  const res = await fetchImpl(TURNSTILE_SITEVERIFY_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  });
  if (!res.ok) {
    return { ok: false, errorCodes: [`http-${res.status}`] };
  }

  const json = (await res.json()) as {
    success?: boolean;
    "error-codes"?: string[];
    hostname?: string;
    action?: string;
  };
  const errorCodes = Array.isArray(json["error-codes"]) ? [...json["error-codes"]] : [];

  if (json.success !== true) {
    return { ok: false, errorCodes: errorCodes.length ? errorCodes : ["invalid-input-response"], hostname: json.hostname, action: json.action };
  }

  if (options.allowedHostnames && !isAllowedTurnstileHostname(json.hostname, options.allowedHostnames)) {
    return { ok: false, errorCodes: ["hostname-mismatch"], hostname: json.hostname, action: json.action };
  }

  if (options.expectedAction && json.action && json.action !== options.expectedAction) {
    return { ok: false, errorCodes: ["action-mismatch"], hostname: json.hostname, action: json.action };
  }

  // Registra token consumido para impedir reutilização (replay)
  cache.set(cleanToken, nowMs + ttlMs);
  return {
    ok: true,
    errorCodes: [],
    hostname: json.hostname,
    action: json.action,
  };
}

export function createSlidingRateLimiter(windowMs: number, maxRequests: number) {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  return {
    check(key: string, nowMs: number = Date.now()): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
      const current = buckets.get(key);
      if (!current || current.resetAt <= nowMs) {
        buckets.set(key, { count: 1, resetAt: nowMs + windowMs });
        return { allowed: true, remaining: Math.max(0, maxRequests - 1), retryAfterSeconds: 0 };
      }
      current.count += 1;
      const allowed = current.count <= maxRequests;
      return {
        allowed,
        remaining: Math.max(0, maxRequests - current.count),
        retryAfterSeconds: allowed ? 0 : Math.ceil((current.resetAt - nowMs) / 1000),
      };
    },
  };
}
