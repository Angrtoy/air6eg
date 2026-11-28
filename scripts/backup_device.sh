#!/bin/sh
# ==============================================================================
# SoftBank Air6 (MT6990 / RG620T) 刷机前本机唯一校准与身份完整备份脚本
# 用法 (在目标路由器 SSH 中执行):
#   sh backup_device.sh [备份保存目录]
#
# 警告: 备份出的 nvdata / nvcfg / nvram 含有本机硬件 HUK 加密的 IMEI (NV0S_000)
#       以及本机出厂射频校准 (NL05_003) 和 MAC 地址 (e2p)，仅限本机救砖恢复使用，
#       严禁刷入其它机器（否则会触发 CME ERROR: 6666 基带崩溃循环）！
# ==============================================================================
set -eu

BACKUP_DIR="${1:-/tmp/air6_factory_backup_$(date +%Y%m%d_%H%M%S)}"
mkdir -p "$BACKUP_DIR"

echo "============================================================"
echo " SoftBank Air6 本机唯一 NVRAM / IMEI / 射频校准备份工具"
echo " 输出目录: $BACKUP_DIR"
echo "============================================================"

if [ "$(id -u)" != "0" ]; then
    echo "[ERROR] 请使用 root 权限运行此脚本！" >&2
    exit 1
fi

INFO_FILE="$BACKUP_DIR/device_identity_info.txt"
{
    echo "=== Backup Time ==="
    date
    echo ""
    echo "=== Kernel & Cmdline ==="
    uname -a
    cat /proc/cmdline
    echo ""
    echo "=== Network Interfaces & Factory MACs ==="
    ip link show
    echo ""
    echo "=== Partition Layout ==="
    grep -H . /sys/class/block/mmcblk0p*/uevent 2>/dev/null || cat /proc/partitions
    echo ""
    if command -v rawdata-item >/dev/null 2>&1; then
        echo "=== qraw rawdata-item info ==="
        rawdata-item info 2>&1 || true
        echo ""
    fi
    if command -v mipc_wan_cli >/dev/null 2>&1; then
        echo "=== Modem Identity & Version ==="
        run_at_bkp() {
            at_c="$1"
            at_f="/tmp/_bkp_at_$$"
            rm -f "$at_f"
            ( mipc_wan_cli --at_cmd "$at_c" >"$at_f" 2>&1 ) &
            at_p=$!
            at_i=0
            while kill -0 "$at_p" 2>/dev/null; do
                if [ "$at_i" -ge 4 ]; then
                    kill -9 "$at_p" 2>/dev/null || true
                    killall -9 mipc_wan_cli 2>/dev/null || true
                    wait "$at_p" 2>/dev/null || true
                    rm -f "$at_f"
                    return 1
                fi
                sleep 1
                at_i=$((at_i + 1))
            done
            wait "$at_p" 2>/dev/null || true
            [ -f "$at_f" ] && cat "$at_f" && rm -f "$at_f"
            return 0
        }
        killall -9 mipc_wan_cli 2>/dev/null || true
        if run_at_bkp "AT" >/dev/null 2>&1; then
            for cmd in "ATI" "AT+CGMR" "AT+CGSN" "AT+EGMR=0,7" "AT+ERFIDX?" "AT+EDSBP?" "AT+EPBSEH?"; do
                echo "--- $cmd ---"
                run_at_bkp "$cmd" || true
            done
        else
            echo "[INFO] Modem AT channel busy or inactive, skipping live AT query."
        fi
    fi
} > "$INFO_FILE" 2>&1

dump_gz() {
    part_dev="$1"
    out_name="$2"
    if [ -b "$part_dev" ]; then
        echo "-> 正在备份 $part_dev -> $out_name ..."
        dd if="$part_dev" bs=1048576 2>/dev/null | gzip -c > "$BACKUP_DIR/$out_name"
    else
        echo "[WARN] 未找到分区设备 $part_dev，跳过。"
    fi
}

find_part_dev() {
    want_name="$1"
    fallback_dev="$2"
    for uev in /sys/class/block/mmcblk0p*/uevent; do
        if [ -f "$uev" ] && grep -qx "PARTNAME=$want_name" "$uev" 2>/dev/null; then
            echo "/dev/$(basename "$(dirname "$uev")")"
            return 0
        fi
    done
    echo "$fallback_dev"
}

