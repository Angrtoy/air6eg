# Air6 原生 IPv6 前缀分配

部分 Air6EG 设备的蜂窝 WAN 已有可用的 IPv6 默认路由和一个公网 /64，LAN 客户端却只有本地地址。现有网页的 RA / DHCPv6 开关只修改 odhcpd，缺少 netifd 给 LAN 分配前缀的步骤。本组件让 netifd 从 wan 类选取 /64，再由 odhcpd 使用 RA 宣告，客户端可通过 SLAAC 生成地址。

适用于使用 ql_datacall 拨号的标准单 LAN 布局。这里的前缀来自 netifd 的 ipv6-prefix。运营商是否使用 DHCPv6-PD 获取该前缀需要单独核实。不会从 WAN 单地址推算 /64，也不会启用另一条 WAN6 会话。

## 两种接入方式

- 上游构建脚本将工具放入 `/usr/sbin/air6-native-ipv6`。安装或升级本身不启用功能。
- 已有系统可以先审查源码，再将这个单文件复制到设备的临时目录，使用 `lua /tmp/air6-native-ipv6 plan`。无需替换管理后台的字节码。也可以在本目录执行 `make install DESTDIR=/path/to/staging` 准备镜像文件树。

依赖 Air6EG 随附的 Lua、uci、nixio.fs、luci.jsonc、ubus、netifd 和 odhcpd。没有后台常驻任务。下列命令在路由器上由管理员按需执行。

| 命令 | 行为 |
| --- | --- |
| `air6-native-ipv6 plan` | 默认只读。检查现有前缀、默认路由及冲突，只列出需要改变的字段名。 |
| `air6-native-ipv6 check` | 只读。检查配置、WAN 分配给 LAN 的 /64、LAN 实时前缀、IPv6 默认路由和 odhcpd 进程。 |
| `air6-native-ipv6 apply` | 显式选择后才生效。记录更改前的字段，提交必要的 UCI 配置，调用 network reload 和 odhcpd reload。 |
| `air6-native-ipv6 rollback` | 仅恢复本组件保存的字段。存在未经确认的字段变化时停止。 |

执行 apply 前，先保留独立配置备份并确保可通过有线 LAN 恢复管理连接。网络重载可能短暂影响连接。若当前由代理限制 AAAA 应答，原生 IPv6 可能与 IPv4 走不同路径，请先核对分流和防火墙。执行时不要并发修改 UCI。

| 配置字段 | 目标值 |
| --- | --- |
| network.lan.ip6assign | 64 |
| network.lan.ip6class | 使用 UCI 列表，唯一元素为 wan |
| dhcp.lan.ra | server |
| dhcp.lan.dhcpv6 | server |
| dhcp.lan.ra_slaac | 1 |

只处理已导出单个可用公网 /64 的 WAN。发现仅有 IPv4、委派被禁用、前缀被其他接口占用、多个候选、手工地址、冲突的前缀类、中继配置或未提交的变更时，停止写入。接受尚未指定长度、常见默认长度 60 或现有 64。不会更改 APN、IMS、WAN、NAT、DNS、OpenClash、防火墙、全局默认路由或既有热插拔策略。不会将公网地址、用户身份或密钥写入备份。

## 验证与回退

首次写入前，组件在 `/etc/air6-native-ipv6.rollback.json` 原子保存变更字段的旧值。重复运行已生效的配置不重载网络，不覆盖原始回退点。提交或重载失败、12 轮间隔 1 秒的检查仍未通过时，尝试回退。设备断电、进程被外部终止或存储故障时仍需人工核对。若回退失败，保留记录，排查未提交变更、并发修改或磁盘空间后再运行 rollback。

本地检查通过后，确认局域网客户端实际收到了 RA、全局地址和默认路由。用已知支持 IPv6 的 HTTPS 服务验证转发。独立检查 AAAA 解析，避免把域名解析问题误判为前缀分配失败。前缀轮换由 netifd 处理。重新拨号后可再运行 check。本工具不修复运营商未分配前缀、缺失默认路由或网络侧不允许转发的问题。

## 测试

在本目录运行 `make check` 或 `make check LUA=luajit`。离线用例使用文档示例地址和模拟 UCI，覆盖冲突、重复应用、前缀轮换、已编辑字段保护、半途失败和回退。测试不会操作网络。

验证基线为 AirOS Pro 2.6.12。实机已验证上述配置可将 WAN /64 分配给 LAN，客户端获得全局 IPv6 地址并完成直连 HTTPS。组件的 plan 和 check 已在相同配置上只读验证。新组件的写入与回退已在模拟环境验证，尚未在运行中的实机执行。
