# 语音入口冷启动回归测试

AirOS Pro 2.6.12 的语音 CGI 和上行进程分别启动独立的 Lua 解释器。`require("nixio")` 创建的 fs 表包含 stat，但 readfile 和 writefile 由 `nixio.fs` 扩展补齐。主 API 已经间接加载这个模块，另两个入口不能依赖主进程的模块状态。

从仓库根目录运行 `lua tests/voice-fs.lua` 或 `luajit tests/voice-fs.lua`。测试为两个入口分别创建无外部执行权限的环境，模拟只有 stat 的基础 fs 表。固件的硬件检查失败路径必须保留。启用密码保护且缺少会话的下行请求应返回 401。上行进程应能到达模拟 PID 写入点。测试在该处终止，不接触真实进程、系统文件、混音器、麦克风或运营商。

## 打包注意事项

`scripts/build_ota_release.py` 从 `webui/cgi-bin` 读取两个产物。修改 `webui/src_backend` 后应同步更新，否则已发布的 OTA 仍会携带旧代码。使用与目标机匹配的 OpenWrt Lua 5.1 LNUM 工具链和项目已有的 `scripts/strip_lua51.py`。以下步骤只编译源码，不执行入口。

```sh
set -eu
work=$(mktemp -d)
for name in air6-voice-stream air6-voice-uld; do
    SOURCE="webui/src_backend/$name.lua" lua5.1 -e 'io.write(string.dump(assert(loadfile(os.getenv("SOURCE")))))' > "$work/$name.luac"
    python3 scripts/strip_lua51.py "$work/$name.luac" "$work/$name"
done
```

先在同版本的干净上游快照验证两个输出与仓库原产物完全相同，再用修复后的源码生成两个文件，保留原有文件模式。使用相同 LNUM 运行时执行 `lua5.1 tests/voice-fs.lua --compiled`。桌面版标准 Lua、LuaJIT 字节码与此运行时不通用。

本改动只修复文件辅助函数的加载顺序。IMS 注册、音频设备路由、蓝牙切换以及运营商端的通话建立仍需分别验证。
