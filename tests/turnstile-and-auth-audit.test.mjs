import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import {
  createSlidingRateLimiter,
  DEFAULT_ALLOWED_TURNSTILE_HOSTNAMES,
  isTurnstileEnabled,
  verifyTurnstileToken,
} from "../src/lib/turnstileContract.ts";

test("Turnstile contract valida sitekey, hostname, action e rejeita token ausente, inválido ou reutilizado (replay)", async () => {
  assert.equal(isTurnstileEnabled(""), false);
  assert.equal(isTurnstileEnabled(undefined), false);
  assert.equal(isTurnstileEnabled("0x4AAAAAAA_valid_site_key"), true);

  const missing = await verifyTurnstileToken("", "secret");
  assert.equal(missing.ok, false);
  assert.ok(missing.errorCodes.includes("missing-input-secret-or-response"));

  const replayCache = new Map();
  const okFetch = async () =>
    new Response(
      JSON.stringify({ success: true, hostname: "www.semearsf.org", action: "environmental_report" }),
      { status: 200 }
    );

  // Primeira validação aprovada
  const okRes = await verifyTurnstileToken("tok-unique-1", "sec-456", {
    remoteIp: "127.0.0.1",
    expectedAction: "environmental_report",
    allowedHostnames: DEFAULT_ALLOWED_TURNSTILE_HOSTNAMES,
    replayCache,
    nowMs: 1000,
    fetchImpl: okFetch,
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.hostname, "www.semearsf.org");

  // Reutilização do mesmo token deve ser rejeitada (replay)
  const replayed = await verifyTurnstileToken("tok-unique-1", "sec-456", {
    remoteIp: "127.0.0.1",
    expectedAction: "environmental_report",
    allowedHostnames: DEFAULT_ALLOWED_TURNSTILE_HOSTNAMES,
    replayCache,
    nowMs: 2000,
    fetchImpl: okFetch,
  });
  assert.equal(replayed.ok, false);
  assert.deepEqual(replayed.errorCodes, ["token-replayed"]);

  // Hostname não autorizado deve ser rejeitado
  const badHost = await verifyTurnstileToken("tok-unique-2", "sec-456", {
    expectedAction: "environmental_report",
    allowedHostnames: DEFAULT_ALLOWED_TURNSTILE_HOSTNAMES,
    replayCache,
    fetchImpl: async () =>
      new Response(JSON.stringify({ success: true, hostname: "evil.example.com", action: "environmental_report" }), { status: 200 }),
  });
  assert.equal(badHost.ok, false);
  assert.deepEqual(badHost.errorCodes, ["hostname-mismatch"]);

  // Action divergente deve ser rejeitada
  const badAction = await verifyTurnstileToken("tok-unique-3", "sec-456", {
    expectedAction: "environmental_report",
    allowedHostnames: DEFAULT_ALLOWED_TURNSTILE_HOSTNAMES,
    replayCache,
    fetchImpl: async () =>
      new Response(JSON.stringify({ success: true, hostname: "www.semearsf.org", action: "other_action" }), { status: 200 }),
  });
  assert.equal(badAction.ok, false);
  assert.deepEqual(badAction.errorCodes, ["action-mismatch"]);
});

test("rate limiter por janela deslizante bloqueia excesso de envios", () => {
  const rl = createSlidingRateLimiter(60_000, 3);
  assert.equal(rl.check("ip1", 1000).allowed, true);
  assert.equal(rl.check("ip1", 2000).allowed, true);
  assert.equal(rl.check("ip1", 3000).allowed, true);
  const fourth = rl.check("ip1", 4000);
  assert.equal(fourth.allowed, false);
  assert.ok(fourth.retryAfterSeconds > 0);
});

test("auditoria estática confirma encaminhamento ponta a ponta do token Turnstile e ausência de segredo no cliente", () => {
  const listSrc = fs.readFileSync(new URL("../src/pages/conversar/ConversarListPage.tsx", import.meta.url), "utf8");
  const detailSrc = fs.readFileSync(new URL("../src/pages/conversar/ConversarDetailPage.tsx", import.meta.url), "utf8");
  const apiSrc = fs.readFileSync(new URL("../src/lib/api/content.ts", import.meta.url), "utf8");
  const serverReportSrc = fs.readFileSync(new URL("../api/environmental-reports.ts", import.meta.url), "utf8");
  const serverCommentSrc = fs.readFileSync(new URL("../supabase/functions/submit-comment/index.ts", import.meta.url), "utf8");

  assert.match(listSrc, /turnstile_token:\s*turnstileToken/);
  assert.match(detailSrc, /turnstile_token:\s*turnstileToken/);
  assert.match(apiSrc, /"Idempotency-Key":\s*idempotencyKey/);
  assert.match(apiSrc, /"cf-turnstile-response":\s*payload\.turnstile_token/);
  assert.match(apiSrc, /turnstileToken:\s*payload\.turnstile_token/);
  assert.match(serverReportSrc, /verifyTurnstileToken/);
  assert.match(serverCommentSrc, /challenges\.cloudflare\.com\/turnstile\/v0\/siteverify/);

  // Nenhum segredo Turnstile exposto ao cliente
  assert.doesNotMatch(listSrc, /TURNSTILE_SECRET_KEY/);
  assert.doesNotMatch(detailSrc, /TURNSTILE_SECRET_KEY/);
  assert.doesNotMatch(apiSrc, /TURNSTILE_SECRET_KEY/);

  // AdminGuard + auth.ts
  const authSrc = fs.readFileSync(new URL("../src/lib/supabase/auth.ts", import.meta.url), "utf8");
  const guardSrc = fs.readFileSync(new URL("../src/components/AdminGuard.tsx", import.meta.url), "utf8");
  assert.match(authSrc, /supabase\.auth\.getUser\(\)/);
  assert.match(authSrc, /\.from\("admin_users"\)/);
  assert.match(guardSrc, /onAuthStateChange/);
  assert.match(guardSrc, /Navigate to="\/admin\/login"/);
});
