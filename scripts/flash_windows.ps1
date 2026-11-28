param(
    [string]$TargetIp = ""
)
$ErrorActionPreference = "Continue"
$RepoDir = Split-Path -Parent $PSScriptRoot
Set-Location $RepoDir

if ([string]::IsNullOrWhiteSpace($TargetIp)) {
    $TargetIp = Read-Host "请输入待刷 Air6 当前 IP (直接按回车默认为 192.168.3.1)"
    if ([string]::IsNullOrWhiteSpace($TargetIp)) { $TargetIp = "192.168.3.1" }
}
$TargetIp = $TargetIp.Trim()

$KeyDir = Join-Path $HOME ".air6-tools"
New-Item -ItemType Directory -Force -Path $KeyDir | Out-Null
$KeyFile = Join-Path $KeyDir "air6_ed25519"
if (-not (Test-Path $KeyFile)) {
    ssh-keygen.exe -t ed25519 -N "" -f $KeyFile | Out-Null
}
icacls.exe $KeyFile /inheritance:r /grant:r "*S-1-5-18:(F)" "*S-1-5-32-544:(F)" "$($env:USERNAME):(F)" | Out-Null

$SshArgs = @(
    "-T",
    "-o", "StrictHostKeyChecking=no",
    "-o", "UserKnownHostsFile=NUL",
    "-o", "LogLevel=ERROR",
    "-o", "ConnectTimeout=10",
    "-i", $KeyFile,
    "root@$TargetIp"
)

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " SoftBank Air6 黄金成品固件 — Windows 免环境一键备份与刷机" -ForegroundColor Cyan
Write-Host " 目标设备: root@$TargetIp" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

Write-Host "`n[0/3] 正在清理残留临时空间并配置免密会话密钥 (若提示输密码仅需输入这一次) ..." -ForegroundColor Yellow
$PubKey = (Get-Content -Raw "$KeyFile.pub").Trim()
$InitCmd = "rm -rf /overlay/upper_new; awk '`$2==`"/data`"{f=1} END{exit !f}' /proc/mounts || rm -rf /data; passwd -u root 2>/dev/null || true; mkdir -p /etc/dropbear && chmod 700 /etc/dropbear && grep -qxF '$PubKey' /etc/dropbear/authorized_keys 2>/dev/null || printf '%s\n' '$PubKey' >> /etc/dropbear/authorized_keys && chmod 600 /etc/dropbear/authorized_keys"
& ssh.exe @SshArgs $InitCmd
if ($LASTEXITCODE -ne 0) {
    Write-Host "[错误] 无法连接 root@$TargetIp，请检查网线连接与路由器 IP！" -ForegroundColor Red
    Read-Host "按回车键退出"
    exit 1
}

Write-Host "`n[1/3] 正在备份本机唯一 IMEI / 射频校准 / MAC ..." -ForegroundColor Yellow
$Ts = Get-Date -Format "yyyyMMdd_HHmmss"
$BkpDir = Join-Path $RepoDir "device_backups\${TargetIp}_${Ts}"
New-Item -ItemType Directory -Force -Path $BkpDir | Out-Null
$BkpB64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes((Join-Path $RepoDir "scripts\backup_device.sh")))
& ssh.exe @SshArgs "rm -rf /tmp/_air6_bkp && mkdir -p /tmp/_air6_bkp && printf '%s' '$BkpB64' | base64 -d > /tmp/_bkp.sh && sed -i 's/\r$//' /tmp/_bkp.sh && sh /tmp/_bkp.sh /tmp/_air6_bkp"
if ($LASTEXITCODE -ne 0) {
    Write-Host "[错误] 本机唯一分区备份失败，已安全中止！" -ForegroundColor Red
    Read-Host "按回车键退出"
    exit 1
}
$BkpTar = Join-Path $BkpDir "factory_backup.tar"
cmd.exe /c "ssh.exe -T -o StrictHostKeyChecking=no -o UserKnownHostsFile=NUL -o LogLevel=ERROR -i `"$KeyFile`" root@$TargetIp `"tar -cf - -C /tmp/_air6_bkp .`" > `"$BkpTar`""
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $BkpTar) -or (Get-Item $BkpTar).Length -lt 1024) {
    Write-Host "[错误] 拉取备份文件到本地失败，已安全中止！" -ForegroundColor Red
    Read-Host "按回车键退出"
    exit 1
}
tar.exe -xf $BkpTar -C $BkpDir 2>$null
Write-Host "[OK] 本机唯一备份已安全保存至: $BkpDir" -ForegroundColor Green

