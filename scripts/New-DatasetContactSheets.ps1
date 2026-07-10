Add-Type -AssemblyName System.Drawing
$root = Join-Path (Get-Location) 'dataset\mangrove-classification'
$out = Join-Path $root '_review'
New-Item -ItemType Directory -Force -Path $out | Out-Null
Get-ChildItem $root -Directory | Where-Object Name -ne '_review' | ForEach-Object {
  $files = Get-ChildItem $_.FullName -File | Where-Object Extension -in '.jpg','.jpeg','.png','.webp'
  for ($start=0; $start -lt $files.Count; $start+=20) {
    $bitmap = New-Object Drawing.Bitmap 1200,1000
    $graphics = [Drawing.Graphics]::FromImage($bitmap); $graphics.Clear([Drawing.Color]::White)
    $font = New-Object Drawing.Font 'Arial',10
    for ($i=0; $i -lt 20 -and ($start+$i) -lt $files.Count; $i++) {
      $file=$files[$start+$i]; $x=($i%5)*240; $y=[math]::Floor($i/5)*250
      try { $image=[Drawing.Image]::FromFile($file.FullName); $graphics.DrawImage($image,$x,$y,230,215); $image.Dispose() } catch {}
      $graphics.DrawString($file.BaseName,$font,[Drawing.Brushes]::Black,$x,$y+218)
    }
    $page=[int]([math]::Floor($start/20)+1); $sheet=Join-Path $out ("{0}-{1:D2}.jpg" -f $_.Name,$page); $bitmap.Save($sheet,[Drawing.Imaging.ImageFormat]::Jpeg)
    $font.Dispose();$graphics.Dispose();$bitmap.Dispose()
  }
}
