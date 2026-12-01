param()

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

$repoRoot = Split-Path -Parent $PSScriptRoot
$dataRoot = Join-Path $repoRoot 'data/meteorologia/inea'
$rawPath = Join-Path $dataRoot 'Fazenda_Escola_UBM.original.xlsx'
$inventoryPath = Join-Path $dataRoot 'InventarioINEA2026.original.xlsx'
$outputPath = Join-Path $dataRoot 'Fazenda_Escola_UBM-2026-derived.ndjson'
$metadataPath = Join-Path $dataRoot 'Fazenda_Escola_UBM-2026-derived.metadata.json'
$expectedRawSha = '78fe0bcfcce852061f526dd96189f830e973c59b2334d4afdbccf5e26943694c'
$expectedInventorySha = '11fd513ad4d477380f87047a0f895ba3f1621ad9b9568232e82d47f0ed9df3e8'
$invariant = [Globalization.CultureInfo]::InvariantCulture
$utf8NoBom = [System.Text.UTF8Encoding]::new($false)

function Read-ZipXml([System.IO.Compression.ZipArchive]$Archive, [string]$EntryName) {
  $entry = $Archive.GetEntry($EntryName)
  if (-not $entry) { throw "Missing XLSX entry: $EntryName" }
  $reader = [System.IO.StreamReader]::new($entry.Open(), [System.Text.Encoding]::UTF8)
  try {
    $document = [System.Xml.XmlDocument]::new()
    $document.XmlResolver = $null
    $document.LoadXml($reader.ReadToEnd())
    return $document
  } finally { $reader.Dispose() }
}

function Get-SharedStrings([System.Xml.XmlDocument]$Document) {
  $result = [System.Collections.Generic.List[string]]::new()
  foreach ($item in $Document.SelectNodes("//*[local-name()='si']")) {
    $parts = [System.Collections.Generic.List[string]]::new()
    foreach ($text in $item.SelectNodes(".//*[local-name()='t']")) { $parts.Add($text.InnerText) }
    $result.Add(($parts -join ''))
  }
  return ,$result.ToArray()
}

function Get-RowCells([System.Xml.XmlElement]$Row, [string[]]$Strings) {
  $values = @{}
  foreach ($cell in $Row.SelectNodes("./*[local-name()='c']")) {
    $reference = $cell.GetAttribute('r')
    if ($reference -notmatch '^([A-Z]+)\d+$') { continue }
    $column = $Matches[1]
    $valueNode = $cell.SelectSingleNode("./*[local-name()='v']")
    if (-not $valueNode) {
      $inline = $cell.SelectNodes(".//*[local-name()='t']")
      if ($inline.Count -gt 0) { $values[$column] = (($inline | ForEach-Object InnerText) -join '') }
      continue
    }
    $rawValue = $valueNode.InnerText
    if ($cell.GetAttribute('t') -eq 's') {
      $index = [int]::Parse($rawValue, $invariant)
      if ($index -lt 0 -or $index -ge $Strings.Length) { throw "Invalid shared-string index in $reference" }
      $values[$column] = $Strings[$index]
    } else { $values[$column] = $rawValue }
  }
  return $values
}

function Get-Sha256([string]$Path) {
  return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
}

if ((Get-Sha256 $rawPath) -ne $expectedRawSha) { throw 'INEA station workbook SHA-256 mismatch; extraction stopped.' }
if ((Get-Sha256 $inventoryPath) -ne $expectedInventorySha) { throw 'INEA station inventory SHA-256 mismatch; extraction stopped.' }

