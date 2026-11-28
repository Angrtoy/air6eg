# SoftBank Air6 (MT6990 / RG620T) 黄金成品一键刷机包

> **官方交流 QQ 群：`1137666723`**

本仓库是从黄金样机（`192.168.1.100`）完整提取并脱敏封装的 **量产级成品克隆刷机包**。任何已开启 SSH root 的 **SoftBank Air Terminal 6 (`Sercomm A901` / `DASAN A775` / `MT6990` T830)** 刷入本包后，其内核、签名基带、国内四大运营商 5G SA 双载波聚合（含移动满血 `n41` `2496–2690 MHz` + `n41+n41` 2CC CA）、Wi-Fi 7 三频 MLO、**AirOS Pro 2.4 全闭源前台控制台**（含原生 VoNR/VoLTE 语音通话中心、短信收发与同步 Clash 订阅引擎）、OpenClash / Nikki 分流规则模板及所有底层调优参数均与样机 **100% 完全一致**。

---

## 一、成品固件核心特性

| 模块 | 版本 / 状态 | 说明 |
| :--- | :--- | :--- |
| **Linux 内核与系统** | `OpenWrt 23.05.0` (`Linux 5.15.167` `v202409231234`) | 双槽位 (`Slot A` + `Slot B`) 同步刷入最新 `v202409231234` 底层包，集成网口交换机 VLAN 修复、TCP BBR 拥塞控制、双槽位自愈看门狗与 `512 MB /data + 2.4 GB /overlay` 大容量分区布局 |
| **5G R16 基带固件** | `MOLY.NR16.R2.MD800.MP.V109.P23` | 100% 原厂 RSA 签名完整镜像（零二进制硬改，不触发 LK `sec_img_auth` 安全校验停机） |
| **射频前端与校准继承** | `DRDI Set 8` + `NL06_001_patched` | 原生驱动板载 `SKY58281` 功放与 `CAN1122N`/`VC1899H` 双刀双掷开关；完整保留目标机本机出厂 `NL05_003` 与 `B41` 校准数据 |
| **国内四网 + 国际卡全自动上网** | 移动 / 联通 / 电信 / 广电 + 全球 `1020+` 运营商 | 插卡即用、换卡免重启：自动识别 `IMSI/PLMN` 匹配 `EDSBP` 与 `APN/双栈鉴权`（`cmnet` / `3gnet` / `ctnet` / `cbnet` 及港澳台日韩欧美卡），内置软银原厂网络锁 (`PH-NET PIN`) 全自动永久官解与 `3/4/5G` 自动回落保护 |
| **国内全频段与 5G CA** | 5G NR 8 频 (`n1` / `n3` / `n8` / `n28` / `n41` `2496–2690 MHz` / `n77` / `n78` / `n79`) + 4G 6 频 (`B1/B3/B8/B28/B41/B42`) | 开机与热插拔全自动同步射频参数，`CA-232` 双基带引擎支持电联 `n78+n78` `200MHz`、`n1+n78`、`n3+n78`、`n8+n78` 及移动/广电 `n41` `160MHz`、`n28+n41`、`n8+n41` 等 **232 组 NR SA 载波聚合** |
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

## 三、一键全自动刷机教程（全环境自适应 · 零门槛自愈）

> **内置全场景自愈保护**：刷机程序自动识别任意过渡系统 / QWRT / ImmortalWrt / 旧版封闭 SSH AirOS Pro，自动扫描全网段网关（`192.168.3.1` / `192.168.1.100` / `192.168.1.1` 等）与 USB-A ADB 通道（自动校验 `PARTNAME=qraw` 跳过光猫/主路由），自动兼容中文电脑用户名与向日葵/ToDesk 远程粘贴，遇到刷写中断重新运行即可 20 秒断点续刷自愈。

### 方法 A1：Windows 电脑（免安装 Git / 免安装 Python · 全程国内高速直连）单行开刷

无需预装 Git 或 Python（切勿再运行旧版 `github.com/.../main.zip` 下载命令，国内网络会报 `curl: (35) schannel` 连接失败）。**保持电脑能上网**，打开 **Windows PowerShell** 复制粘贴以下**单行命令**回车，即可全程通过**国内阿里云/华为云 + Gitee 高速直连**下载完整包并自动扫描 Air6 刷入（100% 兼容向日葵 / ToDesk 单行粘贴）：

```powershell
curl.exe -fL https://gitee.com/macyuo/air6eg/raw/main/win.ps1 -o $env:PUBLIC\win.ps1; powershell -ep Bypass -f $env:PUBLIC\win.ps1
```

- **海外 / GitHub API 备用单行命令**：
```powershell
curl.exe -fL -H "Accept:application/vnd.github.raw" https://api.github.com/repos/Angrtoy/air6eg/contents/win.ps1 -o $env:PUBLIC\win.ps1; powershell -ep Bypass -f $env:PUBLIC\win.ps1
```

> **提示**：已下载过刷机包的电脑再次执行上述命令会自动秒级校验增量更新，**无需重复下载 210 MB 镜像**；手动解压 ZIP 的用户直接双击目录内的 **`一键刷机_Windows双击运行.bat`**（或 `flash_windows.bat`）即可！

### 方法 A2：日版软银原厂未改机 / 变砖救砖 —— SP Flash Tool V6.2124 (`USB-A` 口) 一步线刷

