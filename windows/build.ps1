param([string]$Output = (Join-Path $PSScriptRoot '..\dist'))
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe'
if (-not (Test-Path -LiteralPath $csc)) { throw 'The .NET Framework C# compiler is required.' }
New-Item -ItemType Directory -Force -Path $Output | Out-Null
$Output = (Resolve-Path -LiteralPath $Output).Path
$version = '1.0.0'
$exe = Join-Path $Output "BrainMap-Setup-$version.exe"
$zip = Join-Path $Output "BrainMap-Portable-$version.zip"
if ((Test-Path -LiteralPath $exe) -or (Test-Path -LiteralPath $zip)) { throw 'Choose a fresh output directory.' }

$web = @(
    'index.html','styles.css','app.js','library.js','sample.js','source.js','manifest.webmanifest',
    'assets/apple-touch-icon.png','assets/brain-map-icon.svg','assets/favicon.ico','assets/shortcut-icon.ico',
    'assets/favicon-16.png','assets/favicon-32.png','assets/brain-map-icon-192.png','assets/brain-map-icon-512.png'
)
$extras = @('Create Desktop Shortcut.ps1','Create Desktop Shortcut.cmd','LICENSE','START HERE.txt')
if (((Get-Content -Raw -LiteralPath (Join-Path $root 'docs\source.js')) -replace "`r","").Trim() -ne
    "// Only the installed copy replaces this placeholder with a local snapshot.`nwindow.brainSource = null;") {
    throw 'Expected the empty source.js placeholder. Never package local notes.'
}
$files = [ordered]@{}
foreach ($name in $web) { $files[$name] = Join-Path $root ('docs\' + $name) }
foreach ($name in $extras) { $files[$name] = Join-Path $root $name }
$resources = foreach ($name in $files.Keys) { '/resource:' + $files[$name] + ',map/' + $name }

& $csc /nologo /target:winexe /platform:anycpu /optimize+ /debug- /warnaserror+ /codepage:65001 `
    /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.Web.Extensions.dll `
    /reference:Microsoft.CSharp.dll "/win32icon:$root\docs\assets\favicon.ico" "/out:$exe" $resources `
    "$PSScriptRoot\Library.cs" "$PSScriptRoot\Setup.cs"
if ($LASTEXITCODE) { throw "Compilation failed ($LASTEXITCODE)" }

Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::Open($zip, 'Create')
try {
    foreach ($name in $files.Keys) {
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $files[$name], $name) | Out-Null
    }
} finally { $archive.Dispose() }
$lines = foreach ($file in $exe,$zip) {
    (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant() + '  ' + [IO.Path]::GetFileName($file)
}
Set-Content -LiteralPath (Join-Path $Output 'SHA256SUMS.txt') -Value $lines -Encoding ASCII
$lines
