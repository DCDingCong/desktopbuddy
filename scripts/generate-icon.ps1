$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Drawing

$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$assetDir = Join-Path $root "assets"
New-Item -ItemType Directory -Force -Path $assetDir | Out-Null

function New-BuddyBitmap([int]$size) {
  $bitmap = New-Object System.Drawing.Bitmap $size, $size
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $scale = $size / 256.0

  function S([float]$value) { return [single]($value * $scale) }
  function Brush($hex) { return New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml($hex)) }
  function Pen($hex, [float]$width) {
    $pen = New-Object System.Drawing.Pen ([System.Drawing.ColorTranslator]::FromHtml($hex)), (S $width)
    $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    return $pen
  }
  function RoundedRect([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $d = S ($r * 2)
    $path.AddArc((S $x), (S $y), $d, $d, 180, 90)
    $path.AddArc((S ($x + $w - $r * 2)), (S $y), $d, $d, 270, 90)
    $path.AddArc((S ($x + $w - $r * 2)), (S ($y + $h - $r * 2)), $d, $d, 0, 90)
    $path.AddArc((S $x), (S ($y + $h - $r * 2)), $d, $d, 90, 90)
    $path.CloseFigure()
    return $path
  }
  function Polygon($points) {
    return [System.Drawing.PointF[]]($points | ForEach-Object {
      New-Object System.Drawing.PointF (S $_[0]), (S $_[1])
    })
  }

  $graphics.Clear([System.Drawing.Color]::Transparent)

  $bg = RoundedRect 16 16 224 224 56
  $graphics.FillPath((Brush "#ffd7e8"), $bg)

  $dark = Pen "#3a2b38" 10
  $earBrush = Brush "#ff83b4"
  $leftEar = Polygon @(@(70,83), @(52,42), @(105,64))
  $rightEar = Polygon @(@(186,83), @(204,42), @(151,64))
  $graphics.FillPolygon($earBrush, $leftEar)
  $graphics.DrawPolygon($dark, $leftEar)
  $graphics.FillPolygon($earBrush, $rightEar)
  $graphics.DrawPolygon($dark, $rightEar)

  $faceBrush = Brush "#fff4f8"
  $graphics.FillEllipse($faceBrush, (S 58), (S 49), (S 140), (S 140))
  $graphics.DrawEllipse($dark, (S 58), (S 49), (S 140), (S 140))

  $hairBrush = Brush "#5b425d"
  $hairPen = Pen "#3a2b38" 8
  $hair = New-Object System.Drawing.Drawing2D.GraphicsPath
  $hair.AddBezier((S 68), (S 99), (S 82), (S 52), (S 160), (S 42), (S 188), (S 94))
  $hair.AddBezier((S 188), (S 94), (S 174), (S 83), (S 142), (S 78), (S 68), (S 99))
  $hair.CloseFigure()
  $graphics.FillPath($hairBrush, $hair)
  $graphics.DrawPath($hairPen, $hair)

  $bang = Polygon @(@(96,84), @(130,73), @(132,133), @(111,113))
  $graphics.FillPolygon($hairBrush, $bang)
  $graphics.DrawPolygon($hairPen, $bang)

  $eyeBrush = Brush "#3a2b38"
  $shineBrush = Brush "#ffffff"
  $graphics.FillEllipse($eyeBrush, (S 87), (S 108), (S 22), (S 32))
  $graphics.FillEllipse($eyeBrush, (S 147), (S 108), (S 22), (S 32))
  $graphics.FillEllipse($shineBrush, (S 98), (S 116), (S 7), (S 7))
  $graphics.FillEllipse($shineBrush, (S 158), (S 116), (S 7), (S 7))

  $cheek = Brush "#ff9fbe"
  $graphics.FillEllipse($cheek, (S 64), (S 139), (S 36), (S 18))
  $graphics.FillEllipse($cheek, (S 156), (S 139), (S 36), (S 18))

  $mouthPen = Pen "#3a2b38" 10
  $graphics.DrawArc($mouthPen, (S 104), (S 142), (S 48), (S 35), 25, 130)
  $graphics.DrawArc((Pen "#3a2b38" 11), (S 78), (S 178), (S 100), (S 54), 18, 144)

  $graphics.Dispose()
  return $bitmap
}

$sizes = @(16, 24, 32, 48, 64, 128, 256)
$pngEntries = @()

foreach ($size in $sizes) {
  $bitmap = New-BuddyBitmap $size
  $pngPath = Join-Path $assetDir "desktop-buddy-$size.png"
  $bitmap.Save($pngPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $pngEntries += [PSCustomObject]@{ Size = $size; Bytes = [System.IO.File]::ReadAllBytes($pngPath) }
  if ($size -eq 256) {
    $bitmap.Save((Join-Path $assetDir "desktop-buddy.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  }
  $bitmap.Dispose()
}

$icoPath = Join-Path $assetDir "desktop-buddy.ico"
$stream = New-Object System.IO.FileStream $icoPath, ([System.IO.FileMode]::Create), ([System.IO.FileAccess]::Write)
$writer = New-Object System.IO.BinaryWriter $stream

$writer.Write([UInt16]0)
$writer.Write([UInt16]1)
$writer.Write([UInt16]$pngEntries.Count)

$offset = 6 + (16 * $pngEntries.Count)
foreach ($entry in $pngEntries) {
  $dimension = if ($entry.Size -eq 256) { 0 } else { $entry.Size }
  $writer.Write([byte]$dimension)
  $writer.Write([byte]$dimension)
  $writer.Write([byte]0)
  $writer.Write([byte]0)
  $writer.Write([UInt16]1)
  $writer.Write([UInt16]32)
  $writer.Write([UInt32]$entry.Bytes.Length)
  $writer.Write([UInt32]$offset)
  $offset += $entry.Bytes.Length
}

foreach ($entry in $pngEntries) {
  $writer.Write($entry.Bytes)
}

$writer.Dispose()
$stream.Dispose()

Write-Output "Generated $icoPath"
