$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$dist = Join-Path $root 'dist'
New-Item -ItemType Directory -Path $dist -Force | Out-Null
$files = @(
    '.gitignore', '.nojekyll', 'AGENTS.md', 'LICENSE', 'README.md', 'package.json', 'pnpm-lock.yaml', 'eslint.config.mjs',
    'index.html', 'style.css', 'app.mjs', 'library.mjs', 'discovery.mjs', 'media-store.mjs', 'server.mjs',
    'sw.js', 'manifest.webmanifest', 'go.mod', 'desktop.go', 'desktop_test.go', 'launch_windows.go', 'launch_other.go',
    'native/FrameShelf.cs', 'tools/build-native-windows.ps1',
    'assets/icon.svg', 'assets/icon-maskable.svg', 'assets/brand-mark.svg', 'assets/logo.svg', 'assets/logo-light.svg',
    'assets/logo.png', 'assets/logo-light.png', 'assets/frameshelf.ico', 'assets/frameshelf.icns',
    'assets/icon-16.png', 'assets/icon-32.png', 'assets/icon-48.png', 'assets/icon-64.png', 'assets/icon-128.png',
    'assets/icon-180.png', 'assets/icon-192.png', 'assets/icon-256.png', 'assets/icon-512.png', 'assets/icon-1024.png',
    'assets/icon-maskable-512.png', 'frameshelf_windows_amd64.syso', 'assets/orbit.svg',
    'assets/tide.svg', 'assets/mountains.svg', 'media/quiet-orbit.mp4', 'media/tidal-light.mp4',
    'media/paper-mountains.mp4', 'tests/library.test.mjs', 'tests/ui.test.mjs',
    'tests/branding.test.mjs', 'tests/discovery.test.mjs', 'tools/make-assets.mjs', 'tools/make-brand-icons.mjs', 'tools/build-windows-icon.ps1',
    'tools/install-linux.sh', 'packaging/linux/frameshelf.desktop', 'tools/build-desktop.ps1', 'tools/package-source.ps1',
    'android/build.ps1', 'android/AndroidManifest.xml', 'android/res/drawable/icon.xml',
    'android/res/drawable/banner.xml', 'android/res/drawable/icon_foreground.xml', 'android/res/drawable-v26/icon.xml',
    'android/res/drawable-mdpi/banner.png', 'android/res/drawable-hdpi/banner.png', 'android/res/drawable-xhdpi/banner.png',
    'android/res/drawable-xxhdpi/banner.png', 'android/res/drawable-xxxhdpi/banner.png',
    'android/res/values/colors.xml', 'android/src/app/frameshelf/player/MainActivity.java',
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