如果是**纯日版原厂未解锁机器**或**变砖不开机**，本仓库已完整内置配套专版 **[`SPFlashTool.zip`](https://github.com/Angrtoy/air6eg/releases/latest/download/SPFlashTool.zip)**（联发科 Thin-Modem 官方 **`Smart Phone Flash Tool V6.2124.00.000`**，主程序 **`SPFlashToolV6.exe`**，内附 `Driver.exe` 串口驱动 `v17.6.0.6` 与 `VC_redist.x64.exe` 运行库）及标准线刷包生成器（免装 Python / 免装 Git，自动输出到 `C:\Air6_SP_Flash` 纯英文路径防报错，硬件级锁定 `PROTECTED` 保护原机 `IMEI / 5G 校准 / MAC` 不被覆盖，开机自动展开完整 `512 MB /data + 2.4 GB AirOS Pro`）：

1. **一键生成 `C:\Air6_SP_Flash` 标准线刷包（含自动解压刷机工具与驱动）**：
   - 下载解压后直接双击 **`一键生成SP线刷包_Windows双击运行.bat`**（或在 PowerShell 运行上方单行命令并在末尾加上 `-Spft`）；也可单独下载刷机工具包：
     - GitHub 直链：[https://github.com/Angrtoy/air6eg/releases/latest/download/SPFlashTool.zip](https://github.com/Angrtoy/air6eg/releases/latest/download/SPFlashTool.zip)（仓库根目录 [`SPFlashTool.zip`](./SPFlashTool.zip) 同步提供）
     - 国内加速镜像：[https://ghfast.top/https://github.com/Angrtoy/air6eg/releases/latest/download/SPFlashTool.zip](https://ghfast.top/https://github.com/Angrtoy/air6eg/releases/latest/download/SPFlashTool.zip)
2. **加载并一步刷入**：
   - 首次刷机先双击运行 `C:\Air6_SP_Flash\SPFlashTool\Driver.exe` 安装 MTK USB 驱动（若缺 VC 运行库可双击同目录 `VC_redist.x64.exe`）；
     > **⚠️ Win11 必看提示**：**Win11 下必须关闭「`Windows安全中心 > 设备安全 > 核心隔离详细信息 > 内存完整性`」（关闭后按提示重启一次电脑），否则系统会拦截联发科串口驱动导致无法加载驱动！**
   - 双击打开 **`C:\Air6_SP_Flash\SPFlashTool\SPFlashToolV6.exe`**（版本 **`V6.2124.00.000`**，生成脚本已自动在 `history.ini` 预填好 **`C:\Air6_SP_Flash\download_agent\flash.xml`**，并在 `option.ini` 自动隐藏危险的 `Format All` 选项以防误擦串号；若第一行为空，点右侧 `choose` 选一次 `flash.xml` 即可）；
   - 默认保持 **`Download Only`** -> 点击左上角 **`Download`**；
     > **💡 改分区过渡包兼容提示**：若目标机此前刷过 **`39Wrt`（44 分区布局）** 等修改过分区表的固件，在 `Download Only` 下弹窗提示 **`GPT layout change. FW upgrade or Format all first.`**，直接将下拉框切换为 **`Firmware Upgrade`** 再点 **`Download`** 即可安全重建标准 43 分区表（`nvdata` 串号/5G 校准与 `nvcfg` MAC 已锁定 `PROTECTED` 100% 原样保留；**严禁点击顶栏 `Format` 页签执行整盘格式化**！）；
   - **同时拔掉 Air6 的 12V 电源线与背面 USB-A 线静置 5 秒断残电 -> 插好背面 USB-A 双公头数据线 -> 卡针顶住底部 `RESET` 小孔插上 12V 电源 3 秒松开**，弹出绿色对勾 `√` 后拔掉 USB-A 线重插电开机即一步完成！

### 方法 A3：macOS / Linux（或已安装 Git + Python 3 的电脑）一行命令远程刷入

电脑通过网线（或背面 USB-A 线）连接待刷的 Air6（无需手动查 IP，脚本自动扫描全网段网关并识别 Air6）：

```bash
git clone --depth=1 https://github.com/Angrtoy/air6eg.git && python3 air6eg/scripts/flash_remote.py -y
```

**全自动执行流程：**
1. **自动寻址与免密配对**：自动探测 `192.168.3.1` / `192.168.1.100` / `192.168.1.1` 等多网段 `:22`/`:2222`、USB ADB 及旧版封闭 SSH 固件。
2. **本机唯一校准备份**：自动提取目标机唯一 `NVD_IMEI`、`nvdata`、`nvcfg (MAC)`、`nvram`、`qraw`、`misc` 并拉回电脑本地 `device_backups/` 目录永久留档。
3. **全量 SHA-256 校验与射频解锁**：流式传入目标机内存盘 `/tmp/air6_golden_pkg` 执行 SHA-256 校验，安全注入 `NL06_001` 射频继承表与 `NLCA_001` 2CC 表（**绝不触碰目标机本机 IMEI 与原厂 `NL05_003` 校准**）。
4. **双槽位原子刷写与上线验收**：自动初始化 `512 MB /data + 2.4 GB /overlay`，刷写 `Slot A` 与 `Slot B` 全部固件与签名基带并回读校验 `SHA-256`，硬重启后自动等待新后台上线验收。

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
