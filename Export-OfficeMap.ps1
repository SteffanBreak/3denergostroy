#requires -Version 5.1
<#
.SYNOPSIS
Build an offline office map using the current user's read access to Active Directory.
.EXAMPLE
.\Export-OfficeMap.ps1 -WorkstationsCsv .\workstations.csv
.DESCRIPTION
Use a comma-separated UTF-8 CSV with columns Seat and ComputerName. A seat ID
is the code shown on the map. Use the full code for surveyed workstations.
Empty computer names are skipped. Existing workstation codes open the desk.
Run again to refresh the snapshot. The HTML contains the returned inventory.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [string]$WorkstationsCsv,
    [string]$Server,
    [string]$DirectoryJson,
    [switch]$CheckReachability,
    [string]$OutputPath = (Join-Path $PSScriptRoot 'office-domain.html')
)

$ErrorActionPreference = 'Stop'
$templatePath = Join-Path $PSScriptRoot 'office-map.html'
$template = [IO.File]::ReadAllText($templatePath)
$target = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputPath)
$csvPath = (Resolve-Path -LiteralPath $WorkstationsCsv).ProviderPath
if ($target -ieq $templatePath -or $target -ieq $csvPath -or [IO.Path]::GetExtension($target) -ine '.html') {
    throw 'Choose a separate .html output path.'
}
$marker = '<script id="office-directory-data" type="application/octet-stream">'
if (-not $template.Contains($marker + '</script>')) { throw 'Directory data slot is missing in office-map.html.' }
$geometry = [regex]::Match($template, '(?s)<script type="application/json" id="office-geometry">(.*?)</script>')
if (-not $geometry.Success) { throw 'Floor geometry is missing in office-map.html.' }
$roomNumbers = @{}
$surveySeats = @{}
foreach ($floor in (ConvertFrom-Json -InputObject $geometry.Groups[1].Value)) {
    foreach ($room in $floor.rooms) { $roomNumbers[[string]$room[0]] = $true }
    foreach ($zone in $floor.photoSurvey.zones) {
        foreach ($station in $zone.seats) { $surveySeats[[string]$station.id] = [string]$station.id }
    }
}
$rows = @(Import-Csv -LiteralPath $csvPath -Encoding UTF8)
if ($rows.Count -eq 0 -or 'Seat' -notin $rows[0].PSObject.Properties.Name -or 'ComputerName' -notin $rows[0].PSObject.Properties.Name) {
    throw 'Use a comma-separated CSV with columns Seat and ComputerName.'
}
$seats = @{}
$names = @{}
$assignments = @(
    foreach ($row in $rows) {
        $seat = ([string]$row.Seat).Trim()
        $name = ([string]$row.ComputerName).Trim()
        if ($surveySeats.ContainsKey($seat)) { $seat = $surveySeats[$seat] }
        if (($seat -notmatch '^([0-9]{3})-(0[1-9]|[1-9][0-9])$' -and -not $surveySeats.ContainsKey($seat)) -or
            -not $roomNumbers.ContainsKey($seat.Split('-')[0]) -or $seats.ContainsKey($seat)) {
            throw "Unknown or duplicate seat: $seat"
        }
        $seats[$seat] = $true
        if (-not $name) { continue }
        if ($name -notmatch '^[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$' -or $names.ContainsKey($name)) {
            throw "Invalid or duplicate computer name: $name"
        }
        $names[$name] = $true
        [pscustomobject]@{ seat = $seat; computer = $name }
    }
)
if (-not $assignments.Count) { throw 'Enter at least one computer name in the CSV.' }
Import-Module ActiveDirectory -ErrorAction Stop
$lookup = @{ Properties = @('DNSHostName', 'OperatingSystem', 'Enabled'); ErrorAction = 'Stop' }
if ($Server) { $lookup.Server = $Server }
$computers = @(
    foreach ($entry in $assignments) {
        try {
            $ad = Get-ADComputer -Identity ($entry.computer + '$') @lookup
            [pscustomobject]@{ seat = $entry.seat; name = $ad.Name; status = 'ok'; dns = $ad.DNSHostName; os = $ad.OperatingSystem; enabled = [bool]$ad.Enabled }
        } catch {
            Write-Warning ("{0}: {1}" -f $entry.computer, $_.Exception.Message)
            [pscustomobject]@{ seat = $entry.seat; name = $entry.computer; status = 'unavailable' }
        }
    }
)
if ($CheckReachability) {
    foreach ($pc in $computers) {
        if ($pc.status -ne 'ok' -or !$pc.dns) { continue }
        $ping = New-Object System.Net.NetworkInformation.Ping
        try {
            $reply = $ping.Send([string]$pc.dns,1200)
            $result = if ($reply.Status -eq 'Success') { 'reply' } else { 'unknown' }
        } catch { $result = 'unknown' } finally { $ping.Dispose() }
        $pc | Add-Member -NotePropertyName ping -NotePropertyValue $result
        $pc | Add-Member -NotePropertyName checkedAt -NotePropertyValue ([DateTime]::UtcNow.ToString('o'))
    }
}
$snapshot = [ordered]@{ updatedAt = [DateTime]::UtcNow.ToString('o'); computers = $computers }
$json = ConvertTo-Json -InputObject $snapshot -Depth 4 -Compress
if ($DirectoryJson) {
    $out = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($DirectoryJson)
    if ([IO.Path]::GetExtension($out) -ine '.json') { throw 'Choose a new JSON path outside the repository.' }
    $stream = [IO.File]::Open($out,'CreateNew','Write','None')
    try { $bytes=[Text.Encoding]::UTF8.GetBytes($json); $stream.Write($bytes,0,$bytes.Length) } finally { $stream.Dispose() }
    return
}
$encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json))
$html = $template.Replace($marker + '</script>', $marker + $encoded + '</script>')
$temporary = Join-Path ([IO.Path]::GetDirectoryName($target)) ([IO.Path]::GetRandomFileName())
try {
    [IO.File]::WriteAllText($temporary, $html, (New-Object Text.UTF8Encoding($false)))
    if ([IO.File]::Exists($target)) {
        $old = [IO.File]::ReadAllText($target)
        if ($old.Contains('id="office-layout-seed"')) {
            throw 'The output contains a saved layout. Keep this backup and choose a new -OutputPath.'
        }
        if (-not $old.Contains($marker) -or $old.Contains($marker + '</script>')) {
            throw 'The output path is occupied by another file. Choose a new -OutputPath.'
        }
        [IO.File]::Replace($temporary, $target, [NullString]::Value)
    } else {
        [IO.File]::Move($temporary, $target)
    }
} finally {
    if ([IO.File]::Exists($temporary)) { [IO.File]::Delete($temporary) }
}
$read = @($computers | Where-Object status -eq 'ok').Count
Write-Output ("Active Directory records read: {0}/{1}. Map: {2}" -f $read, $computers.Count, $target)
