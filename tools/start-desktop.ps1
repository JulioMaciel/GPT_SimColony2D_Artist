param([switch]$Dev, [switch]$Rebuild)
$ErrorActionPreference = 'Stop'
$studioRepositoryRoot = Split-Path -Parent $PSScriptRoot
$studioDesktopRoot = Join-Path $studioRepositoryRoot 'desktop'
if (-not $Dev -and -not $Rebuild) {
    $studioExecutable = Join-Path $studioRepositoryRoot 'build\win-unpacked\Stronghold Art Studio Next.exe'
    if (-not (Test-Path -LiteralPath $studioExecutable)) {
        throw 'Run Rebuild Studio.cmd first to create the app.'
    }
    $env:STUDIO_REPO_ROOT = $studioRepositoryRoot
    $env:ELECTRON_RUN_AS_NODE = $null
    Start-Process -FilePath $studioExecutable -WorkingDirectory $studioRepositoryRoot
    return
}
if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
    throw 'Install Node.js 24 or later, then start the desktop app again.'
}
Push-Location -LiteralPath $studioDesktopRoot
try {
    if (-not (Test-Path -LiteralPath (Join-Path $studioDesktopRoot 'node_modules'))) {
        & npm.cmd ci
        if ($LASTEXITCODE -ne 0) { throw 'The desktop dependencies could not be installed.' }
    }
    if ($Dev) { & npm.cmd run dev } else { & npm.cmd run package }
    if ($LASTEXITCODE -ne 0) { throw 'The desktop app could not be rebuilt or started. Check the output above.' }
} finally {
    Pop-Location
}
