#requires -Version 5.1
# No directory, DNS or network access. The only module visible to the export
# is this temporary fixture plus PowerShell's built-in utility commands.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$script = Join-Path $root 'Export-OfficeMap.ps1'
$dir = Join-Path ([IO.Path]::GetFullPath([IO.Path]::GetTempPath())) ('atlas-export-' + [guid]::NewGuid().ToString('N'))
$previous = $env:PSModulePath
function Assert-Export($value, $message) { if (!$value) { throw $message } }
function Read-Snapshot($html) {
    $hit = [regex]::Match($html, '<script id="office-directory-data" type="application/octet-stream">([^<]+)</script>')
    Assert-Export $hit.Success 'Missing directory in the generated file'
    ConvertFrom-Json -InputObject ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($hit.Groups[1].Value)))
}
try {
    $modules = Join-Path $dir 'modules'
    $mock = Join-Path $modules 'ActiveDirectory'
    $null = [IO.Directory]::CreateDirectory($mock)
    $fixture = Join-Path $mock 'ActiveDirectory.psm1'
    [IO.File]::WriteAllText($fixture, @'
function Get-ADComputer {
    [CmdletBinding()]
    param([string]$Identity, [string[]]$Properties, [string]$Server)
    if ($Server -ne 'mock.invalid' -or $Identity -eq 'OFFLINE$') { throw 'Mock unavailable' }
    [pscustomobject]@{Name=$Identity.TrimEnd('$');Enabled=$Identity -ne 'DISABLED$';DNSHostName='mock.invalid';OperatingSystem='Fixture'}
}
Export-ModuleMember -Function Get-ADComputer
'@)
    if (Get-Module ActiveDirectory) { throw 'Run this test in an isolated pwsh -NoProfile session.' }
    $env:PSModulePath = $modules + [IO.Path]::PathSeparator + (Join-Path $PSHOME 'Modules')
    Import-Module $fixture -Scope Local
    Assert-Export ((Get-Command Get-ADComputer).Module.Path -eq $fixture) 'Unexpected fixture'
    $csv = Join-Path $dir 'seats.csv'
    $out = Join-Path $dir 'map.html'
    $json = Join-Path $dir 'list.json'
    $surveyed = '306-' + [char]0x0424 + '01'
    [IO.File]::WriteAllText($csv, "Seat,ComputerName`n$surveyed,STATION`n405-02,OFFLINE`n513-01,DISABLED`n513-04,`n")
    $argsExport = @{WorkstationsCsv=$csv;OutputPath=$out;Server='mock.invalid';WarningAction='SilentlyContinue'}
    & $script @argsExport | Out-Null
    $first = Read-Snapshot ([IO.File]::ReadAllText($out))
    Assert-Export ($first.computers.Count -eq 3 -and $first.computers[0].seat -ceq $surveyed) 'UTF-8 seat mapping'
    Assert-Export ($first.computers[0].name -eq 'STATION' -and $first.computers[0].enabled) 'Active computer'
    Assert-Export ($first.computers[1].status -eq 'unavailable' -and !$first.computers[2].enabled) 'Missing and disabled computers'
    [IO.File]::WriteAllText($csv, "Seat,ComputerName`n513-02,UPDATED`n")
    & $script @argsExport -DirectoryJson $json | Out-Null
    $only = ConvertFrom-Json -InputObject ([IO.File]::ReadAllText($json))
    Assert-Export ($only.computers.Count -eq 1 -and $only.computers[0].name -eq 'UPDATED') 'Single-computer JSON'
    Assert-Export ((Read-Snapshot ([IO.File]::ReadAllText($out))).computers.Count -eq 3) 'JSON mode changed the map'
    & $script @argsExport | Out-Null
    $second = [IO.File]::ReadAllText($out)
    Assert-Export ((Read-Snapshot $second).computers[0].name -eq 'UPDATED') 'Refresh failed'
    # An exported layout can use the same path as an earlier directory-only file.
    $seed = '<script type="application/json" id="office-layout-seed">{"rev":7,"rows":[],"ports":{"4-m1":[]}}</script>'
    $saved = $second.Replace('</body>', $seed + '</body>')
    [IO.File]::WriteAllText($out, $saved)
    $declined = $false
    try { & $script @argsExport | Out-Null } catch { $declined = $_.Exception.Message -like '*layout*' }
    Assert-Export ($declined -and [IO.File]::ReadAllText($out) -ceq $saved) 'Refresh erased an embedded layout'
    Write-Output 'PASS offline directory export, refresh, UTF-8 seats, JSON and retained backup'
} finally {
    $env:PSModulePath = $previous
    if ((Get-Module ActiveDirectory).Path -eq $fixture) { Remove-Module ActiveDirectory }
    if ([IO.Directory]::Exists($dir)) { [IO.Directory]::Delete($dir, $true) }
}
