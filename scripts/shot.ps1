param(
  [int]$ClickX = -1,
  [int]$ClickY = -1,
  [string]$Keys = "",
  [string]$Out = "$env:TEMP\aeterna-dev.png"
)

Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class AeternaShot {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint flags);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, uint d, IntPtr e);
}
"@

$proc = Get-Process Aeterna -ErrorAction SilentlyContinue |
  Where-Object { $_.MainWindowTitle -like "*Aeterna*" } |
  Select-Object -First 1

if (-not $proc) {
  $proc = Get-Process electron -ErrorAction SilentlyContinue |
    Where-Object { $_.MainWindowTitle -like "*Aeterna*" } |
    Select-Object -First 1
}

if (-not $proc) {
  $proc = Get-Process Aeterna, electron -ErrorAction SilentlyContinue |
    Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
}

if (-not $proc) { "окно не найдено"; exit 1 }

$h = $proc.MainWindowHandle
[void][AeternaShot]::ShowWindow($h, 9)
Start-Sleep -Milliseconds 600
[void][AeternaShot]::SetForegroundWindow($h)
Start-Sleep -Milliseconds 600

$r = New-Object AeternaShot+RECT
[void][AeternaShot]::GetWindowRect($h, [ref]$r)

if ($ClickX -ge 0) {
                           
  [void][AeternaShot]::SetCursorPos($r.Left + $ClickX, $r.Top + $ClickY)
  Start-Sleep -Milliseconds 250
  [AeternaShot]::mouse_event(0x0002, 0, 0, 0, [IntPtr]::Zero)
  [AeternaShot]::mouse_event(0x0004, 0, 0, 0, [IntPtr]::Zero)
  Start-Sleep -Milliseconds 1200
}

if ($Keys -ne "") {
                                                           
  Add-Type -AssemblyName System.Windows.Forms
  Start-Sleep -Milliseconds 400
  [System.Windows.Forms.SendKeys]::SendWait($Keys)
  Start-Sleep -Milliseconds 1200
}

$w = $r.Right - $r.Left
$ht = $r.Bottom - $r.Top

$bmp = New-Object System.Drawing.Bitmap $w, $ht
$g = [System.Drawing.Graphics]::FromImage($bmp)
$hdc = $g.GetHdc()
$ok = [AeternaShot]::PrintWindow($h, $hdc, 2)
$g.ReleaseHdc($hdc)
$g.Dispose()

$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
"окно: ${w}x${ht}, PrintWindow: $ok"
"сохранено: $Out"
