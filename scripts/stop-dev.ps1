$ErrorActionPreference = "SilentlyContinue"

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$ports = @(47137)
$seedIds = New-Object System.Collections.Generic.HashSet[int]

foreach ($port in $ports) {
  $connections = Get-NetTCPConnection -LocalPort $port -State Listen
  foreach ($connection in $connections) {
    [void]$seedIds.Add([int]$connection.OwningProcess)
  }
}

$allProcesses = Get-CimInstance Win32_Process
$projectProcesses = $allProcesses | Where-Object {
  $_.CommandLine -and $_.CommandLine.IndexOf($projectRoot, [System.StringComparison]::OrdinalIgnoreCase) -ge 0
}

foreach ($process in $projectProcesses) {
  if ($process.Name -in @("electron.exe", "node.exe", "powershell.exe")) {
    [void]$seedIds.Add([int]$process.ProcessId)
  }
}

$targetIds = New-Object System.Collections.Generic.HashSet[int]

function Add-ProcessTree([int]$processId) {
  if (-not $targetIds.Add($processId)) {
    return
  }

  $children = $allProcesses | Where-Object { $_.ParentProcessId -eq $processId }
  foreach ($child in $children) {
    Add-ProcessTree ([int]$child.ProcessId)
  }
}

foreach ($seedId in $seedIds) {
  Add-ProcessTree $seedId
}

foreach ($targetId in ($targetIds | Sort-Object -Descending)) {
  try {
    Stop-Process -Id $targetId -Force -ErrorAction Stop
    Write-Output "Stopped PID=$targetId"
  } catch {
    Write-Output "Skipped PID=$targetId"
  }
}

if ($targetIds.Count -eq 0) {
  Write-Output "No Desktop Buddy dev process found."
}
