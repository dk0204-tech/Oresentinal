# Start the OreSentinel API and interface for local review.
# Run from the project root:  powershell -ExecutionPolicy Bypass -File scripts/start-dev.ps1

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$python = Join-Path $root ".venv\Scripts\python.exe"

if (-not (Test-Path $python)) {
    Write-Host "No virtual environment found at .venv. Create it and install backend/requirements.txt first." -ForegroundColor Yellow
    exit 1
}

if (-not (Test-Path (Join-Path $root "frontend\node_modules"))) {
    Write-Host "Frontend dependencies are not installed. Run: cd frontend; bun install" -ForegroundColor Yellow
    exit 1
}

Write-Host "Starting API on http://127.0.0.1:8000 ..." -ForegroundColor Cyan
Start-Process -FilePath $python `
    -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000" `
    -WorkingDirectory $root `
    -Environment @{ PYTHONPATH = (Join-Path $root "backend") }

Start-Sleep -Seconds 2

Write-Host "Starting interface on http://127.0.0.1:5173 ..." -ForegroundColor Cyan
Start-Process -FilePath "cmd.exe" -ArgumentList "/c", "bun run dev" -WorkingDirectory (Join-Path $root "frontend")

Write-Host ""
Write-Host "Open http://127.0.0.1:5173 and sign in with analyst@oresentinel.local / Sentinel#2026" -ForegroundColor Green
Write-Host "The API is also serving the production build at http://127.0.0.1:8000 after 'cd frontend; bun run build'."
