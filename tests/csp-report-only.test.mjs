import test from 'node:test';import assert from 'node:assert/strict';import {localReportOnlyHeaders} from '../scripts/csp-report-only.mjs';
test('candidate CSP is report-only and never an enforced header',()=>{const h=localReportOnlyHeaders();assert.ok(h['Content-Security-Policy-Report-Only'].includes("default-src 'self'"));assert.equal(h['Content-Security-Policy'],undefined)});
