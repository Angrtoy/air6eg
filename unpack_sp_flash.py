#!/usr/bin/env python3
"""
SoftBank Air6 黄金成品固件 — 联发科官方 SP Flash Tool V6 标准线刷包一键生成器
(跨平台支持 Windows / macOS / Linux，零第三方依赖)
"""
from __future__ import annotations

import argparse
import glob
import gzip
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tarfile
import zipfile
from pathlib import Path

REPO_DIR = Path(__file__).resolve().parent


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1048576), b""):
            h.update(chunk)
    return h.hexdigest().lower()


def extract_gz_or_parts(rel_gz: str, dst: Path) -> None:
    single = REPO_DIR / rel_gz
    part0 = REPO_DIR / f"{rel_gz}.part.00"
    tmp_gz = None
    try:
        if single.exists():
            src = single
        elif part0.exists():
            parts = sorted(part0.parent.glob(f"{Path(rel_gz).name}.part.*"))
            tmp_gz = dst.with_suffix(".concat.gz")
            with tmp_gz.open("wb") as out_f:
                for p in parts:
                    with p.open("rb") as in_f:
                        shutil.copyfileobj(in_f, out_f, 1048576)
            src = tmp_gz
        else:
            raise FileNotFoundError(f"缺少镜像文件: {single}")
        with gzip.open(src, "rb") as gzf, dst.open("wb") as rawf:
            shutil.copyfileobj(gzf, rawf, 1048576)
    finally:
        if tmp_gz and tmp_gz.exists():
            tmp_gz.unlink()


def choose_out_dir() -> Path:
    if os.name == "nt":
        for drv in [REPO_DIR.drive + "\\", "C:\\", "D:\\"]:
            if not drv or not Path(drv).exists():
                continue
            try:
                if shutil.disk_usage(drv).free >= 800 * 1048576:
                    cand = Path(drv) / "Air6_SP_Flash"
                    cand.mkdir(parents=True, exist_ok=True)
                    return cand
            except OSError:
                continue
    return REPO_DIR / "SP_Flash_Package"


