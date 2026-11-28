#!/bin/sh
# ==============================================================================
# SoftBank Air6 Golden Firmware — SP Flash Tool V6 First-Boot Seed Initializer
# Invoked automatically by /lib/preinit/75-overlay-tail (preinit_main hook)
# when blkid LABEL of /dev/mmcblk0p43 == "air6_spft_init".
# ==============================================================================
set -u

UD_DEV="$1"
SEED_DIR="$2"
OFF="$3"
WANT_OV_BLOCKS="$4"

lg() {
    echo "spft-init: $*" > /dev/kmsg 2>/dev/null || true
    echo "spft-init: $*"
}

lg "Deploying full Golden AirOS Pro (512MB /data + 2.4GB /overlay) from SPFT seed ..."

STAGE_DATA="/tmp/_spft_data"
STAGE_OV="/tmp/_spft_ov"
rm -rf "$STAGE_DATA" "$STAGE_OV"
mkdir -p "$STAGE_DATA/golden_nv_backup" "$STAGE_DATA/crash_logs" "$STAGE_DATA/factory_unit_backup"
mkdir -p "$STAGE_OV/upper" "$STAGE_OV/work"
ln -sfn 2 "$STAGE_OV/.fs_state"

# 1. Populate /data files + save per-unit factory NVRAM backup to /data/factory_unit_backup
if [ -d "$SEED_DIR/nvdata_patch" ]; then
    cp -f "$SEED_DIR/nvdata_patch/NL06_001_patched" "$STAGE_DATA/NL06_001_patched" 2>/dev/null || true
    cp -f "$SEED_DIR/nvdata_patch/NLCA_001_2cc" "$STAGE_DATA/NLCA_001_2cc" 2>/dev/null || true
    cp -f "$SEED_DIR/nvdata_patch/n41_derived_rx.profile" "$STAGE_DATA/n41_derived_rx.profile" 2>/dev/null || true
    cp -f "$SEED_DIR/nvdata_patch/nvmem_11_1.bin" "$STAGE_DATA/nvmem_11_1.bin" 2>/dev/null || true
    cp -f "$SEED_DIR/nvdata_patch/slot_a_watchdog_main.sh" "$STAGE_DATA/slot_a_watchdog_main.sh" 2>/dev/null || true
    cp -f "$SEED_DIR/nvdata_patch/slot_b_watchdog_main.sh" "$STAGE_DATA/slot_b_watchdog_main.sh" 2>/dev/null || true
    chmod 755 "$STAGE_DATA/slot_a_watchdog_main.sh" "$STAGE_DATA/slot_b_watchdog_main.sh" 2>/dev/null || true
    cp -f "$SEED_DIR/nvdata_patch/golden_nv_backup/misc_slot_a.bin" "$STAGE_DATA/golden_nv_backup/misc_slot_a.bin" 2>/dev/null || true
    cp -f "$SEED_DIR/nvdata_patch/golden_nv_backup/misc_slot_b.bin" "$STAGE_DATA/golden_nv_backup/misc_slot_b.bin" 2>/dev/null || true
    cp -f "$SEED_DIR/nvdata_patch/golden_nv_backup/misc_slot_a.bin" "$STAGE_DATA/golden_nv_backup/misc_current_slot_a.bin" 2>/dev/null || true
fi
echo 0 > "$STAGE_DATA/slot_a_fail_count"
echo 0 > "$STAGE_DATA/slot_b_fail_count"

# Save per-unit factory nvcfg/nvdata/qraw backup & inject NL06_001 + NLCA_001 into nvdata
NVDATA_DEV="/dev/mmcblk0p4"
NVCFG_DEV="/dev/mmcblk0p3"
for uev in /sys/class/block/mmcblk0p*/uevent; do
    [ -f "$uev" ] || continue
    grep -qx "PARTNAME=nvdata" "$uev" 2>/dev/null && NVDATA_DEV="/dev/$(basename "$(dirname "$uev")")"
    grep -qx "PARTNAME=nvcfg" "$uev" 2>/dev/null && NVCFG_DEV="/dev/$(basename "$(dirname "$uev")")"