Write-Host "`n[2/3] 正在同步黄金刷机包至路由器内存盘 /tmp/air6_golden_pkg ..." -ForegroundColor Yellow
& ssh.exe @SshArgs "[ -f /tmp/air6_golden_pkg/images/md1img.img.gz ] && [ -f /tmp/air6_golden_pkg/images/rootfs.img.gz.part.00 ] && [ -f /tmp/air6_golden_pkg/overlay/overlay_upper.tar.gz.part.00 ]"
if ($LASTEXITCODE -eq 0) {
    Write-Host "  [秒传] 检测到路由器内存盘已有完整镜像包，仅增量同步最新刷机脚本 ..." -ForegroundColor Cyan
    cmd.exe /c "tar.exe -cf - -C `"$RepoDir`" checksums.sha256 manifest.json scripts | ssh.exe -T -o StrictHostKeyChecking=no -o UserKnownHostsFile=NUL -o LogLevel=ERROR -i `"$KeyFile`" root@$TargetIp `"rm -rf /tmp/_air6_bkp /tmp/_bkp.sh && tar -xf - -C /tmp/air6_golden_pkg`""
} else {
    cmd.exe /c "tar.exe -cf - -C `"$RepoDir`" checksums.sha256 manifest.json images nvdata_patch overlay scripts webui/cgi-bin webui/ota webui/src_backend/n41_native_runner.stripped | ssh.exe -T -o StrictHostKeyChecking=no -o UserKnownHostsFile=NUL -o LogLevel=ERROR -i `"$KeyFile`" root@$TargetIp `"mount -o remount,size=85% /tmp 2>/dev/null || true; rm -rf /tmp/air6_golden_pkg /tmp/_air6_bkp /tmp/_bkp.sh /tmp/_golden_rootfs_* /tmp/_stage_* /tmp/_rom_tools_* && mkdir -p /tmp/air6_golden_pkg && tar -xf - -C /tmp/air6_golden_pkg`""
}
if ($LASTEXITCODE -ne 0) {
    Write-Host "[错误] 上传刷机包失败！" -ForegroundColor Red
    Read-Host "按回车键退出"
    exit 1
}

Write-Host "`n[3/3] 正在执行全量 SHA-256 校验与双槽位原子刷写 (实时输出进度) ..." -ForegroundColor Yellow
& ssh.exe @SshArgs "sed -i 's/\r$//' /tmp/air6_golden_pkg/checksums.sha256 /tmp/air6_golden_pkg/scripts/*.sh /tmp/air6_golden_pkg/scripts/*.py 2>/dev/null || true; rm -f /tmp/air6_golden_pkg/scripts/*.ps1; chmod +x /tmp/air6_golden_pkg/scripts/*.sh && sh /tmp/air6_golden_pkg/scripts/flash_unlock.sh --yes --skip-backup"
$FlashRc = $LASTEXITCODE
if ($FlashRc -ne 0 -and $FlashRc -ne 255) {
    Write-Host "`n[错误] 刷机过程中断 (退出码: $FlashRc)，未修改引导分区，设备依然安全！" -ForegroundColor Red
    Read-Host "按回车键退出"
    exit $FlashRc
}

Write-Host "`n============================================================" -ForegroundColor Green
Write-Host " [完成] 刷机全部执行完毕！等待约 60~90 秒路由器重启完成后访问：" -ForegroundColor Green
Write-Host "  - 管理后台: http://192.168.1.100 (兼容 http://192.168.3.1)" -ForegroundColor Green
Write-Host "  - 默认 Wi-Fi: AP_MTK_MLO / AP_MTK_2.4G (密码: 12345678)" -ForegroundColor Green
Write-Host "  - 官方交流 QQ 群: 1137666723" -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Green
Read-Host "按回车键结束"
