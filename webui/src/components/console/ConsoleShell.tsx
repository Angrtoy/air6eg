"use client";

import React, { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import {
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Mail,
  Network,
  PhoneCall,
  Power,
  RefreshCw,
  Wifi,
  WifiOff,
} from "lucide-react";
import { MimoSignalBars } from "@/components/svg/ConsoleVisuals";
import { OverviewView } from "@/components/views/OverviewView";
import { WifiSettingsView } from "@/components/views/WifiSettingsView";
import { RfSmsView } from "@/components/views/RfSmsView";
import { ClientsMihomoView } from "@/components/views/ClientsMihomoView";
import { AdvancedSettingsView } from "@/components/views/AdvancedSettingsView";
import { useRouterTelemetry } from "@/hooks/useRouterTelemetry";
import {
  loginAir6Console,
  logoutAir6Console,
  postAir6Api,
} from "@/lib/air6Api";
import {
  useConsoleStore,
  type AdvSubMenu,
  type NavTab,
  type RfSubTab,
} from "@/store/useConsoleStore";

const queryClient = new QueryClient();

function SimCardIcon({
  active = true,
  syncing = false,
}: {
  active?: boolean;
  syncing?: boolean;
}) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={
        syncing
          ? "text-slate-400"
          : active
            ? "text-emerald-600"
            : "text-rose-500"
      }
    >
      <path d="M6 3h8l4 4v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" />
      <rect x="8.5" y="11" width="7" height="6" rx="1" />
    </svg>
  );
}

function computeLiveSignalBars(
  isLive: boolean,
  simReady: boolean,
  radioOn: boolean,
  registered: boolean,
  rsrp: number,
  sinr: number,
  apiBars?: number
): number {
  if (!isLive || !simReady || !radioOn || !registered) return 0;
  if (!rsrp || rsrp >= 0 || rsrp < -140) {
    return typeof apiBars === "number"
      ? Math.max(0, Math.min(5, Math.round(apiBars)))
      : 0;
  }
  let bars = 1;
  if (rsrp >= -80) bars = 5;
  else if (rsrp >= -90) bars = 4;
  else if (rsrp >= -100) bars = 3;
  else if (rsrp >= -110) bars = 2;
  else bars = 1;
  if (sinr < -2 && bars > 1) bars -= 1;
  return bars;
}

function getSignalBarColor(isLive: boolean, registered: boolean, bars: number): string {
  if (!isLive || !registered || bars <= 0) return "#CBD5E1";
  if (bars >= 4) return "#10B981";
  if (bars === 3) return "#10B981";
  if (bars === 2) return "#F59E0B";
  return "#F43F5E";
}

/**
 * Official SoftBank Brand Logo (Double Horizontal Bars "=" + SoftBank Wordmark)
 */
function SoftBankBrandLogo() {
  return (
    <div className="flex items-center gap-2">
      <svg
        width="23"
        height="17"
        viewBox="0 0 24 18"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="sbSilverBar" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#94A3B8" />
            <stop offset="50%" stopColor="#CBD5E1" />
            <stop offset="100%" stopColor="#64748B" />
          </linearGradient>
        </defs>
        <rect
          x="1"
          y="2.5"
          width="22"
          height="4.5"
          rx="1.2"
          fill="url(#sbSilverBar)"
        />
        <rect
          x="1"
          y="10.5"
          width="22"
          height="4.5"
          rx="1.2"
          fill="url(#sbSilverBar)"
        />
      </svg>
      <span className="font-sans text-[18px] font-black tracking-tight whitespace-nowrap text-slate-900 sm:text-[21px]">
        SoftBank
      </span>
    </div>
  );
}

