const EXPECTED_STATIONS = new Set([46560, 46561, 46562]);
const WEATHER_FIELDS = ['temperature', 'relativeHumidity', 'windSpeed', 'windDirection', 'precipitation'];
const LINEAR_WEATHER_FIELDS = ['temperature', 'relativeHumidity', 'windSpeed', 'precipitation'];
const FIXED_ALIGNMENT_SENSITIVITY_HOURS = [-1, 0, 1];

function hourlyDates(start, endExclusive) {
  const first = Date.parse(start);
  const last = Date.parse(endExclusive);
  if (!Number.isFinite(first) || !Number.isFinite(last) || last <= first || (last - first) % 3600000 !== 0) throw new Error('invalid_window');
  return Array.from({ length: (last - first) / 3600000 }, (_, index) => new Date(first + index * 3600000).toISOString());
}
function canonicalUtcHour(value, kind) {
  if (typeof value !== 'string' || !value.endsWith('Z')) throw new Error(`${kind}_timestamp_must_be_utc`);
  const time = Date.parse(value);
  if (!Number.isFinite(time) || time % 3600000 !== 0) throw new Error(`${kind}_timestamp_invalid_or_not_hour_aligned`);
  return new Date(time).toISOString();
}

export function normalizeNasaPowerHours(parsed, { start, endExclusive }) {
  const expected = hourlyDates(start, endExclusive);
  const fill = parsed.header?.fill_value;
  if (!Number.isFinite(fill) || !parsed.properties?.parameter) throw new Error('nasa_payload_invalid');
  return expected.map((iso) => {
    const key = iso.replace(/[-:T]/g, '').slice(0, 10);
    const value = (name) => {
      const current = parsed.properties.parameter[name]?.[key];
      return current === fill || current === null || current === undefined ? null : current;
    };
    return {
      hourUtc: iso,
      temperature: value('T2M'),
      relativeHumidity: value('RH2M'),
      windSpeed: value('WS10M'),
      windDirection: value('WD10M'),
      precipitation: value('PRECTOTCORR'),
    };
  });
}

export function normalizeEcmwfHours(parsed, { start, endExclusive }) {
  const expected = hourlyDates(start, endExclusive);
  const hourly = parsed.hourly;
  if (!Array.isArray(hourly?.time)) throw new Error('ecmwf_payload_invalid');
  const indexes = new Map(hourly.time.map((time, index) => [new Date(`${time}:00Z`).toISOString(), index]));
  return expected.map((iso) => {
    const index = indexes.get(iso);
    const value = (name) => index === undefined ? null : (hourly[name]?.[index] ?? null);
    return {
      hourUtc: iso,
      temperature: value('temperature_2m'),
      relativeHumidity: value('relative_humidity_2m'),
      windSpeed: value('wind_speed_10m'),
      windDirection: value('wind_direction_10m'),
      precipitation: value('precipitation'),
    };
  });
}

function isNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function pearson(rows, key) {
  const pairs = rows.filter((row) => isNumber(row.pm25Mean) && isNumber(row.weather[key]));
  if (pairs.length < 3) return { n: pairs.length, r: null };
  const xMean = pairs.reduce((sum, row) => sum + row.pm25Mean, 0) / pairs.length;
  const yMean = pairs.reduce((sum, row) => sum + row.weather[key], 0) / pairs.length;
  let numerator = 0;
  let xSquares = 0;
  let ySquares = 0;
  for (const row of pairs) {
    const x = row.pm25Mean - xMean;
    const y = row.weather[key] - yMean;
    numerator += x * y;
    xSquares += x * x;
    ySquares += y * y;
  }
  return { n: pairs.length, r: xSquares && ySquares ? Number((numerator / Math.sqrt(xSquares * ySquares)).toFixed(3)) : null };
}

function completeWeather(row) {
  return row && WEATHER_FIELDS.every((key) => isNumber(row[key]));
}

