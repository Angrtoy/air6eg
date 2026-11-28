@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"

set "TARGET_IP=%~1"
if "%TARGET_IP%"=="" (
    set /p "TARGET_IP=请输入待刷 Air6 当前 IP (直接按回车默认为 192.168.3.1): "
)
if "%TARGET_IP%"=="" set "TARGET_IP=192.168.3.1"

set "KEY_DIR=%USERPROFILE%\.air6-tools"
if not exist "%KEY_DIR%" mkdir "%KEY_DIR%" 2>nul
set "KEY_FILE=%KEY_DIR%\air6_ed25519"
if not exist "%KEY_FILE%" (
    ssh-keygen -t ed25519 -N "" -f "%KEY_FILE%" >nul 2>nul
)
icacls "%KEY_FILE%" /inheritance:r /grant:r "*S-1-5-18:(F)" "*S-1-5-32-544:(F)" "%USERNAME%:(F)" >nul 2>nul

set "SSH_OPTS=-o StrictHostKeyChecking=no -o UserKnownHostsFile=NUL -o ConnectTimeout=10 -i ""%KEY_FILE%"""
echo ============================================================
echo  SoftBank Air6 黄金成品固件 - Windows 免 Python/Git 一键刷机
echo  目标设备: root@%TARGET_IP%
echo ============================================================

echo.
echo [0/3] 正在注册免密会话密钥并清理残留空间 (若提示输入密码只需输入这一次) ...
if exist "%KEY_FILE%.pub" (
    ssh -T %SSH_OPTS% root@%TARGET_IP% "rm -rf /overlay/upper_new; awk '$2==\"/data\"{f=1} END{exit !f}' /proc/mounts || rm -rf /data; mkdir -p /etc/dropbear && chmod 700 /etc/dropbear && cat >> /etc/dropbear/authorized_keys && chmod 600 /etc/dropbear/authorized_keys" < "%KEY_FILE%.pub"
)

echo.
echo [1/3] 正在备份本机唯一 IMEI / 射频校准 / MAC ...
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
echo [2/3] 正在同步黄金刷机包至路由器内存盘 /tmp/air6_golden_pkg ...
ssh -T %SSH_OPTS% root@%TARGET_IP% "[ -f /tmp/air6_golden_pkg/images/md1img.img.gz ] && [ -f /tmp/air6_golden_pkg/images/rootfs.img.gz.part.00 ] && [ -f /tmp/air6_golden_pkg/overlay/overlay_upper.tar.gz.part.00 ]" >nul 2>nul
if not errorlevel 1 (
    echo   [秒传] 检测到路由器内存盘已有完整镜像包，仅增量同步最新刷机脚本 ...
    tar.exe -cf - checksums.sha256 manifest.json scripts | ssh -T %SSH_OPTS% root@%TARGET_IP% "rm -rf /tmp/_air6_bkp /tmp/_bkp.sh && tar -xf - -C /tmp/air6_golden_pkg"
) else (
    tar.exe -cf - checksums.sha256 manifest.json images nvdata_patch overlay scripts webui/cgi-bin webui/ota webui/src_backend/n41_native_runner.stripped | ssh -T %SSH_OPTS% root@%TARGET_IP% "mount -o remount,size=85%% /tmp 2>/dev/null || true; rm -rf /tmp/air6_golden_pkg /tmp/_air6_bkp /tmp/_bkp.sh /tmp/_golden_rootfs_* /tmp/_stage_* /tmp/_rom_tools_* && mkdir -p /tmp/air6_golden_pkg && tar -xf - -C /tmp/air6_golden_pkg"
)
if errorlevel 1 (
    echo [错误] 上传刷机包失败！
    pause
    exit /b 1
)

echo.
echo [3/3] 正在执行全量 SHA-256 校验与双槽位原子刷写 (实时输出进度) ...
ssh -T %SSH_OPTS% root@%TARGET_IP% "sed -i 's/\r$//' /tmp/air6_golden_pkg/checksums.sha256 /tmp/air6_golden_pkg/scripts/*.sh /tmp/air6_golden_pkg/scripts/*.py 2>/dev/null || true; chmod +x /tmp/air6_golden_pkg/scripts/*.sh && sh /tmp/air6_golden_pkg/scripts/flash_unlock.sh --yes --skip-backup"
set "FLASH_RC=%ERRORLEVEL%"
if not "%FLASH_RC%"=="0" if not "%FLASH_RC%"=="255" (
    echo.
    echo [错误] 刷机过程中断 ^(退出码: %FLASH_RC%^)，未修改引导分区，设备依然安全！请将上方报错发群或反馈。
    pause
    exit /b %FLASH_RC%
)

echo.
echo ============================================================
echo  刷机指令已成功执行完毕！等待约 60~90 秒路由器自动重启完成后：
echo   - 管理后台: http://192.168.1.100 (兼容 http://192.168.3.1)
echo   - 默认 Wi-Fi: AP_MTK_MLO / AP_MTK_2.4G (密码: 12345678)
echo   - 官方交流 QQ 群: 1137666723
echo ============================================================
pause
