$ErrorActionPreference = "Continue"
Set-Location $PSScriptRoot

$KeyFile = Join-Path $HOME ".air6-tools\air6_ed25519"
$TargetIp = "192.168.3.1"
try {
    $c = New-Object Net.Sockets.TcpClient
    if ($c.ConnectAsync("192.168.1.100", 22).Wait(1200) -and $c.Connected) { $TargetIp = "192.168.1.100" }
    $c.Close()
} catch {}

$ShCode = @"
RR=""
for d in /tmp/_ramroot_*; do
    if [ -x "`$d/busybox" ] && [ -e "`$d/libpam.so.0" ]; then RR="`$d"; fi
done
SOV=""; for d in /tmp/_stage_ov_*; do [ -d "`$d/upper" ] && SOV="`$d"; done
SDA=""; for d in /tmp/_stage_data_*; do [ -f "`$d/NL06_001_patched" ] && SDA="`$d"; done
MSC=""; for f in /tmp/_golden_misc_*.raw; do [ -f "`$f" ] && MSC="`$f"; done
echo "Found: RR=`$RR SOV=`$SOV SDA=`$SDA MSC=`$MSC"
if [ -z "`$RR" ] || [ -z "`$SOV" ] || [ -z "`$SDA" ] || [ -z "`$MSC" ]; then
    echo NEED_FULL_FLASH
    exit 42
fi
BB="`$RR/libc.so --library-path `$RR `$RR/busybox"
MKE="`$RR/libc.so --library-path `$RR `$RR/mke2fs"
for x in /tmp/_ramroot_* /tmp/_stage_ov_* /tmp/_stage_data_* /tmp/_golden_misc_* /tmp/air6_golden_pkg; do
    if [ "`$x" != "`$RR" ] && [ "`$x" != "`$SOV" ] && [ "`$x" != "`$SDA" ] && [ "`$x" != "`$MSC" ]; then
        `$BB rm -rf "`$x" 2>/dev/null || true
    fi
done
read P43S < /sys/class/block/mmcblk0p43/size
WBLK=`$(( (P43S - 524288) / 8 ))
echo "[1/3] Formatting 256MB /data in RAM & writing to mmcblk0p43 ..."
`$BB rm -f /tmp/_d.img /tmp/_o.img
`$BB dd if=/dev/zero of=/tmp/_d.img bs=1048576 seek=256 count=0 2>/dev/null || exit 11
`$MKE -t ext4 -F -q -b 4096 -O ^orphan_file -E nodiscard -L user_data -d "`$SDA" /tmp/_d.img 65536 || exit 12
`$BB dd if=/tmp/_d.img of=/dev/mmcblk0p43 bs=1048576 count=256 conv=fsync 2>/dev/null || exit 13
`$BB rm -rf /tmp/_d.img "`$SDA"
echo "[2/3] Formatting 2.6GB /overlay in RAM & writing to mmcblk0p43 (~20s) ..."
`$BB dd if=/dev/zero of=/tmp/_o.img bs=4096 seek="`$WBLK" count=0 2>/dev/null || exit 14
`$MKE -t ext4 -F -q -b 4096 -O ^orphan_file -E nodiscard -L rootfs_data -d "`$SOV" /tmp/_o.img "`$WBLK" || exit 15
`$BB rm -rf "`$SOV"
`$BB dd if=/tmp/_o.img of=/dev/mmcblk0p43 bs=1048576 seek=256 conv=fsync 2>/dev/null || exit 16
`$BB rm -f /tmp/_o.img
echo "[3/3] Writing misc boot control & rebooting ..."
`$BB dd if="`$MSC" of=/dev/mmcblk0p1 bs=524288 conv=fsync 2>/dev/null || exit 17
echo "===ALL_FLASH_COMPLETE_REBOOTING==="
`$BB sync
`$BB sleep 1
`$BB reboot -f
"@

$ShBytes = [Text.Encoding]::ASCII.GetBytes(($ShCode -replace "`r`n", "`n"))
$FinShPath = Join-Path $PSScriptRoot "_fin_stage5.sh"
[IO.File]::WriteAllBytes($FinShPath, $ShBytes)

$RunBatPath = Join-Path $PSScriptRoot "_run_fin.bat"
$BatLine = "@ssh.exe -T -o StrictHostKeyChecking=no -o UserKnownHostsFile=NUL -o LogLevel=ERROR -i `"$KeyFile`" root@$TargetIp sh < `"$FinShPath`"`r`n"
[IO.File]::WriteAllText($RunBatPath, $BatLine, [Text.Encoding]::ASCII)

Write-Host "-> 正在连接 root@$TargetIp 执行最后原子写入与硬重启 (约 20 秒) ..." -ForegroundColor Cyan
& $RunBatPath
$rc = $LASTEXITCODE
Remove-Item -Force $FinShPath, $RunBatPath -ErrorAction SilentlyContinue

if ($rc -eq 42) {
    Write-Host "-> 内存暂存已释放，正在调用完整刷机脚本自动补齐 ..." -ForegroundColor Yellow
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "scripts\flash_windows.ps1") -TargetIp $TargetIp
} elseif ($rc -eq 0 -or $rc -eq 255) {
    Write-Host "`n============================================================" -ForegroundColor Green
    Write-Host " [成功] 黄金成品固件已全部刷完并触发自动重启！" -ForegroundColor Green
    Write-Host " 请等待约 60~90 秒重启完成后，浏览器打开: http://192.168.1.100" -ForegroundColor Green
    Write-Host " 默认 Wi-Fi: AP_MTK_MLO / AP_MTK_2.4G (密码: 12345678)" -ForegroundColor Green
    Write-Host "============================================================" -ForegroundColor Green
} else {
    Write-Host "[提示] 返回码: $rc" -ForegroundColor Yellow
}
