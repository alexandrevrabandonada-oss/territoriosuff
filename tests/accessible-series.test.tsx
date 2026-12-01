import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AccessibleSeriesTable } from "../src/components/AccessibleSeriesTable";
import { SeasonalityHeatmap } from "../src/components/air/SeasonalityHeatmap";

test("the table preserves zero, missing values, units and first-page bounds", () => {
  const timestamps = Array.from({ length: 26 }, (_, i) => new Date(Date.UTC(2024, 0, 1, 0, i)).toISOString());
  const html = renderToStaticMarkup(<AccessibleSeriesTable timestamps={timestamps} series={[
    { label: "MP10", unit: "µg/m³", values: [0, null, ...Array(24).fill(9)] },
  ]} />);
  assert.match(html, /MP10.*µg\/m³/);
  assert.match(html, /<td>0<\/td>/);
  assert.match(html, /<td>—<\/td>/);
  assert.match(html, /Página 1 de 2/);
});

test("heatmap table distinguishes absent data from low coverage", () => {
  const episode = { station_id: "69", year: 2024, pollutant: "PM10", month: "2024-01", coverage_percent: 20,
    who_exceedance_days: 0, conama_exceedance_days: 0 };
  const html = renderToStaticMarkup(<SeasonalityHeatmap episodes={[episode] as never}
    selectedPollutant="PM10" selectedYear={2024} selectedRegime="OMS" selectedStation="69" />);
  assert.match(html, /Cobertura insuficiente/);
  assert.match(html, /Sem dados/);
});
