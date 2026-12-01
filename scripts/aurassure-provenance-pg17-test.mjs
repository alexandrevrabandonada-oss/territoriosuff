#!/usr/bin/env node
/** Runs the Aurassure provenance regression in an ephemeral, network-isolated PostgreSQL 17 container. */
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { validSyntheticSnapshots } from '../tests/fixtures/aurassure-sprint02-fixture.mjs';

const IMAGE = process.env.AURASSURE_PG17_IMAGE ?? 'postgres:17';
const CONTAINER = `aurassure-provenance-${process.pid}-${randomBytes(4).toString('hex')}`;
const MODE = process.env.AURASSURE_PG17_MODE ?? 'docker';
const NATIVE_TEMP_TAG = process.env.AURASSURE_PG17_RUN_ID ?? String(process.pid);
const MIGRATIONS = [
  'supabase/migrations/20261103143450_aurassure_private_capture.sql',
  'supabase/migrations/20261103150900_aurassure_staging_normalization_and_qa.sql',
  'supabase/migrations/20261103152500_aurassure_public_release_approval_gate.sql',
  'supabase/migrations/20261103153500_aurassure_private_qa_annotations_first_gas_decay.sql',
  'supabase/migrations/20261103165300_aurassure_enforce_public_release_provenance.sql',
];

function docker(args, options = {}) {
  const result = spawnSync('docker', args, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, ...options });
  if (result.error) throw new Error('docker_cli_unavailable');
  if (result.status !== 0) {
    const stderr = String(result.stderr ?? '');
    if (stderr.includes('dockerDesktopLinuxEngine') || stderr.includes('error during connect')) throw new Error('docker_daemon_unavailable');
    if (/No such image|not found/i.test(stderr)) throw new Error('postgres17_image_not_cached; runner will not pull images');
    throw new Error(`docker_command_failed:${args[0]}`);
  }
  return result.stdout;
}

