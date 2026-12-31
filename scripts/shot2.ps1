param(
  [int]$ClickX = -1,
  [int]$ClickY = -1,
  [string]$Out = "$env:TEMP\aeterna-dev.png",
  [string]$WindowTitle = "Aeterna"
)

Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName Microsoft.VisualBasic
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class AeternaShot2 {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint flags);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, uint d, IntPtr e);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out IntPtr pid);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
}
"@

$proc = Get-Process Aeterna, electron -ErrorAction SilentlyContinue |
  Where-Object { $_.MainWindowTitle -like "*$WindowTitle*" } |
  Select-Object -First 1

if (-not $proc) {
  $proc = Get-Process Aeterna, electron -ErrorAction SilentlyContinue |
    Where-Object { $_.MainWindowTitle -ne "" } | Select-Object -First 1
}

if (-not $proc) { "window not found"; exit 1 }

$h = $proc.MainWindowHandle

[void][AeternaShot2]::ShowWindow($h, 9)
Start-Sleep -Milliseconds 400

$fgBefore = [AeternaShot2]::GetForegroundWindow()
if ($fgBefore -ne $h) { [void][AeternaShot2]::ShowWindow($fgBefore, 6) }
Start-Sleep -Milliseconds 300

$fg = [AeternaShot2]::GetForegroundWindow()
$pidFg = [IntPtr]::Zero
$pidApp = [IntPtr]::Zero
$fgThread = [AeternaShot2]::GetWindowThreadProcessId($fg, [ref]$pidFg)
$appThread = [AeternaShot2]::GetWindowThreadProcessId($h, [ref]$pidApp)
[void][AeternaShot2]::AttachThreadInput($appThread, $fgThread, $true)
[void][AeternaShot2]::SetForegroundWindow($h)
[void][AeternaShot2]::BringWindowToTop($h)
[void][AeternaShot2]::AttachThreadInput($appThread, $fgThread, $false)
Start-Sleep -Milliseconds 500

if ([AeternaShot2]::GetForegroundWindow() -ne $h) { "WARN: window not focused" }

$r = New-Object AeternaShot2+RECT
[void][AeternaShot2]::GetWindowRect($h, [ref]$r)

if ($ClickX -ge 0) {
  [void][AeternaShot2]::SetCursorPos($r.Left + $ClickX, $r.Top + $ClickY)
  Start-Sleep -Milliseconds 300
  [AeternaShot2]::mouse_event(0x0002, 0, 0, 0, [IntPtr]::Zero)
  Start-Sleep -Milliseconds 60
  [AeternaShot2]::mouse_event(0x0004, 0, 0, 0, [IntPtr]::Zero)
  Start-Sleep -Milliseconds 1200
}

$w = $r.Right - $r.Left
$ht = $r.Bottom - $r.Top

$bmp = New-Object System.Drawing.Bitmap $w, $ht
$g = [System.Drawing.Graphics]::FromImage($bmp)
$hdc = $g.GetHdc()
$ok = [AeternaShot2]::PrintWindow($h, $hdc, 2)
$g.ReleaseHdc($hdc)
$g.Dispose()

$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
"window ${w}x${ht}, PrintWindow: $ok"
"saved: $Out"
