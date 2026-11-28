# SoftBank Air6 (MT6990 / RG620T) 黄金成品一键刷机包

> **官方交流 QQ 群：`1137666723`**

本仓库是从黄金样机（`192.168.1.100`）完整提取并脱敏封装的 **量产级成品克隆刷机包**。任何已开启 SSH root 的 **SoftBank Air Terminal 6 (`Sercomm A901` / `DASAN A775` / `MT6990` T830)** 刷入本包后，其内核、签名基带、国内四大运营商 5G SA 双载波聚合（含移动满血 `n41` `2496–2690 MHz` + `n41+n41` 2CC CA）、Wi-Fi 7 三频 MLO、**AirOS Pro 2.4 全闭源前台控制台**（含原生 VoNR/VoLTE 语音通话中心、短信收发与同步 Clash 订阅引擎）、OpenClash / Nikki 分流规则模板及所有底层调优参数均与样机 **100% 完全一致**。

---

## 一、成品固件核心特性

| 模块 | 版本 / 状态 | 说明 |
| :--- | :--- | :--- |
| **Linux 内核与系统** | `OpenWrt 23.05.0` (`Linux 5.15.167` `v202409231234`) | 双槽位 (`Slot A` + `Slot B`) 同步刷入最新 `v202409231234` 底层包，集成网口交换机 VLAN 修复、TCP BBR 拥塞控制、双槽位自愈看门狗与 `2.6 GB` 大容量 `/overlay` |
| **5G R16 基带固件** | `MOLY.NR16.R2.MD800.MP.V109.P23` | 100% 原厂 RSA 签名完整镜像（零二进制硬改，不触发 LK `sec_img_auth` 安全校验停机） |
| **射频前端与校准继承** | `DRDI Set 8` + `NL06_001_patched` | 原生驱动板载 `SKY58281` 功放与 `CAN1122N`/`VC1899H` 双刀双掷开关；完整保留目标机本机出厂 `NL05_003` 与 `B41` 校准数据 |
| **国内四网 + 国际卡全自动上网** | 移动 / 联通 / 电信 / 广电 + 全球 `1020+` 运营商 | 插卡即用、换卡免重启：自动识别 `IMSI/PLMN` 匹配 `EDSBP` 与 `APN/双栈鉴权`（`cmnet` / `3gnet` / `ctnet` / `cbnet` 及港澳台日韩欧美卡），内置软银原厂网络锁 (`PH-NET PIN`) 全自动永久官解与 `3/4/5G` 自动回落保护 |
| **国内全频段与 5G CA** | `n41` (`2496–2690 MHz`) + `n78` + `n28` + `n79` + `n77` + `n3` | 开机与热插拔全自动同步射频参数，支持联通/电信 `n78+n78` `200MHz` 双百兆 2CC CA、移动/广电 `n41` `504990+533070` `160MHz` 2CC CA（共 81 组 NR CA 组合） |
| **Wi-Fi 7 (BE19000)** | `MT7990` (`ra0` 2.4G + `rai0` 5G MLO + `rax0` 6G) | 自动绑定 `nvmem_11_1.bin`，内置新版 `mt7990/mt7991` CPU 多核中断亲和性与 NAPI 吞吐优化，完成 iOS 18 MLO 防断流及关闭 PPE 硬件 NAT 上行防断流调优 |
| **全闭源前台与语音/分流** | `AirOS Pro 2.4` + `/www/cgi-bin/air6-api` + `Mihomo` | 关闭 OpenWrt LuCI 后台入口（`/cgi-bin/luci` 自动 302 跳转前台），统一由全闭源前台直连固件底层：支持右上角实时 0–5 格动态信号指示、**周边基站与邻区详细扫描 + 三网数据卡 5G 载波聚合全景图与一键可视化寻优**、蜂窝与短信 **VoNR/VoLTE 语音通话中心**（拨号/接听/DTMF/16kHz PCM 测试音）、同步实测验证的 Clash 节点订阅拉取与开关切换（`memconservative` 低内存模式，关闭自动清理 DNS 劫持） |

---

## 二、刷入后的默认登录与连接信息

| 项目 | 默认值 | 备注 |
| :--- | :--- | :--- |
| **管理控制台 IP (主)** | `http://192.168.1.100` | AirOS Pro 2.4 全闭源控制台（OpenWrt LuCI 后台已关闭并自动跳转至 `/`，源码存档于仓库 `webui/`，不会随刷机包下发到设备） |
| **管理控制台 IP (兼容)** | `http://192.168.3.1` | `br-lan` 同时绑定 `192.168.1.100/24` 与 `192.168.3.1/24` |
| **SSH 登录** | `ssh root@192.168.1.100` (端口 `22` / `2222`) | 默认免密直接登录（`root` 空密码） |
| **Wi-Fi 名称 (SSID)** | `AP_MTK_MLO` (5G/MLO)、`AP_MTK_2.4G` (2.4G) | `6GHz` (`AP_MTK_MT7990_6G`) 默认关闭，可在【Wi-Fi 7 网络】页面按需开启 |
| **Wi-Fi 默认密码** | **`12345678`** | `WPA2-PSK / WPA3-SAE` 混合加密 (`sae-mixed`) |
| **Clash 分流默认状态** | **默认关闭 (`enable=0`)** | 插卡开机即可直接正常国内上网，在前台填入订阅同步成功后即可一键开启 |

