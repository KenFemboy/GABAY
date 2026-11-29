<#
.SYNOPSIS
  Restore a GABAY database dump (from backup.ps1) into a database, and optionally the documents.

.DESCRIPTION
  By default it restores into a NEW scratch database for the monthly restore test, and refuses
  to touch the database named in Backend\.env unless -IntoLiveDatabase is given.

  Connection details (host, port, user, password) come from DATABASE_URL in Backend\.env.
  The password is passed through PGPASSWORD for this process only and never printed.

.EXAMPLE
  # Monthly restore test into a scratch database, then check it and drop it:
  powershell -ExecutionPolicy Bypass -File Backend\scripts\restore.ps1 `
      -DumpFile D:\GABAY-backups\daily\gabay-db-20261201-0200.dump -TargetDatabase gabay_restore_test -Verify -DropAfterVerify

.EXAMPLE
  # Disaster recovery (stop the API and worker first):
  powershell -ExecutionPolicy Bypass -File Backend\scripts\restore.ps1 `
      -DumpFile D:\GABAY-backups\daily\gabay-db-20261201-0200.dump -TargetDatabase gabay_restored `
      -StorageZip D:\GABAY-backups\daily\gabay-storage-20261201-0200.zip -StorageTarget C:\GABAY\Backend\storage
#>
param(
    [Parameter(Mandatory = $true)][string]$DumpFile,
    [Parameter(Mandatory = $true)][string]$TargetDatabase,
    [string]$StorageZip,
    [string]$StorageTarget,
    [string]$PgBin = "",  # folder with pg_restore.exe; found automatically when empty
    [switch]$IntoLiveDatabase,
    [switch]$Verify,
    [switch]$DropAfterVerify
)

$ErrorActionPreference = "Stop"
$backendDir = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $backendDir ".env"

function Read-DotEnv([string]$path) {
    $values = @{}
    foreach ($line in Get-Content $path) {
        $trimmed = $line.Trim()
        if ($trimmed -eq "" -or $trimmed.StartsWith("#") -or -not $trimmed.Contains("=")) { continue }
        $name, $value = $trimmed.Split("=", 2)
        $values[$name.Trim()] = $value.Trim().Trim('"').Trim("'")
    }
    return $values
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

if (-not (Test-Path $DumpFile)) { throw "Dump file not found: $DumpFile" }
$settings = Read-DotEnv $envFile
if ($settings["DATABASE_URL"] -notmatch '^postgres(?:ql)?(?:\+\w+)?://(?<user>[^:@/]+)(?::(?<pass>[^@]*))?@(?<host>[^:/]+)(?::(?<port>\d+))?/(?<db>[^?]+)') {
    throw "DATABASE_URL in Backend\.env is not a PostgreSQL URL this script understands."
}
$user = [uri]::UnescapeDataString($Matches.user)
$password = if ($Matches.pass) { [uri]::UnescapeDataString($Matches.pass) } else { "" }
$pgHost = $Matches.host
$port = if ($Matches.port) { $Matches.port } else { "5432" }
$liveDb = $Matches.db

if ($TargetDatabase -eq $liveDb -and -not $IntoLiveDatabase) {
    throw "Refusing to restore over the live database '$liveDb'. Restore into a new database instead, or pass -IntoLiveDatabase after stopping the API and worker."
}

# Check the dump against its checksum file, when there is one.
$stamp = ([IO.Path]::GetFileNameWithoutExtension($DumpFile)) -replace '^gabay-db-', ''
$sumFile = Join-Path (Split-Path -Parent $DumpFile) "gabay-$stamp.sha256"
if (Test-Path $sumFile) {
    $expected = (Get-Content $sumFile | Where-Object { $_ -match [regex]::Escape((Split-Path -Leaf $DumpFile)) }) -split '\s+' | Select-Object -First 1
    $actual = (Get-FileHash $DumpFile -Algorithm SHA256).Hash.ToLower()
    if ($expected -and $expected -ne $actual) { throw "Checksum mismatch for $DumpFile. The file may be damaged." }
    Write-Host "  checksum OK"
}

$common = @("--host", $pgHost, "--port", $port, "--username", $user)
$env:PGPASSWORD = $password
try {
    if ($TargetDatabase -ne $liveDb) {
        & (Find-PgTool "createdb") @common $TargetDatabase
        if ($LASTEXITCODE -ne 0) { throw "createdb failed (does '$TargetDatabase' already exist? drop it first)." }
        Write-Host "  created database $TargetDatabase"
    }
    & (Find-PgTool "pg_restore") @common --no-owner --exit-on-error --dbname $TargetDatabase $DumpFile
    if ($LASTEXITCODE -ne 0) { throw "pg_restore failed with exit code $LASTEXITCODE" }
    Write-Host "  restored $DumpFile into $TargetDatabase"

    if ($Verify) {
        $sql = "SELECT 'alembic_version', version_num FROM alembic_version " +
               "UNION ALL SELECT 'users', count(*)::text FROM users " +
               "UNION ALL SELECT 'learners', count(*)::text FROM learners " +
               "UNION ALL SELECT 'ieps', count(*)::text FROM ieps " +
               "UNION ALL SELECT 'audit_logs', count(*)::text FROM audit_logs " +
               "UNION ALL SELECT 'audit trigger', count(*)::text FROM pg_trigger WHERE tgname LIKE 'audit_logs_no_%'"
        Write-Host "  verification (compare with the live database):"
        & (Find-PgTool "psql") @common --dbname $TargetDatabase --no-align --tuples-only --field-separator " = " --command $sql
        if ($LASTEXITCODE -ne 0) { throw "verification query failed" }
        if ($DropAfterVerify -and $TargetDatabase -ne $liveDb) {
            & (Find-PgTool "dropdb") @common $TargetDatabase
            Write-Host "  dropped scratch database $TargetDatabase"
        }
    }
} finally {
    Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
}

if ($StorageZip) {
    if ($StorageTarget) {
        # Local disk: unzip into an empty folder, then point STORAGE_LOCAL_DIR at it.
        if ((Test-Path $StorageTarget) -and (Get-ChildItem $StorageTarget -Recurse -File | Select-Object -First 1)) {
            throw "StorageTarget '$StorageTarget' is not empty. Move it aside first so no documents are overwritten."
        }
        New-Item -ItemType Directory -Force -Path $StorageTarget | Out-Null
        Expand-Archive -Path $StorageZip -DestinationPath $StorageTarget
        Remove-Item (Join-Path $StorageTarget "manifest.csv") -ErrorAction SilentlyContinue
        Write-Host "  documents unzipped to $StorageTarget"
    } else {
        # Any backend (incl. Supabase): upload missing documents through GABAY's storage settings.
        # Backend\.env must point DATABASE_URL at the restored database first.
        $python = Join-Path $backendDir ".venv\Scripts\python.exe"
        if (-not (Test-Path $python)) { $python = "python" }
        Push-Location $backendDir
        try { & $python -m app.scripts.export_documents --restore $StorageZip } finally { Pop-Location }
    }
}
Write-Host "Restore finished."
