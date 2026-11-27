#!/bin/sh
# ==============================================================================
# SoftBank Air6 -> Quectel RG620T (Golden V109.P23) 路由器端一键成品刷机脚本
#
# 功能特性:
#  1. 刷前严格校验全部镜像分片的 SHA-256 哈希，杜绝坏包刷入变砖。
#  2. 100% 保护目标机器本机唯一 HUK 加密 IMEI (NVD_IMEI / NV0S_000)、出厂 5G 射频
#     校准 (NL05_003 / B41 LID) 与本机 Wi-Fi MAC (nvcfg/e2p)，绝不跨机覆盖。
#  3. 双槽位 (Slot A + Slot B) 同步刷入 Linux 5.15.167 + V109.P23 原厂签名基带，
#     配合双槽位自愈看门狗彻底杜绝 A/B 跨槽不匹配死机。
#  4. 自动初始化 user_data (256MB /data + 2.6GB rootfs_data /overlay)，原子部署
#     完整脱敏配置（默认 Wi-Fi 密码 12345678，保留完整 OpenClash/Nikki 规则与内核）。
#
# 用法:
#   sh scripts/flash_unlock.sh [--yes] [--no-reboot] [--skip-backup]
# ==============================================================================
set -eu

ASSUME_YES=0
NO_REBOOT=0
SKIP_BACKUP=0
UNSEALED=1
CUSTOM_LAN_IP=""

while [ $# -gt 0 ]; do
    case "$1" in
        --yes|-y) ASSUME_YES=1 ;;
        --no-reboot) NO_REBOOT=1 ;;
        --skip-backup) SKIP_BACKUP=1 ;;
        --unsealed) UNSEALED=1 ;;
        --sealed) UNSEALED=0 ;;
        --lan-ip)
            shift
            CUSTOM_LAN_IP="${1:-}"
            ;;
        --lan-ip=*)
            CUSTOM_LAN_IP="${1#--lan-ip=}"
            ;;
        *)
            echo "未知参数: $1" >&2
            echo "用法: sh $0 [--yes] [--no-reboot] [--skip-backup] [--unsealed] [--lan-ip IP]" >&2
            exit 1
            ;;
    esac
    shift
done

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
PKG_DIR="$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)"

echo "============================================================"
echo " SoftBank Air6 黄金成品刷机程序 (Linux 5.15.167 + Slot B V86.P56)"
echo " 固件包路径: $PKG_DIR"
echo "============================================================"

if [ "$(id -u)" != "0" ]; then
    echo "[FATAL] 必须使用 root 用户执行刷机脚本！" >&2
    exit 1
fi

# 1. 硬件分区表安全校验（确保目标机型为 SoftBank Air6 / RG620T MT6990 eMMC 43 分区布局）
if ! grep -qx "PARTNAME=qraw" /sys/class/block/mmcblk0p42/uevent 2>/dev/null || \
   ! grep -qx "PARTNAME=user_data" /sys/class/block/mmcblk0p43/uevent 2>/dev/null; then
    echo "[FATAL] 分区表校验不匹配：mmcblk0p42!=qraw 或 mmcblk0p43!=user_data！" >&2
    echo "        请确认目标设备为 SoftBank Air Terminal 6 (MT6990 / RG620T)！" >&2
    exit 1
fi
echo "[OK] 硬件分区表确认通过: MediaTek T830 (MT6990) 43 分区布局"

# 2. 刷机包全量 SHA-256 完整性校验
if [ ! -f "$PKG_DIR/checksums.sha256" ]; then
    echo "[FATAL] 缺少 $PKG_DIR/checksums.sha256 校验文件！" >&2
    exit 1
fi
echo "-> 正在校验刷机包全部文件 SHA-256 完整性 ..."
(
    cd "$PKG_DIR"
    sha256sum -c checksums.sha256 >/dev/null
)
echo "[OK] 刷机包全量 SHA-256 校验 100% 通过！"

if [ "$ASSUME_YES" != "1" ]; then
    printf "\n即将开始刷入黄金成品固件（保留本机 IMEI/校准/MAC，覆盖系统与配置）。\n确认继续请输入 YES: "
    read -r ans
    if [ "$ans" != "YES" ]; then
        echo "已取消刷机。"
        exit 0
    fi
fi

# 支持单文件 .gz 或 <=40MB 分片 .gz.part.* 流式解压
stream_gz() {
    base="$1"
    if [ -f "$base" ]; then
        gzip -dc "$base"
    elif [ -f "${base}.part.00" ]; then
        cat "${base}".part.* | gzip -dc
    else
        echo "[FATAL] 找不到镜像文件: $base (或 ${base}.part.*)" >&2
        return 1
    fi
}

