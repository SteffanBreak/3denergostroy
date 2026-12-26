#requires -Version 7.0
# Run the real initializer in a disposable tree. Only local functions provide Firebase and HTTP.
param([string]$Root=(Join-Path $PSScriptRoot '..'))
$ErrorActionPreference='Stop'
$LASTEXITCODE=0
$demo='demo-atlas'
$site="https://$demo.web.app"
$db="https://firestore.googleapis.com/v1/projects/$demo/databases/(default)/documents/atlas"
$auth='https://identitytoolkit.googleapis.com/v1/accounts:'
$tickets='https://tickets.invalid/#/card/{id}'
$calls=[Collections.Generic.List[string]]::new()
$docs=@{}

function firebase {
  if (($args[-4..-1] -join ' ') -cne "--project $demo --non-interactive --json") { throw 'Unexpected CLI options' }
  $command=$args[0..($args.Count-5)] -join ' '
  $calls.Add($command)
  $result=switch ($command) {
    'apps:list WEB' { $null }
    'apps:create WEB Office Atlas' { @{appId='demo-app'} }
    'apps:sdkconfig WEB demo-app' { @{sdkConfig=@{apiKey='demo-key';projectId=$demo}} }
    'deploy --only firestore:rules,firestore:indexes' {
      $rules=Get-Content -Raw (Join-Path $hostDir 'firestore.rules')
      if (!$rules.Contains('uid-admin') -or !$rules.Contains('uid-viewer')) { throw 'Missing fixture roles' }
    }
    'deploy --only hosting' { $null }
    default { throw "Unexpected CLI command $command" }
  }
  @{status='success';result=$result} | ConvertTo-Json -Compress -Depth 4
}
function Invoke-WebRequest {
  param($Uri,$Method='GET',$Headers=@{},$Body,$ContentType,[switch]$SkipHttpErrorCheck)
  $request="$Method $($Headers.Authorization) $Uri"
  $calls.Add($request)
  switch ($request) {
    "POST  ${auth}signInWithPassword?key=demo-key" { return @{StatusCode=400;Content='{"error":{"message":"EMAIL_NOT_FOUND"}}'} }
    "GET  $db/model" { return @{StatusCode=403} }
    "GET Bearer viewer $db/layout" { return @{StatusCode=404} }
    "GET Bearer viewer $db/layout/history/1" { return @{StatusCode=$historyStatus} }
    "GET  $site" {
      $headers=(Get-Content -Raw (Join-Path $hostDir 'firebase.json') | ConvertFrom-Json).hosting.headers[0].headers
      $csp=($headers | Where-Object key -eq 'Content-Security-Policy').value
      return @{Content=(Get-Content -Raw (Join-Path $hostDir 'public/index.html'));Headers=@{'Content-Security-Policy'=$csp}}
    }
    "GET  $site/office-map.html" { return @{StatusCode=404} }
    default { throw "Unexpected HTTP request $request" }
  }
}
function Invoke-RestMethod {
  param($Uri,$Method='GET',$Headers=@{},$Body,$ContentType)
  $request="$Method $($Headers.Authorization) $Uri"
  $calls.Add($request)
  switch ($request) {
    "POST  ${auth}signUp?key=demo-key" {
      $role=($Body | ConvertFrom-Json).email.Split('@')[0]
      if ($role -notin 'admin','viewer') { throw 'Unexpected account' }
      return @{localId="uid-$role";idToken=$role}
    }
    "PATCH Bearer admin $db/model?currentDocument.exists=false" { $docs.Add('model',($Body | ConvertFrom-Json));return }
    "PATCH Bearer admin $db/layout?currentDocument.exists=false" { $docs.Add('layout',($Body | ConvertFrom-Json));return }
    "GET Bearer viewer $db/model" { return $docs.model }
    "GET  $site/project.json" { return Get-Content -Raw $projectFile | ConvertFrom-Json }
    default { throw "Unexpected REST request $request" }
  }
}

$oldLocal,$oldCA,$oldPath=$env:LOCALAPPDATA,$env:NODE_USE_SYSTEM_CA,$env:PATH
$tmp=[IO.Directory]::CreateDirectory((Join-Path ([IO.Path]::GetTempPath()) ('atlas-release-'+[guid]::NewGuid().ToString('N'))))
try {
  $env:LOCALAPPDATA=$env:PATH=$tmp.FullName
  foreach ($name in 'firebase','Invoke-WebRequest','Invoke-RestMethod') {
    $resolved=Get-Command $name
    if ($resolved.CommandType -ne 'Function' -or $resolved.ScriptBlock.File -ne $PSCommandPath) { throw "Missing local fixture $name" }
  }
  $hostDir=Join-Path $tmp.FullName 'firebase-host'
  [void][IO.Directory]::CreateDirectory((Join-Path $hostDir 'public'))
  Copy-Item -LiteralPath (Join-Path $Root 'office-map.html') -Destination $tmp.FullName
  foreach ($file in 'Publish-Atlas.ps1','Compress-AtlasTemplate.ps1','firestore.template.rules','firebase.json','public/index.html') {
    Copy-Item -LiteralPath (Join-Path $Root "firebase-host/$file") -Destination (Join-Path $hostDir $file)
  }
  $projectFile=Join-Path $hostDir 'public/project.json'
  @{projectId=$demo;ticketTemplate=$tickets} | ConvertTo-Json | Set-Content -LiteralPath $projectFile
  $publish=Join-Path $hostDir 'Publish-Atlas.ps1'
  $options=@{ProjectId=$demo;Initialize=$true;CliScript=(Join-Path $tmp.FullName 'absent.js')}
  $historyStatus=403
  $published=& $publish @options
  if ($published -cne $site -or $docs.Count -ne 2 -or !$docs.model.fields.gzip.bytesValue) { throw 'Incomplete release' }
  $seed=$docs.layout.fields.json.stringValue | ConvertFrom-Json
  if ($docs.layout.fields.rev.integerValue -ne '1' -or $seed.rev -ne 1 -or $seed.rows -isnot [array] -or $seed.rows.Count) { throw 'Unexpected initial layout' }
  if ((Get-Content -Raw $projectFile | ConvertFrom-Json).ticketTemplate -cne $tickets) { throw 'Lost ticket template' }
  $required=@(
    'deploy --only firestore:rules,firestore:indexes',"GET  $db/model","GET Bearer viewer $db/model",
    "GET Bearer viewer $db/layout","GET Bearer viewer $db/layout/history/1",
    'deploy --only hosting',"GET  $site","GET  $site/project.json","GET  $site/office-map.html"
  )
  foreach ($call in $required) { if ($call -notin $calls) { throw "Missing release check $call" } }
  foreach ($historyStatus in 200,404) {
    $calls.Clear();$docs.Clear();$blocked=$false
    try { $null=& $publish @options }
    catch { if ($calls[-1] -ne "GET Bearer viewer $db/layout/history/1") { throw };$blocked=$true }
    if (!$blocked -or 'deploy --only hosting' -in $calls) { throw "Accepted history HTTP $historyStatus" }
  }
} finally {
  $env:LOCALAPPDATA=$oldLocal;$env:NODE_USE_SYSTEM_CA=$oldCA;$env:PATH=$oldPath
  $tmp.Delete($true)
}
Write-Output 'PASS isolated release, two admin creates, read-only viewer checks'
