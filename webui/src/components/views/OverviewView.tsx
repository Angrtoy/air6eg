"use client";

import React, { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, ChevronRight, KeyRound } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { ColorfulIcon } from "@/components/svg/ColorfulIcons";
import { type RouterTelemetry } from "@/hooks/useRouterTelemetry";
import { fetchAir6Telemetry, postAir6Api } from "@/lib/air6Api";
import { useConsoleStore } from "@/store/useConsoleStore";

/**
 * Modern Vector 5G-A Base Station Tower
 */
function ModernBaseStationSvg() {
  return (
    <svg
      width="114"
      height="126"
      viewBox="0 0 120 136"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="block"
    >
      <defs>
        <linearGradient id="towerMastGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#64748B" />
        </linearGradient>
        <linearGradient id="waveInner" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#0EA5E9" />
        </linearGradient>
        <linearGradient id="waveOuter" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#6366F1" stopOpacity="0.35" />
        </linearGradient>
        <radialGradient id="towerBaseGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#0EA5E9" stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse cx="60" cy="122" rx="42" ry="9" fill="url(#towerBaseGlow)" />
      <ellipse
        cx="60"
        cy="122"
        rx="28"
        ry="5"
        fill="#F1F5F9"
        stroke="#CBD5E1"
        strokeWidth="1.2"
      />

      {/* Concentric Left Radio Waves */}
      <path
        d="M39 24C29 33 29 49 39 58"
        stroke="url(#waveInner)"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M29 17C15 30 15 52 29 65"
        stroke="url(#waveOuter)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M20 10C2 27 2 55 20 72"
        stroke="#94A3B8"
        strokeOpacity="0.45"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Concentric Right Radio Waves */}
      <path
        d="M81 24C91 33 91 49 81 58"
        stroke="url(#waveInner)"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M91 17C105 30 105 52 91 65"
        stroke="url(#waveOuter)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M100 10C118 27 118 55 100 72"
        stroke="#94A3B8"
        strokeOpacity="0.45"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Structural Steel Lattice Mast */}
      <path
        d="M60 44L38 121H82L60 44Z"
        fill="#F8FAFC"
        fillOpacity="0.7"
        stroke="url(#towerMastGrad)"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <line
        x1="60"
        y1="44"
        x2="60"
        y2="121"
        stroke="#475569"
        strokeWidth="2"
      />
      <path
        d="M52 68L68 86M68 68L52 86M47 86L73 105M73 86L47 105M42 105L78 121M78 105L42 121"
        stroke="#64748B"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <line x1="52" y1="68" x2="68" y2="68" stroke="#334155" strokeWidth="2" />
      <line x1="47" y1="86" x2="73" y2="86" stroke="#334155" strokeWidth="2" />
      <line x1="42" y1="105" x2="78" y2="105" stroke="#334155" strokeWidth="2" />

      {/* 64T64R Massive MIMO AAU Panels */}
      <rect
        x="43"
        y="34"
        width="8"
        height="19"
        rx="2.5"
        fill="#FFFFFF"
        stroke="#475569"
        strokeWidth="1.6"
      />
      <rect
        x="69"
        y="34"
        width="8"
        height="19"
        rx="2.5"
        fill="#FFFFFF"
        stroke="#475569"
        strokeWidth="1.6"
      />
      <rect
        x="53"
        y="29"
        width="14"
        height="24"
        rx="3.5"
        fill="#FFFFFF"
        stroke="#1E293B"
        strokeWidth="2"
      />
      <rect x="57" y="34" width="6" height="10" rx="1.5" fill="#10B981" />

      {/* Top Emitter Sphere */}
      <circle
        cx="60"
        cy="21"
        r="5.5"
        fill="#10B981"
        stroke="#FFFFFF"
        strokeWidth="2"
      />
    </svg>
  );
}

/**
 * Photorealistic Vector 3D SoftBank Air Terminal 6 (Air6) White Cylinder Router
 */
