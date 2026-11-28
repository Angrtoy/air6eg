$ErrorActionPreference = "Continue"
try {
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
} catch {}

# Disable Windows Console QuickEdit so clicking the window during download never freezes curl/git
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
Write-Host " SoftBank Air6 黄金成品固件 — Windows 全自动下载与自愈刷机引导器" -ForegroundColor Cyan
Write-Host " 国内 Gitee / 阿里云高速直连 · 免装环境 · 512MB /data + 2.4GB 空间" -ForegroundColor Cyan
Write-Host "====================================================================" -ForegroundColor Cyan

$WinDir = if ($env:SystemRoot) { $env:SystemRoot } else { "C:\Windows" }
$CurlExe = if (Test-Path "$WinDir\Sysnative\curl.exe") { "$WinDir\Sysnative\curl.exe" } elseif (Test-Path "$WinDir\System32\curl.exe") { "$WinDir\System32\curl.exe" } else { "curl.exe" }
$TarExe  = if (Test-Path "$WinDir\Sysnative\tar.exe")  { "$WinDir\Sysnative\tar.exe"  } elseif (Test-Path "$WinDir\System32\tar.exe")  { "$WinDir\System32\tar.exe"  } else { "tar.exe" }

$SafePublic = if ($env:PUBLIC -and (Test-Path $env:PUBLIC)) { $env:PUBLIC } else { "C:\Users\Public" }
$ToolsRoot = Join-Path $SafePublic ".air6-tools"
New-Item -ItemType Directory -Force -Path $ToolsRoot | Out-Null

$SafeBase = if ($HOME -and ($HOME -notmatch '[^\x21-\x7E]') -and ($HOME -notmatch '\s')) {
    $HOME
} else {
    $SafePublic
}
$DestDir = Join-Path $SafeBase "air6eg"

function Fetch-SmallFile([string]$RelPath, [string]$OutFile) {
    $Parent = Split-Path -Parent $OutFile
    if (-not (Test-Path $Parent)) { New-Item -ItemType Directory -Force -Path $Parent | Out-Null }
    $TmpFile = "$OutFile.tmp"
    Remove-Item -Force $TmpFile -ErrorAction SilentlyContinue

    # 1. Domestic high-speed Gitee raw
    & $CurlExe -fsSL --connect-timeout 6 --max-time 20 "https://gitee.com/macyuo/air6eg/raw/main/$RelPath" -o $TmpFile 2>$null
    if ($LASTEXITCODE -eq 0 -and (Test-Path $TmpFile) -and (Get-Item $TmpFile).Length -gt 8) {
        Move-Item -Force $TmpFile $OutFile
        return $true
    }
    # 2. GitHub REST API raw fallback
    & $CurlExe -fsSL --connect-timeout 8 --max-time 25 -H "Accept:application/vnd.github.raw" "https://api.github.com/repos/Angrtoy/air6eg/contents/$RelPath" -o $TmpFile 2>$null
    if ($LASTEXITCODE -eq 0 -and (Test-Path $TmpFile) -and (Get-Item $TmpFile).Length -gt 8) {
        Move-Item -Force $TmpFile $OutFile
        return $true
    }
    Remove-Item -Force $TmpFile -ErrorAction SilentlyContinue
    return $false
}

function Test-RepoChecksumsAll([string]$Dir) {
    $CsFile = Join-Path $Dir "checksums.sha256"
    if (-not (Test-Path $CsFile)) { return $false }
    $Sha = [System.Security.Cryptography.SHA256]::Create()
    $Lines = [IO.File]::ReadAllLines($CsFile) | Where-Object { $_.Trim().Length -gt 0 }
    if ($Lines.Count -lt 30) { return $false }
    foreach ($ln in $Lines) {
        $p = $ln.Trim() -split '\s+', 2
        if ($p.Count -lt 2) { continue }
        $exp = $p[0].ToLowerInvariant()
        $rel = $p[1].TrimStart('*', '.', '/') -replace '/', '\'
        $f = Join-Path $Dir $rel
        if (-not (Test-Path $f)) { return $false }
        $fs = [IO.File]::OpenRead($f)
        try {
            $got = ([BitConverter]::ToString($Sha.ComputeHash($fs)) -replace '-', '').ToLowerInvariant()
        } finally { $fs.Close() }
        if ($got -ne $exp -and $rel -match '\.(sh|py)$') {
            $raw = [IO.File]::ReadAllBytes($f)
            $lf = New-Object System.Collections.Generic.List[byte] $raw.Length
            for ($i = 0; $i -lt $raw.Length; $i++) { if ($raw[$i] -ne 13) { $lf.Add($raw[$i]) } }
            $lfArr = $lf.ToArray()
            if ((([BitConverter]::ToString($Sha.ComputeHash($lfArr)) -replace '-', '').ToLowerInvariant()) -eq $exp) {
                [IO.File]::WriteAllBytes($f, $lfArr)
                $got = $exp
            }
        }
        if ($got -ne $exp) { return $false }
    }
    return $true
}

