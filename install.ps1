# DevDoctor — GitHub'dan kurulum (Windows)
# Kullanım: irm https://raw.githubusercontent.com/ysf-bkr/devDoctor/main/install.ps1 | iex
$ErrorActionPreference = 'Stop'

$repoUrl = 'https://github.com/ysf-bkr/devDoctor.git'
$installDir = Join-Path $env:USERPROFILE '.DevDoctor'
$binDir = Join-Path $env:USERPROFILE '.local\bin'
$pnpmVersion = '9.15.9'

function Fail([string]$message) {
  Write-Error "DevDoctor: $message"
  exit 1
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Fail 'Node 20+ gerekli: https://nodejs.org'
}
$nodeMajor = [int](node -p "process.versions.node.split('.')[0]")
if ($nodeMajor -lt 20) {
  Fail "Node 20+ gerekli (bulunan: $(node -v))"
}

if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
  corepack enable
  corepack prepare "pnpm@$pnpmVersion" --activate
}

if (Test-Path (Join-Path $installDir '.git')) {
  Write-Host 'Mevcut kurulum güncelleniyor...'
  git -C $installDir pull --ff-only
} elseif (Test-Path $installDir) {
  Fail "$installDir zaten var; başka bir klasör seçin"
} else {
  git clone --depth 1 $repoUrl $installDir
}

Push-Location $installDir
try {
  pnpm install --frozen-lockfile
  pnpm build
} finally {
  Pop-Location
}

New-Item -ItemType Directory -Force -Path $binDir | Out-Null
$shim = Join-Path $binDir 'DevDoctor.cmd'
Set-Content -Path $shim -Value "@echo off`r`nnode `"$installDir\dist\index.js`" %*"

Write-Host "DevDoctor kuruldu: $shim"
Write-Host "PATH'e ekleyin: $binDir"
& $shim --version
