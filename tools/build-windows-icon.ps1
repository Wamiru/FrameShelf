$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Push-Location $root
try {
    & go run github.com/akavel/rsrc@v0.10.2 -arch amd64 -ico assets/frameshelf.ico -o frameshelf_windows_amd64.syso
    if ($LASTEXITCODE -ne 0) { throw 'Windows icon resource generation failed.' }
} finally { Pop-Location }