# 核心唯一分区备份 (按真实 GPT PARTNAME 动态定位):
# misc     (p1 : A/B 引导槽位控制)
# nvcfg    (p3 : 含本机 Wi-Fi e2p MAC 与校准)
# nvdata   (p4 : 含 HUK 加密 NVD_IMEI 及出厂 5G 校准 NL05_003 / B41 LID)
# protect1 (p5 : SIM/Modem 保护区 1)
# protect2 (p6 : SIM/Modem 保护区 2)
# nvram    (p13: 出厂底层二进制 NVRAM 备份区)
# qraw     (p42: 本机原始硬件配置描述区)
NVDATA_DEV="$(find_part_dev nvdata /dev/mmcblk0p4)"
NVCFG_DEV="$(find_part_dev nvcfg /dev/mmcblk0p3)"
dump_gz "$(find_part_dev misc /dev/mmcblk0p1)"      misc_orig.img.gz
dump_gz "$NVCFG_DEV"                                nvcfg_orig.img.gz
dump_gz "$NVDATA_DEV"                               nvdata_orig.img.gz
dump_gz "$(find_part_dev protect1 /dev/mmcblk0p5)"  protect1_orig.img.gz
dump_gz "$(find_part_dev protect2 /dev/mmcblk0p6)"  protect2_orig.img.gz
dump_gz "$(find_part_dev nvram /dev/mmcblk0p13)"    nvram_orig.img.gz
dump_gz "$(find_part_dev qraw /dev/mmcblk0p42)"     qraw_orig.img.gz

if [ -b /dev/mmcblk0 ]; then
    echo "-> 正在备份主 GPT 分区表头 -> gpt_primary_orig.bin.gz ..."
    dd if=/dev/mmcblk0 bs=512 count=34 2>/dev/null | gzip -c > "$BACKUP_DIR/gpt_primary_orig.bin.gz" || true
fi
if [ -f /sys/class/block/mmcblk0p43/uevent ] && ! grep -qx "PARTNAME=user_data" /sys/class/block/mmcblk0p43/uevent 2>/dev/null; then
    dump_gz /dev/mmcblk0p43 p43_extra_orig.img.gz
fi

NVDATA_MNT="$(awk -v d="$NVDATA_DEV" '$1 == d {print $2; exit}' /proc/mounts 2>/dev/null || true)"
TMP_NV_BKP=""
if [ -z "$NVDATA_MNT" ] && [ -b "$NVDATA_DEV" ]; then
    TMP_NV_BKP="/tmp/_bkp_nv_$$"
    mkdir -p "$TMP_NV_BKP"
    if mount -r -t ext4 "$NVDATA_DEV" "$TMP_NV_BKP" 2>/dev/null; then
        NVDATA_MNT="$TMP_NV_BKP"
    fi
fi
if [ -n "$NVDATA_MNT" ] && [ -d "$NVDATA_MNT/md/NVRAM" ]; then
    echo "-> 正在归档 $NVDATA_MNT/md/NVRAM 文件树 ..."
    tar -czf "$BACKUP_DIR/nvdata_files_tree.tar.gz" -C "$NVDATA_MNT" . 2>/dev/null || true
fi
if [ -n "$TMP_NV_BKP" ]; then
    umount "$TMP_NV_BKP" 2>/dev/null || true
    rmdir "$TMP_NV_BKP" 2>/dev/null || true
fi

NVCFG_MNT="$(awk -v d="$NVCFG_DEV" '$1 == d {print $2; exit}' /proc/mounts 2>/dev/null || true)"
TMP_CFG_BKP=""
if [ -z "$NVCFG_MNT" ] && [ -b "$NVCFG_DEV" ]; then
    TMP_CFG_BKP="/tmp/_bkp_cfg_$$"
    mkdir -p "$TMP_CFG_BKP"
    if mount -r -t ext4 "$NVCFG_DEV" "$TMP_CFG_BKP" 2>/dev/null; then
        NVCFG_MNT="$TMP_CFG_BKP"
    fi
fi
if [ -n "$NVCFG_MNT" ] && [ -d "$NVCFG_MNT" ]; then
    tar -czf "$BACKUP_DIR/nvcfg_files_tree.tar.gz" -C "$NVCFG_MNT" . 2>/dev/null || true
fi
if [ -n "$TMP_CFG_BKP" ]; then
    umount "$TMP_CFG_BKP" 2>/dev/null || true
    rmdir "$TMP_CFG_BKP" 2>/dev/null || true
fi

(
    cd "$BACKUP_DIR"
    sha256sum ./* > sha256sums.txt 2>/dev/null || true
)
sync

echo ""
echo "[OK] 本机备份完成！文件列表："
ls -lh "$BACKUP_DIR"
if [ "${2:-}" != "--auto" ]; then
    echo ""
    echo "请务必在电脑端执行以下命令将此备份拉回电脑妥善保存："
    echo "  scp -r root@<路由器IP>:$BACKUP_DIR ./"
fi
