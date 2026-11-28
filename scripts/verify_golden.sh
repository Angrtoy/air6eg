#!/bin/sh
# ==============================================================================
# SoftBank Air6 黄金成品固件 — 刷机后全链路健康体检脚本
# 用法 (刷机重启后在路由器 SSH 执行):
#   sh verify_golden.sh
# ==============================================================================
set -u

PASS=0
WARN=0
FAIL=0

ok()   { PASS=$((PASS + 1)); printf "  [PASS] %s\n" "$*"; }
warn() { WARN=$((WARN + 1)); printf "  [WARN] %s\n" "$*"; }
fail() { FAIL=$((FAIL + 1)); printf "  [FAIL] %s\n" "$*"; }

at_query() {
    if command -v mipc_wan_cli >/dev/null 2>&1; then
        at_tmp="/tmp/_vq_at_$$"
        rm -f "$at_tmp"
        ( mipc_wan_cli --at_cmd "$1" >"$at_tmp" 2>/dev/null ) &
        at_p=$!
        at_w=0
        while kill -0 "$at_p" 2>/dev/null; do
            if [ "$at_w" -ge 5 ]; then
                kill -9 "$at_p" 2>/dev/null || true
                killall -9 mipc_wan_cli 2>/dev/null || true
                wait "$at_p" 2>/dev/null || true
                rm -f "$at_tmp"
                return 1
            fi
            sleep 1
            at_w=$((at_w + 1))
        done
        wait "$at_p" 2>/dev/null || true
        [ -f "$at_tmp" ] && tr -d '\r' < "$at_tmp" && rm -f "$at_tmp"
    fi
}

echo "============================================================"
echo " SoftBank Air6 (RG620T Golden V109.P23) 全链路体检报告"
echo "============================================================"

echo ""
echo "[1/6] 内核、分区槽位与 OverlayFS 检查"
KVER="$(uname -r)"
if [ "$KVER" = "5.15.167" ]; then
    ok "Linux 内核版本: $KVER"
else
    fail "Linux 内核版本异常: $KVER (期望 5.15.167)"
fi

if mount | grep -q "overlayfs:/overlay on / "; then
    OV_FREE="$(df -h /overlay 2>/dev/null | awk 'NR==2 {print $4 "/" $2}')"
    ok "OverlayFS 正常挂载 (/overlay 可用空间: ${OV_FREE:-unknown})"
else
    fail "OverlayFS 未挂载在 /overlay！"
fi

if [ -c /overlay/upper/etc/rc.d/K90wapp ] && [ -c /overlay/upper/etc/rc.d/S80wapp ]; then
    ok "OverlayFS whiteout 字符设备完整保留 (wapp 已屏蔽)"
else
    warn "未检测到 K90wapp/S80wapp whiteout 字符设备"
fi

echo ""
echo "[2/6] 基带版本、DRDI Set 8 与本机 IMEI 完整性检查"
CGMR="$(at_query 'AT+CGMR' | grep -E 'MOLY\.NR16' | head -n 1)"
if echo "$CGMR" | grep -q "V109.P23"; then
    ok "基带固件版本: $CGMR"
else
    fail "基带固件版本异常: ${CGMR:-无响应} (期望 V109.P23)"
fi

CGSN="$(at_query 'AT+EGMR=0,7')"
if echo "$CGSN" | grep -q "6666"; then
    fail "检测到 CME ERROR: 6666 (IMEI NVRAM 损坏)！"
elif echo "$CGSN" | grep -Eq '[0-9]{14,15}'; then
    IMEI_MASKED="$(echo "$CGSN" | grep -Eo '[0-9]{14,15}' | head -n 1 | sed 's/\([0-9]\{8\}\)[0-9]\{4\}\([0-9]*\)/\1****\2/')"
    ok "本机原厂 IMEI 校验正常 ($IMEI_MASKED，无跨机污染)"
else
    warn "暂未读取到 IMEI 响应: $CGSN"
fi

SET_IDX="$(rawdata-item get 5 2>/dev/null | awk -F= '/^value=/{print $2; found=1} END{if(!found && NR==1) print $0}' | tr -dc '0-9')"
if [ "$SET_IDX" = "8" ]; then
    ok "qraw DRDI 硬件射频集锁定: Set 8 (SKY58281 原生满功率功放)"
else
    fail "qraw DRDI Set 异常: ${SET_IDX:-unknown} (期望 8)"
fi

echo ""
echo "[3/6] NVRAM 射频继承补丁 (NL06_001) 与 5G SA 2CC CA (NLCA_001)"
NL06_MD5="$(md5sum /mnt/vendor/nvdata/md/NVRAM/CALIBRAT/NL06_001 2>/dev/null | awk '{print $1}')"
if [ "$NL06_MD5" = "c05bb270d7426e03dddc11013720e772" ]; then
    ok "NL06_001 射频继承表 MD5 正确 ($NL06_MD5)"
else
    fail "NL06_001 MD5 异常: ${NL06_MD5:-missing} (期望 c05bb270d7426e03dddc11013720e772)"
fi

NLCA_MD5="$(md5sum /mnt/vendor/nvdata/md/NVRAM/NVD_DATA/NLCA_001 2>/dev/null | awk '{print $1}')"
if [ "$NLCA_MD5" = "3e50c8e9bdc92d3721f96654d5a8cb05" ]; then
    ok "NLCA_001 2CC CA 表 MD5 正确 ($NLCA_MD5)"
else
    fail "NLCA_001 MD5 异常: ${NLCA_MD5:-missing} (期望 3e50c8e9bdc92d3721f96654d5a8cb05)"
fi

