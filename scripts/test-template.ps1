#requires -Version 7.0
# Check the exact input of the model release without invoking Firebase.
$ErrorActionPreference='Stop'
$file=Join-Path $PSScriptRoot '../office-map.html'
$packer=Join-Path $PSScriptRoot '../firebase-host/Compress-AtlasTemplate.ps1'
$packed=& $packer -Path $file
$ms=[IO.MemoryStream]::new($packed)
$gz=[IO.Compression.GZipStream]::new($ms,[IO.Compression.CompressionMode]::Decompress)
$out=[IO.MemoryStream]::new()
try {
  $gz.CopyTo($out)
  if (![Linq.Enumerable]::SequenceEqual([IO.File]::ReadAllBytes($file),$out.ToArray())) { throw 'Modified template bytes' }
} finally { $gz.Dispose(); $ms.Dispose(); $out.Dispose() }
$html=[IO.File]::ReadAllText($file)
$dir=[IO.Directory]::CreateDirectory((Join-Path ([IO.Path]::GetTempPath()) ('atlas-template-'+[guid]::NewGuid().ToString('N'))))
try {
  $copy=Join-Path $dir.FullName 'test.html'
  foreach ($unsafe in @(
    $html.Replace('application/octet-stream"></script>', 'application/octet-stream">VGVzdA==</script>'),
    $html.Replace('</body>', '<script type="application/json" id="office-layout-seed">{"rev":4,"rows":[]}</script></body>'),
    $html.Replace('</body>', '<script id="atlas-host-state" type="application/json">{}</script></body>'),
    $html.Replace('id="office-geometry"','id="missing-geometry"')
  )) {
    if ($unsafe -ceq $html) { throw 'Invalid model fixture' }
    [IO.File]::WriteAllText($copy,$unsafe)
    $rejected=$false
    try { $null=& $packer -Path $copy } catch { $rejected=$_.Exception.Message.StartsWith('Atlas template') }
    if (!$rejected) { throw 'The release must reject non-template input' }
  }
} finally { $dir.Delete($true) }
Write-Output "PASS neutral offline model, $($packed.Length) bytes compressed"