function AdminLoginGate({ onLoggedIn }: { onLoggedIn: () => Promise<unknown> }) {
  const [pwd, setPwd] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pwd.trim()) {
      setErrMsg("请输入管理员登录密码");
      return;
    }
    setBusy(true);
    setErrMsg(null);
    try {
      await loginAir6Console(pwd);
      setPwd("");
      await onLoggedIn();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : "密码验证失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F4F6F9] px-4 py-10 text-slate-900 antialiased">
      <div className="w-full max-w-[410px] rounded-3xl border border-slate-200/90 bg-white p-7 shadow-[0_12px_40px_-10px_rgba(15,23,42,0.09)] sm:p-8">
        <div className="flex flex-col items-center text-center">
          <SoftBankBrandLogo />
          <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-0.5 font-mono text-[11.5px] font-bold text-slate-600">
            <span>Air6 5G CPE Pro</span>
            <span className="text-slate-300">·</span>
            <span>管理控制台</span>
          </div>
          <h1 className="mt-4 text-[19px] font-extrabold tracking-tight text-slate-900">
            管理员安全登录
          </h1>
          <p className="mt-1 text-[12.5px] font-medium text-slate-500">
            设备已启用管理密码保护，请输入后台管理员密码继续访问
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-3.5">
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-[12px] font-bold text-slate-600">
              <KeyRound className="h-3.5 w-3.5 text-indigo-600" />
              <span>管理员密码</span>
            </label>
            <div className="relative">
              <input
                type={showPwd ? "text" : "password"}
                autoFocus
                value={pwd}
                onChange={(e) => setPwd(e.target.value)}
                placeholder="输入后台管理员密码"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-10 pl-3.5 font-mono text-[14px] font-bold text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white"
              />
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setShowPwd((v) => !v)}
                className="absolute inset-y-0 right-2.5 inline-flex cursor-pointer items-center text-slate-400 hover:text-slate-600"
              >
                {showPwd ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {errMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50/90 px-3.5 py-2 text-[12px] font-bold text-rose-700">
              {errMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="mt-1 inline-flex w-full cursor-pointer items-center justify-center rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 py-2.5 text-[13.5px] font-extrabold text-white shadow-[0_4px_14px_rgba(37,99,235,0.24)] transition hover:opacity-95 disabled:opacity-60"
          >
            {busy ? "正在验证身份..." : "进入管理控制台"}
          </button>
        </form>
      </div>
    </div>
  );
}

function ConsoleInner() {
  const {
    activeTab,
    setActiveTab,
    setRfSubTab,
    setAdvSubMenu,
    toastMessage,
    toastKind,
    authRequired,
    showToast,
  } = useConsoleStore();
  const { data: telemetry, refreshNow } = useRouterTelemetry();
  const [manualSpin, setManualSpin] = React.useState(false);
  const [rebootModalOpen, setRebootModalOpen] = useState(false);
  const [rebooting, setRebooting] = useState(false);

  const handleManualRefresh = async () => {
    setManualSpin(true);
    try {
      await refreshNow(true);
    } finally {
      setTimeout(() => setManualSpin(false), 500);
    }
  };

  const handleConfirmReboot = async () => {
    setRebooting(true);
    try {
      const res = await postAir6Api({
        action: "system_action",
        subAction: "reboot_router",
      });
      setRebootModalOpen(false);
      showToast(
        res.message || "重启指令已下发，路由器将在约 60 秒后恢复连接"
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "重启指令下发失败",
        "err"
      );
    } finally {
      setRebooting(false);
    }
  };

  useEffect(() => {
    if (!rebootModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !rebooting) {
        setRebootModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [rebootModalOpen, rebooting]);

  const handleLogout = async () => {
    await logoutAir6Console();
    showToast("已安全退出管理后台");
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get("tab") as NavTab | null;
    const subParam = params.get("sub");
    if (
      tabParam &&
      ["dashboard", "wifi", "rf", "mihomo", "bandlock"].includes(tabParam)
    ) {
      setActiveTab(tabParam);
    }
    if (subParam) {
      if (
        subParam === "metrics" ||
        subParam === "scanner" ||
        subParam === "sms" ||
        subParam === "call"
      ) {
        setRfSubTab(subParam as RfSubTab);
      } else if (
        ["mobile", "lan", "firewall", "at", "system"].includes(subParam)
      ) {
        setAdvSubMenu(subParam as AdvSubMenu);
      }
    }
  }, [setActiveTab, setRfSubTab, setAdvSubMenu]);

  const activeCallCnt = telemetry.telephonySummary?.activeCallCount || 0;
  const totalRfBadge =
    telemetry.system.unreadSms + activeCallCnt > 0
      ? telemetry.system.unreadSms + activeCallCnt
      : undefined;

  const navTabs: { key: NavTab; label: string; badge?: number }[] = [
    { key: "dashboard", label: "首页" },
    { key: "wifi", label: "Wi-Fi 7 设置" },
    {
      key: "rf",
      label: "蜂窝与短信",
      badge: totalRfBadge,
    },
    { key: "mihomo", label: "终端与分流" },
    { key: "bandlock", label: "高级设置" },
  ];

  const ipv4Short = telemetry.modem.wanIpv4
    ? telemetry.modem.wanIpv4.split("/")[0]
    : "待分配";

  const hasRealRsrp =
    telemetry.isLive &&
    telemetry.modem.registered &&
    telemetry.modem.rsrp < 0 &&
    telemetry.modem.rsrp >= -140;

  const liveBars = computeLiveSignalBars(
    telemetry.isLive,
    telemetry.modem.simReady,
    telemetry.modem.radioOn,
    telemetry.modem.registered,
    telemetry.modem.rsrp,
    telemetry.modem.sinr,
    telemetry.modem.signalBars
  );
  const sigColor = getSignalBarColor(
    telemetry.isLive,
    telemetry.modem.registered,
    liveBars
  );

  const anyWifiEnabled =
    telemetry.wifi.bands.b5g.enabled ||
    telemetry.wifi.bands.b24g.enabled ||
    telemetry.wifi.bands.b6g.enabled;
  const enabledWifiNames = [
    telemetry.wifi.bands.b5g.enabled ? "5GHz" : null,
    telemetry.wifi.bands.b24g.enabled ? "2.4GHz" : null,
    telemetry.wifi.bands.b6g.enabled ? "6GHz" : null,
  ]
    .filter(Boolean)
    .join("/");

  if (authRequired) {
    return <AdminLoginGate onLoggedIn={() => refreshNow(true)} />;
  }

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-slate-900 antialiased selection:bg-indigo-500 selection:text-white">
      {/* =====================================================================
          TOP HEADER BAR (SoftBank Air6 5G CPE Pro | RG620T-CN · OpenWrt 23.05)
         ===================================================================== */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        {/* Row 1: Brand Title & Live Carrier / System Status */}
        <div className="mx-auto flex h-14 max-w-[1220px] items-center justify-between gap-3 px-4 sm:px-6">
          {/* Left: SoftBank Wordmark + Model Name */}
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveTab("dashboard")}
              className="cursor-pointer"
            >
              <SoftBankBrandLogo />
            </button>
            <span className="hidden h-4 w-[1.5px] bg-slate-200 sm:inline-block" />
            <span className="hidden truncate text-[15px] font-bold tracking-tight text-slate-800 sm:inline">
              Air6 5G CPE Pro{" "}
              <span className="mx-1 text-slate-300">|</span>{" "}
              <span className="font-mono text-[13.5px] font-semibold text-slate-500">
                RG620T-CN · MT6990
              </span>
            </span>
          </div>

          {/* Right: Genuine Live Carrier, Signal RSRP, Wi-Fi 7, SIM/VoNR, Unread SMS, Refresh */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <span className="hidden text-[13.5px] font-extrabold whitespace-nowrap text-slate-800 md:inline">
              {telemetry.modem.operator}
            </span>
            <span
              className={`hidden rounded-md px-2 py-0.5 font-mono text-[11px] font-extrabold tracking-wide whitespace-nowrap text-white shadow-2xs sm:inline-block ${
                telemetry.isLive && telemetry.modem.registered
                  ? "bg-emerald-600"
                  : "bg-slate-400"
              }`}
            >
              {telemetry.modem.badge}
            </span>

            {/* Live Hardware Status Icons: 0~5 Signal Bars, Wi-Fi, SIM */}
            <div className="flex items-center gap-2 px-1 sm:gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setActiveTab("rf");
                  setRfSubTab("metrics");
                }}
                className="inline-flex cursor-pointer items-center rounded-md p-1 transition hover:bg-slate-100"
                title={
                  hasRealRsrp
                    ? `蜂窝信号: ${liveBars}/5 格 (${telemetry.modem.band} · RSRP ${telemetry.modem.rsrp} dBm · SINR ${telemetry.modem.sinr.toFixed(1)} dB)`
                    : "无蜂窝信号或正在搜网（点击查看详情）"
                }
              >
                <MimoSignalBars color={sigColor} level={liveBars} />
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("wifi")}
                className="hidden cursor-pointer items-center rounded-md p-1 transition hover:bg-slate-100 sm:inline-flex"
                title={
                  anyWifiEnabled
                    ? `Wi-Fi 已开启 (${enabledWifiNames}) · 在线无线终端 ${telemetry.clientCounts.wireless} 台`
                    : "Wi-Fi 已关闭（点击进入无线设置）"
                }
              >
                {anyWifiEnabled ? (
                  <Wifi className="h-[17px] w-[17px] text-slate-600" />
                ) : (
                  <WifiOff className="h-[17px] w-[17px] text-slate-400" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("bandlock");
                  setAdvSubMenu("lan");
                }}
                className="hidden cursor-pointer items-center rounded-md p-1 transition hover:bg-slate-100 sm:inline-flex"
                title={`有线 LAN 口: ${telemetry.lan.ports
                  .map((p) => `${p.name} ${p.linkUp ? p.speedText : p.enabled ? "未插线" : "已关闭"}`)
                  .join(" · ")}（点击进入 LAN 口管理）`}
              >
                <Network
                  className={`h-[16.5px] w-[16.5px] ${
                    !telemetry.lan.switchInfo.chipHealthy
                      ? "text-rose-500"
                      : telemetry.lan.ports.some((p) => p.healthLevel === "warn")
                        ? "text-amber-500"
                        : telemetry.lan.ports.some((p) => p.linkUp)
                          ? "text-emerald-600"
                          : "text-slate-400"
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("rf");
                  setRfSubTab("call");
                }}
                className="hidden cursor-pointer items-center rounded-md p-1 transition hover:bg-slate-100 sm:inline-flex"
                title={`SIM 卡: ${telemetry.modem.simStatus}（点击进入蜂窝与通话）`}
              >
                <SimCardIcon
                  active={telemetry.modem.simReady}
                  syncing={!telemetry.isLive}
                />
              </button>
            </div>

            {activeCallCnt > 0 && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab("rf");
                  setRfSubTab("call");
                }}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12px] font-extrabold whitespace-nowrap transition ${
                  telemetry.telephonySummary.hasIncoming
                    ? "animate-pulse border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                    : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                }`}
                title="点击进入语音通话中心"
              >
                <PhoneCall className="h-3.5 w-3.5" />
                <span>{telemetry.telephonySummary.primaryStateLabel}</span>
              </button>
            )}

            {telemetry.system.unreadSms > 0 && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab("rf");
                  setRfSubTab("sms");
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[12px] font-extrabold whitespace-nowrap text-rose-700 transition hover:bg-rose-100 sm:px-2.5"
                title="查看未读短信"
              >
                <Mail className="h-3.5 w-3.5" />
                <span className="font-mono">{telemetry.system.unreadSms}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleManualRefresh}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200/90 bg-slate-50 px-2.5 py-1 text-[12px] font-bold whitespace-nowrap text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50/60 hover:text-indigo-700 sm:text-[12.5px]"
              title="立即同步基带与系统状态"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-slate-500 ${
                  manualSpin ? "animate-spin text-indigo-600" : ""
                }`}
              />
              <span className="hidden sm:inline">同步状态</span>
            </button>

            <button
              type="button"
              onClick={() => setRebootModalOpen(true)}
              disabled={rebooting}
              aria-label="重启路由器"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-200/80 bg-rose-50/75 px-2.5 py-1 text-[12px] font-bold whitespace-nowrap text-rose-700 transition hover:border-rose-300 hover:bg-rose-100/80 disabled:opacity-60 sm:text-[12.5px]"
              title="重启 SoftBank Air6 路由器"
            >
              <Power className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">重启</span>
            </button>

            {telemetry.system.hasAdminPassword && (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200/90 bg-white px-2.5 py-1 text-[12px] font-bold whitespace-nowrap text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                title="安全退出管理后台登录状态"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">退出</span>
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Modern Horizontal Navigation Bar */}
        <div className="border-t border-slate-100 bg-slate-50/75">
          <div className="mx-auto flex h-12 max-w-[1220px] items-center justify-between gap-3 px-4 sm:px-6">
            <nav className="flex flex-1 items-center gap-1.5 overflow-x-auto py-1 sm:gap-2.5">
              {navTabs.map((tab) => {
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={
                      isActive
                        ? "relative flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 text-[13.5px] font-extrabold whitespace-nowrap text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] transition-all sm:min-w-[118px] sm:px-5"
                        : "relative flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 text-[13.5px] font-bold whitespace-nowrap text-slate-600 transition-all hover:bg-slate-200/60 hover:text-slate-900 sm:min-w-[118px] sm:px-5"
                    }
                  >
                    <span>{tab.label}</span>
                    {tab.badge && (
                      <span
                        className={`rounded-full px-1.5 py-0.2 font-mono text-[10.5px] font-extrabold ${
                          isActive
                            ? "bg-white/25 text-white"
                            : "bg-rose-500 text-white"
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="hidden shrink-0 items-center gap-2.5 lg:flex">
              <div className="flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-3 py-1 font-mono text-[11.5px] font-bold whitespace-nowrap text-slate-600 shadow-2xs tabular-nums">
                <span className="h-2 w-2 rounded-full bg-indigo-500" />
                <span>Wi-Fi 握手: {telemetry.wifi.maxPhyMbps} Mbps</span>
              </div>
              <div className="flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-3 py-1 font-mono text-[11.5px] font-bold whitespace-nowrap text-slate-600 shadow-2xs tabular-nums">
                <span
                  className={`h-2 w-2 rounded-full ${
                    telemetry.mihomo.running ? "bg-emerald-500" : "bg-sky-500"
                  }`}
                />
                <span>
                  {telemetry.modem.wanIface}: {ipv4Short} ·{" "}
                  {telemetry.mihomo.running ? "分流开启" : "直连"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* =====================================================================
          MAIN CONTENT CONTAINER
         ===================================================================== */}
      <main className="mx-auto max-w-[1220px] px-4 py-5 sm:px-6">
        {activeTab === "dashboard" && <OverviewView telemetry={telemetry} />}
        {activeTab === "wifi" && (
          <WifiSettingsView telemetry={telemetry} onRefresh={refreshNow} />
        )}
        {activeTab === "rf" && (
          <RfSmsView telemetry={telemetry} onRefresh={refreshNow} />
        )}
        {activeTab === "mihomo" && (
          <ClientsMihomoView telemetry={telemetry} onRefresh={refreshNow} />
        )}
        {activeTab === "bandlock" && (
          <AdvancedSettingsView telemetry={telemetry} onRefresh={refreshNow} />
        )}
      </main>

      {/* Global Reboot Confirmation Modal */}
      <AnimatePresence>
        {rebootModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              if (!rebooting) setRebootModalOpen(false);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 px-4 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[400px] rounded-2xl border border-slate-200/90 bg-white p-6 shadow-2xl"
            >
              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 ring-1 ring-rose-200/80">
                  <Power className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[16px] font-extrabold text-slate-900">
                    确认重启 Air6 路由器？
                  </h3>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed font-medium text-slate-600">
                    重启过程约需 45~60 秒，期间所有 Wi-Fi 7 与有线网络将短暂断开，完成后自动恢复联网。您已保存的配置与锁频设置不会丢失。
                  </p>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={rebooting}
                  onClick={() => setRebootModalOpen(false)}
                  className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-[13px] font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={rebooting}
                  onClick={handleConfirmReboot}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-[13px] font-extrabold text-white shadow-xs transition hover:bg-rose-700 disabled:opacity-60"
                >
                  <Power className="h-3.5 w-3.5" />
                  <span>{rebooting ? "正在下发重启..." : "确认立即重启"}</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Interactive Feedback Toast */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            className="fixed right-6 bottom-6 z-50 flex max-w-[420px] items-center gap-2.5 rounded-xl border border-slate-700 bg-slate-900/95 px-4 py-2.5 text-[13px] font-bold text-white shadow-xl backdrop-blur-md"
          >
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                toastKind === "err"
                  ? "bg-rose-400 shadow-[0_0_8px_#F43F5E]"
                  : "bg-emerald-400 shadow-[0_0_8px_#10B981]"
              }`}
            />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function ConsoleShell() {
  return (
    <QueryClientProvider client={queryClient}>
      <ConsoleInner />
    </QueryClientProvider>
  );
}
