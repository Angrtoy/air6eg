param(
    [string]$TargetIp = "",
    [int]$Port = 0,
    [switch]$NoReboot,
    [switch]$Spft
)

if ($Spft) {
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "unpack_sp_flash.ps1")
    exit $LASTEXITCODE
}

$ErrorActionPreference = "Continue"
try {
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
    [Console]::InputEncoding  = [System.Text.Encoding]::UTF8
} catch {}
try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
} catch {}

# 1. Disable Windows Console QuickEdit Mode (0x0040) so clicking the window NEVER freezes flashing
try {
    $Win32Def = @"
using System;
using System.Runtime.InteropServices;
public static class Air6ConFix {
    [DllImport("kernel32.dll", SetLastError = true)]
    public static extern IntPtr GetStdHandle(int nStdHandle);
    [DllImport("kernel32.dll", SetLastError = true)]
    public static extern bool GetConsoleMode(IntPtr hConsoleHandle, out uint lpMode);
    [DllImport("kernel32.dll", SetLastError = true)]
    public static extern bool SetConsoleMode(IntPtr hConsoleHandle, uint dwMode);
    public static void DisableQuickEdit() {
        IntPtr hIn = GetStdHandle(-10);
        uint mode;
        if (GetConsoleMode(hIn, out mode)) {
            mode = (mode & ~0x0040u) | 0x0080u;
            SetConsoleMode(hIn, mode);
        }
    }
}
"@
    if (-not ("Air6ConFix" -as [type])) {
        Add-Type -TypeDefinition $Win32Def -Language CSharp -ErrorAction SilentlyContinue
    }
    [Air6ConFix]::DisableQuickEdit()
} catch {}

function Pause-Exit([int]$Code = 1) {
    Write-Host ""
    try { [void](Read-Host "按回车键退出窗口") } catch {}
    exit $Code
}

# 2. Pure-ASCII workspace & tool directories (100% immune to Chinese usernames / Desktop spaces)
$OrigRepoDir = (Resolve-Path (Split-Path -Parent $PSScriptRoot)).Path
$SafePublicRoot = if ($env:PUBLIC -and (Test-Path $env:PUBLIC)) { $env:PUBLIC } else { "C:\Users\Public" }
$WorkRoot = Join-Path $SafePublicRoot ".air6-work"
New-Item -ItemType Directory -Force -Path $WorkRoot | Out-Null

