#!/usr/bin/env python3
"""
电脑端远程一键全自动刷机工具 (macOS / Linux / Windows Python 3 标准库即可运行，零第三方依赖)

功能特性:
  1. 自动发现待刷 SoftBank Air6（支持无参数自动扫描网关、192.168.3.1 / 192.168.1.100 / 192.168.1.1、
     端口 22/2222、USB-A ADB 直连，以及旧版封闭 SSH AirOS Pro 自动开启 SSH）。
  2. 自动检测上次中断的 Stage-5 内存态数据，20 秒自动收尾并重启，或秒传复用已缓存的镜像包。
  3. 刷前强制校验本地全部 SHA-256，提取目标机唯一 NVD_IMEI / nvdata / nvcfg / nvram / qraw / misc
     并拉回电脑 ./device_backups/ 永久留档。
  4. 调用路由器端 scripts/flash_unlock.sh 完成双槽位原子刷写，重启后自动等待上线巡检与网络自愈。

用法:
  python3 scripts/flash_remote.py [目标路由器IP] [--port 22] [--yes] [--no-reboot]
"""

from __future__ import annotations

import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
import getpass
import hashlib
import io
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

REPO_DIR = Path(__file__).resolve().parent.parent
DEFAULT_WEBUI_OUT = REPO_DIR.parent / "zte-air6-console" / "out"
DEFAULT_PRIV_KEY = Path.home() / ".config" / "air6-ota" / "ota_signing_private.pem"
CANDIDATE_IPS = [
    "192.168.3.1",
    "192.168.1.100",
    "192.168.11.1",
    "192.168.1.1",
    "192.168.2.1",
    "192.168.6.1",
    "192.168.8.1",
    "192.168.10.1",
    "192.168.31.1",
    "192.168.50.1",
]
CANDIDATE_PORTS = [22, 2222]

_SSH_BIN_CACHE: dict[str, str] = {}
_SSH_COMPAT_OPTS: list[str] | None = None


def init_console() -> None:
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace", line_buffering=True)  # type: ignore[attr-defined]
        sys.stderr.reconfigure(encoding="utf-8", errors="replace", line_buffering=True)  # type: ignore[attr-defined]
    except Exception:
        pass
    if os.name == "nt":
        try:
            import ctypes
            k32 = ctypes.windll.kernel32  # type: ignore[attr-defined]
            k32.SetConsoleOutputCP(65001)
            k32.SetConsoleCP(65001)
            h_in = k32.GetStdHandle(-10)
            mode = ctypes.c_uint32()
            if k32.GetConsoleMode(h_in, ctypes.byref(mode)):
                k32.SetConsoleMode(h_in, (mode.value & ~0x0040) | 0x0080)
        except Exception:
            pass


def find_ssh_tool(name: str) -> str:
    if name in _SSH_BIN_CACHE:
        return _SSH_BIN_CACHE[name]
    exe = f"{name}.exe" if os.name == "nt" else name
    hit = shutil.which(name) or shutil.which(exe)
    if hit:
        _SSH_BIN_CACHE[name] = hit
        return hit
    if os.name == "nt":
        windir = Path(os.environ.get("SystemRoot", "C:\\Windows"))
        for cand in [
            windir / "Sysnative" / "OpenSSH" / exe,
            windir / "System32" / "OpenSSH" / exe,
            Path("C:/Program Files/Git/usr/bin") / exe,
            Path("C:/Program Files (x86)/Git/usr/bin") / exe,
        ]:
            if cand.exists():
                _SSH_BIN_CACHE[name] = str(cand)
                return str(cand)
    return name