function validateWeatherValues(row) {
  for (const field of WEATHER_FIELDS) {
    const value = row[field];
    if (value === null) continue;
    if (!isNumber(value)) throw new Error(`invalid_weather_value_${field}`);
    if ((field === 'relativeHumidity' && (value < 0 || value > 100)) ||
        (field === 'windDirection' && (value < 0 || value > 360)) ||
        (['windSpeed', 'precipitation'].includes(field) && value < 0)) throw new Error(`weather_range_error_${field}`);
  }
}

function directionSummaries(rows) {
  const quadrants = {
    N: (degrees) => degrees >= 315 || degrees < 45,
    E: (degrees) => degrees >= 45 && degrees < 135,
    S: (degrees) => degrees >= 135 && degrees < 225,
    W: (degrees) => degrees >= 225 && degrees < 315,
  };
  return Object.fromEntries(Object.entries(quadrants).map(([name, matches]) => {
    const selected = rows.filter((row) => matches(row.weather.windDirection));
    return [name, {
      n: selected.length,
      meanPm25: selected.length ? Number((selected.reduce((sum, row) => sum + row.pm25Mean, 0) / selected.length).toFixed(3)) : null,
    }];
  }));
}

export function calculateHourlyParticulateCrosswalk({ pmHourlyRows, weatherRows, weatherSource, windowStart, windowEndExclusive }) {
  if (!Array.isArray(pmHourlyRows) || !Array.isArray(weatherRows) || typeof weatherSource !== 'string' || !weatherSource.trim()) throw new Error('rows_and_weather_source_required');
  const start = Date.parse(windowStart);
  const end = Date.parse(windowEndExclusive);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || (end - start) % 3600000 !== 0) throw new Error('invalid_window');
  const expectedHours = (end - start) / 3600000;
  const weatherByHour = new Map();
  for (const row of weatherRows) {
    const hourUtc = canonicalUtcHour(row.hourUtc, 'weather');
    const time = Date.parse(hourUtc);
    if (time < start || time >= end) throw new Error('weather_timestamp_invalid_or_outside_window');
    if (weatherByHour.has(hourUtc)) throw new Error('duplicate_weather_hour');
    validateWeatherValues(row);
    weatherByHour.set(hourUtc, { ...row, hourUtc });
  }
  const seen = new Set();
  const byStation = new Map([...EXPECTED_STATIONS].map((stationId) => [stationId, []]));
  for (const row of pmHourlyRows) {
    if (!EXPECTED_STATIONS.has(row.stationId)) throw new Error('unknown_station');
    const hourUtc = canonicalUtcHour(row.hourUtc, 'particulate');
    const time = Date.parse(hourUtc);
    if (time < start || time >= end) throw new Error('particulate_timestamp_invalid_or_outside_window');
    const key = `${row.stationId}/${hourUtc}`;
    if (seen.has(key)) throw new Error('duplicate_particulate_hour');
    seen.add(key);
    for (const field of ['sourceRows', 'period900Rows', 'pm25Values900', 'pm25Zero900']) {
      if (!Number.isSafeInteger(row[field]) || row[field] < 0) throw new Error(`invalid_count_${field}`);
    }
    if (row.sourceRows < 1) throw new Error('empty_particulate_hour_must_be_omitted');
    if (row.period900Rows > row.sourceRows || row.pm25Values900 > row.period900Rows || row.pm25Zero900 > row.pm25Values900) throw new Error('inconsistent_counts');
    if (!Object.hasOwn(row, 'pm25Mean900') || (row.pm25Mean900 !== null && !isNumber(row.pm25Mean900))) throw new Error('invalid_pm25_mean_900');
    if (row.pm25Mean900 !== null && row.pm25Mean900 < 0) throw new Error('negative_pm25_mean_900');
    if (row.pm25Values900 === 0 && row.pm25Mean900 !== null) throw new Error('mean_without_pm25_values');
    const completeBucket = row.period900Rows === 4 && row.pm25Values900 === 4 && row.pm25Mean900 !== null;
    byStation.get(row.stationId).push({ ...row, hourUtc, pm25Mean: row.pm25Mean900, completeBucket });
  }

  const stations = {};
  for (const [stationId, rows] of byStation) {
    const completeBuckets = rows.filter((row) => row.completeBucket);
    const joined = completeBuckets.flatMap((row) => {
      const weather = weatherByHour.get(row.hourUtc);
      return completeWeather(weather) ? [{ ...row, weather }] : [];
    });
    const statuses = [...new Set(rows.flatMap((row) => row.qaStatuses ?? []))].sort();
    stations[stationId] = {
      expectedHourLabels: expectedHours,
      hourLabelsWithRows: rows.length,
      sourceRows: rows.reduce((sum, row) => sum + row.sourceRows, 0),
      rowsAt900Seconds: rows.reduce((sum, row) => sum + row.period900Rows, 0),
      completeFourValuePm25Buckets: completeBuckets.length,
      partialOrUnexpectedBuckets: rows.filter((row) => !row.completeBucket).length,
      missingHourLabels: expectedHours - rows.length,
      zeroQuarterHourValues: rows.reduce((sum, row) => sum + row.pm25Zero900, 0),
      qaStatuses: statuses,
      matchedCompleteWeatherHours: joined.length,
      pearsonDescriptiveOnly: {
        temperature: pearson(joined, 'temperature'),
        relativeHumidity: pearson(joined, 'relativeHumidity'),
        windSpeed: pearson(joined, 'windSpeed'),
        precipitation: pearson(joined, 'precipitation'),
      },
      windDirectionQuadrants: directionSummaries(joined),
    };
  }
  return {
    window: { start: windowStart, endExclusive: windowEndExclusive, expectedHourLabels: expectedHours },
    weather: {
      source: weatherSource.trim(),
      sourceHours: weatherRows.length,
      completeFiveVariableHours: weatherRows.filter(completeWeather).length,
      partialOrMissingVariableHours: weatherRows.filter((row) => !completeWeather(row)).length,
    },
    alignment: 'UTC clock-hour labels only; vendor 15-minute bucket start/end semantics are not documented here. Exploratory description, not validated temporal synchrony or scientific approval.',
    concentrationStatus: 'preliminary; unit, calibration and methodology remain pending; zeros are retained; missing values are not filled',
    stations,
  };
}

