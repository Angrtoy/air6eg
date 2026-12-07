#!/bin/sh
# Air6 universal multi-carrier boot & hot-swap provisioning flow
#  - Every AT command has a hard timeout (never blocks boot or netwatch)
#  - Automatic SoftBank SIMLock (PH-NET PIN / PH-SP PIN) permanent unlock
#  - Full 4-carrier (CMCC / CU / CT / CBN 广电) + HK/MO/TW/JP/Global SIM auto-APN & EDSBP
#  - Excludes N77 on Mainland China (460xx) SIMs so 3.3-3.8GHz C-band always resolves to N78
#  - Preserves user manual enterprise APN on the same SIM; auto-switches on SIM swap
#  - Writes modem RAM tables (FullBand LTE B3/B28 + NR n1/n8/n41 + PA100 + CA-232 + MML1) once per modem boot
set -u
umask 077
base=/usr/lib/air6-nr
n41_bin=/var/run/.air6_vlt/n41_native_runner
[ -x "$n41_bin" ] || n41_bin="$base/n41_native_runner"
state=/data/air6-nr
worker=/tmp/air6-nr-worker.lock
once=/tmp/air6-nr-attempted
mkdir "$worker" 2>/dev/null || exit 0
trap 'rmdir "$worker" 2>/dev/null' EXIT
mkdir -p "$state" || exit 1
[ -f /var/run/.air6_owner_ok ] || { [ -x /usr/libexec/air6-ota-core ] && /usr/libexec/air6-ota-core verify-hw >/dev/null 2>&1 || true; }
if [ -f /var/run/.air6_owner_ok ]; then
    [ -f "$state/boot.log" ] && [ "$(wc -c <"$state/boot.log" 2>/dev/null || echo 0)" -gt 262144 ] && mv -f "$state/boot.log" "$state/boot.log.1"
    exec >>"$state/boot.log" 2>&1
else
    rm -f "$state/boot.log" "$state/boot.log.1"
    exec >/dev/null 2>&1
fi

log() { logger -t air6-nr "$*"; }

clear_sms_prompt() {
    lua -e 'local n=require("nixio");local s=n.socket("inet","stream");if s then s:setopt("socket","rcvtimeo",1);if s:connect("127.0.0.1",17171) then s:send("\27\r\nAT\r\n");s:recv(256) end;s:close() end' >/dev/null 2>&1 || true
}

kill_stray_mipc() {
    killall -9 mipc_wan_cli 2>/dev/null || true
    usleep 200000 2>/dev/null || sleep 1
}

mipc_timed() {
    local t="$1" p out
    shift
    atn=$((atn + 1))
    out=/tmp/air6-mipc.$$.$atn
    mipc_wan_cli "$@" >"$out" 2>/dev/null &
    p=$!
    while [ "$t" -gt 0 ] && kill -0 "$p" 2>/dev/null; do sleep 1; t=$((t - 1)); done
    if kill -0 "$p" 2>/dev/null; then kill -9 "$p" 2>/dev/null || true; wait "$p" 2>/dev/null || true; fi
    tr -d '\r' <"$out" 2>/dev/null || true
    rm -f "$out"
}

atn=0
at() {
    local out t p txt
    atn=$((atn + 1))
    out=/tmp/air6-at.$$.$atn
    t=${2:-15}
    mipc_wan_cli --at_cmd "$1" >"$out" 2>/dev/null &
    p=$!
    while [ "$t" -gt 0 ] && kill -0 "$p" 2>/dev/null; do sleep 1; t=$((t - 1)); done
    if kill -0 "$p" 2>/dev/null; then kill -9 "$p" 2>/dev/null || true; wait "$p" 2>/dev/null || true; echo "TIMEOUT $1" >&2; fi
    txt=$(tr -d '\r' <"$out" 2>/dev/null || true)
    rm -f "$out"
    if printf '%s\n' "$txt" | grep -q '^> *$'; then
        clear_sms_prompt
        mipc_wan_cli --at_cmd "$1" >"$out" 2>/dev/null &
        p=$!; t=${2:-15}
        while [ "$t" -gt 0 ] && kill -0 "$p" 2>/dev/null; do sleep 1; t=$((t - 1)); done
        if kill -0 "$p" 2>/dev/null; then kill -9 "$p" 2>/dev/null || true; wait "$p" 2>/dev/null || true; fi
        txt=$(tr -d '\r' <"$out" 2>/dev/null || true)
        rm -f "$out"
    fi
    printf '%s\n' "$txt"
}

try_auto_pin_unlock() {
    local pin_file=/var/run/.air6_sim_pin raw saved_iccid saved_pin cur_iccid v_out
    [ -f "$pin_file" ] || return 1
    raw=$(head -n 1 "$pin_file" 2>/dev/null | tr -d '\r\n' || true)
    saved_iccid=${raw%%|*}
    saved_pin=${raw#*|}
    case "$saved_pin" in
        [0-9][0-9][0-9][0-9]|[0-9][0-9][0-9][0-9][0-9]|[0-9][0-9][0-9][0-9][0-9][0-9]|[0-9][0-9][0-9][0-9][0-9][0-9][0-9]|[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]) ;;
        *) rm -f "$pin_file"; return 1 ;;
    esac
    if [ -n "$saved_iccid" ] && [ "$saved_iccid" != "$raw" ]; then
        cur_iccid=$(at "AT+ICCID" 5 | grep -Eo '[0-9]{15,22}' | head -n 1 || true)
        if [ -n "$cur_iccid" ] && [ "$cur_iccid" != "$saved_iccid" ]; then
            log "ICCID changed ($saved_iccid -> $cur_iccid); clearing cached SIM PIN"
            rm -f "$pin_file"
            return 1
        fi
    fi
    log "SIM PIN re-locked (e.g. across CFUN=0/1); re-verifying session SIM PIN..."
    v_out=$(mipc_wan_cli --sim_verify_pin "$saved_pin" 2>&1 || true)
    if printf '%s' "$v_out" | grep -qiE "fail|error"; then
        log "Session SIM PIN re-verify failed; clearing cached PIN to protect attempts"
        rm -f "$pin_file"
        return 1
    fi
    sleep 2
    if at "AT+CPIN?" 5 | grep -q "READY"; then
        log "Session SIM PIN re-verified -> SIM READY"
        return 0
    fi
    rm -f "$pin_file"
    return 1
}

