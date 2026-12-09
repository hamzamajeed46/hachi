$ErrorActionPreference = "Stop"

function Stop-ManagedProcessTree {
    param([System.Diagnostics.Process]$Process)

    if ($null -eq $Process) {
        return
    }

    $Process.Refresh()
    if ($Process.HasExited) {
        return
    }

    & taskkill.exe /PID $Process.Id /T /F | Out-Null
    $Process.WaitForExit(5000) | Out-Null
}

$repoRoot = Split-Path -Parent $PSScriptRoot
$ports = @(8787, 5173)
$occupiedPorts = @(
    Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
        Where-Object { $ports -contains $_.LocalPort } |
        Select-Object -ExpandProperty LocalPort -Unique
)

if ($occupiedPorts.Count -gt 0) {
    $portList = $occupiedPorts -join ", "
    throw "A process is already listening on port $portList. Stop it before starting Hachi dev mode."
}

$uvCommand = Get-Command uv -ErrorAction Stop
$npmCommand = Get-Command npm.cmd -ErrorAction Stop
$gatewayTokenPath = Join-Path $HOME ".hachi\gateway-token"
$gatewayProcess = $null
$frontendProcess = $null

try {
    $gatewayProcess = Start-Process `
        -FilePath $uvCommand.Source `
        -ArgumentList @(
            "run",
            "hachi",
            "gateway",
            "--host",
            "127.0.0.1",
            "--port",
            "8787",
            "--runtime"
        ) `
        -WorkingDirectory $repoRoot `
        -PassThru

    $gatewayReady = $false
    $deadline = [DateTime]::UtcNow.AddSeconds(30)

    while (-not $gatewayReady -and [DateTime]::UtcNow -lt $deadline) {
        $gatewayProcess.Refresh()

        if ($gatewayProcess.HasExited) {
            throw "The Hachi gateway exited before it started listening on port 8787."
        }

        $gatewayReady = @(
            Get-NetTCPConnection -State Listen -LocalPort 8787 -ErrorAction SilentlyContinue
        ).Count -gt 0

        if (-not $gatewayReady) {
            Start-Sleep -Milliseconds 500
        }
    }

    if (-not $gatewayReady) {
        throw "The Hachi gateway did not start listening on port 8787 within 30 seconds."
    }

    if (-not (Test-Path -LiteralPath $gatewayTokenPath)) {
        throw "The gateway did not create its token file at $gatewayTokenPath."
    }

    $gatewayToken = (Get-Content -Raw -LiteralPath $gatewayTokenPath).Trim()

    if ([string]::IsNullOrWhiteSpace($gatewayToken)) {
        throw "The gateway token file at $gatewayTokenPath is empty."
    }

    $previousGatewayToken = $env:HACHI_GATEWAY_TOKEN

    try {
        $env:HACHI_GATEWAY_TOKEN = $gatewayToken

        $frontendProcess = Start-Process `
            -FilePath $npmCommand.Source `
            -ArgumentList @("run", "dev", "--prefix", "frontend") `
            -WorkingDirectory $repoRoot `
            -PassThru
    }
    finally {
        $env:HACHI_GATEWAY_TOKEN = $previousGatewayToken
    }

    $frontendReady = $false
    $deadline = [DateTime]::UtcNow.AddSeconds(30)

    while (-not $frontendReady -and [DateTime]::UtcNow -lt $deadline) {
        $frontendProcess.Refresh()

        if ($frontendProcess.HasExited) {
            throw "The Hachi frontend exited before it started listening on port 5173."
        }

        $frontendReady = @(
            Get-NetTCPConnection -State Listen -LocalPort 5173 -ErrorAction SilentlyContinue
        ).Count -gt 0

        if (-not $frontendReady) {
            Start-Sleep -Milliseconds 500
        }
    }

    if (-not $frontendReady) {
        throw "The Hachi frontend did not start listening on port 5173 within 30 seconds."
    }

    Start-Process "http://localhost:5173"
    Write-Host "Started the Hachi gateway (PID $($gatewayProcess.Id)) and frontend (PID $($frontendProcess.Id))."
    Write-Host "Press Ctrl+C in this terminal or either server window to stop both."

    while ($true) {
        $gatewayProcess.Refresh()
        $frontendProcess.Refresh()

        if ($gatewayProcess.HasExited -or $frontendProcess.HasExited) {
            break
        }

        Start-Sleep -Milliseconds 250
    }
}
finally {
    Stop-ManagedProcessTree -Process $frontendProcess
    Stop-ManagedProcessTree -Process $gatewayProcess
}