function completePmBucket(row) {
  return row.period900Rows === 4 && row.pm25Values900 === 4 && row.pm25Mean900 !== null &&
    Number.isFinite(row.pm25Mean900) && row.conflictingPm25Slots === 0;
}

function validateSharedPmRow(row) {
  for (const field of ['sourceRows', 'period900Rows', 'pm25Values900', 'pm25Zero900', 'conflictingPm25Slots']) {
    if (!Number.isSafeInteger(row[field]) || row[field] < 0) throw new Error(`invalid_particulate_count_${field}`);
  }
  if (row.sourceRows < 1 || row.period900Rows > row.sourceRows || row.pm25Values900 > row.period900Rows ||
      row.pm25Zero900 > row.pm25Values900 || row.conflictingPm25Slots > row.period900Rows) {
    throw new Error('inconsistent_particulate_counts');
  }
  if (!Object.hasOwn(row, 'pm25Mean900') || (row.pm25Mean900 !== null && !isNumber(row.pm25Mean900))) throw new Error('invalid_pm25_mean_900');
  if (row.pm25Mean900 !== null && row.pm25Mean900 < 0) throw new Error('negative_pm25_mean_900');
  if ((row.pm25Values900 === 0) !== (row.pm25Mean900 === null)) throw new Error('mean_value_count_mismatch');
}

function makeCompleteWeatherMap(rows) {
  if (!Array.isArray(rows)) throw new Error('weather_rows_required');
  const map = new Map();
  const seen = new Set();
  for (const row of rows) {
    const hourUtc = canonicalUtcHour(row.hourUtc, 'weather');
    if (seen.has(hourUtc)) throw new Error('duplicate_weather_hour');
    seen.add(hourUtc);
    validateWeatherValues(row);
    if (completeWeather(row)) map.set(hourUtc, { ...row, hourUtc });
  }
  return map;
}