done
[ -b "$NVCFG_DEV" ] && dd if="$NVCFG_DEV" bs=1048576 2>/dev/null | gzip -c > "$STAGE_DATA/factory_unit_backup/nvcfg_orig.img.gz" || true
[ -b "$NVDATA_DEV" ] && dd if="$NVDATA_DEV" bs=1048576 2>/dev/null | gzip -c > "$STAGE_DATA/factory_unit_backup/nvdata_orig.img.gz" || true

TMP_NV="/tmp/_spft_nv"
mkdir -p "$TMP_NV"
if mount -t ext4 "$NVDATA_DEV" "$TMP_NV" 2>/dev/null; then
    if [ -d "$TMP_NV/md/NVRAM/CALIBRAT" ] && [ -f "$STAGE_DATA/NL06_001_patched" ]; then
        cp -f "$STAGE_DATA/NL06_001_patched" "$TMP_NV/md/NVRAM/CALIBRAT/NL06_001"
        chmod 644 "$TMP_NV/md/NVRAM/CALIBRAT/NL06_001"
    fi
    if [ -d "$TMP_NV/md/NVRAM/NVD_DATA" ] && [ -f "$STAGE_DATA/NLCA_001_2cc" ]; then
        cp -f "$STAGE_DATA/NLCA_001_2cc" "$TMP_NV/md/NVRAM/NVD_DATA/NLCA_001"
        chmod 644 "$TMP_NV/md/NVRAM/NVD_DATA/NLCA_001"
        rm -f "$TMP_NV/md/NVRAM/NVD_DATA/NR11_001" "$TMP_NV/md/NVRAM/NVD_DATA/D2A0"* 2>/dev/null || true
    fi
    sync
    umount "$TMP_NV" 2>/dev/null || true
fi
rmdir "$TMP_NV" 2>/dev/null || true

# 2. Extract full AirOS Pro overlay_upper & sync unsealed runtime (SSH :22 open)
OV_DST="$STAGE_OV/upper"
if [ -f "$SEED_DIR/overlay/overlay_upper.tar.gz.part.00" ]; then
    cat > /tmp/_spft_excl <<'EOF_EX'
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
EOF_EX
    cat "$SEED_DIR"/overlay/overlay_upper.tar.gz.part.* | gzip -dc | tar -xpf - -X /tmp/_spft_excl -C "$OV_DST" 2>/dev/null || true
    rm -f /tmp/_spft_excl "$SEED_DIR"/overlay/overlay_upper.tar.gz.part.*
fi

if [ -f "$SEED_DIR/webui/webui_out.tar.gz" ]; then
    mkdir -p "$OV_DST/www"
    gzip -dc "$SEED_DIR/webui/webui_out.tar.gz" | tar -xf - -C "$OV_DST/www" 2>/dev/null || true
fi
if [ -f "$SEED_DIR/webui/air6-version.json" ]; then
    mkdir -p "$OV_DST/etc"
    cp -f "$SEED_DIR/webui/air6-version.json" "$OV_DST/etc/air6-version.json"
    chmod 644 "$OV_DST/etc/air6-version.json"
fi

if [ -f "$SEED_DIR/webui/ota/runtime_vault.enc" ]; then
    mkdir -p "$OV_DST/etc/air6-ota"
    cp -f "$SEED_DIR/webui/ota/runtime_vault.enc" "$OV_DST/etc/air6-ota/runtime_vault.enc"
    chmod 600 "$OV_DST/etc/air6-ota/runtime_vault.enc"
fi
for ota_asset in ota_verify_public.pem slot_guard_pub.pem; do
    if [ -f "$SEED_DIR/webui/ota/$ota_asset" ]; then
        mkdir -p "$OV_DST/etc/air6-ota"
        cp -f "$SEED_DIR/webui/ota/$ota_asset" "$OV_DST/etc/air6-ota/$ota_asset"
        chmod 644 "$OV_DST/etc/air6-ota/$ota_asset"
    fi
done
if [ -f "$SEED_DIR/webui/ota/slot_guard.enc" ]; then
    mkdir -p "$OV_DST/etc/air6-ota"
    cp -f "$SEED_DIR/webui/ota/slot_guard.enc" "$OV_DST/etc/air6-ota/slot_guard.enc"
    chmod 600 "$OV_DST/etc/air6-ota/slot_guard.enc"