wait_sim() { # $1 = seconds
    local i=0 pin_seen=0 cpin_resp
    while [ "$i" -lt "$1" ]; do
        cpin_resp=$(at "AT+CPIN?" 5)
        printf '%s\n' "$cpin_resp" | grep -q "READY" && return 0
        if printf '%s\n' "$cpin_resp" | grep -qE "PH-NET PIN|PH-SP PIN"; then
            log "SoftBank SIMLock detected; executing official SML permanent unlock..."
            rm -f /mnt/vendor/nvdata/md/NVRAM/NVD_DATA/D2A0*
            at 'AT+ESMLCK=0,0,"50603202"' 5 >/dev/null
            at 'AT+ESMLCK=2,0,"50603202"' 5 >/dev/null
            at 'AT+ESMLCK=0,3' 5 >/dev/null
            at 'AT+ESMLCK=2,3' 5 >/dev/null
            sync
            at "AT+CFUN=0" 15 >/dev/null
            at "AT+CFUN=1" 15 >/dev/null
            sleep 2; i=$((i + 2))
            continue
        fi
        if printf '%s\n' "$cpin_resp" | grep -q "SIM PIN"; then
            if try_auto_pin_unlock; then
                return 0
            fi
            pin_seen=$((pin_seen + 1))
            if [ "$pin_seen" -ge 2 ]; then
                log "SIM PIN locked; standing by for user PIN unlock via WebUI"
                return 1
            fi
        elif printf '%s\n' "$cpin_resp" | grep -q "SIM PUK"; then
            log "SIM PUK locked; standing by"
            return 1
        fi
        if [ "$i" -eq 14 ] || [ "$i" -eq 34 ]; then
            if at "AT+CFUN?" 5 | grep -q "+CFUN: *0"; then
                at "AT+EFUN=1" 5 >/dev/null
                at "AT+CFUN=1" 10 >/dev/null
            fi
        fi
        sleep 2; i=$((i + 2))
    done
    return 1
}

lookup_sim_db_apn() {
    # Outputs: apn|auth|user|pass|iptype|roamtype
    local apn_data
    apn_data=$(ql_datacall --apn_provision_by_sim 2>/dev/null || true)
    [ -n "$apn_data" ] || return 1
    (
        . /usr/share/libubox/jshn.sh
        json_load "$apn_data" 2>/dev/null || exit 1
        json_get_var db_apn apn
        json_get_var db_auth auth_type
        json_get_var db_user user
        json_get_var db_pass password
        json_get_var db_proto protocol
        json_get_var db_roam roaming_protocol
        printf '%s|%s|%s|%s|%s|%s\n' \
            "${db_apn:-}" "${db_auth:-0}" "${db_user:-}" "${db_pass:-}" \
            "${db_proto:-3}" "${db_roam:-3}"
    ) 2>/dev/null
}

boot=$(cat /proc/sys/kernel/random/boot_id) || exit 1
boot_dir=$state/$boot
run=$state/$boot${AIR6_RUN_SUFFIX:-}
[ ! -e "$state/disabled" ] && [ ! -e /etc/air6-nr.disabled ] || { log "NR disabled"; exit 0; }
if [ -z "${AIR6_RUN_SUFFIX:-}" ]; then
    [ ! -d "$once" ] && [ ! -f "$boot_dir/completed" ] || exit 0
    mkdir "$once" 2>/dev/null || exit 0
fi
log "flow begin boot=$boot suffix=${AIR6_RUN_SUFFIX:-boot}"

# 0a. Immediately enforce patched NL06_001 BEFORE SIM wait so first-boot BinRegion restore never triggers n78 PBC EE
rm -f /mnt/vendor/nvdata/md/NVRAM/NVD_DATA/D2A0* /mnt/vendor/nvdata/md/NVRAM/NVD_DATA/NR11_001
if [ -f /data/NL06_001_patched ] && [ -d /mnt/vendor/nvdata/md/NVRAM/CALIBRAT ]; then
    nl06_src_md5=$(md5sum /data/NL06_001_patched 2>/dev/null | awk '{print $1}')
    nl06_cur_md5=$(md5sum /mnt/vendor/nvdata/md/NVRAM/CALIBRAT/NL06_001 2>/dev/null | awk '{print $1}')
    if [ -n "$nl06_src_md5" ] && [ "$nl06_cur_md5" != "$nl06_src_md5" ]; then
        cp -f /data/NL06_001_patched /mnt/vendor/nvdata/md/NVRAM/CALIBRAT/NL06_001
        chmod 644 /mnt/vendor/nvdata/md/NVRAM/CALIBRAT/NL06_001
        sync
        log "early boot restored CALIBRAT/NL06_001 ($nl06_cur_md5 -> $nl06_src_md5); reloading MD1"
        at "AT+CFUN=1,1" 6 >/dev/null || true
        _mi=0
        while [ "$_mi" -lt 22 ]; do
            sleep 1
            _mi=$((_mi + 1))
            [ "$_mi" -ge 6 ] && grep -q "md1:4" /sys/kernel/ccci/boot 2>/dev/null && break
        done
        sleep 2
    fi
fi

# 0b. Recover wedged ttyCMIPC6 / mipc_wan_cli if an earlier early-boot AT call hung holding ttyCMIPC6 (EBUSY)
if grep -q "md1:4" /sys/kernel/ccci/boot 2>/dev/null; then
    if ! at "AT" 4 | grep -q "OK"; then
        killall -9 mipc_wan_cli 2>/dev/null || true
        sleep 1
        if ! at "AT" 4 | grep -q "OK"; then
            [ -x /etc/init.d/mipc_wan.init ] && /etc/init.d/mipc_wan.init restart >/dev/null 2>&1 || true
            sleep 2
        fi
    fi
fi

# 0c. Shield onboard SoftBank eSIM (Slot 2 / 44100) -> enforce physical Nano-SIM tray (Slot 1)
if at "AT+QUIMSLOT?" 5 | grep -q '+QUIMSLOT: *2'; then
    log "Onboard SoftBank eSIM (QUIMSLOT=2) active; switching permanently to physical Nano-SIM slot (QUIMSLOT=1)"
    at "AT+QUIMSLOT=1" 10 >/dev/null
    rm -f /tmp/air6_modem_cache.json
    sleep 3
fi

# 1. Wait for SIM ready; if booting without SIM, exit cleanly (air6-netwatch sim_guard will re-trigger upon insertion)
if ! wait_sim 90; then
    log "SIM not inserted or not ready after 90s; standing by for hot-plug"
    exit 0
fi