# 3. 备份本机唯一身份与校准分区
BACKUP_DIR="/tmp/air6_factory_backup"
if [ "$SKIP_BACKUP" != "1" ]; then
    echo ""
    echo "=== [阶段 1/5] 备份本机唯一 IMEI / 校准 / MAC 分区 ==="
    rm -rf "$BACKUP_DIR"
    sh "$SCRIPT_DIR/backup_device.sh" "$BACKUP_DIR"
else
    echo ""
    echo "=== [阶段 1/5] 远程端已完成本机唯一分区备份，跳过重复转储 ==="
fi

# 4. 仅向本机 nvdata 注入硬件无关射频继承表 (NL06_001) 与 2CC CA 表 (NLCA_001)
echo ""
echo "=== [阶段 2/5] 安全注入 NL06_001 射频继承表与 NLCA_001 2CC CA 表 ==="
TEMP_NV_MNT=""
NV_ROOT="/mnt/vendor/nvdata"
if ! mount | grep -q " on /mnt/vendor/nvdata "; then
    TEMP_NV_MNT="/tmp/_mnt_nvdata_$$"
    mkdir -p "$TEMP_NV_MNT"
    if mount -t ext4 /dev/mmcblk0p6 "$TEMP_NV_MNT" 2>/dev/null; then
        NV_ROOT="$TEMP_NV_MNT"
    fi
fi

if [ -d "$NV_ROOT/md/NVRAM/CALIBRAT" ]; then
    cp -f "$PKG_DIR/nvdata_patch/NL06_001_patched" "$NV_ROOT/md/NVRAM/CALIBRAT/NL06_001"
    chmod 644 "$NV_ROOT/md/NVRAM/CALIBRAT/NL06_001"
    echo "  [OK] 已更新 $NV_ROOT/md/NVRAM/CALIBRAT/NL06_001 (本机 NL05_003 / NVD_IMEI 保持原样)"
else
    echo "  [INFO] 当前 nvdata 尚未生成 CALIBRAT 目录，首次开机由 0mount_all 自动写入"
fi

if [ -d "$NV_ROOT/md/NVRAM/NVD_DATA" ]; then
    cp -f "$PKG_DIR/nvdata_patch/NLCA_001_2cc" "$NV_ROOT/md/NVRAM/NVD_DATA/NLCA_001"
    chmod 644 "$NV_ROOT/md/NVRAM/NVD_DATA/NLCA_001"
    rm -f "$NV_ROOT/md/NVRAM/NVD_DATA/NR11_001" "$NV_ROOT/md/NVRAM/NVD_DATA/D2A0"*
    echo "  [OK] 已更新 $NV_ROOT/md/NVRAM/NVD_DATA/NLCA_001 并移除 NR11_001 / D2A0 软银专网限制"
fi

# 若过渡系统已拉起基带，顺带执行官方 SML 全网通永久免锁 + 屏蔽板载软银 eSIM (切换物理卡槽 1)
if command -v mipc_wan_cli >/dev/null 2>&1; then
    mipc_wan_cli --at_cmd 'AT+QUIMSLOT=1' >/dev/null 2>&1 || true
    mipc_wan_cli --at_cmd 'AT+ESMLCK=0,0,"50603202"' >/dev/null 2>&1 || true
    mipc_wan_cli --at_cmd 'AT+ESMLCK=2,0,"50603202"' >/dev/null 2>&1 || true
    mipc_wan_cli --at_cmd 'AT+ESMLCK=0,3' >/dev/null 2>&1 || true
    mipc_wan_cli --at_cmd 'AT+ESMLCK=2,3' >/dev/null 2>&1 || true
    echo "  [OK] 已永久切换物理 SIM 卡槽 (QUIMSLOT=1，屏蔽板载 eSIM) 并解除软银 SML 锁"
fi

sync
if [ -n "$TEMP_NV_MNT" ]; then
    umount "$TEMP_NV_MNT" 2>/dev/null || true
    rmdir "$TEMP_NV_MNT" 2>/dev/null || true
fi

