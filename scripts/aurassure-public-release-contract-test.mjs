#!/usr/bin/env node
/** Regression guard: public UFF page must never read raw Aurassure observations. */
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (path) => fs.readFileSync(path, "utf8");

const app = read("src/App.tsx");
const page = read("src/pages/air/AurassureUffPage.tsx");
const landing = read("src/pages/air/RadarLandingPage.tsx");
const metadata = read("src/content/siteMetadata.ts");
const vercel = JSON.parse(read("vercel.json"));
const sitemap = read("public/sitemap.xml");
const migration = read("supabase/migrations/20261103152500_aurassure_public_release_approval_gate.sql");
const qa = read("supabase/migrations/20261103153500_aurassure_private_qa_annotations_first_gas_decay.sql");
const provenance = read("supabase/migrations/20261103165300_aurassure_enforce_public_release_provenance.sql");
const stationHealth = read("supabase/migrations/20261103165900_aurassure_station_level_operational_health.sql");
const retract = read("supabase/migrations/20261103172500_aurassure_retract_public_data_after_qa_or_source_change.sql");
const healthHistory = read("supabase/migrations/20261103174000_aurassure_private_station_health_incident_history.sql");
const postGap = read("supabase/migrations/20261103175000_aurassure_post_outage_correlated_gas_review.sql");
const unresolvedReview = read("supabase/migrations/20261103175500_aurassure_fail_closed_unresolved_qa_post_gap_first_30m.sql");
const operationalStatus = read("supabase/migrations/20261103181000_aurassure_publish_operational_station_status_only.sql");
const stationStatusHook = read("src/hooks/useAurassureStationStatus.ts");
const home = read("src/pages/HomePage.tsx");
const airQuickView = read("src/components/AirQuickView.tsx");