$Ready = $false
$ExpectedDaSha = "0c6a814ece13542bbdf84275c503a2c5277614c7e692e50ba031c260cc77fe11"

function Get-FileSha256Hex([string]$Path) {
    if (-not (Test-Path $Path)) { return "" }
    $s = [System.Security.Cryptography.SHA256]::Create()
    $fs = [IO.File]::OpenRead($Path)
    try {
        return ([BitConverter]::ToString($s.ComputeHash($fs)) -replace '-', '').ToLowerInvariant()
    } finally { $fs.Close() }
}

# Instant hotfix for any existing C:\Air6_SP_Flash / D:\Air6_SP_Flash directory on this PC
$PatchedSpftFlashXml = ""
foreach ($spCand in @("C:\Air6_SP_Flash", "D:\Air6_SP_Flash", "E:\Air6_SP_Flash", (Join-Path $SafePublic "Air6_SP_Flash"))) {
    $spXml = Join-Path $spCand "download_agent\flash.xml"
    $spDa  = Join-Path $spCand "download_agent\DA_BR.bin"
    if (Test-Path $spXml) {
        $spOpt = Join-Path $spCand "SPFlashTool\option.ini"
        if (Test-Path $spOpt) {
            $oTxt = [IO.File]::ReadAllText($spOpt, [System.Text.Encoding]::ASCII)
            $oNew = ($oTxt -replace "Format_All_Download\s*=\s*true", "Format_All_Download=false") -replace "Firmware_Upgrade\s*=\s*false", "Firmware_Upgrade=true"
            if ($oNew -ne $oTxt) { [IO.File]::WriteAllText($spOpt, $oNew, [System.Text.Encoding]::ASCII) }
        }
        if ((Get-FileSha256Hex $spDa) -ne $ExpectedDaSha) {
            Write-Host "`n-> 检测到现有 SP 线刷目录 ($spCand)，正在秒级更新 V6 协议兼容版 DA_BR.bin ..." -ForegroundColor Yellow
            [void](Fetch-SmallFile "tools/brom/DA_BR_patched.bin" $spDa)
            [void](Fetch-SmallFile "tools/spft/flash.xml" $spXml)
            [void](Fetch-SmallFile "tools/spft/flash.xsd" (Join-Path $spCand "download_agent\flash.xsd"))
            [void](Fetch-SmallFile "tools/spft/MT6990_AirOS_scatter.xml" (Join-Path $spCand "MT6990_AirOS_scatter.xml"))
        }
        if (((Get-FileSha256Hex $spDa) -eq $ExpectedDaSha) -and (Test-Path (Join-Path $spCand "rootfs.img")) -and (Test-Path (Join-Path $spCand "userdata_init.img"))) {
            Write-Host "[OK] SP 线刷引导代理已修复就绪: $spDa" -ForegroundColor Green
            $PatchedSpftFlashXml = $spXml
        }
    }
}

