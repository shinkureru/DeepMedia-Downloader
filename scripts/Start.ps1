# Windows x64 portable setup; first run requires Internet access.
param([switch]$SetupOnly, [switch]$SmokeLaunch)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Set-Location (Split-Path -Parent $PSScriptRoot)
$root = (Get-Location).Path
$runtime = Join-Path $root '.runtime'
$bin = Join-Path $runtime 'bin'
$stage = Join-Path $runtime 'stage'
$headers = @{ 'User-Agent' = 'DeepMedia-Downloader'; 'Accept' = 'application/vnd.github+json' }
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
if (-not [Environment]::Is64BitOperatingSystem) { throw 'Windows 64-bit is required.' }
New-Item -ItemType Directory -Force $bin,$stage | Out-Null
function Get-VerifiedFile($url,$target,$sha) {
  if ($sha -notmatch '^[a-fA-F0-9]{64}$') { throw "Missing trusted SHA-256 for $url" }
  Write-Host "Downloading $url"
  Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile "$target.part" -Headers @{'User-Agent'='DeepMedia-Downloader'}
  if ((Get-FileHash "$target.part" -Algorithm SHA256).Hash -ne $sha) {
    Remove-Item "$target.part" -Force
    throw "SHA-256 mismatch: $url"
  }
  Move-Item "$target.part" $target -Force
}
function Get-ReleaseAsset($repo,$name,$target) {
  $release = Invoke-RestMethod -Uri "https://api.github.com/repos/$repo/releases/latest" -Headers $headers
  $asset = @($release.assets | Where-Object { $_.name -eq $name })
  if ($asset.Count -ne 1) { throw "Official release asset not found: $repo/$name" }
  $sha = ([string]$asset[0].digest) -replace '^sha256:',''
  if ($sha -notmatch '^[a-fA-F0-9]{64}$') {
    $checks = @($release.assets | Where-Object { $_.name -eq 'SHA2-256SUMS' })
    if ($checks.Count -ne 1) { throw "Official release lacks a SHA-256 digest: $name" }
    $sum = (Invoke-WebRequest -UseBasicParsing -Uri $checks[0].browser_download_url).Content
    $escaped = [regex]::Escape($name)
    if ($sum -match "(?m)^([a-fA-F0-9]{64})\s+\*?$escaped\s*$") { $sha = $Matches[1] }
  }
  Get-VerifiedFile $asset[0].browser_download_url $target $sha
}
$node = Join-Path $runtime 'node\node.exe'
if (-not (Test-Path $node)) {
  $versions = Invoke-RestMethod -Uri 'https://nodejs.org/dist/index.json'
  $version = @($versions | Where-Object { $_.version -match '^v24\.' -and $_.lts } | Select-Object -First 1)[0].version
  if (-not $version) { throw 'No Node.js 24 LTS release found.' }
  $name = "node-$version-win-x64.zip"
  $base = "https://nodejs.org/dist/$version"
  $checks = (Invoke-WebRequest -UseBasicParsing -Uri "$base/SHASUMS256.txt").Content
  $escaped = [regex]::Escape($name)
  if ($checks -notmatch "(?m)^([a-fA-F0-9]{64})\s+$escaped\s*$") { throw 'Node.js release checksum unavailable.' }
  $sha = $Matches[1]
  $zip = Join-Path $stage $name
  Get-VerifiedFile "$base/$name" $zip $sha
  Expand-Archive -Path $zip -DestinationPath $stage -Force
  $dest = Join-Path $runtime 'node'
  if (Test-Path $dest) { throw 'Partial Node.js install found. Move .runtime/node aside and rerun.' }
  Move-Item (Join-Path $stage "node-$version-win-x64") $dest
  Remove-Item $zip -Force
}
$env:Path = "$(Split-Path $node);$bin;$env:Path"
$yt = Join-Path $bin 'yt-dlp.exe'
if (-not (Test-Path $yt)) { Get-ReleaseAsset 'yt-dlp/yt-dlp' 'yt-dlp.exe' $yt }
$ffmpeg = Join-Path $bin 'ffmpeg.exe'
$ffprobe = Join-Path $bin 'ffprobe.exe'
if (-not (Test-Path $ffmpeg) -or -not (Test-Path $ffprobe)) {
  $zip = Join-Path $stage 'ffmpeg.zip'
  Get-ReleaseAsset 'yt-dlp/FFmpeg-Builds' 'ffmpeg-master-latest-win64-gpl.zip' $zip
  $expand = Join-Path $stage 'ffmpeg'
  Expand-Archive -Path $zip -DestinationPath $expand -Force
  foreach ($name in @('ffmpeg.exe','ffprobe.exe')) {
    $found = @(Get-ChildItem -Path $expand -Recurse -File -Filter $name)
    if ($found.Count -ne 1) { throw "FFmpeg package missing $name" }
    Copy-Item $found[0].FullName (Join-Path $bin $name) -Force
  }
  Remove-Item $zip -Force
  Remove-Item $expand -Recurse -Force
}
& $node --version
if ($LASTEXITCODE -ne 0) { throw 'Node.js failed to run.' }
& $yt --version
if ($LASTEXITCODE -ne 0) { throw 'yt-dlp failed to run.' }
$ffmpegVersion = & $ffmpeg -version
if ($LASTEXITCODE -ne 0) { throw 'FFmpeg failed to run.' }
Write-Host ($ffmpegVersion | Select-Object -First 1)
$ffprobeVersion = & $ffprobe -version
if ($LASTEXITCODE -ne 0) { throw 'FFprobe failed to run.' }
Write-Host ($ffprobeVersion | Select-Object -First 1)
$npm = Join-Path (Split-Path $node) 'npm.cmd'
$lockHash = (Get-FileHash (Join-Path $root 'package-lock.json') -Algorithm SHA256).Hash
$stamp = Join-Path $runtime 'npm-lock.sha256'
$installedHash = if (Test-Path $stamp) { (Get-Content $stamp -Raw).Trim() } else { '' }
if ($installedHash -ne $lockHash -or -not (Test-Path (Join-Path $root 'node_modules/.bin/vite.cmd'))) {
  & $npm ci --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' }
  Set-Content -Path $stamp -Value $lockHash
}
& $npm run build
if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed.' }
if ($SetupOnly) { Write-Host 'Portable setup and build completed.'; exit 0 }
$port = if ($env:DEEPMEDIA_PORT) { $env:DEEPMEDIA_PORT } else { '17381' }
if ($port -notmatch '^\d{4,5}$' -or [int]$port -lt 1024 -or [int]$port -gt 65535) { throw 'Invalid DEEPMEDIA_PORT.' }
$url = "http://127.0.0.1:$port"
# Check that the port is free before opening a browser.
$listener = New-Object System.Net.Sockets.TcpListener -ArgumentList ([Net.IPAddress]::Loopback),([int]$port)
try { $listener.Start() } catch { throw "Port $port is already in use. Close the previous instance or set DEEPMEDIA_PORT." } finally { $listener.Stop() }
$process = Start-Process -FilePath $node -ArgumentList 'backend/server.mjs' -WorkingDirectory $root -NoNewWindow -PassThru
try {
  $ready = $false
  for ($i=0; $i -lt 60; $i++) {
    if ($process.HasExited) { throw 'Local service exited; see console output.' }
    try {
      $health = Invoke-RestMethod -Uri "$url/api/health" -TimeoutSec 3
      if ($health.ytDlp -and $health.ffmpeg -and $health.ffprobe) { $ready = $true; break }
    } catch {}
    Start-Sleep -Milliseconds 500
  }
  if (-not $ready) { throw 'Local service did not become ready.' }
  if ($SmokeLaunch) { Write-Host 'Local health check passed.'; exit 0 }
  Start-Process $url
  Write-Host "DeepMedia is running at $url. Keep this window open; press Ctrl+C to stop."
  $process.WaitForExit()
} finally {
  if (-not $process.HasExited) {
    # Stop the server tree (including downloads and FFmpeg).
    & taskkill.exe /PID $process.Id /T /F | Out-Null
  }
}