function longestConsecutiveUtcRun(hours) {
  let best = [];
  let current = [];
  for (const hour of hours) {
    const time = Date.parse(hour);
    const previous = current.length ? Date.parse(current.at(-1)) : null;
    if (previous === null || time - previous === 3600000) current.push(hour);
    else current = [hour];
    if (current.length > best.length) best = [...current];
  }
  if (!best.length) return { start: null, endExclusive: null, hours: 0 };
  return {
    start: best[0],
    endExclusive: new Date(Date.parse(best.at(-1)) + 3600000).toISOString(),
    hours: best.length,
  };
}

/** Select common labels with complete PM buckets and complete weather from every named source. */
export function selectSharedMeteorologySamples({ pmHourlyRows, weatherSeries, stationIds = [...EXPECTED_STATIONS], windowStart, windowEndExclusive }) {
  if (!Array.isArray(pmHourlyRows) || !Array.isArray(weatherSeries) || weatherSeries.length < 2) throw new Error('sample_inputs_required');
  const expected = hourlyDates(windowStart, windowEndExclusive);
  if (!Array.isArray(stationIds) || !stationIds.length || new Set(stationIds).size !== stationIds.length ||
      stationIds.some((id) => !EXPECTED_STATIONS.has(id))) throw new Error('station_ids_invalid');
  const sourceMaps = new Map();
  for (const series of weatherSeries) {
    if (!series || typeof series.source !== 'string' || !series.source.trim() || sourceMaps.has(series.source)) throw new Error('weather_source_name_invalid_or_duplicate');
    sourceMaps.set(series.source, makeCompleteWeatherMap(series.rows));
  }
  const pmByStation = new Map(stationIds.map((id) => [id, new Map()]));
  const expectedSet = new Set(expected);
  for (const row of pmHourlyRows) {
    if (!pmByStation.has(row.stationId)) continue;
    const hourUtc = canonicalUtcHour(row.hourUtc, 'particulate');
    if (!expectedSet.has(hourUtc)) throw new Error('particulate_timestamp_outside_window');
    validateSharedPmRow(row);
    const station = pmByStation.get(row.stationId);
    if (station.has(hourUtc)) throw new Error('duplicate_particulate_hour');
    station.set(hourUtc, completePmBucket(row));
  }
  const perStation = {};
  for (const stationId of stationIds) {
    perStation[stationId] = expected.filter((hour) => pmByStation.get(stationId)?.get(hour) === true &&
      [...sourceMaps.values()].every((weather) => weather.has(hour)));
  }
  const allStations = expected.filter((hour) => stationIds.every((id) => perStation[id]?.includes(hour)));
  return {
    window: { start: windowStart, endExclusive: windowEndExclusive, expectedHours: expected.length },
    sources: [...sourceMaps.keys()],
    perStation,
    allStations,
    longestAllStationRun: longestConsecutiveUtcRun(allStations),
  };
}

function pearsonValues(xs, ys) {
  const n = Math.min(xs.length, ys.length);
  if (n < 3) return { n, r: null };
  const xMean = xs.reduce((sum, value) => sum + value, 0) / n;
  const yMean = ys.reduce((sum, value) => sum + value, 0) / n;
  let numerator = 0, xSquares = 0, ySquares = 0;
  for (let i = 0; i < n; i++) {
    const x = xs[i] - xMean, y = ys[i] - yMean;
    numerator += x * y;
    xSquares += x * x;
    ySquares += y * y;
  }
  return { n, r: xSquares && ySquares ? numerator / Math.sqrt(xSquares * ySquares) : null };
}

function lagOneCorrelation(points, getValue) {
  const previous = [], next = [];
  for (let i = 1; i < points.length; i++) {
    if (Date.parse(points[i].hourUtc) - Date.parse(points[i - 1].hourUtc) !== 3600000) continue;
    const a = getValue(points[i - 1]), b = getValue(points[i]);
    if (isNumber(a) && isNumber(b)) { previous.push(a); next.push(b); }
  }
  return pearsonValues(previous, next);
}

