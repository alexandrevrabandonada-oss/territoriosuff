import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import {
  exportReportAsCsv,
  exportReportAsJson,
  exportReportAsMarkdown,
  exportReportAsPrintableHtml,
  validateScientificReport,
} from "../src/lib/scientificReports.ts";

test("coleção de relatórios reais SEMEAR 3.4 passa 100% na validação de rastreabilidade, hashes e status rascunho", () => {
  const bundle = JSON.parse(
    fs.readFileSync(new URL("../public/data/relatorios/semear-34-scientific-reports.json", import.meta.url), "utf8")
  );
  assert.ok(bundle.reports.length >= 4);
  const codes = bundle.reports.map((r) => r.code);
  assert.ok(codes.includes("REL-34-A"));
  assert.ok(codes.includes("REL-34-B"));
  assert.ok(codes.includes("REL-34-C"));
  assert.ok(codes.includes("REL-34-D"));

  for (const r of bundle.reports) {
    assert.deepEqual(validateScientificReport(r), []);
    assert.equal(r.editorialStatus, "draft_pending_review");
    assert.ok(r.readingLevels.public.length > 40);
    assert.ok(r.readingLevels.technical.length > 30);
    assert.ok(r.readingLevels.methodology.length > 20);
    assert.ok(r.readingLevels.evidence.length > 20);
  }
});

test("exportadores geram Markdown, CSV, JSON e HTML imprimível (PDF) acessíveis e sem vazar caminhos privados", () => {
  const bundle = JSON.parse(
    fs.readFileSync(new URL("../public/data/relatorios/semear-34-scientific-reports.json", import.meta.url), "utf8")
  );
  const first = bundle.reports[0];

  const md = exportReportAsMarkdown(first);
  assert.match(md, /REL-34-A/);
  assert.match(md, /## 8\. Contraevidências/);
  assert.doesNotMatch(md, /reports\/internal/i);

  const csv = exportReportAsCsv(first);
  assert.match(csv, /^report_code,result_id,metric,value,unit,evidence_ref/);
  assert.match(csv, /REL-34-A,A1/);

  const json = exportReportAsJson(first);
  assert.equal(JSON.parse(json).code, "REL-34-A");

  const html = exportReportAsPrintableHtml(first);
  assert.match(html, /<!DOCTYPE html>/);
  assert.match(html, /@media print/);
  assert.match(html, /draft_pending_review/);
});