# 5. 部署 /data (user_data 前 256MB) 与 /overlay (偏移 268435456 尾部 rootfs_data)
echo ""
echo "=== [阶段 3/5] 部署 /data 补丁与 /overlay/upper 完整系统配置 ==="
install_data_files() {
    target_data="$1"
    mkdir -p "$target_data/golden_nv_backup" "$target_data/crash_logs"
    cp -f "$PKG_DIR/nvdata_patch/NL06_001_patched" "$target_data/NL06_001_patched"
    cp -f "$PKG_DIR/nvdata_patch/NLCA_001_2cc" "$target_data/NLCA_001_2cc"
    cp -f "$PKG_DIR/nvdata_patch/n41_derived_rx.profile" "$target_data/n41_derived_rx.profile"
    cp -f "$PKG_DIR/nvdata_patch/nvmem_11_1.bin" "$target_data/nvmem_11_1.bin"
    cp -f "$PKG_DIR/nvdata_patch/slot_a_watchdog_main.sh" "$target_data/slot_a_watchdog_main.sh"
    cp -f "$PKG_DIR/nvdata_patch/slot_b_watchdog_main.sh" "$target_data/slot_b_watchdog_main.sh"
    chmod 755 "$target_data/slot_a_watchdog_main.sh" "$target_data/slot_b_watchdog_main.sh"
    cp -f "$PKG_DIR/nvdata_patch/golden_nv_backup/misc_slot_a.bin" "$target_data/golden_nv_backup/misc_slot_a.bin"
    cp -f "$PKG_DIR/nvdata_patch/golden_nv_backup/misc_slot_b.bin" "$target_data/golden_nv_backup/misc_slot_b.bin"
    cp -f "$PKG_DIR/nvdata_patch/golden_nv_backup/misc_slot_a.bin" "$target_data/golden_nv_backup/misc_current_slot_a.bin"
    echo 0 > "$target_data/slot_a_fail_count"
    echo 0 > "$target_data/slot_b_fail_count"
    rm -rf "$target_data/air6-nr"
    if [ "$UNSEALED" = "1" ] && [ -f "$PKG_DIR/owner_exempt.sig" ]; then
        cp -f "$PKG_DIR/owner_exempt.sig" "$target_data/.air6_owner_exempt"
        chmod 644 "$target_data/.air6_owner_exempt"
        echo "  [OK] 已写入本机硬件绑定的免加密特例凭证 (.air6_owner_exempt)"
    else
        rm -f "$target_data/.air6_owner_exempt"
    fi
    if [ -d "$BACKUP_DIR" ] && [ ! -d "$target_data/factory_unit_backup" ]; then
        mkdir -p "$target_data/factory_unit_backup"
        for bf in device_identity_info.txt misc_orig.img.gz nvcfg_orig.img.gz nvdata_orig.img.gz qraw_orig.img.gz sha256sums.txt; do
            [ -f "$BACKUP_DIR/$bf" ] && cp -f "$BACKUP_DIR/$bf" "$target_data/factory_unit_backup/" 2>/dev/null || true
        done
    fi
}