if (($args -contains "-Spft") -and (-not ($args -contains "-Force")) -and $PatchedSpftFlashXml) {
    Write-Host "`n====================================================================" -ForegroundColor Green
    Write-Host " [秒级修复完成] 无需重下镜像！SP Flash Tool V6.2124 线刷包已热更就绪！" -ForegroundColor Green
    Write-Host " 1. 打开 SPFlashToolV6.exe (V6.2124.00.000)，点击 Download-XML 右侧 choose" -ForegroundColor Cyan
    Write-Host "    重新选一次以下文件（刷新软件内存缓存的旧 DA 与分区表）：" -ForegroundColor Cyan
    Write-Host "      $PatchedSpftFlashXml" -ForegroundColor Yellow
    Write-Host " 2. 默认选【Download Only】-> 点击【Download】(若曾刷 39Wrt 提示 GPT layout change 改选【Firmware Upgrade】，严禁点 Format 页签！)" -ForegroundColor Cyan
    Write-Host " 3. 同时拔掉 12V 电源和背面 USB-A 线等 5 秒 -> 插好背面 USB-A 线 ->" -ForegroundColor Cyan
    Write-Host "    卡针顶住底部 RESET 小孔插 12V 电源 3 秒松开，即可一次走完绿勾！" -ForegroundColor Cyan
    Write-Host "====================================================================" -ForegroundColor Green
    try { Start-Process explorer.exe -ArgumentList "/select,`"$PatchedSpftFlashXml`"" } catch {}
    exit 0
}

# Fast path: if local images already exist (from prior ZIP or git clone), sync latest scripts in ~1s!
if ((Test-Path (Join-Path $DestDir "images\md1img.img.gz")) -and (Test-Path (Join-Path $DestDir "overlay\overlay_upper.tar.gz.part.00"))) {
    Write-Host "`n-> 检测到本地已下载固件包 ($DestDir)，正在秒级更新最新自愈脚本 ..." -ForegroundColor Yellow
    foreach ($rel in @(
        "checksums.sha256",
        "flash_windows.bat",
        "fin.ps1",
        "scripts/flash_windows.ps1",
        "scripts/unpack_sp_flash.ps1",
        "scripts/spft_firstboot_deploy.sh",
        "scripts/flash_unlock.sh",
        "scripts/backup_device.sh",
        "scripts/verify_golden.sh",
        "scripts/flash_remote.py",
        "manifest.json",
        "tools/airos_pro_ssh_update.air6",
        "tools/brom/DA_BR_patched.bin",
        "tools/brom/preloader.bin",
        "tools/spft/MT6990_AirOS_scatter.xml",
        "tools/spft/flash.xml",
        "tools/spft/flash.xsd",
        "tools/spft/spft_seed_hdr.bin.gz",
        "webui/air6-version.json",
        "webui/webui_out.tar.gz",
        "webui/cgi-bin/air6-api",
        "webui/ota/runtime_vault.enc",
        "webui/ota/runtime/start.sh",
        "webui/src_backend/n41_native_runner.stripped"
    )) {
        [void](Fetch-SmallFile $rel (Join-Path $DestDir ($rel -replace '/', '\')))
    }
    if (-not (Test-Path (Join-Path $DestDir "tools\adb\adb.exe"))) {
        $PtZip = Join-Path $ToolsRoot "pt_adb.zip"
        & $CurlExe -fsSL --connect-timeout 8 --max-time 30 "https://dl.google.com/android/repository/platform-tools-latest-windows.zip" -o $PtZip 2>$null
        if ($LASTEXITCODE -eq 0 -and (Test-Path $PtZip)) {
            $PtTmp = Join-Path $ToolsRoot "_pt_tmp"
            Remove-Item -Recurse -Force $PtTmp -ErrorAction SilentlyContinue
            New-Item -ItemType Directory -Force -Path $PtTmp, (Join-Path $DestDir "tools\adb") | Out-Null
            & $TarExe -xf $PtZip -C $PtTmp 2>$null
            foreach ($af in @("adb.exe", "AdbWinApi.dll", "AdbWinUsbApi.dll")) {
                $srcAf = Join-Path $PtTmp "platform-tools\$af"
                if (Test-Path $srcAf) { Copy-Item -Force $srcAf (Join-Path $DestDir "tools\adb\$af") }
            }
            Remove-Item -Recurse -Force $PtTmp, $PtZip -ErrorAction SilentlyContinue
        }
    }
    if (Test-RepoChecksumsAll $DestDir) {
        Write-Host "[OK] 本地镜像包与最新脚本 SHA-256 校验一致，免重复下载直接启动！" -ForegroundColor Green
        $Ready = $true
    }
}

function Resolve-GitExe {
    $MinGitExe = Join-Path $ToolsRoot "mingit\cmd\git.exe"
    foreach ($c in @($MinGitExe, "C:\Program Files\Git\cmd\git.exe", "C:\Program Files (x86)\Git\cmd\git.exe")) {
        if (Test-Path $c) { return $c }
    }
    $g = Get-Command git.exe -ErrorAction SilentlyContinue
    if ($g -and $g.Source -and (Test-Path $g.Source)) { return $g.Source }

    Write-Host "`n[环境准备] 正在从国内阿里云/华为云镜像获取便携版同步组件 (~33 MB，免安装) ..." -ForegroundColor Yellow
    $MinZip = Join-Path $ToolsRoot "mingit.zip"
    $MinDir = Join-Path $ToolsRoot "mingit"
    $ArchTag = if ($env:PROCESSOR_ARCHITECTURE -eq "ARM64") { "arm64" } else { "64-bit" }
    $MinUrls = @(
        "https://cdn.npmmirror.com/binaries/git-for-windows/v2.56.1.windows.1/MinGit-2.56.1-busybox-${ArchTag}.zip",
        "https://mirrors.huaweicloud.com/git-for-windows/v2.47.1.windows.1/MinGit-2.47.1-${ArchTag}.zip",
        "https://registry.npmmirror.com/-/binary/git-for-windows/v2.56.1.windows.1/MinGit-2.56.1-busybox-${ArchTag}.zip"
    )
    foreach ($mu in $MinUrls) {
        Remove-Item -Force $MinZip -ErrorAction SilentlyContinue
        & $CurlExe -fL --retry 2 --connect-timeout 8 $mu -o $MinZip
        if ($LASTEXITCODE -eq 0 -and (Test-Path $MinZip) -and (Get-Item $MinZip).Length -gt 15000000) {
            Remove-Item -Recurse -Force $MinDir -ErrorAction SilentlyContinue
            New-Item -ItemType Directory -Force -Path $MinDir | Out-Null
            & $TarExe -xf $MinZip -C $MinDir 2>$null
            if (-not (Test-Path $MinGitExe)) {
                Expand-Archive -Path $MinZip -DestinationPath $MinDir -Force -ErrorAction SilentlyContinue
            }
            Remove-Item -Force $MinZip -ErrorAction SilentlyContinue
            if (Test-Path $MinGitExe) { return $MinGitExe }
        }
    }
    return ""
}

if (-not $Ready) {
    $GitExe = Resolve-GitExe
    if ($GitExe) {
        if (Test-Path (Join-Path $DestDir ".git")) {
            Write-Host "`n-> 正在从国内 Gitee 仓库增量拉取最新镜像包 ..." -ForegroundColor Yellow
            & $GitExe -C $DestDir remote set-url origin "https://gitee.com/macyuo/air6eg.git" 2>$null
            & $GitExe -C $DestDir fetch --depth=1 --progress origin main
            if ($LASTEXITCODE -ne 0) {
                & $GitExe -C $DestDir fetch --depth=1 --progress "https://github.com/Angrtoy/air6eg.git" main
            }
            & $GitExe -C $DestDir reset --hard FETCH_HEAD
            if (Test-RepoChecksumsAll $DestDir) { $Ready = $true }
        }
        if (-not $Ready) {
            $TmpBkpSave = Join-Path $ToolsRoot "_saved_device_backups"
            Remove-Item -Recurse -Force $TmpBkpSave -ErrorAction SilentlyContinue
            if (Test-Path (Join-Path $DestDir "device_backups")) {
                Copy-Item -Path (Join-Path $DestDir "device_backups") -Destination $TmpBkpSave -Recurse -Force -ErrorAction SilentlyContinue
            }
            Remove-Item -Recurse -Force $DestDir -ErrorAction SilentlyContinue
            Write-Host "`n-> 正在从国内 Gitee 仓库高速克隆黄金刷机包至: $DestDir (~210 MB) ..." -ForegroundColor Yellow
            & $GitExe -c core.autocrlf=false clone --depth=1 --progress "https://gitee.com/macyuo/air6eg.git" $DestDir
            if ($LASTEXITCODE -eq 0 -and (Test-Path (Join-Path $DestDir "checksums.sha256"))) {
                $Ready = $true
            } else {
                Remove-Item -Recurse -Force $DestDir -ErrorAction SilentlyContinue
                & $GitExe -c core.autocrlf=false clone --depth=1 --progress "https://github.com/Angrtoy/air6eg.git" $DestDir
                if ($LASTEXITCODE -eq 0 -and (Test-Path (Join-Path $DestDir "checksums.sha256"))) { $Ready = $true }
            }
            if ($Ready -and (Test-Path $TmpBkpSave)) {
                New-Item -ItemType Directory -Force -Path (Join-Path $DestDir "device_backups") | Out-Null
                Copy-Item -Path (Join-Path $TmpBkpSave "*") -Destination (Join-Path $DestDir "device_backups") -Recurse -Force -ErrorAction SilentlyContinue
                Remove-Item -Recurse -Force $TmpBkpSave -ErrorAction SilentlyContinue
            }
        }
    }
}

# ZIP fallback (domestic proxy mirrors FIRST so Mainland China never waits 45s on github.com timeout!)
if (-not $Ready) {
    $ZipPath = Join-Path $SafeBase "air6eg_pkg.zip"
    $ExtractTmp = Join-Path $SafeBase "_air6eg_extract"
    foreach ($u in @(
        "https://ghfast.top/https://github.com/Angrtoy/air6eg/archive/refs/heads/main.zip",
        "https://gh-proxy.com/https://github.com/Angrtoy/air6eg/archive/refs/heads/main.zip",
        "https://github.com/Angrtoy/air6eg/archive/refs/heads/main.zip"
    )) {
        Write-Host "  -> 正在从高速镜像源拉取压缩包: $u" -ForegroundColor Cyan
        Remove-Item -Force $ZipPath -ErrorAction SilentlyContinue
        & $CurlExe -fL --retry 2 --connect-timeout 8 $u -o $ZipPath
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
                [void](Fetch-SmallFile "checksums.sha256" (Join-Path $DestDir "checksums.sha256"))
                $Ready = $true
                break
            }
        }
    }
}

if (-not $Ready) {
    Write-Host "`n[错误] 无法下载刷机包，请检查电脑互联网连接后重试！" -ForegroundColor Red
    Read-Host "按回车键退出"
    exit 1
}

$MainPs1 = Join-Path $DestDir "scripts\flash_windows.ps1"
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $MainPs1 @args
exit $LASTEXITCODE
