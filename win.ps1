$ErrorActionPreference = "Continue"
try {
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
} catch {}

# Disable Windows Console QuickEdit so clicking during download never pauses curl.exe
try {
    $Win32Def = @"
using System;
using System.Runtime.InteropServices;
public static class Air6BootCon {
    [DllImport("kernel32.dll")] public static extern IntPtr GetStdHandle(int n);
    [DllImport("kernel32.dll")] public static extern bool GetConsoleMode(IntPtr h, out uint m);
    [DllImport("kernel32.dll")] public static extern bool SetConsoleMode(IntPtr h, uint m);
    public static void Fix() {
        IntPtr h = GetStdHandle(-10); uint m;
        if (GetConsoleMode(h, out m)) SetConsoleMode(h, (m & ~0x0040u) | 0x0080u);
    }
}
"@
    if (-not ("Air6BootCon" -as [type])) { Add-Type -TypeDefinition $Win32Def -Language CSharp -ErrorAction SilentlyContinue }
    [Air6BootCon]::Fix()
} catch {}

Write-Host "====================================================================" -ForegroundColor Cyan
Write-Host " SoftBank Air6 黄金成品固件 — Windows 一键全自动下载与刷机引导器" -ForegroundColor Cyan
Write-Host " 免安装 Git · 免安装 Python · 支持向日葵/ToDesk 远程桌面单行执行" -ForegroundColor Cyan
Write-Host "====================================================================" -ForegroundColor Cyan

$WinDir = if ($env:SystemRoot) { $env:SystemRoot } else { "C:\Windows" }
$CurlExe = if (Test-Path "$WinDir\Sysnative\curl.exe") { "$WinDir\Sysnative\curl.exe" } elseif (Test-Path "$WinDir\System32\curl.exe") { "$WinDir\System32\curl.exe" } else { "curl.exe" }
$TarExe  = if (Test-Path "$WinDir\Sysnative\tar.exe")  { "$WinDir\Sysnative\tar.exe"  } elseif (Test-Path "$WinDir\System32\tar.exe")  { "$WinDir\System32\tar.exe"  } else { "tar.exe" }

$SafeBase = if ($HOME -and ($HOME -notmatch '[^\x21-\x7E]') -and ($HOME -notmatch '\s')) {
    $HOME
} elseif ($env:PUBLIC -and (Test-Path $env:PUBLIC)) {
    $env:PUBLIC
} else {
    "C:\Users\Public"
}
$DestDir = Join-Path $SafeBase "air6eg"

function Fetch-SmallFile([string]$RelPath, [string]$OutFile) {
    $Parent = Split-Path -Parent $OutFile
    if (-not (Test-Path $Parent)) { New-Item -ItemType Directory -Force -Path $Parent | Out-Null }
    $TmpFile = "$OutFile.tmp"
    Remove-Item -Force $TmpFile -ErrorAction SilentlyContinue

    # 1. Domestic high-speed Gitee raw
    & $CurlExe -fsSL --connect-timeout 8 --max-time 25 "https://gitee.com/macyuo/air6eg/raw/main/$RelPath" -o $TmpFile 2>$null
    if ($LASTEXITCODE -eq 0 -and (Test-Path $TmpFile) -and (Get-Item $TmpFile).Length -gt 8) {
        Move-Item -Force $TmpFile $OutFile
        return $true
    }
    # 2. GitHub REST API raw fallback
    & $CurlExe -fsSL --connect-timeout 10 --max-time 30 -H "Accept:application/vnd.github.raw" "https://api.github.com/repos/Angrtoy/air6eg/contents/$RelPath" -o $TmpFile 2>$null
    if ($LASTEXITCODE -eq 0 -and (Test-Path $TmpFile) -and (Get-Item $TmpFile).Length -gt 8) {
        Move-Item -Force $TmpFile $OutFile
        return $true
    }
    Remove-Item -Force $TmpFile -ErrorAction SilentlyContinue
    return $false
}

$HasImages = (Test-Path (Join-Path $DestDir "images\md1img.img.gz")) -and `
             (Test-Path (Join-Path $DestDir "images\rootfs.img.gz.part.00")) -and `
             (Test-Path (Join-Path $DestDir "overlay\overlay_upper.tar.gz.part.00"))

