# Requires PowerShell 7 on Windows. Use a dedicated Firebase Spark project.
param(
  [Parameter(Mandatory)][ValidatePattern('^[a-z][a-z0-9-]{4,28}[a-z0-9]$')][string]$ProjectId,
  [string]$CliScript = (Join-Path $env:TEMP 'office-atlas-firebase-cli/cli/node_modules/firebase-tools/lib/bin/firebase.js'),
  [switch]$ShowLogins,
  [switch]$Initialize,
  [ValidatePattern('^https://[^/]+/.*\{id\}')][string]$TicketTemplate
)
$ErrorActionPreference = 'Stop'
$secretDir = Join-Path $env:LOCALAPPDATA "OfficeAtlas/$ProjectId"
function Get-AtlasPassword([string]$role) {
  $path = Join-Path $secretDir "$role.dpapi"
  if (!(Test-Path -LiteralPath $path)) {
    if ($ShowLogins -or !$Initialize) { throw 'Нет локального пароля. Обновление остановлено без создания пользователей.' }
    [void][IO.Directory]::CreateDirectory($secretDir)
    $value = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(20))
    $encrypted = ConvertFrom-SecureString (ConvertTo-SecureString $value -AsPlainText -Force)
    $stream = [IO.File]::Open($path,'CreateNew','Write','None')
    try { $stream.Write([Text.Encoding]::ASCII.GetBytes($encrypted)) } finally { $stream.Dispose() }
  }
  $protected = ConvertTo-SecureString ([IO.File]::ReadAllText($path))
  return [Net.NetworkCredential]::new('', $protected).Password
}
if ($ShowLogins) {
  foreach ($role in 'viewer','admin') { Write-Host "$role  $(Get-AtlasPassword $role)" }
  return
}
function Invoke-Firebase([string[]]$Arguments) {
  if (Test-Path -LiteralPath $CliScript) {
    $output = & node $CliScript @Arguments --project $ProjectId --non-interactive --json
  } else {
    $output = & firebase @Arguments --project $ProjectId --non-interactive --json
  }
  $reply = ($output -join "`n") | ConvertFrom-Json
  if ($LASTEXITCODE -ne 0 -or $reply.status -ne 'success') { throw "Firebase CLI: $($reply.error)" }
  return $reply.result
}
function Connect-AtlasAccount([string]$role, [string]$key) {
  $body = @{email="$role@atlas.invalid";password=(Get-AtlasPassword $role);returnSecureToken=$true} | ConvertTo-Json
  $endpoint = 'https://identitytoolkit.googleapis.com/v1/accounts:'
  $response = Invoke-WebRequest -Method Post -Uri "${endpoint}signInWithPassword?key=$key" -ContentType 'application/json' -Body $body -SkipHttpErrorCheck
  if ($response.StatusCode -eq 200) { return ($response.Content | ConvertFrom-Json) }
  $reason = ($response.Content | ConvertFrom-Json).error.message
  if (!$Initialize) { throw "Вход $role отклонён ($reason). Пользователи не изменены." }
  if ($reason -notin 'INVALID_LOGIN_CREDENTIALS','EMAIL_NOT_FOUND') {
    throw "Firebase Authentication: $reason. Включите Email/Password в Authentication → Sign-in method."
  }
  return Invoke-RestMethod -Method Post -Uri "${endpoint}signUp?key=$key" -ContentType 'application/json' -Body $body
}
Push-Location $PSScriptRoot
try {
  $env:NODE_USE_SYSTEM_CA = '1'
  $apps = @(Invoke-Firebase @('apps:list','WEB'))
  $app = $apps | Where-Object { $_.displayName -eq 'Office Atlas' } | Select-Object -First 1
  if (!$app -and !$Initialize) { throw 'Приложение Office Atlas не найдено.' }
  if (!$app) { $app = Invoke-Firebase @('apps:create','WEB','Office Atlas') }
  $config = (Invoke-Firebase @('apps:sdkconfig','WEB',$app.appId)).sdkConfig
  if (!$config.apiKey -or $config.projectId -ne $ProjectId) { throw 'Не удалось проверить конфигурацию проекта.' }
  $admin = Connect-AtlasAccount admin $config.apiKey
  $viewer = Connect-AtlasAccount viewer $config.apiKey
  if ($admin.localId -notmatch '^[A-Za-z0-9_-]+$' -or $viewer.localId -notmatch '^[A-Za-z0-9_-]+$' -or $admin.localId -eq $viewer.localId) { throw 'Некорректные идентификаторы ролей.' }
  $endpoint = "https://firestore.googleapis.com/v1/projects/$ProjectId/databases/(default)/documents/atlas"
  $modelUri = "$endpoint/model?currentDocument.exists=false"
  if (!$Initialize) {
    $headers = @{Authorization="Bearer $($viewer.idToken)"}
    $previous = [Text.Json.JsonDocument]::Parse([string](Invoke-WebRequest "$endpoint/model" -Headers $headers).Content)
    $stamp=$previous.RootElement.GetProperty('updateTime').GetString()
    $previous=$previous.RootElement.GetRawText() | ConvertFrom-Json
    $layoutBefore = Invoke-RestMethod "$endpoint/layout" -Headers $headers
    if (!$previous.fields.gzip.bytesValue -or !$layoutBefore.fields.json.stringValue) { throw 'Неполная резервная копия.' }
    $backup = @{model=$previous;layout=$layoutBefore} | ConvertTo-Json -Depth 20 -Compress
    $protected = [Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($backup),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
    $file = Join-Path $secretDir ('backup-'+[DateTime]::UtcNow.ToString('yyyyMMdd-HHmmssfff')+'.dpapi')
    [IO.File]::WriteAllBytes($file,$protected)
    $modelUri = "$endpoint/model?currentDocument.updateTime="+[Uri]::EscapeDataString($stamp)
    $ms=[IO.MemoryStream]::new([Convert]::FromBase64String($previous.fields.gzip.bytesValue))
    $gz=[IO.Compression.GZipStream]::new($ms,[IO.Compression.CompressionMode]::Decompress)
    try { $oldHtml=[IO.StreamReader]::new($gz).ReadToEnd() } finally { $gz.Dispose();$ms.Dispose() }
    if ($oldHtml -match 'id="office-directory-data"[^>]*>\s*[^<\s]') { throw 'В модели есть каталог AD. Сначала согласуйте его перенос.' }
  }
  $rules = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'firestore.template.rules')).Replace('__ADMIN_UID__',$admin.localId).Replace('__VIEWER_UID__',$viewer.localId)
  [IO.File]::WriteAllText((Join-Path $PSScriptRoot 'firestore.rules'),$rules)
  $null = Invoke-Firebase @('deploy','--only','firestore:rules,firestore:indexes')
  $endpoint = "https://firestore.googleapis.com/v1/projects/$ProjectId/databases/(default)/documents/atlas"
  $anon = Invoke-WebRequest -SkipHttpErrorCheck -Uri "$endpoint/model"
  if ($anon.StatusCode -notin 401,403) { throw 'Анонимное чтение не отклонено правилами. Публикация остановлена.' }
  $adminHeaders = @{Authorization="Bearer $($admin.idToken)"}
  $viewerHeaders = @{Authorization="Bearer $($viewer.idToken)"}
  $raw = [IO.File]::ReadAllBytes((Join-Path $PSScriptRoot '../office-map.html'))
  $stream = [IO.MemoryStream]::new()
  $gzip = [IO.Compression.GZipStream]::new($stream,[IO.Compression.CompressionMode]::Compress,$true)
  try { $gzip.Write($raw,0,$raw.Length) } finally { $gzip.Dispose() }
  $packed = $stream.ToArray(); $stream.Dispose()
  if ($packed.Length -ge 1000000) { throw 'Размер сжатой модели превышает лимит документа.' }
  $model = @{fields=@{gzip=@{bytesValue=[Convert]::ToBase64String($packed)}}} | ConvertTo-Json -Depth 5 -Compress
  $null = Invoke-RestMethod -Method Patch -Uri $modelUri -Headers $adminHeaders -ContentType 'application/json' -Body $model
  $check = Invoke-RestMethod -Uri "$endpoint/model" -Headers $viewerHeaders
  if ($check.fields.gzip.bytesValue -cne [Convert]::ToBase64String($packed)) { throw 'Сервер вернул другую модель.' }
  # Use the same content so even an unexpected permission cannot corrupt the model.
  $denied = Invoke-WebRequest -Method Patch -Uri "$endpoint/model" -Headers $viewerHeaders -ContentType 'application/json' -Body $model -SkipHttpErrorCheck
  if ($denied.StatusCode -ne 403) { throw 'Сервер не отклонил запись зрителя.' }
  $current = Invoke-WebRequest -Uri "$endpoint/layout" -Headers $viewerHeaders -SkipHttpErrorCheck
  if ($current.StatusCode -eq 404) {
    $initial = @{fields=@{rev=@{integerValue='1'};json=@{stringValue='{"rev":1,"rows":[]}'}}} | ConvertTo-Json -Depth 5
    $null = Invoke-RestMethod -Method Patch -Uri "$endpoint/layout?currentDocument.exists=false" -Headers $adminHeaders -ContentType 'application/json' -Body $initial
  } elseif ($current.StatusCode -ne 200) { throw 'Не удалось прочитать расстановку.' }
  $snapshot = Invoke-RestMethod -Uri "$endpoint/layout" -Headers $viewerHeaders
  $next = $snapshot.fields.json.stringValue | ConvertFrom-Json -AsHashtable
  $next.rev = [long]$snapshot.fields.rev.integerValue + 1
  $probe = @{fields=@{rev=@{integerValue=[string]$next.rev};json=@{stringValue=($next | ConvertTo-Json -Compress -Depth 100)}}} | ConvertTo-Json -Depth 5 -Compress
  $denied = Invoke-WebRequest -Method Patch -Uri "$endpoint/layout?currentDocument.exists=true" -Headers $viewerHeaders -ContentType 'application/json' -Body $probe -SkipHttpErrorCheck
  if ($denied.StatusCode -ne 403) { throw 'Сервер не отклонил изменение расстановки зрителем.' }
  $publicConfig=@{projectId=$ProjectId;apiKey=$config.apiKey}
  $configPath=Join-Path $PSScriptRoot 'public/project.json'
  if (!$TicketTemplate -and (Test-Path $configPath)) {
    $prior=Get-Content -Raw $configPath | ConvertFrom-Json
    if ($prior.projectId -eq $ProjectId -and $prior.ticketTemplate) { $TicketTemplate=$prior.ticketTemplate }
  }
  if ($TicketTemplate) { $publicConfig.ticketTemplate=$TicketTemplate }
  [IO.File]::WriteAllText($configPath,($publicConfig | ConvertTo-Json))
  $null = Invoke-Firebase @('deploy','--only','hosting')
  $url = "https://$ProjectId.web.app"
  $landing = Invoke-WebRequest -Uri $url
  if (!$landing.Content.Contains('id="login"') -or $landing.Content.Contains('id="office-geometry"')) { throw 'Не пройдена проверка публичной страницы входа.' }
  if ($landing.Headers['Content-Security-Policy'] -notmatch "frame-ancestors 'none'" -or !$landing.Content.Contains('sandbox="allow-scripts allow-pointer-lock"')) {
    throw 'Сайт не вернул ожидаемую политику изоляции карты.'
  }
  $liveConfig = Invoke-RestMethod -Uri "$url/project.json"
  if ($liveConfig.projectId -ne $ProjectId -or $liveConfig.apiKey -cne $config.apiKey) { throw 'Опубликованная страница подключена к другой конфигурации.' }
  $sourceCheck = Invoke-WebRequest -Uri "$url/office-map.html" -SkipHttpErrorCheck
  if ($sourceCheck.StatusCode -ne 404) { throw 'Проверьте доступ к исходному файлу карты.' }
  Write-Output $url
} finally { Pop-Location }
