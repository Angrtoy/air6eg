@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"

set "TARGET_IP=%~1"
if "%TARGET_IP%"=="" (
    set /p "TARGET_IP=请输入待刷 Air6 当前 IP (直接按回车默认为 192.168.3.1): "
)
if "%TARGET_IP%"=="" set "TARGET_IP=192.168.3.1"

set "SSH_OPTS=-o StrictHostKeyChecking=no -o UserKnownHostsFile=NUL -o ConnectTimeout=10"
echo ============================================================
echo  SoftBank Air6 黄金成品固件 - Windows 免 Python/Git 一键刷机
echo  目标设备: root@%TARGET_IP%
echo ============================================================

echo.
echo [1/3] 正在连接路由器并备份本机唯一 IMEI / 射频校准 / MAC ...
set "BKP_DIR=%~dp0device_backups\%TARGET_IP%_%RANDOM%"
mkdir "%BKP_DIR%" 2>nul
ssh -T %SSH_OPTS% root@%TARGET_IP% "rm -rf /tmp/_air6_bkp && mkdir -p /tmp/_air6_bkp && cat > /tmp/_bkp.sh && sed -i 's/\r$//' /tmp/_bkp.sh && sh /tmp/_bkp.sh /tmp/_air6_bkp" < "scripts\backup_device.sh"
if errorlevel 1 (
    echo [错误] 无法通过 SSH 连接 root@%TARGET_IP% 或备份失败，请确认网线已连接且该 IP 已开启 SSH！
    pause
    exit /b 1
)
ssh -T %SSH_OPTS% root@%TARGET_IP% "tar -cf - -C /tmp/_air6_bkp ." > "%BKP_DIR%\factory_backup.tar"
if errorlevel 1 (
    echo [错误] 拉取本机唯一校准备份失败，已安全中止刷机！
    pause
    exit /b 1
)
tar.exe -xf "%BKP_DIR%\factory_backup.tar" -C "%BKP_DIR%" 2>nul
echo [OK] 本机唯一备份已安全保存至: %BKP_DIR%

echo.
echo [2/3] 正在流式上传黄金刷机包至路由器内存盘 /tmp/air6_golden_pkg ...
tar.exe -cf - checksums.sha256 manifest.json images nvdata_patch overlay scripts webui/cgi-bin webui/ota webui/src_backend/n41_native_runner.stripped | ssh -T %SSH_OPTS% root@%TARGET_IP% "rm -rf /tmp/air6_golden_pkg /tmp/_air6_bkp /tmp/_bkp.sh && mkdir -p /tmp/air6_golden_pkg && tar -xf - -C /tmp/air6_golden_pkg"
if errorlevel 1 (
    echo [错误] 上传刷机包失败！
    pause
    exit /b 1
)

echo.
echo [3/3] 正在执行全量 SHA-256 校验与双槽位原子刷写 ...
ssh -T %SSH_OPTS% root@%TARGET_IP% "sed -i 's/\r$//' /tmp/air6_golden_pkg/checksums.sha256 /tmp/air6_golden_pkg/scripts/*.sh /tmp/air6_golden_pkg/scripts/*.py 2>/dev/null || true; chmod +x /tmp/air6_golden_pkg/scripts/*.sh && sh /tmp/air6_golden_pkg/scripts/flash_unlock.sh --yes --skip-backup"

echo.
echo ============================================================
echo  刷机指令已执行完毕！等待约 60~90 秒路由器重启完成后：
echo   - 管理后台: http://192.168.1.100 (兼容 http://192.168.3.1)
echo   - 默认 Wi-Fi: AP_MTK_MLO / AP_MTK_2.4G (密码: 12345678)
echo   - 官方交流 QQ 群: 1137666723
echo ============================================================
pause
