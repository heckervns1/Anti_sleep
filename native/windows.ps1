param([ValidateSet('list','permission','pulse')][string]$Action, [string]$TargetId)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
try {
  if ($Action -eq 'permission') { '{"granted":true}'; exit 0 }
  $apps = @(Get-Process | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object {
    try { if ($_.Path) { [PSCustomObject]@{ id=$_.Path; name=$_.ProcessName; handle=$_.MainWindowHandle } } } catch { }
  })
  if ($Action -eq 'list') {
    $result = @($apps | Select-Object id,name | Sort-Object id -Unique)
    ConvertTo-Json -InputObject $result -Compress
    exit 0
  }
  $targets = @($apps | Where-Object { $_.id -eq $TargetId })
  if ($targets.Count -eq 0) { throw 'Ứng dụng đã đóng hoặc không có cửa sổ hỗ trợ.' }
  Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class BackgroundKey {
  [DllImport("user32.dll", SetLastError=true)]
  public static extern bool PostMessage(IntPtr hWnd, uint msg, UIntPtr key, IntPtr data);
  [DllImport("user32.dll")]
  public static extern uint MapVirtualKey(uint code, uint type);
  public static bool Send(IntPtr window) {
    long scan = MapVirtualKey(0x83, 0);
    bool down = PostMessage(window, 0x100, new UIntPtr(0x83u), new IntPtr(1L | (scan << 16)));
    bool up = PostMessage(window, 0x101, new UIntPtr(0x83u), new IntPtr(0xC0000001L | (scan << 16)));
    return down && up;
  }
}
'@
  # VK_F20. Only post to the selected app's window; never SendInput or activate it.
  foreach ($target in $targets) {
    if (![BackgroundKey]::Send($target.handle)) { throw 'Windows từ chối tín hiệu. Ứng dụng đích có thể đang chạy với quyền cao hơn.' }
  }
  '{"sent":true,"verified":false}'
} catch {
  @{error=$_.Exception.Message} | ConvertTo-Json -Compress
  exit 1
}
