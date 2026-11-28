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
[ -z "`$RR" ] && for d in /tmp/_ramroot_*; do [ -x "`$d/busybox" ] && RR="`$d"; done
SOV=""; for d in /tmp/_stage_ov_*; do [ -d "`$d/upper" ] && SOV="`$d"; done
SDA=""; for d in /tmp/_stage_data_*; do [ -f "`$d/NL06_001_patched" ] && SDA="`$d"; done
MSC=""; for f in /tmp/_golden_misc_*.raw; do [ -f "`$f" ] && MSC="`$f"; done
echo "Found: RR=`$RR SOV=`$SOV SDA=`$SDA MSC=`$MSC"
if [ -z "`$RR" ] || [ -z "`$SOV" ] || [ -z "`$SDA" ] || [ -z "`$MSC" ]; then
    echo NEED_FULL_FLASH
    exit 42
fi
BB="`$RR/libc.so --library-path `$RR:/usr/lib:/lib `$RR/busybox"
MKE="`$RR/libc.so --library-path `$RR:/usr/lib:/lib `$RR/mke2fs"
read P43S < /sys/class/block/mmcblk0p43/size
WBLK=`$(( (P43S - 524288) / 8 ))
`$BB mknod /dev/loop6 b 7 6 2>/dev/null || true
`$BB losetup -d /dev/loop6 2>/dev/null || true
`$BB losetup -o 268435456 /dev/loop6 /dev/mmcblk0p43 || exit 11
`$MKE -t ext4 -F -F -q -b 4096 -O ^orphan_file -E nodiscard -L rootfs_data -d "`$SOV" /dev/loop6 "`$WBLK" || exit 12
echo "[OK] 2.6GB /overlay written"
`$BB losetup -d /dev/loop6 2>/dev/null || true
`$BB losetup /dev/loop6 /dev/mmcblk0p43 || exit 13
`$MKE -t ext4 -F -F -q -b 4096 -O ^orphan_file -E nodiscard -L user_data -d "`$SDA" /dev/loop6 65536 || exit 14
echo "[OK] 256MB /data written"
`$BB losetup -d /dev/loop6 2>/dev/null || true
`$BB dd if="`$MSC" of=/dev/mmcblk0p1 bs=524288 conv=fsync || exit 15
echo "[OK] misc written -> REBOOTING NOW!"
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

Write-Host "-> 正在连接 root@$TargetIp 执行最后 5 秒原子收尾与重启 ..." -ForegroundColor Cyan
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