function SoftBankAir6CylinderCpeSvg() {
  return (
    <svg
      width="124"
      height="136"
      viewBox="0 0 136 156"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="block"
    >
      <defs>
        <linearGradient id="air6BodyGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#E2E8F0" />
          <stop offset="18%" stopColor="#F8FAFC" />
          <stop offset="46%" stopColor="#FFFFFF" />
          <stop offset="78%" stopColor="#F1F5F9" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </linearGradient>
        <linearGradient id="air6TopGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#E2E8F0" />
        </linearGradient>
        <radialGradient id="air6BaseAmbient" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.42" />
          <stop offset="55%" stopColor="#38BDF8" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
        </radialGradient>
        <filter id="air6DropShadow" x="-20%" y="-10%" width="140%" height="130%">
          <feDropShadow
            dx="0"
            dy="8"
            stdDeviation="7"
            floodColor="#0F172A"
            floodOpacity="0.10"
          />
        </filter>
      </defs>

      <ellipse cx="68" cy="138" rx="52" ry="13" fill="url(#air6BaseAmbient)" />
      <ellipse
        cx="68"
        cy="135"
        rx="38"
        ry="8.5"
        fill="rgba(14, 165, 233, 0.20)"
      />

      <g filter="url(#air6DropShadow)">
        <path
          d="M32 124 C32 131, 104 131, 104 124 L102 131 C102 137.5, 34 137.5, 34 131 Z"
          fill="#94A3B8"
        />
        <path
          d="M34 130 C34 136.5, 102 136.5, 102 130"
          stroke="#38BDF8"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M30 22 L32 124 C32 132, 104 132, 104 124 L106 22 Z"
          fill="url(#air6BodyGrad)"
          stroke="#CBD5E1"
          strokeWidth="1"
        />
        <ellipse
          cx="68"
          cy="22"
          rx="38"
          ry="8.5"
          fill="url(#air6TopGrad)"
          stroke="#CBD5E1"
          strokeWidth="1"
        />
        <ellipse
          cx="68"
          cy="22"
          rx="29"
          ry="5.8"
          fill="#F1F5F9"
          stroke="#E2E8F0"
          strokeWidth="0.9"
        />
      </g>

      <path
        d="M46 31 L47 123"
        stroke="rgba(255,255,255,0.9)"
        strokeWidth="3"
        strokeLinecap="round"
      />

      <rect x="44" y="42" width="6.5" height="1.6" rx="0.5" fill="#94A3B8" />
      <rect x="44" y="45" width="6.5" height="1.6" rx="0.5" fill="#94A3B8" />
      <text
        x="53"
        y="46.8"
        textAnchor="start"
        fill="#64748B"
        className="font-sans text-[8.5px] font-black tracking-[0.03em]"
      >
        SoftBank
      </text>

      <circle cx="68" cy="76" r="1.5" fill="#10B981" />
      <circle cx="68" cy="82" r="1.5" fill="#10B981" />
      <circle cx="68" cy="88" r="1.5" fill="#0EA5E9" />
      <circle cx="68" cy="94" r="1.5" fill="#10B981" />

      <circle
        cx="68"
        cy="110"
        r="7.5"
        fill="#FFFFFF"
        stroke="#E2E8F0"
        strokeWidth="1.2"
      />
      <circle
        cx="68"
        cy="110"
        r="5.2"
        fill="none"
        stroke="#0EA5E9"
        strokeWidth="2"
      />
      <circle cx="68" cy="110" r="2" fill="#38BDF8" fillOpacity="0.4" />
    </svg>
  );
}

/**
 * Symmetrical Wan Dual-Direction Stream Bridge
 */