function psql(sql, { quiet = true, connection = null, label = 'query' } = {}) {
  const args = connection?.mode === 'native'
    ? ['-X', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-h', connection.host, '-p', String(connection.port), '-U', connection.user, '-d', connection.database]
    : ['exec', '-i', CONTAINER, 'psql', '-X', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'];
  const executable = connection?.mode === 'native' ? connection.psql : 'docker';
  if (connection?.mode === 'native') process.stderr.write(`[pg17] psql start: ${label}\n`);
  if (quiet) args.push('-q');
  const result = spawnSync(executable, args, {
    input: sql,
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
    timeout: 120_000,
    windowsHide: true,
    ...(connection?.mode === 'native' ? { env: nativeEnvironment(connection.password) } : {}),
  });
  if (result.error?.code === 'ETIMEDOUT') {
    const phases = [...String(result.stdout ?? '').matchAll(/PG17_PHASE ([A-Za-z0-9_]+)/g)];
    const lastPhase = phases.at(-1)?.[1] ?? 'unknown';
    throw new Error(`postgresql_client_timeout:${label}:after_${lastPhase}`);
  }
  if (result.error) throw new Error('postgresql_client_unavailable');
  if (result.status !== 0) throw new Error(`postgresql_test_sql_failed:${(result.stderr || '').trim().slice(-1200)}`);
  if (connection?.mode === 'native') process.stderr.write(`[pg17] psql done: ${label}\n`);
  return String(result.stdout ?? '').trim();
}

function runBinary(executable, args, { env = process.env, input, stdio = 'pipe' } = {}) {
  const result = spawnSync(executable, args, {
    ...(stdio === 'ignore' ? { stdio: 'ignore' } : { encoding: 'utf8', input }),
    env,
    windowsHide: true,
    maxBuffer: 8 * 1024 * 1024,
    timeout: 90_000,
  });
  if (result.error?.code === 'ETIMEDOUT') throw new Error(`postgresql_binary_timeout:${executable.split(/[\\/]/).at(-1)}`);
  if (result.error) throw new Error(`postgresql_binary_unavailable:${executable.split(/[\\/]/).at(-1)}`);
  if (result.status !== 0) {
    const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`.trim().slice(-1200);
    throw new Error(`postgresql_binary_failed:${executable.split(/[\\/]/).at(-1)}:${output}`);
  }
  return String(result.stdout ?? '').trim();
}

function executableAt(binDir, name) {
  const file = join(binDir, `${name}.exe`);
  if (!existsSync(file)) throw new Error(`postgresql_binary_missing:${name}.exe`);
  return file;
}

function nativeEnvironment(password) {
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (key.startsWith('PG')) delete env[key];
  env.PGPASSWORD = password;
  return env;
}

async function availableLoopbackPort(requested) {
  const server = net.createServer();
  const port = requested === undefined ? 0 : Number(requested);
  if (!Number.isSafeInteger(port) || port < 0 || port > 65535 || (port !== 0 && port < 1024)) {
    throw new Error('invalid_loopback_port');
  }
  await new Promise((resolveListen, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolveListen);
  });
  const actualPort = server.address().port;
  await new Promise((resolveClose, reject) => server.close((error) => error ? reject(error) : resolveClose()));
  return actualPort;
}

async function waitForPostgresStop(dataDir) {
  const pidFile = join(dataDir, 'postmaster.pid');
  for (let attempt = 0; attempt < 40; attempt++) {
    if (!existsSync(pidFile)) return;
    await sleep(250);
  }
  throw new Error('native_postgres_shutdown_not_confirmed_pidfile_remains');
}

async function shutdownNativePostgres({ tools, dataDir, port }) {
  try {
    runBinary(tools.pg_ctl, ['-D', dataDir, '-m', 'fast', '-w', '-t', '30', 'stop']);
  } catch {
    runBinary(tools.pg_ctl, ['-D', dataDir, '-m', 'immediate', '-w', '-t', '15', 'stop']);
  }
  if (existsSync(join(dataDir, 'postmaster.pid'))) {
    runBinary(tools.pg_ctl, ['-D', dataDir, '-m', 'immediate', '-w', '-t', '15', 'stop']);
  }
  await waitForPostgresStop(dataDir);
  const listenerClosed = await new Promise((resolveClose) => {
    const socket = net.connect(port, '127.0.0.1');
    socket.setTimeout(1000);
    socket.once('connect', () => { socket.destroy(); resolveClose(false); });
    socket.once('error', () => resolveClose(true));
    socket.once('timeout', () => { socket.destroy(); resolveClose(false); });
  });
  if (!listenerClosed) throw new Error('native_postgres_listener_still_open');
}

async function startNativePostgres() {
  if (process.platform !== 'win32') throw new Error('native_mode_requires_windows');
  const binDir = process.env.PG17_BIN_DIR;
  if (!binDir || !existsSync(binDir)) throw new Error('PG17_BIN_DIR_required_for_native_mode');
  const host = process.env.PGHOST ?? '127.0.0.1';
  if (host !== '127.0.0.1') throw new Error('native_host_must_be_loopback_127_0_0_1');
  const user = process.env.PGUSER ?? 'postgres';
  if (user !== 'postgres') throw new Error('native_user_must_be_disposable_cluster_superuser_postgres');
  const database = process.env.PGDATABASE ?? 'postgres';
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(database)) throw new Error('invalid_disposable_database_name');
  const port = await availableLoopbackPort(process.env.PGPORT);
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(NATIVE_TEMP_TAG)) throw new Error('invalid_native_temp_run_id');

  const binPath = resolve(binDir);
  const tools = {
    initdb: executableAt(binPath, 'initdb'),
    pg_ctl: executableAt(binPath, 'pg_ctl'),
    psql: executableAt(binPath, 'psql'),
    createdb: executableAt(binPath, 'createdb'),
  };
  const root = mkdtempSync(join(tmpdir(), `semear-aurassure-pg17-${NATIVE_TEMP_TAG}-`));
  const dataDir = join(root, 'data');
  const passwordFile = join(root, 'initdb-password.tmp');
  const logFile = join(root, 'postgres.log');
  const password = randomBytes(32).toString('base64url');
  let started = false;
  const safeCleanup = () => {
    const resolvedRoot = resolve(root);
    const resolvedTemp = resolve(tmpdir());
    if (!resolvedRoot.startsWith(resolvedTemp + sep) || !resolvedRoot.split(/[\\/]/).at(-1).startsWith(`semear-aurassure-pg17-${NATIVE_TEMP_TAG}-`)) {
      throw new Error('refusing_to_remove_unowned_temp_path');
    }
    if (existsSync(join(dataDir, 'postmaster.pid'))) throw new Error('refusing_to_remove_running_native_cluster');
    rmSync(resolvedRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  };
  try {
    writeFileSync(passwordFile, `${password}\n`, { mode: 0o600, flag: 'wx' });
    runBinary(tools.initdb, [
      '-D', dataDir,
      '-U', 'postgres',
      '--encoding=UTF8',
      '--auth-local=trust',
      '--auth-host=scram-sha-256',
      '--pwfile', passwordFile,
      '--no-instructions',
    ]);
    rmSync(passwordFile, { force: true });
    appendFileSync(join(dataDir, 'postgresql.conf'), `\nlisten_addresses = '127.0.0.1'\nport = ${port}\n`);
    started = true;
    // A background postgres child can inherit pg_ctl's stdio handles on Windows.
    // Ignore them so spawnSync observes pg_ctl exit instead of waiting on the server.
    runBinary(tools.pg_ctl, ['-D', dataDir, '-l', logFile, '-w', '-t', '30', 'start'], { stdio: 'ignore' });
    const connection = { mode: 'native', host, port, user, database, password, psql: tools.psql };
    const version = psql('SHOW server_version_num;', { connection, label: 'server_version' });
    if (!version.startsWith('17')) throw new Error(`native_postgres_major_version_mismatch:${version.slice(0, 2)}`);
    const boundAddress = psql("SHOW listen_addresses;", { connection, label: 'listen_addresses' });
    if (boundAddress !== '127.0.0.1') throw new Error('native_postgres_not_loopback_only');
    if (database !== 'postgres') {
      runBinary(tools.createdb, ['-h', host, '-p', String(port), '-U', user, database], {
        env: nativeEnvironment(password),
      });
    }
    return { connection, version, image: 'EnterpriseDB PostgreSQL 17 Windows binaries', dataDir, root, tools, cleanup: safeCleanup };
  } catch (error) {
    if (started) {
      try { await shutdownNativePostgres({ tools, dataDir, port }); }
      catch { throw new Error('native_postgres_could_not_be_stopped; temporary_data_preserved'); }
    }
    safeCleanup();
    throw error;
  }
}

function literal(value) {
  return `'${String(value).replaceAll("'", "''")}'`;
}

function snapshotInsert(snapshot) {
  return `INSERT INTO public.aurassure_api_snapshots
    (id,fetched_at,source_system,operation,request_meta,response_json,response_text,response_sha256,validation_status)
    VALUES (
      ${literal(snapshot.id)}::uuid, ${literal(snapshot.fetched_at)}::timestamptz,
      ${literal(snapshot.source_system)}, ${literal(snapshot.operation)},
      ${literal(JSON.stringify(snapshot.request_meta))}::jsonb,
      ${literal(JSON.stringify(snapshot.response_json))}::jsonb,
      ${literal(snapshot.response_text)}, ${literal(snapshot.response_sha256)}, ${literal(snapshot.validation_status)}
    );`;
}

function setupSql() {
  const setup = `DO $$ BEGIN CREATE ROLE anon NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE authenticated NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE service_role NOLOGIN BYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
ALTER ROLE service_role BYPASSRLS;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
`;
  const migrations = MIGRATIONS.map((path, index) => `\\echo PG17_PHASE migration_${index + 1}\n${readFileSync(path, 'utf8')}`).join('\n');
  return setup + '\\echo PG17_PHASE migrations_start\n' + migrations + '\n\\echo PG17_PHASE fixtures_start\n' +
    validSyntheticSnapshots.map(snapshotInsert).join('\n') + `
DO $$
DECLARE actual_count integer;
BEGIN
  IF EXISTS (SELECT 1 FROM public.aurassure_api_snapshots s WHERE s.response_sha256 <> encode(digest(s.response_text,'sha256'),'hex')) THEN
    RAISE EXCEPTION 'raw_snapshot_sha256_mismatch';
  END IF;
  IF has_table_privilege('anon','public.aurassure_api_snapshots','SELECT') OR
     has_table_privilege('anon','public.aurassure_measurements_staging','SELECT') THEN
    RAISE EXCEPTION 'private_snapshot_or_staging_readable_to_anon';
  END IF;
  IF NOT has_table_privilege('anon','public.aurassure_public_measurements','SELECT') THEN
    RAISE EXCEPTION 'public_read_grant_missing';
  END IF;
  IF has_table_privilege('authenticated','public.aurassure_measurements_staging','SELECT') THEN
    RAISE EXCEPTION 'private_staging_readable_to_authenticated';
  END IF;
END $$;
SET ROLE service_role;
SET TIME ZONE 'UTC';
\\echo PG17_PHASE staging_refresh
DO $$ DECLARE changed integer; BEGIN
  changed := aurassure_internal.refresh_measurements_staging();
  IF changed <> 3 THEN RAISE EXCEPTION 'first_refresh_expected_3_changed_rows_got_%',changed; END IF;
  changed := aurassure_internal.refresh_measurements_staging();
  IF changed <> 0 THEN RAISE EXCEPTION 'second_refresh_not_idempotent_got_%',changed; END IF;
END $$;
RESET ROLE;
SET TIME ZONE 'America/Sao_Paulo';
\\echo PG17_PHASE normalized_assertions
DO $$
DECLARE row_count integer; selected_snapshot uuid; selected_no2 numeric; selected_pm10 numeric; has_missing_pm10 boolean; has_missing_aqi boolean;
BEGIN
  SELECT count(*) INTO row_count FROM public.aurassure_measurements_staging;
  IF row_count <> 3 THEN RAISE EXCEPTION 'expected_3_distinct_normalized_rows_got_%', row_count; END IF;
  SELECT source_snapshot_id,no2,pm10,('missing_pm10'=ANY(qa_flags)),('provider_aqi_missing'=ANY(qa_flags))
    INTO selected_snapshot,selected_no2,selected_pm10,has_missing_pm10,has_missing_aqi
    FROM public.aurassure_measurements_staging
    WHERE station_id=46560 AND measured_at='2026-11-19T12:15:00Z'::timestamptz AND aggregation_period_seconds=900;
  IF selected_snapshot <> '00000000-0000-4000-8000-000000000002'::uuid OR selected_no2 <> 41 OR selected_pm10 IS NOT NULL OR NOT has_missing_pm10 OR NOT has_missing_aqi THEN
    RAISE EXCEPTION 'latest_source_or_missing_value_contract_failed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.aurassure_measurements_staging WHERE measured_at='2026-11-19T12:45:00Z'::timestamptz AND no2=-0.5 AND qa_status='pending_units_calibration_and_methodology') THEN
    RAISE EXCEPTION 'suspicious_no2_must_remain_private_and_unapproved';
  END IF;
  IF (SELECT extract(epoch from measured_at) FROM public.aurassure_measurements_staging WHERE measured_at='2026-11-19T12:00:00Z'::timestamptz) <> 1795089600 THEN
    RAISE EXCEPTION 'epoch_timestamp_changed_with_session_timezone';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='aurassure_public_measurements' AND column_name='no2') THEN
    RAISE EXCEPTION 'unreviewed_no2_must_not_enter_public_release_schema';
  END IF;
END $$;
SET ROLE anon;
\\echo PG17_PHASE anonymous_read_assertion
DO $$ DECLARE visible_count integer; BEGIN
  SELECT count(*) INTO visible_count FROM public.aurassure_public_measurements;
  IF visible_count <> 0 THEN RAISE EXCEPTION 'unapproved_preliminary_data_visible_to_anon'; END IF;
END $$;
RESET ROLE;
SET ROLE authenticated;
\\echo PG17_PHASE authenticated_read_assertion
DO $$ DECLARE visible_count integer; BEGIN
  SELECT count(*) INTO visible_count FROM public.aurassure_public_measurements;
  IF visible_count <> 0 THEN RAISE EXCEPTION 'unapproved_preliminary_data_visible_to_authenticated'; END IF;
END $$;
RESET ROLE;
SET ROLE service_role;
\\echo PG17_PHASE release_gate_assertion
DO $$
DECLARE publication_blocked boolean := false;
BEGIN
  BEGIN
    INSERT INTO public.aurassure_public_measurements (
      station_id,measured_at,averaging_period_seconds,pm25_ug_m3,pm10_ug_m3,source_response_sha256,
      reviewer_reference,unit_validation_reference,methodology_reference,publication_state,approved_at,published_at
    )
    SELECT m.station_id,m.measured_at,m.aggregation_period_seconds,m.pm25,m.pm10,s.response_sha256,
      'synthetic-review','synthetic-unit-reference','synthetic-methodology','published',now(),now()
    FROM public.aurassure_measurements_staging m
    JOIN public.aurassure_api_snapshots s ON s.id=m.source_snapshot_id
    WHERE m.station_id=46560 AND m.measured_at='2026-11-19T12:00:00Z'::timestamptz;
  EXCEPTION WHEN check_violation THEN publication_blocked := true;
  END;
  IF NOT publication_blocked THEN RAISE EXCEPTION 'pending_measurement_publication_was_not_blocked'; END IF;
END $$;
RESET ROLE;
\\echo PG17_PHASE summary
SELECT json_build_object(
  'snapshots',(SELECT count(*) FROM public.aurassure_api_snapshots),
  'normalized',(SELECT count(*) FROM public.aurassure_measurements_staging),
  'periods',(SELECT array_agg(DISTINCT aggregation_period_seconds) FROM public.aurassure_measurements_staging),
  'pending',(SELECT count(*) FROM public.aurassure_measurements_staging WHERE qa_status='pending_units_calibration_and_methodology'),
  'public_preliminary',(SELECT count(*) FROM public.aurassure_public_measurements)
);`;
}

function executeAssertions(connection = null) {
  const version = connection?.mode === 'native'
    ? psql('SHOW server_version_num;', { connection })
    : docker(['exec', CONTAINER, 'psql', '-X', '-At', '-U', 'postgres', '-d', 'postgres', '-c', 'SHOW server_version_num;']).trim();
  if (!version.startsWith('17')) throw new Error(`postgres_major_version_mismatch:${version.slice(0, 2)}`);
  if (connection?.mode === 'native') {
    const address = psql('SHOW listen_addresses;', { connection });
    if (address !== '127.0.0.1') throw new Error('native_postgres_not_loopback_only');
  }
  const result = psql(setupSql(), { quiet: false, connection, label: 'migration_and_regression_assertions' });
  const jsonLine = result.split(/\r?\n/).filter((line) => line.trim().startsWith('{') && line.trim().endsWith('}')).at(-1);
  if (!jsonLine) throw new Error('postgres_summary_missing');
  const pgResult = JSON.parse(jsonLine.trim());
  if (pgResult.snapshots !== 2 || pgResult.normalized !== 3 || pgResult.pending !== 3 || pgResult.public_preliminary !== 0) {
    throw new Error('postgres_provenance_summary_mismatch');
  }
  return { version, result: pgResult };
}

async function mainDocker() {
  let started = false;
  let summary;
  let operationError;
  let cleanupError;
  try {
    docker(['image', 'inspect', IMAGE]);
    docker(['run', '--pull', 'never', '--detach', '--rm', '--name', CONTAINER, '--network', 'none',
      '--tmpfs', '/var/lib/postgresql/data:rw,noexec,nosuid,size=1g',
      '--env', 'POSTGRES_HOST_AUTH_METHOD=trust', IMAGE]);
    started = true;
    let ready = false;
    for (let attempt = 0; attempt < 60; attempt++) {
      try {
        docker(['exec', CONTAINER, 'pg_isready', '-U', 'postgres', '-d', 'postgres']);
        ready = true;
        break;
      } catch { await sleep(500); }
    }
    if (!ready) throw new Error('disposable_postgres_not_ready');
    const { version, result: pgResult } = executeAssertions();
    const imageDigest = docker(['image', 'inspect', '--format', '{{.Id}}', IMAGE]).trim();
    summary = {
      ok: true,
      engine: 'PostgreSQL',
      server_version_num: version,
      image: IMAGE,
      image_digest: imageDigest,
      isolation: 'network none; no published ports; container filesystem only; removed after test',
      fixture: 'synthetic only',
      result: pgResult,
      migration_files: MIGRATIONS,
    };
  } catch (error) {
    operationError = error;
  } finally {
    if (started) {
      try { docker(['rm', '--force', CONTAINER]); }
      catch (error) { cleanupError = error; }
    }
  }
  if (operationError) throw operationError;
  if (cleanupError) throw new Error('failed_to_remove_disposable_container');
  process.stdout.write(JSON.stringify(summary, null, 2) + '\n');
}

async function stopNativePostgres(cluster) {
  await shutdownNativePostgres({
    tools: cluster.tools,
    dataDir: cluster.dataDir,
    port: cluster.connection.port,
  });
}

async function mainNative() {
  let cluster;
  let summary;
  let operationError;
  let cleanupError;
  try {
    cluster = await startNativePostgres();
    process.stderr.write(`[pg17] server ${cluster.version} listening on 127.0.0.1:${cluster.connection.port}; running unchanged SQL assertions\n`);
    const { version, result } = executeAssertions(cluster.connection);
    summary = {
      ok: true,
      engine: 'PostgreSQL',
      server_version_num: version,
      image: 'EnterpriseDB PostgreSQL 17 Windows binaries',
      isolation: 'temporary initdb cluster; TCP bound only to 127.0.0.1; SCRAM auth; temporary password; cluster stopped and deleted after test',
      fixture: 'synthetic only',
      result,
      migration_files: MIGRATIONS,
    };
  } catch (error) {
    operationError = error;
  } finally {
    if (cluster) {
      try {
        await stopNativePostgres(cluster);
        cluster.cleanup();
      } catch (error) { cleanupError = error; }
    }
  }
  if (operationError) throw operationError;
  if (cleanupError) throw new Error(`native_postgres_cleanup_failed:${cleanupError instanceof Error ? cleanupError.message : 'unknown_error'}`);
  process.stdout.write(JSON.stringify(summary, null, 2) + '\n');
}

async function main() {
  if (MODE === 'native') return mainNative();
  if (MODE === 'docker') return mainDocker();
  throw new Error('AURASSURE_PG17_MODE_must_be_docker_or_native');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    const message = error instanceof Error ? error.message : 'unknown_error';
    process.stderr.write(`Aurassure PostgreSQL 17 regression NO-GO: ${message}\n`);
    process.exitCode = 1;
  });
}
