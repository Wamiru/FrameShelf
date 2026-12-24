param([string]$OutputDirectory)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if (!$OutputDirectory) { $OutputDirectory = Join-Path $root 'dist' }
New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
$framework = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
$compiler = Join-Path $framework 'csc.exe'
if (!(Test-Path -LiteralPath $compiler)) { throw '.NET Framework 4.x development compiler is required.' }
$references = @(
    (Join-Path $framework 'WPF\PresentationFramework.dll'),
    (Join-Path $framework 'WPF\PresentationCore.dll'),
    (Join-Path $framework 'WPF\WindowsBase.dll'),
    (Join-Path $framework 'System.Xaml.dll'),
    (Join-Path $framework 'System.Web.Extensions.dll'),
    (Join-Path $framework 'System.Net.Http.dll')
)
foreach ($reference in $references) {
    if (!(Test-Path -LiteralPath $reference)) { throw "Missing .NET reference: $reference" }
}
$output = Join-Path $OutputDirectory 'frameshelf-windows-amd64.exe'
$arguments = @('/nologo', '/target:winexe', '/platform:x64', '/optimize+', "/out:$output", "/win32icon:$(Join-Path $root 'assets\frameshelf.ico')")
$arguments += @($references | ForEach-Object { "/reference:$_" })
foreach ($name in @('quiet-orbit.mp4', 'tidal-light.mp4', 'paper-mountains.mp4')) {
    $arguments += "/resource:$(Join-Path $root "media\$name"),FrameShelf.Media.$name"
}
$arguments += Join-Path $root 'native\FrameShelf.cs'
& $compiler @arguments
if ($LASTEXITCODE -ne 0) { throw "Native compilation failed ($LASTEXITCODE)" }
$report = Join-Path $OutputDirectory ('native-test-' + [Guid]::NewGuid().ToString('N') + '.txt')
$test = Start-Process -FilePath $output -ArgumentList @('--self-test', ('"' + $report + '"')) -WindowStyle Hidden -Wait -PassThru
if ($test.ExitCode -ne 0) { throw "Native self-test failed: $(Get-Content -LiteralPath $report -Raw)" }
Write-Host "Built $output"
Write-Host (Get-Content -LiteralPath $report -Raw)