function effectiveSampleSize(n, rhoX, rhoY = rhoX) {
  if (!isNumber(rhoX) || !isNumber(rhoY)) return null;
  const product = rhoX * rhoY;
  const denominator = 1 + product;
  if (denominator <= 0) return n;
  return Number(Math.max(1, Math.min(n, n * (1 - product) / denominator)).toFixed(1));
}

function wrapDegrees(degrees) {
  return ((degrees + 180) % 360 + 360) % 360 - 180;
}

function circularMeanDegrees(degrees) {
  if (!degrees.length) return null;
  const sin = degrees.reduce((sum, value) => sum + Math.sin(value * Math.PI / 180), 0) / degrees.length;
  const cos = degrees.reduce((sum, value) => sum + Math.cos(value * Math.PI / 180), 0) / degrees.length;
  return wrapDegrees(Math.atan2(sin, cos) * 180 / Math.PI);
}

function circularLinearCorrelation(values, directions) {
  const n = Math.min(values.length, directions.length);
  if (n < 3) return { n, r: null };
  const radians = directions.slice(0, n).map((value) => value * Math.PI / 180);
  const cosine = radians.map(Math.cos), sine = radians.map(Math.sin);
  const rYc = pearsonValues(values.slice(0, n), cosine).r;
  const rYs = pearsonValues(values.slice(0, n), sine).r;
  const rCs = pearsonValues(cosine, sine).r;
  if (![rYc, rYs, rCs].every(isNumber) || Math.abs(1 - rCs * rCs) < 1e-12) return { n, r: null };
  const squared = (rYc * rYc + rYs * rYs - 2 * rYc * rYs * rCs) / (1 - rCs * rCs);
  return { n, r: Number(Math.sqrt(Math.max(0, Math.min(1, squared))).toFixed(3)) };
}

function linearDifferenceSummary(left, right, hours) {
  const differences = right.map((value, index) => value - left[index]);
  const absolute = differences.map(Math.abs).sort((a, b) => a - b);
  const mean = differences.reduce((sum, value) => sum + value, 0) / differences.length;
  const rho = lagOneCorrelation(differences.map((value, index) => ({ hourUtc: hours[index], value })), (row) => row.value);
  const modelAgreement = pearsonValues(left, right);
  return {
    n: differences.length,
    biasRightMinusLeft: Number(mean.toFixed(4)),
    meanAbsoluteDifference: Number((absolute.reduce((sum, value) => sum + value, 0) / absolute.length).toFixed(4)),
    medianAbsoluteDifference: Number((absolute.length % 2 ? absolute[(absolute.length - 1) / 2] : (absolute[absolute.length / 2 - 1] + absolute[absolute.length / 2]) / 2).toFixed(4)),
    rmse: Number(Math.sqrt(differences.reduce((sum, value) => sum + value * value, 0) / differences.length).toFixed(4)),
    maxAbsoluteDifference: Number(absolute.at(-1).toFixed(4)),
    pearsonBetweenModelValues: modelAgreement.r === null ? null : Number(modelAgreement.r.toFixed(3)),
    differenceLagOneAutocorrelation: rho.r === null ? null : Number(rho.r.toFixed(3)),
    approximateEffectiveNForMeanDifference: effectiveSampleSize(differences.length, rho.r),
  };
}