$RepoDir = $OrigRepoDir
if ($OrigRepoDir -match '[^\x21-\x7E]') {
    $JuncDir = Join-Path $WorkRoot "repo_link"
    if (Test-Path $JuncDir) {
        cmd.exe /c "rmdir `"$JuncDir`"" >$null 2>&1
        Remove-Item -Recurse -Force $JuncDir -ErrorAction SilentlyContinue
    }
    cmd.exe /c "mklink /J `"$JuncDir`" `"$OrigRepoDir`"" >$null 2>&1
    if (Test-Path (Join-Path $JuncDir "checksums.sha256")) {
        $RepoDir = $JuncDir
    }
}
Set-Location $RepoDir

# 3. Locate built-in Windows tools (handles 32-bit SysWOW64 PowerShell via Sysnative)
function Find-WinTool([string]$ExeName, [string[]]$ExtraDirs = @()) {
    $WinDir = if ($env:SystemRoot) { $env:SystemRoot } else { "C:\Windows" }
    $Candidates = @(
        (Join-Path $WinDir "Sysnative\OpenSSH\$ExeName"),
        (Join-Path $WinDir "Sysnative\$ExeName"),
        (Join-Path $WinDir "System32\OpenSSH\$ExeName"),
        (Join-Path $WinDir "System32\$ExeName")
    ) + $ExtraDirs
    foreach ($c in $Candidates) {
        if ($c -and (Test-Path $c)) { return $c }
    }
    $cmd = Get-Command $ExeName -ErrorAction SilentlyContinue
    if ($cmd -and $cmd.Source) { return $cmd.Source }
    return ""
}

$GitDirs = @(
    (Join-Path $SafePublicRoot ".air6-tools\mingit\usr\bin\ssh.exe"),
    (Join-Path $SafePublicRoot ".air6-tools\mingit\mingw64\bin\ssh.exe"),
    "C:\Program Files\Git\usr\bin\ssh.exe",
    "C:\Program Files (x86)\Git\usr\bin\ssh.exe"
)
$SshExe = Find-WinTool "ssh.exe" $GitDirs
$KeygenExe = Find-WinTool "ssh-keygen.exe" @(
    (Join-Path $SafePublicRoot ".air6-tools\mingit\usr\bin\ssh-keygen.exe"),
    (Join-Path $SafePublicRoot ".air6-tools\mingit\mingw64\bin\ssh-keygen.exe"),
    "C:\Program Files\Git\usr\bin\ssh-keygen.exe",
    "C:\Program Files (x86)\Git\usr\bin\ssh-keygen.exe"
)
$TarExe = Find-WinTool "tar.exe"

if (-not $SshExe -or -not $KeygenExe) {
    Write-Host "[环境修复] 未检测到 Windows OpenSSH 客户端，正在请求管理员权限自动启用..." -ForegroundColor Yellow
    try {
        Start-Process powershell.exe -Verb RunAs -Wait -ArgumentList "-NoProfile -ExecutionPolicy Bypass -Command `"Add-WindowsCapability -Online -Name OpenSSH.Client~~~~0.0.1.0`""
    } catch {}
    $SshExe = Find-WinTool "ssh.exe" $GitDirs
    $KeygenExe = Find-WinTool "ssh-keygen.exe"
    if (-not $SshExe -or -not $KeygenExe) {
        Write-Host "[错误] 无法启用 OpenSSH (ssh.exe)。请在【设置 -> 系统 -> 可选功能】安装 OpenSSH 客户端，或安装 Git for Windows 后重试。" -ForegroundColor Red
        Pause-Exit 1
    }
}
if (-not $TarExe) {
    Write-Host "[错误] 当前系统缺少内置 tar.exe (需 Windows 10 1803 或更高版本)，建议安装 Python 3 运行 scripts\flash_remote.py。" -ForegroundColor Red
    Pause-Exit 1
}

# 4. Probe SSH legacy Dropbear compatibility flags (+ssh-rsa)
$SshCompatFlags = @()
foreach ($opt in @("HostKeyAlgorithms=+ssh-rsa", "PubkeyAcceptedAlgorithms=+ssh-rsa", "PubkeyAcceptedKeyTypes=+ssh-rsa")) {
    $p = Start-Process -FilePath $SshExe -ArgumentList @("-G", "-o", $opt, "root@127.0.0.1") -NoNewWindow -Wait -PassThru -RedirectStandardOutput (Join-Path $WorkRoot "_sshg_out.txt") -RedirectStandardError (Join-Path $WorkRoot "_sshg_err.txt")
    if ($p.ExitCode -eq 0) {
        $SshCompatFlags += "-o `"$opt`""
    }
}
Remove-Item -Force (Join-Path $WorkRoot "_sshg_*.txt") -ErrorAction SilentlyContinue
$SshCompatStr = ($SshCompatFlags -join " ")

# 5. Session SSH key in pure-ASCII directory + SID-based ACL (never breaks on localized/Chinese usernames)
$KeyDir = Join-Path $SafePublicRoot ".air6-tools"
New-Item -ItemType Directory -Force -Path $KeyDir | Out-Null
$KeyFile = Join-Path $KeyDir "air6_ed25519"
$LegacyHomeKey = Join-Path $HOME ".air6-tools\air6_ed25519"
if (-not (Test-Path $KeyFile) -and (Test-Path $LegacyHomeKey) -and (Test-Path "$LegacyHomeKey.pub")) {
    Copy-Item -Force $LegacyHomeKey $KeyFile -ErrorAction SilentlyContinue
    Copy-Item -Force "$LegacyHomeKey.pub" "$KeyFile.pub" -ErrorAction SilentlyContinue
}
if (-not (Test-Path $KeyFile) -or -not (Test-Path "$KeyFile.pub")) {
    Remove-Item -Force $KeyFile, "$KeyFile.pub" -ErrorAction SilentlyContinue
    cmd.exe /c "`"$KeygenExe`" -t ed25519 -N `"`" -f `"$KeyFile`" >NUL 2>&1"
}
try {
    $CurSid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    cmd.exe /c "icacls.exe `"$KeyFile`" /inheritance:r /grant:r `"*S-1-5-18:(F)`" `"*S-1-5-32-544:(F)`" `"*${CurSid}:(F)`" >NUL 2>&1"
} catch {}
$PubKey = (Get-Content -Raw "$KeyFile.pub" -Encoding UTF8).Trim()

Write-Host "====================================================================" -ForegroundColor Cyan
Write-Host " SoftBank Air6 黄金成品固件 — Windows 免依赖全自动一键刷机程序" -ForegroundColor Cyan
Write-Host " 特性: 自动发现网关/USB · 保护原机 IMEI/校准 · 断点/半刷状态自动自愈" -ForegroundColor Cyan
Write-Host " 官方交流 QQ 群: 1137666723" -ForegroundColor Cyan
Write-Host "====================================================================" -ForegroundColor Cyan

# 6. Pre-flight local repository SHA-256 integrity check & CRLF auto-heal
$ChecksumsPath = Join-Path $RepoDir "checksums.sha256"
if (-not (Test-Path $ChecksumsPath)) {
    Write-Host "[错误] 未找到 checksums.sha256，请确认已完整解压刷机包（切勿直接在压缩包内双击运行）！" -ForegroundColor Red
    Pause-Exit 1
}
Write-Host "`n[预检] 正在校验本地刷机包镜像 SHA-256 完整性 ..." -ForegroundColor Yellow
$Sha256Alg = [System.Security.Cryptography.SHA256]::Create()
$CsLines = [IO.File]::ReadAllLines($ChecksumsPath) | Where-Object { $_.Trim().Length -gt 0 }
$VerifiedCount = 0
foreach ($ln in $CsLines) {
    $parts = $ln.Trim() -split '\s+', 2
    if ($parts.Count -lt 2) { continue }
    $expSha = $parts[0].ToLowerInvariant()
    $relFile = $parts[1].TrimStart('*', '.', '/') -replace '/', '\'
    $fullFile = Join-Path $RepoDir $relFile
    if (-not (Test-Path $fullFile)) {
        Write-Host "[错误] 缺少刷机包文件: $relFile ，请重新完整下载解压！" -ForegroundColor Red
        Pause-Exit 1
    }
    $fs = [IO.File]::OpenRead($fullFile)
    try {
        $gotSha = ([BitConverter]::ToString($Sha256Alg.ComputeHash($fs)) -replace '-', '').ToLowerInvariant()
    } finally {
        $fs.Close()
    }
    if ($gotSha -ne $expSha -and $relFile -match '\.(sh|py)$') {
        $rawLf = [IO.File]::ReadAllBytes($fullFile)
        $lfList = New-Object System.Collections.Generic.List[byte] $rawLf.Length
        for ($i = 0; $i -lt $rawLf.Length; $i++) {
            if ($rawLf[$i] -ne 13) { $lfList.Add($rawLf[$i]) }
        }
        $lfArr = $lfList.ToArray()
        $lfSha = ([BitConverter]::ToString($Sha256Alg.ComputeHash($lfArr)) -replace '-', '').ToLowerInvariant()
        if ($lfSha -eq $expSha) {
            [IO.File]::WriteAllBytes($fullFile, $lfArr)
            $gotSha = $expSha
        }
    }
    if ($gotSha -ne $expSha) {
        Write-Host "[错误] 镜像文件损坏校验未通过: $relFile" -ForegroundColor Red
        Write-Host "       期望: $expSha`n       实际: $gotSha" -ForegroundColor Red
        Pause-Exit 1
    }
    $VerifiedCount++
}
Write-Host "[OK] 本地全部 $VerifiedCount 个固件与组件 SHA-256 校验 100% 通过！" -ForegroundColor Green

# Helper: Execute POSIX sh code on router via pure-LF temp file (zero cmd/PowerShell quoting bugs)
function Invoke-Air6Sh {
    param(
        [string]$Ip,
        [int]$SshPort,
        [string]$ShScript,
        [switch]$BatchMode,
        [switch]$CaptureOutput,
        [int]$ConnectTimeout = 8
    )
    $LfBytes = [System.Text.Encoding]::UTF8.GetBytes(($ShScript -replace "`r`n", "`n"))
    $TmpSh = Join-Path $WorkRoot "_remote_cmd.sh"
    $TmpBat = Join-Path $WorkRoot "_run_ssh.bat"
    $TmpOut = Join-Path $WorkRoot "_ssh_stdout.txt"
    [IO.File]::WriteAllBytes($TmpSh, $LfBytes)

    $BatchOpt = if ($BatchMode) { "-o BatchMode=yes" } else { "" }
    $Redir = if ($CaptureOutput) { "> `"$TmpOut`" 2>&1" } else { "" }
    $BatBody = "@`"$SshExe`" -T -p $SshPort -o StrictHostKeyChecking=no -o UserKnownHostsFile=NUL -o LogLevel=ERROR -o ConnectTimeout=$ConnectTimeout -o ServerAliveInterval=10 $SshCompatStr $BatchOpt -i `"$KeyFile`" root@$Ip sh < `"$TmpSh`" $Redir`r`n"
    [IO.File]::WriteAllText($TmpBat, $BatBody, [System.Text.Encoding]::ASCII)

    Remove-Item -Force $TmpOut -ErrorAction SilentlyContinue
    & cmd.exe /c "`"$TmpBat`""
    $rc = $LASTEXITCODE
    $outText = ""
    if ($CaptureOutput -and (Test-Path $TmpOut)) {
        $outText = [IO.File]::ReadAllText($TmpOut, [System.Text.Encoding]::UTF8)
    }
    Remove-Item -Force $TmpSh, $TmpBat, $TmpOut -ErrorAction SilentlyContinue
    return @{ ExitCode = $rc; Output = $outText }
}

function Test-TcpPort([string]$HostIp, [int]$PortNum, [int]$TimeoutMs = 850) {
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $ar = $client.BeginConnect($HostIp, $PortNum, $null, $null)
        if ($ar.AsyncWaitHandle.WaitOne($TimeoutMs, $false) -and $client.Connected) {
            $client.EndConnect($ar)
            return $true
        }
    } catch {} finally {
        try { $client.Close() } catch {}
    }
    return $false
}

# Helper: Try unlocking older sealed AirOS Pro via local HTTP OTA endpoint if SSH :22 is closed
function Try-UnlockOlderAirOsHttp([string]$Ip) {
    $OtaPkg = Join-Path $RepoDir "tools\airos_pro_ssh_update.air6"
    if (-not (Test-Path $OtaPkg) -or -not (Test-TcpPort $Ip 80 800)) { return $false }
    $NeedAuth = $false
    $IsAirOs = $false
    try {
        $resp = Invoke-WebRequest -Uri "http://$Ip/cgi-bin/air6-api?action=ota_status" -UseBasicParsing -TimeoutSec 3 -ErrorAction Stop
        if ($resp.Content -match '"ok"' -or $resp.Content -match '"current"') { $IsAirOs = $true }
    } catch {
        if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 401) {
            $IsAirOs = $true
            $NeedAuth = $true
        }
    }
    if (-not $IsAirOs) { return $false }

    Write-Host "`n[自动开启 SSH] 检测到 $Ip 运行旧版未开 SSH 的 AirOS Pro，正在自动升级打开 SSH (:22) ..." -ForegroundColor Cyan
    $Headers = @{ "X-Filename" = "airos_pro_ssh_update.air6" }
    for ($try = 0; $try -lt 3; $try++) {
        if ($NeedAuth -and -not $Headers.ContainsKey("X-Air6-Session")) {
            $pwd = Read-Host "  请输入 $Ip 的网页后台管理密码"
            if ([string]::IsNullOrWhiteSpace($pwd)) { continue }
            try {
                $lbody = [System.Text.Encoding]::UTF8.GetBytes((@{ password = $pwd } | ConvertTo-Json -Compress))
                $lresp = Invoke-WebRequest -Uri "http://$Ip/cgi-bin/air6-api?action=auth_login" -Method POST -Body $lbody -ContentType "application/json" -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
                $ljson = $lresp.Content | ConvertFrom-Json
                if ($ljson.sessionToken) { $Headers["X-Air6-Session"] = $ljson.sessionToken }
            } catch {
                Write-Host "  [提示] 网页密码不正确，请重试。" -ForegroundColor Yellow
                continue
            }
        }
        try {
            $pkgBytes = [IO.File]::ReadAllBytes($OtaPkg)
            $uresp = Invoke-WebRequest -Uri "http://$Ip/cgi-bin/air6-ota-upload" -Method POST -Body $pkgBytes -ContentType "application/octet-stream" -Headers $Headers -UseBasicParsing -TimeoutSec 45 -ErrorAction Stop
            if ($uresp.Content -match '"ok"\s*:\s*true') {
                for ($w = 0; $w -lt 12; $w++) {
                    if (Test-TcpPort $Ip 22 900) { return $true }
                    Start-Sleep -Seconds 1
                }
            }
        } catch {
            if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 401) {
                $NeedAuth = $true
                $Headers.Remove("X-Air6-Session")
                continue
            }
            break
        }
    }
    return $false
}

