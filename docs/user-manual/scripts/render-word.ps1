param([string]$Document)

$ErrorActionPreference = 'Stop'
if (-not $Document) {
    $Document = Join-Path (Split-Path -Parent $PSScriptRoot) 'output/MangroScan_User_and_Operations_Manual.docx'
}
$inputFile = (Resolve-Path -LiteralPath $Document).Path
$pdf = [IO.Path]::ChangeExtension($inputFile, '.pdf')
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
$opened = $null
try {
    $opened = $word.Documents.Open($inputFile, $false, $false)
    [void]$opened.Fields.Update()
    for ($pass = 0; $pass -lt 2; $pass++) {
        $opened.Repaginate()
        foreach ($contents in $opened.TablesOfContents) { $contents.Update() }
        foreach ($figures in $opened.TablesOfFigures) { $figures.Update() }
    }
    $opened.Save()
    $opened.ExportAsFixedFormat($pdf, 17, $false, 0, 0, 1, 1, 0, $true, $true, 1, $true)
    [pscustomobject]@{
        Pages = $opened.ComputeStatistics(2)
        ContentsFields = $opened.TablesOfContents.Count
        FigureFields = $opened.TablesOfFigures.Count
        Pdf = $pdf
    } | ConvertTo-Json -Compress
} finally {
    if ($null -ne $opened) {
        $opened.Close($false)
        [void][Runtime.InteropServices.Marshal]::ReleaseComObject($opened)
    }
    $word.Quit()
    [void][Runtime.InteropServices.Marshal]::ReleaseComObject($word)
}