/** Paired-source comparison on an explicit shared set; wind direction is handled circularly. */
export function compareWeatherModelsOnSharedHours({ leftRows, rightRows, leftSource, rightSource, hours, calmThresholds = [0.5, 1] }) {
  if (!Array.isArray(hours) || !hours.length || !Array.isArray(calmThresholds) || !calmThresholds.length) throw new Error('comparison_sample_required');
  if ([leftSource, rightSource].some((source) => typeof source !== 'string' || !source.trim())) throw new Error('comparison_sources_required');
  const left = makeCompleteWeatherMap(leftRows), right = makeCompleteWeatherMap(rightRows);
  const selected = hours.map((hour) => canonicalUtcHour(hour, 'sample'));
  if (new Set(selected).size !== selected.length) throw new Error('duplicate_sample_hour');
  if (selected.some((hour, index) => index > 0 && Date.parse(hour) <= Date.parse(selected[index - 1]))) throw new Error('sample_hours_must_be_sorted');
  const points = selected.map((hourUtc) => {
    const a = left.get(hourUtc), b = right.get(hourUtc);
    if (!a || !b) throw new Error('shared_sample_not_complete_in_both_models');
    return { hourUtc, left: a, right: b };
  });
  const variables = Object.fromEntries(LINEAR_WEATHER_FIELDS.map((field) => [field, linearDifferenceSummary(
    points.map((point) => point.left[field]), points.map((point) => point.right[field]),
    points.map((point) => point.hourUtc),
  )]));
  variables.precipitation.interpretation = 'Provider-native numeric contrast only; unit and accumulation-interval semantics are not harmonized by this function.';
  const calmness = Object.fromEntries(calmThresholds.map((threshold) => {
    if (!isNumber(threshold) || threshold < 0) throw new Error('calm_threshold_invalid');
    const leftCalm = points.filter(({ left: row }) => row.windSpeed < threshold).length;
    const rightCalm = points.filter(({ right: row }) => row.windSpeed < threshold).length;
    const pairedNonCalm = points.filter(({ left: a, right: b }) => a.windSpeed >= threshold && b.windSpeed >= threshold);
    const differences = pairedNonCalm.map(({ left: a, right: b }) => wrapDegrees(b.windDirection - a.windDirection));
    const radians = differences.map((value) => value * Math.PI / 180);
    const resultantLength = radians.length ? Math.hypot(radians.reduce((s, x) => s + Math.sin(x), 0) / radians.length, radians.reduce((s, x) => s + Math.cos(x), 0) / radians.length) : null;
    const absolute = differences.map(Math.abs).sort((a, b) => a - b);
    return [String(threshold), {
      thresholdMetersPerSecond: threshold,
      leftCalmHours: leftCalm,
      rightCalmHours: rightCalm,
      pairedNonCalmDirectionHours: differences.length,
      meanSignedAngularDifferenceRightMinusLeftDegrees: circularMeanDegrees(differences) === null ? null : Number(circularMeanDegrees(differences).toFixed(2)),
      meanAbsoluteAngularDifferenceDegrees: differences.length ? Number((absolute.reduce((s, x) => s + x, 0) / absolute.length).toFixed(2)) : null,
      medianAbsoluteAngularDifferenceDegrees: absolute.length ? Number((absolute.length % 2 ? absolute[(absolute.length - 1) / 2] : (absolute[absolute.length / 2 - 1] + absolute[absolute.length / 2]) / 2).toFixed(2)) : null,
      circularResultantLength: resultantLength === null ? null : Number(resultantLength.toFixed(3)),
      circularStandardDeviationDegrees: resultantLength === null || resultantLength <= 0 ? null : Number((Math.sqrt(-2 * Math.log(resultantLength)) * 180 / Math.PI).toFixed(2)),
    }];
  }));
  return { n: points.length, hours: selected, leftSource, rightSource, differenceConvention: 'right minus left; wind angle uses shortest signed circular difference', variables, calmness };
}

