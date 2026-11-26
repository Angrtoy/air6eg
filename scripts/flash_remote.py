#!/usr/bin/env python3
"""
电脑端远程一键刷机工具 (Mac / Linux / Windows Python 3 标准库即可运行，零第三方依赖)

功能流程:
  1. 通过 SSH 连接目标待刷 SoftBank Air6 (例如 192.168.3.1 或 192.168.1.1 或 192.168.1.100)。
  2. 先在目标机器执行 backup_device.sh 并将目标机本机唯一 NVRAM / IMEI / MAC 备份完整拉回
     电脑本地 ./device_backups/<目标IP>_<时间戳>/ 永久存档！
  3. 清理目标机 /tmp 临时目录后，将本仓库完整流式传输至目标机 /tmp/air6_golden_pkg
     （目标机拥有 848MB /tmp 内存盘，200MB 压缩包全程在内存高速校验与解压，不伤闪存）。
  4. 调用路由器端 scripts/flash_unlock.sh --yes --skip-backup 执行 SHA-256 校验、双槽位刷写、
     配置部署并自动重启。

用法:
  python3 scripts/flash_remote.py <目标路由器IP> [--port 22] [--yes] [--no-reboot]
"""

import argparse
import base64
import io
import json
import os
import subprocess
import sys
import tarfile
import tempfile
import time
from pathlib import Path

REPO_DIR = Path(__file__).resolve().parent.parent
DEFAULT_WEBUI_OUT = REPO_DIR.parent / "zte-air6-console" / "out"
DEFAULT_PRIV_KEY = Path.home() / ".config" / "air6-ota" / "ota_signing_private.pem"


