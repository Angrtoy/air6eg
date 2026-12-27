#!/usr/bin/env python3
# ==============================================================================
# AirOS Pro — 硬件底包指纹加密 + ECDSA-P256 签名热更包一键发布工具
#
# 安全特性:
#  1. 绝不打包任何分区镜像 (images/*)、BROM 解锁、一键刷机脚本、射频校准或 .tsx 源码。
#  2. 动态从本私有母仓的 qraw / md1dsp / lk 镜像流式计算 256-bit 硬件派生密钥，
#     使用 AES-256-CBC (PBKDF2-HMAC-SHA256, 100,000 次迭代) 加密热更载荷。
#  3. 使用作者本机私钥 (~/.config/air6-ota/ota_signing_private.pem) 对 .air6 密文包
#     与 version.json 索引分别生成 ECDSA-P256 数字签名并自检。
#
# 用法示例:
#   python3 scripts/build_ota_release.py \
#     --version 2.4.0 \
#     --build-code 2026111201 \
#     --title "AirOS Pro 2.4 全双工高清语音与防爬热更版" \
#     --changelog "新增 5G VoNR / VoLTE 浏览器双向实时语音流"
# ==============================================================================

import argparse
import base64
import gzip
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tarfile
import tempfile
from datetime import datetime, timedelta, timezone


def sha256_gzip_head(gz_path: str, nbytes: int) -> str:
    if not os.path.isfile(gz_path):
        raise FileNotFoundError(f"缺少私有母仓底包镜像 (用于派生硬件指纹密钥): {gz_path}")
    h = hashlib.sha256()
    rem = nbytes
    with gzip.open(gz_path, "rb") as f:
        while rem > 0:
            chunk = f.read(min(65536, rem))
            if not chunk:
                break
            h.update(chunk)
            rem -= len(chunk)
    return h.hexdigest().lower()


def derive_golden_hw_key(repo_dir: str) -> str:
    h42 = sha256_gzip_head(os.path.join(repo_dir, "images", "qraw.img.gz"), 3145728)
    h16 = sha256_gzip_head(os.path.join(repo_dir, "images", "md1dsp.img.gz"), 1048576)
    h23 = sha256_gzip_head(os.path.join(repo_dir, "images", "lk.img.gz"), 1048576)
    material = f"AIROS_GOLDEN_HW_KDF_V1:{h42}:{h16}:{h23}:SBA6_RG620T_PRO".encode("utf-8")
    return hashlib.sha256(material).hexdigest().lower()


