#!/bin/sh
# Air6 universal data, DNS, SIM hot-swap & modem self-healing watchdog:
#  1. sim_guard: detects post-boot SIM insertion, hot-swapped carrier SIMs (CMCC/CU/CT/CBN/Global),
#     and SoftBank SIMLock (PH-NET PIN), automatically provisioning EDSBP + APN + n41 + WAN dial-up.
#  2. dns_guard: restores carrier DNS if a stopped proxy (OpenClash) left dead 127.0.0.1#port upstreams.
#  3. online guard: heals stale EMMCHLCK / missing IA APN within ~60s and only re-dials WAN when unreachable.
#  4. modem_guard: re-applies n41/CA RAM tables if the modem ever self-resets.

log() { logger -t air6-netwatch "$*"; }

clear_sms_prompt() {
    lua -e 'local n=require("nixio");local s=n.socket("inet","stream");if s then s:setopt("socket","rcvtimeo",1);if s:connect("127.0.0.1",17171) then s:send("\27\r\nAT\r\n");s:recv(256) end;s:close() end' >/dev/null 2>&1 || true
}

atn=0
at() {
    local out t p txt
    atn=$((atn + 1))
    out=/tmp/air6-nw.$$.$atn
    t=${2:-10}
    mipc_wan_cli --at_cmd "$1" >"$out" 2>/dev/null &
    p=$!
    while [ "$t" -gt 0 ] && kill -0 "$p" 2>/dev/null; do sleep 1; t=$((t - 1)); done
    kill -0 "$p" 2>/dev/null && kill "$p" 2>/dev/null
    txt=$(tr -d '\r' <"$out" 2>/dev/null || true)
    rm -f "$out"
    if printf '%s\n' "$txt" | grep -q '^> *$'; then
        clear_sms_prompt
        mipc_wan_cli --at_cmd "$1" >"$out" 2>/dev/null &
        p=$!; t=${2:-10}
        while [ "$t" -gt 0 ] && kill -0 "$p" 2>/dev/null; do sleep 1; t=$((t - 1)); done
        kill -0 "$p" 2>/dev/null && kill "$p" 2>/dev/null
        txt=$(tr -d '\r' <"$out" 2>/dev/null || true)
        rm -f "$out"
    fi
    printf '%s\n' "$txt"
}

get_wan_status_json() {
    ubus call network.interface.wan status 2>/dev/null || true
}

