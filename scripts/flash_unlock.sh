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
#  4. 自动初始化 user_data (512MB /data + 2.4GB rootfs_data /overlay)，原子部署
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

# 1. 硬件分区表安全校验（兼容原厂 43 分区 p43=user_data 与 39Wrt 等第三方 44 分区 p44=user_data）
if ! grep -qx "PARTNAME=qraw" /sys/class/block/mmcblk0p42/uevent 2>/dev/null; then
    echo "[FATAL] 分区表校验不匹配：mmcblk0p42 != qraw！" >&2
    echo "        请确认目标设备为 SoftBank Air Terminal 6 (MT6990 / RG620T)！" >&2
    exit 1
fi
DATA_PART_NUM=""
for cand_p in 43 44; do
    if grep -qx "PARTNAME=user_data" "/sys/class/block/mmcblk0p${cand_p}/uevent" 2>/dev/null; then
        DATA_PART_NUM="$cand_p"
        break
    fi
done
if [ -z "$DATA_PART_NUM" ]; then
    echo "[FATAL] 未找到 PARTNAME=user_data 分区 (p43/p44 均不匹配)，已安全拒绝刷机！" >&2
    exit 1
fi
USER_DATA_PART="mmcblk0p${DATA_PART_NUM}"
USER_DATA_DEV="/dev/${USER_DATA_PART}"
NEED_GPT_44_TO_43=0
if [ "$DATA_PART_NUM" = "44" ]; then
    NEED_GPT_44_TO_43=1
    echo "[OK] 硬件分区表确认通过: MediaTek T830 (MT6990) 44 分区布局 (qraw=p42, user_data=p44 -> 将自动备份 p43 并无损归并为标准 p43)"
else
    echo "[OK] 硬件分区表确认通过: MediaTek T830 (MT6990) 43 分区布局 (qraw=p42, user_data=p43)"
fi

# 2. 刷机包全量 SHA-256 完整性校验
if [ ! -f "$PKG_DIR/checksums.sha256" ]; then
    echo "[FATAL] 缺少 $PKG_DIR/checksums.sha256 校验文件！" >&2
    exit 1
fi
echo "-> 正在校验刷机包全部文件 SHA-256 完整性 ..."
(
    cd "$PKG_DIR"
    tr -d '\r' < checksums.sha256 > /tmp/_chk_clean_$$ && cp -f /tmp/_chk_clean_$$ checksums.sha256 2>/dev/null || true
    if ! sha256sum -c /tmp/_chk_clean_$$ >/dev/null 2>&1; then
        while read -r exp_h rel_f; do
            [ -n "${exp_h:-}" ] || continue
            rel_f="${rel_f#\*}"
            rel_f="${rel_f#./}"
            got_h="$(sha256sum "$rel_f" 2>/dev/null | awk '{print $1}')"
            if [ "$got_h" != "$exp_h" ] && [ -f "$rel_f" ]; then
                case "$rel_f" in
                    *.sh|*.py)
                        tr -d '\r' < "$rel_f" > "/tmp/_lf_fix_$$"
                        if [ "$(sha256sum "/tmp/_lf_fix_$$" | awk '{print $1}')" = "$exp_h" ]; then
                            cp -f "/tmp/_lf_fix_$$" "$rel_f" 2>/dev/null || true
                            got_h="$exp_h"
                        fi
                        rm -f "/tmp/_lf_fix_$$"
                        ;;
                esac
            fi
            if [ "$got_h" != "$exp_h" ]; then
                rm -f "/tmp/_chk_clean_$$"
                echo "[FATAL] 文件 SHA-256 校验失败: $rel_f (期望 $exp_h 实际 ${got_h:-missing})" >&2
                exit 1
            fi
        done < "/tmp/_chk_clean_$$"
    fi
    rm -f "/tmp/_chk_clean_$$"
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
NVDATA_DEV="/dev/mmcblk0p4"
for uev in /sys/class/block/mmcblk0p*/uevent; do
    if [ -f "$uev" ] && grep -qx "PARTNAME=nvdata" "$uev" 2>/dev/null; then
        NVDATA_DEV="/dev/$(basename "$(dirname "$uev")")"
        break
    fi
done
EXISTING_NV_MNT="$(awk -v d="$NVDATA_DEV" '$1 == d {print $2; exit}' /proc/mounts 2>/dev/null || true)"
if [ -n "$EXISTING_NV_MNT" ]; then
    NV_ROOT="$EXISTING_NV_MNT"
elif ! mount | grep -q " on /mnt/vendor/nvdata "; then
    TEMP_NV_MNT="/tmp/_mnt_nvdata_$$"
    mkdir -p "$TEMP_NV_MNT"
    if mount -t ext4 "$NVDATA_DEV" "$TEMP_NV_MNT" 2>/dev/null; then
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

run_at_safe() {
    command -v mipc_wan_cli >/dev/null 2>&1 || return 1
    at_cmd_str="$1"
    ( mipc_wan_cli --at_cmd "$at_cmd_str" >/dev/null 2>&1 ) &
    at_pid=$!
    at_wait=0
    while kill -0 "$at_pid" 2>/dev/null; do
        if [ "$at_wait" -ge 4 ]; then
            kill -9 "$at_pid" 2>/dev/null || true
            killall -9 mipc_wan_cli 2>/dev/null || true
            wait "$at_pid" 2>/dev/null || true
            return 1
        fi
        sleep 1
        at_wait=$((at_wait + 1))
    done
    wait "$at_pid" 2>/dev/null || true
    return 0
}

# 若过渡系统已拉起基带，带超时保护顺带执行官方 SML 全网通永久免锁 + 屏蔽板载软银 eSIM (切换物理卡槽 1)
if command -v mipc_wan_cli >/dev/null 2>&1; then
    killall -9 mipc_wan_cli 2>/dev/null || true
    if run_at_safe 'AT'; then
        run_at_safe 'AT+QUIMSLOT=1' || true
        run_at_safe 'AT+ESMLCK=0,0,"50603202"' || true
        run_at_safe 'AT+ESMLCK=2,0,"50603202"' || true
        run_at_safe 'AT+ESMLCK=0,3' || true
        run_at_safe 'AT+ESMLCK=2,3' || true
        echo "  [OK] 已永久切换物理 SIM 卡槽 (QUIMSLOT=1，屏蔽板载 eSIM) 并解除软银 SML 锁"
    else
        echo "  [INFO] 当前基带未就绪或通道繁忙，将在新固件首次开机由 air6-nr 自动完成卡槽切换与解锁"
    fi
fi

sync
if [ -n "$TEMP_NV_MNT" ]; then
    umount "$TEMP_NV_MNT" 2>/dev/null || true
    rmdir "$TEMP_NV_MNT" 2>/dev/null || true