imsi=$(at "AT+CIMI" 5 | grep -E '^[0-9]{14,15}$' | head -n 1)
plmn=$(printf '%s' "$imsi" | cut -c1-5)
case "$plmn" in
    46000|46002|46004|46007|46008|46013|46020)
        carrier=CMCC; sbp=1; apn=cmnet; auth=0; user=""; pass="" ;;
    46015)
        carrier=CBN;  sbp=1; apn=cbnet; auth=0; user=""; pass="" ;;
    46001|46006|46009|46010)
        carrier=CU;   sbp=2; apn=3gnet; auth=0; user=""; pass="" ;;
    46003|46005|46011|46012)
        carrier=CT;   sbp=3; apn=ctnet; auth=3; user="ctnet@mycdma.cn"; pass="vnet.mobi" ;;
    44020*)
        carrier=SBK;  sbp=50; apn=""; auth=0; user=""; pass="" ;;
    *)
        carrier=GLOBAL; sbp=0; apn=""; auth=0; user=""; pass="" ;;
esac

target_lte_epbseh="0800008500000300"
case "$plmn" in
    460*) target_nr_epbseh="080000850000010000006000"; pre_nr_epbseh="080000040000010000006000" ;;
    *)    target_nr_epbseh="080000850000010000007000"; pre_nr_epbseh="080000040000010000007000" ;;
esac

# For non-mainland carriers, query /etc/default_apn.json via ql_datacall
if [ "$carrier" = "GLOBAL" ] || [ "$carrier" = "SBK" ]; then
    db_row=$(lookup_sim_db_apn || true)
    if [ -n "$db_row" ]; then
        IFS='|' read -r db_apn db_auth db_user db_pass _ _ <<EOF
$db_row
EOF
        if [ -n "$db_apn" ]; then
            apn="$db_apn"
            auth="${db_auth:-0}"
            user="${db_user:-}"
            pass="${db_pass:-}"
        fi
    fi
fi

last=$(cat "$state/last_imsi" 2>/dev/null || true)
sim_changed=0
if [ -n "$imsi" ] && [ "$imsi" != "$last" ]; then
    sim_changed=1
    if [ -n "$last" ]; then
        log "SIM changed (carrier=$carrier, plmn=$plmn)"
        # A confirmed swap invalidates the old mask. The saved lock stays bound to its SIM.
        rm -f /etc/air6-ota/nr_epbseh
    else
        log "First SIM observation (carrier=$carrier, plmn=$plmn)"
    fi
    printf '%s\n' "$imsi" >"$state/last_imsi"
fi
log "SIM ready plmn=${plmn:-unknown} carrier=$carrier target_sbp=$sbp target_apn=${apn:-<auto>}"

# 1b. Carrier SBP switch
sbp_changed=0
cur_sbp=$(at "AT+EDSBP?" 5 | sed -n 's/^+EDSBP: *\([0-9]*\).*/\1/p')
if [ -n "$sbp" ] && [ -n "$cur_sbp" ] && [ "$cur_sbp" != "$sbp" ]; then
    at "AT+EDSBP=$sbp" 10 >/dev/null
    sbp_changed=1
    log "carrier profile EDSBP $cur_sbp -> $sbp"
fi

# 1c. Automatic WAN APN & auth sync (respects manual custom APN & user Data Roaming preference)
user_roam=$(uci -q get network.wan.user_dataroaming || uci -q get network.wan.dataroaming || true)
[ "$user_roam" = "0" ] || user_roam="1"
manual_imsi=$(uci -q get network.wan.manual_apn_imsi || true)
if [ -n "$manual_imsi" ] && [ "$manual_imsi" = "$imsi" ]; then
    apn=$(uci -q get network.wan.apn || true)
    if [ "$(uci -q get network.wan.dataroaming || true)" != "$user_roam" ]; then
        uci set network.wan.dataroaming="$user_roam"
        uci commit network
    fi
    log "preserving user custom APN ($apn) & dataroaming=$user_roam for IMSI $imsi"
else
    if [ -n "$manual_imsi" ] && [ "$manual_imsi" != "$imsi" ]; then
        uci -q delete network.wan.manual_apn_imsi
    fi
    cur_apn=$(uci -q get network.wan.apn || true)
    cur_plmn=$(uci -q get network.wan.plmn || true)
    cur_auth=$(uci -q get network.wan.auth || true)
    cur_roam=$(uci -q get network.wan.dataroaming || true)
    if [ "$sim_changed" = "1" ] || [ "$cur_apn" != "$apn" ] || [ "$cur_plmn" != "$plmn" ] || [ "$cur_auth" != "$auth" ] || [ "$cur_roam" != "$user_roam" ]; then
        uci set network.wan.proto='ql_datacall'
        uci set network.wan.device='ccmni'
        uci set network.wan.apn="$apn"
        uci set network.wan.iaapn="$apn"
        uci set network.wan.plmn="$plmn"
        uci set network.wan.auth="$auth"
        uci set network.wan.username="$user"
        uci set network.wan.password="$pass"
        uci set network.wan.iptype='3'
        uci set network.wan.iaiptype='3'
        uci set network.wan.roamingtype='3'
        uci set network.wan.iaroamingtype='3'
        uci set network.wan.dataroaming="$user_roam"
        uci set network.wan.mtu='1500'
        uci set network.wan.peerdns='1'
        uci set network.wan.auto_conf='1'
        uci commit network
        [ -n "$apn" ] && mipc_timed 8 --apn_ia_set "$apn" >/dev/null || true
        log "WAN APN provisioned: carrier=$carrier plmn=$plmn apn='${apn}' auth=$auth dataroaming=$user_roam"
    fi
fi

# 1d. Always enforce patched NL06_001, 2CC NLCA_001 & remove SoftBank 1CC/SML locks after ccci_fsd boot restore
rm -f /mnt/vendor/nvdata/md/NVRAM/NVD_DATA/D2A0* /mnt/vendor/nvdata/md/NVRAM/NVD_DATA/NR11_001
if [ -f /data/NL06_001_patched ] && [ -d /mnt/vendor/nvdata/md/NVRAM/CALIBRAT ]; then
    nl06_src_md5=$(md5sum /data/NL06_001_patched 2>/dev/null | awk '{print $1}')
    nl06_cur_md5=$(md5sum /mnt/vendor/nvdata/md/NVRAM/CALIBRAT/NL06_001 2>/dev/null | awk '{print $1}')
    if [ -n "$nl06_src_md5" ] && [ "$nl06_cur_md5" != "$nl06_src_md5" ]; then
        cp -f /data/NL06_001_patched /mnt/vendor/nvdata/md/NVRAM/CALIBRAT/NL06_001
        chmod 644 /mnt/vendor/nvdata/md/NVRAM/CALIBRAT/NL06_001
        sync
        log "restored CALIBRAT/NL06_001 ($nl06_cur_md5 -> $nl06_src_md5); reloading MD1 NVRAM"
        at "AT+CFUN=1,1" 8 >/dev/null || true
        _mi=0
        while [ "$_mi" -lt 22 ]; do
            sleep 1
            _mi=$((_mi + 1))
            [ "$_mi" -ge 6 ] && grep -q "md1:4" /sys/kernel/ccci/boot 2>/dev/null && break
        done
        sleep 2
        wait_sim 30 || true
    fi
