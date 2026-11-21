
$ErrorActionPreference = "Stop"

# Lokasi project dan script backup
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$BackupScript = Join-Path $PSScriptRoot "backup-postgres.ps1"

# Log disimpan di luar repository
$LogDirectory = Join-Path $env:LOCALAPPDATA "KasirBackup\logs"

New-Item -ItemType Directory -Force -Path $LogDirectory |
    Out-Null

$Timestamp = Get-Date -Format "yyyyMMdd-HHmmss"

$StdOut = Join-Path $LogDirectory "backup-$Timestamp-out.log"
$StdErr = Join-Path $LogDirectory "backup-$Timestamp-error.log"

$PowerShellExe = Join-Path $PSHOME "powershell.exe"

try {
    if (!(Test-Path $BackupScript)) {
        throw "Script backup tidak ditemukan."
    }

    # Jalankan script backup sebagai proses terpisah
    $Arguments = '-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "' +
        $BackupScript + '"'

    $Process = Start-Process `
        -FilePath $PowerShellExe `
        -ArgumentList $Arguments `
        -WorkingDirectory $ProjectRoot `
        -WindowStyle Hidden `
        -RedirectStandardOutput $StdOut `
        -RedirectStandardError $StdErr `
        -Wait `
        -PassThru

    $ExitCode = $Process.ExitCode

    Add-Content $StdOut "Task exit code: $ExitCode"

    exit $ExitCode
}
catch {
    $_.Exception.Message |
        Out-File $StdErr -Append

    exit 1
}