function WanSpeedBridge({
  dlMbps,
  ulMbps,
  wanIface,
}: {
  dlMbps: number;
  ulMbps: number;
  wanIface: string;
}) {
  return (
    <div className="flex w-full flex-col items-center justify-center px-1 lg:-mt-7">
      <span className="mb-1.5 rounded-full border border-sky-200/80 bg-sky-50/80 px-3 py-0.5 font-mono text-[11px] font-bold whitespace-nowrap text-sky-700">
        5G 空口链路 · {wanIface}
      </span>

      <svg
        width="100%"
        height="36"
        viewBox="0 0 240 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="max-w-[250px] overflow-visible"
      >
        <defs>
          <linearGradient id="dlStreamGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#6366F1" stopOpacity="0.22" />
            <stop offset="45%" stopColor="#3B82F6" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#0EA5E9" />
          </linearGradient>
          <linearGradient id="ulStreamGrad" x1="100%" y1="0%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.22" />
            <stop offset="45%" stopColor="#10B981" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#059669" />
          </linearGradient>
        </defs>

        <rect x="6" y="7" width="228" height="7" rx="3.5" fill="#EFF6FF" />
        <rect x="6" y="22" width="228" height="7" rx="3.5" fill="#ECFDF5" />

        <line
          x1="10"
          y1="10.5"
          x2="228"
          y2="10.5"
          stroke="url(#dlStreamGrad)"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M223 5.5L232 10.5L223 15.5"
          stroke="#0EA5E9"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <line
          x1="230"
          y1="25.5"
          x2="12"
          y2="25.5"
          stroke="url(#ulStreamGrad)"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M17 20.5L8 25.5L17 30.5"
          stroke="#059669"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-slate-50 px-3.5 py-0.5 font-mono text-[12px] font-extrabold whitespace-nowrap text-slate-800 tabular-nums">
        <span className="text-blue-600">↓ {dlMbps.toFixed(1)} Mbps</span>
        <span className="text-slate-300">/</span>
        <span className="text-emerald-600">↑ {ulMbps.toFixed(1)} Mbps</span>
      </div>
    </div>
  );
}

/**
 * Symmetrical Wi-Fi 7 & LAN Bridge (matches vertical geometry of WanSpeedBridge)
 */
function LanHandshakeBridge({
  maxPhyMbps,
  htmode,
  mihomoRunning,
}: {
  maxPhyMbps: number;
  htmode: string;
  mihomoRunning: boolean;
}) {
  return (
    <div className="flex w-full flex-col items-center justify-center px-1 lg:-mt-7">
      <span className="mb-1.5 rounded-full border border-indigo-200/80 bg-indigo-50/80 px-3 py-0.5 font-mono text-[11px] font-bold whitespace-nowrap text-indigo-700 tabular-nums">
        最高握手: {maxPhyMbps} Mbps ({htmode})
      </span>

      <svg
        width="100%"
        height="36"
        viewBox="0 0 240 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="max-w-[250px] overflow-visible"
      >
        <defs>
          <linearGradient id="wifiBridgeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0EA5E9" />
            <stop offset="50%" stopColor="#6366F1" />
            <stop offset="100%" stopColor="#8B5CF6" />
          </linearGradient>
          <linearGradient id="lanBridgeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#34D399" stopOpacity="0.4" />
            <stop offset="50%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#059669" stopOpacity="0.6" />
          </linearGradient>
        </defs>

        <rect x="6" y="7" width="228" height="7" rx="3.5" fill="#EEF2FF" />
        <rect x="6" y="22" width="228" height="7" rx="3.5" fill="#F1F5F9" />

        <line
          x1="10"
          y1="10.5"
          x2="228"
          y2="10.5"
          stroke="url(#wifiBridgeGrad)"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M223 5.5L232 10.5L223 15.5"
          stroke="#6366F1"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <line
          x1="12"
          y1="25.5"
          x2="228"
          y2="25.5"
          stroke="url(#lanBridgeGrad)"
          strokeWidth="2.6"
          strokeDasharray="6 4"
          strokeLinecap="round"
        />
        <circle
          cx="120"
          cy="10.5"
          r="4"
          fill="#6366F1"
          stroke="#FFFFFF"
          strokeWidth="1.8"
        />
      </svg>

      <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-slate-50 px-3.5 py-0.5 font-mono text-[11.5px] font-bold whitespace-nowrap text-slate-600">
        <span>ra0 / rai0 + 2.5GbE 有线</span>
        <span className="text-slate-300">·</span>
        <span className={mihomoRunning ? "text-indigo-600" : "text-slate-500"}>
          {mihomoRunning ? "分流已开启" : "直连转发"}
        </span>
      </div>
    </div>
  );
}

