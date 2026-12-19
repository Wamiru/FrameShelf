$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$dist = Join-Path $root 'dist'
New-Item -ItemType Directory -Path $dist -Force | Out-Null
$files = @(
    '.gitignore', '.nojekyll', 'AGENTS.md', 'LICENSE', 'README.md', 'package.json', 'pnpm-lock.yaml', 'eslint.config.mjs',
    'index.html', 'style.css', 'app.mjs', 'library.mjs', 'media-store.mjs', 'server.mjs',
    'sw.js', 'manifest.webmanifest', 'go.mod', 'desktop.go', 'desktop_test.go',
    'assets/icon.svg', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/orbit.svg',
    'assets/tide.svg', 'assets/mountains.svg', 'media/quiet-orbit.mp4', 'media/tidal-light.mp4',
    'media/paper-mountains.mp4', 'tests/library.test.mjs', 'tests/ui.test.mjs',
    'tools/make-assets.mjs', 'tools/build-desktop.ps1', 'tools/package-source.ps1',
    'android/build.ps1', 'android/AndroidManifest.xml', 'android/res/drawable/icon.xml',
    'android/res/drawable/banner.xml', 'android/src/app/frameshelf/player/MainActivity.java',
    '.github/workflows/verify.yml', '.github/workflows/build.yml'
)
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$output = Join-Path $dist ('frameshelf-source-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff') + '.zip')
$stream = [System.IO.File]::Open($output, [System.IO.FileMode]::CreateNew)
try {
    $archive = [System.IO.Compression.ZipArchive]::new($stream, [System.IO.Compression.ZipArchiveMode]::Create, $false)
    try {
        foreach ($file in $files) {
            $path = Join-Path $root $file
            if (!(Test-Path -LiteralPath $path -PathType Leaf)) { throw "Missing source file: $file" }
            [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $path, $file, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
        }
    } finally { $archive.Dispose() }
} finally { $stream.Dispose() }
Write-Host "Source archive: $output"