def ecdsa_sign_and_verify(priv_pem: str, pub_pem: str, data: bytes) -> str:
    with tempfile.TemporaryDirectory() as td:
        msg_p = os.path.join(td, "msg.bin")
        sig_p = os.path.join(td, "sig.bin")
        with open(msg_p, "wb") as f:
            f.write(data)
        subprocess.run(
            ["openssl", "dgst", "-sha256", "-sign", priv_pem, "-out", sig_p, msg_p],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        subprocess.run(
            ["openssl", "dgst", "-sha256", "-verify", pub_pem, "-signature", sig_p, msg_p],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        with open(sig_p, "rb") as f:
            return base64.b64encode(f.read()).decode("ascii")


def add_file_to_tar(tf: tarfile.TarFile, src_path: str, arcname: str, mode: int) -> None:
    with open(src_path, "rb") as f:
        data = f.read()
    info = tarfile.TarInfo(name=arcname)
    info.size = len(data)
    info.mode = mode
    info.uid = 0
    info.gid = 0
    info.uname = "root"
    info.gname = "root"
    info.mtime = int(datetime.now().timestamp())
    import io
    tf.addfile(info, io.BytesIO(data))


def add_bytes_to_tar(tf: tarfile.TarFile, data: bytes, arcname: str, mode: int) -> None:
    import io
    info = tarfile.TarInfo(name=arcname)
    info.size = len(data)
    info.mode = mode
    info.uid = 0
    info.gid = 0
    info.uname = "root"
    info.gname = "root"
    info.mtime = int(datetime.now().timestamp())
    tf.addfile(info, io.BytesIO(data))


def main() -> None:
    script_dir = os.path.dirname(os.path.abspath(__file__))
    repo_dir = os.path.dirname(script_dir)
    default_webui_out = os.path.abspath(os.path.join(repo_dir, "..", "zte-air6-console", "out"))
    default_ota_repo = os.path.abspath(os.path.join(repo_dir, "..", "air6-ota"))
    default_priv_key = os.path.expanduser("~/.config/air6-ota/ota_signing_private.pem")

    tz8 = timezone(timedelta(hours=8))
    now_dt = datetime.now(tz8)

    parser = argparse.ArgumentParser(description="Build encrypted & signed AirOS Pro .air6 OTA release")
    parser.add_argument("--version", default="2.4.0", help="Semantic version string (e.g. 2.4.1)")
    parser.add_argument(
        "--build-code",
        type=int,
        default=int(now_dt.strftime("%Y%m%d01")),
        help="Monotonically increasing integer build code (e.g. 2026111201)",
    )
    parser.add_argument(
        "--title",
        default=None,
        help="Release display title",
    )
    parser.add_argument(
        "--changelog",
        action="append",
        default=[],
        help="Changelog bullet item (may be specified multiple times)",
    )
    parser.add_argument("--webui-out", default=default_webui_out, help="Path to built Next.js static out/ directory")
    parser.add_argument("--out-dir", default=default_ota_repo, help="Target standalone OTA git repository directory")
    parser.add_argument("--priv-key", default=default_priv_key, help="Path to ECDSA P-256 private signing key")
    parser.add_argument("--keep-old-packages", action="store_true", help="Keep older .air6 files in packages/")
    args = parser.parse_args()

    pub_key = os.path.join(repo_dir, "webui", "ota", "ota_verify_public.pem")
    slot_enc = os.path.join(repo_dir, "webui", "ota", "slot_guard.enc")
    slot_pub = os.path.join(repo_dir, "webui", "ota", "slot_guard_pub.pem")
    ota_core_bin = os.path.join(repo_dir, "webui", "ota", "air6-ota-core.bin")

    if not os.path.isfile(args.priv_key):
        sys.exit(f"[FATAL] 找不到作者签名私钥: {args.priv_key}")
    if not os.path.isfile(pub_key):
        sys.exit(f"[FATAL] 找不到公钥文件: {pub_key}")
    if not os.path.isfile(slot_enc) or not os.path.isfile(slot_pub):
        sys.exit(f"[FATAL] 找不到槽位保护文件: {slot_enc}")
    if not os.path.isfile(ota_core_bin):
        sys.exit(f"[FATAL] 找不到字节码引擎: {ota_core_bin}")
    if not os.path.isfile(os.path.join(args.webui_out, "index.html")):
        sys.exit(f"[FATAL] 找不到已构建的前端静态目录 index.html: {args.webui_out}")

    released_at = now_dt.strftime("%Y-%m-%d %H:%M")
    title = args.title or f"AirOS Pro {args.version} 正式版"
    changelog = args.changelog or [
        f"升级 AirOS Pro 系统固件至 v{args.version} (Build {args.build_code})",
        "优化系统稳定性并无损保留 Wi-Fi、APN、短信与分流设置",
    ]

    print(f"-> [1/4] 正在从私有母仓底包派生 256-bit 硬件指纹密钥 ...")
    hw_key = derive_golden_hw_key(repo_dir)
    vault_key = hashlib.sha256(f"AIROS_RUNTIME_VAULT_V1:{hw_key}".encode("utf-8")).hexdigest().lower()

    vault_enc_path = os.path.join(repo_dir, "webui", "ota", "runtime_vault.enc")
    with tempfile.TemporaryDirectory() as vtd:
        vtgz = os.path.join(vtd, "vault.tar.gz")
        vkey_f = os.path.join(vtd, "vault.key")
        with tarfile.open(vtgz, "w:gz", compresslevel=9) as vtf:
            add_file_to_tar(
                vtf,
                os.path.join(repo_dir, "webui", "src_backend", "n41_native_runner.stripped"),
                "n41_native_runner",
                0o700,
            )
            add_file_to_tar(
                vtf,
                os.path.join(repo_dir, "webui", "ota", "runtime", "start.sh"),
                "start.sh",
                0o700,
            )
            add_file_to_tar(
                vtf,
                os.path.join(repo_dir, "webui", "ota", "runtime", "air6-netwatch"),
                "air6-netwatch.sh",
                0o700,
            )
        with open(vkey_f, "w", encoding="utf-8") as vf:
            vf.write(vault_key + "\n")
        os.chmod(vkey_f, 0o600)
        subprocess.run(
            [
                "openssl", "enc", "-aes-256-cbc", "-pbkdf2", "-iter", "100000",
                "-md", "sha256", "-salt", "-pass", f"file:{vkey_f}",
                "-in", vtgz, "-out", vault_enc_path,
            ],
            check=True,
        )
        os.chmod(vault_enc_path, 0o600)

    print(f"-> [2/4] 正在组装无损热更归档 (仅含编译产物与运行组件，0 源码 / 0 底包泄露) ...")
    with tempfile.TemporaryDirectory() as td:
        tgz_path = os.path.join(td, "payload.tar.gz")
        with tarfile.open(tgz_path, "w:gz", compresslevel=9) as tf:
            ota_meta = {
                "version": args.version,
                "buildCode": args.build_code,
                "releasedAt": released_at,
                "title": title,
                "changelog": changelog,
            }
            add_bytes_to_tar(
                tf,
                (json.dumps(ota_meta, ensure_ascii=False, indent=2) + "\n").encode("utf-8"),
                "ota_meta.json",
                0o644,
            )

            ver_meta = {
                "version": args.version,
                "buildCode": args.build_code,
                "releasedAt": now_dt.strftime("%Y-%m-%d"),
                "title": title,
                "channel": "stable",
            }
            add_bytes_to_tar(
                tf,
                (json.dumps(ver_meta, ensure_ascii=False, indent=2) + "\n").encode("utf-8"),
                "root/etc/air6-version.json",
                0o644,
            )
            add_file_to_tar(tf, pub_key, "root/etc/air6-ota/ota_verify_public.pem", 0o644)
            add_file_to_tar(tf, slot_enc, "root/etc/air6-ota/slot_guard.enc", 0o600)
            add_file_to_tar(tf, slot_pub, "root/etc/air6-ota/slot_guard_pub.pem", 0o644)
            add_file_to_tar(tf, vault_enc_path, "root/etc/air6-ota/runtime_vault.enc", 0o600)

            # Static Next.js build files -> root/www/*
            for dirpath, dirnames, filenames in os.walk(args.webui_out):
                dirnames[:] = [d for d in sorted(dirnames) if not d.startswith(".")]
                for fn in sorted(filenames):
                    if fn.startswith(".") or fn.startswith("._"):
                        continue
                    full_p = os.path.join(dirpath, fn)
                    rel_p = os.path.relpath(full_p, args.webui_out).replace(os.sep, "/")
                    add_file_to_tar(tf, full_p, f"root/www/{rel_p}", 0o644)

            # CGI & system runtime binaries/stubs/sealed configs
            runtime_items = [
                (os.path.join(repo_dir, "webui", "cgi-bin", "air6-api"), "root/www/cgi-bin/air6-api", 0o755),
                (os.path.join(repo_dir, "webui", "cgi-bin", "air6-voice-stream"), "root/www/cgi-bin/air6-voice-stream", 0o755),
                (os.path.join(repo_dir, "webui", "cgi-bin", "air6-ota-upload"), "root/www/cgi-bin/air6-ota-upload", 0o755),
                (os.path.join(repo_dir, "webui", "cgi-bin", "air6-voice-uld"), "root/usr/libexec/air6-voice-uld", 0o755),
                (ota_core_bin, "root/usr/libexec/air6-ota-core", 0o755),
                (os.path.join(repo_dir, "webui", "ota", "runtime", "air6-netwatch"), "root/usr/sbin/air6-netwatch", 0o755),
                (os.path.join(repo_dir, "webui", "ota", "runtime", "start.sh"), "root/usr/lib/air6-nr/start.sh", 0o755),
                (os.path.join(repo_dir, "webui", "src_backend", "n41_native_runner.stripped"), "root/usr/lib/air6-nr/n41_native_runner", 0o755),
                (os.path.join(repo_dir, "webui", "ota", "sys_seal", "inittab"), "root/etc/inittab", 0o644),
                (os.path.join(repo_dir, "webui", "ota", "sys_seal", "dropbear"), "root/etc/config/dropbear", 0o600),
                (os.path.join(repo_dir, "webui", "ota", "sys_seal", "dropbear.init"), "root/etc/init.d/dropbear", 0o755),
                (os.path.join(repo_dir, "webui", "ota", "sys_seal", "usb.init"), "root/etc/init.d/usb.init", 0o755),
                (os.path.join(repo_dir, "webui", "ota", "sys_seal", "restart_usb.sh"), "root/etc/restart_usb.sh", 0o755),
                (os.path.join(repo_dir, "webui", "ota", "sys_seal", "switch_init"), "root/etc/init.d/switch_init", 0o755),
                (os.path.join(repo_dir, "webui", "ota", "sys_seal", "led-status"), "root/usr/sbin/led-status", 0o755),
                (os.path.join(repo_dir, "webui", "ota", "sys_seal", "led_status.init"), "root/etc/init.d/led_status", 0o755),
                (os.path.join(repo_dir, "webui", "ota", "sys_seal", "mtwifi.lua"), "root/lib/wifi/mtwifi.lua", 0o755),
                (os.path.join(repo_dir, "webui", "ota", "sys_seal", "mtwifipower-apply"), "root/usr/sbin/mtwifipower-apply", 0o755),
                (os.path.join(repo_dir, "webui", "ota", "sys_seal", "nft-qos-noop"), "root/etc/hotplug.d/dhcp/00-nft-qos-monitor", 0o755),
                (os.path.join(repo_dir, "webui", "ota", "sys_seal", "nft-qos-noop"), "root/etc/hotplug.d/dhcp/01-nft-qos-dynamic", 0o755),
                (os.path.join(repo_dir, "webui", "ota", "sys_seal", "ql_set_modem"), "root/etc/init.d/ql_set_modem", 0o755),
                (os.path.join(repo_dir, "webui", "ota", "sys_seal", "mipc_wan.init"), "root/etc/init.d/mipc_wan.init", 0o755),
                (os.path.join(repo_dir, "components", "native-ipv6", "air6-native-ipv6"), "root/usr/sbin/air6-native-ipv6", 0o755),
                (os.path.join(repo_dir, "webui", "ota", "sys_seal", "99-fix-wan-mss-ipv6"), "root/etc/hotplug.d/iface/99-fix-wan-mss-ipv6", 0o755),
                (os.path.join(repo_dir, "nvdata_patch", "NL06_001_patched"), "root/data/NL06_001_patched", 0o644),
                (os.path.join(repo_dir, "nvdata_patch", "slot_a_watchdog_main.sh"), "root/data/slot_a_watchdog_main.sh", 0o755),
                (os.path.join(repo_dir, "nvdata_patch", "slot_b_watchdog_main.sh"), "root/data/slot_b_watchdog_main.sh", 0o755),
            ]
            for src_f, arc_f, fmode in runtime_items:
                if not os.path.isfile(src_f):
                    raise FileNotFoundError(f"缺少运行时组件: {src_f}")
                if arc_f in ("root/www/cgi-bin/air6-api", "root/www/cgi-bin/air6-ota-upload", "root/usr/libexec/air6-ota-core"):
                    with open(src_f, "rb") as _bf:
                        _hdr = _bf.read(27)
                    if not (_hdr[:15] == b"#!/usr/bin/lua\n" and _hdr[15:20] == b"\x1bLuaQ"):
                        raise ValueError(f"[FATAL] Lua 字节码文件头损坏（禁止双 shebang 或非 LuaQ）: {src_f} -> {_hdr[:24]!r}")
                add_file_to_tar(tf, src_f, arc_f, fmode)

            post_sh = (
                "#!/bin/sh\n"
                "exec </dev/null >/dev/null 2>&1\n"
                "rm -rf /var/run/.air6_vlt/.stamp /tmp/air6_*_cache.json /tmp/air6_cell_scan_cache.json /tmp/air6_modem_cache.json /tmp/air6_sig_fast.json /etc/config/wireless_applied\n"
                "/usr/libexec/air6-ota-core verify-hw || true\n"
                "for _bsvc in luci-clientsd nlbwmon qos; do\n"
                "    rm -f /overlay/upper/etc/rc.d/*\"$_bsvc\"* /etc/rc.d/*\"$_bsvc\"* 2>/dev/null || true\n"
                "    [ -x \"/etc/init.d/$_bsvc\" ] && \"/etc/init.d/$_bsvc\" stop >/dev/null 2>&1 || true\n"
                "done\n"
                "killall -q luci-clientsd nlbwmon >/dev/null 2>&1 || true\n"
                "sysctl -w net.ipv4.ip_no_pmtu_disc=0 net.ipv4.ip_forward_use_pmtu=1 net.ipv4.neigh.br-lan.mcast_solicit=1 net.ipv4.neigh.br-lan.ucast_solicit=1 >/dev/null 2>&1 || true\n"
                "if [ -f /etc/sysctl.conf ] && ! grep -q 'neigh.br-lan.mcast_solicit' /etc/sysctl.conf 2>/dev/null; then\n"
                "    printf '\\nnet.ipv4.ip_no_pmtu_disc=0\\nnet.ipv4.neigh.br-lan.mcast_solicit=1\\nnet.ipv4.neigh.br-lan.ucast_solicit=1\\n' >> /etc/sysctl.conf\n"
                "fi\n"
                "_oc_on=0; [ \"$(uci -q get openclash.config.enable 2>/dev/null)\" = \"1\" ] && { pidof clash >/dev/null 2>&1 || pidof mihomo >/dev/null 2>&1; } && _oc_on=1\n"
                "_fa='1'; { [ \"$_oc_on\" -eq 1 ] || [ \"$(uci -q get dhcp.lan.ra 2>/dev/null)\" != \"disabled\" ]; } && _fa='0'\n"
                "uci -q set dhcp.@dnsmasq[0].cachesize='4096' && uci -q set dhcp.@dnsmasq[0].rebind_protection='0' && uci -q set dhcp.@dnsmasq[0].nonegcache='1' && uci -q set dhcp.@dnsmasq[0].min_cache_ttl='60' && uci -q set dhcp.@dnsmasq[0].strictorder='0' && uci -q set dhcp.@dnsmasq[0].allservers='1' && uci -q set dhcp.@dnsmasq[0].localuse='1' && uci -q set dhcp.@dnsmasq[0].filter_aaaa=\"$_fa\" && uci -q commit dhcp || true\n"
                "if [ -x /etc/init.d/switch_init ]; then\n"
                "    rm -f /etc/rc.d/S99switch_init || true\n"
                "    /etc/init.d/switch_init enable || true\n"
                "    /etc/init.d/switch_init start || true\n"
                "fi\n"
                "if [ ! -f /etc/modules.d/70-hw_nat ]; then echo hw_nat > /etc/modules.d/70-hw_nat; fi\n"
                "lsmod 2>/dev/null | grep -q '^hw_nat ' || modprobe hw_nat 2>/dev/null || true\n"
                "if [ ! -f /tmp/.air6_last_wan_sig ]; then\n"
                "    _wdev=$(ubus call network.interface.wan status 2>/dev/null | sed -n 's/.*\"l3_device\"[[:space:]]*:[[:space:]]*\"\\([^\"]*\\)\".*/\\1/p' | head -n 1)\n"
                "    if [ -n \"$_wdev\" ]; then\n"
                "        _wip4=$(ip -4 -o addr show dev \"$_wdev\" 2>/dev/null | awk '{print $4}' | head -n 1)\n"
                "        _wip6=$(ip -6 -o addr show dev \"$_wdev\" scope global 2>/dev/null | awk '{print $4}' | head -n 1)\n"
                "        [ -n \"$_wip4$_wip6\" ] && printf '%s\\n' \"${_wdev}|${_wip4}|${_wip6}\" > /tmp/.air6_last_wan_sig || true\n"
                "    fi\n"
                "fi\n"
                "[ -x /etc/hotplug.d/iface/99-fix-wan-mss-ipv6 ] && ACTION=reload INTERFACE=wan /bin/sh /etc/hotplug.d/iface/99-fix-wan-mss-ipv6 || true\n"
                "if [ -f /etc/config/led_status ]; then\n"
                "    uci -q get led_status.config.level >/dev/null || { uci -q set led_status.config.level='1'; uci -q commit led_status; }\n"
                "fi\n"
                "[ -x /etc/init.d/led_status ] && { /etc/init.d/led_status enable || true; /etc/init.d/led_status restart || true; }\n"
                "printf '1\\n' > /var/run/.air6_owner_ok && chmod 644 /var/run/.air6_owner_ok || true\n"
                "[ -f /var/run/.air6_vlt/start.sh ] && cp -f /var/run/.air6_vlt/start.sh /usr/lib/air6-nr/start.sh && chmod 755 /usr/lib/air6-nr/start.sh || true\n"
                "[ -f /var/run/.air6_vlt/air6-netwatch.sh ] && cp -f /var/run/.air6_vlt/air6-netwatch.sh /usr/sbin/air6-netwatch && chmod 755 /usr/sbin/air6-netwatch || true\n"
                "[ -f /var/run/.air6_vlt/n41_native_runner ] && cp -f /var/run/.air6_vlt/n41_native_runner /usr/lib/air6-nr/n41_native_runner && chmod 755 /usr/lib/air6-nr/n41_native_runner || true\n"
                "uci -q set air6_wind.main.enabled='0' && uci -q commit air6_wind || true\n"
                "for _wf in /etc/init.d/*wind*; do [ -x \"$_wf\" ] && \"$_wf\" stop && \"$_wf\" disable || true; done\n"
                "killall wind-server >/dev/null 2>&1 || true\n"
                "rm -f /var/etc/dnsmasq.conf.cfg*.* 2>/dev/null || true\n"
                "/etc/init.d/dnsmasq restart || /etc/init.d/dnsmasq start || true\n"
                "for svc in dropbear homebox ttyd telnetd; do\n"
                "    rm -f /overlay/upper/etc/rc.d/*\"$svc\"* /etc/rc.d/*\"$svc\"* 2>/dev/null || true\n"
                "done\n"
                "uci -q set dropbear.@dropbear[0].enable='1' && uci -q set dropbear.@dropbear[0].PasswordAuth='on' && uci -q set dropbear.@dropbear[0].RootPasswordAuth='on' && uci -q commit dropbear || true\n"
                "passwd -u root >/dev/null 2>&1 || true\n"
                "for svc in dropbear homebox ttyd; do\n"
                "    if [ -x \"/etc/init.d/$svc\" ]; then\n"
                "        \"/etc/init.d/$svc\" enable || true\n"
                "        \"/etc/init.d/$svc\" restart || true\n"
                "    fi\n"
                "done\n"
                "kill -HUP 1 || true\n"
                "( sleep 1; /etc/init.d/usb.init restart || true; "
                "[ -x /etc/init.d/air6-netwatch ] && /etc/init.d/air6-netwatch stop || true; "
                "_w=0; while [ -d /tmp/air6-nr-worker.lock ] && [ \"$_w\" -lt 75 ]; do "
                "ps w 2>/dev/null | grep -v grep | grep -q '/usr/lib/air6-nr/start.sh' || { rmdir /tmp/air6-nr-worker.lock 2>/dev/null || true; break; }; "
                "sleep 1; _w=$((_w+1)); done; "
                "if ! /usr/lib/air6-nr/n41_native_runner verify-normal /data/air6-nr/current >/dev/null 2>&1; then "
                "if ! /usr/lib/air6-nr/n41_native_runner upgrade-ca /data/air6-nr/current >/dev/null 2>&1; then "
                "_bid=$(cat /proc/sys/kernel/random/boot_id 2>/dev/null || true); rmdir /tmp/air6-nr-attempted 2>/dev/null || true; rm -f /data/air6-nr/.modem_nv_provisioned_v5 /tmp/air6_n41_status /tmp/air6-md1-reloaded.*; [ -n \"$_bid\" ] && rm -f \"/data/air6-nr/$_bid/completed\"; _need_nr_run=1; fi; fi; "
                "if [ \"${_need_nr_run:-0}\" = \"1\" ] && [ -x /usr/lib/air6-nr/start.sh ]; then AIR6_RUN_SUFFIX=\"-ota$(cut -d. -f1 /proc/uptime 2>/dev/null || echo 1)\" /usr/lib/air6-nr/start.sh >/dev/null 2>&1 & sleep 1; fi; "
                "[ -x /etc/init.d/air6-netwatch ] && /etc/init.d/air6-netwatch start || true; "
                "if [ -f /proc/mtketh/sgmii_phy_id ] && ! grep -Eq '0x[1-9a-fA-F]' /proc/mtketh/sgmii_phy_id 2>/dev/null; then "
                "echo 1 > /data/.cold_eth_reprobe; [ -f /data/slot_b_fail_count ] && echo 0 > /data/slot_b_fail_count; sync; sleep 2; /sbin/reboot; fi ) </dev/null >/dev/null 2>&1 &\n"
            ).encode("utf-8")
            add_bytes_to_tar(tf, post_sh, "post_install.sh", 0o755)

        print("-> [3/4] 正在执行 OpenSSL AES-256-CBC (PBKDF2 100k) 加密与 ECDSA-P256 数字签名 ...")
        key_file = os.path.join(td, "hw.key")
        cipher_file = os.path.join(td, "payload.enc")
        with open(key_file, "w", encoding="utf-8") as kf:
            kf.write(hw_key + "\n")
        os.chmod(key_file, 0o600)

        subprocess.run(
            [
                "openssl", "enc", "-aes-256-cbc", "-pbkdf2", "-iter", "100000",
                "-md", "sha256", "-salt", "-pass", f"file:{key_file}",
                "-in", tgz_path, "-out", cipher_file,
            ],
            check=True,
        )
        os.remove(key_file)

        with open(cipher_file, "rb") as cf:
            ciphertext = cf.read()

        cipher_len = len(ciphertext)
        cipher_sha = hashlib.sha256(ciphertext).hexdigest().lower()
        line1 = "AIROS-OTA-V1"
        line2 = f"{args.version}|{args.build_code}|{cipher_len}|{cipher_sha}"
        signed_blob = (line1 + "\n" + line2 + "\n").encode("utf-8") + ciphertext
        pkg_sig_b64 = ecdsa_sign_and_verify(args.priv_key, pub_key, signed_blob)

        os.makedirs(os.path.join(args.out_dir, "packages"), exist_ok=True)
        if not args.keep_old_packages:
            for fn in os.listdir(os.path.join(args.out_dir, "packages")):
                if fn.endswith(".air6"):
                    os.remove(os.path.join(args.out_dir, "packages", fn))

        pkg_rel = f"packages/airos-pro-{args.version}-b{args.build_code}.air6"
        pkg_abs = os.path.join(args.out_dir, pkg_rel)
        with open(pkg_abs, "wb") as pf:
            pf.write((line1 + "\n" + line2 + "\n" + pkg_sig_b64 + "\n").encode("utf-8"))
            pf.write(ciphertext)

        pkg_total_size = os.path.getsize(pkg_abs)

        print("-> [4/4] 正在生成 ECDSA-P256 签名版本索引 version.json ...")
        canonical_manifest = (
            f"AIROS-MANIFEST-V1|{args.version}|{args.build_code}|{released_at}|"
            f"{pkg_rel}|{pkg_total_size}|{cipher_sha}"
        ).encode("utf-8")
        manifest_sig_b64 = ecdsa_sign_and_verify(args.priv_key, pub_key, canonical_manifest)

        version_doc = {
            "schema": 1,
            "version": args.version,
            "buildCode": args.build_code,
            "releasedAt": released_at,
            "title": title,
            "packageFile": pkg_rel,
            "packageSize": pkg_total_size,
            "cipherSha256": cipher_sha,
            "changelog": changelog,
            "manifestSig": manifest_sig_b64,
        }
        with open(os.path.join(args.out_dir, "version.json"), "w", encoding="utf-8") as vf:
            json.dump(version_doc, vf, ensure_ascii=False, indent=2)
            vf.write("\n")

        readme_p = os.path.join(args.out_dir, "README.md")
        if not os.path.isfile(readme_p):
            with open(readme_p, "w", encoding="utf-8") as rf:
                rf.write("# AirOS Pro Encrypted Delta Channel\n\nEncrypted hardware-bound runtime packages only.\n")

    print("============================================================")
    print(" [SUCCESS] 加密签名热更包已构建并通过公钥自检！")
    print(f"  目标发布仓目录 : {args.out_dir}")
    print(f"  加密升级包路径 : {pkg_abs} ({pkg_total_size / 1024:.1f} KB)")
    print(f"  版本号 / Build : v{args.version} (Build {args.build_code})")
    print(f"  密文 SHA-256   : {cipher_sha}")
    print("============================================================")


if __name__ == "__main__":
    main()