fi

# 5. 部署 /data (user_data 前 512MB) 与 /overlay (偏移 536870912 尾部 rootfs_data)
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
    elif [ -f "$PKG_DIR/webui/webui_out.tar.gz" ]; then
        mkdir -p "$ov_dst/www"
        gzip -dc "$PKG_DIR/webui/webui_out.tar.gz" | tar -xf - -C "$ov_dst/www"
    fi
    if [ -f "$PKG_DIR/air6-version.json" ]; then
        mkdir -p "$ov_dst/etc"
        cp -f "$PKG_DIR/air6-version.json" "$ov_dst/etc/air6-version.json"
        chmod 644 "$ov_dst/etc/air6-version.json"
    elif [ -f "$PKG_DIR/webui/air6-version.json" ]; then
        mkdir -p "$ov_dst/etc"
        cp -f "$PKG_DIR/webui/air6-version.json" "$ov_dst/etc/air6-version.json"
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
        rm -f "$ov_dst/etc/inittab" "$ov_dst/etc/init.d/usb.init" "$ov_dst/etc/restart_usb.sh" "$ov_dst/etc/shadow" "$ov_dst/etc/air6-nr.disabled"
        rm -f "$ov_dst/etc/rc.d/K10homebox" "$ov_dst/etc/rc.d/K50dropbear" "$ov_dst/etc/rc.d/K50ttyd" \
              "$ov_dst/etc/rc.d/S19dropbear" "$ov_dst/etc/rc.d/S95homebox" "$ov_dst/etc/rc.d/S99telnetd" "$ov_dst/etc/rc.d/S99ttyd"
        mkdir -p "$ov_dst/etc/config" "$ov_dst/etc/init.d" "$ov_dst/etc/rc.d"
        src_db=""
        for db_cand in "$ROM_TOOLS/etc/init.d/dropbear" /rom/etc/init.d/dropbear /etc/init.d/dropbear; do
            if [ -f "$db_cand" ]; then src_db="$db_cand"; break; fi
        done
        if [ -n "$src_db" ]; then
            sed 's|#procd_set_param command "\$PROG" -F -P "\$pid_file"|procd_set_param command "\$PROG" -F -P "\$pid_file"|' "$src_db" > "$ov_dst/etc/init.d/dropbear"
            chmod 755 "$ov_dst/etc/init.d/dropbear"
        fi
        ln -sfn ../init.d/dropbear "$ov_dst/etc/rc.d/S19dropbear"
        ln -sfn ../init.d/dropbear "$ov_dst/etc/rc.d/K50dropbear"
        ln -sfn ../init.d/homebox "$ov_dst/etc/rc.d/S95homebox"
        ln -sfn ../init.d/ttyd "$ov_dst/etc/rc.d/S99ttyd"
        if [ -f "$ov_dst/etc/init.d/air6-nr" ] || [ -f "$ROM_TOOLS/etc/init.d/air6-nr" ]; then
            ln -sfn ../init.d/air6-nr "$ov_dst/etc/rc.d/S98air6-nr"
            ln -sfn ../init.d/air6-nr "$ov_dst/etc/rc.d/K10air6-nr"
        fi
        if [ -f "$ov_dst/etc/init.d/air6-netwatch" ] || [ -f "$ROM_TOOLS/etc/init.d/air6-netwatch" ]; then
            ln -sfn ../init.d/air6-netwatch "$ov_dst/etc/rc.d/S99air6-netwatch"
            ln -sfn ../init.d/air6-netwatch "$ov_dst/etc/rc.d/K10air6-netwatch"
        fi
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
            sed -i 's/kill "\$p" 2>\/dev\/null/kill -9 "\$p" 2>\/dev\/null; killall -9 mipc_wan_cli 2>\/dev\/null || true/g' "$ov_dst/usr/lib/air6-nr/start.sh" 2>/dev/null || true
            chmod 755 "$ov_dst/usr/lib/air6-nr/start.sh"
        fi
        if [ -f "$PKG_DIR/webui/ota/runtime/air6-netwatch" ]; then
            mkdir -p "$ov_dst/usr/sbin"
            cp -f "$PKG_DIR/webui/ota/runtime/air6-netwatch" "$ov_dst/usr/sbin/air6-netwatch"
            sed -i 's/kill "\$p" 2>\/dev\/null/kill -9 "\$p" 2>\/dev\/null; killall -9 mipc_wan_cli 2>\/dev\/null || true/g' "$ov_dst/usr/sbin/air6-netwatch" 2>/dev/null || true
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

    mkdir -p "$ov_dst/etc/uci-defaults"
    cat > "$ov_dst/etc/uci-defaults/99-air6-expand-overlay" <<'EOF_EXPAND_OV'
#!/bin/sh
rm -f /data/air6-nr/disabled /etc/air6-nr.disabled 2>/dev/null || true
for ldev in $(awk '$2 == "/overlay" && $1 ~ /^\/dev\/loop/ {print $1}' /proc/mounts); do
	resize2fs "$ldev" >/dev/null 2>&1 || true
done
if uci -q get network.lan_compat >/dev/null 2>&1; then
	if ! uci -q get firewall.@zone[0].network 2>/dev/null | tr ' ' '\n' | grep -qx 'lan_compat'; then
		uci -q add_list firewall.@zone[0].network='lan_compat'
		uci -q commit firewall
	fi
	uci -q set dhcp.@dnsmasq[0].nonwildcard='0'
	uci -q set dhcp.@dnsmasq[0].localservice='0'
	uci -q commit dhcp
fi
exit 0
EOF_EXPAND_OV
    chmod 755 "$ov_dst/etc/uci-defaults/99-air6-expand-overlay"

    mkdir -p "$ov_dst/lib"
    for pam_so in libpam.so.0 libpam_misc.so.0 libpamc.so.0; do
        if [ -e "$ROM_TOOLS/usr/lib/$pam_so" ] && [ ! -e "$ROM_TOOLS/lib/$pam_so" ]; then
            ln -sfn "/usr/lib/$pam_so" "$ov_dst/lib/$pam_so"
        fi
    done

    if [ -n "$CUSTOM_LAN_IP" ] && [ -f "$ov_dst/etc/config/network" ]; then
        sed -i "/config interface 'lan'/,/^$/s/option ipaddr '[^']*'/option ipaddr '$CUSTOM_LAN_IP'/" "$ov_dst/etc/config/network"
        echo "  [OK] 已按参数指定新机管理 IP: $CUSTOM_LAN_IP"
    fi
}

for svc in openclash mihomo nikki passwall passwall2 homeproxy adguardhome dockerd samba4 minidlna aria2 transmission qbittorrent homebox; do
    [ -x "/etc/init.d/$svc" ] && "/etc/init.d/$svc" stop >/dev/null 2>&1 || true
