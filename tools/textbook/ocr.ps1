$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null=[Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
$null=[Windows.Data.Pdf.PdfDocument,Windows.Data.Pdf,ContentType=WindowsRuntime]
$null=[Windows.Storage.Streams.InMemoryRandomAccessStream,Windows.Storage.Streams,ContentType=WindowsRuntime]
$null=[Windows.Data.Pdf.PdfPageRenderOptions,Windows.Data.Pdf,ContentType=WindowsRuntime]
$null=[Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null=[Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
$null=[Windows.Globalization.Language,Windows.Globalization,ContentType=WindowsRuntime]
$asyncMethod=([System.WindowsRuntimeSystemExtensions].GetMethods()|Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'})[0]
function Read-AsyncOperation($operation,$type){
 $task=$asyncMethod.MakeGenericMethod($type).Invoke($null,@($operation))
 $task.GetAwaiter().GetResult()
}
$actionMethod=([System.WindowsRuntimeSystemExtensions].GetMethods()|Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction'})[0]
Set-Location (Join-Path $PSScriptRoot '../..')
$pdfPath=(Get-ChildItem -Filter '*.pdf' -File | Select-Object -First 1).FullName
New-Item .local -ItemType Directory -Force | Out-Null
$pdfFile=Read-AsyncOperation ([Windows.Storage.StorageFile]::GetFileFromPathAsync($pdfPath)) ([Windows.Storage.StorageFile])
$pdf=Read-AsyncOperation ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($pdfFile)) ([Windows.Data.Pdf.PdfDocument])
function Read-PdfPageStream([int]$number,[int]$width){
 $page=$pdf.GetPage($number-1)
 $options=[Windows.Data.Pdf.PdfPageRenderOptions]::new()
 $options.DestinationWidth=$width
 $stream=[Windows.Storage.Streams.InMemoryRandomAccessStream]::new()
 $actionMethod.Invoke($null,@($page.RenderToStreamAsync($stream,$options))).GetAwaiter().GetResult() | Out-Null
 $page.Dispose()
 $stream.Seek(0)
 return $stream
}
$recognizer=[Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new("ru"))
function Read-PageOcr([int]$number,[int]$width=1080) {
 $stream=Read-PdfPageStream $number $width
 $decoder=Read-AsyncOperation ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
 $bitmap=Read-AsyncOperation ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
 $result=Read-AsyncOperation ($recognizer.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
 $bitmap.Dispose()
 $stream.Dispose()
 foreach($line in $result.Lines){
   foreach($word in $line.Words){
     $b=$word.BoundingRect
     "$number $([int]$b.X) $([int]$b.Y) $([int]$b.Width) $([int]$b.Height) $($word.Text)"
   }
 }
}
$pages=Get-Content 'content/pkkya-1/rows.json' -Raw | ConvertFrom-Json
$out=foreach($p in $pages){Read-PageOcr ($p.page+1) 1550}
[IO.File]::WriteAllLines((Join-Path $PWD '.local/ocr.txt'),[string[]]$out,[Text.Encoding]::UTF8)
$out=foreach($p in 255..287){Read-PageOcr $p 1550}
[IO.File]::WriteAllLines((Join-Path $PWD '.local/dict.txt'),[string[]]$out,[Text.Encoding]::UTF8)
python tools/textbook/drafts.py
