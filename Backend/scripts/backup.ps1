<#
.SYNOPSIS
  GABAY backup: database dump (pg_dump custom format) + zip of local document storage.

.DESCRIPTION
  Reads DATABASE_URL (and STORAGE_LOCAL_DIR) from Backend\.env. The database password is
  passed to pg_dump through the PGPASSWORD environment variable of this process only; it is
  never printed or written to the backup folder.

  Creates, in -BackupDir:
    daily\gabay-db-YYYYMMDD-HHmm.dump        database (restore with restore.ps1)
    daily\gabay-storage-YYYYMMDD-HHmm.zip    uploaded documents + manifest.csv (local or Supabase)
    daily\gabay-YYYYMMDD-HHmm.sha256         checksums of both files
  On the 1st day of a month the set is also copied to monthly\.
  Keeps the newest 14 daily and 12 monthly sets (older sets are deleted).

  The backup contains sensitive learner data. Keep -BackupDir on an encrypted drive
  (BitLocker) and copy it off-site as described in docs\BACKUP_PROCEDURE.md.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File Backend\scripts\backup.ps1 -BackupDir D:\GABAY-backups
#>
param(
    [string]$BackupDir = (Join-Path $env:USERPROFILE "GABAY-backups"),
    [string]$PgBin = "",  # folder with pg_dump.exe; found automatically when empty
    [int]$KeepDaily = 14,
    [int]$KeepMonthly = 12
)

$ErrorActionPreference = "Stop"
$backendDir = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $backendDir ".env"

function Read-DotEnv([string]$path) {
    $values = @{}
    if (-not (Test-Path $path)) { throw "Settings file not found: $path" }
    foreach ($line in Get-Content $path) {
        $trimmed = $line.Trim()
        if ($trimmed -eq "" -or $trimmed.StartsWith("#") -or -not $trimmed.Contains("=")) { continue }
        $name, $value = $trimmed.Split("=", 2)
        $values[$name.Trim()] = $value.Trim().Trim('"').Trim("'")
    }
    return $values
}

function ConvertFrom-DatabaseUrl([string]$url) {
    # postgresql+psycopg://user:password@host:port/dbname
    if ($url -notmatch '^postgres(?:ql)?(?:\+\w+)?://(?<user>[^:@/]+)(?::(?<pass>[^@]*))?@(?<host>[^:/]+)(?::(?<port>\d+))?/(?<db>[^?]+)') {
        throw "DATABASE_URL is not a PostgreSQL URL this script understands."
    }
    return @{
        User = [uri]::UnescapeDataString($Matches.user)
        Password = if ($Matches.pass) { [uri]::UnescapeDataString($Matches.pass) } else { "" }
        Host = $Matches.host
        Port = if ($Matches.port) { $Matches.port } else { "5432" }
        Database = $Matches.db
    }
}

function Find-PgTool([string]$name) {
    # 1) -PgBin, 2) the folder of the running PostgreSQL server (e.g. Laragon),
    # 3) PATH, 4) the standard installer location.
    $candidates = @()
    if ($PgBin) { $candidates += (Join-Path $PgBin "$name.exe") }
    $server = Get-Process -Name postgres -ErrorAction SilentlyContinue | Where-Object { $_.Path } | Select-Object -First 1
    if ($server) { $candidates += (Join-Path (Split-Path -Parent $server.Path) "$name.exe") }
    $onPath = Get-Command $name -ErrorAction SilentlyContinue
    if ($onPath) { $candidates += $onPath.Source }
    $candidates += Get-ChildItem "C:\Program Files\PostgreSQL\*\bin\$name.exe" -ErrorAction SilentlyContinue |
        Sort-Object FullName -Descending | ForEach-Object { $_.FullName }
    foreach ($c in $candidates) { if ($c -and (Test-Path $c)) { return $c } }
    throw "$name.exe not found. Pass -PgBin with the PostgreSQL bin folder (the one that has pg_dump.exe)."
}

function Remove-OldSets([string]$dir, [int]$keep) {
    $stamps = Get-ChildItem $dir -Filter "gabay-db-*.dump" | Sort-Object Name -Descending |
        ForEach-Object { $_.BaseName.Substring("gabay-db-".Length) }
    foreach ($stamp in ($stamps | Select-Object -Skip $keep)) {
        Get-ChildItem $dir -Filter "gabay-*$stamp*" | Remove-Item -Force -Confirm:$false
        Write-Host "  removed old backup set $stamp from $dir"
    }
}

$settings = Read-DotEnv $envFile
if (-not $settings.ContainsKey("DATABASE_URL")) { throw "DATABASE_URL is not set in Backend\.env" }
$db = ConvertFrom-DatabaseUrl $settings["DATABASE_URL"]

$pgDump = Find-PgTool "pg_dump"

$daily = Join-Path $BackupDir "daily"
$monthly = Join-Path $BackupDir "monthly"
New-Item -ItemType Directory -Force -Path $daily, $monthly | Out-Null

$stamp = Get-Date -Format "yyyyMMdd-HHmm"
$dumpFile = Join-Path $daily "gabay-db-$stamp.dump"
$zipFile = Join-Path $daily "gabay-storage-$stamp.zip"
$sumFile = Join-Path $daily "gabay-$stamp.sha256"

Write-Host "GABAY backup $stamp -> $BackupDir"
Write-Host "  database $($db.Database) on $($db.Host):$($db.Port)"
$env:PGPASSWORD = $db.Password
try {
    & $pgDump --format=custom --no-owner --host $db.Host --port $db.Port --username $db.User --file $dumpFile $db.Database
    if ($LASTEXITCODE -ne 0) { throw "pg_dump failed with exit code $LASTEXITCODE" }
} finally {
    Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
}
Write-Host ("  database dump: {0:N1} MB" -f ((Get-Item $dumpFile).Length / 1MB))

$files = @($dumpFile)
# Documents: read through GABAY's own storage backend (local disk OR Supabase), checked
# against their SHA-256 checksums. Supabase database backups do not include Storage files.
$python = Join-Path $backendDir ".venv\Scripts\python.exe"
if (-not (Test-Path $python)) { $python = "python" }
Push-Location $backendDir  # so the app reads Backend\.env
try {
    & $python -m app.scripts.export_documents --out $zipFile
    $exportExit = $LASTEXITCODE
} finally {
    Pop-Location
}
if (Test-Path $zipFile) {
    Write-Host ("  documents: {0:N1} MB" -f ((Get-Item $zipFile).Length / 1MB))
    $files += $zipFile
}
if ($exportExit -ne 0) {
    Write-Warning "Some documents could not be exported or failed their checksum. See manifest.csv inside $zipFile."
}

$files | ForEach-Object {
    $hash = (Get-FileHash $_ -Algorithm SHA256).Hash.ToLower()
    "$hash  $(Split-Path -Leaf $_)"
} | Out-File -Encoding ascii $sumFile
$files += $sumFile

if ((Get-Date).Day -eq 1) {
    $files | ForEach-Object { Copy-Item $_ $monthly }
    Write-Host "  first of the month: copied to monthly\"
}

Remove-OldSets $daily $KeepDaily
Remove-OldSets $monthly $KeepMonthly
Write-Host "Backup finished. Copy $BackupDir off-site (see docs\BACKUP_PROCEDURE.md)."