if ($HasImages) {
    Write-Host "`n-> 检测到本地已有固件包 ($DestDir)，正在秒级增量同步最新刷机脚本 ..." -ForegroundColor Yellow
    foreach ($rel in @(
        "checksums.sha256",
        "flash_windows.bat",
        "scripts/flash_windows.ps1",
        "scripts/flash_unlock.sh",
        "scripts/backup_device.sh",
        "scripts/verify_golden.sh",
        "scripts/flash_remote.py",
        "tools/airos_pro_ssh_update.air6"
    )) {
        [void](Fetch-SmallFile $rel (Join-Path $DestDir ($rel -replace '/', '\')))
    }
} else {
    Write-Host "`n-> 正在下载完整黄金刷机包至纯英文路径: $DestDir (~210 MB) ..." -ForegroundColor Yellow
    $GitCmd = Get-Command git.exe -ErrorAction SilentlyContinue
    $Downloaded = $false
    if ($GitCmd -and $GitCmd.Source) {
        Remove-Item -Recurse -Force $DestDir -ErrorAction SilentlyContinue
        & $GitCmd.Source clone --depth=1 "https://gitee.com/macyuo/air6eg.git" $DestDir
        if ($LASTEXITCODE -eq 0 -and (Test-Path (Join-Path $DestDir "checksums.sha256"))) {
            $Downloaded = $true
        } else {
            Remove-Item -Recurse -Force $DestDir -ErrorAction SilentlyContinue
            & $GitCmd.Source clone --depth=1 "https://github.com/Angrtoy/air6eg.git" $DestDir
            if ($LASTEXITCODE -eq 0 -and (Test-Path (Join-Path $DestDir "checksums.sha256"))) { $Downloaded = $true }
        }
    }

    if (-not $Downloaded) {
        $ZipPath = Join-Path $SafeBase "air6eg_pkg.zip"
        $ExtractTmp = Join-Path $SafeBase "_air6eg_extract"
        $ZipUrls = @(
            "https://github.com/Angrtoy/air6eg/archive/refs/heads/main.zip",
            "https://ghfast.top/https://github.com/Angrtoy/air6eg/archive/refs/heads/main.zip",
            "https://gh-proxy.com/https://github.com/Angrtoy/air6eg/archive/refs/heads/main.zip"
        )
        foreach ($u in $ZipUrls) {
            Write-Host "  -> 正在从镜像源拉取压缩包: $u" -ForegroundColor Cyan
            Remove-Item -Force $ZipPath -ErrorAction SilentlyContinue
            & $CurlExe -fL --retry 2 --connect-timeout 15 $u -o $ZipPath
            if ($LASTEXITCODE -eq 0 -and (Test-Path $ZipPath) -and (Get-Item $ZipPath).Length -gt 100000000) {
                Remove-Item -Recurse -Force $ExtractTmp -ErrorAction SilentlyContinue
                New-Item -ItemType Directory -Force -Path $ExtractTmp | Out-Null
                & $TarExe -xf $ZipPath -C $ExtractTmp 2>$null
                if ($LASTEXITCODE -ne 0) {
                    Expand-Archive -Path $ZipPath -DestinationPath $ExtractTmp -Force -ErrorAction SilentlyContinue
                }
                $SubDir = Get-ChildItem -Path $ExtractTmp -Directory | Select-Object -First 1
                if ($SubDir -and (Test-Path (Join-Path $SubDir.FullName "checksums.sha256"))) {
                    if (Test-Path (Join-Path $DestDir "device_backups")) {
                        Copy-Item -Path (Join-Path $DestDir "device_backups") -Destination $SubDir.FullName -Recurse -Force -ErrorAction SilentlyContinue
                    }
                    Remove-Item -Recurse -Force $DestDir -ErrorAction SilentlyContinue
                    Move-Item -Force $SubDir.FullName $DestDir
                    Remove-Item -Recurse -Force $ExtractTmp, $ZipPath -ErrorAction SilentlyContinue
                    $Downloaded = $true
                    break
                }
            }
        }
        if ($Downloaded) {
            # Always verify checksums.sha256 directly from authoritative Gitee/GitHub API
            [void](Fetch-SmallFile "checksums.sha256" (Join-Path $DestDir "checksums.sha256"))
        }
    }

    if (-not $Downloaded) {
        Write-Host "[错误] 无法下载刷机包，请检查电脑互联网连接后重试！" -ForegroundColor Red
        Read-Host "按回车键退出"
        exit 1
    }
}

$MainPs1 = Join-Path $DestDir "scripts\flash_windows.ps1"
if (-not (Test-Path $MainPs1)) {
    Write-Host "[错误] 未找到 $MainPs1 ！" -ForegroundColor Red
    Read-Host "按回车键退出"
    exit 1
}

& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $MainPs1 @args
exit $LASTEXITCODE
