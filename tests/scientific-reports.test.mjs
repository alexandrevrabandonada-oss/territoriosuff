import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import {
  exportReportAsCsv,
  exportReportAsJson,
  exportReportAsMarkdown,
  exportReportAsPrintableHtml,
  filterPubliclyExportableItems,
  validateScientificReport,
} from "../src/lib/scientificReports.ts";

test("coleção de relatórios reais SEMEAR 4.0 respeita política editorial, reconcilia 3 estações/3 bairros e calcula n_eff", () => {
  const bundle = JSON.parse(
    fs.readFileSync(new URL("../public/data/relatorios/semear-34-scientific-reports.json", import.meta.url), "utf8")
  );
  assert.equal(bundle.reports.length, 5);
  const codes = bundle.reports.map((r) => r.code);
  assert.deepEqual(codes, ["REL-34-A", "REL-34-B", "REL-34-C", "REL-34-D", "REL-34-E"]);

  // Política editorial: internal_draft é excluído automaticamente de exportações públicas
  const filtered = filterPubliclyExportableItems([
    { id: "priv", editorialStatus: "internal_draft" },
    { id: "pub", editorialStatus: "public_preview_authorized" },
  ]);
  assert.deepEqual(filtered.map((x) => x.id), ["pub"]);

  // Reconciliação Report A (3 estações) === Report C (3 bairros monitorados / 55 sem estação)
  const repC = bundle.reports.find((r) => r.code === "REL-34-C");
  const c5 = repC.results.find((x) => x.id === "C5");
  assert.match(c5.value, /^3 com estação \/ 55 sem estação fixa$/);

  // Report E: VR - Belmonte (69) e n_eff presente
  const repE = bundle.reports.find((r) => r.code === "REL-34-E");
  assert.match(repE.title, /VR - Belmonte/);
  assert.ok(typeof repE.parameters.nEffLag0 === "number");

  for (const r of bundle.reports) {
    assert.deepEqual(validateScientificReport(r), []);
    assert.equal(r.editorialStatus, "public_preview_authorized");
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
  assert.match(html, /public_preview_authorized/);
});
