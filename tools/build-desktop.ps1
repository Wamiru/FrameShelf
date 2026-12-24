$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$dist = Join-Path $root 'dist'
New-Item -ItemType Directory -Path $dist -Force | Out-Null
$oldOs = $env:GOOS; $oldArch = $env:GOARCH; $oldToolchain = $env:GOTOOLCHAIN
Push-Location $root
try {
    $env:GOTOOLCHAIN = 'local'; $env:GOARCH = 'amd64'
    & (Join-Path $PSScriptRoot 'build-native-windows.ps1') -OutputDirectory $dist
    foreach ($target in @('linux')) {
        $env:GOOS = $target
        $suffix = if ($target -eq 'windows') { '.exe' } else { '' }
        $output = Join-Path $dist "frameshelf-$target-amd64$suffix"
        & go build -trimpath -ldflags '-s -w' -o $output .
        if ($LASTEXITCODE -ne 0) { throw "Build failed for $target" }
        Write-Host "Built $output"
    }
} finally {
    Pop-Location
    $env:GOOS = $oldOs; $env:GOARCH = $oldArch; $env:GOTOOLCHAIN = $oldToolchain
}
