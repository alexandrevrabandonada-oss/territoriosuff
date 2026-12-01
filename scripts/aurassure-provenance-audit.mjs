#!/usr/bin/env node
/** Offline-only audit of a private snapshot/normalized-row export. Never prints raw payloads. */
import { diagnoseRequestGaps } from './aurassure-request-gaps.mjs';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { reconcileMeasurements, sanitizedAuditSummary, summarizeCoverage } from './aurassure-provenance-contract.mjs';

function usage() {
  console.error('Usage: node scripts/aurassure-provenance-audit.mjs <local-export.json> [--now <ISO timestamp>]');
  process.exitCode = 2;
}

async function main(argv) {
  const [file, ...args] = argv;
  if (!file || args.length && (args.length !== 2 || args[0] !== '--now')) return usage();
  const now = args.length ? Date.parse(args[1]) : Date.now();
  if (!Number.isFinite(now)) throw new Error('invalid_now_timestamp');
  const bundle = JSON.parse(await readFile(file, 'utf8'));
  if (!Array.isArray(bundle.snapshots) || !Array.isArray(bundle.measurements)) throw new Error('export_requires_snapshots_and_measurements_arrays');
  const result = reconcileMeasurements(bundle.snapshots, bundle.measurements, { now });
  const coverage = (bundle.coverage_windows ?? []).map((window) => summarizeCoverage(result.rows, {
    stationId: Number(window.station_id),
    fromSeconds: Number(window.from_time),
    uptoSeconds: Number(window.upto_time),
    periodSeconds: Number(window.aggregation_period_seconds ?? 900),
  }));
  const summary = { ...sanitizedAuditSummary(result), coverage };
  if (bundle.gap_windows !== undefined) {
    if (!Array.isArray(bundle.gap_windows)) throw Error('gap_windows_requires_array');
    summary.request_gaps = diagnoseRequestGaps(bundle.snapshots, bundle.measurements, bundle.gap_windows, { now });
  }
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
  if (!result.ok) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(`Aurassure provenance audit failed: ${error instanceof Error ? error.message : 'unknown_error'}`);
    process.exitCode = 1;
  });
}
