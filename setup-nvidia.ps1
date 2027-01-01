param([string]$Root)
# Downloads the official llama.cpp CUDA engine for NVIDIA cards into local-engine-cuda\bin and checks SHA-256.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

if (-not [Environment]::Is64BitOperatingSystem) { throw 'This needs 64-bit Windows.' }
if (-not (Get-Command nvidia-smi -ErrorAction SilentlyContinue)) { throw 'No NVIDIA driver found. Install the latest driver from nvidia.com, restart, then run this again.' }
$gpu = & nvidia-smi --query-gpu=name,driver_version --format=csv,noheader
Write-Host "GPU: $gpu"

# one line every 2 seconds, so the console and the Settings window both show progress
function Save-WithProgress($url, $file, $size) {
  $request = [Net.HttpWebRequest]::Create($url)
  $request.UserAgent = 'script-automation-studio'
  $request.Timeout = 60000
  $response = $request.GetResponse()
  $in = $response.GetResponseStream()
  $out = [IO.File]::Create($file)
  try {
    $buffer = New-Object byte[] 1048576
    $done = 0
    $clock = [Diagnostics.Stopwatch]::StartNew()
    $shown = -2
    while (($read = $in.Read($buffer, 0, $buffer.Length)) -gt 0) {
      $out.Write($buffer, 0, $read)
      $done += $read
      if ($clock.Elapsed.TotalSeconds - $shown -ge 2 -or $done -ge $size) {
        $shown = $clock.Elapsed.TotalSeconds
        $speed = $done / 1MB / [Math]::Max($shown, 1)
        Write-Host ('  {0,3}%  {1:N0} of {2:N0} MB  ({3:N1} MB/s)' -f [int](100 * $done / $size), ($done / 1MB), ($size / 1MB), $speed)
      }
    }
    if ($done -ne $size) { throw 'The download ended early. Run the setup again.' }
  } finally {
    $out.Close(); $in.Close(); $response.Close()
  }
}

$release = $null
$releases = Invoke-RestMethod 'https://api.github.com/repos/ggml-org/llama.cpp/releases?per_page=10' -Headers @{ 'User-Agent' = 'script-automation-studio' }
foreach ($r in $releases) {
  $engine = $r.assets | Where-Object { $_.name -match '^llama-.+-bin-win-cuda-12\.4-x64\.zip$' } | Select-Object -First 1
  $runtime = $r.assets | Where-Object { $_.name -eq 'cudart-llama-bin-win-cuda-12.4-x64.zip' } | Select-Object -First 1
  if ($engine -and $runtime) { $release = $r; break }
}
if (-not $release) { throw 'No CUDA 12.4 build found in the latest llama.cpp releases.' }
Write-Host "llama.cpp $($release.tag_name): about 750 MB to download."

# Skills are kept inside the engine folder, so installing into the folder you already use keeps them.
$root = if ($Root) { $Root } else { (Read-Host 'Your current engine folder (shown in Settings > AI & Engine). Press Enter for a new local-engine-cuda folder').Trim().Trim('"') }
if (-not $root) { $root = Join-Path $PSScriptRoot 'local-engine-cuda' }
if (Get-Process llama-server -ErrorAction SilentlyContinue) { throw 'The engine is running. Stop it in the app first, then run this again.' }
$target = Join-Path $root 'bin'
$temp = Join-Path $env:TEMP ('llama-cuda-' + [guid]::NewGuid())
New-Item -ItemType Directory -Force $target, $temp | Out-Null
try {
  $files = @()
  foreach ($asset in @($engine, $runtime)) {
    if ($asset.browser_download_url -notlike 'https://github.com/ggml-org/llama.cpp/releases/download/*') { throw 'Unexpected download address.' }
    if ($asset.digest -notmatch '^sha256:[0-9a-f]{64}$') { throw "GitHub gave no checksum for $($asset.name), so it is not used." }
    $file = Join-Path $temp $asset.name
    Write-Host "Downloading $($asset.name)..."
    Save-WithProgress $asset.browser_download_url $file $asset.size
    if ((Get-FileHash $file -Algorithm SHA256).Hash.ToLower() -ne $asset.digest.Substring(7)) { throw "Checksum mismatch for $($asset.name)." }
    $files += $file
  }
  Write-Host 'Checksums OK. Extracting (this can take a minute)...'
  # extract only after both files passed the check
  foreach ($file in $files) { Expand-Archive $file -DestinationPath $target -Force }
} finally {
  Remove-Item $temp -Recurse -Force -ErrorAction SilentlyContinue
}
if (-not (Get-ChildItem $target -Recurse -Filter 'llama-server.exe')) { throw 'llama-server.exe was not found after extracting.' }
Write-Host "Done. In the app open Settings > AI & Engine and choose this engine folder: $(Split-Path $target)" -ForegroundColor Green
