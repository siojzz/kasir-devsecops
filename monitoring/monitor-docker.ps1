
# ============================================================
# KASIR DEVSECOPS - DOCKER METRICS EXPORTER
# Mengirim metrik Docker ke Prometheus Pushgateway
# Interval pengiriman: 15 detik
# ============================================================

$ErrorActionPreference = "Stop"

# Pushgateway hanya dibuka untuk localhost
$PushgatewayUrl = "http://127.0.0.1:9091/metrics/job/kasir_docker_monitor/instance/windows-host"

# Container aplikasi yang dipantau
$ContainerNames = @(
    "kasir-frontend",
    "kasir-backend",
    "kasir-db"
)

# Penyimpanan restart count sebelumnya di luar folder project
$StateDirectory = Join-Path $env:LOCALAPPDATA "KasirDevSecOps"
$StateFile = Join-Path $StateDirectory "docker-container-state.json"
$TempStateFile = Join-Path $StateDirectory "docker-container-state.tmp"

# Buat folder state apabila belum ada
if (!(Test-Path $StateDirectory)) {
    New-Item -ItemType Directory -Path $StateDirectory -Force | Out-Null
}

# Pastikan Docker Engine bisa diakses
try {
    $null = & docker info --format "{{.ServerVersion}}" 2>$null

    if ($LASTEXITCODE -ne 0) {
        throw "Docker Engine tidak dapat diakses."
    }
}
catch {
    Write-Host "Docker belum siap: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# ------------------------------------------------------------
# Helper: konversi angka menggunakan format invariant
# ------------------------------------------------------------
function ConvertTo-InvariantDouble {
    param(
        [string]$Value
    )

    if ([string]::IsNullOrWhiteSpace($Value)) {
        return 0.0
    }

    $normalized = $Value.Trim().Replace(",", ".")
    $normalized = $normalized -replace "[^0-9eE+\-.]", ""

    $result = 0.0

    [void][double]::TryParse(
        $normalized,
        [Globalization.NumberStyles]::Float,
        [Globalization.CultureInfo]::InvariantCulture,
        [ref]$result
    )

    return $result
}

# ------------------------------------------------------------
# Helper: format angka untuk Prometheus
# ------------------------------------------------------------
function Format-PrometheusNumber {
    param(
        [double]$Value
    )

    return $Value.ToString(
        "0.########",
        [Globalization.CultureInfo]::InvariantCulture
    )
}

# ------------------------------------------------------------
# Helper: ubah penggunaan memori Docker menjadi bytes
# Contoh input: 22.22MiB / 7.7GiB
# ------------------------------------------------------------
function ConvertTo-Bytes {
    param(
        [string]$MemoryText
    )

    if ([string]::IsNullOrWhiteSpace($MemoryText)) {
        return [long]0
    }

    if ($MemoryText -match "^\s*([\d.,]+)\s*([A-Za-z]+)\s*/") {
        $number = ConvertTo-InvariantDouble $Matches[1]
        $unit = $Matches[2].ToLowerInvariant()

        $multiplier = switch ($unit) {
            "b"   { 1 }
            "kb"  { 1000 }
            "kib" { 1024 }
            "mb"  { 1000000 }
            "mib" { 1048576 }
            "gb"  { 1000000000 }
            "gib" { 1073741824 }
            "tb"  { 1000000000000 }
            "tib" { 1099511627776 }
            default { 1 }
        }

        return [long][math]::Round($number * $multiplier)
    }

    return [long]0
}

# ------------------------------------------------------------
# Helper: baca state restart count sebelumnya
# ------------------------------------------------------------
function Get-PreviousState {
    $result = @{}

    if (Test-Path $StateFile) {
        try {
            $json = Get-Content -LiteralPath $StateFile -Raw |
                ConvertFrom-Json

            foreach ($property in $json.PSObject.Properties) {
                $result[$property.Name] = [int]$property.Value
            }
        }
        catch {
            Write-Warning "State sebelumnya tidak dapat dibaca. Menggunakan baseline baru."
        }
    }

    return $result
}

# ------------------------------------------------------------
# Mulai monitoring
# ------------------------------------------------------------
Write-Host ""
Write-Host "============================================" -ForegroundColor Cyan
Write-Host " KASIR DEVSECOPS DOCKER MONITOR" -ForegroundColor Cyan
Write-Host "============================================" -ForegroundColor Cyan
Write-Host "Pushgateway : $PushgatewayUrl"
Write-Host "Interval    : 15 detik"
Write-Host "Container   : $($ContainerNames -join ', ')"
Write-Host ""
Write-Host "Tekan CTRL+C untuk menghentikan monitoring." -ForegroundColor Yellow

while ($true) {
    try {
        # Baca restart count dari siklus sebelumnya
        $previousState = Get-PreviousState
        $currentState = @{}

        # Tempat menyimpan payload Prometheus
        $lines = New-Object "System.Collections.Generic.List[string]"

        $lines.Add("# HELP kasir_container_up Whether the container is running.")
        $lines.Add("# TYPE kasir_container_up gauge")

        $lines.Add("# HELP kasir_container_healthy Whether the container is healthy.")
        $lines.Add("# TYPE kasir_container_healthy gauge")

        $lines.Add("# HELP kasir_container_cpu_percent Container CPU usage percentage.")
        $lines.Add("# TYPE kasir_container_cpu_percent gauge")

        $lines.Add("# HELP kasir_container_memory_usage_bytes Container memory usage in bytes.")
        $lines.Add("# TYPE kasir_container_memory_usage_bytes gauge")

        $lines.Add("# HELP kasir_container_oom_killed Whether Docker reports the container was OOM killed.")
        $lines.Add("# TYPE kasir_container_oom_killed gauge")

        $lines.Add("# HELP kasir_container_restart_increased Whether restart count increased since the previous successful push.")
        $lines.Add("# TYPE kasir_container_restart_increased gauge")

        $lines.Add("# HELP kasir_monitor_last_success_timestamp_seconds Timestamp of the latest successful monitoring push.")
        $lines.Add("# TYPE kasir_monitor_last_success_timestamp_seconds gauge")

        foreach ($name in $ContainerNames) {
            $label = $name

            $running = 0
            $healthy = 0
            $cpuPercent = 0.0
            $memoryBytes = [long]0
            $oomKilled = 0
            $restartCount = 0
            $restartIncreased = 0

            # Ambil informasi container
            $inspectOutput = & docker inspect $name 2>$null
            $inspectExitCode = $LASTEXITCODE

            if ($inspectExitCode -eq 0 -and $inspectOutput) {
                $inspection = ($inspectOutput -join "`n") | ConvertFrom-Json

                if ($inspection -is [array]) {
                    $inspection = $inspection[0]
                }

                $containerState = $inspection.State
                $containerStatus = [string]$containerState.Status

                $restartCount = [int]$inspection.RestartCount

                if ($containerStatus -eq "running") {
                    $running = 1

                    # Container tanpa healthcheck dianggap sehat selama running.
                    $healthStatus = "none"

                    if (
                        $null -ne $containerState.Health -and
                        $null -ne $containerState.Health.Status
                    ) {
                        $healthStatus = [string]$containerState.Health.Status
                    }

                    if ($healthStatus -ne "unhealthy") {
                        $healthy = 1
                    }

                    # Ambil CPU dan memori hanya ketika container berjalan
                    $statsOutput = & docker stats `
                        --no-stream `
                        --format "{{.CPUPerc}}|{{.MemUsage}}" `
                        $name 2>$null

                    if ($LASTEXITCODE -eq 0 -and $statsOutput) {
                        $statsText = ($statsOutput | Select-Object -First 1).Trim()
                        $statsParts = $statsText -split "\|", 2

                        if ($statsParts.Count -eq 2) {
                            $cpuPercent = ConvertTo-InvariantDouble (
                                $statsParts[0] -replace "%", ""
                            )

                            $memoryBytes = ConvertTo-Bytes $statsParts[1]
                        }
                    }
                }

                if ($containerState.OOMKilled -eq $true) {
                    $oomKilled = 1
                }
            }
            else {
                Write-Warning "Container $name tidak ditemukan."
            }

            # Deteksi kenaikan restart count.
            # Siklus pertama menjadi baseline, bukan langsung dianggap restart.
            if ($previousState.ContainsKey($name)) {
                if ($restartCount -gt [int]$previousState[$name]) {
                    $restartIncreased = 1
                }
            }

            $currentState[$name] = $restartCount

            # Tambahkan sampel Prometheus
            $lines.Add("kasir_container_up{container=`"$label`"} $running")
            $lines.Add("kasir_container_healthy{container=`"$label`"} $healthy")
            $lines.Add("kasir_container_cpu_percent{container=`"$label`"} $(Format-PrometheusNumber $cpuPercent)")
            $lines.Add("kasir_container_memory_usage_bytes{container=`"$label`"} $memoryBytes")
            $lines.Add("kasir_container_oom_killed{container=`"$label`"} $oomKilled")
            $lines.Add("kasir_container_restart_increased{container=`"$label`"} $restartIncreased")

            Write-Host (
                "{0} | UP={1} HEALTHY={2} CPU={3}% MEM={4} bytes RESTART={5} OOM={6}" -f
                $name,
                $running,
                $healthy,
                (Format-PrometheusNumber $cpuPercent),
                $memoryBytes,
                $restartCount,
                $oomKilled
            )
        }

        # Timestamp dibuat tepat sebelum push.
        $timestamp = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()

        $lines.Add(
            "kasir_monitor_last_success_timestamp_seconds $timestamp"
        )

        $payload = ($lines -join "`n") + "`n"

        # PUT mengganti seluruh metrik pada grouping key ini.
        $response = Invoke-WebRequest `
            -Uri $PushgatewayUrl `
            -Method Put `
            -Body $payload `
            -ContentType "text/plain; version=0.0.4; charset=utf-8" `
            -TimeoutSec 10 `
            -UseBasicParsing

        if ($response.StatusCode -ge 200 -and $response.StatusCode -lt 300) {
            # Simpan restart count hanya setelah push berhasil.
            $currentState |
                ConvertTo-Json -Depth 5 |
                Set-Content -LiteralPath $TempStateFile -Encoding UTF8

            Move-Item `
                -LiteralPath $TempStateFile `
                -Destination $StateFile `
                -Force

            Write-Host (
                "[{0}] PUSH BERHASIL - HTTP {1}" -f
                (Get-Date -Format "yyyy-MM-dd HH:mm:ss"),
                $response.StatusCode
            ) -ForegroundColor Green
        }
        else {
            Write-Warning "Pushgateway mengembalikan HTTP $($response.StatusCode)."
        }
    }
    catch {
        Write-Host (
            "[{0}] MONITORING ERROR: {1}" -f
            (Get-Date -Format "yyyy-MM-dd HH:mm:ss"),
            $_.Exception.Message
        ) -ForegroundColor Red
    }

    Start-Sleep -Seconds 15
}