assert(app.includes('path="/qualidade-ar/uff"'), "UFF route missing from SPA router.");
assert(landing.includes('to="/qualidade-ar/uff"'), "UFF route missing from network landing.");
assert(metadata.includes('path: "/qualidade-ar/uff"'), "UFF SEO metadata missing.");
assert(vercel.rewrites.some((route) => route.source === "/qualidade-ar/uff" && route.destination === "/_seo/qualidade-ar--uff.html"), "UFF Vercel rewrite missing.");
assert(sitemap.includes("https://www.semearsf.org/qualidade-ar/uff"), "UFF canonical sitemap entry missing.");
assert(page.includes('.from("aurassure_public_measurements")'), "Page must query the reviewed-only table.");
assert(!page.includes("aurassure_measurements_staging"), "Page must not query the private staging dataset.");
assert(!page.includes("aurassure_api_snapshots"), "Page must not query original vendor snapshots.");
assert(!page.includes("AURASSURE_BRIDGE_TOKEN") && !page.includes("AURASSURE_ACCESS_KEY"), "No operator or vendor secrets in the browser.");
assert(page.includes("Ainda não há uma série aprovada"), "No-data state must explain publication approval.");
assert(page.includes("Não transformamos automaticamente o AQI"), "Page must distinguish the vendor AQI from the INEA IQAr.");
assert(migration.includes("enable row level security"), "Public table must enable RLS.");
assert(migration.includes("publication_state='published'"), "Public table policy must require publication approval.");
assert(migration.includes("grant select on public.aurassure_public_measurements to anon, authenticated"), "Public role needs read-only rights.");
assert(!migration.includes("insert into public.aurassure_public_measurements"), "Migration must not release unreviewed data automatically.");
assert(qa.includes("block_release") && qa.includes("cause', 'unconfirmed'"), "Anomaly must remain blocked and its cause explicitly unconfirmed.");
assert(provenance.includes("create trigger aurassure_enforce_public_release_provenance"), "Publication trigger must remain installed.");
assert(provenance.includes("source checksum mismatch"), "Public release must preserve original SHA-256.");
assert(provenance.includes("qa_status <> 'approved_for_publication'"), "Publication must require QA approval.");
assert(provenance.includes("qa.severity = 'block_release'"), "Open QA blockers must prevent release.");
assert(stationHealth.includes("coverage_degraded"), "Per-station operational coverage must be tracked.");
assert(stationHealth.includes("revoke all on aurassure_internal.station_health from public,anon,authenticated"), "Station health must remain private by default.");
assert(retract.includes("create trigger aurassure_retract_on_new_qa_block"), "New QA blocker must revoke published data.");
assert(retract.includes("create trigger aurassure_retract_on_source_change"), "Source mutation must revoke published data.");
assert(retract.includes("set publication_state='withheld'"), "Retraction must set publication withheld.");
assert(retract.includes("publication_revocations"), "Retractions must be recorded privately.");
assert(healthHistory.includes("aurassure_internal.station_incidents"), "Per-station incidents must be stored privately.");
assert(healthHistory.includes("on conflict (observed_bucket,station_id) do nothing"), "Health snapshots must be idempotent.");
assert(healthHistory.includes("'semear-aurassure-station-health-15min'"), "Health audit must be scheduled.");
assert(healthHistory.includes("revoke all on aurassure_internal.station_health_history"), "Raw health history must not be anonymously readable.");
assert(postGap.includes("aurassure_internal.post_gap_gas_review"), "Post-gap evidence must remain reproducible in private SQL.");
assert(postGap.includes("g.interval_hours >= 5"), "Post-gap review must require a sufficiently long observation gap.");
assert(postGap.includes("'review_required'"), "Exploratory evidence must be review-only, not a proven sensor fault.");
assert(postGap.includes("revoke all on aurassure_internal.post_gap_gas_review from public,anon,authenticated"), "Post-gap records must remain private.");
assert(unresolvedReview.includes("aurassure_reject_unresolved_reviews"), "Unresolved QA review must block publication.");
assert(unresolvedReview.includes("'review_required','block_release'"), "Both significant review severities must block publication.");
assert(unresolvedReview.includes("create or replace function aurassure_internal.retract_on_new_qa_block"), "QA-driven retraction must be updated.");
assert(unresolvedReview.includes("aurassure_internal.flag_post_gap_30m_reviews"), "Review 0/15/30 minutes after long gaps.");
assert(unresolvedReview.includes("g.interval_hours>=5"), "Only interruptions >=5 hours trigger the conservative review window.");
assert(unresolvedReview.includes("aurassure_internal.process_quality_cycle()"), "QA review must be scheduled alongside station monitoring.");
assert(app.includes('<Route path="/dados" element={<AurassureUffPage />} />'), "Primary /dados route must use real UFF stations.");
assert(app.includes('<Route path="/dados/piloto" element={<DadosPage />} />'), "Legacy pilot must remain separate.");
assert(!home.includes("Rede própria em implantação"), "Homepage must not claim active network is uninstalled.");
assert(
  home.includes("useAurassureStationStatus") || (home.includes("<AirQuickView") && airQuickView.includes("useAurassureStationStatus")),
  "Homepage (directly or via AirQuickView) should display current station operational data."
);
assert(page.includes("useAurassureStationStatus"), "Real UFF dashboard must display current station operational data.");
assert(page.includes("Cobertura operacional provisória · 24h") && page.includes("status?.coverage_24h_percent"), "Provisional operational coverage and its public metric must remain visible.");
assert(stationStatusHook.includes('.from("aurassure_public_station_status")'), "Browser must query public operational summary.");
assert(!stationStatusHook.includes("aurassure_measurements_staging") && !stationStatusHook.includes("aurassure_api_snapshots"), "Operational hook must not read private vendor data.");
assert(operationalStatus.includes("enable row level security"), "Published operational table must have RLS.");
assert(operationalStatus.includes("grant select on public.aurassure_public_station_status to anon,authenticated"), "Public read permission must be explicit.");
assert(operationalStatus.includes("aurassure_internal.process_quality_cycle()"), "Operational status must refresh through the existing collection cycle.");
assert(!operationalStatus.includes("pm25_ug_m3"), "Operational status must not leak unapproved concentrations.");
console.log("Aurassure portal release contract: 52 checks passed.");
