# PowerShell 7. Offline regression run. Never uses production credentials.
param([string]$Java='java',[string]$EmulatorJar)
$ErrorActionPreference='Stop'
Push-Location (Split-Path $PSScriptRoot)
try {
  function Run-Node {
    & node @args
    if ($LASTEXITCODE) { throw "Failed: node $args" }
  }
  Run-Node --check firebase-host/public/site.js
  Run-Node --check firebase-host/public/directory.mjs
  Run-Node scripts/test-layout.mjs
  Run-Node scripts/test-editor.cjs
  Run-Node scripts/test-walk.cjs workplace
  Run-Node scripts/test-walk.cjs layers
  Run-Node scripts/test-walk.cjs buttons
  Run-Node scripts/test-walk.cjs route
  Run-Node scripts/test-walk.cjs route-mobile
  Run-Node scripts/test-walk.cjs ports
  Run-Node scripts/test-walk.cjs cards
  Run-Node scripts/test-walk.cjs admin-full-mobile
  Run-Node scripts/test-walk.cjs
  Run-Node scripts/test-walk.cjs staff
  Run-Node scripts/test-walk.cjs staff-mobile
  Run-Node scripts/test-walk.cjs admin
  Run-Node scripts/test-walk.cjs registry
  Run-Node scripts/test-walk.cjs registry-mobile
  Run-Node scripts/test-host.cjs
  if (!$EmulatorJar) { Write-Warning 'Firestore emulator skipped. Pass -EmulatorJar to test access rules.'; return }
  $listener=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,18961)
  try { $listener.Start() } finally { $listener.Stop() }
  $proc=Start-Process -FilePath $Java -ArgumentList @('-jar',('"'+(Resolve-Path $EmulatorJar).Path+'"'),'--host','127.0.0.1','--port','18961','--project_id','demo-atlas','--rules','firebase-host/firestore.template.rules') -WindowStyle Hidden -PassThru
  try {
    $ready=$false
    for ($i=0;$i -lt 50;$i++) {
      if ($proc.HasExited) { throw 'Emulator exited before testing' }
      try { $null=Invoke-WebRequest 'http://127.0.0.1:18961/' -TimeoutSec 1 -SkipHttpErrorCheck; $ready=$true;break } catch { Start-Sleep -Milliseconds 250 }
    }
    if (!$ready -or $proc.HasExited) { throw 'Emulator did not start' }
    Run-Node scripts/test-layout.mjs --emulator
  } finally { if (!$proc.HasExited) { $proc.Kill();$proc.WaitForExit() } }
} finally { Pop-Location }
