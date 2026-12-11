$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$NetBeansJdk = "C:\Program Files\Apache NetBeans\jdk"
if ((-not $env:JAVA_HOME) -and (Test-Path "$NetBeansJdk\bin\java.exe")) {
    $env:JAVA_HOME = $NetBeansJdk
}

$JarPath = Join-Path $Root "cachex-algorithms\target\cachex.jar"
if (-not (Test-Path $JarPath)) {
    Write-Host "Building cachex.jar..."
    Push-Location (Join-Path $Root "cachex-algorithms")
    mvn package -DskipTests
    Pop-Location
}

Write-Host "Starting CacheX FastAPI backend on http://localhost:8000 ..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "`$env:JAVA_HOME='$env:JAVA_HOME'; Set-Location '$Root\cachex-backend'; python -m uvicorn app.main:app --reload --port 8000"

Write-Host "Starting CacheX Vite frontend on http://localhost:5173 ..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$Root\cachex-frontend'; npm run dev"
