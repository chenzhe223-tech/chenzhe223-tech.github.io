Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$tray = New-Object System.Windows.Forms.NotifyIcon
$tray.Icon = [System.Drawing.SystemIcons]::Application
$tray.Text = 'INKORA Sync | By DAVYLAB'
$menu = New-Object System.Windows.Forms.ContextMenuStrip
$null = $menu.Items.Add('打开 INKORA Sync', $null, { Start-Process 'http://127.0.0.1:17659/' })
$null = $menu.Items.Add('打开 Inbox', $null, { Start-Process explorer.exe -ArgumentList $env:INKORA_HOME })
$null = $menu.Items.Add('退出助手', $null, {
 try { Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:17659/exit' -Headers @{Origin='http://127.0.0.1:17659';'X-Inkora'='draft-only'} -Body '{}' -ContentType 'application/json' | Out-Null } catch { Start-Process 'http://127.0.0.1:17659/' }
})
$tray.ContextMenuStrip = $menu
$tray.Add_DoubleClick({ Start-Process 'http://127.0.0.1:17659/' })
$tray.Visible = $true
$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 2000
$timer.Add_Tick({ if (-not (Get-Process -Id $env:INKORA_PID -ErrorAction SilentlyContinue)) { [System.Windows.Forms.Application]::ExitThread() } })
$timer.Start()
try { [System.Windows.Forms.Application]::Run() } finally { $tray.Dispose() }