/** Association sensitivity on fixed samples and symmetric, predeclared whole-hour label offsets. */
export function analyzeParticulateAssociationSensitivity({ stationId, pmHourlyRows, weatherSeries, sampleSets, alignmentOffsetsHours = FIXED_ALIGNMENT_SENSITIVITY_HOURS, calmThresholds = [0.5, 1] }) {
  if (!EXPECTED_STATIONS.has(stationId) || !Array.isArray(pmHourlyRows) || !Array.isArray(weatherSeries) || !sampleSets || typeof sampleSets !== 'object') throw new Error('association_inputs_invalid');
  if (!Array.isArray(alignmentOffsetsHours) || JSON.stringify([...alignmentOffsetsHours].sort()) !== JSON.stringify(FIXED_ALIGNMENT_SENSITIVITY_HOURS)) throw new Error('alignment_offsets_must_be_predeclared_symmetric');
  if (!Array.isArray(calmThresholds) || calmThresholds.some((threshold) => !isNumber(threshold) || threshold < 0)) throw new Error('calm_threshold_invalid');
  const pm = new Map();
  for (const row of pmHourlyRows.filter((item) => item.stationId === stationId)) {
    const hourUtc = canonicalUtcHour(row.hourUtc, 'particulate');
    if (pm.has(hourUtc)) throw new Error('duplicate_particulate_hour');
    validateSharedPmRow(row);
    if (completePmBucket(row)) pm.set(hourUtc, row.pm25Mean900);
  }
  const sources = {};
  const sourceNames = new Set();
  for (const series of weatherSeries) {
    if (!series || typeof series.source !== 'string' || !series.source.trim() || sourceNames.has(series.source)) throw new Error('weather_source_name_invalid_or_duplicate');
    sourceNames.add(series.source);
    const weather = makeCompleteWeatherMap(series.rows);
    sources[series.source] = {};
    for (const [sampleName, sampleHours] of Object.entries(sampleSets)) {
      if (!Array.isArray(sampleHours)) throw new Error('sample_hours_must_be_array');
      const canonicalSamples = sampleHours.map((hour) => canonicalUtcHour(hour, 'sample'));
      if (new Set(canonicalSamples).size !== canonicalSamples.length) throw new Error('duplicate_sample_hour');
      if (canonicalSamples.some((hour, index) => index > 0 && Date.parse(hour) <= Date.parse(canonicalSamples[index - 1]))) throw new Error('sample_hours_must_be_sorted');
      sources[series.source][sampleName] = {};
      for (const offset of alignmentOffsetsHours) {
        const points = [];
        for (const anchor of canonicalSamples) {
          const pmHour = new Date(Date.parse(anchor) + offset * 3600000).toISOString();
          const pmValue = pm.get(pmHour), weatherRow = weather.get(anchor);
          if (isNumber(pmValue) && weatherRow) points.push({ hourUtc: anchor, pm25: pmValue, weather: weatherRow });
        }
        const fields = {};
        for (const field of LINEAR_WEATHER_FIELDS) {
          const pair = pearsonValues(points.map((point) => point.pm25), points.map((point) => point.weather[field]));
          const pmRho = lagOneCorrelation(points, (point) => point.pm25);
          const weatherRho = lagOneCorrelation(points, (point) => point.weather[field]);
          fields[field] = {
            ...pair,
            r: pair.r === null ? null : Number(pair.r.toFixed(3)),
            lagOneRhoPm: pmRho.r === null ? null : Number(pmRho.r.toFixed(3)),
            lagOneRhoWeather: weatherRho.r === null ? null : Number(weatherRho.r.toFixed(3)),
            approximateEffectiveN: effectiveSampleSize(pair.n, pmRho.r, weatherRho.r),
          };
        }
        const circular = Object.fromEntries(calmThresholds.map((threshold) => {
          const nonCalm = points.filter((point) => point.weather.windSpeed >= threshold);
          const association = circularLinearCorrelation(nonCalm.map((point) => point.pm25), nonCalm.map((point) => point.weather.windDirection));
          return [String(threshold), { ...association, calmOrBelowThresholdHoursExcluded: points.length - nonCalm.length }];
        }));
        sources[series.source][sampleName][String(offset)] = {
          pmHourOffsetRelativeToWeather: offset,
          n: points.length,
          fields,
          circularLinearWindDirectionVsPm25: circular,
        };
      }
    }
  }
  return {
    stationId,
    alignmentMethod: 'Hourly PM labels are paired at offsets -1, 0 and +1 hour around weather labels. This symmetric sensitivity does not identify the correct vendor interval semantics and is not a lag search.',
    autocorrelationMethod: 'Lag-1 Pearson on consecutive UTC-hour pairs; approximate AR(1) effective sample size n*(1-rhoPM*rhoWeather)/(1+rhoPM*rhoWeather), clamped to [1,n]. Descriptive sensitivity only; no iid significance claims.',
    calmThresholdsMetersPerSecond: calmThresholds,
    sources,
  };
}
