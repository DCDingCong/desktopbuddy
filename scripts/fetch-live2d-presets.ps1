$ErrorActionPreference = "Stop"

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$presetRoot = Join-Path $repoRoot "assets/live2d-presets"
$coreUrl = "https://cubism.live2d.com/sdk-web/cubismcore/live2dcubismcore.min.js"
$sourceRepo = "Live2D/CubismWebSamples"
$sourceRef = "develop"

$presets = @(
  @{ Id = "hiyori"; Source = "Hiyori"; Model = "Hiyori.model3.json" },
  @{ Id = "wanko"; Source = "Wanko"; Model = "Wanko.model3.json" },
  @{ Id = "rice"; Source = "Rice"; Model = "Rice.model3.json" },
  @{ Id = "mark"; Source = "Mark"; Model = "Mark.model3.json" }
)

function Ensure-Directory([string] $path) {
  if (-not (Test-Path -LiteralPath $path)) {
    New-Item -ItemType Directory -Force -Path $path | Out-Null
  }
}

function Download-File([string] $url, [string] $target) {
  Ensure-Directory (Split-Path -Parent $target)
  Invoke-WebRequest -Uri $url -OutFile $target
}

function Download-GitHubDirectory([string] $apiUrl, [string] $targetDir) {
  Ensure-Directory $targetDir
  $items = Invoke-RestMethod -Uri $apiUrl
  foreach ($item in $items) {
    $target = Join-Path $targetDir $item.name
    if ($item.type -eq "dir") {
      Download-GitHubDirectory $item.url $target
      continue
    }

    if ($item.type -eq "file") {
      Download-File $item.download_url $target
    }
  }
}

Ensure-Directory $presetRoot

foreach ($preset in $presets) {
  $targetDir = Join-Path $presetRoot $preset.Id
  $resourceUrl = "https://api.github.com/repos/$sourceRepo/contents/Samples/Resources/$($preset.Source)?ref=$sourceRef"
  Write-Host "Downloading $($preset.Source) -> assets/live2d-presets/$($preset.Id)"
  Download-GitHubDirectory $resourceUrl $targetDir
  Download-File $coreUrl (Join-Path $targetDir "live2dcubismcore.min.js")
}

Write-Host "Live2D presets downloaded. Review Live2D Sample Data Terms before redistribution."
