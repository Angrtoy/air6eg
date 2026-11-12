#!/bin/sh
Tag="[usb_init]"
usb_node=$(basename $(ls -d /sys/devices/platform/*.usb 2>/dev/null | grep -E '/[0-9a-zA-Z]+\.usb$'))

switch_usb_mode() {
    local isForcedMode=true
    [ "hd3ss3220" = "$(cat /sys/class/typec/port0/device/name 2>/dev/null)" ] && isForcedMode=false
    if find /sys/class/power_supply/ -mindepth 1 -maxdepth 1 2>/dev/null | read; then
        [ "$(cat /proc/device-tree/model 2>/dev/null)" = "MediaTek evb6990_mifi_mt6639_emmc" ] && isForcedMode=false
    fi
    if $isForcedMode && [ -n "$usb_node" ]; then
        echo 3 > "/sys/devices/platform/$usb_node/mode" 2>/dev/null || true
    fi
}

sleep 1
switch_usb_mode
sleep 1

[ -n "$usb_node" ] && echo "$usb_node" > /config/usb_gadget/g1/UDC 2>/dev/null || true

while :; do
    cur_udc=$(cat /config/usb_gadget/g1/UDC 2>/dev/null | tr -d '[:space:]')
    if [ -z "$cur_udc" ] && [ -n "$usb_node" ] && [ -d /config/usb_gadget/g1 ]; then
        echo "$usb_node" > /config/usb_gadget/g1/UDC 2>/dev/null || true
    fi
    sleep 5
done
