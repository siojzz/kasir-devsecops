
$ErrorActionPreference = "Stop"

# ==========================================
# KASIR POSTGRESQL ENCRYPTED BACKUP
# PostgreSQL + 7-Zip AES-256 + Google Drive
# ==========================================

# Konfigurasi
$ContainerName = "kasir-db"

$ProjectRoot = Split-Path -Parent $PSScriptRoot

$BackupDirectory = Join-Path $ProjectRoot "backups"

$CloudDirectory = "C:\KasirBackupCloud"

$StagingDirectory = "C:\KasirBackupStaging"

$SevenZip = "C:\Program Files (x86)\AOMEI Partition Assistant\7z.exe"

$PasswordFile = Join-Path $env:LOCALAPPDATA "KasirBackup\archive-password.dpapi"

$Timestamp = Get-Date -Format "yyyyMMdd-HHmmss"

$ContainerDump = "/tmp/kasir_app_$Timestamp.dump"

$LocalDump = Join-Path $BackupDirectory "kasir_app_$Timestamp.dump"

$StagingArchive = Join-Path $StagingDirectory "kasir_app_$Timestamp.7z"

$CloudArchive = Join-Path $CloudDirectory "kasir_app_$Timestamp.7z"

# Variabel keamanan
$SecurePassword = $null
$PlainPassword = $null
$PasswordPointer = [IntPtr]::Zero

$ExitCode = 0

try {

    Write-Host "=== KASIR BACKUP SYSTEM ===" -ForegroundColor Cyan

    # 1. Periksa executable dan password
    if (!(Test-Path $SevenZip)) {
        throw "Executable 7-Zip tidak ditemukan."
    }

    if (!(Test-Path $PasswordFile)) {
        throw "Password DPAPI belum dibuat."
    }

    # 2. Siapkan folder
    foreach ($Directory in @(
        $BackupDirectory,
        $CloudDirectory,
        $StagingDirectory
    )) {
        New-Item -ItemType Directory -Force -Path $Directory |
            Out-Null
    }

    # 3. Periksa PostgreSQL
    Write-Host "[1/6] Memeriksa PostgreSQL..."

    $ContainerState = docker inspect `
        --format '{{.State.Running}}' `
        $ContainerName 2>$null

    if ($LASTEXITCODE -ne 0 -or $ContainerState.Trim() -ne "true") {
        throw "Container PostgreSQL tidak berjalan."
    }

    # 4. Ambil backup PostgreSQL
    Write-Host "[2/6] Membuat backup PostgreSQL..."

    $DumpCommand = 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f ' + $ContainerDump

    docker exec $ContainerName sh -c $DumpCommand

    if ($LASTEXITCODE -ne 0) {
        throw "pg_dump gagal."
    }

    # 5. Validasi backup
    Write-Host "[3/6] Memvalidasi backup..."

    docker exec $ContainerName pg_restore --list $ContainerDump |
        Out-Null

    if ($LASTEXITCODE -ne 0) {
        throw "Validasi pg_restore gagal."
    }

    # 6. Salin dump ke komputer
    $CopySource = "${ContainerName}:$ContainerDump"

    docker cp $CopySource $LocalDump

    if ($LASTEXITCODE -ne 0) {
        throw "Gagal menyalin backup ke komputer."
    }

    if (!(Test-Path $LocalDump)) {
        throw "File backup lokal tidak ditemukan."
    }

    # 7. Baca password DPAPI
    Write-Host "[4/6] Membaca password enkripsi..."

    $ProtectedPassword = [System.IO.File]::ReadAllText($PasswordFile)

    $SecurePassword = ConvertTo-SecureString $ProtectedPassword

    if ($SecurePassword.Length -lt 20) {
        throw "Password enkripsi tidak memenuhi panjang minimum."
    }

    $PasswordPointer = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR(
        $SecurePassword
    )

    $PlainPassword = [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR(
        $PasswordPointer
    )

    # 8. Enkripsi dengan 7-Zip AES-256
    Write-Host "[5/6] Mengenkripsi backup AES-256..."

    $ArchiveArguments = @(
        "a",
        "-t7z",
        "-mx=5",
        "-mhe=on",
        "-y",
        "-p$PlainPassword",
        $StagingArchive,
        $LocalDump
    )

    & $SevenZip @ArchiveArguments

    if ($LASTEXITCODE -ne 0) {
        throw "Enkripsi 7-Zip gagal."
    }

    # 9. Uji integritas arsip terenkripsi
    Write-Host "Memeriksa integritas arsip..."

    & $SevenZip t "-p$PlainPassword" $StagingArchive

    if ($LASTEXITCODE -ne 0) {
        throw "Pengujian arsip terenkripsi gagal."
    }

    # 10. Pindahkan arsip yang sudah tervalidasi ke folder Google Drive
    Write-Host "[6/6] Menyiapkan upload Google Drive..."

    Move-Item `
        -LiteralPath $StagingArchive `
        -Destination $CloudArchive `
        -Force

    if (!(Test-Path $CloudArchive)) {
        throw "Arsip tidak ditemukan di folder cloud."
    }

    $BackupInfo = Get-Item $LocalDump
    $ArchiveInfo = Get-Item $CloudArchive

    Write-Host ""
    Write-Host "==================================" -ForegroundColor Green
    Write-Host "BACKUP DAN ENKRIPSI BERHASIL!" -ForegroundColor Green
    Write-Host "==================================" -ForegroundColor Green

    Write-Host "Backup lokal : $($BackupInfo.FullName)"
    Write-Host "Ukuran dump  : $($BackupInfo.Length) bytes"

    Write-Host ""

    Write-Host "Arsip terenkripsi : $($ArchiveInfo.FullName)"
    Write-Host "Ukuran arsip      : $($ArchiveInfo.Length) bytes"

    Write-Host ""
    Write-Host "Google Drive akan melakukan sinkronisasi."

}
catch {

    Write-Host ""
    Write-Host "BACKUP GAGAL!" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red

    $ExitCode = 1

}
finally {

    # Hapus file sementara dari container
    if ($ContainerDump) {
        docker exec $ContainerName rm -f $ContainerDump 2>$null |
            Out-Null
    }

    # Bersihkan password dari memori jika memungkinkan
    if ($PasswordPointer -ne [IntPtr]::Zero) {
        [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR(
            $PasswordPointer
        )
    }

    if ($SecurePassword) {
        $SecurePassword.Dispose()
    }

    $PlainPassword = $null

}

exit $ExitCode
