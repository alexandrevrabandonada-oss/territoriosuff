import { SCIENTIFIC_INDICATOR_CATALOG } from "../data/scientific/indicatorCatalog.ts";
import {
  evaluateDatasetUpdate,
  SEMEAR_40_DATASET_CONTRACTS,
  type DatasetOperationalStatus,
  type DatasetVersionSnapshot,
} from "./datasetGovernance.ts";

export type GovernanceHealthBadge = "updated" | "stale" | "unavailable" | "pending_review";

export interface UnifiedSourceGovernanceEntry {
  datasetId: string;
  title: string;
  publicPath: string;
  sourceName: string;
  cadence: string;
  badge: GovernanceHealthBadge;
  badgeLabelPt: string;
  lastExtractedAt: string | null;
  ageDays: number | null;
  maxAgeDays: number;
  operationalStatus: DatasetOperationalStatus;
  retrospectiveRevisionPolicy: string;
  qualityGateRule: string;
  privacyRule: string;
  notes: string[];
}

export function buildUnifiedGovernanceOverview(
  snapshotsByDatasetId: Record<string, DatasetVersionSnapshot | null>,
  referenceNowIso: string = new Date().toISOString()
): {
  generatedAt: string;
  indicatorCatalogCount: number;
  entries: UnifiedSourceGovernanceEntry[];
  counts: Record<GovernanceHealthBadge, number>;
} {
  const entries: UnifiedSourceGovernanceEntry[] = SEMEAR_40_DATASET_CONTRACTS.map((contract) => {
    const snap = snapshotsByDatasetId[contract.datasetId] ?? null;
    if (!snap || snap.operationalStatus === "unavailable") {
      return {
        datasetId: contract.datasetId,
        title: contract.title,
        publicPath: contract.publicPath,
        sourceName: contract.sourceName,
        cadence: contract.cadence,
        badge: "unavailable",
        badgeLabelPt: "Indisponível",
        lastExtractedAt: snap?.extractedAt ?? null,
        ageDays: null,
        maxAgeDays: contract.maxAgeDays,
        operationalStatus: "unavailable",
        retrospectiveRevisionPolicy: contract.retrospectiveRevisionPolicy,
        qualityGateRule: contract.qualityGateRule,
        privacyRule: contract.privacyRule,
        notes: ["Snapshot indisponível ou fonte temporariamente inacessível; não apresentar dados antigos como atuais."],
      };
    }

    const ev = evaluateDatasetUpdate(contract, snap, snap, referenceNowIso);
    let badge: GovernanceHealthBadge = "updated";
    let badgeLabelPt = "Atualizado";
    if (snap.operationalStatus === "degraded") {
      badge = "pending_review";
      badgeLabelPt = "Aguardando revisão";
    } else if (ev.temporalValidity === "stale") {
      badge = "stale";
      badgeLabelPt = "Desatualizado";
    } else if (ev.temporalValidity === "unknown") {
      badge = "pending_review";
      badgeLabelPt = "Aguardando revisão";
    }

    return {
      datasetId: contract.datasetId,
      title: contract.title,
      publicPath: contract.publicPath,
      sourceName: contract.sourceName,
      cadence: contract.cadence,
      badge,
      badgeLabelPt,
      lastExtractedAt: snap.extractedAt,
      ageDays: ev.ageDays,
      maxAgeDays: contract.maxAgeDays,
      operationalStatus: snap.operationalStatus,
      retrospectiveRevisionPolicy: contract.retrospectiveRevisionPolicy,
      qualityGateRule: contract.qualityGateRule,
      privacyRule: contract.privacyRule,
      notes: ev.notes,
    };
  });

  const counts: Record<GovernanceHealthBadge, number> = {
    updated: entries.filter((e) => e.badge === "updated").length,
    stale: entries.filter((e) => e.badge === "stale").length,
    unavailable: entries.filter((e) => e.badge === "unavailable").length,
    pending_review: entries.filter((e) => e.badge === "pending_review").length,
  };

  return {
    generatedAt: referenceNowIso,
    indicatorCatalogCount: SCIENTIFIC_INDICATOR_CATALOG.length,
    entries,
    counts,
  };
}