# Helper: Try USB-A ADB direct tunnel if adb.exe is present
function Try-DiscoverUsbAdb {
    $LocalApp = if ($env:LOCALAPPDATA) { $env:LOCALAPPDATA } else { "C:\" }
    $AdbExe = Find-WinTool "adb.exe" @(
        (Join-Path $RepoDir "tools\adb\adb.exe"),
        (Join-Path $LocalApp "Android\Sdk\platform-tools\adb.exe")
    )
    if (-not $AdbExe) { return $null }
    $adbOut = & $AdbExe devices 2>$null
    foreach ($line in ($adbOut -split "`r?`n" | Select-Object -Skip 1)) {
        if ($line -match '^(\S+)\s+device\b') {
            $ser = $Matches[1]
            $prep = "grep -qx 'PARTNAME=qraw' /sys/class/block/mmcblk0p42/uevent 2>/dev/null && { /etc/init.d/switch_otg_daemon stop >/dev/null 2>&1 || true; killall switch_otg_daemon >/dev/null 2>&1 || true; } && { passwd -u root >/dev/null 2>&1 || true; } && { pidof dropbear >/dev/null 2>&1 || /etc/init.d/dropbear start >/dev/null 2>&1 || /usr/sbin/dropbear -p 22 >/dev/null 2>&1 || true; } && mkdir -p /etc/dropbear && chmod 700 /etc/dropbear && (grep -qxF '$PubKey' /etc/dropbear/authorized_keys 2>/dev/null || printf '%s\n' '$PubKey' >> /etc/dropbear/authorized_keys) && chmod 600 /etc/dropbear/authorized_keys && echo AIR6_ADB_OK"
            $chk = & $AdbExe -s $ser shell $prep 2>$null
            if (($chk -join "`n") -match "AIR6_ADB_OK") {
                & $AdbExe -s $ser forward tcp:2223 tcp:22 >$null 2>&1
                $v = Invoke-Air6Sh -Ip "127.0.0.1" -SshPort 2223 -ShScript "grep -qx 'PARTNAME=qraw' /sys/class/block/mmcblk0p42/uevent 2>/dev/null && echo AIR6_OK" -BatchMode -CaptureOutput
                if ($v.ExitCode -eq 0 -and $v.Output -match "AIR6_OK") {
                    Write-Host "[USB ADB] 已通过 USB 数据线直连 Air6 ($ser) 并建立免密刷机通道！" -ForegroundColor Green
                    return @{ Ip = "127.0.0.1"; Port = 2223 }
                }
            }
        }
    }
    return $null
}

function Get-CandidateIps([string]$ExplicitIp) {
    if (-not [string]::IsNullOrWhiteSpace($ExplicitIp)) { return @($ExplicitIp.Trim()) }
    $list = New-Object System.Collections.Generic.List[string]
    $addIp = {
        param([string]$s)
        if ([string]::IsNullOrWhiteSpace($s)) { return }
        $s = $s.Trim()
        if ($s -notmatch '^\d{1,3}(\.\d{1,3}){3}$') { return }
        if ($s -match '^(127\.|0\.|169\.254\.|224\.|239\.|255\.)') { return }
        if (-not $list.Contains($s)) { $list.Add($s) }
    }

    # Prioritize standard Air6 LAN addresses before generic home gateways (192.168.1.1)
    foreach ($p in @("192.168.3.1", "192.168.1.100", "192.168.11.1")) { & $addIp $p }
    try {
        $ipcfg = cmd.exe /c "ipconfig" 2>$null
        foreach ($ln in $ipcfg) {
            if ($ln -match '(?:Gateway|网关)[ .:]+(\d+\.\d+\.\d+\.\d+)') { & $addIp $Matches[1] }
            if ($ln -match 'IPv4[^:]*:\s*(\d+\.\d+\.\d+\.\d+)') {
                $lip = $Matches[1]
                $oct = $lip -split '\.'
                if ($oct.Count -eq 4 -and $lip -match '^(192\.168\.|10\.|172\.)') {
                    $gw = "$($oct[0]).$($oct[1]).$($oct[2]).1"
                    if ($gw -ne $lip) { & $addIp $gw }
                    if ("$($oct[0]).$($oct[1]).$($oct[2])" -eq "192.168.1" -and $lip -ne "192.168.1.100") {
                        & $addIp "192.168.1.100"
                    }
                }
            }
        }
    } catch {}
    foreach ($d in @("192.168.1.1", "192.168.2.1", "192.168.6.1", "192.168.8.1", "192.168.10.1", "192.168.31.1", "192.168.50.1")) {
        & $addIp $d
    }
    return $list.ToArray()
}

function Register-And-VerifyAir6([string]$Ip, [int]$P) {
    # Fast check if key OR interrupted RAMROOT already works without password
    $fastProbe = @"
if grep -qx 'PARTNAME=qraw' /sys/class/block/mmcblk0p42/uevent 2>/dev/null; then
    echo AIR6_VERIFIED
fi
"@
    $rFast = Invoke-Air6Sh -Ip $Ip -SshPort $P -ShScript $fastProbe -BatchMode -CaptureOutput -ConnectTimeout 5
    if ($rFast.ExitCode -eq 0 -and $rFast.Output -match "AIR6_VERIFIED") {
        # Ensure key is persisted if /etc/dropbear is writable
        $ensureKey = "passwd -u root 2>/dev/null || true; mkdir -p /etc/dropbear 2>/dev/null && chmod 700 /etc/dropbear 2>/dev/null && (grep -qxF '$PubKey' /etc/dropbear/authorized_keys 2>/dev/null || printf '%s\n' '$PubKey' >> /etc/dropbear/authorized_keys) 2>/dev/null && chmod 600 /etc/dropbear/authorized_keys 2>/dev/null || true"
        [void](Invoke-Air6Sh -Ip $Ip -SshPort $P -ShScript $ensureKey -BatchMode -CaptureOutput -ConnectTimeout 5)
        return $true
    }

    Write-Host "  -> 检测到开放端口 ${Ip}:${P}，正在校验是否为 SoftBank Air6 (若提示输密码仅需输入一次) ..." -ForegroundColor Cyan
    $initSetup = @"
grep -qx 'PARTNAME=qraw' /sys/class/block/mmcblk0p42/uevent 2>/dev/null || exit 42
rm -rf /overlay/upper_new 2>/dev/null || true
awk '`$2=="/data"{f=1} END{exit !f}' /proc/mounts 2>/dev/null || rm -rf /data 2>/dev/null || true
passwd -u root 2>/dev/null || true
mkdir -p /etc/dropbear 2>/dev/null || true
chmod 700 /etc/dropbear 2>/dev/null || true
grep -qxF '$PubKey' /etc/dropbear/authorized_keys 2>/dev/null || printf '%s\n' '$PubKey' >> /etc/dropbear/authorized_keys 2>/dev/null || true
chmod 600 /etc/dropbear/authorized_keys 2>/dev/null || true
echo AIR6_KEY_READY
"@
    $rInit = Invoke-Air6Sh -Ip $Ip -SshPort $P -ShScript $initSetup
    if ($rInit.ExitCode -eq 42) {
        Write-Host "  [自动跳过] ${Ip}:${P} 不是 SoftBank Air6 (可能是光猫或上级路由器)。" -ForegroundColor DarkGray
        return $false
    }
    $rChk = Invoke-Air6Sh -Ip $Ip -SshPort $P -ShScript $fastProbe -BatchMode -CaptureOutput -ConnectTimeout 6
    return ($rChk.ExitCode -eq 0 -and $rChk.Output -match "AIR6_VERIFIED")
}

# 7. Auto-Discover Target Air6
$Conn = $null
$ScanPorts = if ($Port -gt 0) { @($Port) } else { @(22, 2222) }
Write-Host "`n[0/4] 正在自动扫描待刷 SoftBank Air6 (网口多网段网关 / 192.168.3.1 / 192.168.1.100 / USB) ..." -ForegroundColor Yellow

$WaitDeadline = (Get-Date).AddSeconds(45)
while ($null -eq $Conn) {
    if ([string]::IsNullOrWhiteSpace($TargetIp)) {
        $adbHit = Try-DiscoverUsbAdb
        if ($null -ne $adbHit) { $Conn = $adbHit; break }
    }

    $CandIps = Get-CandidateIps $TargetIp
    $Tasks = @()
    foreach ($ip in $CandIps) {
        foreach ($p in $ScanPorts) {
            $cli = New-Object System.Net.Sockets.TcpClient
            $ar = $null
            try { $ar = $cli.BeginConnect($ip, $p, $null, $null) } catch {}
            $Tasks += @{ Ip = $ip; Port = $p; Client = $cli; Async = $ar }
        }
    }
    Start-Sleep -Milliseconds 850
    $OpenList = @()
    foreach ($t in $Tasks) {
        try {
            if ($t.Async -and $t.Async.IsCompleted -and $t.Client.Connected) {
                $t.Client.EndConnect($t.Async)
                $OpenList += @{ Ip = $t.Ip; Port = $t.Port }
            }
        } catch {} finally {
            try { $t.Client.Close() } catch {}
        }
    }

    foreach ($o in $OpenList) {
        if (Register-And-VerifyAir6 $o.Ip $o.Port) {
            $Conn = $o
            break
        }
    }
    if ($null -ne $Conn) { break }

    foreach ($ip in $CandIps) {
        if ((Try-UnlockOlderAirOsHttp $ip) -and (Register-And-VerifyAir6 $ip 22)) {
            $Conn = @{ Ip = $ip; Port = 22 }
            break
        }
    }
    if ($null -ne $Conn) { break }

    if ((Get-Date) -ge $WaitDeadline) {
        Write-Host "`n[提示] 暂未自动扫到已开启 SSH/ADB 的 Air6 (已扫描: $($CandIps -join ', '))。" -ForegroundColor Yellow
        Write-Host "  - 若是【已改机 OpenWrt/QWRT】：请插好背面黄色 LAN 网线，直接按回车继续扫描（或手动输入路由器 IP）；" -ForegroundColor Yellow
        Write-Host "  - 若是【日版软银原厂未改机 / 救砖】：请输入 S 回车，一键生成 C:\Air6_SP_Flash 官方 SP Flash Tool V6 线刷包！" -ForegroundColor Cyan
        $Manual = Read-Host "请按回车继续扫描 / 输入路由器 IP / 输入 S 生成 SP 线刷包"
        if ($Manual -and $Manual.Trim().ToUpperInvariant() -eq "S") {
            & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "unpack_sp_flash.ps1")
            exit $LASTEXITCODE
        }
        if (-not [string]::IsNullOrWhiteSpace($Manual)) {
            $TargetIp = $Manual.Trim()
        }
        $WaitDeadline = (Get-Date).AddSeconds(25)
        continue
    }
    Write-Host "  -> 正在等待路由器开机或网口协商连接 ..." -ForegroundColor DarkGray
    Start-Sleep -Seconds 2
}