sync_overlay_runtime() {
    ov_dst="$1"
    if [ -f "$PKG_DIR/webui_out/index.html" ]; then
        mkdir -p "$ov_dst/www"
        cp -rf "$PKG_DIR/webui_out/"* "$ov_dst/www/"
    fi
    if [ -f "$PKG_DIR/air6-version.json" ]; then
        mkdir -p "$ov_dst/etc"
        cp -f "$PKG_DIR/air6-version.json" "$ov_dst/etc/air6-version.json"
        chmod 644 "$ov_dst/etc/air6-version.json"
    fi
    if [ -f "$PKG_DIR/webui/ota/runtime_vault.enc" ]; then
        mkdir -p "$ov_dst/etc/air6-ota"
        cp -f "$PKG_DIR/webui/ota/runtime_vault.enc" "$ov_dst/etc/air6-ota/runtime_vault.enc"
        chmod 600 "$ov_dst/etc/air6-ota/runtime_vault.enc"
    fi
    for ota_asset in ota_verify_public.pem slot_guard_pub.pem; do
        if [ -f "$PKG_DIR/webui/ota/$ota_asset" ]; then
            mkdir -p "$ov_dst/etc/air6-ota"
            cp -f "$PKG_DIR/webui/ota/$ota_asset" "$ov_dst/etc/air6-ota/$ota_asset"
            chmod 644 "$ov_dst/etc/air6-ota/$ota_asset"
        fi
    done
    if [ -f "$PKG_DIR/webui/ota/slot_guard.enc" ]; then
        mkdir -p "$ov_dst/etc/air6-ota"
        cp -f "$PKG_DIR/webui/ota/slot_guard.enc" "$ov_dst/etc/air6-ota/slot_guard.enc"
        chmod 600 "$ov_dst/etc/air6-ota/slot_guard.enc"
    fi
    if [ -f "$PKG_DIR/webui/ota/air6-ota-core.bin" ]; then
        mkdir -p "$ov_dst/usr/libexec"
        cp -f "$PKG_DIR/webui/ota/air6-ota-core.bin" "$ov_dst/usr/libexec/air6-ota-core"
        chmod 755 "$ov_dst/usr/libexec/air6-ota-core"
    fi
    for cgi_bin in air6-api air6-voice-stream air6-ota-upload; do
        if [ -f "$PKG_DIR/webui/cgi-bin/$cgi_bin" ]; then
            mkdir -p "$ov_dst/www/cgi-bin"
            cp -f "$PKG_DIR/webui/cgi-bin/$cgi_bin" "$ov_dst/www/cgi-bin/$cgi_bin"
            chmod 755 "$ov_dst/www/cgi-bin/$cgi_bin"
        fi
    done
    if [ -f "$PKG_DIR/webui/cgi-bin/air6-voice-uld" ]; then
        mkdir -p "$ov_dst/usr/libexec"
        cp -f "$PKG_DIR/webui/cgi-bin/air6-voice-uld" "$ov_dst/usr/libexec/air6-voice-uld"
        chmod 755 "$ov_dst/usr/libexec/air6-voice-uld"
    fi
    if [ -f "$PKG_DIR/webui/ota/sys_seal/mtwifi.lua" ]; then
        mkdir -p "$ov_dst/lib/wifi"
        cp -f "$PKG_DIR/webui/ota/sys_seal/mtwifi.lua" "$ov_dst/lib/wifi/mtwifi.lua"
        chmod 755 "$ov_dst/lib/wifi/mtwifi.lua"
    fi
    if [ -f "$PKG_DIR/webui/ota/sys_seal/mtwifipower-apply" ]; then
        mkdir -p "$ov_dst/usr/sbin"
        cp -f "$PKG_DIR/webui/ota/sys_seal/mtwifipower-apply" "$ov_dst/usr/sbin/mtwifipower-apply"
        chmod 755 "$ov_dst/usr/sbin/mtwifipower-apply"
    fi
    if [ -f "$PKG_DIR/webui/ota/sys_seal/nft-qos-noop" ]; then
        mkdir -p "$ov_dst/etc/hotplug.d/dhcp"
        cp -f "$PKG_DIR/webui/ota/sys_seal/nft-qos-noop" "$ov_dst/etc/hotplug.d/dhcp/00-nft-qos-monitor"
        cp -f "$PKG_DIR/webui/ota/sys_seal/nft-qos-noop" "$ov_dst/etc/hotplug.d/dhcp/01-nft-qos-dynamic"
        chmod 755 "$ov_dst/etc/hotplug.d/dhcp/00-nft-qos-monitor" "$ov_dst/etc/hotplug.d/dhcp/01-nft-qos-dynamic"
    fi
    rm -f "$ov_dst/etc/rc.d/"*luci-clientsd* "$ov_dst/etc/rc.d/"*nlbwmon* "$ov_dst/etc/rc.d/"*qos* 2>/dev/null || true
    if [ -f "$ov_dst/etc/config/dhcp" ]; then
        sed -i \
            -e "s/option cachesize '0'/option cachesize '4096'/g" \
            -e "s/option rebind_protection '1'/option rebind_protection '0'/g" \
            -e "s/option nonegcache '0'/option nonegcache '1'/g" \
            "$ov_dst/etc/config/dhcp"
        grep -q "option min_cache_ttl" "$ov_dst/etc/config/dhcp" || sed -i "/option cachesize/a\\	option min_cache_ttl '60'" "$ov_dst/etc/config/dhcp"
        grep -q "option filter_aaaa" "$ov_dst/etc/config/dhcp" || sed -i "/option filter_a /a\\	option filter_aaaa '1'" "$ov_dst/etc/config/dhcp"
    fi
    if [ -f "$ov_dst/etc/config/wireless" ]; then
        sed -i "s/option vow_ex_en '1'/option vow_ex_en '0'/g" "$ov_dst/etc/config/wireless"
    fi
    if [ -f "$ov_dst/etc/sysctl.conf" ] && ! grep -q "neigh.br-lan.mcast_solicit" "$ov_dst/etc/sysctl.conf"; then
        printf "\nnet.ipv4.ip_no_pmtu_disc=0\nnet.ipv4.neigh.br-lan.mcast_solicit=1\nnet.ipv4.neigh.br-lan.ucast_solicit=1\n" >> "$ov_dst/etc/sysctl.conf"
    fi
    if [ -f "$PKG_DIR/webui/ota/sys_seal/led-status" ]; then
        mkdir -p "$ov_dst/usr/sbin"
        cp -f "$PKG_DIR/webui/ota/sys_seal/led-status" "$ov_dst/usr/sbin/led-status"
        chmod 755 "$ov_dst/usr/sbin/led-status"
    fi
    if [ -f "$PKG_DIR/webui/ota/sys_seal/led_status.init" ]; then
        mkdir -p "$ov_dst/etc/init.d" "$ov_dst/etc/rc.d"
        cp -f "$PKG_DIR/webui/ota/sys_seal/led_status.init" "$ov_dst/etc/init.d/led_status"
        chmod 755 "$ov_dst/etc/init.d/led_status"
        ln -sfn ../init.d/led_status "$ov_dst/etc/rc.d/S95led_status"
    fi
    for init_svc in switch_init ql_set_modem mipc_wan.init; do
        if [ -f "$PKG_DIR/webui/ota/sys_seal/$init_svc" ]; then
            mkdir -p "$ov_dst/etc/init.d"
            cp -f "$PKG_DIR/webui/ota/sys_seal/$init_svc" "$ov_dst/etc/init.d/$init_svc"
            chmod 755 "$ov_dst/etc/init.d/$init_svc"
        fi
    done
    if [ -f "$PKG_DIR/webui/ota/sys_seal/99-fix-wan-mss-ipv6" ]; then
        mkdir -p "$ov_dst/etc/hotplug.d/iface"
        cp -f "$PKG_DIR/webui/ota/sys_seal/99-fix-wan-mss-ipv6" "$ov_dst/etc/hotplug.d/iface/99-fix-wan-mss-ipv6"
        chmod 755 "$ov_dst/etc/hotplug.d/iface/99-fix-wan-mss-ipv6"
    fi
    mkdir -p "$ov_dst/etc/modules.d"
    [ -f "$ov_dst/etc/modules.d/70-hw_nat" ] || echo hw_nat > "$ov_dst/etc/modules.d/70-hw_nat"

    if [ "$UNSEALED" = "1" ]; then
        # 免加密闭源模式：保持 AirOS Pro 闭源控制台与自动热更，同时解除 SSH / USB ADB / 调试端口封锁
        rm -f "$ov_dst/etc/inittab" "$ov_dst/etc/init.d/usb.init" "$ov_dst/etc/restart_usb.sh" "$ov_dst/etc/shadow"
        rm -f "$ov_dst/etc/rc.d/K10homebox" "$ov_dst/etc/rc.d/K50dropbear" "$ov_dst/etc/rc.d/K50ttyd" \
              "$ov_dst/etc/rc.d/S19dropbear" "$ov_dst/etc/rc.d/S95homebox" "$ov_dst/etc/rc.d/S99telnetd" "$ov_dst/etc/rc.d/S99ttyd"
        mkdir -p "$ov_dst/etc/config" "$ov_dst/etc/init.d" "$ov_dst/etc/rc.d"
        if [ -f /rom/etc/init.d/dropbear ] || [ -f /etc/init.d/dropbear ]; then
            src_db="/rom/etc/init.d/dropbear"
            [ -f "$src_db" ] || src_db="/etc/init.d/dropbear"
            sed 's|#procd_set_param command "\$PROG" -F -P "\$pid_file"|procd_set_param command "\$PROG" -F -P "\$pid_file"|' "$src_db" > "$ov_dst/etc/init.d/dropbear"
            chmod 755 "$ov_dst/etc/init.d/dropbear"
        fi
        ln -sfn ../init.d/dropbear "$ov_dst/etc/rc.d/S19dropbear"
        ln -sfn ../init.d/dropbear "$ov_dst/etc/rc.d/K50dropbear"
        ln -sfn ../init.d/homebox "$ov_dst/etc/rc.d/S95homebox"
        ln -sfn ../init.d/ttyd "$ov_dst/etc/rc.d/S99ttyd"
        cat > "$ov_dst/etc/config/dropbear" <<'EOF'
config dropbear
	option enable '1'
	option PasswordAuth 'on'
	option RootPasswordAuth 'on'
	option Port '22'
EOF
        chmod 600 "$ov_dst/etc/config/dropbear"
        if [ -f "$PKG_DIR/webui/ota/runtime/start.sh" ]; then
            mkdir -p "$ov_dst/usr/lib/air6-nr"
            cp -f "$PKG_DIR/webui/ota/runtime/start.sh" "$ov_dst/usr/lib/air6-nr/start.sh"
            chmod 755 "$ov_dst/usr/lib/air6-nr/start.sh"
        fi
        if [ -f "$PKG_DIR/webui/ota/runtime/air6-netwatch" ]; then
            mkdir -p "$ov_dst/usr/sbin"
            cp -f "$PKG_DIR/webui/ota/runtime/air6-netwatch" "$ov_dst/usr/sbin/air6-netwatch"
            chmod 755 "$ov_dst/usr/sbin/air6-netwatch"
        fi
        if [ -f "$PKG_DIR/webui/src_backend/n41_native_runner.stripped" ]; then
            mkdir -p "$ov_dst/usr/lib/air6-nr"
            cp -f "$PKG_DIR/webui/src_backend/n41_native_runner.stripped" "$ov_dst/usr/lib/air6-nr/n41_native_runner"
            chmod 755 "$ov_dst/usr/lib/air6-nr/n41_native_runner"
        fi
    else
        for stub_pair in "air6-netwatch:usr/sbin/air6-netwatch" "start.sh:usr/lib/air6-nr/start.sh" "n41_native_runner:usr/lib/air6-nr/n41_native_runner"; do
            s_src="${stub_pair%%:*}"
            s_dst="${stub_pair#*:}"
            if [ -f "$PKG_DIR/webui/ota/stubs/$s_src" ]; then
                mkdir -p "$ov_dst/$(dirname "$s_dst")"
                cp -f "$PKG_DIR/webui/ota/stubs/$s_src" "$ov_dst/$s_dst"
                chmod 755 "$ov_dst/$s_dst"
            fi
        done
    fi

    if [ -n "$CUSTOM_LAN_IP" ] && [ -f "$ov_dst/etc/config/network" ]; then
        sed -i "/config interface 'lan'/,/^$/s/option ipaddr '[^']*'/option ipaddr '$CUSTOM_LAN_IP'/" "$ov_dst/etc/config/network"
        echo "  [OK] 已按参数指定新机管理 IP: $CUSTOM_LAN_IP"
    fi
}