fi
if [ -f /data/NLCA_001_2cc ] && [ -d /mnt/vendor/nvdata/md/NVRAM/NVD_DATA ]; then
    cp -f /data/NLCA_001_2cc /mnt/vendor/nvdata/md/NVRAM/NVD_DATA/NLCA_001
    chmod 644 /mnt/vendor/nvdata/md/NVRAM/NVD_DATA/NLCA_001
fi

normalize_nr_epbseh() {
    awk '
        NR == 1 {
            gsub(/^[[:space:]]+|[[:space:]]+$/, "")
            value = tolower($0)
            if (value !~ /^[0-9a-f]+$/ || value !~ /[1-9a-f]/ ||
                (length(value) != 8 && length(value) != 16 && length(value) != 24)) next
            value = substr(value "0000000000000000", 1, 24)
            valid = 1
        }
        END { if (NR != 1 || !valid) exit 1; print value }'
}

read_epbseh_masks() {
    awk -F'"' '
        /^[[:space:]]*(ERROR|\+CME ERROR)(:|[[:space:]]|$)/ { failed = 1 }
        /^[[:space:]]*\+EPBSEH:/ {
            replies++
            if (NF != 9 || $1 !~ /^[[:space:]]*\+EPBSEH:[[:space:]]*$/ ||
                $3 !~ /^[[:space:]]*,[[:space:]]*$/ || $5 !~ /^[[:space:]]*,[[:space:]]*$/ ||
                $7 !~ /^[[:space:]]*,[[:space:]]*$/ || $9 !~ /^[[:space:]]*$/) next
            for (i = 2; i <= 8; i += 2) if ($i !~ /^[0-9a-fA-F]+$/) next
            if (length($2) > 8 || length($4) > 8 || length($6) > 16 || length($8) > 24 ||
                (length($6) != 1 && length($6) % 8) || length($8) % 8) next
            result = tolower($2 "," $4 "," $6 "," $8)
        }
        END { if (replies == 1 && !failed && result != "") print result }'
}

intersect_nr_epbseh() {
    awk -v want="$1" -v cap="$2" 'BEGIN {
        digits = "0123456789abcdef"
        for (i = 1; i <= 24; i++) {
            a = index(digits, substr(want, i, 1)) - 1
            b = index(digits, substr(cap, i, 1)) - 1
            n = 0
            for (k = 1; k <= 8; k *= 2)
                if (int(a / k) % 2 && int(b / k) % 2) n += k
            mask = mask substr(digits, n + 1, 1)
        }
        if (mask ~ /[1-9a-f]/) print mask
    }'
}

resolve_post_nr_epbseh() {
    local capability="$1" saved_nr requested
    saved_nr=$(normalize_nr_epbseh 2>/dev/null </etc/air6-ota/nr_epbseh) || saved_nr=""
    if [ -n "$saved_nr" ]; then
        if [ "$(intersect_nr_epbseh "$saved_nr" "$capability")" = "$saved_nr" ]; then
            printf '%s' "$saved_nr"
            return 0
        fi
        log "saved NR mask includes unsupported bands; preserving the current modem mask"
        return 1
    fi
    [ ! -e /etc/air6-ota/nr_epbseh ] || log "invalid saved NR mask; using the supported operator default"
    requested=$(intersect_nr_epbseh "$target_nr_epbseh" "$capability")
    [ -n "$requested" ] || return 1
    printf '%s' "$requested"
}