$TargetIp = $Conn.Ip
$TargetPort = $Conn.Port

$CidProbe = Invoke-Air6Sh -Ip $TargetIp -SshPort $TargetPort -ShScript "tr -d '\r\n \t' < /sys/block/mmcblk0/device/cid 2>/dev/null || echo air6" -BatchMode -CaptureOutput
$CidRaw = ($CidProbe.Output -split "`r?`n" | Select-Object -First 1).Trim().ToLowerInvariant()
$CidShort = if ($CidRaw.Length -ge 8) { $CidRaw.Substring(0, 8) } else { "air6unit" }
Write-Host "[已连接] 已锁定目标 SoftBank Air6: root@${TargetIp}:${TargetPort} (硬件标识: $CidShort)" -ForegroundColor Green

# 8. Auto-detect & complete interrupted Stage-5 RAM state (if a prior run stopped before writing mmcblk0p43 + misc)
$Stage5CheckSh = @"
RR=""
for d in /tmp/_ramroot_*; do
    if [ -x "`$d/busybox" ] && [ -x "`$d/mke2fs" ] && [ -e "`$d/libpam.so.0" ]; then
        if "`$d/libc.so" --library-path "`$d" "`$d/busybox" true 2>/dev/null; then
            RR="`$d"
        fi
    fi