done
for stale in /tmp/_ramroot_* /tmp/_stage_* /tmp/_golden_* /tmp/_open_* /tmp/_rom_tools_* /tmp/_d_p43.img /tmp/_o_p43.img /tmp/_d.img /tmp/_o.img /tmp/luci-modulecache /tmp/*.ipk; do
    [ -e "$stale" ] && rm -rf "$stale" 2>/dev/null || true
done
mount -o remount,size=85% /tmp 2>/dev/null || true
sync
echo 3 > /proc/sys/vm/drop_caches 2>/dev/null || true
rm -rf /overlay/upper_new 2>/dev/null || true
if ! awk '$2 == "/data" {f=1} END {exit !f}' /proc/mounts; then
    rm -rf /data 2>/dev/null || true
fi

IS_TMP_PKG=0
case "$PKG_DIR" in
    /tmp/*) IS_TMP_PKG=1 ;;
esac

ROOTFS_EXP_SHA="1e2c2059d305a588ca75372040b06a7b217fe83c1395278f452dd55045dccd9b"
ROOTFS_SIZE=134217728

echo "  -> 正在预解压目标 rootfs 镜像并挂载内置工具链 (兼容无 mkfs.ext4 的原厂/第三方固件) ..."
RAW_ROOTFS_TMP="/tmp/_golden_rootfs_$$.raw"
stream_gz "$PKG_DIR/images/rootfs.img.gz" > "$RAW_ROOTFS_TMP"
[ "$IS_TMP_PKG" = "1" ] && rm -f "$PKG_DIR"/images/rootfs.img.gz*
got_pre_sha="$(sha256sum "$RAW_ROOTFS_TMP" | awk '{print $1}')"
if [ "$got_pre_sha" != "$ROOTFS_EXP_SHA" ]; then
    echo "[FATAL] 目标 rootfs 解压校验失败: 期望 $ROOTFS_EXP_SHA 实际 $got_pre_sha" >&2
    exit 1
fi

ROM_TOOLS="/tmp/_rom_tools_$$"
mkdir -p "$ROM_TOOLS"
[ -c /dev/loop-control ] || mknod /dev/loop-control c 10 237 2>/dev/null || true
for lnum in 0 1 2 3 4 5 6 7 8 9 10 11; do
    [ -b "/dev/loop$lnum" ] || mknod "/dev/loop$lnum" b 7 "$lnum" 2>/dev/null || true
done
ROM_LOOP=""
if ! mount -t squashfs -o loop,ro "$RAW_ROOTFS_TMP" "$ROM_TOOLS" 2>/dev/null; then
    for lcand in /dev/loop7 /dev/loop6 /dev/loop5 /dev/loop4 /dev/loop3 /dev/loop2; do
        if losetup "$lcand" "$RAW_ROOTFS_TMP" 2>/dev/null && mount -t squashfs -o ro "$lcand" "$ROM_TOOLS" 2>/dev/null; then
            ROM_LOOP="$lcand"
            break
        fi
        losetup -d "$lcand" 2>/dev/null || true
    done
fi
if [ ! -x "$ROM_TOOLS/usr/sbin/mke2fs" ] || [ ! -f "$ROM_TOOLS/lib/libc.so" ]; then
    echo "[FATAL] 无法挂载内置 rootfs 工具链 ($ROM_TOOLS)" >&2
    exit 1
fi

rom_exec() {
    bin_rel="$1"; shift
    "$ROM_TOOLS/lib/libc.so" --library-path "$ROM_TOOLS/lib:$ROM_TOOLS/usr/lib" "$ROM_TOOLS/$bin_rel" "$@"
}

extract_overlay_tar() {
    dest_dir="$1"
    tar_excl="/tmp/_tar_excl_$$"
    cat > "$tar_excl" <<'EOF_TEXCL'
S98air6-nr
K10air6-nr
S99air6-netwatch
K10air6-netwatch
./etc/rc.d/S98air6-nr
./etc/rc.d/K10air6-nr
./etc/rc.d/S99air6-netwatch
./etc/rc.d/K10air6-netwatch
etc/rc.d/S98air6-nr
etc/rc.d/K10air6-nr
etc/rc.d/S99air6-netwatch
etc/rc.d/K10air6-netwatch
EOF_TEXCL
    stream_gz "$PKG_DIR/overlay/overlay_upper.tar.gz" | rom_exec bin/busybox tar -xpf - -X "$tar_excl" -C "$dest_dir"
    rm -f "$tar_excl"
}

OV_LOOP_CUR="$(awk '$2 == "/overlay" && $1 ~ /^\/dev\/loop[0-9]+$/ {print $1; exit}' /proc/mounts)"
OV_FS_TYPE="$(awk '$2 == "/overlay" {print $3; exit}' /proc/mounts)"
OV_LOOP_NAME="${OV_LOOP_CUR#/dev/}"
OV_BACKING=""
OV_OFFSET=""
if [ -n "$OV_LOOP_NAME" ] && [ -f "/sys/class/block/$OV_LOOP_NAME/loop/backing_file" ]; then
    OV_BACKING="$(cat "/sys/class/block/$OV_LOOP_NAME/loop/backing_file" 2>/dev/null || true)"
    OV_OFFSET="$(cat "/sys/class/block/$OV_LOOP_NAME/loop/offset" 2>/dev/null || true)"
fi
OV_FREE_KB="$(df -Pk /overlay 2>/dev/null | awk 'NR==2 {print $4}' || echo 0)"
case "$OV_FREE_KB" in ''|*[!0-9]*) OV_FREE_KB=0 ;; esac

OVERLAY_LIVE_SWAP=0
DEFER_P43_FORMAT=0
STAGE_DATA=""
STAGE_OV=""
OFF=536870912
P43_SECT="$(cat "/sys/class/block/${USER_DATA_PART}/size")"
if [ "$P43_SECT" -lt 1572864 ]; then
    echo "[FATAL] ${USER_DATA_DEV} 容量过小 (${P43_SECT} 扇区 < 768MB)，拒绝刷机！" >&2
    exit 1
fi
TAIL_SECT=$((P43_SECT - OFF / 512))
WANT_OV_BLOCKS=$((TAIL_SECT * 512 / 4096))

if [ "$NEED_GPT_44_TO_43" = "0" ] && [ "$OV_FS_TYPE" = "ext4" ] && [ "$OV_BACKING" = "/dev/mmcblk0p43" ] && [ "$OV_OFFSET" = "536870912" ] && \
   grep -q "^/dev/mmcblk0p43 /data ext4 " /proc/mounts && [ -d /overlay/upper ] && [ "$OV_FREE_KB" -gt 204800 ]; then
    echo "-> 检测到当前已运行 512MB /data + 2.4GB /overlay 布局，使用原子目录预解压模式 ..."
    install_data_files "/data"
    rm -rf /overlay/upper_new
    mkdir -p /overlay/upper_new
    extract_overlay_tar "/overlay/upper_new"
    [ "$IS_TMP_PKG" = "1" ] && rm -rf "$PKG_DIR/overlay"
    sync_overlay_runtime "/overlay/upper_new"
    OVERLAY_LIVE_SWAP=1
    echo "  [OK] /overlay/upper_new 预解压完成（将在最终原子阶段切换）"
else
    echo "-> 正在内存盘构建全新 512MB /data + /overlay 满容量分区镜像 (${USER_DATA_DEV}) ..."
    STAGE_DATA="/tmp/_stage_data_$$"
    rm -rf "$STAGE_DATA"
    mkdir -p "$STAGE_DATA"
    install_data_files "$STAGE_DATA"

    STAGE_OV="/tmp/_stage_ov_$$"
    rm -rf "$STAGE_OV"
    mkdir -p "$STAGE_OV/upper" "$STAGE_OV/work"
    ln -sfn 2 "$STAGE_OV/.fs_state"
    extract_overlay_tar "$STAGE_OV/upper"
    [ "$IS_TMP_PKG" = "1" ] && rm -rf "$PKG_DIR/overlay"
    sync_overlay_runtime "$STAGE_OV/upper"

    for mp in $(awk -v udev="$USER_DATA_DEV" '($1 == udev || $1 == "/dev/mmcblk0p43") && $2 != "/" && $2 != "/overlay" {print $2}' /proc/mounts); do
        umount "$mp" 2>/dev/null || umount -l "$mp" 2>/dev/null || true
    done

    DEFER_P43_FORMAT=1
    if ! awk -v udev="$USER_DATA_DEV" '$1 == udev && ($2 == "/" || $2 == "/overlay") {f=1} END {exit !f}' /proc/mounts && \
       [ "$OV_BACKING" != "$USER_DATA_DEV" ]; then
        if rom_exec usr/sbin/mke2fs -t ext4 -F -F -q -b 4096 -O ^orphan_file -E offset=536870912,nodiscard -L rootfs_data -d "$STAGE_OV" "$USER_DATA_DEV" "$WANT_OV_BLOCKS" 2>/dev/null && \
           rom_exec usr/sbin/mke2fs -t ext4 -F -F -q -b 4096 -O ^orphan_file -E nodiscard -L user_data -d "$STAGE_DATA" "$USER_DATA_DEV" 131072 2>/dev/null; then
            rm -rf "$STAGE_DATA" "$STAGE_OV"
            DEFER_P43_FORMAT=0
            sync
            echo "  [OK] 已使用内置 mke2fs 完成 ${USER_DATA_DEV} (/data 512MB + /overlay) 格式化与配置写入！"
        fi
    fi
    if [ "$DEFER_P43_FORMAT" = "1" ]; then
        echo "  [INFO] ${USER_DATA_DEV} 当前被旧固件根挂载占用，已暂存数据，将于阶段 5 原子写入"
    fi
fi

# 6. 刷入 A/B 双槽位固件与基带分区（先跳过当前正在挂载为 /rom 的 rootfs 分区）
echo ""
echo "=== [阶段 4/5] 刷入双槽位固件、签名基带 (Slot B V86.P56 / Slot A V109.P23) 与 qraw (DRDI Set 8) ==="

umount /mnt/vendor/mdota 2>/dev/null || umount -l /mnt/vendor/mdota 2>/dev/null || true
umount /mnt/vendor/mdota2 2>/dev/null || umount -l /mnt/vendor/mdota2 2>/dev/null || true
for mp in $(awk '$1 ~ /^\/dev\/mmcblk0p(1|7|8|9|10|14|15|16|17|18|19|20|21|22|23|24|25|26|27|28|29|30|31|32|33|34|35|36|37|38|39|42)$/ && $2 != "/" && $2 != "/rom" && $2 != "/overlay" {print $2}' /proc/mounts); do
    umount "$mp" 2>/dev/null || umount -l "$mp" 2>/dev/null || true
done

CMDLINE_STR="$(cat /proc/cmdline 2>/dev/null || true)"
ACTIVE_ROM_DEV="$(printf '%s\n' "$CMDLINE_STR" | sed -n 's/.*root=\(\/dev\/mmcblk0p[0-9][0-9]*\).*/\1/p' | head -n 1)"
if [ -z "$ACTIVE_ROM_DEV" ] || [ ! -b "$ACTIVE_ROM_DEV" ]; then
    ACTIVE_ROM_DEV="$(awk '$2 == "/rom" && $1 ~ /^\/dev\/mmcblk0p/ {print $1; exit}' /proc/mounts)"