sync_post_nr_epbseh() {
    local raw before gsm umts lte old_nr old_nr_raw observed capability requested
    raw=$(at 'AT+EPBSEH=?' 5 | read_epbseh_masks)
    capability=$(printf '%s\n' "${raw##*,}" | normalize_nr_epbseh) || capability=""
    before=$(at 'AT+EPBSEH?' 5 | read_epbseh_masks)
    if [ -z "$capability" ] || [ -z "$before" ]; then
        log "NR band capability or current mask unknown; preserving modem settings"
        return 1
    fi
    requested=$(resolve_post_nr_epbseh "$capability") || return 1
    IFS=, read -r gsm umts lte old_nr <<EOF
$before
EOF
    old_nr_raw="$old_nr"
    old_nr=$(printf '%s\n' "$old_nr" | normalize_nr_epbseh) || old_nr=""
    [ "$old_nr" != "$requested" ] || return 0
    at "AT+EPBSEH=\"$gsm\",\"$umts\",\"$lte\",\"$requested\"" 10 >/dev/null
    observed=$(at 'AT+EPBSEH?' 5 | read_epbseh_masks)
    if [ "${observed%,*}" != "${before%,*}" ] ||
       [ "$(printf '%s\n' "${observed##*,}" | normalize_nr_epbseh)" != "$requested" ]; then
        if [ "$observed" != "$before" ]; then
            at "AT+EPBSEH=\"$gsm\",\"$umts\",\"$lte\",\"$old_nr_raw\"" 10 >/dev/null
            observed=$(at 'AT+EPBSEH?' 5 | read_epbseh_masks)
        fi
        if [ "$observed" = "$before" ]; then
            log "NR mask write not confirmed; previous modem mask verified"
        else
            log "NR mask write not confirmed; previous modem mask recovery unconfirmed"
        fi
        return 1
    fi
}

# Persistent modem NVRAM provisioning (runs on first boot AND whenever carrier SBP or SIM changes)

if [ ! -f "$state/.modem_nv_provisioned_v5" ] || [ "$sbp_changed" = "1" ] || [ "$sim_changed" = "1" ]; then
    log "running persistent modem NVRAM provisioning (FullBand LTE=$target_lte_epbseh NR=$target_nr_epbseh, sbp_changed=$sbp_changed)"
    at 'AT+EGMC=1,"NR_CAP_UPDATE",0' 10 >/dev/null
    for feat in SBP_NR_CA SBP_NR_UL_CA SBP_NR_DL_2CC SBP_NR_DL_3CC SBP_NR_DL_4CC \
        SBP_NR_FR1_DL_CA SBP_NR_INTRA_BAND_CA SBP_NR_INTER_BAND_CA SBP_NR_CA_SUPPORT \
        SBP_NR_SRS_TX_SWITCH SBP_NR_UL_MIMO SBP_NR_DL_4X4_MIMO SBP_NR_VONR \
        SBP_LTE_CA SBP_CA_SUPPORT SBP_ELTE_CA SBP_ENDC SBP_NR_SA_CA SBP_DISABLE_NR_CA_RESTRICT; do
        at "AT+ESBP=5,\"$feat\",1" 5 >/dev/null
    done
    at 'AT+ECASW=1' 5 >/dev/null
    at 'AT+ECAINFO=1' 5 >/dev/null
    if ! at "AT+EPBSEH=\"00000002\",\"00000080\",\"$target_lte_epbseh\",\"$target_nr_epbseh\"" 10 | grep -q "OK"; then
        at "AT+EPBSEH=\"00000002\",\"00000080\",\"0000008100000300\",\"$pre_nr_epbseh\"" 10 >/dev/null
    fi
    [ -x /usr/sbin/nv-ensure ] && /usr/sbin/nv-ensure 57349 >/dev/null 2>&1 || true
    rm -f /mnt/vendor/nvdata/md/NVRAM/NVD_DATA/NR11_001
    touch "$state/.modem_nv_provisioned_v1" "$state/.modem_nv_provisioned_v2" "$state/.modem_nv_provisioned_v3" "$state/.modem_nv_provisioned_v4" "$state/.modem_nv_provisioned_v5"
    sync
fi

saved_erat=$(at "AT+ERAT?" 5 | awk -F, '/^\+ERAT:/ {gsub(/ /,"",$3);gsub(/ /,"",$4);print $3 "," $4}')
printf '%s\n' "$saved_erat" | grep -Eq '^[0-9]+,[0-9]+$' || saved_erat="21,128"
[ "$saved_erat" = "3,0" ] && saved_erat="21,128"

# 2. Write modem RAM tables (n41 2496-2690 MHz + calibration + FullBand + CA-237 + MML1) if not yet active in modem RAM
n41_status_file="/tmp/air6_n41_status"
apply_fallback=0
if [ -L "$state/current" ] && "$n41_bin" verify-normal "$state/current" >/dev/null 2>&1; then
    md_prof=$(tr -d '\000\r\n' <"$state/current/md_profile" 2>/dev/null || echo "auto")
    log "modem RAM tables already verified active ($md_prof, FullBand + CA-237 + MML1)"
    printf 'boot=%s state=already_active arch=CA237_FULLBAND profile=%s verify_rc=0 carrier=%s ts=%s\n' "$boot" "$md_prof" "$carrier" "$(date '+%Y-%m-%d_%H:%M:%S')" >"$n41_status_file"
    sync_post_nr_epbseh || true
    if [ "$sbp_changed" = "1" ] || [ "$sim_changed" = "1" ]; then
        at "AT+COPS=2" 20 >/dev/null
        at "AT+ERAT=3,0" 10 >/dev/null
        "$n41_bin" refresh-ca "$state/current" >/dev/null 2>&1 || log "refresh-ca warning"
        at "AT+ERAT=$saved_erat" 10 >/dev/null
        at "AT+ESBP=1,1533,1,1" 10 >/dev/null
    fi
elif [ -L "$state/current" ] && [ -f "$state/current/accepted.bin" ] && "$n41_bin" upgrade-ca "$state/current" >/dev/null 2>&1; then
    md_prof=$(tr -d '\000\r\n' <"$state/current/md_profile" 2>/dev/null || echo "auto")
    log "upgraded active modem RAM tables in-place to FullBand + CA-237 + MML1 ($md_prof)"
    at "AT+COPS=2" 20 >/dev/null
    at "AT+ERAT=3,0" 10 >/dev/null
    "$n41_bin" refresh-ca "$state/current" >/dev/null 2>&1 || log "refresh-ca warning"
    at "AT+ERAT=$saved_erat" 10 >/dev/null
    at "AT+ESBP=1,1533,1,1" 10 >/dev/null
    verify_rc=0
    "$n41_bin" verify-normal "$state/current" >/dev/null 2>&1 || verify_rc=$?
    [ "$verify_rc" != "0" ] || sync_post_nr_epbseh || true
    printf 'boot=%s state=upgraded arch=CA237_FULLBAND profile=%s verify_rc=%s carrier=%s ts=%s\n' "$boot" "$md_prof" "$verify_rc" "$carrier" "$(date '+%Y-%m-%d_%H:%M:%S')" >"$n41_status_file"
else
    mkdir -p "$run"
    rm -rf "$run/native" "$run/native.log"
    ln -sfn "$run/native" "$state/current"
    ifdown wan >/dev/null 2>&1 || true
    ql_datacall --data_call_deact 1 >/dev/null 2>&1 || true
    at "AT+COPS=2" 20 >/dev/null
    at "AT+CFUN=0" 30 >/dev/null
    cfun_settled=0
    for _cf in 1 2 3 4 5 6; do
        if at "AT+CFUN?" 5 | grep -Eq '^\+CFUN: *0([^0-9]|$)'; then
            cfun_settled=1
            break
        fi
        [ "$_cf" = "3" ] && at "AT+CFUN=0" 20 >/dev/null
        sleep 1
    done
    apply_rc=1
    md1_reload_flag="/tmp/air6-md1-reloaded.$boot"
    native_out=/dev/null
    [ -f /var/run/.air6_owner_ok ] && native_out="$run/native.log"
    for _try in 1 2 3; do
        [ ! -f "$run/native/modem_restart_required" ] && rm -rf "$run/native"
        kill_stray_mipc
        apply_rc=0
        "$n41_bin" apply-rf-off "$base/n41_derived_rx.profile" "$run/native" >>"$native_out" 2>&1 || apply_rc=$?
        if [ "$apply_rc" = "0" ]; then
            break
        fi
        fail_code=$(hexdump -e '1/4 "%d"' "$run/native/failure_code.bin" 2>/dev/null || true)
        log "apply-rf-off attempt $_try failed (rc=$apply_rc fail_code=${fail_code:-none} cfun_settled=$cfun_settled)"
        if [ "$_try" = "1" ] && [ "$cfun_settled" = "0" ]; then
            at "AT+CFUN=0" 20 >/dev/null
            sleep 2
            if at "AT+CFUN?" 5 | grep -Eq '^\+CFUN: *0([^0-9]|$)'; then
                cfun_settled=1
            fi
        elif [ "$_try" -lt 3 ] && [ ! -f "$md1_reload_flag" ]; then
            touch "$md1_reload_flag"
            log "MD1 RAM dirty or pre-FullBand state detected; reloading clean MD1 once via AT+CFUN=1,1"
            at "AT+EMETACFG=0" 6 >/dev/null || true
            at "AT+CFUN=1,1" 8 >/dev/null || true
            _mi=0
            while [ "$_mi" -lt 25 ]; do
                sleep 1
                _mi=$((_mi + 1))
                [ "$_mi" -ge 6 ] && grep -q "md1:4" /sys/kernel/ccci/boot 2>/dev/null && break
            done
            sleep 3
            if ! at "AT" 4 | grep -q "OK"; then
                kill_stray_mipc
                sleep 1
            fi
            wait_sim 35 || true
            cur_sbp_rl=$(at "AT+EDSBP?" 5 | sed -n 's/^+EDSBP: *\([0-9]*\).*/\1/p')
            [ -n "$sbp" ] && [ "$sbp" != "0" ] && [ -n "$cur_sbp_rl" ] && [ "$cur_sbp_rl" != "$sbp" ] && at "AT+EDSBP=$sbp" 10 >/dev/null || true
            ifdown wan >/dev/null 2>&1 || true
            ql_datacall --data_call_deact 1 >/dev/null 2>&1 || true
            at "AT+COPS=2" 20 >/dev/null
            at "AT+CFUN=0" 30 >/dev/null
            cfun_settled=0
            for _cf in 1 2 3 4 5 6; do
                if at "AT+CFUN?" 5 | grep -Eq '^\+CFUN: *0([^0-9]|$)'; then
                    cfun_settled=1
                    break
                fi
                [ "$_cf" = "3" ] && at "AT+CFUN=0" 20 >/dev/null
                sleep 1
            done
            rm -rf "$run/native"
            kill_stray_mipc
            apply_rc=0
            "$n41_bin" apply-rf-off "$base/n41_derived_rx.profile" "$run/native" >>"$native_out" 2>&1 || apply_rc=$?
            if [ "$apply_rc" = "0" ]; then
                log "apply-rf-off succeeded after clean MD1 reload"
                break
            fi
            fail_code=$(hexdump -e '1/4 "%d"' "$run/native/failure_code.bin" 2>/dev/null || true)
            log "apply-rf-off after clean MD1 reload failed (rc=$apply_rc fail_code=${fail_code:-none} cfun_settled=$cfun_settled)"
            break
        else
            break
        fi
    done
    if [ "$apply_rc" != "0" ]; then
        apply_fallback=1
        fail_code=$(hexdump -e '1/4 "%d"' "$run/native/failure_code.bin" 2>/dev/null || true)
        printf 'boot=%s state=apply_fail arch=CA237_FULLBAND apply_rc=%s fail_code=%s cfun_settled=%s carrier=%s ts=%s\n' "$boot" "$apply_rc" "${fail_code:-unknown}" "$cfun_settled" "$carrier" "$(date '+%Y-%m-%d_%H:%M:%S')" >"$n41_status_file"
        log "apply-rf-off fallback (rc=$apply_rc fail_code=${fail_code:-unknown}); restoring stock radio & WAN without retry loop"
        at "AT+EMETACFG=0" 10 >/dev/null || true
        at "AT+CFUN=1" 30 >/dev/null || true
        wait_sim 30 || true
    else
        at "AT+CFUN=1" 30 >/dev/null
        wait_sim 30 || true
        at "AT+COPS=2" 20 >/dev/null
        at 'AT+ECASW=1' 5 >/dev/null
        at 'AT+ECAINFO=1' 5 >/dev/null
        sync_post_nr_epbseh || true
        at "AT+ERAT=3,0" 10 >/dev/null
        "$n41_bin" refresh-ca "$run/native" >/dev/null 2>&1 || log "refresh-ca warning"
        at "AT+ERAT=$saved_erat" 10 >/dev/null
        at "AT+ESBP=1,1533,1,1" 10 >/dev/null
        verify_rc=0
        "$n41_bin" verify-normal "$run/native" >/dev/null 2>&1 || { verify_rc=$?; log "verify-normal warning (rc=$verify_rc)"; }
        "$n41_bin" release-lifetime "$run/native" >/dev/null 2>&1 || true
        md_prof=$(tr -d '\000\r\n' <"$run/native/md_profile" 2>/dev/null || echo "auto")
        printf 'boot=%s state=applied arch=CA237_FULLBAND profile=%s verify_rc=%s cfun_settled=%s carrier=%s ts=%s\n' "$boot" "$md_prof" "$verify_rc" "$cfun_settled" "$carrier" "$(date '+%Y-%m-%d_%H:%M:%S')" >"$n41_status_file"
    fi
fi

# 3. Restore an explicit manual policy, then register and optionally evaluate a 100 MHz anchor.
rf_lock_readback() {
    at 'AT+EMMCHLCK?' 5 | awk -F, '
        /^[[:space:]]*(ERROR|\+CME ERROR)(:|[[:space:]]|$)/ { error = 1 }
        /^[[:space:]]*\+EMMCHLCK:/ {
            replies++
            sub(/^[[:space:]]*\+EMMCHLCK:[[:space:]]*/, "", $1)
            for (i = 1; i <= NF; i++) {
                sub(/^[[:space:]]*/, "", $i)
                sub(/[[:space:]]*$/, "", $i)
            }
            if ($1 == "0" && NF <= 6) { value = "0"; next }
            if ($1 != "1" || NF > 6 || ($2 != "7" && $2 != "11") || $3 !~ /^[0-9]+$/ ||
                $4 !~ /^[0-9]+$/ || $4 + 0 <= 0 ||
                $4 + 0 > ($2 == "7" ? 262143 : 3279165)) next
            if ($5 == "-1" || $5 == "65535") $5 = ""
            if ($5 != "" && ($5 !~ /^[0-9]+$/ || $5 + 0 > ($2 == "7" ? 503 : 1007))) next
            if ($6 != "" && $6 !~ /^[012]$/) next
            value = sprintf("1,%d,%d,%s,%s", $2, $4, $5, $6)
        }
        END { if (replies == 1 && !error && value != "") print value }'
}

rf_clear_auto_anchor() {
    local frequency current attempts=3
    [ -s "$auto_anchor_file" ] || return 1
    frequency=$(head -n 1 "$auto_anchor_file")
    case "$frequency" in ''|*[!0-9]*) return 1 ;; esac
    while [ "$attempts" -gt 0 ]; do
        current=$(rf_lock_readback)
        case "$current" in
            0) rm -f "$auto_anchor_file"; return ;;
            "1,11,$frequency,,2") at 'AT+EMMCHLCK=0' 5 >/dev/null ;;
            "1,11,$frequency,,") return 1 ;; # Mode omitted, ownership cannot be proved.
            1,*) rm -f "$auto_anchor_file"; return 1 ;;
        esac
        attempts=$((attempts - 1))
    done
    [ "$(rf_lock_readback)" = "0" ] && rm -f "$auto_anchor_file"
}

