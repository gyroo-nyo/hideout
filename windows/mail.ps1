# Unread mail in classic Outlook, newest first. Never opens Outlook by itself. The new Outlook lets no other program read it. Run by server.mjs.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
if (-not (Test-Path 'Registry::HKEY_CLASSES_ROOT\Outlook.Application')) { '{"missing":true}'; exit }
if (-not (Get-Process OUTLOOK -ErrorAction SilentlyContinue)) { '{"open":false}'; exit }
$inbox = [Runtime.InteropServices.Marshal]::GetActiveObject('Outlook.Application').Session.GetDefaultFolder(6)
$unread = $inbox.Items.Restrict('[UnRead] = true')
$unread.Sort('[ReceivedTime]', $true)
$list = @(); $mail = $unread.GetFirst()
while ($mail -and $list.Count -lt 3) {
  $list += @{ from = "$($mail.SenderName)"; subject = $(if ($mail.Subject) { "$($mail.Subject)" } else { '(no subject)' }) }
  $mail = $unread.GetNext()
}
@{ open = $true; unread = $inbox.UnReadItemCount; list = @($list) } | ConvertTo-Json -Compress -Depth 3
