[CmdletBinding()]
param(
  [string]$PgZipPath = (Join-Path $env:USERPROFILE 'Documents\Codex\semear-pg17-binaries.zip')
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
# PowerShell 7 can promote native stderr to a terminating error when the
# preference is Stop. psql uses stderr for expected fail-closed cases, so retain
# its real exit code/output and let Invoke-PsqlFile classify the result.
if ($PSVersionTable.PSVersion.Major -ge 7) {
  $PSNativeCommandUseErrorActionPreference = $false
}

$expectedZipHash = 'A2CD8A774389347B70BE7748AC4A37EF43CB6EE539C5FC3E85AE264B15E4A04C'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..')).Path
$migration = Join-Path $repoRoot 'supabase\migrations\20261121190000_sprint04_editorial_visibility_demo_redaction.sql'
$rollback = Join-Path $repoRoot 'supabase\rollback\20261121190000_sprint04_editorial_visibility_demo_redaction_rollback.sql'
$fixture = Join-Path $PSScriptRoot 'editorial_visibility_fixture.sql'
$postApply = Join-Path $PSScriptRoot 'editorial_visibility_post_apply.sql'
$noSideEffects = Join-Path $PSScriptRoot 'editorial_visibility_no_side_effects.sql'
$postRollback = Join-Path $PSScriptRoot 'editorial_visibility_post_rollback.sql'

if (-not (Test-Path -LiteralPath $PgZipPath -PathType Leaf)) { throw 'NO-GO: verified PostgreSQL 17 binary ZIP missing' }
$zipHash = (Get-FileHash -LiteralPath $PgZipPath -Algorithm SHA256).Hash.ToUpperInvariant()
if ($zipHash -ne $expectedZipHash) { throw 'NO-GO: PostgreSQL 17 binary ZIP SHA-256 mismatch' }
foreach ($path in @($migration,$rollback,$fixture,$postApply,$noSideEffects,$postRollback)) {
  if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "NO-GO: required test file missing: $path" }
}

$tempBase = Join-Path $env:USERPROFILE 'Documents\Codex'
if (-not (Test-Path -LiteralPath $tempBase -PathType Container)) { throw 'NO-GO: approved local temporary root is unavailable' }
$workRoot = Join-Path $tempBase ('.semear-sprint04-pg17-' + [guid]::NewGuid().ToString('N'))
$extractRoot = Join-Path $workRoot 'binaries'
$dataDir = Join-Path $workRoot 'data'
$logPath = Join-Path $workRoot 'postgres.log'
$serverErrorPath = Join-Path $workRoot 'postgres-error.log'
$lockLog = Join-Path $workRoot 'advisory-lock.log'
$lockErrLog = Join-Path $workRoot 'advisory-lock-error.log'
$started = $false
$pgPid = $null
$oldPgHost = $env:PGHOST
$oldPgPort = $env:PGPORT
$oldPgUser = $env:PGUSER
$oldPgDatabase = $env:PGDATABASE
$oldPgSslmode = $env:PGSSLMODE
$oldPgConnectTimeout = $env:PGCONNECT_TIMEOUT
$oldPgAppName = $env:PGAPPNAME

function Restore-ProcessEnvironment {
  $env:PGHOST = $oldPgHost
  $env:PGPORT = $oldPgPort
  $env:PGUSER = $oldPgUser
  $env:PGDATABASE = $oldPgDatabase
  $env:PGSSLMODE = $oldPgSslmode
  $env:PGCONNECT_TIMEOUT = $oldPgConnectTimeout
  $env:PGAPPNAME = $oldPgAppName
}

function Invoke-PsqlFile([string]$Path, [int]$ExpectedExit = 0) {
  $savedErrorActionPreference = $ErrorActionPreference
  try {
    $ErrorActionPreference = 'Continue'
    $result = & $script:psql -X -v ON_ERROR_STOP=1 -d postgres -f $Path 2>&1
    $code = $LASTEXITCODE
  } finally { $ErrorActionPreference = $savedErrorActionPreference }
  if ($ExpectedExit -eq 0 -and $code -ne 0) { throw "psql failed with exit $code for $(Split-Path -Leaf $Path): $($result -join ' | ')" }
  if ($ExpectedExit -ne 0 -and $code -eq 0) { throw "Expected safe rejection did not occur for $(Split-Path -Leaf $Path)" }
  return [pscustomobject]@{ ExitCode = $code; Output = ($result -join "`n") }
}

