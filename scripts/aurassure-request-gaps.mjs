import { auditSnapshot } from './aurassure-provenance-contract.mjs';

const stations = new Set([46560, 46561, 46562]);
const parameters = new Set(['pm1.0', 'pm2.5', 'pm10', 'no2', 'so2', 'o3', 'co', 'co2', 'tvoc', 'aqi']);
const period = 900;
const maximumSlots = 31 * 96;

// Diagnostic windows contain aligned UTC slots in [from_time, upto_time).
export function diagnoseRequestGaps(snapshots, measurements, windows, options = {}) {
  const readings = snapshots.filter(s => s?.operation === 'readings').map(snapshot => ({
    meta: snapshot.request_meta,
    audit: auditSnapshot(snapshot, options),
    rows: Array.isArray(snapshot.response_json?.data) ? snapshot.response_json.data : [],
  }));
  const staging = new Map(measurements.map(row => [
    [Number(row.station_id), Date.parse(row.measured_at) / 1000, Number(row.aggregation_period_seconds)].join('/'),
    row,
  ]));
  return windows.map(window => {
    const { station_id: station, from_time: from, upto_time: upto, parameter } = window;
    if (!stations.has(station) || !Number.isSafeInteger(from) || !Number.isSafeInteger(upto) ||
        from < 0 || upto <= from || from % period || upto % period || (upto - from) / period > maximumSlots ||
        (window.aggregation_period_seconds ?? period) !== period ||
        (parameter !== undefined && !parameters.has(parameter))) {
      throw Error('invalid_gap_diagnostic_window');
    }
    const hasMetric = (values) => {
      if (parameter === undefined) return true;
      const reading = values?.[parameter]?.[parameter === 'aqi' ? 'value' : 'avg'];
      return (typeof reading === 'number' || typeof reading === 'string') &&
        String(reading).trim() !== '' && Number.isFinite(Number(reading));
    };
    const counts = {
      staged: 0, raw_without_staging: 0, absent_from_persisted_response: 0,
      request_not_observed: 0, boundary_only: 0, indeterminate: 0,
    };
    let reportedByPeer = 0;
    for (let time = from; time < upto; time += period) {
      let requested = false;
      let raw = false;
      let incomplete = false;
      let boundary = false;
      let peer = false;
      for (const { meta, audit, rows } of readings) {
        const match = item => Number(item?.time) === time;
        const stationPresent = rows.some(item => match(item) && Number(item.thing_id) === station && hasMetric(item.parameter_values));
        const periodMatches = Number(meta?.aggregation_period) === period;
        const knownOtherPeriod = [3600, 86400].includes(Number(meta?.aggregation_period));
        if (knownOtherPeriod) continue;
        const requestedStations = Array.isArray(meta?.things) ? meta.things.map(Number) : null;
        const requestedParameters = Array.isArray(meta?.parameters) ? meta.parameters : null;
        const targeted = requestedStations?.includes(station) &&
          (parameter === undefined || requestedParameters?.includes(parameter));
        const targetsUnclear = !requestedStations || (requestedStations.includes(station) && parameter !== undefined && !requestedParameters);
        const lower = Number(meta?.from_time);
        const upper = Number(meta?.upto_time);
        const windowKnown = Number.isSafeInteger(lower) && Number.isSafeInteger(upper) && upper > lower;
        const touches = windowKnown && lower <= time && time <= upper;
        if (audit.errors.length || audit.warnings.includes('snapshot_fetched_at_future_over_5m')) {
          incomplete ||= stationPresent || ((targeted || targetsUnclear) && (touches || !windowKnown));
          continue;
        }
        if (!periodMatches || !touches) continue;
        peer ||= rows.some(item => match(item) && Number(item.thing_id) !== station && hasMetric(item.parameter_values));
        if (!targeted) continue;
        raw ||= stationPresent;
        // Provider boundary semantics are undocumented. A boundary-only request cannot prove an omission.
        requested ||= lower < time && time < upper;
        boundary = true;
      }
      const stageRow = staging.get([station, time, period].join('/'));
      const staged = stageRow !== undefined && hasMetric(stageRow.provider_values);
      if (raw && staged) counts.staged++;
      else if (incomplete || staged) counts.indeterminate++;
      else if (raw) counts.raw_without_staging++;
      else if (requested) counts.absent_from_persisted_response++;
      else if (boundary) counts.boundary_only++;
      else counts.request_not_observed++;
      if (!raw && peer) reportedByPeer++;
    }
    return {
      station_id: station, ...(parameter === undefined ? {} : { parameter }), from_time: from, upto_time: upto, expected_slots: (upto - from) / period,
      counts, slots_without_target_raw_with_peer_raw: reportedByPeer,
    };
  });
}