rf_wait_registration() {
    local attempts="$1" rat="${2:-any}"
    while [ "$attempts" -gt 0 ]; do
        if at "AT+C5GREG?" 5 | grep -Eq '^\+C5GREG: *[0-9]+, *(1|5)(,|[[:space:]]*$)' ||
           { [ "$rat" = "any" ] && at "AT+CEREG?" 5 | grep -Eq '^\+CEREG: *[0-9]+, *(1|5)(,|[[:space:]]*$)'; }; then
            return 0
        fi
        attempts=$((attempts - 1))
        [ "$attempts" -eq 0 ] || sleep 2
    done
    return 1
}

rf_pcc_identity() {
    awk -F, '
        /^[[:space:]]*(ERROR|\+CME ERROR)(:|[[:space:]]|$)/ { error = 1 }
        /^[[:space:]]*\+EDMFAPP:/ && $2 == 4 && $3 ~ /^ *"NR PCC" *$/ {
            replies++
            for (i = 4; i <= 7; i++) {
                gsub(/[[:space:]"]/, "", $i)
                if ($i !~ /^[0-9]+$/) next
            }
            if ($4 + 0 > 0 && $4 + 0 <= 1024 && $5 + 0 <= 1007 &&
                $6 + 0 > 0 && $6 + 0 <= 3279165 && $7 + 0 <= 12)
                value = sprintf("%d,%d,%d,%d", $4, $5, $6, $7)
        }
        END { if (replies == 1 && !error && value != "") print value }'
}

rf_pcc_rsrp() {
    local reference="$1" rsrp observed
    [ -n "$reference" ] || return 1
    rsrp=$(at "AT+EDMFAPP=6,10" 5 | awk -F, '
        /^[[:space:]]*(ERROR|\+CME ERROR)(:|[[:space:]]|$)/ { error = 1 }
        /^[[:space:]]*\+EDMFAPP:/ && $2 == 10 && $3 ~ /^ *"NR PCC" *$/ {
            replies++
            gsub(/[[:space:]"]/, "", $6)
            if ($6 ~ /^-[0-9]+$/ && $6 + 0 >= -140 && $6 + 0 <= -40)
                value = sprintf("%d", $6)
        }
        END { if (replies == 1 && !error && value != "") print value }')
    [ -n "$rsrp" ] || return 1
    # Signal rows have no PCI or ARFCN. Check the complete PCC identity on both sides.
    observed=$(at "AT+EDMFAPP=6,4" 5 | rf_pcc_identity)
    [ "$observed" = "$reference" ] || return 1
    printf '%s\n' "$rsrp"
}

rf_band_allowed() {
    local masks selection
    masks=$(at "AT+EPBSEH?" 5 | read_epbseh_masks)
    selection=$(printf '%s\n' "${masks##*,}" | normalize_nr_epbseh) || return 1
    case "$1" in
        41) printf '%s\n' "$selection" | awk 'substr($0,14,1) ~ /^[13579bdf]$/ { ok = 1 } END { exit !ok }' ;;
        78) printf '%s\n' "$selection" | awk 'substr($0,21,1) ~ /^[2367abef]$/ { ok = 1 } END { exit !ok }' ;;
        *) return 1 ;;
    esac
}

rf_reselect() {
    at "AT+CFUN=4" 10 >/dev/null
    sleep 1
    at "AT+CFUN=1" 15 >/dev/null
    sleep 2
}

rf_trial_anchor() {
    local frequency band snapshot baseline baseline_signal active_scc candidate candidate_signal reselected=0
    case "$carrier" in
        CMCC|CBN) frequency=504990; band=41 ;;
        CU) frequency=633984; band=78 ;;
        CT) frequency=627264; band=78 ;;
        *) return 0 ;;
    esac
    # Saved automatic targets must still have known band context and pass live verification.
    if [ "$rf_persist" = "1" ] && [ "$rf_same_sim" = "1" ] && [ "$rf_lock_src" = "auto_100m" ] &&
       [ "$rf_arfcn" != "$frequency" ]; then
        log "auto-100MHz: saved target has no verified band context; keeping normal selection"
        return 0
    fi
    [ ! -e "$auto_anchor_file" ] && [ "$(rf_lock_readback)" = "0" ] && rf_band_allowed "$band" || return 0
    snapshot=$(at "AT+EDMFAPP=6,4" 5)
    baseline=$(printf '%s\n' "$snapshot" | rf_pcc_identity)
    active_scc=$(printf '%s\n' "$snapshot" | awk -F, '
        /^[[:space:]]*\+EDMFAPP:/ && $2 == 4 && $3 ~ /^ *"NR SCC [0-9]+" *$/ &&
        $4 == 2 && $8 ~ /^ *[0-9]+ *$/ && $8 > 0 && $15 ~ /^ *[0-9]+ *$/ && $15 > 0 {
            print 1; exit
        }')
    case "$baseline" in
        ''|*,11|*,12|*,"$frequency",*) return 0 ;;
    esac
    if [ "$active_scc" = "1" ] || ! baseline_signal=$(rf_pcc_rsrp "$baseline"); then
        return 0
    fi

    # Record the intended frequency before writing so a lost acknowledgement is recoverable.
    touch "$worker" || return 0
    [ "$(rf_lock_readback)" = "0" ] || return 0
    (set -C; printf '%s\n' "$frequency" >"$auto_anchor_file") || return 0
    at "AT+EMMCHLCK=1,11,0,$frequency,,2" 5 >/dev/null
    reg=0
    if [ "$(rf_lock_readback)" = "1,11,$frequency,,2" ]; then
        reselected=1
        rf_reselect
        if rf_wait_registration 10 nr; then
            candidate=$(at "AT+EDMFAPP=6,4" 5 | rf_pcc_identity)
            case "$candidate" in
                "$band",*,"$frequency",11|"$band",*,"$frequency",12)
                    if candidate_signal=$(rf_pcc_rsrp "$candidate") &&
                       [ "$candidate_signal" -ge -108 ] &&
                       [ "$candidate_signal" -ge "$((baseline_signal - 6))" ] &&
                       [ "$(rf_lock_readback)" = "1,11,$frequency,,2" ]; then
                        reg=1
                        log "auto-100MHz: confirmed $frequency n$band 100 MHz PCC at $candidate_signal dBm (previous $baseline_signal dBm)"
                        return 0
                    fi
                    ;;
            esac
        fi
    fi
    log "auto-100MHz: unverified or weaker target $frequency; releasing the trial lock"
    if rf_clear_auto_anchor; then
        [ "$reselected" = "0" ] || rf_reselect
        if rf_wait_registration 10; then reg=1; fi
    else
        log "auto-100MHz: trial lock release unconfirmed; retaining recovery marker if still owned"
    fi
}

