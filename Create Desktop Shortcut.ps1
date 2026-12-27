param(
    [switch]$Demo,
    [string]$Desktop = [Environment]::GetFolderPath('DesktopDirectory'),
    [string]$IconDirectory = (Join-Path $env:LOCALAPPDATA 'BrainMapShortcutIcons')
)
$ErrorActionPreference = 'Stop'
$site = $PSScriptRoot
if (Test-Path -LiteralPath (Join-Path $site 'docs\index.html')) { $site = Join-Path $site 'docs' }
$page = (Resolve-Path -LiteralPath (Join-Path $site 'index.html')).Path
$url = ([Uri]$page).AbsoluteUri
$name = 'BRAIN Map'
if ($Demo) {
    $url = 'https://daneweintraub.github.io/brain-map-for-open-brain/'
    $name = 'BRAIN Map Demo'
}
$version = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0,6)
New-Item -ItemType Directory -Path $IconDirectory -Force | Out-Null
$icon = Join-Path $IconDirectory "brain-map-$version.ico"
Copy-Item -LiteralPath (Join-Path $site 'assets\shortcut-icon.ico') -Destination $icon
$link = Join-Path $Desktop "$name $version.url"
$lines = '[InternetShortcut]', "URL=$url", "IconFile=$icon", 'IconIndex=0'
[IO.File]::WriteAllLines($link, $lines, [Text.Encoding]::Unicode)
Write-Output $link
