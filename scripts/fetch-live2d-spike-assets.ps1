$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$assetRoot = Join-Path $root 'assets\live2d-spike'
$modelRoot = Join-Path $assetRoot 'model'
$baseUrl = 'https://cdn.jsdelivr.net/gh/guansss/pixi-live2d-display/test/assets/haru'
$coreUrl = 'https://cubism.live2d.com/sdk-web/cubismcore/live2dcubismcore.min.js'
$sourceModelName = 'haru_greeter_t03.model3.json'
$targetModelName = 'model.model3.json'

New-Item -ItemType Directory -Force -Path $assetRoot, $modelRoot | Out-Null

function Save-RemoteFile {
  param(
    [Parameter(Mandatory = $true)][string]$Uri,
    [Parameter(Mandatory = $true)][string]$OutFile
  )

  $parent = Split-Path -Parent $OutFile
  New-Item -ItemType Directory -Force -Path $parent | Out-Null
  Write-Host "download $Uri"
  Invoke-WebRequest -Uri $Uri -OutFile $OutFile
}

Save-RemoteFile -Uri $coreUrl -OutFile (Join-Path $assetRoot 'live2dcubismcore.min.js')

$modelJsonPath = Join-Path $modelRoot $targetModelName
$sourceModel = Invoke-RestMethod -Uri "$baseUrl/$sourceModelName"

$files = New-Object System.Collections.Generic.HashSet[string]
$null = $files.Add($sourceModel.FileReferences.Moc)
$sourceModel.FileReferences.Textures | ForEach-Object { $null = $files.Add($_) }

foreach ($optionalField in @('Physics', 'Pose')) {
  $value = $sourceModel.FileReferences.$optionalField
  if ($value) {
    $null = $files.Add($value)
  }
}

foreach ($expression in $sourceModel.FileReferences.Expressions) {
  if ($expression.File) {
    $null = $files.Add($expression.File)
  }
}

foreach ($group in $sourceModel.FileReferences.Motions.PSObject.Properties) {
  foreach ($motion in $group.Value) {
    if ($motion.Sound) {
      $motion.PSObject.Properties.Remove('Sound')
    }
    if ($motion.File) {
      $null = $files.Add($motion.File)
    }
  }
}

if ($sourceModel.FileReferences.DisplayInfo) {
  $sourceModel.FileReferences.PSObject.Properties.Remove('DisplayInfo')
}

$sourceModel | ConvertTo-Json -Depth 20 | Set-Content -Path $modelJsonPath -Encoding UTF8

foreach ($relativeFile in $files) {
  $remote = "$baseUrl/$relativeFile"
  $local = Join-Path $modelRoot ($relativeFile -replace '/', [System.IO.Path]::DirectorySeparatorChar)
  Save-RemoteFile -Uri $remote -OutFile $local
}

Write-Host "Live2D Spike assets ready: $assetRoot"