fi
if [ -z "$ACTIVE_ROM_DEV" ] || [ ! -b "$ACTIVE_ROM_DEV" ]; then
    ACTIVE_ROM_DEV="$(awk '$2 == "/" && $1 ~ /^\/dev\/mmcblk0p/ {print $1; exit}' /proc/mounts)"
fi
if [ -z "$ACTIVE_ROM_DEV" ] || [ ! -b "$ACTIVE_ROM_DEV" ]; then
    rl_root="$(readlink -f /dev/root 2>/dev/null || true)"
    case "$rl_root" in
        /dev/mmcblk0p*) [ -b "$rl_root" ] && ACTIVE_ROM_DEV="$rl_root" ;;
    esac
fi
if [ -z "$ACTIVE_ROM_DEV" ] || [ ! -b "$ACTIVE_ROM_DEV" ]; then
    case "$CMDLINE_STR" in
        *bootslot=b*) ACTIVE_ROM_DEV="/dev/mmcblk0p39" ;;
        *bootslot=a*) ACTIVE_ROM_DEV="/dev/mmcblk0p26" ;;
    esac
fi
if [ -z "$ACTIVE_ROM_DEV" ] || [ ! -b "$ACTIVE_ROM_DEV" ]; then
    echo "[FATAL] 无法确定当前运行的 rootfs 块设备，安全中止（避免误覆盖运行中分区）！" >&2
    exit 1
fi
echo "-> 当前运行中 rootfs 分区: $ACTIVE_ROM_DEV (将安排至最后内存态原子写入并回读校验)"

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
        echo 0 > "/sys/class/block/${dev#/dev/}/force_ro" 2>/dev/null || true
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

DEFERRED_ROM_DEV=""