def main() -> None:
    ap = argparse.ArgumentParser(description="生成 SoftBank Air6 黄金成品 SP Flash Tool V6 标准线刷包")
    ap.add_argument("--out-dir", type=Path, help="输出目录 (务必使用纯英文无空格路径)")
    ap.add_argument("--no-open", action="store_true", help="完成后不自动弹窗打开目录")
    args = ap.parse_args()

    mf = json.loads((REPO_DIR / "manifest.json").read_text(encoding="utf-8"))
    rootfs_sha = next(p["raw_sha256"] for p in mf["partitions"] if p["name"] == "rootfs").lower()

    out_dir = args.out_dir.resolve() if args.out_dir else choose_out_dir()
    da_dir = out_dir / "download_agent"
    shutil.rmtree(out_dir, ignore_errors=True)
    da_dir.mkdir(parents=True, exist_ok=True)

    images = [
        ("misc.bin",         "images/misc.img.gz",         524288,    "d787764ffd29fff5dc0a6198daeab691014e43f4744fb5232dca37232170d7d4", False),
        ("mcf1.img",         "images/mcf1.img.gz",         8388608,   "7ef0bd825cd75de652c1a2362bad2354c48bed632924f0d731f8aff8e2e9e36e", False),
        ("mcf2.img",         "images/mcf2.img.gz",         8388608,   "9d35e93660f1976f21bd119a4475d0c199ec3506c54a125f00264e8a21047dd8", False),
        ("connsys_gnss.img", "images/connsys_gnss.img.gz", 8388608,   "094021356d3d9691d183bfc4fd9fce9fe9a2a5a8876dae0cf02c4e2848c7ec92", False),
        ("md1img_a.img",     "images/md1img.img.gz",       83886080,  "434b0a1ebb729f7a0db84a92a1986c71a3a00587f2c1a8b75fa2d73e3a826caf", False),
        ("md1dsp_a.img",     "images/md1dsp.img.gz",       10485760,  "dcfd88be7b0c2a75cdaf8168f30ff50b4a8d13d63efe09d194f48136f2f5d1f7", False),
        ("md1img_b.img",     "images/md1img_b.img.gz",     67093568,  "1b16dc7b06bde578b712c0bd053e2270b8c4e3832d343f0b66adb05480080e7e", True),
        ("md1dsp_b.img",     "images/md1dsp_b.img.gz",     6507888,   "3fc795f2e76f3bd59b11ccef1ead005a74c8235be20f41a9c97557df7663427c", True),
        ("spmfw.img",        "images/spmfw.img.gz",        1048576,   "286ac061d308da493e50d3ed362cc6e362a90e5c595c6d5b7e12bc0de917a798", False),
        ("pi_img.img",       "images/pi_img.img.gz",       1048576,   "7f9b4b1ea6e5fa3b88f81eeae2a4a91a0e3887df38ea3af632c9f6b5599bbfec", False),
        ("dpm.img",          "images/dpm.img.gz",          1048576,   "c0886660869c93831c21ca8d77d26b7f68f0aa4a8f255157b9bfaa41075a8eec", False),
        ("medmcu.img",       "images/medmcu.img.gz",       1048576,   "954285d0cdca1c33b654713e313f10e83781d04c0b665a014012f65719c3d2db", False),
        ("sspm.img",         "images/sspm.img.gz",         1048576,   "05e658564d3a682843bec76ea827d5db4185dabcc43d96616ccdaf3090614e41", False),
        ("mcupm.img",        "images/mcupm.img.gz",        1048576,   "2c67a4cdcd30a3aa95eeff9fb2c2b1b563c36de4babfc5eda52f2a5f7399d378", False),
        ("lk.img",           "images/lk.img.gz",           1048576,   "ae3fd4b9dd1b9eaa2860ca9d685d0b3b7138e60fda70a9776ea34622b5de3210", False),
        ("tee.img",          "images/tee.img.gz",          1048576,   "c32c04c509bb5f601f1ec35006fb848dcbc42d821d994938baaf722dbb4eb0b2", False),
        ("boot.img",         "images/boot.img.gz",         33554432,  "e30ed1b58fa0dd990f52f528861cb5fe878b167ea2542c381825f88a5daf8a02", False),
        ("rootfs.img",       "images/rootfs.img.gz",       134217728, rootfs_sha, False),
        ("qraw.img",         "images/qraw.img.gz",         3145728,   "bcb0495b56d1cb623a08cb7cff26b6ccf5010869567fbbd16000be1b1a2be239", False),
    ]

    print(f"[1/2] 正在解压并校验双槽位镜像 -> {out_dir} ...")
    for dst_name, rel_gz, exp_sz, exp_sha, pad4k in images:
        dst_p = out_dir / dst_name
        extract_gz_or_parts(rel_gz, dst_p)
        if dst_p.stat().st_size != exp_sz or sha256_file(dst_p) != exp_sha:
            raise RuntimeError(f"{dst_name} 校验失败！")
        if pad4k and (exp_sz % 4096 != 0):
            with dst_p.open("ab") as f:
                f.write(b"\x00" * (4096 - (exp_sz % 4096)))
        print(f"  [OK] {dst_name:18s} ({exp_sz / 1048576:6.2f} MiB)")

    print("[2/2] 正在封装 512MB /data + 2.4GB AirOS Pro 首次启动种子镜像 (userdata_init.img) ...")
    ud_p = out_dir / "userdata_init.img"
    extract_gz_or_parts("tools/spft/spft_seed_hdr.bin.gz", ud_p)
    with ud_p.open("ab") as uf:
        with tarfile.open(fileobj=uf, mode="w|", format=tarfile.USTAR_FORMAT) as tf:
            for rel in [
                "nvdata_patch",
                "overlay",
                "scripts/spft_firstboot_deploy.sh",
                "webui/cgi-bin",
                "webui/ota",
                "webui/webui_out.tar.gz",
                "webui/air6-version.json",
                "webui/src_backend/n41_native_runner.stripped",
            ]:
                tf.add(str(REPO_DIR / rel), arcname=rel)
        target_sz = 72 * 1024 * 1024
        cur = uf.tell()
        if cur < target_sz:
            uf.write(b"\x00" * (target_sz - cur))
        elif cur % 4096 != 0:
            uf.write(b"\x00" * (4096 - (cur % 4096)))
    print(f"  [OK] userdata_init.img  ({ud_p.stat().st_size / 1048576:6.2f} MiB)")

    expected_da_sha = "0c6a814ece13542bbdf84275c503a2c5277614c7e692e50ba031c260cc77fe11"
    shutil.copy2(REPO_DIR / "tools/brom/DA_BR_patched.bin", da_dir / "DA_BR.bin")
    if sha256_file(da_dir / "DA_BR.bin") != expected_da_sha:
        raise RuntimeError("DA_BR.bin SHA-256 校验失败，请先 git pull 更新最新仓库！")
    shutil.copy2(REPO_DIR / "tools/brom/preloader.bin", out_dir / "preloader.bin")
    shutil.copy2(REPO_DIR / "tools/spft/flash.xml", da_dir / "flash.xml")
    shutil.copy2(REPO_DIR / "tools/spft/flash.xsd", da_dir / "flash.xsd")
    shutil.copy2(REPO_DIR / "tools/spft/MT6990_AirOS_scatter.xml", out_dir / "MT6990_AirOS_scatter.xml")

    flash_xml = da_dir / "flash.xml"
    sp_zip = REPO_DIR / "SPFlashTool.zip"
    if sp_zip.exists():
        sp_dir = out_dir / "SPFlashTool"
        sp_dir.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(sp_zip, "r") as zf:
            zf.extractall(sp_dir)
        opt_ini = sp_dir / "option.ini"
        if opt_ini.exists():
            txt = opt_ini.read_text(encoding="ascii", errors="ignore")
            txt = txt.replace("Format_All_Download=true", "Format_All_Download=false").replace("Firmware_Upgrade=false", "Firmware_Upgrade=true").replace("Update=true", "Update=false")
            opt_ini.write_text(txt, encoding="ascii")
        fxml_fwd = str(flash_xml).replace("\\", "/")
        dadir_fwd = str(da_dir).replace("\\", "/")
        (sp_dir / "history.ini").write_text(f"[RecentOpenFile]\r\nflashxmlHistory={fxml_fwd}\r\nlastFlashXMLDir={dadir_fwd}\r\n", encoding="ascii")
        print(f"  [OK] SPFlashToolV6.exe  (V6.2124.00.000 已解压至 {sp_dir})")

    print("\n====================================================================")
    print(f" [完成] SP Flash Tool V6.2124 线刷包已就绪: {flash_xml}")
    print(f"  1. 首次刷机先运行 {out_dir / 'SPFlashTool' / 'Driver.exe'} 安装驱动，再打开 SPFlashToolV6.exe (V6.2124.00.000)")
    print("     * [Win11 提示] Win11 下必须关闭 “Windows安全中心 > 设备安全 > 核心隔离详细信息 > 内存完整性”，不然无法加载驱动！")
    print("  2. 确认 Download-XML 已加载 flash.xml，默认选【Download Only】-> 点击 Download")
    print("     * 若曾刷 39Wrt(44分区) 提示 GPT layout change，下拉框改选【Firmware Upgrade】再点 Download 即可(保留串号，严禁点 Format 页签！)")
    print("  3. 同时拔掉 12V 电源与背面 USB-A 线等 5 秒 -> 插背面 USB-A 双公头线 ->")
    print("     顶住底部 RESET 小孔插 12V 电源 3 秒松开 -> 绿勾完成后拔 USB 线重插电开机！")
    print("====================================================================")
    if os.name == "nt" and not args.no_open:
        subprocess.Popen(["explorer.exe", f"/select,{flash_xml}"])


if __name__ == "__main__":
    main()
