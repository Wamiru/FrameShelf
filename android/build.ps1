param([string]$SdkRoot = (Join-Path $env:USERPROFILE 'android-sdk'))
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$jar = Join-Path $SdkRoot 'platforms\android-30\android.jar'
$tools = Get-ChildItem (Join-Path $SdkRoot 'build-tools') -Directory | Sort-Object { [version]($_.Name -replace '-.*$', '') } | Select-Object -Last 1
if (!(Test-Path -LiteralPath $jar) -or !$tools) { throw 'Android SDK platform 30 and build-tools are required.' }
$dist = Join-Path $root 'dist'
$out = Join-Path $dist ('android-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
New-Item -ItemType Directory -Path $out, "$out\classes", "$out\dex" -Force | Out-Null
function Invoke-CheckedTool([string]$Command, [string[]]$Arguments) {
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Tool failed: $Command ($LASTEXITCODE)" }
}
$aapt = Join-Path $tools.FullName 'aapt2.exe'
Invoke-CheckedTool $aapt @('compile', '--dir', (Join-Path $PSScriptRoot 'res'), '-o', "$out\res.zip")
Invoke-CheckedTool $aapt @('link', '-o', "$out\base.apk", '-I', $jar, '--manifest', (Join-Path $PSScriptRoot 'AndroidManifest.xml'), '--min-sdk-version', '24', '--target-sdk-version', '30', '--version-code', '1', '--version-name', '1.0.0', "$out\res.zip")
Invoke-CheckedTool 'javac' @('-encoding', 'UTF-8', '-source', '8', '-target', '8', '-classpath', $jar, '-d', "$out\classes", (Join-Path $PSScriptRoot 'src\app\frameshelf\player\MainActivity.java'))
$classFiles = @(Get-ChildItem "$out\classes" -Recurse -Filter '*.class' | ForEach-Object { $_.FullName })
Invoke-CheckedTool (Join-Path $tools.FullName 'd8.bat') (@('--lib', $jar, '--output', "$out\dex") + $classFiles)
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$archive = [System.IO.Compression.ZipFile]::Open("$out\base.apk", [System.IO.Compression.ZipArchiveMode]::Update)
try {
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, "$out\dex\classes.dex", 'classes.dex') | Out-Null
    $files = @('index.html', 'app.mjs', 'library.mjs', 'discovery.mjs', 'media-store.mjs', 'style.css', 'manifest.webmanifest', 'sw.js')
    foreach ($folder in @('assets', 'media')) {
        $files += @(Get-ChildItem -LiteralPath (Join-Path $root $folder) -File | ForEach-Object { "$folder/$($_.Name)" })
    }
    foreach ($file in $files) {
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, (Join-Path $root $file), "assets/$file") | Out-Null
    }
} finally { $archive.Dispose() }
Invoke-CheckedTool (Join-Path $tools.FullName 'zipalign.exe') @('-f', '4', "$out\base.apk", "$out\aligned.apk")
$key = Join-Path $dist 'debug.keystore'
if (!(Test-Path -LiteralPath $key)) {
    Invoke-CheckedTool 'keytool' @('-genkeypair', '-keystore', $key, '-storetype', 'JKS', '-storepass', 'android', '-keypass', 'android', '-alias', 'frameshelf-debug', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000', '-dname', 'CN=FrameShelf Debug,O=FrameShelf,C=US')
}
$signer = Join-Path $tools.FullName 'apksigner.bat'
Invoke-CheckedTool $signer @('sign', '--ks', $key, '--ks-key-alias', 'frameshelf-debug', '--ks-pass', 'pass:android', '--key-pass', 'pass:android', '--out', "$out\frameshelf-debug.apk", "$out\aligned.apk")
Invoke-CheckedTool $signer @('verify', '--verbose', "$out\frameshelf-debug.apk")
Write-Host "Debug APK: $out\frameshelf-debug.apk"
