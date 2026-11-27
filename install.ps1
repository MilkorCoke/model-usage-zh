# Model & Usage ZH — Windows 一键安装脚本
$ErrorActionPreference = 'Stop'

$SourceDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$TargetDir = Join-Path $HOME '.gemini\config\plugins\model-usage-zh'

Write-Host "[model-usage-zh] 正在安装到: $TargetDir" -ForegroundColor Cyan

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Warning "未检测到 Node.js，请先安装 Node.js 18+（推荐 Node 20+）后重启 Antigravity。"
}

New-Item -ItemType Directory -Force -Path $TargetDir | Out-Null

$Items = @(
  'plugin.json',
  'README.md',
  'LICENSE',
  'assets',
  'data',
  'runtime',
  'skills',
  'sidecars'
)

foreach ($item in $Items) {
  $src = Join-Path $SourceDir $item
  if (Test-Path $src) {
    Copy-Item -Recurse -Force $src $TargetDir
  }
}

Write-Host "[model-usage-zh] 安装完成！" -ForegroundColor Green
Write-Host "请在 Antigravity 左侧栏打开「自定义扩展」→「插件」→「模型与用量汉化 · Model & Usage ZH」管理配置。"