$inventoryZip = [System.IO.Compression.ZipFile]::OpenRead($inventoryPath)
$telemetryZip = [System.IO.Compression.ZipFile]::OpenRead($rawPath)
try {
  $inventoryStrings = Get-SharedStrings (Read-ZipXml $inventoryZip 'xl/sharedStrings.xml')
  $inventorySheet = Read-ZipXml $inventoryZip 'xl/worksheets/sheet2.xml'
  $inventoryRows = @{}
  foreach ($row in $inventorySheet.SelectNodes("//*[local-name()='sheetData']/*[local-name()='row']")) {
    $inventoryRows[[int]$row.GetAttribute('r')] = Get-RowCells $row $inventoryStrings
  }
  $inactiveSheet = Read-ZipXml $inventoryZip 'xl/worksheets/sheet1.xml'
  $inactiveRows = @{}
  foreach ($row in $inactiveSheet.SelectNodes("//*[local-name()='sheetData']/*[local-name()='row']")) {
    $inactiveRows[[int]$row.GetAttribute('r')] = Get-RowCells $row $inventoryStrings
  }
  $directMunicipalityMatches = @($inventoryRows.Values + $inactiveRows.Values | Where-Object { $_['J'] -eq 'Volta Redonda' -or $_['K'] -eq 'Volta Redonda' })
  if ($directMunicipalityMatches.Count -ne 0) { throw 'The frozen INEA inventory now includes Volta Redonda; review the changed inventory before extracting.' }
  $inventoryHeader = $inventoryRows[1]
  $stationMatches = @($inventoryRows.Values | Where-Object {
    $_['D'] -eq 'Fazenda Escola UBM' -and $_['A'] -eq '2244167' -and $_['J'] -eq 'Barra Mansa'
  })
  if ($stationMatches.Count -ne 1) { throw 'Expected exactly one Fazenda Escola UBM row in the active INEA inventory.' }
  $station = $stationMatches[0]

  $strings = Get-SharedStrings (Read-ZipXml $telemetryZip 'xl/sharedStrings.xml')
  $sheet = Read-ZipXml $telemetryZip 'xl/worksheets/sheet1.xml'
  $sourceHeader = $null
  $records = [System.Collections.Generic.List[object]]::new()
  foreach ($row in $sheet.SelectNodes("//*[local-name()='sheetData']/*[local-name()='row']")) {
    $rowNumber = [int]$row.GetAttribute('r')
    $cells = Get-RowCells $row $strings
    if ($rowNumber -eq 2) { $sourceHeader = $cells; continue }
    if ($rowNumber -lt 3 -or -not $cells.ContainsKey('A')) { continue }
    $serial = [decimal]::Parse([string]$cells['A'], $invariant)
    $milliseconds = [decimal]::Round($serial * [decimal]86400000, 0, [MidpointRounding]::AwayFromZero)
    $timestamp = ([DateTime]::new(1899, 12, 30, 0, 0, 0, [DateTimeKind]::Unspecified)).AddMilliseconds([double]$milliseconds)
    $records.Add([pscustomobject][ordered]@{
      source_row = $rowNumber
      source_excel_serial = [string]$cells['A']
      measured_at_utc = $timestamp.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", $invariant)
      rainfall_column_b_mm_raw = $cells['B']
      level_column_c_m_raw = $cells['C']
      rainfall_correction_column_d_mm_raw = $cells['D']
      level_correction_column_e_m_raw = $cells['E']
      rainfall_origin_raw = $cells['F']
      level_origin_raw = $cells['G']
      rainfall_classification_raw = $cells['H']
      level_classification_raw = $cells['I']
      rainfall_comment_raw = $cells['J']
      level_comment_raw = $cells['K']
    })
  }
  if ($records.Count -eq 0) { throw 'The INEA worksheet contained no timestamped records.' }

  $deltas = [System.Collections.Generic.List[long]]::new()
  for ($i = 1; $i -lt $records.Count; $i++) {
    $previous = [DateTime]::ParseExact($records[$i - 1].measured_at_utc, "yyyy-MM-dd'T'HH:mm:ss.fff'Z'", $invariant)
    $current = [DateTime]::ParseExact($records[$i].measured_at_utc, "yyyy-MM-dd'T'HH:mm:ss.fff'Z'", $invariant)
    $deltas.Add([long]($current - $previous).TotalSeconds)
  }
  if (@($deltas | Where-Object { $_ -ne 900 }).Count -gt 0) { throw 'INEA source timestamps are not a continuous 900-second sequence; refusing to infer/fill intervals.' }

  $writer = [System.IO.StreamWriter]::new($outputPath, $false, $utf8NoBom)
  try { foreach ($record in $records) { $writer.WriteLine(($record | ConvertTo-Json -Compress -Depth 3)) } }
  finally { $writer.Dispose() }

  $rainClasses = @{}
  $levelClasses = @{}
  foreach ($record in $records) {
    $rainClass = if ([string]::IsNullOrEmpty($record.rainfall_classification_raw)) { '(empty)' } else { $record.rainfall_classification_raw }
    $levelClass = if ([string]::IsNullOrEmpty($record.level_classification_raw)) { '(empty)' } else { $record.level_classification_raw }
    $rainClasses[$rainClass] = 1 + [int]($rainClasses[$rainClass] ?? 0)
    $levelClasses[$levelClass] = 1 + [int]($levelClasses[$levelClass] ?? 0)
  }
  $sourceHash = Get-Sha256 $rawPath
  $derivedHash = Get-Sha256 $outputPath
$sourceItem = Get-Item -LiteralPath $rawPath
  $metadata = [ordered]@{
    source = 'INEA public hydrometeorological telemetry workbook'
    source_url = 'https://drive.google.com/drive/folders/1jOfCAhb8llozzsAOE-KW9NJYC_ivcgNx?usp=share_link'
    source_file = 'Fazenda_Escola_UBM.original.xlsx'
    source_sha256 = $sourceHash
    source_bytes = $sourceItem.Length
    local_file_created_at_utc = $sourceItem.CreationTimeUtc.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", $invariant)
    local_file_timestamp_note = 'Filesystem creation time of the preserved downloaded copy; not a publisher-provided source timestamp.'
    inventory_file = 'InventarioINEA2026.original.xlsx'
    inventory_sha256 = Get-Sha256 $inventoryPath
    inventory_active_sheet = 'INVENTÁRIO'
    inventory_inactive_sheet = 'Inventário_Desativadas'
    inventory_direct_volta_redonda_rows = $directMunicipalityMatches.Count
    station = [ordered]@{
      name = $station['D']; municipality = $station['J']; rainfall_station_code_ana = $station['A']; level_station_code_ana = $station['B']
      latitude = $station['L']; longitude = $station['M']; altitude_raw = $station['N']; altitude_m = $null
      river = $station['F']; basin = $station['I']; inventory_source_row = 35
    }
    source_sheet = '2026'
    source_header = @{
      rainfall_column_b_mm_raw = $sourceHeader['B']; level_column_c_m_raw = $sourceHeader['C']
      rainfall_correction_column_d_mm_raw = $sourceHeader['D']; level_correction_column_e_m_raw = $sourceHeader['E']
      rainfall_origin_raw = $sourceHeader['F']; level_origin_raw = $sourceHeader['G']
      rainfall_classification_raw = $sourceHeader['H']; level_classification_raw = $sourceHeader['I']
      rainfall_comment_raw = $sourceHeader['J']; level_comment_raw = $sourceHeader['K']
    }
    source_time_basis = 'Column header says GMT; timestamps are retained as UTC labels without local-time conversion.'
    expected_interval_seconds = 900
    rows = $records.Count
    first_timestamp_utc = $records[0].measured_at_utc
    last_timestamp_utc = $records[$records.Count - 1].measured_at_utc
    interval_counts_seconds = @{ '900' = $deltas.Count }
    rainfall_classification_counts = $rainClasses
    level_classification_counts = $levelClasses
    rainfall_empty_values = @($records | Where-Object { [string]::IsNullOrEmpty($_.rainfall_column_b_mm_raw) }).Count
    rainfall_zero_values = @($records | Where-Object { $_.rainfall_column_b_mm_raw -eq '0' }).Count
    target_aurassure_window_utc = '[2026-11-19T03:00:00Z, 2026-11-26T03:00:00Z)'
    target_window_records = 0
    target_window_status = 'No source rows: this source ends before the target window; not interpreted as zero rainfall.'
    derived_file = [System.IO.Path]::GetFileName($outputPath)
    derived_sha256 = $derivedHash
    derived_bytes = (Get-Item -LiteralPath $outputPath).Length
    created_at_utc = [DateTime]::UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", $invariant)
    interpretation_limit = 'Fazenda Escola UBM is in Barra Mansa, not Volta Redonda. The series is a nearby hydrological record, not a local station substitute or evidence about air pollution.'
    quality_limit = 'Source classifications and corrections are preserved verbatim. Bruto, Ajustado, Suspeito and Invalidado are not collapsed into one validity judgment.'
  }
  [System.IO.File]::WriteAllText($metadataPath, ($metadata | ConvertTo-Json -Depth 8), $utf8NoBom)
  Write-Output "INEA extract verified: rows=$($records.Count), first=$($records[0].measured_at_utc), last=$($records[$records.Count - 1].measured_at_utc), interval=900s, target-window-rows=0, sha256=$derivedHash"
} finally {
  $inventoryZip.Dispose()
  $telemetryZip.Dispose()
}
