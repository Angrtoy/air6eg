"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Pin,
  RefreshCw,
  Search,
  Zap,
} from "lucide-react";
import { ColorfulIcon } from "@/components/svg/ColorfulIcons";
import { Switch } from "@/components/ui/Switch";
import { type RouterTelemetry } from "@/hooks/useRouterTelemetry";
import { postAir6Api, type Air6Client } from "@/lib/air6Api";
import { useConsoleStore } from "@/store/useConsoleStore";

export function ClientsMihomoView({
  telemetry,
  onRefresh,
}: {
  telemetry: RouterTelemetry;
  onRefresh: (forceModem?: boolean) => Promise<unknown>;
}) {
  const { clientSearch, setClientSearch, showToast } = useConsoleStore();
  const { clients, clientCounts, mihomo, system } = telemetry;

  const [filterKind, setFilterKind] = useState<"all" | "wifi" | "wired">("all");
  const [activeGroupIdx, setActiveGroupIdx] = useState(0);
  const [togglingMihomo, setTogglingMihomo] = useState<"start" | "stop" | null>(
    null
  );
  const [switchingMode, setSwitchingMode] = useState<string | null>(null);
  const [testingDelay, setTestingDelay] = useState(false);
  const [switchingNode, setSwitchingNode] = useState<string | null>(null);
  const [subUrl, setSubUrl] = useState(mihomo.subUrl || "");
  const [subDirty, setSubDirty] = useState(false);
  const [showSub, setShowSub] = useState(false);
  const [savingSub, setSavingSub] = useState<"save" | "sync" | null>(null);

  useEffect(() => {
    if (!subDirty && mihomo.subUrl) {
      setSubUrl(mihomo.subUrl);
    }
  }, [mihomo.subUrl, subDirty]);

  const filteredClients = clients.filter((c) => {
    if (filterKind === "wifi" && !c.isWireless) return false;
    if (filterKind === "wired" && c.isWireless) return false;
    const q = clientSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.ip.includes(q) ||
      c.mac.toLowerCase().includes(q)
    );
  });

  const handleBindStaticIp = async (client: Air6Client) => {
    try {
      const res = await postAir6Api({
        action: "save_lan",
        subAction: "add_static",
        name: client.name,
        mac: client.mac,
        ip: client.ip,
      });
      showToast(res.message || `已为 ${client.name} 固定 IP ${client.ip}`);
      await onRefresh(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "静态绑定失败", "err");
    }
  };

  const handleToggleMihomo = async (enabled: boolean) => {
    setTogglingMihomo(enabled ? "start" : "stop");
    try {
      const res = await postAir6Api({
        action: "set_mihomo",
        subAction: "toggle",
        enabled,
      });
      await onRefresh(false);
      showToast(
        res.message ||
          (enabled ? "智能分流开启成功" : "智能分流已成功关闭")
      );
    } catch (err) {
      await onRefresh(false);
      showToast(
        err instanceof Error ? err.message : "智能分流开关操作失败",
        "err"
      );
    } finally {
      setTogglingMihomo(null);
    }
  };

  const handleModeSwitch = async (mode: "rule" | "global" | "direct") => {
    setSwitchingMode(mode);
    try {
      const res = await postAir6Api({
        action: "set_mihomo",
        subAction: "mode",
        mode,
      });
      await onRefresh(false);
      showToast(res.message || `分流模式切换成功：${mode.toUpperCase()}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "切换模式失败", "err");
    } finally {
      setSwitchingMode(null);
    }
  };

  const safeGroupIdx =
    mihomo.groups.length > 0
      ? Math.min(activeGroupIdx, mihomo.groups.length - 1)
      : 0;
  const currentGroup = mihomo.groups[safeGroupIdx];

  const handleSelectNode = async (groupName: string, nodeName: string) => {
    setSwitchingNode(nodeName);
    try {
      const res = await postAir6Api({
        action: "set_mihomo",
        subAction: "select_node",
        group: groupName,
        node: nodeName,
      });
      showToast(res.message || `已切换节点至 ${nodeName}`);
      await onRefresh(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "切换节点失败", "err");
    } finally {
      setSwitchingNode(null);
    }
  };

  const handleUrlTest = async () => {
    if (!currentGroup) return;
    setTestingDelay(true);
    try {
      const res = await postAir6Api({
        action: "set_mihomo",
        subAction: "url_test",
        group: currentGroup.name,
      });
      showToast(res.message || "已完成节点延迟测速");
      await onRefresh(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "测速失败", "err");
    } finally {
      setTestingDelay(false);
    }
  };

  const handleSaveSub = async (mode: "save" | "sync" = "save") => {
    if (mode === "save" && !subUrl.trim()) {
      showToast("订阅更新失败：请输入有效的 Clash 订阅地址", "err");
      return;
    }
    setSavingSub(mode);
    try {
      const res = await postAir6Api({
        action: "set_mihomo",
        subAction: mode === "save" ? "save_sub" : "sync_sub",
        subUrl: subUrl.trim(),
      });
      setSubDirty(false);
      await onRefresh(false);
      showToast(res.message || "订阅更新成功");
    } catch (err) {
      await onRefresh(false);
      showToast(err instanceof Error ? err.message : "订阅更新失败", "err");
    } finally {
      setSavingSub(null);
    }
  };

  const openZashboard = () => {
    const host =
      typeof window !== "undefined" &&
      window.location.hostname !== "localhost" &&
      window.location.hostname !== "127.0.0.1"
        ? window.location.hostname
        : "192.168.1.100";
    const port = mihomo.cnPort || 9090;
    const secret = encodeURIComponent(mihomo.secret || "admin");
    window.open(
      `http://${host}:${port}/ui/zashboard/#/setup?hostname=${host}&port=${port}&secret=${secret}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {/* =====================================================================
          ROW 1: 3 HARDWARE OVERVIEW CARDS (CPU/Load | RAM/Overlay | Thermals)
         ===================================================================== */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Card 1: CPU & Load */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <ColorfulIcon name="settings-chip" size={28} />
              <span className="text-[15.5px] font-extrabold text-slate-900">
                处理器与系统负载
              </span>
            </div>
            <span className="rounded-lg bg-blue-50 px-2.5 py-0.5 text-[12px] font-extrabold text-blue-700">
              运行流畅
            </span>
          </div>

          <div className="mt-3 flex items-baseline justify-between tabular-nums">
            <div className="font-mono text-[28px] font-black tracking-tight text-slate-900">
              {system.cpuPct.toFixed(1)}%
            </div>
            <span className="font-mono text-[12.5px] font-bold text-slate-500">
              4 核 Armv8 · 2.2 GHz
            </span>
          </div>

          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500"
              style={{ width: `${Math.min(100, Math.max(8, system.cpuPct))}%` }}
            />
          </div>

          <div className="mt-3 flex items-center justify-between text-[12.5px] text-slate-500">
            <span>芯片平台</span>
            <span className="font-mono font-bold text-slate-700">
              {system.soc}
            </span>
          </div>
        </div>

        {/* Card 2: Memory & eMMC Overlay */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <ColorfulIcon name="drdi-chip" size={28} />
              <span className="text-[15.5px] font-extrabold text-slate-900">
                内存与闪存空间
              </span>
            </div>
            <span className="rounded-lg bg-emerald-50 px-2.5 py-0.5 font-mono text-[12px] font-extrabold text-emerald-700">
              {system.activeSlot} 激活
            </span>
          </div>

          <div className="mt-3 flex items-baseline justify-between tabular-nums">
            <div className="font-mono text-[28px] font-black tracking-tight text-slate-900">
              {system.ramPct.toFixed(1)}%
            </div>
            <span className="font-mono text-[12.5px] font-bold text-slate-500">
              {system.ramUsedMb} / {system.ramTotalMb} MB
            </span>
          </div>

          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500"
              style={{ width: `${Math.min(100, system.ramPct)}%` }}
            />
          </div>

          <div className="mt-3 flex items-center justify-between text-[12.5px] text-slate-500">
            <span>Overlay 可用空间</span>
            <span className="font-mono font-bold text-slate-700 tabular-nums">
              {system.overlayFreeText}
            </span>
          </div>
        </div>

        {/* Card 3: Multi-Zone Thermals */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <ColorfulIcon name="spectrum" size={28} />
              <span className="text-[15.5px] font-extrabold text-slate-900">
                五温区实时传感器
              </span>
            </div>
            <span className="rounded-lg bg-emerald-50 px-2.5 py-0.5 text-[12px] font-extrabold text-emerald-700">
              散热良好
            </span>
          </div>

          <div className="mt-3 flex items-baseline justify-between tabular-nums">
            <div className="font-mono text-[28px] font-black tracking-tight text-slate-900">
              {system.temps.modemC.toFixed(1)}°C
            </div>
            <span className="text-[12.5px] font-bold text-slate-500">
              MD800 5G 基带核心
            </span>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-slate-50 px-2.5 py-1.5 text-center">
              <div className="text-[11.5px] font-medium text-slate-500">
                射频 PA
              </div>
              <div className="font-mono text-[13.5px] font-extrabold text-slate-900 tabular-nums">
                {system.temps.paC.toFixed(1)}°C
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 px-2.5 py-1.5 text-center">
              <div className="text-[11.5px] font-medium text-slate-500">
                Wi-Fi 7
              </div>
              <div className="font-mono text-[13.5px] font-extrabold text-slate-900 tabular-nums">
                {system.temps.wifiC.toFixed(1)}°C
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 px-2.5 py-1.5 text-center">
              <div className="text-[11.5px] font-medium text-slate-500">
                SoC 峰值
              </div>
              <div className="font-mono text-[13.5px] font-extrabold text-slate-900 tabular-nums">
                {system.temps.socC.toFixed(1)}°C
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          ROW 2: CONNECTED CLIENTS LIST + LIVE OPENCLASH (MIHOMO) PANEL
         ===================================================================== */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.35fr_1fr]">
        {/* Left: Connected Terminals & Static DHCP Lease Binding */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[17px] font-extrabold tracking-tight text-slate-900">
                在线终端与握手速率 ({clientCounts.total} 台在线)
              </h2>
              <p className="mt-0.5 text-[13px] font-medium text-slate-500">
                无线 {clientCounts.wireless} 台 · 有线 {clientCounts.wired} 台 ·
                支持一键为终端绑定固定内网 IP
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-xl bg-slate-100 p-1 text-[12px] font-bold">
                {[
                  { k: "all", lbl: "全部" },
                  { k: "wifi", lbl: "无线" },
                  { k: "wired", lbl: "有线" },
                ].map((f) => (
                  <button
                    key={f.k}
                    type="button"
                    onClick={() =>
                      setFilterKind(f.k as "all" | "wifi" | "wired")
                    }
                    className={`cursor-pointer rounded-lg px-2.5 py-1 transition ${
                      filterKind === f.k
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {f.lbl}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  placeholder="搜索名称 / IP / MAC"
                  className="w-[170px] rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-[12.5px] font-medium text-slate-800 outline-none focus:border-indigo-500 focus:bg-white sm:w-[190px]"
                />
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-3">
            {filteredClients.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 py-12 text-center text-[13.5px] font-semibold text-slate-500">
                暂无匹配的在线终端设备
              </div>
            ) : (
              filteredClients.map((client) => (
                <div
                  key={client.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/75 px-4 py-3.5 transition hover:border-slate-200 hover:bg-slate-50"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <ColorfulIcon
                      name={
                        client.kind === "macbook"
                          ? "devices"
                          : client.kind === "iphone"
                            ? "wifi7"
                            : client.kind === "ipad"
                              ? "wifi-5g"
                              : "mihomo-shield"
                      }
                      size={38}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[15px] font-extrabold text-slate-900">
                          {client.name}
                        </span>
                        <span
                          className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[11.5px] font-bold ${
                            client.badgeColor === "purple"
                              ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/70"
                              : client.badgeColor === "emerald"
                                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70"
                                : "bg-sky-50 text-sky-700 ring-1 ring-sky-200/70"
                          }`}
                        >
                          {client.badge}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[12px] font-medium text-slate-500 tabular-nums">
                        <span className="font-bold text-slate-700">
                          {client.ip}
                        </span>
                        <span>·</span>
                        <span>{client.mac}</span>
                        <span>·</span>
                        <span>{client.rssi}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/80 px-3 py-1 text-right tabular-nums">
                      <div className="text-[10.5px] font-bold text-emerald-700">
                        物理层握手
                      </div>
                      <div className="font-mono text-[13px] font-extrabold text-emerald-800">
                        {client.phyTxMbps} Mbps
                      </div>
                    </div>

                    {client.isStatic ? (
                      <span className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[12px] font-bold text-slate-600">
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span>已固定</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleBindStaticIp(client)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50/75 px-2.5 py-2 text-[12px] font-bold text-indigo-700 transition hover:bg-indigo-100"
                        title="在 DHCP 中绑定此设备的静态 IP"
                      >
                        <Pin className="h-3.5 w-3.5" />
                        <span>固定 IP</span>
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Right: Real Mihomo Firmware Control & Subscription Panel */}
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
          <div>
            {/* Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <ColorfulIcon name="mihomo-shield" size={32} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-[16px] font-extrabold whitespace-nowrap text-slate-900">
                      智能分流中心 (Mihomo)
                    </h2>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-extrabold whitespace-nowrap ${
                        togglingMihomo !== null || mihomo.starting
                          ? "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
                          : mihomo.running
                            ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                            : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {togglingMihomo === "start"
                        ? "启动校验中..."
                        : togglingMihomo === "stop"
                          ? "停止中..."
                          : mihomo.starting
                            ? "加载中..."
                            : mihomo.running
                              ? "运行中"
                              : "已关闭"}
                    </span>
                  </div>
                  <p className="truncate font-mono text-[12px] font-medium text-slate-500">
                    系统固件内核 · 端口 :{mihomo.cnPort} · 已加载{" "}
                    {mihomo.nodeCount} 节点
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={openZashboard}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[12px] font-bold text-slate-700 transition hover:bg-slate-100"
                >
                  <span>Zashboard</span>
                  <ExternalLink className="h-3.5 w-3.5 text-indigo-600" />
                </button>
                <Switch
                  checked={
                    togglingMihomo === "start"
                      ? true
                      : togglingMihomo === "stop"
                        ? false
                        : mihomo.enabled
                  }
                  disabled={togglingMihomo !== null}
                  onCheckedChange={handleToggleMihomo}
                />
              </div>
            </div>

            {/* Rule / Global / Direct Mode Switcher */}
            <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
              {[
                { key: "rule", label: "规则分流 (Rule)" },
                { key: "global", label: "全局代理 (Global)" },
                { key: "direct", label: "纯净直连 (Direct)" },
              ].map((m) => {
                const active = mihomo.mode === m.key;
                const isBusy = switchingMode === m.key;
                return (
                  <button
                    key={m.key}
                    type="button"
                    disabled={!mihomo.running || switchingMode !== null}
                    onClick={() =>
                      handleModeSwitch(m.key as "rule" | "global" | "direct")
                    }
                    className={`cursor-pointer rounded-lg py-2 text-[12.5px] font-extrabold transition disabled:opacity-50 ${
                      active
                        ? "bg-white text-indigo-700 shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {isBusy ? "切换中..." : m.label}
                  </button>
                );
              })}
            </div>

            {/* Policy Group Tabs & Real Nodes (Wrapped cleanly so zero group names clip) */}
            {mihomo.running && mihomo.groups.length > 0 ? (
              <div className="mt-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  {mihomo.groups.map((g, idx) => (
                    <button
                      key={g.name}
                      type="button"
                      onClick={() => setActiveGroupIdx(idx)}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 text-[12px] font-bold whitespace-nowrap transition ${
                        idx === safeGroupIdx
                          ? "bg-indigo-600 text-white shadow-2xs"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                      }`}
                    >
                      {g.name}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={handleUrlTest}
                    disabled={testingDelay}
                    className="ml-auto inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11.5px] font-extrabold whitespace-nowrap text-emerald-700 hover:bg-emerald-100 disabled:opacity-60"
                  >
                    <Zap
                      className={`h-3 w-3 ${testingDelay ? "animate-pulse" : ""}`}
                    />
                    <span>{testingDelay ? "测速中..." : "延迟测速"}</span>
                  </button>
                </div>

                {currentGroup && (
                  <div className="mt-2.5 flex max-h-[215px] flex-col gap-1.5 overflow-y-auto pr-1">
                    {currentGroup.type !== "Selector" && (
                      <div className="rounded-lg bg-amber-50/80 px-3 py-1.5 text-[11.5px] font-semibold text-amber-800">
                        当前为自动测速策略组 ({currentGroup.type})，由内核实时优选最低延迟节点
                      </div>
                    )}
                    {currentGroup.candidates.map((cand) => {
                      const selected = currentGroup.now === cand.name;
                      const isSwitching = switchingNode === cand.name;
                      const isAutoGroup = currentGroup.type !== "Selector";
                      return (
                        <button
                          key={cand.name}
                          type="button"
                          onClick={() =>
                            handleSelectNode(currentGroup.name, cand.name)
                          }
                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left transition ${
                            selected
                              ? "border-indigo-300 bg-indigo-50/75"
                              : "border-slate-100 bg-slate-50/70 hover:border-slate-200"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                selected ? "bg-indigo-600" : "bg-slate-300"
                              }`}
                            />
                            <span className="truncate text-[13px] font-bold text-slate-800">
                              {cand.name}
                            </span>
                          </div>
                          <span
                            className={`shrink-0 font-mono text-[12px] font-extrabold tabular-nums ${
                              cand.delay > 0 && cand.delay < 180
                                ? "text-emerald-600"
                                : cand.delay >= 180
                                  ? "text-amber-600"
                                  : "text-slate-400"
                            }`}
                          >
                            {isSwitching
                              ? "切换中..."
                              : cand.delay > 0
                                ? `${cand.delay} ms`
                                : selected
                                  ? isAutoGroup
                                    ? "自动优选"
                                    : "当前生效"
                                  : isAutoGroup
                                    ? "自动备选"
                                    : "切换"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-[13px] font-semibold text-slate-500">
                {togglingMihomo === "start" || mihomo.starting
                  ? "分流内核启动并校验规则集中（约需 10~15 秒），请稍候..."
                  : togglingMihomo === "stop"
                    ? "分流内核关闭并恢复运营商直连 DNS 中..."
                    : "智能分流引擎已关闭，内网流量与 DNS 全部纯净直连"}
              </div>
            )}
          </div>

          {/* Native Firmware Subscription Manager */}
          <div className="mt-4 border-t border-slate-100 pt-4">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[12.5px] font-bold text-slate-700">
              <span>Clash 节点订阅地址 ({mihomo.subName})</span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleSaveSub("sync")}
                  disabled={savingSub !== null}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11.5px] font-bold text-indigo-600 hover:text-indigo-800 disabled:opacity-50"
                  title="重新从当前固件订阅地址拉取并校验节点"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${
                      savingSub === "sync" ? "animate-spin" : ""
                    }`}
                  />
                  <span>
                    {savingSub === "sync" ? "校验拉取中..." : "刷新固件节点"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSub((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11.5px] text-slate-500 hover:text-slate-800"
                >
                  {showSub ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      <span>隐藏链接</span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" />
                      <span>查看/修改</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex gap-2">
              <input
                type={showSub ? "text" : "password"}
                value={subUrl}
                onChange={(e) => {
                  setSubDirty(true);
                  setSubUrl(e.target.value);
                }}
                placeholder="https:// 订阅地址 (支持 Base64 / Clash YAML)"
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[12.5px] font-semibold text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
              />
              <button
                type="button"
                onClick={() => handleSaveSub("save")}
                disabled={savingSub !== null}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-3.5 py-2 text-[12.5px] font-bold whitespace-nowrap text-white shadow-2xs transition hover:opacity-95 disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    savingSub === "save" ? "animate-spin" : ""
                  }`}
                />
                <span>
                  {savingSub === "save" ? "校验更新中..." : "保存并更新"}
                </span>
              </button>
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11.5px] font-semibold text-slate-500 tabular-nums">
              <span>
                固件有效节点:{" "}
                <strong className="text-emerald-700">
                  {mihomo.nodeCount} 个
                </strong>{" "}
                · 同步时间: {mihomo.subUpdatedAt}
              </span>
              {mihomo.subTotalGb > 0 && (
                <span>
                  流量 {mihomo.subUsedGb} / {mihomo.subTotalGb} GB
                  {mihomo.subExpireStr ? ` · 到期 ${mihomo.subExpireStr}` : ""}
                </span>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