fi
if [ -f "$SEED_DIR/webui/ota/air6-ota-core.bin" ]; then
    mkdir -p "$OV_DST/usr/libexec"
    cp -f "$SEED_DIR/webui/ota/air6-ota-core.bin" "$OV_DST/usr/libexec/air6-ota-core"
    chmod 755 "$OV_DST/usr/libexec/air6-ota-core"
fi
for cgi_bin in air6-api air6-voice-stream air6-ota-upload; do
    if [ -f "$SEED_DIR/webui/cgi-bin/$cgi_bin" ]; then
        mkdir -p "$OV_DST/www/cgi-bin"
        cp -f "$SEED_DIR/webui/cgi-bin/$cgi_bin" "$OV_DST/www/cgi-bin/$cgi_bin"
        chmod 755 "$OV_DST/www/cgi-bin/$cgi_bin"
    fi
done
if [ -f "$SEED_DIR/webui/cgi-bin/air6-voice-uld" ]; then
    mkdir -p "$OV_DST/usr/libexec"
    cp -f "$SEED_DIR/webui/cgi-bin/air6-voice-uld" "$OV_DST/usr/libexec/air6-voice-uld"
    chmod 755 "$OV_DST/usr/libexec/air6-voice-uld"
fi
if [ -f "$SEED_DIR/webui/ota/sys_seal/mtwifi.lua" ]; then
    mkdir -p "$OV_DST/lib/wifi"
    cp -f "$SEED_DIR/webui/ota/sys_seal/mtwifi.lua" "$OV_DST/lib/wifi/mtwifi.lua"
    chmod 755 "$OV_DST/lib/wifi/mtwifi.lua"
fi
if [ -f "$SEED_DIR/webui/ota/sys_seal/mtwifipower-apply" ]; then
    mkdir -p "$OV_DST/usr/sbin"
    cp -f "$SEED_DIR/webui/ota/sys_seal/mtwifipower-apply" "$OV_DST/usr/sbin/mtwifipower-apply"
    chmod 755 "$OV_DST/usr/sbin/mtwifipower-apply"
fi
if [ -f "$SEED_DIR/webui/ota/sys_seal/led-status" ]; then
    mkdir -p "$OV_DST/usr/sbin"
    cp -f "$SEED_DIR/webui/ota/sys_seal/led-status" "$OV_DST/usr/sbin/led-status"
    chmod 755 "$OV_DST/usr/sbin/led-status"
fi
if [ -f "$SEED_DIR/webui/ota/sys_seal/led_status.init" ]; then
    mkdir -p "$OV_DST/etc/init.d" "$OV_DST/etc/rc.d"
    cp -f "$SEED_DIR/webui/ota/sys_seal/led_status.init" "$OV_DST/etc/init.d/led_status"
    chmod 755 "$OV_DST/etc/init.d/led_status"
    ln -sfn ../init.d/led_status "$OV_DST/etc/rc.d/S95led_status"
fi
for init_svc in switch_init ql_set_modem mipc_wan.init; do
    if [ -f "$SEED_DIR/webui/ota/sys_seal/$init_svc" ]; then
        mkdir -p "$OV_DST/etc/init.d"
        cp -f "$SEED_DIR/webui/ota/sys_seal/$init_svc" "$OV_DST/etc/init.d/$init_svc"
        chmod 755 "$OV_DST/etc/init.d/$init_svc"
    fi
done
if [ -f "$SEED_DIR/webui/ota/sys_seal/99-fix-wan-mss-ipv6" ]; then
    mkdir -p "$OV_DST/etc/hotplug.d/iface"
    cp -f "$SEED_DIR/webui/ota/sys_seal/99-fix-wan-mss-ipv6" "$OV_DST/etc/hotplug.d/iface/99-fix-wan-mss-ipv6"
    chmod 755 "$OV_DST/etc/hotplug.d/iface/99-fix-wan-mss-ipv6"
fi