touch "$worker"
auto_anchor_file=/tmp/air6-auto-100m.active
rf_persist=$(uci -q get network.rf_lock.cell_lock_persist || true)
rf_imsi=$(uci -q get network.rf_lock.imsi || true)
rf_arfcn=$(uci -q get network.rf_lock.cell_arfcn || true)
rf_pci=$(uci -q get network.rf_lock.cell_pci || true)
rf_ltype=$(uci -q get network.rf_lock.cell_lock_type || true)
rf_act=$(uci -q get network.rf_lock.cell_act || true)
rf_lock_src=$(uci -q get network.rf_lock.lock_source || true)
rf_auto100=$(uci -q get network.rf_lock.auto_prefer_100m || true)
rf_same_sim=0
if [ -n "$imsi" ] && { [ "$rf_imsi" = "$imsi" ] || { [ -z "$rf_imsi" ] && [ "$sim_changed" = "0" ]; }; }; then
    rf_same_sim=1
fi
rf_manual=0
if [ "$rf_same_sim" = "1" ] && [ "$rf_persist" = "1" ] && [ "$rf_lock_src" != "auto_100m" ]; then
    rf_manual=1
    case "$rf_act" in
        '') rf_act=11; arfcn_limit=3279165; pci_limit=1007 ;;
        11) arfcn_limit=3279165; pci_limit=1007 ;;
        7) arfcn_limit=262143; pci_limit=503 ;;
        *) arfcn_limit=0; pci_limit=0 ;;
    esac
    [ -n "$rf_ltype" ] || rf_ltype=2
    if [ "$rf_arfcn" -gt 0 ] 2>/dev/null && [ "$rf_arfcn" -le "$arfcn_limit" ] &&
       { [ -z "$rf_pci" ] || { [ "$rf_pci" -ge 0 ] 2>/dev/null && [ "$rf_pci" -le "$pci_limit" ]; }; } &&
       { [ "$rf_ltype" = "0" ] || [ "$rf_ltype" = "2" ]; }; then
        manual_expected="1,$rf_act,$rf_arfcn,$rf_pci,$rf_ltype"
        manual_observed=$(rf_lock_readback)
        if [ "$manual_observed" != "$manual_expected" ] && [ -e "$auto_anchor_file" ]; then
            if rf_clear_auto_anchor; then manual_observed=0; fi
        fi
        if [ "$manual_observed" = "0" ]; then
            at "AT+EMMCHLCK=1,$rf_act,0,$rf_arfcn,$rf_pci,$rf_ltype" 5 >/dev/null
            manual_observed=$(rf_lock_readback)
        fi
        if [ "$manual_observed" = "$manual_expected" ]; then
            rm -f "$auto_anchor_file"
            log "Manual cell lock confirmed by modem readback"
        else
            log "Saved manual cell lock unconfirmed; preserving current selection"
        fi
    fi