def sign_unsealed_exempt(cid: str, nv0s_sha: str, priv_pem: Path, pub_pem: Path) -> bytes:
    msg = f"AIROS_UNSEAL_V1:{cid.lower()}:{nv0s_sha.lower()}".encode("utf-8")
    with tempfile.TemporaryDirectory() as td:
        msg_p = os.path.join(td, "msg.bin")
        sig_p = os.path.join(td, "sig.bin")
        with open(msg_p, "wb") as f:
            f.write(msg)
        subprocess.run(
            ["openssl", "dgst", "-sha256", "-sign", str(priv_pem), "-out", sig_p, msg_p],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        subprocess.run(
            ["openssl", "dgst", "-sha256", "-verify", str(pub_pem), "-signature", sig_p, msg_p],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        with open(sig_p, "rb") as f:
            return (base64.b64encode(f.read()).decode("ascii") + "\n").encode("utf-8")


def add_bytes_tar(tf: tarfile.TarFile, arcname: str, data: bytes, mode: int = 0o644) -> None:
    ti = tarfile.TarInfo(name=arcname)
    ti.size = len(data)
    ti.mode = mode
    ti.mtime = int(time.time())
    tf.addfile(ti, io.BytesIO(data))


def run_ssh(target: str, port: int, remote_cmd: str, stdin_bytes: bytes | None = None, check: bool = True):
    cmd = [
        "ssh",
        "-p", str(port),
        "-o", "StrictHostKeyChecking=accept-new",
        "-o", "ConnectTimeout=10",
        f"root@{target}",
        remote_cmd,
    ]
    return subprocess.run(cmd, input=stdin_bytes, check=check)


def main() -> None:
    parser = argparse.ArgumentParser(description="SoftBank Air6 黄金成品固件电脑端一键远程刷机工具")
    parser.add_argument("target_ip", help="目标待刷路由器的当前 IP (例如 192.168.3.1 或 192.168.1.1)")
    parser.add_argument("--port", type=int, default=22, help="SSH 端口 (默认 22)")
    parser.add_argument("--yes", "-y", action="store_true", help="跳过交互确认直接开刷")
    parser.add_argument("--no-reboot", action="store_true", help="刷完后不自动重启")
    parser.add_argument("--unsealed", action="store_true", help="闭源系统免加密特例模式 (保留 SSH/USB/AT/端口开放，后续 OTA 自动免封锁)")
    parser.add_argument("--lan-ip", help="自定义刷入后的 LAN 管理 IP (默认 192.168.1.100)")
    args = parser.parse_args()

    checksums_file = REPO_DIR / "checksums.sha256"
    if not checksums_file.exists():
        print(f"[FATAL] 未找到 {checksums_file}，请确认仓库文件完整！", file=sys.stderr)
        sys.exit(1)

    print("============================================================")
    print(" SoftBank Air6 黄金成品固件 — 电脑端远程一键刷机程序")
    print(f" 目标设备: root@{args.target_ip}:{args.port}")
    print(f" 本地仓库: {REPO_DIR}")
    print("============================================================")

    if not args.yes:
        ans = input("\n确认已连接目标待刷 Air6 并开始备份+刷机？请输入 YES 继续: ").strip()
        if ans != "YES":
            print("已取消。")
            sys.exit(0)

    print("\n[1/4] 正在检测目标路由器 SSH 连通性与内存盘空间 ...")
    run_ssh(
        args.target_ip,
        args.port,
        "uname -a && df -h /tmp && grep -H PARTNAME= /sys/class/block/mmcblk0p42/uevent /sys/class/block/mmcblk0p43/uevent",
    )

    ts = time.strftime("%Y%m%d_%H%M%S")
    local_backup_dir = REPO_DIR / "device_backups" / f"{args.target_ip}_{ts}"
    local_backup_dir.mkdir(parents=True, exist_ok=True)
    remote_bkp = "/tmp/_air6_remote_bkp"

    print(f"\n[2/4] 正在目标机备份本机唯一 IMEI / 射频校准 / MAC 并拉回电脑 ({local_backup_dir}) ...")
    bkp_script = (REPO_DIR / "scripts" / "backup_device.sh").read_bytes()
    run_ssh(
        args.target_ip,
        args.port,
        f"rm -rf {remote_bkp} && cat > /tmp/_backup_device.sh && sh /tmp/_backup_device.sh {remote_bkp}",
        stdin_bytes=bkp_script,
    )

    pull_cmd = [
        "ssh",
        "-p", str(args.port),
        "-o", "StrictHostKeyChecking=accept-new",
        f"root@{args.target_ip}",
        f"tar -cf - -C {remote_bkp} .",
    ]
    with subprocess.Popen(pull_cmd, stdout=subprocess.PIPE) as proc:
        with tarfile.open(fileobj=proc.stdout, mode="r|*") as tf:
            tf.extractall(path=local_backup_dir)
        if proc.wait() != 0:
            print("[FATAL] 拉取目标机本机 NVRAM 备份失败，终止刷机！", file=sys.stderr)
            sys.exit(1)

    run_ssh(args.target_ip, args.port, f"rm -rf {remote_bkp} /tmp/_backup_device.sh")
    print(f"[OK] 本机唯一备份已安全保存至电脑: {local_backup_dir}")

    exempt_sig_bytes = None
    if args.unsealed:
        print("\n[2b/4] 正在读取目标机 eMMC CID 与 NV0S_000 硬件指纹并签发免加密特例凭证 ...")
        id_cmd = (
            "cid=$(cat /sys/block/mmcblk0/device/cid 2>/dev/null | tr 'A-Z' 'a-z' | tr -d ' \\r\\n'); "
            "nv_f='/mnt/vendor/nvdata/md/NVRAM/NVD_IMEI/NV0S_000'; mnt=''; "
            "if [ ! -f \"$nv_f\" ]; then mnt=/tmp/_nv_id_$$; mkdir -p \"$mnt\"; "
            "mount -r -t ext4 /dev/mmcblk0p6 \"$mnt\" 2>/dev/null && nv_f=\"$mnt/md/NVRAM/NVD_IMEI/NV0S_000\"; fi; "
            "nv0s=$(sha256sum \"$nv_f\" 2>/dev/null | awk '{print $1}'); "
            "[ -n \"$mnt\" ] && { umount \"$mnt\" 2>/dev/null || true; rmdir \"$mnt\" 2>/dev/null || true; }; "
            "printf '%s|%s\\n' \"$cid\" \"$nv0s\""
        )
        id_res = subprocess.run(
            ["ssh", "-p", str(args.port), "-o", "StrictHostKeyChecking=accept-new", f"root@{args.target_ip}", id_cmd],
            capture_output=True,
            text=True,
            check=True,
        )
        parts = id_res.stdout.strip().split("|")
        if len(parts) != 2 or not parts[0] or len(parts[1]) != 64:
            print(f"[FATAL] 无法获取目标机有效硬件指纹: {id_res.stdout!r}", file=sys.stderr)
            sys.exit(1)
        pub_pem = REPO_DIR / "webui" / "ota" / "ota_verify_public.pem"
        exempt_sig_bytes = sign_unsealed_exempt(parts[0], parts[1], DEFAULT_PRIV_KEY, pub_pem)
        print(f"[OK] 免加密特例硬件凭证已签发并通过公钥自检 (CID={parts[0][:12]}...)")

    print("\n[3/4] 正在通过 SSH 流式上传黄金刷机包至目标机内存盘 /tmp/air6_golden_pkg ...")
    remote_pkg = "/tmp/air6_golden_pkg"
    upload_cmd = [
        "ssh",
        "-p", str(args.port),
        "-o", "StrictHostKeyChecking=accept-new",
        f"root@{args.target_ip}",
        f"rm -rf {remote_pkg} && mkdir -p {remote_pkg} && tar -xf - -C {remote_pkg}",
    ]
    ver_meta = {
        "version": "2.6.1",
        "buildCode": 2026112501,
        "releasedAt": time.strftime("%Y-%m-%d"),
        "title": "AirOS Pro v2.6.1 蜂窝重拨秒级收敛与 MLO/PPE 自愈稳定版",
        "channel": "stable",
    }
    with subprocess.Popen(upload_cmd, stdin=subprocess.PIPE) as proc:
        assert proc.stdin is not None
        with tarfile.open(fileobj=proc.stdin, mode="w|") as tf:
            for rel in [
                "checksums.sha256",
                "manifest.json",
                "images",
                "nvdata_patch",
                "overlay",
                "scripts",
                "webui/cgi-bin",
                "webui/ota",
                "webui/src_backend/n41_native_runner.stripped",
            ]:
                p = REPO_DIR / rel
                if p.exists():
                    tf.add(str(p), arcname=rel)
            if (DEFAULT_WEBUI_OUT / "index.html").exists():
                tf.add(str(DEFAULT_WEBUI_OUT), arcname="webui_out")
            add_bytes_tar(tf, "air6-version.json", (json.dumps(ver_meta, ensure_ascii=False, indent=2) + "\n").encode("utf-8"), 0o644)
            if exempt_sig_bytes is not None:
                add_bytes_tar(tf, "owner_exempt.sig", exempt_sig_bytes, 0o644)
        proc.stdin.close()
        if proc.wait() != 0:
            print("[FATAL] 上传刷机包失败！", file=sys.stderr)
            sys.exit(1)
    print("[OK] 刷机包上传完成！")

    print("\n[4/4] 正在启动路由器端全量校验与原子刷写 ...")
    extra_flags = "--yes --skip-backup"
    if args.no_reboot:
        extra_flags += " --no-reboot"
    if args.unsealed:
        extra_flags += " --unsealed"
    if args.lan_ip:
        extra_flags += f" --lan-ip {args.lan_ip}"
    # reboot -f may close the SSH connection with exit code 255 at the final second
    res = run_ssh(
        args.target_ip,
        args.port,
        f"chmod +x {remote_pkg}/scripts/*.sh && sh {remote_pkg}/scripts/flash_unlock.sh {extra_flags}",
        check=False,
    )
    if res.returncode not in (0, 255):
        print(f"[ERROR] 刷机脚本返回异常退出码: {res.returncode}", file=sys.stderr)
        sys.exit(res.returncode)

    print("\n============================================================")
    print(" 刷机指令已成功执行完毕！等待约 60~90 秒路由器重启完成后：")
    print("  1. 连接 Wi-Fi: AP_MTK_MLO 或 AP_MTK_2.4G (默认密码: 12345678)")
    print("  2. 或插网线访问: http://192.168.1.100 (兼容 http://192.168.3.1)")
    print("  3. 运行健康体检: ssh root@192.168.1.100 'sh -s' < scripts/verify_golden.sh")
    print("============================================================")


if __name__ == "__main__":
    main()
