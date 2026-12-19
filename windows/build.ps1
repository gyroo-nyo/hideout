# Builds the folder a Windows user downloads: Hideout.exe, its own Node, the server and the page. Needs the .NET SDK and Node 24.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot)
Remove-Item Hideout, Hideout-Windows.zip -Recurse -Force -ErrorAction SilentlyContinue
dotnet build windows/Hideout.csproj -c Release -o Hideout --nologo
if ($LASTEXITCODE) { exit 1 }
Remove-Item Hideout/*.pdb, Hideout/*.xml, Hideout/*Wpf.dll -ErrorAction SilentlyContinue
$node = Split-Path (Get-Command node.exe).Source
Copy-Item "$node/node.exe" Hideout
if (Test-Path "$node/LICENSE") { Copy-Item "$node/LICENSE" Hideout/NODE-LICENSE.txt } else { Invoke-WebRequest "https://raw.githubusercontent.com/nodejs/node/$(node --version)/LICENSE" -OutFile Hideout/NODE-LICENSE.txt }
Copy-Item server.mjs, wallpaper.mjs, daily.mjs, terminal.mjs, system.mjs, starter.mjs, ics.mjs, android.mjs, public, LICENSE, THIRD-PARTY.md Hideout -Recurse
npm install --prefix Hideout --no-audit --no-fund --no-save node-pty@1.1.0
if ($LASTEXITCODE) { exit 1 }
New-Item Hideout/windows -ItemType Directory | Out-Null
Copy-Item windows/music.ps1, windows/mail.ps1 Hideout/windows
Compress-Archive Hideout Hideout-Windows.zip
Get-ChildItem Hideout | Format-Table Name, Length
'{0:N0} MB' -f ((Get-Item Hideout-Windows.zip).Length / 1MB)