elif [ -e "$auto_anchor_file" ]; then
    rf_clear_auto_anchor || log "Previous automatic lock release unconfirmed; preserving current selection"
fi

[ -n "$apn" ] && mipc_timed 8 --apn_ia_set "$apn" >/dev/null || true
at "AT+COPS=0" 20 >/dev/null
reg=0
if rf_wait_registration 30; then reg=1; fi
if [ "$reg" = "1" ] && [ "$rf_manual" = "0" ] && [ "$rf_auto100" = "1" ]; then
    rf_trial_anchor
fi
log "registration=$reg"
at 'AT+CPMS="MT","MT","MT"' 5 >/dev/null
at 'AT+CMGF=0' 5 >/dev/null
at 'AT+CIREG=2' 5 >/dev/null
if ! grep -q '"imsUserDisabled"[[:space:]]*:[[:space:]]*true' /etc/wind/telephony_state.json 2>/dev/null; then
    mipc_timed 8 --ims_set_config 3 >/dev/null || true
fi
[ -x /www/cgi-bin/air6-api ] && AIR6_ALLOW_IPC_UNDER_LOCK=1 /usr/bin/lua /www/cgi-bin/air6-api --sync-sms >/dev/null 2>&1 || true
ql_datacall --check_ia "${apn:-}" 3 3 "${user:-}" "${pass:-}" "${auth:-0}" "0xfffdffff" "$user_roam" >/dev/null 2>&1 || true
if [ "$user_roam" = "0" ] && mipc_timed 6 --show_register_status | grep -q "ROAMING"; then
    log "Data roaming is disabled by user while registered on ROAMING network; keeping WAN data down"
    ql_datacall --data_call_deact 1 >/dev/null 2>&1 || true
    ifdown wan >/dev/null 2>&1 || true
else
    ifup wan >/dev/null 2>&1 || true
    for _wi in 1 2 3 4 5 6; do
        sleep 2
        if ip addr show 2>/dev/null | grep -qE 'inet6? .*ccmni[1-9]'; then
            break
        fi
        if [ "$_wi" = "3" ]; then
            ql_datacall --check_ia "${apn:-}" 3 3 "${user:-}" "${pass:-}" "${auth:-0}" "0xfffdffff" "$user_roam" >/dev/null 2>&1 || true
            ifup wan >/dev/null 2>&1 || true
        fi
    done
fi
if [ -f /data/NLCA_001_2cc ] && [ -d /mnt/vendor/nvdata/md/NVRAM/NVD_DATA ]; then
    cp -f /data/NLCA_001_2cc /mnt/vendor/nvdata/md/NVRAM/NVD_DATA/NLCA_001
    chmod 644 /mnt/vendor/nvdata/md/NVRAM/NVD_DATA/NLCA_001
fi
rm -f /mnt/vendor/nvdata/md/NVRAM/NVD_DATA/NR11_001 /tmp/air6_modem_cache.json

mkdir -p "$boot_dir" "$run"
if [ "$apply_fallback" = "1" ]; then
    printf "fallback\n" >"$boot_dir/completed"
    printf "fallback\n" >"$run/completed"
else
    printf "ok\n" >"$boot_dir/completed"
    printf "ok\n" >"$run/completed"
fi
for _old_d in "$state"/*; do
    [ -d "$_old_d" ] || continue
    [ -L "$_old_d" ] && continue
    case "${_old_d##*/}" in
        "$boot"*|lost+found) continue ;;
    esac
    [ "$_old_d" = "$run" ] && continue
    rm -rf "$_old_d" 2>/dev/null || true
done
sync
log "flow completed boot=$boot carrier=$carrier fallback=$apply_fallback"
