# Opens the built app with made-up data on a test machine and takes pictures of it. GitHub runs this.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot)
New-Item pictures -ItemType Directory -Force | Out-Null
$demo = Join-Path $env:RUNNER_TEMP 'demo'
node demo.mjs $demo | ForEach-Object { Invoke-Expression $_ }
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
function Picture($name) {
  $size = [Windows.Forms.Screen]::PrimaryScreen.Bounds
  $image = New-Object Drawing.Bitmap $size.Width, $size.Height
  [Drawing.Graphics]::FromImage($image).CopyFromScreen($size.Location, [Drawing.Point]::Empty, $size.Size)
  $image.Save((Join-Path $PWD "pictures/$name.png"))
}
$app = Start-Process Hideout/Hideout.exe -PassThru
Start-Sleep 20
Picture 'app'
if ($app.HasExited) { throw 'The app stopped.' }
$state = Invoke-RestMethod http://127.0.0.1:2027/api/state
"system $($state.system), $($state.notes.Count) notes, $($state.projects.Count) projects, music $($state.apps.music.status), mail $($state.apps.mail.status), github $($state.apps.github.status)"
if ($state.system -ne 'windows' -or $state.projects.Count -lt 8) { throw 'The server did not answer as expected.' }
$edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
node docs/shots.mjs $edge http://127.0.0.1:2027/ pictures
if ($LASTEXITCODE) { exit 1 }
# A second start must only bring the first window back.
$second = Start-Process Hideout/Hideout.exe -PassThru
if (-not $second.WaitForExit(10000)) { throw 'A second copy stayed open.' }
Stop-Process $app.Id
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match 'server\.mjs' } | ForEach-Object { Stop-Process $_.ProcessId }