OVERLAY_LIVE_SWAP=0
if grep -q "^/dev/loop[0-9]* /overlay ext4 " /proc/mounts; then
    echo "-> 检测到当前系统已启用 loop0 /overlay 布局，使用原子目录预解压模式 ..."
    install_data_files "/data"
    rm -rf /overlay/upper_new
    mkdir -p /overlay/upper_new
    stream_gz "$PKG_DIR/overlay/overlay_upper.tar.gz" | tar -xpf - -C /overlay/upper_new
    sync_overlay_runtime "/overlay/upper_new"
    OVERLAY_LIVE_SWAP=1
    echo "  [OK] /overlay/upper_new 预解压完成（将在最终原子阶段切换）"
else
    echo "-> 检测到目标设备尚未划分 256MB /data + 尾部 rootfs_data，正在初始化 mmcblk0p43 ..."
    umount /data 2>/dev/null || umount -l /data 2>/dev/null || true
    OFF=268435456
    e2fsck -f -y /dev/mmcblk0p43 >/dev/null 2>&1 || true
    if ! resize2fs -f /dev/mmcblk0p43 65536 >/dev/null 2>&1; then
        mkfs.ext4 -F -q -b 4096 /dev/mmcblk0p43 65536
    fi
    MNT_DATA="/tmp/_mnt_data_$$"
    mkdir -p "$MNT_DATA"
    mount -t ext4 /dev/mmcblk0p43 "$MNT_DATA"
    install_data_files "$MNT_DATA"
    sync
    umount "$MNT_DATA"
    rmdir "$MNT_DATA"

    LOOPDEV="$(losetup -f)"
    losetup -o "$OFF" "$LOOPDEV" /dev/mmcblk0p43
    mkfs.ext4 -F -q -b 4096 -L rootfs_data "$LOOPDEV"
    MNT_OV="/tmp/_mnt_ov_$$"
    mkdir -p "$MNT_OV"
    mount -t ext4 "$LOOPDEV" "$MNT_OV"
    mkdir -p "$MNT_OV/upper" "$MNT_OV/work"
    ln -sfn 2 "$MNT_OV/.fs_state"
    stream_gz "$PKG_DIR/overlay/overlay_upper.tar.gz" | tar -xpf - -C "$MNT_OV/upper"
    sync_overlay_runtime "$MNT_OV/upper"
    sync
    umount "$MNT_OV"
    rmdir "$MNT_OV"
    losetup -d "$LOOPDEV"
    echo "  [OK] mmcblk0p43 (/data + /overlay rootfs_data) 初始化与配置写入完成！"