function Invoke-PsqlQuery([string]$Sql, [int]$ExpectedExit = 0) {
  $savedErrorActionPreference = $ErrorActionPreference
  try {
    $ErrorActionPreference = 'Continue'
    $result = & $script:psql -X -v ON_ERROR_STOP=1 -At -d postgres -c $Sql 2>&1
    $code = $LASTEXITCODE
  } finally { $ErrorActionPreference = $savedErrorActionPreference }
  if ($ExpectedExit -eq 0 -and $code -ne 0) { $result | ForEach-Object { Write-Output $_ }; throw "psql query failed with exit $code" }
  if ($ExpectedExit -ne 0 -and $code -eq 0) { throw 'Expected query failure did not occur' }
  return [pscustomobject]@{ ExitCode = $code; Output = ($result -join "`n") }
}

function Assert-ExpectedFailure([string]$Path, [string]$MessageCode) {
  $run = Invoke-PsqlFile -Path $Path -ExpectedExit 1
  if ($run.Output -notmatch [regex]::Escape($MessageCode)) {
    throw "Expected failure code not observed: $MessageCode"
  }
  Write-Output "EXPECTED_SAFE_REJECTION=$MessageCode EXIT=$($run.ExitCode)"
}

try {
  New-Item -ItemType Directory -Path $workRoot | Out-Null
  New-Item -ItemType Directory -Path $extractRoot | Out-Null
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $archive = [System.IO.Compression.ZipFile]::OpenRead($PgZipPath)
  try {
    $runtimeEntries = @($archive.Entries | Where-Object { $_.FullName -match '^pgsql/(bin|lib|share)/' })
    if ($runtimeEntries.Count -lt 1000) { throw 'NO-GO: PostgreSQL runtime archive is incomplete' }
    $entryNumber = 0
    foreach ($entry in $runtimeEntries) {
      $entryNumber++
      $relativePath = $entry.FullName.Replace('/',[System.IO.Path]::DirectorySeparatorChar)
      $targetPath = [System.IO.Path]::GetFullPath((Join-Path $extractRoot $relativePath))
      $extractPrefix = [System.IO.Path]::GetFullPath($extractRoot) + [System.IO.Path]::DirectorySeparatorChar
      if (-not $targetPath.StartsWith($extractPrefix,[System.StringComparison]::OrdinalIgnoreCase)) {
        throw 'NO-GO: unsafe path in PostgreSQL runtime archive'
      }
      if ($entry.FullName.EndsWith('/')) {
        New-Item -ItemType Directory -Path $targetPath -Force | Out-Null
      } else {
        $parent = Split-Path -Parent $targetPath
        New-Item -ItemType Directory -Path $parent -Force | Out-Null
        [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$targetPath,$true)
      }
      if (($entryNumber % 250) -eq 0) { Write-Output "RUNTIME_EXTRACTION=$entryNumber/$($runtimeEntries.Count)" }
    }
  } finally { $archive.Dispose() }
  $binDir = Join-Path $extractRoot 'pgsql\bin'
  $postgres = Join-Path $binDir 'postgres.exe'
  $initdb = Join-Path $binDir 'initdb.exe'
  $pgCtl = Join-Path $binDir 'pg_ctl.exe'
  $script:psql = Join-Path $binDir 'psql.exe'
  foreach ($exe in @($postgres,$initdb,$pgCtl,$script:psql)) {
    if (-not (Test-Path -LiteralPath $exe -PathType Leaf)) { throw 'NO-GO: expected PostgreSQL 17 binary missing in verified ZIP' }
  }
  $versionText = & $postgres --version 2>&1
  $versionExit = $LASTEXITCODE
  $versionString = ($versionText -join ' ')
  Write-Output "SERVER_BINARY_VERSION=$versionString EXIT=$versionExit"
  if ($versionExit -ne 0 -or $versionString -notmatch 'PostgreSQL\) 17\.') { throw 'NO-GO: extracted server is not PostgreSQL 17 or a required runtime DLL is missing' }
  $signature = Get-AuthenticodeSignature -LiteralPath $postgres
  if ($signature.Status -ne 'Valid') { throw 'NO-GO: PostgreSQL server signature is not valid' }
  $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback,0)
  $listener.Start()
  $port = $listener.LocalEndpoint.Port
  $listener.Stop()

  $initOutput = & $initdb -D $dataDir -U postgres --auth-local=trust --auth-host=trust --encoding=UTF8 --no-locale 2>&1
  if ($LASTEXITCODE -ne 0) { $initOutput | ForEach-Object { Write-Output $_ }; throw "initdb failed with exit $LASTEXITCODE" }
  Write-Output 'TEMP_CLUSTER_INIT=PASS'

  $postgresArgs = @('-D',$dataDir,'-h','127.0.0.1','-p',[string]$port,'-c','listen_addresses=127.0.0.1','-c','max_connections=25','-c','shared_buffers=64MB','-c','fsync=off')
  $serverProc = Start-Process -FilePath $postgres -ArgumentList $postgresArgs -PassThru -WindowStyle Hidden -RedirectStandardOutput $logPath -RedirectStandardError $serverErrorPath
  $pgPid = $serverProc.Id
  $started = $true
  Write-Output "TEMP_SERVER_PROCESS_STARTED=PID:$pgPid LOOPBACK_ONLY=127.0.0.1 PORT=$port"
  $env:PGHOST = '127.0.0.1'
  $env:PGPORT = [string]$port
  $env:PGUSER = 'postgres'
  $env:PGDATABASE = 'postgres'
  $env:PGSSLMODE = 'disable'
  $env:PGCONNECT_TIMEOUT = '3'
  $env:PGAPPNAME = 'semear-sprint04-pg17-test'

  $env:PGCONNECT_TIMEOUT = '1'
  $ready = $false
  $probe = $null
  for ($i=0; $i -lt 20; $i++) {
    $savedErrorActionPreference = $ErrorActionPreference
    try {
      $ErrorActionPreference = 'Continue'
      $probeOutput = & $script:psql -X -v ON_ERROR_STOP=1 -At -d postgres -c 'SELECT current_setting(''server_version''), current_setting(''server_version_num'');' 2>&1
      $probeExit = $LASTEXITCODE
    } finally { $ErrorActionPreference = $savedErrorActionPreference }
    $probe = [pscustomobject]@{ ExitCode = $probeExit; Output = ($probeOutput -join "`n") }
    if ($probe.ExitCode -eq 0 -and $probe.Output -match '^17\.') { $ready = $true; break }
    if (-not (Get-Process -Id $pgPid -ErrorAction SilentlyContinue)) { break }
    Start-Sleep -Milliseconds 500
  }
  if (-not $ready) {
    Get-Content -LiteralPath $serverErrorPath -Tail 30 -ErrorAction SilentlyContinue | ForEach-Object { Write-Output $_ }
    throw 'NO-GO: local PostgreSQL 17 did not become ready through loopback'
  }
  $serverLog = @((Get-Content -LiteralPath $serverErrorPath -Tail 50 -ErrorAction SilentlyContinue) + (Get-Content -LiteralPath $logPath -Tail 20 -ErrorAction SilentlyContinue))
  if (-not ($serverLog | Where-Object { $_ -match 'listening on IPv4 address "127\.0\.0\.1"' })) { throw 'NO-GO: server listener was not proven to be loopback-only' }
  Write-Output "POSTGRES_VERSION=$($probe.Output -replace '[\r\n]+',' | ')"
  Write-Output "POSTGRES_BINARY=$($versionText -join ' ') SIGNATURE=$($signature.Status)"
  Write-Output "LISTEN_ADDRESS=127.0.0.1 PORT=$port"
  Write-Output "BINARY_ZIP_SHA256=$zipHash"

  $null = Invoke-PsqlFile -Path $fixture
  Write-Output 'SYNTHETIC_FIXTURE=PASS rows=31 plus legitimate control rows'

  # Every catalog attribute that protects the exact public conversation
  # policy must fail closed. Restore the approved baseline after each probe.
  $null = Invoke-PsqlQuery 'ALTER POLICY conversations_select_public ON public.conversations RENAME TO conversations_public_read_wrong;'
  Assert-ExpectedFailure -Path $migration -MessageCode 'sprint04_policy_catalog_drift'
  $null = Invoke-PsqlQuery 'ALTER POLICY conversations_public_read_wrong ON public.conversations RENAME TO conversations_select_public;'

  $null = Invoke-PsqlQuery 'ALTER POLICY conversations_select_public ON public.conversations TO public;'
  Assert-ExpectedFailure -Path $migration -MessageCode 'sprint04_policy_catalog_drift'
  $null = Invoke-PsqlQuery 'ALTER POLICY conversations_select_public ON public.conversations TO anon,authenticated;'

  $null = Invoke-PsqlQuery 'ALTER POLICY conversations_select_public ON public.conversations USING (true);'
  Assert-ExpectedFailure -Path $migration -MessageCode 'sprint04_policy_catalog_drift'
  $null = Invoke-PsqlQuery 'ALTER POLICY conversations_select_public ON public.conversations USING ((status = ''published''::text) OR is_admin());'

  $null = Invoke-PsqlQuery 'DROP POLICY conversations_select_public ON public.conversations; CREATE POLICY conversations_select_public ON public.conversations AS RESTRICTIVE FOR SELECT TO anon,authenticated USING ((status = ''published''::text) OR is_admin());'
  Assert-ExpectedFailure -Path $migration -MessageCode 'sprint04_policy_catalog_drift'
  $null = Invoke-PsqlQuery 'DROP POLICY conversations_select_public ON public.conversations; CREATE POLICY conversations_select_public ON public.conversations AS PERMISSIVE FOR SELECT TO anon,authenticated USING ((status = ''published''::text) OR is_admin());'

  $null = Invoke-PsqlQuery 'DROP POLICY conversations_select_public ON public.conversations; CREATE POLICY conversations_select_public ON public.conversations AS PERMISSIVE FOR ALL TO anon,authenticated USING ((status = ''published''::text) OR is_admin());'
  Assert-ExpectedFailure -Path $migration -MessageCode 'sprint04_policy_catalog_drift'
  $null = Invoke-PsqlQuery 'DROP POLICY conversations_select_public ON public.conversations; CREATE POLICY conversations_select_public ON public.conversations AS PERMISSIVE FOR SELECT TO anon,authenticated USING ((status = ''published''::text) OR is_admin());'
  $policyDriftNoSideEffectsSql = @'
