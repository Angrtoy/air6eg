#!/bin/sh
Tag="[usb_init]"

usb_node=$(basename $(ls -d /sys/devices/platform/*.usb 2>/dev/null | grep -E '/[0-9a-zA-Z]+\.usb$'))

function switch_usb_mode() {
    local isForcedMode=true

    # Quectel CPE EVB
    [ "hd3ss3220" = "$(cat /sys/class/typec/port0/device/name 2>/dev/null)" ] && \
        isForcedMode=false

    # Quectel MiFi EVB
    if find /sys/class/power_supply/ -mindepth 1 -maxdepth 1 2>/dev/null | read; then
        [ "$(cat /proc/device-tree/model)" == "MediaTek evb6990_mifi_mt6639_emmc" ] && \
            isForcedMode=false
    fi

    if $isForcedMode; then
        echo "$Tag" "Force USB Device Mode" > /dev/kmsg
        echo 3 > /sys/devices/platform/$usb_node/mode
    else
        echo "$Tag" "Set usb mode by extcon-mtk-usb or other component." > /dev/kmsg
    fi
}

sleep 1
switch_usb_mode
sleep 1

echo $usb_node > /config/usb_gadget/g1/UDC
echo "usb.init done" > /dev/kmsg

while :
do
    if [ ! -f /dev/usb-ffs/adb/ep1 ]
    then
        /etc/init.d/usb.init start
        sleep 2
        echo $usb_node > /config/usb_gadget/g1/UDC
        echo "$Tag" "usb.init done" > /dev/kmsg
    fi
    sleep 1
done