done
SOV=""; for d in /tmp/_stage_ov_*; do [ -d "`$d/upper" ] && SOV="`$d"; done
SDA=""; for d in /tmp/_stage_data_*; do [ -f "`$d/NL06_001_patched" ] && SDA="`$d"; done
MSC=""; for f in /tmp/_golden_misc_*.raw; do [ -f "`$f" ] && MSC="`$f"; done
if [ -n "`$RR" ] && [ -n "`$SOV" ] && [ -n "`$SDA" ] && [ -n "`$MSC" ]; then
    echo "RESUME_STAGE5_READY|`$RR|`$SOV|`$SDA|`$MSC"
else
    echo "NORMAL_FLASH"
fi
"@
$S5State = Invoke-Air6Sh -Ip $TargetIp -SshPort $TargetPort -ShScript $Stage5CheckSh -BatchMode -CaptureOutput

if ($S5State.Output -match "RESUME_STAGE5_READY") {
    Write-Host "`n[断点自愈] 检测到上次刷机已完成固件写入并在内存暂存阶段 5 数据，正在 20 秒内自动完成原子收尾与重启 ..." -ForegroundColor Cyan
    $ResumeSh = @"
RR=""
for d in /tmp/_ramroot_*; do
    if [ -x "`$d/busybox" ] && [ -x "`$d/mke2fs" ] && [ -e "`$d/libpam.so.0" ]; then RR="`$d"; fi
done
SOV=""; for d in /tmp/_stage_ov_*; do [ -d "`$d/upper" ] && SOV="`$d"; done
SDA=""; for d in /tmp/_stage_data_*; do [ -f "`$d/NL06_001_patched" ] && SDA="`$d"; done
MSC=""; for f in /tmp/_golden_misc_*.raw; do [ -f "`$f" ] && MSC="`$f"; done
RFS=""; for f in /tmp/_golden_rootfs_*.raw; do [ -f "`$f" ] && RFS="`$f"; done
BB="`$RR/libc.so --library-path `$RR `$RR/busybox"
MKE="`$RR/libc.so --library-path `$RR `$RR/mke2fs"
UD_PART="mmcblk0p43"
grep -qx "PARTNAME=user_data" /sys/class/block/mmcblk0p44/uevent 2>/dev/null && UD_PART="mmcblk0p44"
for rpart in mmcblk0 mmcblk0p1 mmcblk0p26 mmcblk0p39 "`$UD_PART"; do
    echo 0 > "/sys/class/block/`$rpart/force_ro" 2>/dev/null || true
done
for x in /tmp/_ramroot_* /tmp/_stage_ov_* /tmp/_stage_data_* /tmp/_golden_misc_* /tmp/air6_golden_pkg; do
    if [ "`$x" != "`$RR" ] && [ "`$x" != "`$SOV" ] && [ "`$x" != "`$SDA" ] && [ "`$x" != "`$MSC" ]; then
        `$BB rm -rf "`$x" 2>/dev/null || true
    fi
done
read P43S < "/sys/class/block/`$UD_PART/size"
WBLK=`$(( (P43S - 1048576) / 8 ))
echo "  -> [1/3] 写入 512MB /data 分区 ..."
`$BB rm -f /tmp/_d.img /tmp/_o.img
`$BB dd if=/dev/zero of=/tmp/_d.img bs=1048576 seek=512 count=0 2>/dev/null || exit 11
`$MKE -t ext4 -F -q -b 4096 -O ^orphan_file -E nodiscard -L user_data -d "`$SDA" /tmp/_d.img 131072 || exit 12
`$BB dd if=/tmp/_d.img of="/dev/`$UD_PART" bs=1048576 count=512 conv=fsync 2>/dev/null || exit 13
`$BB rm -rf /tmp/_d.img "`$SDA"
echo "  -> [2/3] 写入 /overlay 满容量系统配置 (约 15~20 秒) ..."
`$BB dd if=/dev/zero of=/tmp/_o.img bs=4096 seek="`$WBLK" count=0 2>/dev/null || exit 14
`$MKE -t ext4 -F -q -b 4096 -O ^orphan_file -E nodiscard -L rootfs_data -d "`$SOV" /tmp/_o.img "`$WBLK" || exit 15
`$BB rm -rf "`$SOV"
`$BB dd if=/tmp/_o.img of="/dev/`$UD_PART" bs=1048576 seek=512 conv=fsync 2>/dev/null || exit 16
`$BB rm -f /tmp/_o.img
if [ "`$UD_PART" = "mmcblk0p44" ] && [ -f "`$RR/norm_gpt.sh" ]; then `$BB sh "`$RR/norm_gpt.sh" /dev/mmcblk0 "`$BB"; fi
if [ -n "`$RFS" ] && [ -f "`$RFS" ]; then
    for rdev in /dev/mmcblk0p26 /dev/mmcblk0p39; do
        `$BB dd if="`$RFS" of="`$rdev" bs=1048576 conv=fsync 2>/dev/null || true
    done
    `$BB rm -f "`$RFS"
fi
echo "  -> [3/3] 写入 misc 引导槽位控制并触发硬重启 ..."
`$BB dd if="`$MSC" of=/dev/mmcblk0p1 bs=524288 conv=fsync 2>/dev/null || exit 17
echo "===AIR6_FLASH_ALL_OK==="
`$BB sync
`$BB sleep 2
`$BB reboot -f || { echo s > /proc/sysrq-trigger 2>/dev/null; echo b > /proc/sysrq-trigger 2>/dev/null; }
"@
    $rRes = Invoke-Air6Sh -Ip $TargetIp -SshPort $TargetPort -ShScript $ResumeSh
    if ($rRes.ExitCode -ne 0 -and $rRes.ExitCode -ne 255) {
        Write-Host "[错误] 断点收尾返回异常码: $($rRes.ExitCode)" -ForegroundColor Red
        Pause-Exit $rRes.ExitCode
    }
} else {
    # 9. Step [1/4]: Mandatory Per-Unit Factory Identity & Calibration Backup
    Write-Host "`n[1/4] 正在备份本机唯一 IMEI / 5G 射频校准 / MAC 分区至电脑 ..." -ForegroundColor Yellow
    $Ts = Get-Date -Format "yyyyMMdd_HHmmss"
    $SafeIpTag = $TargetIp -replace '[^0-9.]', '_'
    $BkpName = "air6_${CidShort}_${SafeIpTag}_${Ts}"
    $WorkBkpDir = Join-Path $WorkRoot $BkpName
    $DestBkpDir = Join-Path $OrigRepoDir "device_backups\$BkpName"
    New-Item -ItemType Directory -Force -Path $WorkBkpDir | Out-Null
    New-Item -ItemType Directory -Force -Path $DestBkpDir | Out-Null

    $BkpScriptLf = ([IO.File]::ReadAllText((Join-Path $RepoDir "scripts\backup_device.sh"), [System.Text.Encoding]::UTF8) -replace "`r`n", "`n")
    $RunBkpSh = @"
set -e
rm -rf /tmp/_air6_bkp /overlay/upper_new 2>/dev/null || true
awk '`$2=="/data"{f=1} END{exit !f}' /proc/mounts 2>/dev/null || rm -rf /data 2>/dev/null || true
mkdir -p /tmp/_air6_bkp
cat << 'EOF_AIR6_BKP_SCRIPT' > /tmp/_bkp.sh
$BkpScriptLf
EOF_AIR6_BKP_SCRIPT
sh /tmp/_bkp.sh /tmp/_air6_bkp --auto
"@
    $bkpRes = Invoke-Air6Sh -Ip $TargetIp -SshPort $TargetPort -ShScript $RunBkpSh
    if ($bkpRes.ExitCode -ne 0) {
        Write-Host "[错误] 路由器端执行本机校准备份失败，已安全中止（未修改任何分区）！" -ForegroundColor Red
        Pause-Exit 1
    }

    $BkpTar = Join-Path $WorkBkpDir "factory_backup.tar"
    $PullBat = Join-Path $WorkRoot "_pull_bkp.bat"
    $PullLine = "@`"$SshExe`" -T -p $TargetPort -o StrictHostKeyChecking=no -o UserKnownHostsFile=NUL -o LogLevel=ERROR -o ServerAliveInterval=10 $SshCompatStr -o BatchMode=yes -i `"$KeyFile`" root@$TargetIp `"tar -cf - -C /tmp/_air6_bkp .`" > `"$BkpTar`"`r`n"
    [IO.File]::WriteAllText($PullBat, $PullLine, [System.Text.Encoding]::ASCII)
    & cmd.exe /c "`"$PullBat`""
    $pullRc = $LASTEXITCODE
    Remove-Item -Force $PullBat -ErrorAction SilentlyContinue

    if ($pullRc -ne 0 -or -not (Test-Path $BkpTar) -or (Get-Item $BkpTar).Length -lt 10240) {
        Write-Host "[错误] 拉取备份归档至电脑失败，已安全中止（未修改任何分区）！" -ForegroundColor Red
        Pause-Exit 1
    }
    cmd.exe /c "`"$TarExe`" -xf `"$BkpTar`" -C `"$WorkBkpDir`" >NUL 2>&1"
    Remove-Item -Force $BkpTar -ErrorAction SilentlyContinue
    if (-not (Test-Path (Join-Path $WorkBkpDir "nvdata_orig.img.gz"))) {
        Write-Host "[错误] 备份完整性检查未找到 nvdata_orig.img.gz，已安全中止！" -ForegroundColor Red
        Pause-Exit 1
    }
    Copy-Item -Path (Join-Path $WorkBkpDir "*") -Destination $DestBkpDir -Recurse -Force
    Remove-Item -Recurse -Force $WorkBkpDir -ErrorAction SilentlyContinue
    [void](Invoke-Air6Sh -Ip $TargetIp -SshPort $TargetPort -ShScript "rm -rf /tmp/_air6_bkp /tmp/_bkp.sh" -BatchMode)
    Write-Host "[OK] 本机唯一校准与 IMEI 备份已永久保存至: $DestBkpDir" -ForegroundColor Green

    # 10. Step [2/4]: Smart RAM Disk Prep & Package Upload
    Write-Host "`n[2/4] 正在准备路由器内存盘并同步黄金刷机包 (/tmp/air6_golden_pkg) ..." -ForegroundColor Yellow
    $CacheChk = Invoke-Air6Sh -Ip $TargetIp -SshPort $TargetPort -ShScript "[ -f /tmp/air6_golden_pkg/images/md1img.img.gz ] && [ -f /tmp/air6_golden_pkg/images/rootfs.img.gz.part.00 ] && [ -f /tmp/air6_golden_pkg/overlay/overlay_upper.tar.gz.part.00 ] && echo CACHE_OK" -BatchMode -CaptureOutput
    $PushBat = Join-Path $WorkRoot "_push_pkg.bat"

    if ($CacheChk.ExitCode -eq 0 -and $CacheChk.Output -match "CACHE_OK") {
        Write-Host "  [秒传] 检测到路由器内存盘已缓存完整镜像，仅增量同步最新刷机脚本 ..." -ForegroundColor Cyan
        $PushCmd = "@`"$TarExe`" --format=ustar -cf - -C `"$RepoDir`" checksums.sha256 manifest.json scripts webui/cgi-bin webui/ota webui/webui_out.tar.gz webui/air6-version.json webui/src_backend/n41_native_runner.stripped | `"$SshExe`" -T -p $TargetPort -o StrictHostKeyChecking=no -o UserKnownHostsFile=NUL -o LogLevel=ERROR -o ServerAliveInterval=10 $SshCompatStr -o BatchMode=yes -i `"$KeyFile`" root@$TargetIp `"tar -xf - -C /tmp/air6_golden_pkg`"`r`n"
    } else {
        $PrepSh = @"
for svc in openclash mihomo nikki passwall passwall2 homeproxy adguardhome dockerd samba4 minidlna aria2 transmission qbittorrent homebox; do
    [ -x "/etc/init.d/`$svc" ] && "/etc/init.d/`$svc" stop >/dev/null 2>&1 || true
done
rm -rf /tmp/air6_golden_pkg /tmp/air6_open_pkg /tmp/air6_factory_backup /tmp/_air6_bkp /tmp/_ramroot_* /tmp/_stage_* /tmp/_golden_* /tmp/_open_* /tmp/_rom_tools_* /tmp/luci-modulecache /tmp/*.ipk 2>/dev/null || true
mount -o remount,size=85% /tmp 2>/dev/null || true
mkdir -p /tmp/air6_golden_pkg
"@
        [void](Invoke-Air6Sh -Ip $TargetIp -SshPort $TargetPort -ShScript $PrepSh -BatchMode)
        $PushCmd = "@`"$TarExe`" --format=ustar -cf - -C `"$RepoDir`" checksums.sha256 manifest.json images nvdata_patch overlay scripts webui/cgi-bin webui/ota webui/webui_out.tar.gz webui/air6-version.json webui/src_backend/n41_native_runner.stripped | `"$SshExe`" -T -p $TargetPort -o StrictHostKeyChecking=no -o UserKnownHostsFile=NUL -o LogLevel=ERROR -o ServerAliveInterval=10 $SshCompatStr -o BatchMode=yes -i `"$KeyFile`" root@$TargetIp `"tar -xf - -C /tmp/air6_golden_pkg`"`r`n"
    }
    [IO.File]::WriteAllText($PushBat, $PushCmd, [System.Text.Encoding]::ASCII)
    & cmd.exe /c "`"$PushBat`""
    $pushRc = $LASTEXITCODE
    Remove-Item -Force $PushBat -ErrorAction SilentlyContinue
    if ($pushRc -ne 0) {
        Write-Host "[错误] 上传刷机包至路由器内存盘失败 (退出码: $pushRc)！" -ForegroundColor Red
        Pause-Exit 1
    }
    Write-Host "[OK] 刷机包同步完成！" -ForegroundColor Green

    # 11. Step [3/4]: Execute Full SHA-256 Verification & Dual-Slot Atomic Flash
    Write-Host "`n[3/4] 正在启动全量 SHA-256 校验与双槽位原子刷写 (约 60~90 秒，请勿断电) ..." -ForegroundColor Yellow
    $ExtraFlags = "--yes --skip-backup"
    if ($NoReboot) { $ExtraFlags += " --no-reboot" }
    $RunFlashSh = @"
rm -f /tmp/air6_golden_pkg/scripts/*.ps1 2>/dev/null || true
for f in /tmp/air6_golden_pkg/checksums.sha256 /tmp/air6_golden_pkg/scripts/*.sh /tmp/air6_golden_pkg/scripts/*.py; do
    [ -f "`$f" ] || continue
    tr -d '\r' < "`$f" > "`${f}.lf" && mv -f "`${f}.lf" "`$f"
done
chmod +x /tmp/air6_golden_pkg/scripts/*.sh
sh /tmp/air6_golden_pkg/scripts/flash_unlock.sh $ExtraFlags
"@
    $flashRes = Invoke-Air6Sh -Ip $TargetIp -SshPort $TargetPort -ShScript $RunFlashSh -BatchMode
    if ($flashRes.ExitCode -ne 0 -and $flashRes.ExitCode -ne 255) {
        Write-Host "`n[错误] 刷机脚本异常退出 (返回码: $($flashRes.ExitCode))，尚未切换引导槽位，可重新双击本脚本自动续刷！" -ForegroundColor Red
        Pause-Exit $flashRes.ExitCode
    }
}

if ($NoReboot) {
    Write-Host "`n[完成] 已按 --NoReboot 完成刷写，请手动重启路由器生效。" -ForegroundColor Green
    Pause-Exit 0
}

# 12. Step [4/4]: Post-Reboot Auto-Verification, Self-Heal & Read-Only NIC Check
Write-Host "`n[4/4] 路由器正在硬重启进入新固件，自动等待上线并执行自检 (约 55~95 秒) ..." -ForegroundColor Yellow
Start-Sleep -Seconds 25
$VerifyDeadline = (Get-Date).AddSeconds(85)
$OnlineIp = ""
$OnlineViaAdb = $false
while ((Get-Date) -lt $VerifyDeadline) {
    foreach ($vip in @("192.168.1.100", "192.168.3.1")) {
        if (Test-TcpPort $vip 80 1200) {
            try {
                $r = Invoke-WebRequest -Uri "http://$vip/cgi-bin/air6-api?action=ota_status" -UseBasicParsing -TimeoutSec 4 -ErrorAction Stop
                if ($r.Content -match '"ok"\s*:\s*true') {
                    $OnlineIp = $vip
                    break
                }
            } catch {
                if ($_.Exception.Response) { $OnlineIp = $vip; break }
            }
        }
    }
    if ($OnlineIp) { break }
    if ($TargetIp -eq "127.0.0.1") {
        $adbPost = Try-DiscoverUsbAdb
        if ($null -ne $adbPost) {
            $OnlineIp = "127.0.0.1"
            $OnlineViaAdb = $true
            break
        }
    }
    Start-Sleep -Seconds 3
}

$HealPort = if ($OnlineViaAdb) { 2223 } else { 22 }
if ($OnlineIp -and (Test-TcpPort $OnlineIp $HealPort 1500)) {
    $PostHealSh = @"
rm -f /data/air6-nr/disabled /etc/air6-nr.disabled 2>/dev/null || true
if uci -q get network.lan_compat >/dev/null 2>&1; then
    if ! uci -q get firewall.@zone[0].network 2>/dev/null | tr ' ' '\n' | grep -qx 'lan_compat'; then
        uci -q add_list firewall.@zone[0].network='lan_compat'
        uci -q commit firewall
        /etc/init.d/firewall reload >/dev/null 2>&1 || true
    fi
    if [ "`$(uci -q get dhcp.@dnsmasq[0].localservice 2>/dev/null)" = '1' ]; then
        uci -q set dhcp.@dnsmasq[0].nonwildcard='0'
        uci -q set dhcp.@dnsmasq[0].localservice='0'
        uci -q commit dhcp
        /etc/init.d/dnsmasq restart >/dev/null 2>&1 || true
    fi
fi
echo "KVER=`$(uname -r) SET=`$(rawdata-item get 5 2>/dev/null | tr -dc '0-9')"
"@
    [void](Invoke-Air6Sh -Ip $OnlineIp -SshPort $HealPort -ShScript $PostHealSh -BatchMode -CaptureOutput -ConnectTimeout 5)
}

Write-Host "`n====================================================================" -ForegroundColor Green
if ($OnlineIp) {
    $ShowIp = if ($OnlineViaAdb) { "192.168.1.100 (USB ADB 已就绪)" } else { $OnlineIp }
    Write-Host " [PASS] 黄金成品固件刷入并自动重启上线验收成功！" -ForegroundColor Green
    Write-Host "  - 管理控制台 : http://$ShowIp  (主地址 http://192.168.1.100 )" -ForegroundColor Green
    Write-Host "  - SSH 终端   : ssh root@192.168.1.100  (端口 22 默认免密)" -ForegroundColor Green
} else {
    Write-Host " [完成] 黄金成品固件已全部刷入并触发重启！" -ForegroundColor Green
    Write-Host "  - 请重新拔插一次网线（或连接下方 Wi-Fi）后浏览器打开: http://192.168.1.100" -ForegroundColor Green
}
Write-Host "  - 默认 Wi-Fi : AP_MTK_MLO / AP_MTK_2.4G  (默认密码: 12345678)" -ForegroundColor Green
Write-Host "  - 本机备份   : 已妥善保存在仓库 device_backups\ 目录" -ForegroundColor Green
Write-Host "  - 官方 QQ 群 : 1137666723" -ForegroundColor Green

# Read-only check if user's PC NIC is manually pinned to 192.168.3.x static IP (never modifies any NIC!)
try {
    $ipAll = (cmd.exe /c "ipconfig /all" 2>$null) -join "`n"
    if ($ipAll -match '192\.168\.3\.\d+' -and $ipAll -notmatch '192\.168\.1\.1\d\d') {
        Write-Host "`n  [温馨提示] 检测到您电脑网口可能手动固定了 192.168.3.x 静态 IP：" -ForegroundColor Yellow
        Write-Host "             您现在可直接访问 http://192.168.3.1 ，插卡上网建议将有线网卡改回【自动获得 IP 地址 / 自动获得 DNS】。" -ForegroundColor Yellow
    }
} catch {}
Write-Host "====================================================================" -ForegroundColor Green
Pause-Exit 0
