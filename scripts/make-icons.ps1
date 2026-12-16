# Generates the app icons (lime four-point sparkle on near-black) into public/.
# Run from the project root: powershell -File scripts/make-icons.ps1
Add-Type -AssemblyName System.Drawing
$out = Join-Path $PSScriptRoot '..\public'

function New-Icon([int]$size, [string]$name) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.Clear([System.Drawing.Color]::FromArgb(255, 2, 2, 2))
  $lime = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 154, 245, 0))
  # Sparkle path from the bento component (viewBox 26x32), scaled to ~60% of the icon.
  $s = $size * 0.6 / 32
  $ox = ($size - 26 * $s) / 2
  $oy = ($size - 32 * $s) / 2
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $pt = { param($x, $y) New-Object System.Drawing.PointF(($ox + $x * $s), ($oy + $y * $s)) }
  $p.AddBezier((& $pt 13 0), (& $pt 13.3 11.6), (& $pt 16.6 15.65), (& $pt 26 16))
  $p.AddBezier((& $pt 26 16), (& $pt 16.6 16.35), (& $pt 13.3 20.4), (& $pt 13 32))
  $p.AddBezier((& $pt 13 32), (& $pt 12.7 20.4), (& $pt 9.4 16.35), (& $pt 0 16))
  $p.AddBezier((& $pt 0 16), (& $pt 9.4 15.65), (& $pt 12.7 11.6), (& $pt 13 0))
  $p.CloseFigure()
  $g.FillPath($lime, $p)
  $bmp.Save((Join-Path $out $name), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}

New-Icon 192 'icon-192.png'
New-Icon 512 'icon-512.png'
New-Icon 180 'apple-touch-icon.png'
Write-Host 'Icons written to public/'
