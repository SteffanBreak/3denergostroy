#requires -Version 7.0
# Read the neutral template once. The bytes validated here are also the bytes deployed.
param([Parameter(Mandatory)][string]$Path)
$ErrorActionPreference='Stop'
$raw=[IO.File]::ReadAllBytes($Path)
$html=[Text.UTF8Encoding]::new($false,$true).GetString($raw)
$opts=[Text.RegularExpressions.RegexOptions]::IgnoreCase
$tags=[regex]::Matches($html,'<script\b[^>]*\bid\s*=\s*["''](office-geometry|office-directory-data|office-layout-seed|atlas-host-state)["''][^>]*>', $opts)
$ids=@($tags | ForEach-Object { $_.Groups[1].Value })
if ($ids.Count -ne 2 -or 'office-geometry' -notin $ids -or 'office-directory-data' -notin $ids) {
  throw 'Atlas template — выберите исходный office-map.html без встроенной расстановки и данных сеанса.'
}
if ($html -notmatch '<script\b[^>]*\bid\s*=\s*["'']office-directory-data["''][^>]*>\s*</script>') {
  throw 'Atlas template — нельзя публиковать HTML с заполненным каталогом AD.'
}
$stream=[IO.MemoryStream]::new()
try {
  $gzip=[IO.Compression.GZipStream]::new($stream,[IO.Compression.CompressionMode]::Compress,$true)
  try { $gzip.Write($raw,0,$raw.Length) } finally { $gzip.Dispose() }
  if ($stream.Length -ge 1000000) { throw 'Atlas template — размер сжатой модели превышает лимит документа.' }
  return ,$stream.ToArray()
} finally { $stream.Dispose() }
