param([switch]$Dev)
$ErrorActionPreference = 'Stop'
$studioDesktopRoot = Join-Path (Split-Path -Parent $PSScriptRoot) 'desktop'
if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
    throw 'Install Node.js 24 or later, then start the desktop app again.'
}
Push-Location -LiteralPath $studioDesktopRoot
try {
    if (-not (Test-Path -LiteralPath (Join-Path $studioDesktopRoot 'node_modules'))) {
        & npm.cmd ci
        if ($LASTEXITCODE -ne 0) { throw 'The desktop dependencies could not be installed.' }
    }
    if ($Dev) { & npm.cmd run dev } else { & npm.cmd start }
    if ($LASTEXITCODE -ne 0) { throw 'The desktop app could not start. Check the output above.' }
} finally {
    Pop-Location
}