get_wan_l3_dev() {
    local js dev
    js=$(get_wan_status_json)
    dev=$(printf '%s\n' "$js" | sed -n 's/.*"l3_device"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1)
    [ -n "$dev" ] || dev=$(printf '%s\n' "$js" | sed -n 's/.*"device"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1)
    if [ -z "$dev" ]; then
        dev=$(ip -4 -o addr show 2>/dev/null | awk '$2 ~ /^ccmni[1-9]/ {print $2; exit}')
    fi
    printf '%s' "$dev"
}

get_wan_cid() {
    local js cid
    js=$(get_wan_status_json)
    cid=$(printf '%s\n' "$js" | sed -n 's/.*"cid"[[:space:]]*:[[:space:]]*"\([0-9][0-9]*\)".*/\1/p' | head -n 1)
    printf '%s' "$cid"
}

online() {
    local wan_if has_v4 h
    wan_if=$(get_wan_l3_dev)
    [ -n "$wan_if" ] || return 1
    has_v4=$(ip -4 -o addr show dev "$wan_if" 2>/dev/null | head -n 1)
    if [ -n "$has_v4" ]; then
        for h in 223.5.5.5 119.29.29.29 114.114.114.114 1.1.1.1; do
            ping -I "$wan_if" -c 1 -W 3 "$h" >/dev/null 2>&1 && return 0
        done
        return 1
    fi
    # Pure IPv6 / 464XLAT fallback: probe cellular IPv6 directly first, then default route
    for h in 2400:3200::1 2402:4e00:: 2606:4700:4700::1111; do
        ping -6 -I "$wan_if" -c 1 -W 3 "$h" >/dev/null 2>&1 && return 0
    done
    for h in 223.5.5.5 119.29.29.29; do
        ping -c 1 -W 3 "$h" >/dev/null 2>&1 && return 0
    done
    return 1
}

ccmni_stat_sum() {
    local field="$1" sum=0 v f
    for f in /sys/class/net/ccmni*/statistics/"$field"; do
        [ -r "$f" ] || continue
        read -r v < "$f" 2>/dev/null || v=0
        sum=$((sum + ${v:-0}))
    done
    echo "$sum"
}

flush_ppe_flows() {
    if [ -e /proc/hnat/hnat_entry ]; then
        echo '1 0' > /proc/hnat/hnat_entry 2>/dev/null || true
    fi
}

deact_wan_pdn() {
    local wcid dc apn
    wcid=$(get_wan_cid)
    ifdown wan >/dev/null 2>&1 || true
    if [ -n "$wcid" ]; then
        ql_datacall --data_call_deact "$wcid" >/dev/null 2>&1 || true
    else
        for wcid in 2 3 4 1; do
            dc=$(mipc_wan_cli --data_call_get "$wcid" 2>/dev/null || true)
            printf '%s' "$dc" | grep -q '"iface"[[:space:]]*:[[:space:]]*"ccmni' || continue
            apn=$(printf '%s' "$dc" | sed -n 's/.*"APN"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | tr 'A-Z' 'a-z')
            case "$apn" in
                ims|sos|hos|xcap) continue ;;
            esac
            ql_datacall --data_call_deact "$wcid" >/dev/null 2>&1 || true
        done
    fi
}

clean_redial_wan() {
    local force_radio="${1:-0}"
    flush_ppe_flows
    deact_wan_pdn
    sleep 2
    if [ "$force_radio" = "1" ]; then
        at "AT+CFUN=0" 8 >/dev/null
        sleep 2
        at "AT+CFUN=1" 10 >/dev/null
        sleep 5
    fi
    ifup wan >/dev/null 2>&1 || true
}

heal_detached_modem() {
    local wan_apn cgd
    flush_ppe_flows
    deact_wan_pdn
    at "AT+EMMCHLCK=0" 5 >/dev/null
    wan_apn=$(uci -q get network.wan.apn || true)
    if [ -n "$wan_apn" ]; then
        cgd=$(at "AT+CGDCONT?" 5)
        if ! printf '%s\n' "$cgd" | grep -qi "\"$wan_apn\""; then
            mipc_wan_cli --apn_ia_set "$wan_apn" >/dev/null 2>&1 || true
        fi
    fi
    at "AT+CFUN=0" 8 >/dev/null
    sleep 2
    at "AT+CFUN=1" 10 >/dev/null
    sleep 6
    at "AT+COPS=0" 10 >/dev/null
    sleep 3
    ifup wan >/dev/null 2>&1 || true
}

reset_dpmaif_modem() {
    local i b now
    log "ccmni downlink RX stalled (DPMAIF/MEDHW ring wedged) -> resetting MD1 via AT+CFUN=1,1"
    flush_ppe_flows
    deact_wan_pdn
    at "AT+CFUN=1,1" 8 >/dev/null || true
    i=0
    while [ "$i" -lt 25 ]; do
        sleep 1
        i=$((i + 1))
        b=$(cat /sys/kernel/ccci/boot 2>/dev/null || true)
        [ "$i" -ge 6 ] && printf '%s' "$b" | grep -q "md1:4" && break
    done
    sleep 3
    rmdir /tmp/air6-nr-attempted 2>/dev/null || true
    now=$(cut -d. -f1 /proc/uptime)
    AIR6_RUN_SUFFIX="-dpmaif$now" /bin/sh /usr/lib/air6-nr/start.sh >/dev/null 2>&1 || true
}

# 1. DNS & DHCP liveness guard: ensure dnsmasq stays running on :53/:67 (heals ql_lan_config SIGTERM race)
#    and recover carrier DNS if OpenClash is stopped/crashed with stale 127.0.0.1#port
dns_dead=0
dns_guard() {
    local s port bad="" need_dhcp=1 dns_ok=1
    [ "$(uci -q get dhcp.lan.ignore 2>/dev/null)" = "1" ] && need_dhcp=0
    if ! pidof dnsmasq >/dev/null 2>&1 || ! netstat -lnu 2>/dev/null | grep -Eq ':53[[:space:]]'; then
        dns_ok=0
    elif [ "$need_dhcp" -eq 1 ] && ! netstat -lnu 2>/dev/null | grep -Eq ':67[[:space:]]'; then
        dns_ok=0
    fi
    if [ "$dns_ok" -eq 0 ]; then
        rm -f /var/etc/dnsmasq.conf.cfg*.* 2>/dev/null || true
        /etc/init.d/dnsmasq start >/dev/null 2>&1 || /etc/init.d/dnsmasq restart >/dev/null 2>&1 || true
        log "DNS/DHCP guard: dnsmasq was stopped -> restarted automatically"
    fi
    if [ "$(uci -q get dhcp.@dnsmasq[0].strictorder 2>/dev/null)" = "1" ]; then
        uci -q set dhcp.@dnsmasq[0].strictorder='0'
        uci -q set dhcp.@dnsmasq[0].allservers='1'
        uci -q set dhcp.@dnsmasq[0].localuse='1'
        uci -q commit dhcp
        /etc/init.d/dnsmasq reload >/dev/null 2>&1 || true
    fi
    if [ "$(uci -q get openclash.config.enable)" = "1" ] && pidof clash >/dev/null 2>&1; then
        dns_dead=0
        return
    fi
    for s in $(uci -q get dhcp.@dnsmasq[0].server); do
        case "$s" in
            127.0.0.1#*)
                port=${s#127.0.0.1#}
                netstat -lnu 2>/dev/null | grep -Eq ":$port[[:space:]]" || bad="$s" ;;
        esac
    done
    if [ -z "$bad" ]; then dns_dead=0; return; fi
    dns_dead=$((dns_dead + 1))
    [ "$dns_dead" -lt 3 ] && return
    for s in $bad; do
        uci -q del_list dhcp.@dnsmasq[0].server="$s"
    done
    uci -q delete dhcp.@dnsmasq[0].noresolv
    uci commit dhcp
    /etc/init.d/dnsmasq restart
    log "DNS guard: removed dead proxy DNS ($bad), restored carrier DNS"
    dns_dead=0
}

# 2. SIM hot-swap & delayed insertion guard: zero-reboot multi-carrier plug-and-play
last_seen_sim_state=""
sim_tick=0
esim_checked=0
sim_guard() {
    local sim_st cpin imsi last_imsi boot_id now
    if [ "$esim_checked" = "0" ]; then
        qslot=$(at "AT+QUIMSLOT?" 5)
        if printf '%s\n' "$qslot" | grep -q '+QUIMSLOT: *1'; then
            esim_checked=1
        elif printf '%s\n' "$qslot" | grep -q '+QUIMSLOT: *2'; then
            if at "AT+QUIMSLOT=1" 10 | grep -q "OK"; then
                log "SIM guard: Switched from onboard eSIM (Slot 2) to physical SIM1"
                esim_checked=1
                rm -f /tmp/air6_modem_cache.json
                sleep 3
            fi
        fi
    fi
    sim_st=$(mipc_wan_cli --show_sim_status 2>/dev/null || true)
    boot_id=$(cat /proc/sys/kernel/random/boot_id 2>/dev/null || true)

    # Fast path via binary MIPC IPC (0 AT channel load when SIM is absent)
    if printf '%s' "$sim_st" | grep -q "NOT_INSERT"; then
        rm -f /var/run/.air6_sim_pin
        last_seen_sim_state="NOT_READY"
        return 1
    fi

    # Steady-state fast path: if already provisioned READY, only verify IMSI every 4 ticks (~2m)
    sim_tick=$((sim_tick + 1))
    if printf '%s' "$sim_st" | grep -q "COMPLETE_READY" \
       && [ "$last_seen_sim_state" = "READY" ] \
       && [ -n "$boot_id" ] && [ -f "/data/air6-nr/$boot_id/completed" ] \
       && [ $((sim_tick % 4)) -ne 0 ]; then
        return 0
    fi

    cpin=$(at "AT+CPIN?" 5)
    if printf '%s\n' "$cpin" | grep -qE "PH-NET PIN|PH-SP PIN"; then
        log "SIM guard: SoftBank SIMLock detected on inserted SIM -> unlocking automatically"
        rmdir /tmp/air6-nr-attempted 2>/dev/null || true
        now=$(cut -d. -f1 /proc/uptime)
        AIR6_RUN_SUFFIX="-unlock$now" /bin/sh /usr/lib/air6-nr/start.sh
        fails=0
        return 0
    fi
    if printf '%s\n' "$cpin" | grep -q "SIM PIN" && [ -f /var/run/.air6_sim_pin ]; then
        log "SIM guard: SIM PIN re-locked with active session PIN -> restoring automatically"
        rmdir /tmp/air6-nr-attempted 2>/dev/null || true
        now=$(cut -d. -f1 /proc/uptime)
        AIR6_RUN_SUFFIX="-pinrestore$now" /bin/sh /usr/lib/air6-nr/start.sh
        fails=0
        return 0
    fi
    if ! printf '%s\n' "$cpin" | grep -q "READY"; then
        last_seen_sim_state="NOT_READY"
        return 1
    fi
    imsi=$(at "AT+CIMI" 5 | grep -E '^[0-9]{14,15}$' | head -n 1)
    [ -n "$imsi" ] || return 1
    last_imsi=$(cat /data/air6-nr/last_imsi 2>/dev/null || true)
    if [ "$imsi" != "$last_imsi" ] || [ ! -f "/data/air6-nr/$boot_id/completed" ] || [ "$last_seen_sim_state" = "NOT_READY" ]; then
        last_seen_sim_state="READY"
        log "SIM guard: active SIM ready/changed (${last_imsi:-none} -> $imsi) -> provisioning carrier APN & SBP"
        rmdir /tmp/air6-nr-attempted 2>/dev/null || true
        now=$(cut -d. -f1 /proc/uptime)
        AIR6_RUN_SUFFIX="-sim$now" /bin/sh /usr/lib/air6-nr/start.sh
        fails=0
        return 0
    fi
    last_seen_sim_state="READY"
    return 0
}

# 3. Modem self-reset recovery: re-apply n41/CA RAM tables if modem ever crashed & rebooted
tick=0; vfail=0; reapplied=0; last_reapply=0
modem_guard() {
    local cur now n41_bin
    cur=$(readlink /data/air6-nr/current 2>/dev/null) || return
    [ -f "${cur%/native}/completed" ] || return
    n41_bin=/var/run/.air6_vlt/n41_native_runner
    [ -x "$n41_bin" ] || n41_bin=/usr/lib/air6-nr/n41_native_runner
    if "$n41_bin" verify-normal /data/air6-nr/current >/dev/null 2>&1; then
        vfail=0; return
    fi
    vfail=$((vfail + 1))
    now=$(cut -d. -f1 /proc/uptime)
    if [ "$vfail" -ge 2 ] && [ "$reapplied" -lt 3 ] && [ $((now - last_reapply)) -ge 1800 ]; then
        log "modem RAM tables lost (modem self-reset) -> re-running provisioning flow"
        vfail=0; reapplied=$((reapplied + 1)); last_reapply=$now
        rmdir /tmp/air6-nr-attempted 2>/dev/null || true
        AIR6_RUN_SUFFIX="-r$now" /bin/sh /usr/lib/air6-nr/start.sh
    fi
}

# 4. Open runtime service mode (all debug & SSH channels enabled)
seal_guard() {
    return 0
}

seal_guard
[ -x /etc/init.d/switch_init ] && /etc/init.d/switch_init start >/dev/null 2>&1 || true

record_boot_snapshot() {
    local hist="/data/air6_boot_history.log" tmp="/data/.air6_boot_hist.tmp" bid r
    bid=$(cat /proc/sys/kernel/random/boot_id 2>/dev/null || echo "unknown")
    if [ -f "$hist" ] && grep -q "boot_id=$bid" "$hist" 2>/dev/null; then
        return 0
    fi
    {
        echo "==================== BOOT SNAPSHOT ($(date '+%Y-%m-%d %H:%M:%S' 2>/dev/null)) boot_id=$bid ===================="
        printf "uptime: %s | slot_b_fails: %s | cold_reprobe: %s\n" \
            "$(cat /proc/uptime 2>/dev/null)" \
            "$(cat /data/slot_b_fail_count 2>/dev/null || echo 0)" \
            "$(cat /data/.cold_eth_reprobe 2>/dev/null || echo 0)"
        printf "cmdline: %s\n" "$(cat /proc/cmdline 2>/dev/null)"
        printf "version: %s\n" "$(tr -d '\n' </etc/air6-version.json 2>/dev/null)"
        printf "sgmii_phy_id: %s\n" "$(tr '\n' ' ' </proc/mtketh/sgmii_phy_id 2>/dev/null)"
        printf "phy_info: %s\n" "$(tr '\n\t' '  ' </proc/mtketh/phy_info 2>/dev/null)"
        printf "br-lan ports: %s\n" "$(ls /sys/class/net/br-lan/brif 2>/dev/null | tr '\n' ' ')"
        if swconfig list 2>/dev/null | grep -q switch0; then
            printf "switch0 vlan0=[%s] vlan1=[%s] p0=[%s] p1=[%s] p2=[%s] p3=[%s] p4=[%s] p5=[%s] p6=[%s]\n" \
                "$(swconfig dev switch0 vlan 0 get ports 2>/dev/null | tr -d '\r\n')" \
                "$(swconfig dev switch0 vlan 1 get ports 2>/dev/null | tr -d '\r\n')" \
                "$(swconfig dev switch0 port 0 get link 2>/dev/null | tr -d '\r\n')" \
                "$(swconfig dev switch0 port 1 get link 2>/dev/null | tr -d '\r\n')" \
                "$(swconfig dev switch0 port 2 get link 2>/dev/null | tr -d '\r\n')" \
                "$(swconfig dev switch0 port 3 get link 2>/dev/null | tr -d '\r\n')" \
                "$(swconfig dev switch0 port 4 get link 2>/dev/null | tr -d '\r\n')" \
                "$(swconfig dev switch0 port 5 get link 2>/dev/null | tr -d '\r\n')" \
                "$(swconfig dev switch0 port 6 get link 2>/dev/null | tr -d '\r\n')"
            printf "mt7531 regs:"
            for r in 0x2014 0x2114 0x2214 0x2314 0x2414 0x2514 0x2614 0x30e0 0x3500 0x3600 0x5000 0x5020 0x6000 0x6020 0x7008 0x7500 0x78bc; do
                printf " %s=%s" "$r" "$(switch reg r "$r" 2>/dev/null | sed -n 's/.*value=//p' | tr -d ' \r\n')"
            done
            printf " afe104=%s phy1_bmcr=%s phy2_bmcr=%s\n" \
                "$(switch phy cl45 r 0 0x1f 0x104 2>/dev/null | sed -n 's/.*value=//p' | tr -d ' \r\n')" \
                "$(switch phy cl22 r 1 0x0 2>/dev/null | sed -n 's/.*value=//p' | tr -d ' \r\n')" \
                "$(switch phy cl22 r 2 0x0 2>/dev/null | sed -n 's/.*value=//p' | tr -d ' \r\n')"
        fi
        printf "ip4: %s\n" "$(ip -4 -o addr show 2>/dev/null | awk '{printf "%s=%s ", $2, $4}')"
        printf "modem: sim=[%s] reg=[%s] rat=[%s] roam_cfg=[%s]\n" \
            "$(mipc_wan_cli --show_sim_status 2>/dev/null | tr -d '\r\n')" \
            "$(mipc_wan_cli --show_register_status 2>/dev/null | tr -d '\r\n')" \
            "$(mipc_wan_cli --nw_show_register_rat 2>/dev/null | tr -d '\r\n')" \
            "$(uci -q get network.wan.dataroaming 2>/dev/null || echo 1)"
    } >> "$hist" 2>/dev/null || true
    if [ -f "$hist" ]; then
        tr -d '\000' < "$hist" | tail -n 320 > "$tmp" 2>/dev/null && mv -f "$tmp" "$hist" 2>/dev/null || rm -f "$tmp"
    fi
}
# 5. Wi-Fi 7 & iPhone MLO self-healing guard: enforce MT7990 anti-stall options (VoW/EMLSR/T2LM/coex)
#    and prevent single-band apmld1 TX drops
wireless_mld_guard() {
    local wif dev ht en_cnt=0 en_list="" cur_ifaces changed=0
    for dev in MT7990_1_1 MT7990_1_2 MT7990_1_3; do
        [ -n "$(uci -q get wireless.$dev 2>/dev/null)" ] || continue
        if [ "$(uci -q get wireless.$dev.vow_airtime_fairness_en 2>/dev/null)" = "1" ]; then
            uci -q set wireless.$dev.vow_airtime_fairness_en='0'
            changed=1
        fi
        if [ "$dev" != "MT7990_1_3" ]; then
            if [ "$(uci -q get wireless.$dev.ht_coex 2>/dev/null)" = "1" ]; then
                uci -q set wireless.$dev.ht_coex='0'
                uci -q set wireless.$dev.disable_coex='1'
                changed=1
            fi
        fi
    done
    for wif in ra0 rai0 rax0; do
        [ -n "$(uci -q get wireless.$wif 2>/dev/null)" ] || continue
        if [ "$(uci -q get wireless.$wif.eml_mode 2>/dev/null)" = "emlsr" ]; then
            uci -q set wireless.$wif.eml_mode='disable'
            changed=1
        fi
        if [ "$(uci -q get wireless.$wif.eht_t2lmnegosupport 2>/dev/null)" = "1" ]; then
            uci -q set wireless.$wif.eht_t2lmnegosupport='0'
            changed=1
        fi
        if [ "$(uci -q get wireless.$wif.rekey_meth 2>/dev/null)" != "DISABLE" ]; then
            uci -q set wireless.$wif.rekey_interval='0'
            uci -q set wireless.$wif.rekey_meth='DISABLE'
            changed=1
        fi
        if [ "$(uci -q get wireless.$wif.disabled 2>/dev/null)" != "1" ]; then
            en_cnt=$((en_cnt + 1))
            en_list="${en_list:+$en_list }$wif"
            if [ -d "/sys/class/net/$wif" ] && [ -d /sys/class/net/br-lan ] && [ ! -d "/sys/class/net/br-lan/brif/$wif" ]; then
                brctl addif br-lan "$wif" >/dev/null 2>&1 || true
                ip link set "$wif" up >/dev/null 2>&1 || true
            fi
        fi
    done

    if [ -n "$(uci -q get wireless.apmld1 2>/dev/null)" ] && [ "$(uci -q get wireless.apmld1.disabled 2>/dev/null)" = "0" ]; then
        if [ "$en_cnt" -lt 2 ]; then
            uci -q set wireless.apmld1.disabled='1'
            uci -q commit wireless
            log "MLO guard: fewer than 2 Wi-Fi bands active (${en_list:-none}), auto-disabled single-band apmld1 to prevent MT7990 TX drops"
            ( /sbin/wifi reload >/dev/null 2>&1; sleep 2; [ -x /usr/sbin/mtwifipower-apply ] && /usr/sbin/mtwifipower-apply 3 >/dev/null 2>&1 || true ) &
            return 0
        fi
        cur_ifaces=$(uci -q get wireless.apmld1.iface 2>/dev/null || true)
        if [ "$cur_ifaces" != "$en_list" ]; then
            uci -q set wireless.apmld1.iface="$en_list"
            changed=1
        fi
        for wif in $en_list; do
            dev=$(uci -q get wireless.$wif.device 2>/dev/null || true)
            [ -n "$dev" ] || continue
            ht=$(uci -q get wireless.$dev.htmode 2>/dev/null || true)
            case "$ht" in
                EHT*) ;;
                HE320) uci -q set wireless.$dev.htmode='EHT320'; changed=1 ;;
                HE160|VHT160) uci -q set wireless.$dev.htmode='EHT160'; changed=1 ;;
                HE80|VHT80) uci -q set wireless.$dev.htmode='EHT80'; changed=1 ;;
                HE40|VHT40|HT40) uci -q set wireless.$dev.htmode='EHT40'; changed=1 ;;
                HE20|HT20) uci -q set wireless.$dev.htmode='EHT20'; changed=1 ;;
            esac
        done
    fi
    if [ "$changed" -eq 1 ]; then
        uci -q commit wireless
        log "Wi-Fi 7 guard: normalized MT7990 VoW/EMLSR/T2LM/MLO options (${en_list:-none})"
        ( /sbin/wifi reload >/dev/null 2>&1; sleep 2; [ -x /usr/sbin/mtwifipower-apply ] && /usr/sbin/mtwifipower-apply 3 >/dev/null 2>&1 || true ) &
    fi
}

