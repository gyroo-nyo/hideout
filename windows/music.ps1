# What is playing on Windows, in any player that shows itself in the volume panel, and play, pause and skip. Run by server.mjs.
param([string]$action = 'look')
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = [WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
function Wait-For($operation, [type]$type) { $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation)); [void]$task.Wait(8000); $task.Result }
$manager = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$media = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType = WindowsRuntime]
$session = (Wait-For ($manager::RequestAsync()) $manager).GetCurrentSession()
if (-not $session) { '{"open":false}'; exit }
switch ($action) {
  'toggle' { [void](Wait-For ($session.TryTogglePlayPauseAsync()) ([bool])) }
  'pause'  { [void](Wait-For ($session.TryPauseAsync()) ([bool])) }
  'next'   { [void](Wait-For ($session.TrySkipNextAsync()) ([bool])) }
  'back'   { [void](Wait-For ($session.TrySkipPreviousAsync()) ([bool])) }
}
if ($action -ne 'look') { Start-Sleep -Milliseconds 500 }
$song = Wait-For ($session.TryGetMediaPropertiesAsync()) $media
@{ open = $true; playing = "$($session.GetPlaybackInfo().PlaybackStatus)" -eq 'Playing'; title = "$($song.Title)"; artist = "$($song.Artist)"; lists = @() } | ConvertTo-Json -Compress