---

## 三、一键刷机教程

### 方法 A1：Windows 电脑（免安装 Git / 免安装 Python）PowerShell 一键下载并开刷

如果 Windows 电脑没有安装 `git` 或 `python`，直接打开 **PowerShell** 复制粘贴以下命令即可自动下载解压并启动刷机（假设待刷路由器 IP 为 `192.168.3.1`，如为 `192.168.1.100` 或 `192.168.1.1` 请按提示输入）：

```powershell
cd $HOME
curl.exe -fL https://github.com/Angrtoy/air6eg/archive/refs/heads/main.zip -o air6eg.zip
tar.exe -xf air6eg.zip
Remove-Item -Recurse -Force air6eg -ErrorAction SilentlyContinue
Rename-Item air6eg-main air6eg
cd air6eg
.\flash_windows.bat
```

### 方法 A2：macOS / Linux（或已安装 Git + Python 3 的电脑）一行命令远程刷入

电脑通过网线或 Wi-Fi 连接待刷的 Air6（假设待刷机当前 IP 为 `192.168.3.1`）：

```bash
git clone https://github.com/Angrtoy/air6eg.git
cd air6eg
python3 scripts/flash_remote.py 192.168.3.1
```

**自动化执行流程：**
1. 自动在目标路由器提取本机唯一 `NVD_IMEI`、`nvdata`、`nvcfg (MAC)`、`nvram`、`qraw`、`misc` 并拉回电脑本地 `device_backups/<IP>_<时间>/` 目录永久留档。
2. 将刷机包流式传入目标机内存盘 `/tmp/air6_golden_pkg`，执行全量 `SHA-256` 校验。
3. 安全注入 `NL06_001` 射频继承表与 `NLCA_001` 2CC 表（**绝不触碰目标机本机 IMEI 与原厂 `NL05_003` 校准**）。
4. 自动初始化 `/data` + `/overlay`，同步刷写 `Slot A` 与 `Slot B` 全部 17 个固件/基带镜像，逐一回读校验 `SHA-256` 后自动重启。

---

### 方法 B：U 盘或手动上传至路由器 `/tmp` 刷入

如果已将整个仓库文件夹上传至路由器 `/tmp/air6-golden-firmware`（或挂载在 U 盘目录）：

```sh
cd /tmp/air6-golden-firmware
# 1. 先单独备份本机唯一校准数据并自行 scp 保存到电脑
sh scripts/backup_device.sh /tmp/my_air6_backup

# 2. 执行一键校验与刷机
sh scripts/flash_unlock.sh
```

---

## 四、刷机后配置 Clash 节点订阅与语音通话

为保证新刷机器插卡即通网且不含任何旧订阅隐私，Clash (Mihomo) 出厂处于关闭状态，原订阅已清空，但 **100% 保留了 `China_Mainland_Pro.yaml` 全套规则、DNS 防泄漏策略、Zashboard 面板与内核**：

1. 浏览器打开 `http://192.168.1.100` -> 点击左侧导航栏 **终端与分流**。
2. 在 **节点订阅地址** 输入框中粘贴你的 Clash / V2Ray / Mihomo 订阅链接，点击 **保存并同步节点**：
   - 系统固件后端（`/www/cgi-bin/air6-api`）会实时拉取订阅并通过 `clash -t` 校验节点配置，页面将直接返回真实同步成功状态与有效节点数。
3. 点击右上角 **开启分流引擎** 开关，等待固件同步拉起 Mihomo 内核并返回已运行状态后，即可直接在页面内切换运行模式（规则 / 全局 / 直连）、一键批量 URLTest 测速或切换策略组节点（高级面板：`http://192.168.1.100:9090/ui/zashboard`）。
4. 如需使用 **5G VoNR / 4G VoLTE 语音通话** 或收发短信，点击左侧 **蜂窝与短信** 即可直接拨号、接听、发送 DTMF 按键音或管理短信。

---

## 五、刷机后健康体检

刷机重启约 90 秒后，可在电脑端运行以下命令执行 6 大项全链路自动体检：

```bash
ssh root@192.168.1.100 'sh -s' < scripts/verify_golden.sh
```

---

## 六、跨机安全红线说明（内置强保护）

- **本机 IMEI 零污染**：MediaTek T830 的 `NVD_IMEI` (`NV0S_000`) 使用每颗 SoC 独有的硬件密钥 (HUK) 加密。本刷机包**不包含且绝不覆盖** `nvdata` 中的 `NVD_IMEI`、`NL05_003` 及 `nvcfg/e2p`，因此刷入任何一台 Air6 都不会出现 `CME ERROR: 6666` 或同局域网 MAC 冲突。
- **Gitee 分片自动重组**：为兼容 Gitee 私有仓库单文件大小限制，超过 `40 MiB` 的压缩归档（`rootfs.img.gz`、`overlay_upper.tar.gz`）已自动切分为 `.part.00`、`.part.01` 等分片，刷机脚本会自动在流式管道中无缝拼接并校验原始哈希，无需手动合并。