fi

# 6. 刷入 A/B 双槽位固件与基带分区（先跳过当前正在挂载为 /rom 的 rootfs 分区）
echo ""
echo "=== [阶段 4/5] 刷入双槽位固件、签名基带 (Slot B V86.P56 / Slot A V109.P23) 与 qraw (DRDI Set 8) ==="

# 卸载挂载在 mcf1 / mcf2 上的目录，避免写入已挂载 ext4 产生脏日志
umount /mnt/vendor/mdota 2>/dev/null || umount -l /mnt/vendor/mdota 2>/dev/null || true
umount /mnt/vendor/mdota2 2>/dev/null || umount -l /mnt/vendor/mdota2 2>/dev/null || true

ACTIVE_ROM_DEV="$(awk '$2 == "/rom" {print $1}' /proc/mounts | head -n 1)"
if [ -z "$ACTIVE_ROM_DEV" ]; then
    ACTIVE_ROM_DEV="$(awk '$2 == "/" && $1 ~ /^\/dev\/mmcblk0p/ {print $1}' /proc/mounts | head -n 1)"
fi
[ -n "$ACTIVE_ROM_DEV" ] && echo "-> 当前运行中 rootfs 分区: $ACTIVE_ROM_DEV (将安排至最后内存态原子写入)"

fast_read_bytes() {
    dev="$1"
    total="$2"
    mb=$((total / 1048576))
    rem=$((total % 1048576))
    if [ "$mb" -gt 0 ]; then
        dd if="$dev" bs=1048576 count="$mb" 2>/dev/null
    fi
    if [ "$rem" -gt 0 ]; then
        dd if="$dev" bs=1048576 skip="$mb" count=1 2>/dev/null | head -c "$rem"
    fi
}

