Add-Type -AssemblyName System.Drawing
$taskOutput = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../resources/references/cardinal-wall-faces.png'))
$taskBitmap = [Drawing.Bitmap]::new(768, 768)
$g = [Drawing.Graphics]::FromImage($taskBitmap)
$g.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.Clear([Drawing.ColorTranslator]::FromHtml('#efede3'))
$outline = [Drawing.Pen]::new([Drawing.ColorTranslator]::FromHtml('#3c3e34'), 2)
$course = [Drawing.Pen]::new([Drawing.ColorTranslator]::FromHtml('#505448'), 1.4)
$textBrush = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#24271f'))
$titleFont = [Drawing.Font]::new('Segoe UI', 20, [Drawing.FontStyle]::Bold)
$labelFont = [Drawing.Font]::new('Segoe UI', 13, [Drawing.FontStyle]::Bold)
$bodyFont = [Drawing.Font]::new('Segoe UI', 12)
function Text([string]$value, [int]$x, [int]$y, [Drawing.Font]$font = $bodyFont) { $g.DrawString($value, $font, $textBrush, $x, $y) }
function Polygon([int[]]$coordinates, [string]$fill) {
  [Drawing.PointF[]]$points = for ($i = 0; $i -lt $coordinates.Length; $i += 2) { [Drawing.PointF]::new($coordinates[$i], $coordinates[$i + 1]) }
  $brush = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($fill))
  $g.FillPolygon($brush, $points); $g.DrawPolygon($outline, $points); $brush.Dispose()
}
function Line([int]$x1, [int]$y1, [int]$x2, [int]$y2) { $g.DrawLine($course, $x1, $y1, $x2, $y2) }
Text 'WALL PLANES IN BOTH CARDINAL ORIENTATIONS' 36 20 $titleFont
Text 'Construction only - retain the scene camera, materials and grid footprints.' 42 62
Text 'NORTH-SOUTH RUN' 105 116 $labelFont
Polygon @(185,170,215,155,215,375,185,390) '#898c7e'
Polygon @(235,155,265,170,265,390,235,375) '#717668'
Polygon @(215,155,235,155,235,375,215,375) '#c4c3b3'
foreach ($y in @(192,229,266,303,340)) { Line 185 ($y + 15) 215 $y; Line 235 $y 265 ($y + 15); Line 215 $y 235 $y }
Text 'LEFT face' 67 230; Text 'RIGHT face' 282 230
Text 'Narrow cap' 177 405
Text 'EAST-WEST RUN' 467 116 $labelFont
Polygon @(405,235,665,235,680,265,420,265) '#898c7e'
Polygon @(420,285,680,285,665,315,405,315) '#717668'
Polygon @(420,265,680,265,680,285,420,285) '#c4c3b3'
foreach ($x in @(455,500,545,590,635)) { Line ($x - 15) 235 $x 265; Line $x 285 ($x - 15) 315; Line $x 265 $x 285 }
Line 412 250 672 250; Line 412 300 672 300
Text 'NORTH face' 497 200; Text 'SOUTH face' 497 333
Text 'Its own narrow cap' 470 405
Text 'CORNERS: KEEP EXPOSED PLANES CONTINUOUS' 35 463 $labelFont
Polygon @(130,535,160,520,160,633,270,633,255,663,130,663) '#898c7e'
Polygon @(173,520,203,535,203,590,285,590,270,620,173,620) '#717668'
Polygon @(160,520,173,520,173,620,270,620,270,633,160,633) '#c4c3b3'
Line 130 575 160 560; Line 130 615 160 600; Line 173 560 203 575
Line 173 600 203 615; Line 203 590 203 620; Line 240 590 240 620
Text 'Cap turns at the corner.' 69 678
Text 'DOORS: KEEP OPENINGS CLEAR' 420 500 $labelFont
foreach ($x in @(430,565)) {
  Polygon @($x,557,($x + 75),557,($x + 85),575,($x + 10),575) '#898c7e'
  Polygon @(($x + 10),587,($x + 85),587,($x + 75),605,$x,605) '#717668'
  Polygon @(($x + 10),575,($x + 85),575,($x + 85),587,($x + 10),587) '#c4c3b3'
}
Text 'Wall planes stop at the door.' 424 635
Text 'Check each required face separately. A stripe, bevel or shadow is not a wall plane.' 36 723
$taskBitmap.Save($taskOutput, [Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $taskBitmap.Dispose(); $outline.Dispose(); $course.Dispose(); $textBrush.Dispose()
$titleFont.Dispose(); $labelFont.Dispose(); $bodyFont.Dispose()
Write-Output $taskOutput
