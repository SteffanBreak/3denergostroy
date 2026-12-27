#requires -Version 7.0
# Offline regression run. Never uses production credentials.
param([string]$Java='java',[string]$EmulatorJar)
$ErrorActionPreference='Stop'
Push-Location (Split-Path $PSScriptRoot)
try {
  function Run-Node {
    Write-Host "node $args"
    & node @args
    if ($LASTEXITCODE) { throw "Failed: node $args" }
  }
  if ($EmulatorJar) {
    # Show JVM errors before the browser suite starts and before using a hidden window.
    $EmulatorJar = (Resolve-Path -LiteralPath $EmulatorJar).Path
    & $Java -jar $EmulatorJar --help | Out-Null
    if ($LASTEXITCODE) { throw 'Cannot load Firestore emulator. Check the JAR and Java version (1.23.0 needs Java 25).' }
    Write-Host 'PASS Firestore emulator startup check'
  }
  Run-Node scripts/build-atlas.cjs --check
  Run-Node --check firebase-host/public/site.js
  Run-Node --check firebase-host/public/directory.mjs
  Run-Node --check firebase-host/public/layout.mjs
  Run-Node --check private-host/server.mjs
  & "$PSScriptRoot/test-template.ps1"
  & "$PSScriptRoot/test-publication.ps1"
  Run-Node scripts/test-layout.mjs
  Run-Node scripts/test-fixture.cjs
  Run-Node scripts/test-plan.cjs
  Run-Node scripts/test-floor4.cjs
  Run-Node scripts/test-printer-move.cjs
  Run-Node scripts/test-geometry.cjs
  Run-Node scripts/test-outlets.cjs
  Run-Node scripts/test-signs.cjs
  Run-Node scripts/test-qr.cjs
  Run-Node scripts/test-routes.cjs
  Run-Node scripts/test-wayfinding.cjs
  Run-Node scripts/test-staff.cjs
  Run-Node scripts/test-editor.cjs
  Run-Node scripts/test-inventory.cjs
  Run-Node scripts/test-records.cjs
  Run-Node scripts/test-interface.cjs
  Run-Node scripts/test-discovery.cjs
  Run-Node scripts/test-keyboard.cjs
  Run-Node scripts/test-admin.cjs
  Run-Node scripts/test-scene.cjs
  Run-Node scripts/test-tasks.cjs
  Run-Node scripts/test-route-ui.cjs
  Run-Node scripts/test-survey.cjs
  Run-Node scripts/test-review.cjs
  Run-Node scripts/test-field.cjs
  Run-Node scripts/test-offline.cjs
  Run-Node scripts/test-private.mjs
  & "$PSScriptRoot/test-export.ps1"
  Run-Node scripts/test-walk.cjs workplace
  Run-Node scripts/test-walk.cjs layers
  Run-Node scripts/test-walk.cjs buttons
  Run-Node scripts/test-walk.cjs route
  Run-Node scripts/test-walk.cjs route-mobile
  Run-Node scripts/test-walk.cjs ports
  Run-Node scripts/test-walk.cjs network
  Run-Node scripts/test-walk.cjs network-mobile
  Run-Node scripts/test-walk.cjs survey-layer
  Run-Node scripts/test-walk.cjs survey-room
  Run-Node scripts/test-walk.cjs survey-room-mobile
  Run-Node scripts/test-walk.cjs drawing
  Run-Node scripts/test-walk.cjs drawing-mobile
  Run-Node scripts/test-walk.cjs drawing-door
  Run-Node scripts/test-walk.cjs drawing-outlet
  Run-Node scripts/test-walk.cjs drawing-outlet-mobile
  Run-Node scripts/test-walk.cjs drawing-field
  Run-Node scripts/test-walk.cjs drawing-field-mobile
  Run-Node scripts/test-walk.cjs review
  Run-Node scripts/test-walk.cjs cards
  Run-Node scripts/test-walk.cjs admin-full-mobile
  Run-Node scripts/test-walk.cjs
  Run-Node scripts/test-walk.cjs mobile
  Run-Node scripts/test-walk.cjs gpu
  Run-Node scripts/test-walk.cjs staff
  Run-Node scripts/test-walk.cjs staff-mobile
  Run-Node scripts/test-walk.cjs admin
  Run-Node scripts/test-walk.cjs registry
  Run-Node scripts/test-walk.cjs registry-mobile
  Run-Node scripts/test-host.cjs
  Run-Node scripts/test-save-conflicts.cjs
  Run-Node scripts/test-parallel.cjs
  if (!$EmulatorJar) { Write-Warning 'Firestore emulator skipped. Pass -EmulatorJar to test access rules.'; return }
  function Run-IsolatedEmulator {
    $listener=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,18961)
    try { $listener.Start() } finally { $listener.Stop() }
    $launch=@{FilePath=$Java;ArgumentList=@('-jar',('"'+$EmulatorJar+'"'),'--host','127.0.0.1','--port','18961','--project_id','demo-atlas','--rules','firebase-host/firestore.template.rules');PassThru=$true}
    if ($IsWindows) { $launch.WindowStyle='Hidden' }
    $proc=Start-Process @launch
    try {
      $ready=$false
      for ($i=0;$i -lt 50;$i++) {
        if ($proc.HasExited) { throw 'Emulator exited before testing' }
        try { $null=Invoke-WebRequest 'http://127.0.0.1:18961/' -TimeoutSec 1 -SkipHttpErrorCheck; $ready=$true;break } catch { Start-Sleep -Milliseconds 250 }
      }
      if (!$ready -or $proc.HasExited) { throw 'Emulator did not start' }
      Run-Node @args
    } finally { if (!$proc.HasExited) { $proc.Kill();$proc.WaitForExit() } }
  }
  Run-IsolatedEmulator scripts/test-layout.mjs --emulator
  Run-IsolatedEmulator scripts/test-race.mjs asset-different
  Run-IsolatedEmulator scripts/test-race.mjs asset-same
  Run-IsolatedEmulator scripts/test-race.mjs intake-different
  Run-IsolatedEmulator scripts/test-race.mjs intake-same
  Run-IsolatedEmulator scripts/test-race.mjs survey-different
  Run-IsolatedEmulator scripts/test-race.mjs survey-same
  Run-IsolatedEmulator scripts/test-race.mjs field-different
  Run-IsolatedEmulator scripts/test-race.mjs field-same
} finally { Pop-Location }