# Unseal SSH (:22), ttyd (:7681), homebox (:3300), and install runtime scripts
rm -f "$OV_DST/etc/inittab" "$OV_DST/etc/init.d/usb.init" "$OV_DST/etc/restart_usb.sh" "$OV_DST/etc/shadow" "$OV_DST/etc/air6-nr.disabled"
rm -f "$OV_DST/etc/rc.d/K10homebox" "$OV_DST/etc/rc.d/K50dropbear" "$OV_DST/etc/rc.d/K50ttyd" \
      "$OV_DST/etc/rc.d/S19dropbear" "$OV_DST/etc/rc.d/S95homebox" "$OV_DST/etc/rc.d/S99telnetd" "$OV_DST/etc/rc.d/S99ttyd"
mkdir -p "$OV_DST/etc/config" "$OV_DST/etc/init.d" "$OV_DST/etc/rc.d"
if [ -f /etc/init.d/dropbear ]; then
    sed 's|#procd_set_param command "\$PROG" -F -P "\$pid_file"|procd_set_param command "\$PROG" -F -P "\$pid_file"|' /etc/init.d/dropbear > "$OV_DST/etc/init.d/dropbear"
    chmod 755 "$OV_DST/etc/init.d/dropbear"
fi
ln -sfn ../init.d/dropbear "$OV_DST/etc/rc.d/S19dropbear"
ln -sfn ../init.d/dropbear "$OV_DST/etc/rc.d/K50dropbear"
ln -sfn ../init.d/homebox "$OV_DST/etc/rc.d/S95homebox"
ln -sfn ../init.d/ttyd "$OV_DST/etc/rc.d/S99ttyd"
ln -sfn ../init.d/air6-nr "$OV_DST/etc/rc.d/S98air6-nr"
ln -sfn ../init.d/air6-nr "$OV_DST/etc/rc.d/K10air6-nr"
ln -sfn ../init.d/air6-netwatch "$OV_DST/etc/rc.d/S99air6-netwatch"
ln -sfn ../init.d/air6-netwatch "$OV_DST/etc/rc.d/K10air6-netwatch"
cat > "$OV_DST/etc/config/dropbear" <<'EOF_DB'
config dropbear
	option enable '1'
	option PasswordAuth 'on'
	option RootPasswordAuth 'on'
	option Port '22'
EOF_DB
chmod 600 "$OV_DST/etc/config/dropbear"

if [ -f "$SEED_DIR/webui/ota/runtime/start.sh" ]; then
    mkdir -p "$OV_DST/usr/lib/air6-nr"
    cp -f "$SEED_DIR/webui/ota/runtime/start.sh" "$OV_DST/usr/lib/air6-nr/start.sh"
    chmod 755 "$OV_DST/usr/lib/air6-nr/start.sh"
fi
if [ -f "$SEED_DIR/webui/ota/runtime/air6-netwatch" ]; then
    mkdir -p "$OV_DST/usr/sbin"
    cp -f "$SEED_DIR/webui/ota/runtime/air6-netwatch" "$OV_DST/usr/sbin/air6-netwatch"
    chmod 755 "$OV_DST/usr/sbin/air6-netwatch"
fi
if [ -f "$SEED_DIR/webui/src_backend/n41_native_runner.stripped" ]; then
    mkdir -p "$OV_DST/usr/lib/air6-nr"
    cp -f "$SEED_DIR/webui/src_backend/n41_native_runner.stripped" "$OV_DST/usr/lib/air6-nr/n41_native_runner"
    chmod 755 "$OV_DST/usr/lib/air6-nr/n41_native_runner"
fi

rm -rf "$SEED_DIR"

# 3. Format unmounted /dev/mmcblk0p43 directly into 512MB /data + 2.4GB /overlay
echo 0 > "/sys/class/block/${UD_DEV#/dev/}/force_ro" 2>/dev/null || true
/usr/sbin/mke2fs -t ext4 -F -F -q -b 4096 -O ^orphan_file -E "offset=${OFF},nodiscard" -L rootfs_data -d "$STAGE_OV" "$UD_DEV" "$WANT_OV_BLOCKS"
/usr/sbin/mke2fs -t ext4 -F -F -q -b 4096 -O ^orphan_file -E nodiscard -L user_data -d "$STAGE_DATA" "$UD_DEV" 131072

rm -rf "$STAGE_DATA" "$STAGE_OV"
sync
lg "SPFT Golden AirOS Pro first-boot deployment complete!"
exit 0