def get_ssh_compat_opts() -> list[str]:
    global _SSH_COMPAT_OPTS
    if _SSH_COMPAT_OPTS is not None:
        return _SSH_COMPAT_OPTS
    opts: list[str] = []
    ssh_bin = find_ssh_tool("ssh")
    for opt in ["HostKeyAlgorithms=+ssh-rsa", "PubkeyAcceptedAlgorithms=+ssh-rsa", "PubkeyAcceptedKeyTypes=+ssh-rsa"]:
        p = subprocess.run([ssh_bin, "-G", "-o", opt, "root@127.0.0.1"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
        if p.returncode == 0:
            opts.extend(["-o", opt])
    _SSH_COMPAT_OPTS = opts
    return opts


def get_session_ssh_key() -> tuple[Path, str]:
    keygen_bin = find_ssh_tool("ssh-keygen")
    if os.name == "nt":
        pub_root = Path(os.environ.get("PUBLIC", "C:\\Users\\Public"))
        key_dir = pub_root / ".air6-tools"
    else:
        key_dir = Path.home() / ".air6-tools"
    try:
        key_dir.mkdir(parents=True, exist_ok=True)
    except OSError:
        key_dir = Path(tempfile.gettempdir()) / "air6-tools"
        key_dir.mkdir(parents=True, exist_ok=True)
    priv = key_dir / "air6_ed25519"
    pub = key_dir / "air6_ed25519.pub"
    if not priv.exists() or not pub.exists():
        for f in (priv, pub):
            if f.exists():
                f.unlink()
        subprocess.run([keygen_bin, "-t", "ed25519", "-N", "", "-f", str(priv)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
    if os.name == "nt" and priv.exists():
        subprocess.run(["icacls", str(priv), "/inheritance:r", "/grant:r", "*S-1-5-18:(F)", "*S-1-5-32-544:(F)", f"{os.environ.get('USERNAME', 'Users')}:(F)"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
    elif priv.exists():
        priv.chmod(0o600)
    pub_line = pub.read_text(encoding="utf-8").strip() if pub.exists() else ""
    return priv, pub_line


def ssh_args(ip: str, port: int, key_path: Path | None = None, batch: bool = True, timeout: int = 10) -> list[str]:
    null_kh = "NUL" if os.name == "nt" else "/dev/null"
    cmd = [
        find_ssh_tool("ssh"),
        "-T",
        "-p", str(port),
        "-o", "StrictHostKeyChecking=no",
        "-o", f"UserKnownHostsFile={null_kh}",
        "-o", "LogLevel=ERROR",
        "-o", f"ConnectTimeout={timeout}",
        "-o", "ServerAliveInterval=10",
    ] + get_ssh_compat_opts()
    if key_path and key_path.exists():
        cmd += ["-i", str(key_path)]
    if batch:
        cmd += ["-o", "BatchMode=yes"]
    cmd.append(f"root@{ip}")
    return cmd


def run_sh_remote(ip: str, port: int, script: str, key_path: Path | None = None, batch: bool = True, capture: bool = False, check: bool = False):
    lf_bytes = script.replace("\r\n", "\n").encode("utf-8")
    return subprocess.run(
        ssh_args(ip, port, key_path=key_path, batch=batch) + ["sh"],
        input=lf_bytes,
        capture_output=capture,
        check=check,
    )


def tcp_open(host: str, port: int, timeout: float = 0.9) -> bool:
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except OSError:
        return False


def verify_local_checksums() -> None:
    cs_file = REPO_DIR / "checksums.sha256"
    if not cs_file.exists():
        raise FileNotFoundError(f"未找到 {cs_file}，请确认仓库文件完整！")
    print("\n[预检] 正在校验本地刷机包全部文件 SHA-256 完整性 ...")
    lines = [ln.strip() for ln in cs_file.read_text(encoding="utf-8").splitlines() if ln.strip()]
    for ln in lines:
        parts = ln.split(None, 1)
        if len(parts) != 2:
            continue
        exp_sha, rel = parts[0].lower(), parts[1].lstrip("*./")
        fp = REPO_DIR / rel
        if not fp.exists():
            raise FileNotFoundError(f"缺少刷机包文件: {fp}")
        h = hashlib.sha256()
        with fp.open("rb") as f:
            for chunk in iter(lambda: f.read(1048576), b""):
                h.update(chunk)
        got_sha = h.hexdigest().lower()
        if got_sha != exp_sha and rel.endswith((".sh", ".py")):
            lf_data = fp.read_bytes().replace(b"\r\n", b"\n")
            if hashlib.sha256(lf_data).hexdigest().lower() == exp_sha:
                fp.write_bytes(lf_data)
                got_sha = exp_sha
        if got_sha != exp_sha:
            raise RuntimeError(f"文件 SHA-256 校验未通过: {rel} (期望 {exp_sha}, 实际 {got_sha})")
    print(f"[OK] 本地全部 {len(lines)} 个文件 SHA-256 校验 100% 通过！")


def collect_candidate_ips(explicit_ip: str | None) -> list[str]:
    if explicit_ip:
        return [explicit_ip.strip()]
    found: list[str] = []

    def add_ip(s: str) -> None:
        s = s.strip()
        if re.match(r"^\d{1,3}(?:\.\d{1,3}){3}$", s) and not s.startswith(("127.", "0.", "169.254.", "224.", "239.", "255.")):
            if s not in found:
                found.append(s)

    for p in ("192.168.3.1", "192.168.1.100", "192.168.11.1"):
        add_ip(p)
    try:
        if os.name == "nt":
            ipcfg = subprocess.check_output(["ipconfig"], text=True, errors="ignore", timeout=4)
            for m in re.finditer(r"(?:Gateway|网关)[ .:]+(\d+\.\d+\.\d+\.\d+)", ipcfg, re.I):
                add_ip(m.group(1))
            for m in re.finditer(r"IPv4[^:\n]*:\s*(\d+\.\d+\.\d+\.\d+)", ipcfg, re.I):
                lip = m.group(1)
                if lip.startswith(("192.168.", "10.", "172.")):
                    gw = ".".join(lip.split(".")[:3]) + ".1"
                    if gw != lip:
                        add_ip(gw)
        elif sys.platform == "darwin":
            out = subprocess.check_output(["netstat", "-rn", "-f", "inet"], text=True, errors="ignore", timeout=4)
            for ln in out.splitlines():
                ps = ln.split()
                if len(ps) >= 2 and ps[0] in ("default", "0.0.0.0"):
                    add_ip(ps[1])
        else:
            out = subprocess.check_output(["ip", "-4", "route"], text=True, errors="ignore", timeout=4)
            for m in re.finditer(r"default via (\d+\.\d+\.\d+\.\d+)", out):
                add_ip(m.group(1))
    except Exception:
        pass
    for ip in CANDIDATE_IPS:
        add_ip(ip)
    return found


def try_usb_adb(key_path: Path, pub_line: str) -> tuple[str, int] | None:
    adb = shutil.which("adb")
    if not adb:
        for c in [
            REPO_DIR / "tools/adb/adb.exe",
            Path.home() / "Library/Android/sdk/platform-tools/adb",
            Path("/opt/homebrew/bin/adb"),
        ]:
            if c.exists():
                adb = str(c)
                break
    if not adb:
        return None
    try:
        res = subprocess.run([adb, "devices"], capture_output=True, text=True, timeout=3, check=False)
    except Exception:
        return None
    for ln in res.stdout.splitlines()[1:]:
        ps = ln.split()
        if len(ps) >= 2 and ps[1] == "device":
            ser = ps[0]
            prep = (
                "grep -qx 'PARTNAME=qraw' /sys/class/block/mmcblk0p42/uevent 2>/dev/null && "
                "{ /etc/init.d/switch_otg_daemon stop >/dev/null 2>&1 || true; killall switch_otg_daemon >/dev/null 2>&1 || true; } && "
                "{ passwd -u root >/dev/null 2>&1 || true; } && "
                "{ pidof dropbear >/dev/null 2>&1 || /etc/init.d/dropbear start >/dev/null 2>&1 || /usr/sbin/dropbear -p 22 >/dev/null 2>&1 || true; } && "
                f"mkdir -p /etc/dropbear && chmod 700 /etc/dropbear && (grep -qxF '{pub_line}' /etc/dropbear/authorized_keys 2>/dev/null || printf '%s\\n' '{pub_line}' >> /etc/dropbear/authorized_keys) && chmod 600 /etc/dropbear/authorized_keys && echo AIR6_ADB_OK"
            )
            chk = subprocess.run([adb, "-s", ser, "shell", prep], capture_output=True, text=True, timeout=6, check=False)
            if chk.returncode == 0 and "AIR6_ADB_OK" in chk.stdout:
                subprocess.run([adb, "-s", ser, "forward", "tcp:2223", "tcp:22"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
                v = run_sh_remote("127.0.0.1", 2223, "grep -qx 'PARTNAME=qraw' /sys/class/block/mmcblk0p42/uevent && echo AIR6_OK", key_path=key_path, batch=True, capture=True)
                if v.returncode == 0 and b"AIR6_OK" in v.stdout:
                    print(f"[USB ADB] 已通过 USB 数据线直连 Air6 ({ser})！")
                    return "127.0.0.1", 2223
    return None


def try_upgrade_older_airos_http(ip: str) -> bool:
    pkg_p = REPO_DIR / "tools" / "airos_pro_ssh_update.air6"
    if not pkg_p.exists() or not tcp_open(ip, 80, 0.8):
        return False
    need_auth = False
    is_airos = False
    try:
        with urllib.request.urlopen(f"http://{ip}/cgi-bin/air6-api?action=ota_status", timeout=2.5) as resp:
            data = json.loads(resp.read().decode("utf-8", "ignore"))
            if isinstance(data, dict) and ("ok" in data or "current" in data):
                is_airos = True
    except urllib.error.HTTPError as e:
        if e.code == 401:
            is_airos = True
            need_auth = True
    except Exception:
        pass
    if not is_airos:
        return False

    print(f"\n[自动开启 SSH] 检测到 {ip} 为旧版未开放 SSH 的 AirOS Pro，正在自动升级开启 SSH (:22) ...")
    pkg_bytes = pkg_p.read_bytes()
    headers = {"Content-Type": "application/octet-stream", "Content-Length": str(len(pkg_bytes)), "X-Filename": pkg_p.name}
    for _ in range(3):
        if need_auth and "X-Air6-Session" not in headers:
            pwd = getpass.getpass(f"  请输入 {ip} 的网页后台密码: ").strip()
            if not pwd:
                continue
            lreq = urllib.request.Request(f"http://{ip}/cgi-bin/air6-api?action=auth_login", data=json.dumps({"password": pwd}).encode(), headers={"Content-Type": "application/json"}, method="POST")
            try:
                with urllib.request.urlopen(lreq, timeout=5) as lr:
                    tok = json.loads(lr.read().decode("utf-8", "ignore")).get("sessionToken", "")
                    if tok:
                        headers["X-Air6-Session"] = tok
            except Exception:
                continue
        req = urllib.request.Request(f"http://{ip}/cgi-bin/air6-ota-upload", data=pkg_bytes, headers=headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=45) as ur:
                if json.loads(ur.read().decode("utf-8", "ignore")).get("ok"):
                    for _ in range(12):
                        if tcp_open(ip, 22, 0.9):
                            return True
                        time.sleep(1)
        except urllib.error.HTTPError as e:
            if e.code == 401:
                need_auth = True
                headers.pop("X-Air6-Session", None)
                continue
            break
        except Exception:
            break
    return False


def register_and_verify(ip: str, port: int, key_path: Path, pub_line: str) -> bool:
    probe = "grep -qx 'PARTNAME=qraw' /sys/class/block/mmcblk0p42/uevent 2>/dev/null && echo AIR6_OK"
    r = run_sh_remote(ip, port, probe, key_path=key_path, batch=True, capture=True)
    if r.returncode == 0 and b"AIR6_OK" in r.stdout:
        return True
    setup = (
        "grep -qx 'PARTNAME=qraw' /sys/class/block/mmcblk0p42/uevent 2>/dev/null || exit 42\n"
        "rm -rf /overlay/upper_new 2>/dev/null || true\n"
        "awk '$2==\"/data\"{f=1} END{exit !f}' /proc/mounts 2>/dev/null || rm -rf /data 2>/dev/null || true\n"
        "passwd -u root 2>/dev/null || true\n"
        "mkdir -p /etc/dropbear 2>/dev/null && chmod 700 /etc/dropbear 2>/dev/null || true\n"
        f"grep -qxF '{pub_line}' /etc/dropbear/authorized_keys 2>/dev/null || printf '%s\\n' '{pub_line}' >> /etc/dropbear/authorized_keys 2>/dev/null || true\n"
        "chmod 600 /etc/dropbear/authorized_keys 2>/dev/null || true\n"
    )
    print(f"  -> 正在校验 {ip}:{port} 是否为 SoftBank Air6 (若设过密码请按提示输入一次) ...")
    ri = run_sh_remote(ip, port, setup, key_path=key_path, batch=False)
    if ri.returncode == 42:
        print(f"  [自动跳过] {ip}:{port} 不是 SoftBank Air6 设备。")
        return False
    r2 = run_sh_remote(ip, port, probe, key_path=key_path, batch=True, capture=True)
    return r2.returncode == 0 and b"AIR6_OK" in r2.stdout


def discover_air6(explicit_ip: str | None, explicit_port: int | None, key_path: Path, pub_line: str, wait_sec: int = 60) -> tuple[str, int]:
    ports = [explicit_port] if explicit_port else CANDIDATE_PORTS
    deadline = time.time() + max(5, wait_sec)
    print("\n[0/4] 正在自动扫描待刷 SoftBank Air6 (网线多网段网关 / 常用地址 / USB) ...")
    while True:
        if not explicit_ip:
            adb_hit = try_usb_adb(key_path, pub_line)
            if adb_hit:
                return adb_hit
        ips = collect_candidate_ips(explicit_ip)
        targets = [(ip, p) for ip in ips for p in ports]
        with ThreadPoolExecutor(max_workers=16) as pool:
            flags = list(pool.map(lambda t: tcp_open(t[0], t[1], 0.85), targets))
        for (ip, p), ok in zip(targets, flags):
            if ok and register_and_verify(ip, p, key_path, pub_line):
                return ip, p
        for ip in ips:
            if not tcp_open(ip, 22, 0.4) and try_upgrade_older_airos_http(ip):
                if register_and_verify(ip, 22, key_path, pub_line):
                    return ip, 22
        if time.time() >= deadline:
            raise RuntimeError(f"未检测到待刷的 SoftBank Air6 (已扫描: {', '.join(ips[:6])})，请检查网线是否插在黄色 LAN 口！")
        time.sleep(2)


def sign_unsealed_exempt(cid: str, nv0s_sha: str, priv_pem: Path, pub_pem: Path) -> bytes:
    msg = f"AIROS_UNSEAL_V1:{cid.lower()}:{nv0s_sha.lower()}".encode("utf-8")
    with tempfile.TemporaryDirectory() as td:
        msg_p = os.path.join(td, "msg.bin")
        sig_p = os.path.join(td, "sig.bin")
        Path(msg_p).write_bytes(msg)
        subprocess.run(["openssl", "dgst", "-sha256", "-sign", str(priv_pem), "-out", sig_p, msg_p], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        subprocess.run(["openssl", "dgst", "-sha256", "-verify", str(pub_pem), "-signature", sig_p, msg_p], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        return (base64.b64encode(Path(sig_p).read_bytes()).decode("ascii") + "\n").encode("utf-8")


def add_bytes_tar(tf: tarfile.TarFile, arcname: str, data: bytes, mode: int = 0o644) -> None:
    ti = tarfile.TarInfo(name=arcname)
    ti.size = len(data)
    ti.mode = mode
    ti.mtime = int(time.time())
    tf.addfile(ti, io.BytesIO(data))


def try_resume_interrupted_stage5(ip: str, port: int, key_path: Path) -> bool:
    chk_sh = """
RR=""
for d in /tmp/_ramroot_*; do
    if [ -x "$d/busybox" ] && [ -x "$d/mke2fs" ] && [ -e "$d/libpam.so.0" ]; then
        "$d/libc.so" --library-path "$d" "$d/busybox" true 2>/dev/null && RR="$d"
    fi
done
SOV=""; for d in /tmp/_stage_ov_*; do [ -d "$d/upper" ] && SOV="$d"; done
SDA=""; for d in /tmp/_stage_data_*; do [ -f "$d/NL06_001_patched" ] && SDA="$d"; done
MSC=""; for f in /tmp/_golden_misc_*.raw; do [ -f "$f" ] && MSC="$f"; done
if [ -n "$RR" ] && [ -n "$SOV" ] && [ -n "$SDA" ] && [ -n "$MSC" ]; then
    echo RESUME_READY
fi
"""
    r = run_sh_remote(ip, port, chk_sh, key_path=key_path, batch=True, capture=True)
    if r.returncode != 0 or b"RESUME_READY" not in r.stdout:
        return False

    print("\n[断点自愈] 检测到上次中断暂存的内存态阶段 5 数据，正在 20 秒内自动完成收尾与重启 ...")
    fin_sh = """
RR=""; for d in /tmp/_ramroot_*; do [ -x "$d/busybox" ] && [ -e "$d/libpam.so.0" ] && RR="$d"; done
SOV=""; for d in /tmp/_stage_ov_*; do [ -d "$d/upper" ] && SOV="$d"; done
SDA=""; for d in /tmp/_stage_data_*; do [ -f "$d/NL06_001_patched" ] && SDA="$d"; done
MSC=""; for f in /tmp/_golden_misc_*.raw; do [ -f "$f" ] && MSC="$f"; done
BB="$RR/libc.so --library-path $RR $RR/busybox"
MKE="$RR/libc.so --library-path $RR $RR/mke2fs"
UD_PART="mmcblk0p43"
grep -qx "PARTNAME=user_data" /sys/class/block/mmcblk0p44/uevent 2>/dev/null && UD_PART="mmcblk0p44"
for rpart in mmcblk0 mmcblk0p1 mmcblk0p26 mmcblk0p39 "$UD_PART"; do echo 0 > "/sys/class/block/$rpart/force_ro" 2>/dev/null || true; done
read P43S < "/sys/class/block/$UD_PART/size"
WBLK=$(( (P43S - 1048576) / 8 ))
$BB rm -f /tmp/_d.img /tmp/_o.img
$BB dd if=/dev/zero of=/tmp/_d.img bs=1048576 seek=512 count=0 2>/dev/null || exit 11
$MKE -t ext4 -F -q -b 4096 -O ^orphan_file -E nodiscard -L user_data -d "$SDA" /tmp/_d.img 131072 || exit 12
$BB dd if=/tmp/_d.img of="/dev/$UD_PART" bs=1048576 count=512 conv=fsync 2>/dev/null || exit 13
$BB rm -rf /tmp/_d.img "$SDA"
$BB dd if=/dev/zero of=/tmp/_o.img bs=4096 seek="$WBLK" count=0 2>/dev/null || exit 14
$MKE -t ext4 -F -q -b 4096 -O ^orphan_file -E nodiscard -L rootfs_data -d "$SOV" /tmp/_o.img "$WBLK" || exit 15
$BB rm -rf "$SOV"
$BB dd if=/tmp/_o.img of="/dev/$UD_PART" bs=1048576 seek=512 conv=fsync 2>/dev/null || exit 16
$BB rm -f /tmp/_o.img
if [ "$UD_PART" = "mmcblk0p44" ] && [ -f "$RR/norm_gpt.sh" ]; then $BB sh "$RR/norm_gpt.sh" /dev/mmcblk0 "$BB"; fi
$BB dd if="$MSC" of=/dev/mmcblk0p1 bs=524288 conv=fsync 2>/dev/null || exit 17
echo ===AIR6_FLASH_ALL_OK===
$BB sync
$BB sleep 2
$BB reboot -f || { echo s > /proc/sysrq-trigger 2>/dev/null; echo b > /proc/sysrq-trigger 2>/dev/null; }
"""
    rf = run_sh_remote(ip, port, fin_sh, key_path=key_path, batch=True)
    if rf.returncode not in (0, 255):
        raise RuntimeError(f"断点收尾失败 (code={rf.returncode})")
    return True


def verify_post_reboot(key_path: Path, custom_ip: str | None = None, wait_sec: int = 110) -> None:
    print(f"\n[4/4] 正在等待路由器重启上线并自动验收 (约 55~{wait_sec} 秒) ...")
    time.sleep(25)
    deadline = time.time() + max(30, wait_sec - 25)
    check_ips = ([custom_ip] if custom_ip else []) + ["192.168.1.100", "192.168.3.1"]
    while time.time() < deadline:
        for ip in check_ips:
            if not tcp_open(ip, 80, 1.2):
                continue
            try:
                with urllib.request.urlopen(f"http://{ip}/cgi-bin/air6-api?action=ota_status", timeout=4) as r:
                    if json.loads(r.read().decode("utf-8", "ignore")).get("ok"):
                        if tcp_open(ip, 22, 1.2):
                            heal = (
                                "rm -f /data/air6-nr/disabled /etc/air6-nr.disabled 2>/dev/null || true; "
                                "if uci -q get network.lan_compat >/dev/null 2>&1 && ! uci -q get firewall.@zone[0].network 2>/dev/null | tr ' ' '\\n' | grep -qx 'lan_compat'; then "
                                "uci -q add_list firewall.@zone[0].network='lan_compat'; uci -q commit firewall; /etc/init.d/firewall reload >/dev/null 2>&1 || true; fi"
                            )
                            run_sh_remote(ip, 22, heal, key_path=key_path, batch=True, capture=True)
                        print("\n============================================================")
                        print(" [PASS] 黄金成品固件刷入、重启与上线验收全部成功！")
                        print(f"  - 管理控制台: http://{ip} (兼容 http://192.168.3.1)")
                        print("  - 默认 Wi-Fi: AP_MTK_MLO / AP_MTK_2.4G (密码: 12345678)")
                        print(f"  - SSH 登录  : ssh root@{ip} (端口 22 默认免密)")
                        print("  - 官方 QQ 群: 1137666723")
                        print("============================================================")
                        return
            except Exception:
                pass
        time.sleep(3)
    print("\n============================================================")
    print(" [完成] 刷机指令已执行完毕！请拔插一次网线或连接 Wi-Fi (AP_MTK_MLO / 12345678) 访问 http://192.168.1.100")
    print("============================================================")


def main() -> None:
    init_console()
    parser = argparse.ArgumentParser(description="SoftBank Air6 黄金成品固件电脑端一键远程刷机工具")
    parser.add_argument("target_ip", nargs="?", default=None, help="可选：目标待刷路由器的当前 IP (省略则自动扫描全网段与 USB)")
    parser.add_argument("--ip", dest="opt_ip", default=None, help="可选：指定目标 IP")
    parser.add_argument("--port", type=int, default=None, help="SSH 端口 (默认自动探测 22/2222)")
    parser.add_argument("--yes", "-y", action="store_true", help="跳过交互确认直接开刷")
    parser.add_argument("--no-reboot", action="store_true", help="刷完后不自动重启")
    parser.add_argument("--unsealed", action="store_true", help="闭源系统免加密特例模式 (需签名私钥)")
    parser.add_argument("--lan-ip", help="自定义刷入后的 LAN 管理 IP (默认 192.168.1.100)")
    args = parser.parse_args()

    explicit_ip = args.opt_ip or args.target_ip

    print("============================================================")
    print(" SoftBank Air6 黄金成品固件 — 跨平台全自动一键刷机程序")
    print(f" 本地仓库: {REPO_DIR}  |  官方 QQ 群: 1137666723")
    print("============================================================")

    verify_local_checksums()
    key_path, pub_line = get_session_ssh_key()
    target_ip, target_port = discover_air6(explicit_ip, args.port, key_path, pub_line)

    cid_r = run_sh_remote(target_ip, target_port, "tr -d '\\r\\n \\t' < /sys/block/mmcblk0/device/cid 2>/dev/null || echo air6", key_path=key_path, batch=True, capture=True)
    cid_short = (cid_r.stdout.decode("utf-8", "ignore").strip() or "air6")[:8].lower()
    print(f"[已连接] 目标设备: root@{target_ip}:{target_port} (硬件标识: {cid_short})")

    if not args.yes:
        ans = input("\n确认开始备份本机校准并刷入黄金成品固件？请输入 YES (或直接回车) 继续: ").strip()
        if ans not in ("", "YES", "yes", "y", "Y"):
            print("已取消。")
            return

    if try_resume_interrupted_stage5(target_ip, target_port, key_path):
        if not args.no_reboot:
            verify_post_reboot(key_path, args.lan_ip)
        return

    ts = time.strftime("%Y%m%d_%H%M%S")
    local_backup_dir = REPO_DIR / "device_backups" / f"air6_{cid_short}_{target_ip}_{ts}"
    local_backup_dir.mkdir(parents=True, exist_ok=True)
    remote_bkp = "/tmp/_air6_remote_bkp"

    print(f"\n[1/4] 正在目标机备份本机唯一 IMEI / 射频校准 / MAC 并拉回电脑 ({local_backup_dir}) ...")
    bkp_script = (REPO_DIR / "scripts" / "backup_device.sh").read_bytes().replace(b"\r\n", b"\n")
    subprocess.run(
        ssh_args(target_ip, target_port, key_path=key_path, batch=True)
        + [f"rm -rf {remote_bkp} && cat > /tmp/_backup_device.sh && sh /tmp/_backup_device.sh {remote_bkp} --auto"],
        input=bkp_script,
        check=True,
    )
    with subprocess.Popen(
        ssh_args(target_ip, target_port, key_path=key_path, batch=True) + [f"tar -cf - -C {remote_bkp} ."],
        stdout=subprocess.PIPE,
    ) as proc:
        with tarfile.open(fileobj=proc.stdout, mode="r|*") as tf:
            if sys.version_info >= (3, 12):
                tf.extractall(path=local_backup_dir, filter="fully_trusted")
            else:
                tf.extractall(path=local_backup_dir)
        if proc.wait() != 0:
            raise RuntimeError("拉取目标机本机 NVRAM 备份失败，已安全终止刷机！")

    run_sh_remote(target_ip, target_port, f"rm -rf {remote_bkp} /tmp/_backup_device.sh", key_path=key_path, batch=True)
    print(f"[OK] 本机唯一备份已安全保存至电脑: {local_backup_dir}")

    exempt_sig_bytes = None
    if args.unsealed and DEFAULT_PRIV_KEY.exists():
        print("\n[1b/4] 正在读取目标机 eMMC CID 与 NV0S_000 硬件指纹并签发免加密特例凭证 ...")
        id_sh = (
            "cid=$(tr -d ' \\r\\n' < /sys/block/mmcblk0/device/cid 2>/dev/null | tr 'A-Z' 'a-z')\n"
            "nv_dev=/dev/mmcblk0p4\n"
            "for u in /sys/class/block/mmcblk0p*/uevent; do [ -f \"$u\" ] && grep -qx 'PARTNAME=nvdata' \"$u\" && nv_dev=\"/dev/$(basename \"$(dirname \"$u\")\")\" && break; done\n"
            "nv_f='/mnt/vendor/nvdata/md/NVRAM/NVD_IMEI/NV0S_000'; mnt=''\n"
            "if [ ! -f \"$nv_f\" ]; then mnt=/tmp/_nv_id_$$; mkdir -p \"$mnt\"; mount -r -t ext4 \"$nv_dev\" \"$mnt\" 2>/dev/null && nv_f=\"$mnt/md/NVRAM/NVD_IMEI/NV0S_000\"; fi\n"
            "nv0s=$(sha256sum \"$nv_f\" 2>/dev/null | awk '{print $1}')\n"
            "[ -n \"$mnt\" ] && { umount \"$mnt\" 2>/dev/null || true; rmdir \"$mnt\" 2>/dev/null || true; }\n"
            "printf '%s|%s\\n' \"$cid\" \"$nv0s\"\n"
        )
        id_res = run_sh_remote(target_ip, target_port, id_sh, key_path=key_path, batch=True, capture=True, check=True)
        parts = id_res.stdout.decode("utf-8", "ignore").strip().split("|")
        if len(parts) != 2 or not parts[0] or len(parts[1]) != 64:
            raise RuntimeError(f"无法获取有效硬件指纹: {id_res.stdout!r}")
        pub_pem = REPO_DIR / "webui" / "ota" / "ota_verify_public.pem"
        exempt_sig_bytes = sign_unsealed_exempt(parts[0], parts[1], DEFAULT_PRIV_KEY, pub_pem)

    print("\n[2/4] 正在准备内存盘并通过 SSH 流式同步黄金刷机包至 /tmp/air6_golden_pkg ...")
    remote_pkg = "/tmp/air6_golden_pkg"
    cache_chk = run_sh_remote(
        target_ip,
        target_port,
        f"[ -f {remote_pkg}/images/md1img.img.gz ] && [ -f {remote_pkg}/images/rootfs.img.gz.part.00 ] && [ -f {remote_pkg}/overlay/overlay_upper.tar.gz.part.00 ] && echo CACHE_OK",
        key_path=key_path,
        batch=True,
        capture=True,
    )
    use_cache = cache_chk.returncode == 0 and b"CACHE_OK" in cache_chk.stdout
    if use_cache:
        print("  [秒传] 检测到内存盘已缓存镜像，仅增量更新刷机脚本 ...")
        rels = ["checksums.sha256", "manifest.json", "scripts", "webui/cgi-bin", "webui/ota", "webui/webui_out.tar.gz", "webui/air6-version.json", "webui/src_backend/n41_native_runner.stripped"]
        remote_tar_cmd = f"tar -xf - -C {remote_pkg}"
    else:
        prep = (
            "for svc in openclash mihomo nikki passwall passwall2 homeproxy adguardhome dockerd samba4 homebox; do "
            "[ -x /etc/init.d/$svc ] && /etc/init.d/$svc stop >/dev/null 2>&1 || true; done; "
            f"rm -rf {remote_pkg} /tmp/_ramroot_* /tmp/_stage_* /tmp/_golden_* /tmp/_rom_tools_* /tmp/luci-modulecache /tmp/*.ipk 2>/dev/null || true; "
            f"mount -o remount,size=85% /tmp 2>/dev/null || true; mkdir -p {remote_pkg}"
        )
        run_sh_remote(target_ip, target_port, prep, key_path=key_path, batch=True)
        rels = [
            "checksums.sha256",
            "manifest.json",
            "images",
            "nvdata_patch",
            "overlay",
            "scripts",
            "webui/cgi-bin",
            "webui/ota",
            "webui/webui_out.tar.gz",
            "webui/air6-version.json",
            "webui/src_backend/n41_native_runner.stripped",
        ]
        remote_tar_cmd = f"tar -xf - -C {remote_pkg}"

    ver_meta = {
        "version": "2.6.5",
        "buildCode": 2026112801,
        "releasedAt": time.strftime("%Y-%m-%d"),
        "title": "AirOS Pro v2.6.5 5G八频+4G六频全频段满血扩频 (n1/n8/B3/B28) 与 CA-232 引擎版",
        "channel": "stable",
    }
    with subprocess.Popen(ssh_args(target_ip, target_port, key_path=key_path, batch=True) + [remote_tar_cmd], stdin=subprocess.PIPE) as proc:
        assert proc.stdin is not None
        with tarfile.open(fileobj=proc.stdin, mode="w|", format=tarfile.USTAR_FORMAT) as tf:
            for rel in rels:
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
            raise RuntimeError("上传刷机包失败！")
    print("[OK] 刷机包同步完成！")

    print("\n[3/4] 正在启动路由器端全量 SHA-256 校验与双槽位原子刷写 ...")
    extra_flags = "--yes --skip-backup"
    if args.no_reboot:
        extra_flags += " --no-reboot"
    if args.unsealed:
        extra_flags += " --unsealed"
    if args.lan_ip:
        extra_flags += f" --lan-ip {args.lan_ip}"

    flash_cmd = (
        f"rm -f {remote_pkg}/scripts/*.ps1 2>/dev/null || true\n"
        f"chmod +x {remote_pkg}/scripts/*.sh && sh {remote_pkg}/scripts/flash_unlock.sh {extra_flags}\n"
    )
    res = run_sh_remote(target_ip, target_port, flash_cmd, key_path=key_path, batch=True)
    if res.returncode not in (0, 255):
        raise RuntimeError(f"刷机脚本返回异常退出码: {res.returncode}")

    if not args.no_reboot:
        verify_post_reboot(key_path, args.lan_ip)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\n[已取消] 用户中断操作。")
        sys.exit(130)
    except Exception as exc:
        print(f"\n[错误] {exc}", file=sys.stderr)
        sys.exit(1)
