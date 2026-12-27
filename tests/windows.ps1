param([Parameter(Mandatory)][string]$Build)
# Run in Windows PowerShell 5.1. Only a new temporary test directory is written.
$ErrorActionPreference = 'Stop'
$exe = (Resolve-Path -LiteralPath (Join-Path $Build 'BrainMap-Setup-1.0.0.exe')).Path
$zip = (Resolve-Path -LiteralPath (Join-Path $Build 'BrainMap-Portable-1.0.0.zip')).Path
$root = Join-Path ([IO.Path]::GetTempPath()) ('BrainMap-test-' + [guid]::NewGuid().ToString('N'))
$homeDir = Join-Path $root 'Test Install'
$vault = Join-Path $root 'Fictional Wiki'
$desktop = Join-Path $root 'Desktop'
$portable = Join-Path $root 'Extracted ZIP'
$icons = Join-Path $root 'Icons'
New-Item -ItemType Directory -Path $vault,$desktop | Out-Null
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::ExtractToDirectory($zip, $portable)
$assembly = [Reflection.Assembly]::LoadFrom($exe)
function Assert-MapTest($result, $message) { if (-not $result) { throw $message } }
function Test-RejectedFolder($path) {
    $rejected = $false
    try { [Library]::new($path) | Out-Null } catch { $rejected = $true }
    Assert-MapTest $rejected 'Expected an error for this selection.'
}
Test-RejectedFolder $vault
Test-RejectedFolder (Join-Path $root 'Moved')
$sample = [Library]::new('')
$page = [Installation]::Install($homeDir,$exe,$sample)
Assert-MapTest (Test-Path -LiteralPath $page) 'Missing index.html'
Assert-MapTest ((Get-Content -LiteralPath (Join-Path $homeDir 'source.js') -Raw).Trim() -eq 'window.brainSource = null;') 'Expected clean sample data'
$resources = $assembly.GetManifestResourceNames()
Assert-MapTest ($resources.Count -eq 19) 'Unexpected embedded file count'
foreach ($entry in $resources) {
    $name = $entry.Substring(4)
    $source = Join-Path $portable $name
    $sink = Join-Path $homeDir $name
    $hash = [Security.Cryptography.SHA256]::Create()
    $stream = $assembly.GetManifestResourceStream($entry)
    try { $packaged = [BitConverter]::ToString($hash.ComputeHash($stream)).Replace('-','') }
    finally { $stream.Dispose(); $hash.Dispose() }
    Assert-MapTest ($packaged -eq (Get-FileHash -LiteralPath $source).Hash) "ZIP content differs for $name"
    if ($name -ne 'source.js') {
        Assert-MapTest ($packaged -eq (Get-FileHash -LiteralPath $sink).Hash) "Installed content differs for $name"
    }
}
$dir = New-Item -ItemType Directory -Path (Join-Path $vault 'projects')
$doc = Join-Path $dir.FullName 'Sprouts.md'
$unrelated = Join-Path $vault 'other.txt'
Set-Content -LiteralPath $doc -Value "# Sprouts`n[[Details]]`n</script><b>text</b>" -Encoding UTF8
Set-Content -LiteralPath (Join-Path $vault 'Details.markdown') -Value '# Details' -Encoding UTF8
Set-Content -LiteralPath $unrelated -Value 'Excluded example'
$hashBefore = (Get-FileHash -LiteralPath $doc).Hash
$real = [Library]::new($vault)
Assert-MapTest ($real.Count -eq 2 -and $real.Script -notmatch 'Excluded example|</script>|[A-Z]:\\') 'Unexpected snapshot contents'
$installedExe = Join-Path $homeDir 'BRAIN Map.exe'
[Installation]::Install($homeDir, $installedExe, $real) | Out-Null
$saved = Join-Path $homeDir 'folder.txt'
Assert-MapTest (([IO.File]::ReadAllText($saved)) -eq $vault) 'Folder not remembered'
Assert-MapTest ((Get-FileHash -LiteralPath $doc).Hash -eq $hashBefore) 'A note changed'
$link = [Installation]::Shortcut($homeDir, $desktop)
$check = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
Assert-MapTest ($check.TargetPath -eq $installedExe) 'Wrong refresh shortcut'
$script = Join-Path $portable 'Create Desktop Shortcut.ps1'
$one = & $script -Desktop $desktop -IconDirectory $icons
$two = & $script -Desktop $desktop -IconDirectory $icons
Assert-MapTest ($one -ne $two -and @(Get-ChildItem -LiteralPath $icons -File).Count -eq 2) 'Shortcut names must be unique'
Assert-MapTest ((Get-Content -Raw -LiteralPath $one) -match 'URL=file:///.*index.html') 'Bad URL'
Add-Content -LiteralPath $doc -Value 'New content'
$refresh = [Library]::new([IO.File]::ReadAllText($saved))
Assert-MapTest ($refresh.Script -match 'New content') 'Changed document not found'
[Installation]::Install($homeDir, $exe, $refresh) | Out-Null
[Installation]::Install($homeDir, $installedExe, $sample) | Out-Null
Assert-MapTest (([IO.File]::ReadAllText($saved)) -eq '') 'Folder not cleared'
Assert-MapTest ((Get-Content (Join-Path $homeDir 'source.js') -Raw) -notmatch 'Sprouts') 'Snapshot not cleared'
Assert-MapTest ((Get-Content -LiteralPath $doc -Raw) -match 'New content') 'Source file lost'
Write-Output 'PASS  First install, resources, sample, missing/empty paths, two notes, shortcuts, update, refresh and reset.'
Write-Output $root
