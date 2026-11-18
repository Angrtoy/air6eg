#!/usr/bin/env python3
# ==============================================================================
# AirOS Pro — 客户加密诊断包 (.air6diag) 作者本机一键解密工具
#
# 用法:
#   1) 解密客户发来的 .air6diag 文件 (自动在同目录生成 .decrypted.txt 并输出):
#      python3 scripts/decrypt_diag.py ~/Downloads/air6-diag-xxxx.air6diag
#
#   2) 若客户在微信直接复制发送了诊断密文，复制后在终端直接运行:
#      pbpaste | python3 scripts/decrypt_diag.py -
# ==============================================================================

import argparse
import base64
import gzip
import hashlib
import os
import re
import subprocess
import sys
import tempfile


def decrypt_air6diag(text: str, priv_pem: str) -> str:
    if "AIROS-DIAG-V1" not in text:
        raise ValueError("未识别的诊断包格式（缺少 AIROS-DIAG-V1 头部）")

    epk_m = re.search(r"^EPK:([A-Za-z0-9+/=]+)\s*$", text, re.M)
    sha_m = re.search(r"^SHA256:([0-9a-fA-F]{64})\s*$", text, re.M)
    body_m = re.search(
        r"---BEGIN AIROS ENCRYPTED DIAGNOSTICS---\s*(.*?)\s*---END AIROS ENCRYPTED DIAGNOSTICS---",
        text,
        re.S,
    )
    if not epk_m or not sha_m or not body_m:
        raise ValueError("诊断包内容不完整（可能复制截断或文件损坏）")

    epk_der = base64.b64decode(epk_m.group(1))
    expect_sha = sha_m.group(1).lower()
    b64_clean = re.sub(r"\s+", "", body_m.group(1))
    cipher_bytes = base64.b64decode(b64_clean)

    actual_sha = hashlib.sha256(cipher_bytes).hexdigest().lower()
    if actual_sha != expect_sha:
        raise ValueError(f"密文完整性校验失败: 期望 {expect_sha}, 实际 {actual_sha}")

    with tempfile.TemporaryDirectory() as td:
        epk_p = os.path.join(td, "epk.der")
        sh_p = os.path.join(td, "shared.bin")
        key_p = os.path.join(td, "aes.key")
        enc_p = os.path.join(td, "cipher.bin")
        gz_p = os.path.join(td, "plain.gz")

        with open(epk_p, "wb") as f:
            f.write(epk_der)
        with open(enc_p, "wb") as f:
            f.write(cipher_bytes)

        subprocess.run(
            [
                "openssl", "pkeyutl", "-derive",
                "-inkey", priv_pem,
                "-peerkey", epk_p,
                "-peerform", "DER",
                "-out", sh_p,
            ],
            check=True,
        )
        with open(sh_p, "rb") as f:
            shared = f.read()

        aes_pass = hashlib.sha256(b"AIROS_DIAG_ECDH_V1:" + shared).hexdigest().lower()
        with open(key_p, "w", encoding="utf-8") as f:
            f.write(aes_pass + "\n")
        os.chmod(key_p, 0o600)

        subprocess.run(
            [
                "openssl", "enc", "-d", "-aes-256-cbc",
                "-pbkdf2", "-iter", "50000", "-md", "sha256",
                "-pass", f"file:{key_p}",
                "-in", enc_p, "-out", gz_p,
            ],
            check=True,
        )
        with open(gz_p, "rb") as f:
            gz_bytes = f.read()

    return gzip.decompress(gz_bytes).decode("utf-8", errors="replace")


def main() -> None:
    default_priv = os.path.expanduser("~/.config/air6-ota/ota_signing_private.pem")
    parser = argparse.ArgumentParser(description="Decrypt AirOS Pro .air6diag customer diagnostic bundle")
    parser.add_argument("input", help="Path to .air6diag file, or '-' to read from stdin")
    parser.add_argument("-o", "--output", default=None, help="Output plaintext report path")
    parser.add_argument("--priv-key", default=default_priv, help="Author ECDSA/ECDH P-256 private key PEM")
    args = parser.parse_args()

    if not os.path.isfile(args.priv_key):
        sys.exit(f"[FATAL] 找不到作者私钥: {args.priv_key}")

    if args.input == "-":
        raw_text = sys.stdin.read()
    else:
        if not os.path.isfile(args.input):
            sys.exit(f"[FATAL] 找不到诊断文件: {args.input}")
        with open(args.input, "r", encoding="utf-8", errors="replace") as f:
            raw_text = f.read()

    report = decrypt_air6diag(raw_text, args.priv_key)

    out_path = args.output
    if not out_path and args.input != "-":
        base, _ = os.path.splitext(args.input)
        out_path = f"{base}.decrypted.txt"

    if out_path:
        with open(out_path, "w", encoding="utf-8") as f:
            f.write(report)
        print(f"[OK] 解密成功，完整诊断报告已保存至: {out_path}\n", file=sys.stderr)

    sys.stdout.write(report)


if __name__ == "__main__":
    main()