seed_wan_sig_if_absent() {
    local wdev wip4 wip6
    [ -f /tmp/.air6_last_wan_sig ] && return 0
    wdev=$(get_wan_l3_dev)
    [ -n "$wdev" ] || return 0
    wip4=$(ip -4 -o addr show dev "$wdev" 2>/dev/null | awk '{print $4}' | head -n 1)
    wip6=$(ip -6 -o addr show dev "$wdev" scope global 2>/dev/null | awk '{print $4}' | head -n 1)
    if [ -n "$wip4" ] || [ -n "$wip6" ]; then
        printf '%s\n' "${wdev}|${wip4}|${wip6}" > /tmp/.air6_last_wan_sig
    fi
}

record_boot_snapshot
dns_guard
up_now=$(cut -d. -f1 /proc/uptime 2>/dev/null || echo 0)
if [ "${up_now:-0}" -lt 45 ]; then
    sleep 25
else
    sleep 3
fi
dns_guard
wireless_mld_guard
seed_wan_sig_if_absent

fails=0
prev_rx=$(ccmni_stat_sum rx_packets)
prev_tx=$(ccmni_stat_sum tx_packets)
while :; do
    seal_guard
    [ $((tick % 4)) -eq 0 ] && [ -x /etc/init.d/switch_init ] && /etc/init.d/switch_init start >/dev/null 2>&1 || true
    dns_guard
    if [ -d /tmp/air6-nr-worker.lock ]; then sleep 20; continue; fi
    if ! sim_guard; then
        # No SIM inserted / PIN locked: do not spam WAN redials, still keep traffic ledger fresh
        [ -x /www/cgi-bin/air6-api ] && /usr/bin/lua /www/cgi-bin/air6-api --sync-traffic >/dev/null 2>&1 || true
        fails=0
        sleep 20
        continue
    fi
    if [ -x /www/cgi-bin/air6-api ]; then
        if [ ! -f /var/run/air6_voice_active.flag ]; then
            /usr/bin/lua /www/cgi-bin/air6-api --sync-sms >/dev/null 2>&1 || true
        else
            /usr/bin/lua /www/cgi-bin/air6-api --sync-traffic >/dev/null 2>&1 || true
        fi
    fi
    if online; then
        [ "$fails" -ge 2 ] && log "internet restored after $fails failed checks"
        fails=0
        prev_rx=$(ccmni_stat_sum rx_packets)
        prev_tx=$(ccmni_stat_sum tx_packets)
    elif [ "$(uci -q get network.wan.dataroaming 2>/dev/null)" = "0" ] \
         && mipc_wan_cli --show_register_status 2>/dev/null | grep -q "ROAMING"; then
        # User explicitly disabled Data Roaming while SIM is roaming: keep PDN down and do not redial
        if ip addr show 2>/dev/null | grep -qE 'inet .*ccmni[1-9]'; then
            log "Data roaming disabled while in ROAMING state -> disconnecting active cellular PDN"
            deact_wan_pdn
        fi
        fails=0
    else
        fails=$((fails + 1))
        cur_rx=$(ccmni_stat_sum rx_packets)
        cur_tx=$(ccmni_stat_sum tx_packets)
        rx_delta=$((cur_rx - prev_rx))
        tx_delta=$((cur_tx - prev_tx))
        case "$fails" in
            2)  reg_st=$(mipc_wan_cli --show_register_status 2>/dev/null || true)
                if ! printf '%s' "$reg_st" | grep -qE "REGISTER_STATE_HOME|ROAMING"; then
                    log "modem unregistered for ~60s ($reg_st) -> clearing cell lock, restoring APN & re-attaching"
                    heal_detached_modem
                    prev_rx=$(ccmni_stat_sum rx_packets)
                    prev_tx=$(ccmni_stat_sum tx_packets)
                fi ;;
            3)  if [ "$tx_delta" -ge 4 ] && [ "$rx_delta" -le 0 ]; then
                    log "no internet for ~90s with ccmni RX stalled (tx+$tx_delta rx+$rx_delta) -> cycling CFUN=0/1 & fresh PDN"
                    clean_redial_wan 1
                else
                    log "no internet for ~90s -> clean PDN deact + redial"
                    clean_redial_wan 0
                fi
                prev_rx=$(ccmni_stat_sum rx_packets)
                prev_tx=$(ccmni_stat_sum tx_packets) ;;
            6)  if [ "$tx_delta" -ge 4 ] && [ "$rx_delta" -le 0 ]; then
                    reset_dpmaif_modem
                else
                    log "no internet for ~3min -> clear any lock, cycle radio, restore APN, redial"
                    heal_detached_modem
                fi
                prev_rx=$(ccmni_stat_sum rx_packets)
                prev_tx=$(ccmni_stat_sum tx_packets) ;;
            12) log "still offline after ~6min -> clean radio + PDN redial"
                clean_redial_wan 1
                prev_rx=$(ccmni_stat_sum rx_packets)
                prev_tx=$(ccmni_stat_sum tx_packets)
                fails=2 ;;
        esac
    fi
    tick=$((tick + 1))
    [ $((tick % 20)) -eq 0 ] && modem_guard
    sleep 30
done
