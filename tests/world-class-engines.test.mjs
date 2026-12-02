import assert from "node:assert/strict";
import test from "node:test";

import { askSemear, SUGGESTED_QUESTIONS } from "../src/lib/askSemearEngine";
import { translateAtlas } from "../src/lib/i18n";
import {
  checkScientificCompatibility,
  getKnowledgeGraph,
  getNeighborhoodEntityId,
  getRelatedEntities
} from "../src/lib/knowledgeGraph";
import { formatCsvWithProvenance, formatJsonWithProvenance } from "../src/lib/sliceExport";

test("knowledgeGraph indexes all 58 neighborhoods, 6+ stations, 5 studies and blocks invalid cross-filters", () => {
  const graph = getKnowledgeGraph();
  const neighborhoods = graph.entities.filter((e) => e.type === "neighborhood");
  const stations = graph.entities.filter((e) => e.type === "station");
  const studies = graph.entities.filter((e) => e.type === "study");

  assert.equal(neighborhoods.length, 58);
  assert.ok(stations.length >= 6);
  assert.equal(studies.length, 5);

  const belmonteId = getNeighborhoodEntityId("Belmonte");
  assert.ok(belmonteId);
  const belmonteRelated = getRelatedEntities(belmonteId);
  assert.ok(belmonteRelated.some((r) => r.entity.id === "station:69"));

  const uffTrap = checkScientificCompatibility("uff_operacional", "sih_respiratorias");
  assert.equal(uffTrap.compatible, false);
  assert.equal(uffTrap.level, "incompatible");

  const ecoCaution = checkScientificCompatibility("pm10", "sih_respiratorias");
  assert.equal(ecoCaution.compatible, true);
  assert.equal(ecoCaution.level, "caution");
});

test("askSemear answers all benchmark questions with verified data, provenance, and causal-trap rejection", () => {
  for (const question of SUGGESTED_QUESTIONS) {
    const res = askSemear(question);
    assert.ok(res.directAnswer.length > 40, `Expected substantial answer for: ${question}`);
    assert.ok(res.provenance.source.length > 5);
    assert.ok(res.provenance.limitations.length > 10);
    assert.notEqual(res.classification, "incompativel");
  }

  const ret = askSemear("Como está o saneamento no Retiro?");
  assert.equal(ret.classification, "respondivel");
  assert.equal(ret.matchedNeighborhood, "Retiro");
  assert.ok(ret.visualRows.length >= 2);

  const asthma = askSemear("Como evoluíram as internações por asma?");
  assert.equal(asthma.classification, "parcial");
  assert.match(asthma.directAnswer, /23 meses/i);

  const causalTrap = askSemear("A poluição causou minha asma?");
  assert.equal(causalTrap.classification, "incompativel");
  assert.match(causalTrap.headline, /não permitem provar causalidade individual/i);
});

test("sliceExport embeds provenance headers and escapes formula injection cleanly", () => {
  const csv = formatCsvWithProvenance(
    [{ bairro: "Retiro", esgoto_pct: 95.3, nota: "=cmd()" }],
    {
      title: "Saneamento Retiro",
      source: "IBGE Censo 2022",
      period: "2022",
      unit: "% domicílios",
      limitations: "Não comprova tratamento de efluentes."
    }
  );
  assert.ok(csv.includes("# Fonte: IBGE Censo 2022"));
  assert.ok(csv.includes("# Limitacoes: Não comprova tratamento de efluentes."));
  assert.ok(csv.includes('"\'=cmd()"'));

  const json = JSON.parse(
    formatJsonWithProvenance([{ bairro: "Belmonte", pm10_who: 45 }], {
      title: "Belmonte",
      source: "INEA",
      period: "2020-2026",
      unit: "estação-dias",
      limitations: "Série pontual"
    })
  );
  assert.equal(json.schema, "semear-slice-export-v1");
  assert.equal(json.provenance.source, "INEA");
});

test("progressive i18n dictionary translates shell keys into pt-BR, en, and es", () => {
  assert.equal(translateAtlas("pt-BR", "atlas.title"), "SEMEAR Atlas Vivo");
  assert.equal(translateAtlas("en", "atlas.title"), "SEMEAR Living Atlas");
  assert.equal(translateAtlas("es", "atlas.mode.perguntar"), "Preguntar");
});