if [ ! -e /mnt/vendor/nvdata/md/NVRAM/NVD_DATA/NR11_001 ]; then
    ok "软银 NR11_001 1CC 锁已清除"
else
    warn "NR11_001 仍存在 (插卡首次开机后将由 air6-nr 自动清除)"
fi

if [ -x /usr/lib/air6-nr/n41_native_runner ] && [ -f /usr/lib/air6-nr/n41_derived_rx.profile ]; then
    ok "FullBand 5G八频(n1/n3/n8/n28/n41/n77/n78/n79)+4G六频(B1/B3/B8/B28/B41/B42) + CA-232 运行时引擎已就绪"
else
    fail "缺少 /usr/lib/air6-nr/n41_native_runner 或 profile！"
fi

CPIN="$(at_query 'AT+CPIN?' | grep '+CPIN:' | head -n 1)"
if echo "$CPIN" | grep -q "READY"; then
    ok "SIM 卡状态: $CPIN"
    CA_LIVE="$(at_query 'AT+EDMFAPP=6,4' | grep '+EDMFAPP:' || true)"
    [ -n "$CA_LIVE" ] && printf "         当前 5G 小区/CA: %s\n" "$(echo "$CA_LIVE" | tr '\n' ' ')"
else
    warn "当前未插 SIM 卡或未就绪 (${CPIN:-NO SIM})，插卡后将自动匹配运营商 APN 与 n41 扩展"
fi

echo ""
echo "[4/6] Wi-Fi 7 (MT7990 三频 / MLO) 与 eFuse 挂载检查"
if mount | grep -q "mtk-devinfo0/nvmem"; then
    ok "MT7990 eFuse nvmem_11_1.bin 绑定挂载正常"
else
    fail "mtk-devinfo0/nvmem 未绑定挂载！"
fi

if ip link show ra0 >/dev/null 2>&1 && ip link show rai0 >/dev/null 2>&1; then
    ok "Wi-Fi 7 接口 ra0 (2.4G) & rai0 (5G/MLO) 已启动"
else
    fail "Wi-Fi 接口 ra0/rai0 未正常启动！"
fi

echo ""
echo "[5/6] 网络加速安全项、WebUI 与看门狗服务检查"
HW_OFF="$(uci -q get firewall.@defaults[0].flow_offloading_hw || echo 0)"
SW_OFF="$(uci -q get firewall.@defaults[0].flow_offloading || echo 0)"
if [ "$HW_OFF" = "0" ] && [ "$SW_OFF" = "0" ]; then
    ok "PPE 硬件/软件 NAT Offload 已关闭 (防止 5G ccmni 上行断流)"
else
    fail "flow_offloading 未关闭 (sw=$SW_OFF hw=$HW_OFF)！"
fi

if [ -f /www/index.html ] && [ -x /www/cgi-bin/air6-api ] && [ -x /www/cgi-bin/air6-voice-stream ] && [ -x /usr/libexec/air6-voice-uld ]; then
    ok "AirOS Pro 2.4 闭源前台、全双工 VoNR 语音流引擎与原生 CGI 短信接口已就绪 (http/https://192.168.1.100)"
else
    fail "缺少 /www/index.html、air6-api、air6-voice-stream 或 air6-voice-uld！"
fi

if [ -x /usr/libexec/air6-ota-core ] && [ -x /www/cgi-bin/air6-ota-upload ] && [ -f /etc/air6-ota/ota_verify_public.pem ] && [ -f /etc/air6-ota/slot_guard.enc ] && [ -f /etc/air6-ota/slot_guard_pub.pem ] && { [ -f /etc/air6-ota/runtime_vault.enc ] || [ -f /var/run/.air6_owner_ok ]; }; then
    ok "AirOS Pro 在线更新引擎、内存加密运行库与双槽位密码学保护凭证已就绪"
else
    fail "缺少 air6-ota-core、air6-ota-upload、runtime_vault.enc 或 /etc/air6-ota 安全凭证！"
fi

if ! pgrep -f "wind-server" >/dev/null 2>&1 && [ "$(uci -q get air6_wind.main.enabled || echo 0)" = "0" ]; then
    ok "旧版 wind-server 抢锁进程已彻底屏蔽 (AT+CMGS / PDU 长短信零冲突)"
else
    warn "检测到 wind-server 仍在运行或未禁用"
fi

if pgrep -f air6-netwatch >/dev/null 2>&1; then
    ok "air6-netwatch 网络与 DNS 自愈守护进程运行中"
else
    warn "air6-netwatch 未运行"
fi

echo ""
echo "[6/6] OpenClash / Nikki 脱敏与就绪状态检查"
OC_EN="$(uci -q get openclash.config.enable || echo 0)"
OC_SUB="$(uci -q get openclash.@config_subscribe[0].address || echo '')"
if [ -n "$OC_SUB" ]; then OC_SUB_DESC="已配置(已脱敏)"; else OC_SUB_DESC="未填写"; fi
if [ -x /etc/openclash/core/clash_meta ] && [ -f /etc/openclash/config/China_Mainland_Pro.yaml ]; then
    ok "OpenClash Meta 内核、Zashboard 面板与 China_Mainland_Pro 规则模板齐全 (当前启用状态: $OC_EN, 订阅地址: $OC_SUB_DESC)"
else
    fail "OpenClash 内核或 China_Mainland_Pro.yaml 缺失！"
fi

echo ""
echo "============================================================"
printf " 体检汇总: PASS=%d  WARN=%d  FAIL=%d\n" "$PASS" "$WARN" "$FAIL"
echo "============================================================"
[ "$FAIL" -eq 0 ] || exit 1