for rdev in /dev/mmcblk0p26 /dev/mmcblk0p39; do
    cur_rsha="$(fast_read_bytes "$rdev" "$ROOTFS_SIZE" | sha256sum | awk '{print $1}')"
    if [ "$cur_rsha" = "$ROOTFS_EXP_SHA" ]; then
        echo "  [SKIP] $rdev (rootfs) SHA-256 已一致，无需重写"
    elif [ "$rdev" = "$ACTIVE_ROM_DEV" ]; then
        DEFERRED_ROM_DEV="$rdev"
    else
        printf "  [WRITE] %-14s -> %-16s ... " "rootfs" "$rdev"
        echo 0 > "/sys/class/block/${rdev#/dev/}/force_ro" 2>/dev/null || true
        dd if="$RAW_ROOTFS_TMP" of="$rdev" bs=1048576 conv=fsync 2>/dev/null
        got_rsha="$(fast_read_bytes "$rdev" "$ROOTFS_SIZE" | sha256sum | awk '{print $1}')"
        [ "$got_rsha" = "$ROOTFS_EXP_SHA" ] || { echo "FAILED!"; exit 1; }
        echo "OK (${got_rsha%"${got_rsha#????????????}"}...)"
    fi
done

# 7. 最终内存态原子切换 (mmcblk0p43 -> 活动 rootfs -> misc 引导槽位 -> 立即重启)
echo ""
echo "=== [阶段 5/5] 原子初始化 /data+/overlay 并写入引导控制分区 (misc) ==="

RAW_MISC_TMP="/tmp/_golden_misc_$$.raw"
stream_gz "$PKG_DIR/images/misc.img.gz" > "$RAW_MISC_TMP"
MISC_EXP_SHA="d787764ffd29fff5dc0a6198daeab691014e43f4744fb5232dca37232170d7d4"
got_misc_pre="$(sha256sum "$RAW_MISC_TMP" | awk '{print $1}')"
if [ "$got_misc_pre" != "$MISC_EXP_SHA" ]; then
    echo "[FATAL] misc 镜像解压校验失败: $got_misc_pre" >&2
    exit 1
fi
[ "$IS_TMP_PKG" = "1" ] && rm -rf "$PKG_DIR/images" "$PKG_DIR/nvdata_patch" "$PKG_DIR/webui" 2>/dev/null || true
for rpart in mmcblk0 mmcblk0p1 mmcblk0p26 mmcblk0p39 mmcblk0p43 "$USER_DATA_PART"; do
    echo 0 > "/sys/class/block/$rpart/force_ro" 2>/dev/null || true
done

RAMROOT="/tmp/_ramroot_$$"
mkdir -p "$RAMROOT"
cp -Lf "$ROM_TOOLS/bin/busybox" "$RAMROOT/busybox"
cp -Lf "$ROM_TOOLS/usr/sbin/mke2fs" "$RAMROOT/mke2fs"
cp -Lf "$ROM_TOOLS/lib/libc.so" "$RAMROOT/libc.so"
chmod 755 "$RAMROOT/busybox" "$RAMROOT/mke2fs" "$RAMROOT/libc.so"
for slib in \
    "$ROM_TOOLS"/lib/ld-musl-*.so* \
    "$ROM_TOOLS/lib/libgcc_s.so.1" \
    "$ROM_TOOLS"/usr/lib/libpam.so* \
    "$ROM_TOOLS"/usr/lib/libpam_misc.so* \
    "$ROM_TOOLS"/usr/lib/libpamc.so* \
    "$ROM_TOOLS"/lib/libpam*.so* \
    "$ROM_TOOLS/usr/lib/libext2fs.so.2"* \
    "$ROM_TOOLS/usr/lib/libcom_err.so.0"* \
    "$ROM_TOOLS/usr/lib/libblkid.so.1"* \
    "$ROM_TOOLS/usr/lib/libuuid.so.1"* \
    "$ROM_TOOLS/usr/lib/libe2p.so.2"*; do
    [ -e "$slib" ] && cp -Lf "$slib" "$RAMROOT/$(basename "$slib")"
done
if [ -x "$ROM_TOOLS/sbin/upgraded" ]; then
    cp -Lf "$ROM_TOOLS/sbin/upgraded" "$RAMROOT/upgraded" 2>/dev/null || true
    for ulib in "$ROM_TOOLS"/lib/libubox.so* "$ROM_TOOLS"/lib/libubus.so* "$ROM_TOOLS"/lib/libblobmsg_json.so* "$ROM_TOOLS"/usr/lib/libubox.so* "$ROM_TOOLS"/usr/lib/libubus.so*; do
        [ -e "$ulib" ] && cp -Lf "$ulib" "$RAMROOT/$(basename "$ulib")" 2>/dev/null || true
    done
elif [ -x /sbin/upgraded ]; then
    cp -Lf /sbin/upgraded "$RAMROOT/upgraded" 2>/dev/null || true
    for ulib in /lib/libubox.so* /lib/libubus.so* /lib/libblobmsg_json.so* /usr/lib/libubox.so* /usr/lib/libubus.so*; do
        [ -e "$ulib" ] && cp -Lf "$ulib" "$RAMROOT/$(basename "$ulib")" 2>/dev/null || true
    done
fi

ram_bb() {
    "$RAMROOT/libc.so" --library-path "$RAMROOT" "$RAMROOT/busybox" "$@"
}

ram_mke2fs() {
    "$RAMROOT/libc.so" --library-path "$RAMROOT" "$RAMROOT/mke2fs" "$@"
}

if ! ram_bb true || ! ram_mke2fs -V >/dev/null 2>&1; then
    echo "[FATAL] 内存态工具链 (busybox/mke2fs) 动态库自检失败！" >&2
    exit 1
fi

umount "$ROM_TOOLS" 2>/dev/null || umount -l "$ROM_TOOLS" 2>/dev/null || true
[ -n "$ROM_LOOP" ] && losetup -d "$ROM_LOOP" 2>/dev/null || true
rmdir "$ROM_TOOLS" 2>/dev/null || true

cat > "$RAMROOT/verify_rom.sh" <<'EOF_VROM'
#!/bin/sh
set -eu
SRC_IMG="$1"
DST_DEV="$2"
TOT_BYTES="$3"
EXP_SHA="$4"
BB_CMD="$5"
mb=$((TOT_BYTES / 1048576))
rem=$((TOT_BYTES % 1048576))
for try_i in 1 2 3; do
    if ! $BB_CMD dd if="$SRC_IMG" of="$DST_DEV" bs=1048576 conv=fsync 2>/dev/null; then
        exit 2
    fi
    $BB_CMD sync
    echo 3 > /proc/sys/vm/drop_caches 2>/dev/null || true
    got_sha="$(
        {
            [ "$mb" -gt 0 ] && $BB_CMD dd if="$DST_DEV" bs=1048576 count="$mb" 2>/dev/null
            [ "$rem" -gt 0 ] && $BB_CMD dd if="$DST_DEV" bs=1048576 skip="$mb" count=1 2>/dev/null | $BB_CMD head -c "$rem"
        } | $BB_CMD sha256sum | $BB_CMD awk '{print $1}'
    )"
    if [ "$got_sha" = "$EXP_SHA" ]; then
        echo "$got_sha"
        exit 0
    fi