/**
 * Compact Dual-Series SVG Sparkline for Real-Time WAN Throughput
 */
function MiniThroughputSparkline({
  points,
  peakDl,
  peakUl,
}: {
  points: { time: string; dl: number; ul: number }[];
  peakDl: number;
  peakUl: number;
}) {
  const padded =
    points.length >= 2
      ? points.slice(-14)
      : [
          { time: "0", dl: 0.2, ul: 0.1 },
          { time: "1", dl: 0.4, ul: 0.1 },
          { time: "2", dl: 0.3, ul: 0.2 },
          { time: "3", dl: 0.5, ul: 0.1 },
        ];
  const maxVal = Math.max(
    5,
    ...padded.map((p) => Math.max(p.dl || 0, p.ul || 0))
  );
  const w = 300;
  const h = 38;

  const toPath = (key: "dl" | "ul") =>
    padded
      .map((pt, idx) => {
        const x = (idx / Math.max(1, padded.length - 1)) * w;
        const y = h - 4 - (Math.min(maxVal, pt[key] || 0) / maxVal) * (h - 9);
        return `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");

  const dlLine = toPath("dl");
  const ulLine = toPath("ul");
  const dlArea = `${dlLine} L${w},${h} L0,${h} Z`;

  return (
    <div className="mt-2.5 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2">
      <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-500">
        <span>实时速率波形</span>
        <span className="font-mono tabular-nums text-slate-600">
          会话峰值 ↓{peakDl.toFixed(1)} / ↑{peakUl.toFixed(1)} Mbps
        </span>
      </div>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-[34px] w-full overflow-visible"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="sparkDlArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <path d={dlArea} fill="url(#sparkDlArea)" />
        <path
          d={ulLine}
          fill="none"
          stroke="#10B981"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeDasharray="3 2"
        />
        <path
          d={dlLine}
          fill="none"
          stroke="#2563EB"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

export function OverviewView({ telemetry }: { telemetry: RouterTelemetry }) {
  const { setActiveTab, setRfSubTab, setAdvSubMenu } = useConsoleStore();
  const queryClient = useQueryClient();
  const { modem, wifi, clientCounts, mihomo, lan, system, throughputHistory } =
    telemetry;

  const [pinInput, setPinInput] = useState("");
  const [disablePinLock, setDisablePinLock] = useState(true);
  const [pinBusy, setPinBusy] = useState(false);
  const [pinMsg, setPinMsg] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  const handleUnlockPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pinInput.replace(/\D/g, "");
    if (clean.length < 4 || clean.length > 8) {
      setPinMsg({ ok: false, text: "请输入 4~8 位数字 SIM PIN 码" });
      return;
    }
    setPinBusy(true);
    setPinMsg(null);
    try {
      const res = await postAir6Api({
        action: "set_mobile",
        subAction: "pin",
        pin: clean,
        disablePinLock,
      });
      setPinInput("");
      setPinMsg({
        ok: true,
        text: res.message || "SIM PIN 解锁成功，正在自动配网拨号...",
      });
      const fresh = await fetchAir6Telemetry(true);
      queryClient.setQueryData(["air6-telemetry"], fresh);
    } catch (err) {
      setPinMsg({
        ok: false,
        text: err instanceof Error ? err.message : "SIM PIN 解锁失败",
      });
    } finally {
      setPinBusy(false);
    }
  };

  const carrierSummary =
    modem.carriers.length >= 2
      ? `${modem.carriers.map((c) => c.band).join(" + ")} (${modem.caTotalBwMhz}MHz)`
      : modem.band && modem.band !== "--"
        ? `${modem.band} · ${modem.bwMhz}MHz · PCI ${modem.pci}`
        : "搜索蜂窝信号...";

  const sccDisplay = modem.carriers[1]
    ? `${modem.carriers[1].band} (${modem.carriers[1].bwMhz}M)`
    : `PCI ${modem.pci}`;

  const sccLabel = modem.carriers[1] ? "辅载波 SCC1" : "物理小区 PCI";

  const ipv4Clean = modem.wanIpv4
    ? modem.wanIpv4.split("/")[0]
    : "等待分配 IPv4";

  return (
    <div className="flex flex-col gap-5">
      {(modem.simPinLocked || pinMsg) && (
        <section
          className={`rounded-2xl border px-5 py-4 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.05)] sm:px-6 ${
            modem.simPinLocked
              ? "border-amber-200 bg-amber-50/80"
              : pinMsg?.ok
                ? "border-emerald-200 bg-emerald-50/80"
                : "border-rose-200 bg-rose-50/80"
          }`}
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700">
                <KeyRound className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="text-[14.5px] font-extrabold text-slate-900">
                  {modem.simPinLocked
                    ? `检测到 ${modem.operatorShort || "SIM 卡"} 已启用 PIN 码保护`
                    : pinMsg?.text}
                </div>
                <p className="mt-0.5 text-[12.5px] font-medium text-slate-600">
                  {modem.simPinLocked
                    ? "请输入 4~8 位 SIM PIN 码解锁；系统将自动完成运营商 APN 匹配（含广电 cbnet）与 5G 拨号。"
                    : "SIM 卡 PIN 状态已更新。"}
                </p>
                {modem.simPinLocked && pinMsg && (
                  <p
                    className={`mt-1 text-[12px] font-bold ${
                      pinMsg.ok ? "text-emerald-700" : "text-rose-600"
                    }`}
                  >
                    {pinMsg.text}
                  </p>
                )}
              </div>
            </div>

            {modem.simPinLocked && (
              <form
                onSubmit={handleUnlockPin}
                className="flex flex-col gap-2 sm:items-end"
              >
                <div className="flex w-full gap-2 sm:w-auto">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="输入 4~8 位 PIN 码"
                    className="min-w-0 flex-1 rounded-xl border border-amber-300/90 bg-white px-3.5 py-2 font-mono text-[13px] font-bold text-slate-900 outline-none focus:border-amber-500 sm:w-44"
                  />
                  <button
                    type="submit"
                    disabled={pinBusy}
                    className="cursor-pointer rounded-xl bg-slate-900 px-4 py-2 text-[12.5px] font-bold whitespace-nowrap text-white transition hover:bg-slate-800 disabled:opacity-60"
                  >
                    {pinBusy ? "正在解锁..." : "立即解锁并拨号"}
                  </button>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11.5px] font-semibold text-slate-700 select-none">
                  <input
                    type="checkbox"
                    checked={disablePinLock}
                    onChange={(e) => setDisablePinLock(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 accent-slate-900"
                  />
                  <span>同时永久关闭该卡开机 PIN 锁（推荐，断电重启免输）</span>
                </label>
              </form>
            )}
          </div>
        </section>
      )}

      {/* =====================================================================
          ROW 1: Symmetrical 3-Stage Visual Network Topology
         ===================================================================== */}
      <section className="rounded-2xl border border-slate-200/80 bg-white px-6 py-6 shadow-[0_4px_24px_-4px_rgba(15,23,42,0.04),0_2px_6px_-1px_rgba(15,23,42,0.02)] sm:px-8">
        <div className="grid grid-cols-1 items-center gap-5 lg:grid-cols-[204px_1fr_216px_1fr_216px] lg:gap-2">
          {/* Stage 1: 5G SA Base Station */}
          <button
            type="button"
            onClick={() => setActiveTab("rf")}
            className="group flex w-full cursor-pointer flex-col items-center text-center"
          >
            <div className="flex h-[136px] items-center justify-center transition-transform duration-200 group-hover:scale-105">
              <ModernBaseStationSvg />
            </div>
            <div className="mt-1.5 text-[15.5px] font-extrabold tracking-tight text-slate-900">
              {modem.operator}
            </div>
            <div className="mt-1 inline-flex h-[24px] items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 font-mono text-[11.5px] font-bold whitespace-nowrap text-slate-700 tabular-nums">
              <span
                className={`h-2 w-2 rounded-full ${
                  modem.registered ? "bg-emerald-500" : "bg-amber-400"
                }`}
              />
              <span>{carrierSummary}</span>
            </div>
          </button>

          {/* Link 1: Symmetrical WAN Dual-Speed Bridge */}
          <WanSpeedBridge
            dlMbps={modem.dlMbps}
            ulMbps={modem.ulMbps}
            wanIface={modem.wanIface || "ccmni2"}
          />

          {/* Stage 2: SoftBank Air6 5G CPE Pro Cylinder */}
          <button
            type="button"
            onClick={() => setActiveTab("bandlock")}
            className="group flex w-full cursor-pointer flex-col items-center text-center"
          >
            <div className="flex h-[136px] items-center justify-center transition-transform duration-200 group-hover:scale-105">
              <SoftBankAir6CylinderCpeSvg />
            </div>
            <div className="mt-1.5 text-[15.5px] font-extrabold tracking-tight whitespace-nowrap text-slate-900">
              SoftBank Air6 · MT6990
            </div>
            <div className="mt-1 inline-flex h-[24px] items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-50 px-3 font-mono text-[11.5px] font-semibold whitespace-nowrap text-slate-600">
              <span>5G SA 双模</span>
              <span className="text-slate-300">·</span>
              <span>基带 {system.temps.modemC.toFixed(0)}°C</span>
            </div>
          </button>

          {/* Link 2: Symmetrical LAN / Wi-Fi 7 Bridge */}
          <LanHandshakeBridge
            maxPhyMbps={wifi.maxPhyMbps}
            htmode={wifi.bands.b5g.htmode}
            mihomoRunning={mihomo.running}
          />

          {/* Stage 3: Connected Terminals & Gateway Cluster */}
          <div className="flex w-full flex-col items-center text-center">
            <div className="flex h-[136px] w-full items-center justify-center">
              <button
                type="button"
                onClick={() => setActiveTab("mihomo")}
                className="group flex w-full max-w-[214px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-indigo-200/75 bg-gradient-to-b from-indigo-50/55 via-blue-50/40 to-slate-50/80 px-4 py-3.5 transition-all hover:border-indigo-300 hover:shadow-sm"
              >
                <div className="mb-1.5 flex items-center gap-1.5">
                  <ColorfulIcon name="devices" size={24} />
                  <ColorfulIcon name="wifi7" size={22} />
                  <ColorfulIcon name="mihomo-shield" size={22} />
                </div>
                <div className="flex items-center gap-1 text-[16px] font-extrabold whitespace-nowrap text-slate-900 tabular-nums">
                  <span>在线终端: {clientCounts.total} 台</span>
                  <ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-600" />
                </div>
                <div className="mt-0.5 font-mono text-[11.5px] font-semibold whitespace-nowrap text-slate-600 tabular-nums">
                  无线 {clientCounts.wireless} 台 · 有线 {clientCounts.wired} 台
                </div>
              </button>
            </div>
            <div className="mt-1.5 text-[15.5px] font-extrabold tracking-tight whitespace-nowrap text-slate-900">
              局域网与透明分流
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveTab("bandlock");
                setAdvSubMenu("lan");
              }}
              title="点击查看双千兆 LAN 网口物理状态与局域网管理"
              className="mt-1 inline-flex h-[24px] cursor-pointer items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-50 px-3 font-mono text-[11.5px] font-semibold whitespace-nowrap text-slate-600 tabular-nums transition hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-700"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  !lan.switchInfo.chipHealthy
                    ? "bg-rose-500"
                    : lan.ports.some((p) => p.linkUp)
                      ? "bg-emerald-500"
                      : "bg-slate-400"
                }`}
              />
              <span>网关 {lan.ipaddr}</span>
              <span className="text-slate-300">·</span>
              <span>
                LAN{" "}
                {lan.ports
                  .map((p, idx) =>
                    p.linkUp
                      ? `${idx + 1}:${p.speedMbps >= 1000 ? "1G" : `${p.speedMbps}M`}`
                      : !p.enabled
                        ? `${idx + 1}:关`
                        : `${idx + 1}:闲`
                  )
                  .join("/")}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* =====================================================================
          ROW 2: 3-COLUMN CORE TELEMETRY BENTO CARDS
         ===================================================================== */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* CARD 1: Real-time Network Speed, Sparkline & Session Traffic */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-extrabold tracking-tight text-slate-900">
                实时网络速率与流量统计
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200/80">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {modem.wanIface || "ccmni2"}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3 rounded-xl border border-slate-100 bg-slate-50/75 p-3">
              <div className="border-r border-slate-200/80 pr-2">
                <div className="flex items-center gap-1 text-[12px] font-bold text-slate-500">
                  <ArrowDownLeft className="h-3.5 w-3.5 text-blue-600" />
                  <span>实时下行速率</span>
                </div>
                <div className="mt-0.5 flex items-baseline gap-1 tabular-nums">
                  <span className="font-mono text-[24px] font-black tracking-tight text-slate-900">
                    {modem.dlMbps.toFixed(1)}
                  </span>
                  <span className="text-[12.5px] font-bold text-slate-500">
                    Mbps
                  </span>
                </div>
              </div>

              <div className="pl-1">
                <div className="flex items-center gap-1 text-[12px] font-bold text-slate-500">
                  <ArrowUpRight className="h-3.5 w-3.5 text-emerald-600" />
                  <span>实时上行速率</span>
                </div>
                <div className="mt-0.5 flex items-baseline gap-1 tabular-nums">
                  <span className="font-mono text-[24px] font-black tracking-tight text-slate-900">
                    {modem.ulMbps.toFixed(1)}
                  </span>
                  <span className="text-[12.5px] font-bold text-slate-500">
                    Mbps
                  </span>
                </div>
              </div>
            </div>

            <MiniThroughputSparkline
              points={throughputHistory}
              peakDl={modem.peakDlMbps}
              peakUl={modem.peakUlMbps}
            />
          </div>

          <div className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-3 text-[13px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-slate-500">本次在线流量</span>
              <span className="font-mono font-extrabold text-slate-900 tabular-nums">
                ↓{modem.rxGb.toFixed(2)}G / ↑{modem.txGb.toFixed(2)}G (共{" "}
                {modem.totalGb.toFixed(2)} GB)
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-slate-500">蜂窝 WAN 地址</span>
              <span className="font-mono font-bold text-indigo-600 tabular-nums">
                {ipv4Clean} · {modem.apn}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-slate-500">连续运行时间</span>
              <span className="font-mono font-bold text-slate-800 tabular-nums">
                {system.uptimeStr}
              </span>
            </div>
          </div>
        </div>

        {/* CARD 2: 5G SA Carrier Aggregation & RF Status */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-extrabold tracking-tight text-slate-900">
                5G SA 载波聚合与射频状态
              </h2>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("rf");
                  setRfSubTab("scanner");
                }}
                className="cursor-pointer text-[12px] font-bold text-indigo-600 transition hover:text-indigo-700"
              >
                小区扫描与寻优 →
              </button>
            </div>

            <div className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2.5 text-[13.5px] font-extrabold text-[#065F46]">
              <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
              <span className="truncate tabular-nums">
                {modem.caCount >= 2
                  ? `${modem.caCount}CC 载波聚合激活 · ${modem.caTotalBwMhz} MHz`
                  : `5G SA 独立组网激活 · ${modem.band} (${modem.bwMhz} MHz)`}
              </span>
            </div>

            <div className="mt-3.5 grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-slate-100 bg-slate-50/75 px-3.5 py-2.5">
                <div className="text-[11.5px] font-semibold text-slate-500">
                  主载波 PCC
                </div>
                <div className="mt-0.5 font-mono text-[15.5px] font-extrabold text-slate-900 tabular-nums">
                  {modem.band} ({modem.bwMhz}M)
                </div>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/75 px-3.5 py-2.5">
                <div className="text-[11.5px] font-semibold text-slate-500">
                  接收功率 RSRP
                </div>
                <div className="mt-0.5 font-mono text-[15.5px] font-extrabold text-emerald-600 tabular-nums">
                  {modem.rsrp < 0 ? `${modem.rsrp} dBm` : "-- dBm"}
                </div>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/75 px-3.5 py-2.5">
                <div className="text-[11.5px] font-semibold text-slate-500">
                  {sccLabel}
                </div>
                <div className="mt-0.5 font-mono text-[15.5px] font-extrabold text-slate-900 tabular-nums">
                  {sccDisplay}
                </div>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/75 px-3.5 py-2.5">
                <div className="text-[11.5px] font-semibold text-slate-500">
                  信噪比 SINR
                </div>
                <div className="mt-0.5 font-mono text-[15.5px] font-extrabold text-blue-600 tabular-nums">
                  {modem.sinr.toFixed(1)} dB
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-3 text-[13px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-slate-500">中心频点 / RSRQ</span>
              <span className="font-mono font-bold text-slate-800 tabular-nums">
                ARFCN {modem.arfcn} · {modem.rsrq} dB
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-slate-500">
                网络注册 / 语音承载
              </span>
              <span className="font-mono font-bold text-emerald-600">
                {modem.registered ? "5G SA 已注册" : "搜网待机"} ·{" "}
                {modem.imsReg ? "VoNR 就绪" : "数据承载"}
              </span>
            </div>
          </div>
        </div>

        {/* CARD 3: Wi-Fi 7 (MT7990) & OpenClash Status */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-extrabold tracking-tight text-slate-900">
                Wi-Fi 7 无线与分流状态
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab("wifi")}
                className="cursor-pointer text-[12px] font-bold text-indigo-600 transition hover:text-indigo-700"
              >
                无线设置 →
              </button>
            </div>

            <div className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-[#C7D2FE] bg-[#EEF2FF] px-3 py-2.5 text-[13.5px] font-extrabold text-[#312E81]">
              <span className="h-2 w-2 shrink-0 rounded-full bg-indigo-600 shadow-[0_0_8px_rgba(79,70,229,0.5)]" />
              <span className="truncate tabular-nums">
                {wifi.mloEnabled ? "MLO 多链路激活" : "双频 Wi-Fi 7"} · 握手{" "}
                {wifi.maxPhyMbps} Mbps
              </span>
            </div>

            <div className="mt-3.5 flex flex-col gap-2.5">
              <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/75 px-3.5 py-2.5 text-[13px]">
                <div className="min-w-0">
                  <div className="font-bold text-slate-800 truncate">
                    5GHz: {wifi.bands.b5g.ssid}
                  </div>
                  <div className="font-mono text-[11.5px] text-slate-500">
                    rai0 · {wifi.bands.b5g.htmode} · CH{" "}
                    {wifi.bands.b5g.channel === "auto"
                      ? "自动"
                      : wifi.bands.b5g.channel}
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[13px] font-extrabold text-indigo-600 tabular-nums">
                  {wifi.bands.b5g.enabled
                    ? `${wifi.bands.b5g.phyMbps} Mbps`
                    : "已关闭"}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/75 px-3.5 py-2.5 text-[13px]">
                <div className="min-w-0">
                  <div className="font-bold text-slate-800 truncate">
                    2.4GHz: {wifi.bands.b24g.ssid}
                  </div>
                  <div className="font-mono text-[11.5px] text-slate-500">
                    ra0 · {wifi.bands.b24g.htmode} · CH{" "}
                    {wifi.bands.b24g.channel === "auto"
                      ? "自动"
                      : wifi.bands.b24g.channel}
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[13px] font-extrabold text-slate-800 tabular-nums">
                  {wifi.bands.b24g.enabled
                    ? `${wifi.bands.b24g.phyMbps} Mbps`
                    : "已关闭"}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-3 text-[13px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-slate-500">
                智能透明分流网关
              </span>
              <button
                type="button"
                onClick={() => setActiveTab("mihomo")}
                className={`cursor-pointer font-mono font-bold ${
                  mihomo.running ? "text-emerald-600" : "text-slate-500"
                }`}
              >
                {mihomo.starting
                  ? "启动校验中..."
                  : mihomo.running
                    ? `运行中 (${mihomo.mode.toUpperCase()} · ${mihomo.nodeCount} 节点)`
                    : "已关闭"}
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-slate-500">无线芯片温度</span>
              <span className="font-mono font-bold text-emerald-600 tabular-nums">
                {system.temps.wifiC.toFixed(1)}°C · 802.11be 正常
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