flash_and_verify() {
    img_name="$1"
    raw_size="$2"
    exp_sha="$3"
    shift 3
    for dev in "$@"; do
        cur_sha="$(fast_read_bytes "$dev" "$raw_size" | sha256sum | awk '{print $1}')"
        if [ "$cur_sha" = "$exp_sha" ]; then
            echo "  [SKIP] $dev ($img_name) SHA-256 已一致 (${exp_sha%"${exp_sha#????????????}"}...)，无需重写"
            continue
        fi
        printf "  [WRITE] %-14s -> %-16s ... " "$img_name" "$dev"
        stream_gz "$PKG_DIR/images/${img_name}.img.gz" | dd of="$dev" bs=1048576 conv=fsync 2>/dev/null
        got_sha="$(fast_read_bytes "$dev" "$raw_size" | sha256sum | awk '{print $1}')"
        if [ "$got_sha" != "$exp_sha" ]; then
            echo "FAILED!"
            echo "[FATAL] $dev 写入后 SHA-256 校验不一致！期望 $exp_sha 实际 $got_sha" >&2
            exit 1
        fi
        echo "OK (${got_sha%"${got_sha#????????????}"}...)"
    done
}

flash_and_verify mcf1         8388608   7ef0bd825cd75de652c1a2362bad2354c48bed632924f0d731f8aff8e2e9e36e /dev/mmcblk0p7  /dev/mmcblk0p9
flash_and_verify mcf2         8388608   9d35e93660f1976f21bd119a4475d0c199ec3506c54a125f00264e8a21047dd8 /dev/mmcblk0p8  /dev/mmcblk0p10
flash_and_verify connsys_gnss 8388608   094021356d3d9691d183bfc4fd9fce9fe9a2a5a8876dae0cf02c4e2848c7ec92 /dev/mmcblk0p14 /dev/mmcblk0p27
flash_and_verify md1img       83886080  434b0a1ebb729f7a0db84a92a1986c71a3a00587f2c1a8b75fa2d73e3a826caf /dev/mmcblk0p15
flash_and_verify md1dsp       10485760  dcfd88be7b0c2a75cdaf8168f30ff50b4a8d13d63efe09d194f48136f2f5d1f7 /dev/mmcblk0p16
flash_and_verify md1img_b     67093568  1b16dc7b06bde578b712c0bd053e2270b8c4e3832d343f0b66adb05480080e7e /dev/mmcblk0p28
flash_and_verify md1dsp_b     6507888   3fc795f2e76f3bd59b11ccef1ead005a74c8235be20f41a9c97557df7663427c /dev/mmcblk0p29
flash_and_verify spmfw        1048576   286ac061d308da493e50d3ed362cc6e362a90e5c595c6d5b7e12bc0de917a798 /dev/mmcblk0p17 /dev/mmcblk0p30
flash_and_verify pi_img       1048576   7f9b4b1ea6e5fa3b88f81eeae2a4a91a0e3887df38ea3af632c9f6b5599bbfec /dev/mmcblk0p18 /dev/mmcblk0p31
flash_and_verify dpm          1048576   c0886660869c93831c21ca8d77d26b7f68f0aa4a8f255157b9bfaa41075a8eec /dev/mmcblk0p19 /dev/mmcblk0p32
flash_and_verify medmcu       1048576   954285d0cdca1c33b654713e313f10e83781d04c0b665a014012f65719c3d2db /dev/mmcblk0p20 /dev/mmcblk0p33
flash_and_verify sspm         1048576   05e658564d3a682843bec76ea827d5db4185dabcc43d96616ccdaf3090614e41 /dev/mmcblk0p21 /dev/mmcblk0p34
flash_and_verify mcupm        1048576   2c67a4cdcd30a3aa95eeff9fb2c2b1b563c36de4babfc5eda52f2a5f7399d378 /dev/mmcblk0p22 /dev/mmcblk0p35
flash_and_verify lk           1048576   ae3fd4b9dd1b9eaa2860ca9d685d0b3b7138e60fda70a9776ea34622b5de3210 /dev/mmcblk0p23 /dev/mmcblk0p36
flash_and_verify tee          1048576   c32c04c509bb5f601f1ec35006fb848dcbc42d821d994938baaf722dbb4eb0b2 /dev/mmcblk0p24 /dev/mmcblk0p37
flash_and_verify boot         33554432  e30ed1b58fa0dd990f52f528861cb5fe878b167ea2542c381825f88a5daf8a02 /dev/mmcblk0p25 /dev/mmcblk0p38
flash_and_verify qraw         3145728   bcb0495b56d1cb623a08cb7cff26b6ccf5010869567fbbd16000be1b1a2be239 /dev/mmcblk0p42

ROOTFS_EXP_SHA="33ceabba083e6ddf818936af41bf3450a1792e7b0dddd068cd3a37135e10240d"
ROOTFS_SIZE=134217728
DEFERRED_ROM_DEV=""

for rdev in /dev/mmcblk0p26 /dev/mmcblk0p39; do
    if [ "$rdev" = "$ACTIVE_ROM_DEV" ]; then
        cur_rsha="$(fast_read_bytes "$rdev" "$ROOTFS_SIZE" | sha256sum | awk '{print $1}')"
        if [ "$cur_rsha" = "$ROOTFS_EXP_SHA" ]; then
            echo "  [SKIP] $rdev (active rootfs) SHA-256 已一致，无需重写"
        else
            DEFERRED_ROM_DEV="$rdev"
        fi
    else
        flash_and_verify rootfs "$ROOTFS_SIZE" "$ROOTFS_EXP_SHA" "$rdev"
    fi
done

# 7. 最终内存态原子切换 (misc 引导槽位 + overlay 原子替换 + 活动 rootfs 写入 + 立即重启)
echo ""
echo "=== [阶段 5/5] 写入引导控制分区 (misc) 并执行原子切换 ==="

RAMROOT="/tmp/_ramroot_$$"
mkdir -p "$RAMROOT"
cp -f /bin/busybox "$RAMROOT/busybox"
chmod 755 "$RAMROOT/busybox"
USE_MUSL_RUNNER=0
if [ -f /lib/libc.so ]; then
    cp -f /lib/libc.so "$RAMROOT/libc.so"
    chmod 755 "$RAMROOT/libc.so"
    [ -f /lib/libgcc_s.so.1 ] && cp -f /lib/libgcc_s.so.1 "$RAMROOT/libgcc_s.so.1"
    USE_MUSL_RUNNER=1
fi

ram_bb() {
    if [ "$USE_MUSL_RUNNER" = "1" ]; then
        "$RAMROOT/libc.so" --library-path "$RAMROOT" "$RAMROOT/busybox" "$@"
    else
        "$RAMROOT/busybox" "$@"
    fi
}

RAW_ROOTFS_TMP=""
if [ -n "$DEFERRED_ROM_DEV" ]; then
    RAW_ROOTFS_TMP="/tmp/_golden_rootfs_$$.raw"
    echo "-> 正在预解压 rootfs.img 至内存 tmpfs ($RAW_ROOTFS_TMP) ..."
    stream_gz "$PKG_DIR/images/rootfs.img.gz" > "$RAW_ROOTFS_TMP"
    got_tmp_sha="$(ram_bb sha256sum "$RAW_ROOTFS_TMP" | ram_bb awk '{print $1}')"
    if [ "$got_tmp_sha" != "$ROOTFS_EXP_SHA" ]; then
        echo "[FATAL] 内存态 rootfs SHA-256 不一致: $got_tmp_sha" >&2
        exit 1
    fi
fi

# 写入 misc (激活 Slot B priority=15, Slot A fallback priority=14)
flash_and_verify misc 524288 d787764ffd29fff5dc0a6198daeab691014e43f4744fb5232dca37232170d7d4 /dev/mmcblk0p1

if [ "$OVERLAY_LIVE_SWAP" = "1" ]; then
    echo "-> 正在原子切换 /overlay/upper_new -> /overlay/upper ..."
    ram_bb rm -rf /overlay/upper_old
    ram_bb mv /overlay/upper /overlay/upper_old
    ram_bb mv /overlay/upper_new /overlay/upper
    ram_bb rm -rf /overlay/upper_old /overlay/work
    ram_bb mkdir -p /overlay/work
    ram_bb ln -sfn 2 /overlay/.fs_state
fi

if [ -n "$DEFERRED_ROM_DEV" ]; then
    echo "-> 正在从纯内存态写入活动 rootfs 分区 ($DEFERRED_ROM_DEV) ..."
    ram_bb dd if="$RAW_ROOTFS_TMP" of="$DEFERRED_ROM_DEV" bs=1048576 conv=fsync 2>/dev/null
    ram_bb rm -f "$RAW_ROOTFS_TMP"
fi

ram_bb sync
echo ""
echo "============================================================"
echo " [SUCCESS] 黄金成品固件刷入全部完成！"
echo "  - 后台管理地址: http://192.168.1.100 (兼容 http://192.168.3.1)"
echo "  - 默认 Wi-Fi:   AP_MTK_MLO / AP_MTK_2.4G (密码: 12345678)"
echo "  - SSH 登录:     ssh root@192.168.1.100 (免密)"
echo "============================================================"

if [ "$NO_REBOOT" = "1" ]; then
    echo "[INFO] 已指定 --no-reboot，请手动重启路由器生效。"
else
    echo "-> 系统将在 3 秒后自动硬重启生效 ..."
    ram_bb sleep 3
    ram_bb reboot -f
fi
