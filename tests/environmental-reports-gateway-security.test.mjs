import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

const gatewayPath = path.resolve(
  "D:/Codex/2026-11-04/https-www-semearsf-org-https-www/work/official-candidate-semear31-2ae2f98/environmental_reports_gateway.mjs"
);
const { handleEnvironmentalReport } = await import(pathToFileURL(gatewayPath).href);

const baseEnv = {
  SEMEAR_REPORTS_WRITE_MODE: "reviewed-production-only",
  SEMEAR_PUBLIC_WRITES_ENABLED: "true",
  REPORTS_TURNSTILE_SECRET: "turnstile-test-secret",
  REPORTS_HASH_SALT: "0123456789abcdef0123456789abcdef",
  REPORTS_INTERNAL_TOKEN: "abcdef0123456789abcdef0123456789",
  REPORTS_GUARD: {
    async fetch() {
      return new Response(JSON.stringify({ allow: true }), { status: 200 });
    }
  },
  REPORTS_WRITER: {
    async fetch() {
      return new Response(JSON.stringify({ id: "rep-test-1" }), { status: 201 });
    }
  }
};

function makeReq(url, init = {}) {
  return new Request(url, init);
}

test("gateway rejects non-POST with 405 and returns null for unrelated paths", async () => {
  const other = await handleEnvironmentalReport(makeReq("https://www.semearsf.org/api/other"), baseEnv);
  assert.equal(other, null);

  const getRes = await handleEnvironmentalReport(makeReq("https://www.semearsf.org/api/environmental-reports", { method: "GET" }), baseEnv);
  assert.equal(getRes.status, 405);
  assert.equal(getRes.headers.get("Allow"), "POST");
  assert.equal(getRes.headers.get("Cache-Control"), "no-store");
});

test("gateway fails closed with 503 on pages.dev, non-canonical origin, or disabled writes", async () => {
  const pagesRes = await handleEnvironmentalReport(
    makeReq("https://preview.semearsf-resgate-20261112.pages.dev/api/environmental-reports", { method: "POST" }),
    baseEnv
  );
  assert.equal(pagesRes.status, 503);
  assert.equal((await pagesRes.json()).error, "staging_writes_disabled");

  const disabledRes = await handleEnvironmentalReport(
    makeReq("https://www.semearsf.org/api/environmental-reports", { method: "POST" }),
    { ...baseEnv, SEMEAR_PUBLIC_WRITES_ENABLED: "false" }
  );
  assert.equal(disabledRes.status, 503);
  assert.equal((await disabledRes.json()).error, "public_writes_disabled");

  const missingSecrets = await handleEnvironmentalReport(
    makeReq("https://www.semearsf.org/api/environmental-reports", { method: "POST" }),
    { SEMEAR_REPORTS_WRITE_MODE: "reviewed-production-only", SEMEAR_PUBLIC_WRITES_ENABLED: "true" }
  );
  assert.equal(missingSecrets.status, 503);
  assert.equal((await missingSecrets.json()).error, "reports_not_configured");
});

test("gateway enforces Origin, Content-Type, body size limit (8192 bytes), and payload validation", async () => {
  const badOrigin = await handleEnvironmentalReport(
    makeReq("https://www.semearsf.org/api/environmental-reports", {
      method: "POST",
      headers: { Origin: "https://evil.example", "CF-Connecting-IP": "198.51.100.1" }
    }),
    baseEnv
  );
  assert.equal(badOrigin.status, 403);

  const badMime = await handleEnvironmentalReport(
    makeReq("https://www.semearsf.org/api/environmental-reports", {
      method: "POST",
      headers: {
        Origin: "https://www.semearsf.org",
        "CF-Connecting-IP": "198.51.100.1",
        "Idempotency-Key": "11111111-1111-4111-8111-111111111111",
        "Content-Type": "text/plain"
      },
      body: "{}"
    }),
    baseEnv
  );
  assert.equal(badMime.status, 415);

  const oversized = await handleEnvironmentalReport(
    makeReq("https://www.semearsf.org/api/environmental-reports", {
      method: "POST",
      headers: {
        Origin: "https://www.semearsf.org",
        "CF-Connecting-IP": "198.51.100.1",
        "Idempotency-Key": "11111111-1111-4111-8111-111111111111",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ pad: "x".repeat(9000) })
    }),
    baseEnv
  );
  assert.equal(oversized.status, 413);

  const invalidPayload = await handleEnvironmentalReport(
    makeReq("https://www.semearsf.org/api/environmental-reports", {
      method: "POST",
      headers: {
        Origin: "https://www.semearsf.org",
        "CF-Connecting-IP": "198.51.100.1",
        "Idempotency-Key": "11111111-1111-4111-8111-111111111111",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        reporter_name: "Ana",
        category: "invalid_category",
        location: "Belmonte",
        description: "Curto",
        turnstile_token: ""
      })
    }),
    baseEnv
  );
  assert.equal(invalidPayload.status, 400);
});
