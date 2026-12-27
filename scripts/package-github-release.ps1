# 《兵法·兴师》GitHub 手机版发行包一键打包脚本（全量在 D 盘运行，完整保留 .github 流水线并自动清理临时目录）
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

$root = 'D:\Antigravity\qin-han-bingfa'
$releaseDir = Join-Path $root 'release'
$stageRepo = Join-Path $root '.cache\stage-repo'

New-Item -ItemType Directory -Force -Path $releaseDir | Out-Null
if (Test-Path $stageRepo) { Remove-Item -Recurse -Force $stageRepo }
New-Item -ItemType Directory -Force -Path $stageRepo | Out-Null

$includeItems = @(
  '.github',
  '.gitignore',
  '.npmrc',
  'README.md',
  'capacitor.config.ts',
  'docs',
  'index.html',
  'package.json',
  'package-lock.json',
  'public',
  'scripts',
  'src',
  'tsconfig.json',
  'vite.config.ts',
  'android'
)

foreach ($item in $includeItems) {
  $srcPath = Join-Path $root $item
  if (Test-Path $srcPath) {
    Copy-Item -Path $srcPath -Destination (Join-Path $stageRepo $item) -Recurse -Force
  }
}

foreach ($cleanDir in @('android\.gradle', 'android\build', 'android\app\build')) {
  $p = Join-Path $stageRepo $cleanDir
  if (Test-Path $p) { Remove-Item -Recurse -Force $p }
}

$repoZip = Join-Path $releaseDir 'BingFaXingShi-GitHub-Mobile-Repo-v1.0.0.zip'
$webZip  = Join-Path $releaseDir 'BingFaXingShi-Offline-Mobile-Web-v1.0.0.zip'
if (Test-Path $repoZip) { Remove-Item -Force $repoZip }
if (Test-Path $webZip)  { Remove-Item -Force $webZip }

# 使用 .NET ZipFile 确保 .github/workflows/release-android-apk.yml 与 .gitignore 等点文件 100% 打入发布包
[System.IO.Compression.ZipFile]::CreateFromDirectory($stageRepo, $repoZip, [System.IO.Compression.CompressionLevel]::Optimal, $false)
[System.IO.Compression.ZipFile]::CreateFromDirectory((Join-Path $root 'dist'), $webZip, [System.IO.Compression.CompressionLevel]::Optimal, $false)

# 严格遵循用后清理规范：彻底删除临时暂存目录
Remove-Item -Recurse -Force $stageRepo

# 校验 .github 流水线与 android/gradlew 均已完整打入
$z = [System.IO.Compression.ZipFile]::OpenRead($repoZip)
$hasWorkflow = ($z.Entries | Where-Object { $_.FullName -like '*release-android-apk.yml' }).Count -gt 0
$hasGradlew  = ($z.Entries | Where-Object { $_.FullName -like '*android/gradlew*' -or $_.FullName -like '*android\gradlew*' }).Count -gt 0
$totalFiles  = $z.Entries.Count
$z.Dispose()

Write-Host "Verified Repo ZIP: entries=$totalFiles hasWorkflow=$hasWorkflow hasGradlew=$hasGradlew"
Get-ChildItem $releaseDir | Select-Object Name, @{Name='SizeKB';Expression={[math]::Round($_.Length/1KB, 1)}}