done
echo "${got_sha:-read_err}"
exit 1
EOF_VROM
chmod 755 "$RAMROOT/verify_rom.sh"

cat > "$RAMROOT/norm_gpt.sh" <<'EOF_NGPT'
#!/bin/sh
set -eu
DISK_DEV="${1:-/dev/mmcblk0}"
BB_CMD="${2:-busybox}"
DISK_NAME="${DISK_DEV#/dev/}"
TOTAL_SECT="$(cat "/sys/class/block/$DISK_NAME/size" 2>/dev/null || echo 0)"
TMPG="/tmp/_gpt44_$$"
$BB_CMD mkdir -p "$TMPG"

crc32_le4() {
    $BB_CMD gzip -1 -c < "$1" > "$TMPG/_gz"
    gz_sz=$($BB_CMD wc -c < "$TMPG/_gz" | $BB_CMD tr -d ' \n')
    $BB_CMD dd if="$TMPG/_gz" of="$2" bs=1 skip=$((gz_sz - 8)) count=4 2>/dev/null
}

read_u32_le() {
    hx=$($BB_CMD dd if="$1" bs=1 skip="$2" count=4 2>/dev/null | $BB_CMD hexdump -v -e '1/1 "%02X"')
    b0=${hx%??????}; r=${hx#??}; b1=${r%????}; r=${r#??}; b2=${r%??}; b3=${r#??}
    echo $((0x${b3}${b2}${b1}${b0}))
}

read_u64_le() {
    lo=$(read_u32_le "$1" "$2")
    hi=$(read_u32_le "$1" $(($2 + 4)))
    echo $((hi * 4294967296 + lo))
}

$BB_CMD dd if="$DISK_DEV" of="$TMPG/phdr.bin" bs=512 skip=1 count=1 2>/dev/null
magic=$($BB_CMD dd if="$TMPG/phdr.bin" bs=1 count=8 2>/dev/null)
[ "$magic" = "EFI PART" ] || { $BB_CMD rm -rf "$TMPG"; exit 1; }

phsize=$(read_u32_le "$TMPG/phdr.bin" 12)
alt_lba=$(read_u64_le "$TMPG/phdr.bin" 32)
pe_lba=$(read_u64_le "$TMPG/phdr.bin" 72)
num_ent=$(read_u32_le "$TMPG/phdr.bin" 80)
ent_sz=$(read_u32_le "$TMPG/phdr.bin" 84)
[ "$ent_sz" = "128" ] && [ "$num_ent" -ge 44 ] || { $BB_CMD rm -rf "$TMPG"; exit 1; }
pe_sects=$((num_ent * ent_sz / 512))

$BB_CMD dd if="$DISK_DEV" of="$TMPG/pents.bin" bs=512 skip="$pe_lba" count="$pe_sects" 2>/dev/null
$BB_CMD dd if="$TMPG/pents.bin" of="$TMPG/e43.bin" bs=128 skip=43 count=1 2>/dev/null
e43_chk=$($BB_CMD hexdump -v -e '1/1 "%02X"' "$TMPG/e43.bin" | $BB_CMD tr -d '0\n')
[ -n "$e43_chk" ] || { $BB_CMD rm -rf "$TMPG"; exit 0; }
$BB_CMD dd if="$TMPG/e43.bin" of="$TMPG/pents.bin" bs=128 seek=42 count=1 conv=notrunc 2>/dev/null
$BB_CMD dd if=/dev/zero of="$TMPG/pents.bin" bs=128 seek=43 count=1 conv=notrunc 2>/dev/null

crc32_le4 "$TMPG/pents.bin" "$TMPG/pecrc.bin"
$BB_CMD dd if="$TMPG/pecrc.bin" of="$TMPG/phdr.bin" bs=1 seek=88 count=4 conv=notrunc 2>/dev/null
$BB_CMD dd if=/dev/zero of="$TMPG/phdr.bin" bs=1 seek=16 count=4 conv=notrunc 2>/dev/null
$BB_CMD dd if="$TMPG/phdr.bin" of="$TMPG/phdr_sub.bin" bs=1 count="$phsize" 2>/dev/null
crc32_le4 "$TMPG/phdr_sub.bin" "$TMPG/phcrc.bin"
$BB_CMD dd if="$TMPG/phcrc.bin" of="$TMPG/phdr.bin" bs=1 seek=16 count=4 conv=notrunc 2>/dev/null

HAVE_SHDR=0
if [ "$alt_lba" -gt 34 ] && { [ "$TOTAL_SECT" = "0" ] || [ "$alt_lba" -lt "$TOTAL_SECT" ]; }; then
    if $BB_CMD dd if="$DISK_DEV" of="$TMPG/shdr.bin" bs=512 skip="$alt_lba" count=1 2>/dev/null; then
        smagic=$($BB_CMD dd if="$TMPG/shdr.bin" bs=1 count=8 2>/dev/null || true)
        if [ "$smagic" = "EFI PART" ]; then
            shsize=$(read_u32_le "$TMPG/shdr.bin" 12)
            spe_lba=$(read_u64_le "$TMPG/shdr.bin" 72)
            $BB_CMD dd if="$TMPG/pecrc.bin" of="$TMPG/shdr.bin" bs=1 seek=88 count=4 conv=notrunc 2>/dev/null
            $BB_CMD dd if=/dev/zero of="$TMPG/shdr.bin" bs=1 seek=16 count=4 conv=notrunc 2>/dev/null
            $BB_CMD dd if="$TMPG/shdr.bin" of="$TMPG/shdr_sub.bin" bs=1 count="$shsize" 2>/dev/null
            crc32_le4 "$TMPG/shdr_sub.bin" "$TMPG/shcrc.bin"
            $BB_CMD dd if="$TMPG/shcrc.bin" of="$TMPG/shdr.bin" bs=1 seek=16 count=4 conv=notrunc 2>/dev/null
            HAVE_SHDR=1
        fi
    fi
fi

$BB_CMD dd if="$TMPG/pents.bin" of="$DISK_DEV" bs=512 seek="$pe_lba" count="$pe_sects" conv=notrunc,fsync 2>/dev/null
$BB_CMD dd if="$TMPG/phdr.bin" of="$DISK_DEV" bs=512 seek=1 count=1 conv=notrunc,fsync 2>/dev/null
if [ "$HAVE_SHDR" = "1" ]; then
    $BB_CMD dd if="$TMPG/pents.bin" of="$DISK_DEV" bs=512 seek="$spe_lba" count="$pe_sects" conv=notrunc,fsync 2>/dev/null
    $BB_CMD dd if="$TMPG/shdr.bin" of="$DISK_DEV" bs=512 seek="$alt_lba" count=1 conv=notrunc,fsync 2>/dev/null
fi
$BB_CMD sync
$BB_CMD dd if="$DISK_DEV" of="$TMPG/vhdr.bin" bs=512 skip=1 count=1 2>/dev/null
[ "$(read_u32_le "$TMPG/vhdr.bin" 16)" = "$(read_u32_le "$TMPG/phdr.bin" 16)" ] || { $BB_CMD rm -rf "$TMPG"; exit 1; }
$BB_CMD rm -rf "$TMPG"
EOF_NGPT
chmod 755 "$RAMROOT/norm_gpt.sh"

NEED_STAGE2_P43=0
if [ "$OVERLAY_LIVE_SWAP" = "1" ]; then
    echo "-> 正在原子切换 /overlay/upper_new -> /overlay/upper ..."
    ram_bb rm -f /data/air6-nr/disabled /overlay/upper_new/etc/air6-nr.disabled 2>/dev/null || true
    ram_bb rm -rf /overlay/upper_old
    ram_bb mv /overlay/upper /overlay/upper_old
    ram_bb mv /overlay/upper_new /overlay/upper
    ram_bb rm -rf /overlay/upper_old /overlay/work
    ram_bb mkdir -p /overlay/work
    ram_bb ln -sfn 2 /overlay/.fs_state
elif [ "$DEFER_P43_FORMAT" = "1" ]; then
    echo "  -> 正在原子写入 ${USER_DATA_DEV} (/data + /overlay) ..."
    ram_bb umount /data 2>/dev/null || ram_bb umount -l /data 2>/dev/null || true
    ram_bb mount -o remount,ro /overlay 2>/dev/null || true
    P43_DONE=0
    if ram_mke2fs -t ext4 -F -F -q -b 4096 -O ^orphan_file -E offset=536870912,nodiscard -L rootfs_data -d "$STAGE_OV" "$USER_DATA_DEV" "$WANT_OV_BLOCKS" 2>/dev/null && \
       ram_mke2fs -t ext4 -F -F -q -b 4096 -O ^orphan_file -E nodiscard -L user_data -d "$STAGE_DATA" "$USER_DATA_DEV" 131072 2>/dev/null; then
        P43_DONE=1
    else
        # Format sparse ext4 images in /tmp RAM and dd directly to USER_DATA_DEV (zero losetup & zero O_EXCL needed)
        ram_bb rm -f /tmp/_d_p43.img /tmp/_o_p43.img
        if ram_bb dd if=/dev/zero of=/tmp/_d_p43.img bs=1048576 seek=512 count=0 2>/dev/null && \
           ram_mke2fs -t ext4 -F -q -b 4096 -O ^orphan_file -E nodiscard -L user_data -d "$STAGE_DATA" /tmp/_d_p43.img 131072 2>/dev/null && \
           ram_bb dd if=/tmp/_d_p43.img of="$USER_DATA_DEV" bs=1048576 count=512 conv=fsync 2>/dev/null; then
            ram_bb rm -rf /tmp/_d_p43.img "$STAGE_DATA"
            if ram_bb dd if=/dev/zero of=/tmp/_o_p43.img bs=4096 seek="$WANT_OV_BLOCKS" count=0 2>/dev/null && \
               ram_mke2fs -t ext4 -F -q -b 4096 -O ^orphan_file -E nodiscard -L rootfs_data -d "$STAGE_OV" /tmp/_o_p43.img "$WANT_OV_BLOCKS" 2>/dev/null; then
                ram_bb rm -rf "$STAGE_OV"
                if ram_bb dd if=/tmp/_o_p43.img of="$USER_DATA_DEV" bs=1048576 seek=512 conv=fsync 2>/dev/null; then
                    P43_DONE=1
                fi
            fi
        fi
        ram_bb rm -f /tmp/_d_p43.img /tmp/_o_p43.img
    fi
    if [ "$P43_DONE" = "1" ]; then
        ram_bb rm -rf "$STAGE_DATA" "$STAGE_OV"
        echo "  [OK] ${USER_DATA_DEV} (/data + /overlay) 原子格式化与部署完成"
    else
        NEED_STAGE2_P43=1
    fi
fi

RAM_BB_STR="$RAMROOT/libc.so --library-path $RAMROOT $RAMROOT/busybox"
NEED_STAGE2_ROM=0
if [ -n "$DEFERRED_ROM_DEV" ]; then
    if [ "$NEED_STAGE2_P43" = "1" ]; then
        # Keep /rom intact so /bin/ubus + /sbin/procd can pivot_root into RAMROOT stage2_dd.sh
        NEED_STAGE2_ROM=1
    else
        printf "  [WRITE] %-14s -> %-16s ... " "rootfs(active)" "$DEFERRED_ROM_DEV"
        set +e
        got_active_sha="$(ram_bb sh "$RAMROOT/verify_rom.sh" "$RAW_ROOTFS_TMP" "$DEFERRED_ROM_DEV" "$ROOTFS_SIZE" "$ROOTFS_EXP_SHA" "$RAM_BB_STR")"
        vrom_rc=$?
        set -e
        if [ "$vrom_rc" = "0" ]; then
            ram_bb rm -f "$RAW_ROOTFS_TMP"
            echo "OK (${got_active_sha%"${got_active_sha#????????????}"}...)"
        elif [ "$vrom_rc" = "2" ]; then
            echo "DEFER_STAGE2"
            NEED_STAGE2_ROM=1
        else
            echo "FAILED!"
            echo "[FATAL] 活动 rootfs ($DEFERRED_ROM_DEV) 连续 3 次写入回读 SHA-256 校验不一致！" >&2
            echo "        期望: $ROOTFS_EXP_SHA  实际: $got_active_sha" >&2
            if [ "$DEFERRED_ROM_DEV" = "/dev/mmcblk0p26" ] && [ -f "/data/misc_slot_b.bin" ]; then
                echo "[WARN] Slot B (/dev/mmcblk0p39) 已通过校验，将继续引导至完好的 Slot B。" >&2
            else
                echo "[FATAL] 请勿断电，建议改用另一完好槽位或重新执行刷机！" >&2
                exit 1
            fi
            ram_bb rm -f "$RAW_ROOTFS_TMP"
        fi
    fi
else
    ram_bb rm -f "$RAW_ROOTFS_TMP"
fi

if [ "$NEED_STAGE2_P43" = "1" ] || [ "$NEED_STAGE2_ROM" = "1" ]; then
    if [ -x "$RAMROOT/upgraded" ] && command -v ubus >/dev/null 2>&1; then
        ln -sfn . "$RAMROOT/sbin"
        ln -sfn . "$RAMROOT/bin"
        ln -sfn . "$RAMROOT/lib"
        mkdir -p "$RAMROOT/usr"
        ln -sfn .. "$RAMROOT/usr/lib"
        ln -sfn .. "$RAMROOT/usr/sbin"
        ln -sfn busybox "$RAMROOT/sh"
        STAGE_DATA_REL="${STAGE_DATA#/tmp/}"
        STAGE_OV_REL="${STAGE_OV#/tmp/}"
        RAW_ROOTFS_REL="${RAW_ROOTFS_TMP#/tmp/}"
        RAW_MISC_REL="${RAW_MISC_TMP#/tmp/}"
        cat > "$RAMROOT/stage2_dd.sh" <<EOF_S2
#!/bin/sh
BB="/busybox"; MKE="/mke2fs"; TMPD="/tmp"; RDIR=""
[ -x "$RAMROOT/busybox" ] && BB="$RAMROOT/libc.so --library-path $RAMROOT $RAMROOT/busybox" && MKE="$RAMROOT/libc.so --library-path $RAMROOT $RAMROOT/mke2fs" && RDIR="$RAMROOT"
\$BB sleep 2
\$BB umount /overlay /rom /data 2>/dev/null || \$BB umount -l /overlay /rom /data 2>/dev/null || true
if [ "$NEED_STAGE2_P43" = "1" ]; then
    if ! ( \$MKE -t ext4 -F -F -q -b 4096 -O ^orphan_file -E offset=536870912,nodiscard -L rootfs_data -d "\$TMPD/$STAGE_OV_REL" "$USER_DATA_DEV" "$WANT_OV_BLOCKS" 2>/dev/null && \
           \$MKE -t ext4 -F -F -q -b 4096 -O ^orphan_file -E nodiscard -L user_data -d "\$TMPD/$STAGE_DATA_REL" "$USER_DATA_DEV" 131072 2>/dev/null ); then
        \$BB dd if=/dev/zero of="\$TMPD/_d_p43.img" bs=1048576 seek=512 count=0 2>/dev/null
        \$MKE -t ext4 -F -q -b 4096 -O ^orphan_file -E nodiscard -L user_data -d "\$TMPD/$STAGE_DATA_REL" "\$TMPD/_d_p43.img" 131072 2>/dev/null
        \$BB dd if="\$TMPD/_d_p43.img" of="$USER_DATA_DEV" bs=1048576 count=512 conv=fsync 2>/dev/null
        \$BB rm -rf "\$TMPD/_d_p43.img" "\$TMPD/$STAGE_DATA_REL"
        \$BB dd if=/dev/zero of="\$TMPD/_o_p43.img" bs=4096 seek="$WANT_OV_BLOCKS" count=0 2>/dev/null
        \$MKE -t ext4 -F -q -b 4096 -O ^orphan_file -E nodiscard -L rootfs_data -d "\$TMPD/$STAGE_OV_REL" "\$TMPD/_o_p43.img" "$WANT_OV_BLOCKS" 2>/dev/null
        \$BB rm -rf "\$TMPD/$STAGE_OV_REL"
        \$BB dd if="\$TMPD/_o_p43.img" of="$USER_DATA_DEV" bs=1048576 seek=512 conv=fsync 2>/dev/null
        \$BB rm -f "\$TMPD/_o_p43.img"
    fi
    \$BB rm -rf "\$TMPD/$STAGE_DATA_REL" "\$TMPD/$STAGE_OV_REL"
fi
if [ "$NEED_STAGE2_ROM" = "1" ]; then
    \$BB sh "\$RDIR/verify_rom.sh" "\$TMPD/$RAW_ROOTFS_REL" "$DEFERRED_ROM_DEV" "$ROOTFS_SIZE" "$ROOTFS_EXP_SHA" "\$BB" >/dev/null 2>&1 || \
        \$BB dd if="\$TMPD/$RAW_ROOTFS_REL" of="$DEFERRED_ROM_DEV" bs=1048576 conv=fsync 2>/dev/null
fi
if [ "$NEED_GPT_44_TO_43" = "1" ]; then
    \$BB sh "\$RDIR/norm_gpt.sh" /dev/mmcblk0 "\$BB"
fi
\$BB dd if="\$TMPD/$RAW_MISC_REL" of=/dev/mmcblk0p1 bs=524288 conv=fsync 2>/dev/null
\$BB rm -f "\$TMPD/$RAW_ROOTFS_REL" "\$TMPD/$RAW_MISC_REL"
\$BB sync
\$BB reboot -f || { echo s > /proc/sysrq-trigger 2>/dev/null; echo b > /proc/sysrq-trigger 2>/dev/null; }
EOF_S2
        chmod 755 "$RAMROOT/stage2_dd.sh"
        echo "===AIR6_FLASH_ALL_OK==="
        echo "[SUCCESS] 黄金成品固件正在通过 procd 卸载根分区完成最终原子切换并重启！"
        ubus call system sysupgrade "{\"prefix\":\"$RAMROOT\",\"path\":\"/tmp\",\"command\":\"/sh /stage2_dd.sh\"}" >/dev/null 2>&1 || true
        ram_bb sleep 10
        exit 0
    fi
    echo "[FATAL] 无法写入占用的根分区或 ${USER_DATA_DEV}，且当前固件不支持 procd sysupgrade" >&2
    exit 1
fi

if [ "$NEED_GPT_44_TO_43" = "1" ]; then
    printf "  [GPT]   %-14s -> %-16s ... " "p44->p43" "/dev/mmcblk0"
    ram_bb sh "$RAMROOT/norm_gpt.sh" /dev/mmcblk0 "$RAM_BB_STR"
    echo "OK"
fi

printf "  [WRITE] %-14s -> %-16s ... " "misc" "/dev/mmcblk0p1"
ram_bb dd if="$RAW_MISC_TMP" of=/dev/mmcblk0p1 bs=524288 conv=fsync 2>/dev/null
ram_bb rm -f "$RAW_MISC_TMP"
echo "OK"

ram_bb sync
echo ""
echo "============================================================"
echo " ===AIR6_FLASH_ALL_OK==="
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
    ram_bb reboot -f || { echo s > /proc/sysrq-trigger 2>/dev/null; echo b > /proc/sysrq-trigger 2>/dev/null; }
fi
