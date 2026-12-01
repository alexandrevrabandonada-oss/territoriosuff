import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { isTurnstileEnabled, verifyTurnstileToken } from "../src/lib/turnstileContract.ts";

test("Turnstile contract valida ativação por sitekey e falha fechada (fail-closed) sem token/segredo", async () => {
  assert.equal(isTurnstileEnabled(""), false);
  assert.equal(isTurnstileEnabled(undefined), false);
  assert.equal(isTurnstileEnabled("0x4AAAAAAA_valid_site_key"), true);

  const missing = await verifyTurnstileToken("", "secret");
  assert.equal(missing.ok, false);
  assert.ok(missing.errorCodes.includes("missing-input-secret-or-response"));

  const okRes = await verifyTurnstileToken("tok-123", "sec-456", "127.0.0.1", async () =>
    new Response(JSON.stringify({ success: true, hostname: "www.semearsf.org" }), { status: 200 })
  );
  assert.equal(okRes.ok, true);
  assert.equal(okRes.hostname, "www.semearsf.org");

  const failRes = await verifyTurnstileToken("tok-bad", "sec-456", undefined, async () =>
    new Response(JSON.stringify({ success: false, "error-codes": ["invalid-input-response"] }), { status: 200 })
  );
  assert.equal(failRes.ok, false);
  assert.deepEqual(failRes.errorCodes, ["invalid-input-response"]);
});

test("auditoria estática de AdminGuard e auth confirma uso de getUser() e revogação por onAuthStateChange", () => {
  const authSrc = fs.readFileSync(new URL("../src/lib/supabase/auth.ts", import.meta.url), "utf8");
  const guardSrc = fs.readFileSync(new URL("../src/components/AdminGuard.tsx", import.meta.url), "utf8");
  assert.match(authSrc, /supabase\.auth\.getUser\(\)/);
  assert.match(authSrc, /\.from\("admin_users"\)/);
  assert.match(guardSrc, /onAuthStateChange/);
  assert.match(guardSrc, /Navigate to="\/admin\/login"/);
});
