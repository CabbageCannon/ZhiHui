param([switch]$Install)
# Keep this script ASCII-only for Windows PowerShell 5.1 compatibility.
$ErrorActionPreference = 'Stop'
$taskRoot = Split-Path -Parent $PSScriptRoot
$taskPython = Join-Path $taskRoot '.venv/Scripts/python.exe'

function Assert-TaskExit {
    if ($LASTEXITCODE -ne 0) { throw 'Command failed. Check the error output above.' }
}

Push-Location $taskRoot
try {
    if (-not (Test-Path -LiteralPath $taskPython)) {
        python -m venv .venv
        Assert-TaskExit
        $Install = $true
    }
    if ($Install) {
        & $taskPython -m pip install -r backend/requirements-lock.txt
        Assert-TaskExit
    }
    Push-Location (Join-Path $taskRoot 'frontend')
    try {
        if ($Install -or -not (Test-Path -LiteralPath 'node_modules')) {
            npm ci
            Assert-TaskExit
        }
        npm run build
        Assert-TaskExit
    } finally { Pop-Location }
    Push-Location (Join-Path $taskRoot 'backend')
    try {
        & $taskPython -m app.seed
        Assert-TaskExit
        Write-Host 'Open http://127.0.0.1:8000 in your browser. Press Ctrl+C to stop.'
        & $taskPython -m uvicorn app.main:app --host 127.0.0.1 --port 8000
    } finally { Pop-Location }
} finally { Pop-Location }