SELECT (
  to_regnamespace('semear_sprint04_private') IS NULL
  AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND column_name='editorial_status' AND table_name IN ('acervo_collections','climate_corridors','transparency_links'))
  AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polname LIKE 'sprint04_restrict_%')
  AND (SELECT count(*)=18 FROM public.acervo_items WHERE slug LIKE 'demo-acervo-%' AND status='published')
  AND NOT EXISTS (
    (SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check FROM public.sprint04_test_policy_baseline
     EXCEPT SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check FROM pg_catalog.pg_policies
       WHERE schemaname='public' AND tablename IN ('acervo_items','blog_posts','reports','conversations','conversation_comments','acervo_collections','acervo_collection_items','climate_corridors','climate_corridor_links','transparency_links'))
    UNION ALL
    (SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check FROM pg_catalog.pg_policies
       WHERE schemaname='public' AND tablename IN ('acervo_items','blog_posts','reports','conversations','conversation_comments','acervo_collections','acervo_collection_items','climate_corridors','climate_corridor_links','transparency_links')
     EXCEPT SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check FROM public.sprint04_test_policy_baseline)
  )
);
'@
  $policyDriftNoSideEffects = Invoke-PsqlQuery $policyDriftNoSideEffectsSql
  if ($policyDriftNoSideEffects.Output.Trim() -ne 't') { throw 'NO-GO: failed policy catalog checks left persistent side effects' }
  Write-Output 'POLICY_CATALOG_NAME_ROLE_PERMISSIVENESS_COMMAND_EXPRESSION_DRIFT_FAIL_CLOSED=PASS'

  # One cooperative migration lock holder proves the candidate fails closed instead of blocking.
  $lockSql = 'BEGIN; SELECT pg_catalog.pg_advisory_xact_lock(20261121,4); SELECT pg_catalog.pg_sleep(8); COMMIT;'
  $lockArgs = @('-X','-v','ON_ERROR_STOP=1','-d','postgres','-c',('"' + $lockSql + '"'))
  $lockProc = Start-Process -FilePath $script:psql -ArgumentList $lockArgs -PassThru -WindowStyle Hidden -RedirectStandardOutput $lockLog -RedirectStandardError $lockErrLog
  $lockHeld = $false
  for ($i=0; $i -lt 20; $i++) {
    $lockProbe = Invoke-PsqlQuery 'SELECT NOT pg_catalog.pg_try_advisory_xact_lock(20261121,4);'
    if ($lockProbe.Output.Trim() -eq 't') { $lockHeld = $true; break }
    Start-Sleep -Milliseconds 100
  }
  if (-not $lockHeld) {
    if (Test-Path -LiteralPath $lockErrLog) { Get-Content -LiteralPath $lockErrLog -Tail 20 | ForEach-Object { Write-Output "LOCK_STDERR=$_" } }
    if (Test-Path -LiteralPath $lockLog) { Get-Content -LiteralPath $lockLog -Tail 20 | ForEach-Object { Write-Output "LOCK_STDOUT=$_" } }
    throw 'NO-GO: advisory lock contention could not be established'
  }
  $lockAttempt = Invoke-PsqlFile -Path $migration -ExpectedExit 1
  if ($lockAttempt.Output -notmatch 'sprint04_migration_lock_unavailable') { throw 'NO-GO: migration did not fail closed on lock contention' }
  $lockProc.WaitForExit(15000) | Out-Null
  if (-not $lockProc.HasExited) { Stop-Process -Id $lockProc.Id -Force; throw 'NO-GO: advisory lock holder did not exit cleanly' }
  Write-Output "LOCK_UNAVAILABLE=PASS EXIT=$($lockAttempt.ExitCode)"

  # A deliberately drifted UUID must abort before persistent DDL or snapshots.
  $null = Invoke-PsqlQuery "UPDATE public.acervo_items SET status='draft' WHERE id='f8e9108a-f982-451f-bf56-f9218642de68';"
  Assert-ExpectedFailure -Path $migration -MessageCode 'sprint04_status_row_drift'
  $null = Invoke-PsqlFile -Path $noSideEffects
  $null = Invoke-PsqlQuery "UPDATE public.acervo_items SET status='published' WHERE id='f8e9108a-f982-451f-bf56-f9218642de68';"
  Write-Output 'BASELINE_DRIFT_FAIL_CLOSED=PASS'

  # Production catalog has search_all as SECURITY INVOKER. A mode drift must
  # abort before snapshots, editorial status changes, or policy DDL.
  $null = Invoke-PsqlQuery 'ALTER FUNCTION public.search_all(text,integer) SECURITY DEFINER;'
  Assert-ExpectedFailure -Path $migration -MessageCode 'sprint04_rpc_security_mode_precondition_failed'
  $null = Invoke-PsqlQuery 'ALTER FUNCTION public.search_all(text,integer) SECURITY INVOKER;'
  $modeDriftCheck = Invoke-PsqlQuery "SELECT to_regnamespace('semear_sprint04_private') IS NULL AND (SELECT status='published' FROM public.acervo_items WHERE id='f8e9108a-f982-451f-bf56-f9218642de68') AND (SELECT count(*)=0 FROM pg_catalog.pg_policy WHERE polname LIKE 'sprint04_restrict_%') AND (SELECT count(*)=0 FROM information_schema.columns WHERE table_schema='public' AND column_name='editorial_status' AND table_name IN ('acervo_collections','climate_corridors','transparency_links')) AND (SELECT NOT prosecdef FROM pg_catalog.pg_proc WHERE oid='public.search_all(text,integer)'::regprocedure);"
  if ($modeDriftCheck.Output.Trim() -ne 't') { throw 'NO-GO: RPC security-mode preflight changed database state' }
  Write-Output 'RPC_SECURITY_MODE_DRIFT_FAIL_CLOSED=PASS'

  $null = Invoke-PsqlQuery 'ALTER FUNCTION public.is_admin() SECURITY DEFINER;'
  Assert-ExpectedFailure -Path $migration -MessageCode 'sprint04_is_admin_security_mode_drift'
  $null = Invoke-PsqlQuery 'ALTER FUNCTION public.is_admin() SECURITY INVOKER;'
  $adminModeDriftCheck = Invoke-PsqlQuery "SELECT to_regnamespace('semear_sprint04_private') IS NULL AND (SELECT status='published' FROM public.acervo_items WHERE id='f8e9108a-f982-451f-bf56-f9218642de68') AND (SELECT count(*)=0 FROM pg_catalog.pg_policy WHERE polname LIKE 'sprint04_restrict_%') AND (SELECT NOT prosecdef FROM pg_catalog.pg_proc WHERE oid='public.is_admin()'::regprocedure);"
  if ($adminModeDriftCheck.Output.Trim() -ne 't') { throw 'NO-GO: is_admin security-mode preflight changed database state' }
  Write-Output 'IS_ADMIN_SECURITY_MODE_DRIFT_FAIL_CLOSED=PASS'

  $null = Invoke-PsqlFile -Path $migration
  Write-Output 'MIGRATION_APPLY=PASS'
  $null = Invoke-PsqlFile -Path $postApply
  Write-Output 'RLS_ROLES_RPC_GRANTS_RELATIONSHIPS=PASS anon authenticated-admin service-role rogue-permissive-policy'

  Assert-ExpectedFailure -Path $migration -MessageCode 'sprint04_private_schema_already_exists'
  $reapplyCheck = Invoke-PsqlQuery "SELECT (SELECT count(*) FROM public.acervo_items WHERE status='archived' AND slug LIKE 'demo-acervo-%')=18 AND (SELECT count(*) FROM pg_catalog.pg_policy WHERE polname LIKE 'sprint04_restrict_%')=10;"
  if ($reapplyCheck.Output.Trim() -ne 't') { throw 'NO-GO: failed reapplication changed the approved state' }
  Write-Output 'REAPPLY_FAIL_CLOSED=PASS'

  $null = Invoke-PsqlQuery "UPDATE public.acervo_items SET status='draft' WHERE id='f8e9108a-f982-451f-bf56-f9218642de68';"
  Assert-ExpectedFailure -Path $rollback -MessageCode 'sprint04_rollback_status_drift'
  $rollbackDriftCheck = Invoke-PsqlQuery "SELECT to_regnamespace('semear_sprint04_private') IS NOT NULL AND (SELECT count(*) FROM pg_catalog.pg_policy WHERE polname LIKE 'sprint04_restrict_%')=10 AND (SELECT count(*) FROM public.blog_posts WHERE status='archived' AND slug LIKE 'demo-blog-%')=3;"
  if ($rollbackDriftCheck.Output.Trim() -ne 't') { throw 'NO-GO: failed rollback modified migration state' }
  $null = Invoke-PsqlQuery "UPDATE public.acervo_items SET status='archived' WHERE id='f8e9108a-f982-451f-bf56-f9218642de68';"
  Write-Output 'ROLLBACK_DRIFT_FAIL_CLOSED=PASS'

  $null = Invoke-PsqlFile -Path $rollback
  Write-Output 'ROLLBACK=PASS'
  $null = Invoke-PsqlFile -Path $postRollback
  Write-Output 'ROLLBACK_CATALOG_RLS_ACL_FUNCTIONS_ROWS=PASS exact prior values restored; no rows deleted'

  $finalVersion = Invoke-PsqlQuery "SELECT current_setting('server_version'),current_setting('server_version_num');"
  Write-Output "FINAL=GO_LOCAL_PG17|$($finalVersion.Output -replace '[\r\n]+',' | ')"
}
finally {
  if ($started -and (Test-Path -LiteralPath $dataDir -PathType Container)) {
    $stopOut = Join-Path $workRoot 'pg-stop.log'
    $stopErr = Join-Path $workRoot 'pg-stop-error.log'
    $stopProc = Start-Process -FilePath $pgCtl -ArgumentList @('-D',$dataDir,'-m','fast','-w','stop') -PassThru -WindowStyle Hidden -RedirectStandardOutput $stopOut -RedirectStandardError $stopErr
    if (-not $stopProc.WaitForExit(15000)) { Stop-Process -Id $stopProc.Id -Force -ErrorAction SilentlyContinue }
    if ($pgPid -and (Get-Process -Id $pgPid -ErrorAction SilentlyContinue)) { Stop-Process -Id $pgPid -Force -ErrorAction SilentlyContinue }
  }
  Restore-ProcessEnvironment
  $expectedPrefix = [System.IO.Path]::GetFullPath($tempBase) + [System.IO.Path]::DirectorySeparatorChar
  $resolvedWorkRoot = [System.IO.Path]::GetFullPath($workRoot)
  if ($resolvedWorkRoot.StartsWith($expectedPrefix,[System.StringComparison]::OrdinalIgnoreCase) -and
      [System.IO.Path]::GetFileName($resolvedWorkRoot).StartsWith('.semear-sprint04-pg17-',[System.StringComparison]::OrdinalIgnoreCase)) {
    Remove-Item -LiteralPath $resolvedWorkRoot -Recurse -Force -ErrorAction SilentlyContinue
  } else {
    Write-Output 'TEMP_CLEANUP_SKIPPED_UNSAFE_PATH'
  }
}
