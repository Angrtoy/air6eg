"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  ChevronRight,
  Cpu,
  Gauge,
  KeyRound,
  Layers,
  RotateCcw,
  SlidersHorizontal,
  Wifi,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { ColorfulIcon } from "@/components/svg/ColorfulIcons";
import { type RouterTelemetry } from "@/hooks/useRouterTelemetry";
import {
  fetchAir6Telemetry,
  normalizeTrafficStats,
  postAir6Api,
  type Air6TrafficStats,
} from "@/lib/air6Api";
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

type TrafficChartMode = "realtime" | "hourly" | "daily";

interface NormalizedChartPoint {
  label: string;
  fullLabel: string;
  dl: number;
  ul: number;
  total: number;
  peakDlMbps?: number;
  peakUlMbps?: number;
}

function formatBytesSmart(bytes: number): string {
  const v = Math.max(0, Number(bytes) || 0);
  if (v < 1024) return `${Math.round(v)} B`;
  if (v < 1048576) return `${(v / 1024).toFixed(1)} KB`;
  if (v < 1073741824) {
    const mb = v / 1048576;
    return `${mb >= 100 ? mb.toFixed(1) : mb.toFixed(2)} MB`;
  }
  if (v < 1099511627776) {
    const gb = v / 1073741824;
    return `${gb >= 100 ? gb.toFixed(1) : gb.toFixed(2)} GB`;
  }
  return `${(v / 1099511627776).toFixed(2)} TB`;
}

function formatAxisRate(mbps: number): string {
  if (mbps <= 0) return "0";
  if (mbps >= 1000) return `${(mbps / 1000).toFixed(1)}G`;
  if (mbps >= 10) return `${Math.round(mbps)}M`;
  return `${mbps.toFixed(1)}M`;
}

function formatAxisVolume(bytes: number): string {
  if (bytes <= 0) return "0";
  if (bytes >= 1099511627776) return `${(bytes / 1099511627776).toFixed(1)}T`;
  if (bytes >= 1073741824) {
    const g = bytes / 1073741824;
    return `${g >= 10 ? Math.round(g) : g.toFixed(1)}G`;
  }
  if (bytes >= 1048576) {
    const m = bytes / 1048576;
    return `${m >= 10 ? Math.round(m) : m.toFixed(1)}M`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))}K`;
}

function niceSpeedCeiling(maxMbps: number): number {
  const steps = [5, 10, 20, 50, 100, 200, 300, 500, 800, 1000, 1500, 2000, 3000, 5000];
  for (const s of steps) {
    if (maxMbps <= s * 0.92) return s;
  }
  return Math.ceil(maxMbps / 500) * 500;
}

function niceBytesCeiling(maxBytes: number): number {
  const mb = 1048576;
  const gb = 1073741824;
  const tb = 1099511627776;
  const steps = [
    10 * mb,
    25 * mb,
    50 * mb,
    100 * mb,
    250 * mb,
    500 * mb,
    1 * gb,
    2 * gb,
    5 * gb,
    10 * gb,
    20 * gb,
    50 * gb,
    100 * gb,
    200 * gb,
    500 * gb,
    1 * tb,
    2 * tb,
  ];
  for (const s of steps) {
    if (maxBytes <= s * 0.92) return s;
  }
  return Math.ceil(maxBytes / (500 * gb)) * (500 * gb);
}

/**
 * Fritsch-Carlson Monotone Cubic Bezier Path Generator:
 * Smooth spline that mathematically never overshoots below 0 or above local extrema.
 */
function buildMonotoneSmoothPath(pts: { x: number; y: number }[]): string {
  const n = pts.length;
  if (n === 0) return "";
  if (n === 1) return `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  if (n === 2) {
    return `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)} L${pts[1].x.toFixed(1)},${pts[1].y.toFixed(1)}`;
  }

  const dx: number[] = [];
  const dy: number[] = [];
  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dxi = Math.max(0.0001, pts[i + 1].x - pts[i].x);
    const dyi = pts[i + 1].y - pts[i].y;
    dx.push(dxi);
    dy.push(dyi);
    slopes.push(dyi / dxi);
  }

  const tangents: number[] = new Array(n).fill(0);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (slopes[i - 1] * slopes[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (slopes[i - 1] + slopes[i]) * 0.5;
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(slopes[i]) < 1e-6) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / slopes[i];
      const b = tangents[i + 1] / slopes[i];
      const sq = a * a + b * b;
      if (sq > 9) {
        const tau = 3 / Math.sqrt(sq);
        tangents[i] = tau * a * slopes[i];
        tangents[i + 1] = tau * b * slopes[i];
      }
    }
  }

  let d = `M${pts[0].x.toFixed(2)},${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const seg = dx[i] / 3;
    const cp1x = pts[i].x + seg;
    const cp1y = pts[i].y + tangents[i] * seg;
    const cp2x = pts[i + 1].x - seg;
    const cp2y = pts[i + 1].y - tangents[i + 1] * seg;
    d += ` C${cp1x.toFixed(2)},${cp1y.toFixed(2)} ${cp2x.toFixed(2)},${cp2y.toFixed(2)} ${pts[i + 1].x.toFixed(2)},${pts[i + 1].y.toFixed(2)}`;
  }
  return d;
}

function TrafficAnalyticsCenter({
  traffic,
  wanIface,
  uptimeStr,
  onJumpClients,
}: {
  traffic: Air6TrafficStats;
  wanIface: string;
  uptimeStr: string;
  onJumpClients: () => void;
}) {
  const queryClient = useQueryClient();
  const chartBoxRef = useRef<HTMLDivElement | null>(null);

  const [mode, setMode] = useState<TrafficChartMode>("realtime");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const [showPlanDrawer, setShowPlanDrawer] = useState(false);
  const [showResetDrawer, setShowResetDrawer] = useState(false);
  const [confirmResetScope, setConfirmResetScope] = useState<string | null>(
    null
  );

  const [quotaInput, setQuotaInput] = useState<string>(() =>
    traffic.plan.quotaGb > 0 ? String(traffic.plan.quotaGb) : "0"
  );
  const [billingDayInput, setBillingDayInput] = useState<number>(
    () => traffic.plan.billingDay || 1
  );
  const [warnPctInput, setWarnPctInput] = useState<number>(
    () => traffic.plan.warnPct || 80
  );
  const [calibrateInput, setCalibrateInput] = useState<string>("");
  const [actionBusy, setActionBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const openPlanEditor = () => {
    const next = !showPlanDrawer;
    if (next) {
      setQuotaInput(
        traffic.plan.quotaGb > 0 ? String(traffic.plan.quotaGb) : "0"
      );
      setBillingDayInput(traffic.plan.billingDay || 1);
      setWarnPctInput(traffic.plan.warnPct || 80);
      setCalibrateInput("");
      setShowResetDrawer(false);
      setFeedback(null);
    }
    setShowPlanDrawer(next);
  };

  const openResetEditor = () => {
    const next = !showResetDrawer;
    if (next) {
      setShowPlanDrawer(false);
      setConfirmResetScope(null);
      setFeedback(null);
    }
    setShowResetDrawer(next);
  };

  const applyReturnedTraffic = (rawTraffic: unknown) => {
    const cur = queryClient.getQueryData<RouterTelemetry>(["air6-telemetry"]);
    if (cur && rawTraffic) {
      const nextTraffic = normalizeTrafficStats(
        rawTraffic,
        cur.modem,
        cur.throughputHistory
      );
      queryClient.setQueryData<RouterTelemetry>(["air6-telemetry"], {
        ...cur,
        modem: {
          ...cur.modem,
          peakDlMbps: nextTraffic.peakDlMbps,
          peakUlMbps: nextTraffic.peakUlMbps,
          rxGb:
            Math.round((nextTraffic.sessionRxBytes / 1073741824) * 100) / 100,
          txGb:
            Math.round((nextTraffic.sessionTxBytes / 1073741824) * 100) / 100,
          totalGb:
            Math.round((nextTraffic.sessionTotalBytes / 1073741824) * 100) /
            100,
        },
        throughputHistory: nextTraffic.realtimeSeries,
        traffic: nextTraffic,
      });
    }
  };

  const handleSavePlan = async (clearCalibration = false) => {
    const qNum = Number(quotaInput || "0");
    if (Number.isNaN(qNum) || qNum < 0 || qNum > 100000) {
      setFeedback({ ok: false, text: "套餐总额度请输入 0 ~ 100000 GB" });
      return;
    }
    if (calibrateInput.trim() !== "") {
      const cNum = Number(calibrateInput.trim());
      if (Number.isNaN(cNum) || cNum < 0 || cNum > 100000) {
        setFeedback({ ok: false, text: "已用流量校准值请输入有效 GB 数字" });
        return;
      }
    }
    setActionBusy(true);
    setFeedback(null);
    try {
      const res = await postAir6Api<{ traffic?: unknown }>({
        action: "traffic_action",
        subAction: "save_plan",
        quotaGb: qNum,
        billingDay: billingDayInput,
        warnPct: warnPctInput,
        calibrateUsedGb: clearCalibration ? "" : calibrateInput.trim(),
        clearCalibration,
      });
      if (res.traffic) {
        applyReturnedTraffic(res.traffic);
      } else {
        const fresh = await fetchAir6Telemetry(false);
        queryClient.setQueryData(["air6-telemetry"], fresh);
      }
      setCalibrateInput("");
      setFeedback({
        ok: true,
        text: res.message || "套餐额度与结算配置已保存生效",
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "保存套餐配置失败",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleResetStats = async (
    scope: "session" | "today" | "month" | "all"
  ) => {
    if (
      (scope === "month" || scope === "all") &&
      confirmResetScope !== scope
    ) {
      setConfirmResetScope(scope);
      return;
    }
    setActionBusy(true);
    setFeedback(null);
    try {
      const res = await postAir6Api<{ traffic?: unknown }>({
        action: "traffic_action",
        subAction: "reset_stats",
        scope,
      });
      if (res.traffic) {
        applyReturnedTraffic(res.traffic);
      } else {
        const fresh = await fetchAir6Telemetry(false);
        queryClient.setQueryData(["air6-telemetry"], fresh);
      }
      setConfirmResetScope(null);
      setFeedback({ ok: true, text: res.message || "流量统计已清零" });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "清零流量统计失败",
      });
    } finally {
      setActionBusy(false);
    }
  };

  // Normalize active chart series
  const series: NormalizedChartPoint[] = useMemo(() => {
    if (mode === "realtime") {
      const raw = traffic.realtimeSeries;
      if (raw.length >= 2) {
        return raw.map((p) => ({
          label: p.time,
          fullLabel: `实时采样 ${p.time}`,
          dl: Math.max(0, Number(p.dl) || 0),
          ul: Math.max(0, Number(p.ul) || 0),
          total: Math.max(0, (Number(p.dl) || 0) + (Number(p.ul) || 0)),
        }));
      }
      const singleDl = Math.max(0, traffic.dlMbps || 0);
      const singleUl = Math.max(0, traffic.ulMbps || 0);
      return [
        { label: "--:--", fullLabel: "初始采样", dl: 0, ul: 0, total: 0 },
        {
          label: raw[0]?.time || "当前",
          fullLabel: `实时采样 ${raw[0]?.time || "当前"}`,
          dl: singleDl,
          ul: singleUl,
          total: singleDl + singleUl,
        },
      ];
    }

    if (mode === "hourly") {
      if (traffic.hourlySeries.length >= 2) {
        return traffic.hourlySeries.map((b) => ({
          label: b.label,
          fullLabel: `${b.fullLabel} 时段`,
          dl: Math.max(0, Number(b.rxBytes) || 0),
          ul: Math.max(0, Number(b.txBytes) || 0),
          total: Math.max(0, Number(b.totalBytes) || 0),
          peakDlMbps: Number(b.peakDlMbps) || 0,
          peakUlMbps: Number(b.peakUlMbps) || 0,
        }));
      }
      return Array.from({ length: 24 }, (_, idx) => ({
        label: `${String(idx).padStart(2, "0")}:00`,
        fullLabel: `${String(idx).padStart(2, "0")}:00 时段`,
        dl: idx === 23 ? traffic.todayRxBytes : 0,
        ul: idx === 23 ? traffic.todayTxBytes : 0,
        total: idx === 23 ? traffic.todayTotalBytes : 0,
      }));
    }

    if (traffic.dailySeries.length >= 2) {
      return traffic.dailySeries.map((b) => ({
        label: b.label,
        fullLabel: b.fullLabel,
        dl: Math.max(0, Number(b.rxBytes) || 0),
        ul: Math.max(0, Number(b.txBytes) || 0),
        total: Math.max(0, Number(b.totalBytes) || 0),
        peakDlMbps: Number(b.peakDlMbps) || 0,
        peakUlMbps: Number(b.peakUlMbps) || 0,
      }));
    }
    return Array.from({ length: 14 }, (_, idx) => ({
      label: `D-${13 - idx}`,
      fullLabel: idx === 13 ? "今日" : `${13 - idx} 天前`,
      dl: idx === 13 ? traffic.todayRxBytes : 0,
      ul: idx === 13 ? traffic.todayTxBytes : 0,
      total: idx === 13 ? traffic.todayTotalBytes : 0,
    }));
  }, [
    mode,
    traffic.realtimeSeries,
    traffic.hourlySeries,
    traffic.dailySeries,
    traffic.dlMbps,
    traffic.ulMbps,
    traffic.todayRxBytes,
    traffic.todayTxBytes,
    traffic.todayTotalBytes,
  ]);

  const rawMax = useMemo(
    () => Math.max(0, ...series.map((p) => Math.max(p.dl, p.ul))),
    [series]
  );

  const yCeiling = useMemo(
    () =>
      mode === "realtime"
        ? niceSpeedCeiling(Math.max(5, rawMax))
        : niceBytesCeiling(Math.max(10 * 1048576, rawMax)),
    [mode, rawMax]
  );

  const svgW = 1000;
  const svgH = 260;
  const padTop = 14;
  const padBottom = 10;
  const plotH = svgH - padTop - padBottom;

  const { dlCoords, ulCoords, dlLine, ulLine, dlArea, ulArea } = useMemo(() => {
    const count = Math.max(2, series.length);
    const dPts = series.map((pt, idx) => {
      const x = (idx / (count - 1)) * svgW;
      const y =
        padTop + plotH - (Math.min(yCeiling, pt.dl) / yCeiling) * plotH;
      return { x, y };
    });
    const uPts = series.map((pt, idx) => {
      const x = (idx / (count - 1)) * svgW;
      const y =
        padTop + plotH - (Math.min(yCeiling, pt.ul) / yCeiling) * plotH;
      return { x, y };
    });
    const dL = buildMonotoneSmoothPath(dPts);
    const uL = buildMonotoneSmoothPath(uPts);
    const baseY = (padTop + plotH).toFixed(1);
    return {
      dlCoords: dPts,
      ulCoords: uPts,
      dlLine: dL,
      ulLine: uL,
      dlArea: `${dL} L${svgW},${baseY} L0,${baseY} Z`,
      ulArea: `${uL} L${svgW},${baseY} L0,${baseY} Z`,
    };
  }, [series, yCeiling, plotH]);

  const activeHoverIdx =
    hoverIdx !== null && hoverIdx >= 0 && hoverIdx < series.length
      ? hoverIdx
      : null;
  const hoveredPoint =
    activeHoverIdx !== null ? series[activeHoverIdx] : null;

  const updatePointerIndex = (clientX: number) => {
    const el = chartBoxRef.current;
    if (!el || series.length === 0) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const idx = Math.round(ratio * (series.length - 1));
    setHoverIdx(idx);
  };

  // X-axis ticks (5 evenly spaced labels)
  const xTicks = useMemo(() => {
    const n = series.length;
    if (n <= 1) return [];
    const indices = [
      0,
      Math.floor((n - 1) * 0.25),
      Math.floor((n - 1) * 0.5),
      Math.floor((n - 1) * 0.75),
      n - 1,
    ];
    const seen = new Set<number>();
    return indices
      .filter((idx) => {
        if (seen.has(idx)) return false;
        seen.add(idx);
        return true;
      })
      .map((idx) => ({
        idx,
        pct: (idx / (n - 1)) * 100,
        text:
          mode === "realtime" && idx === n - 1
            ? "实时"
            : series[idx]?.label || "",
      }));
  }, [series, mode]);

  // Mode-specific summary subtitle
  const windowSummaryText = useMemo(() => {
    if (mode === "realtime") {
      return `窗口均值 ↓${traffic.avgDlMbps.toFixed(1)} / ↑${traffic.avgUlMbps.toFixed(1)} Mbps`;
    }
    if (mode === "hourly") {
      const tot24 = series.reduce((acc, b) => acc + b.total, 0);
      const maxHour = Math.max(0, ...series.map((b) => b.total));
      return `近 24h 合计 ${formatBytesSmart(tot24)} · 单时最高 ${formatBytesSmart(maxHour)}`;
    }
    const tot30 = series.reduce((acc, b) => acc + b.total, 0);
    const activeDays = Math.max(
      1,
      series.filter((b) => b.total > 0).length
    );
    return `近 30d 合计 ${formatBytesSmart(tot30)} · 活跃日均 ${formatBytesSmart(tot30 / activeDays)}`;
  }, [mode, series, traffic.avgDlMbps, traffic.avgUlMbps]);

  // LAN + Wi-Fi client traffic share
  const wifiTotal =
    traffic.interfaces.wifi.rxBytes + traffic.interfaces.wifi.txBytes;
  const lanTotal =
    traffic.interfaces.lan.rxBytes + traffic.interfaces.lan.txBytes;
  const localDistTotal = Math.max(1, wifiTotal + lanTotal);
  const wifiSharePct =
    wifiTotal + lanTotal > 0
      ? Math.round((wifiTotal / localDistTotal) * 100)
      : 100;
  const lanSharePct =
    wifiTotal + lanTotal > 0 ? Math.max(0, 100 - wifiSharePct) : 0;

  const planBarColor = traffic.plan.overLimit
    ? "bg-rose-500"
    : traffic.plan.nearLimit
      ? "bg-amber-500"
      : "bg-gradient-to-r from-blue-600 via-indigo-600 to-emerald-500";

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_24px_-4px_rgba(15,23,42,0.04),0_2px_6px_-1px_rgba(15,23,42,0.02)] sm:p-6">
      {/* Top Bar: Title + Mode Switcher + Plan/Reset Controls */}
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs">
            <Activity className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[16.5px] font-extrabold tracking-tight text-slate-900">
                全域流量监控曲线与多维统计明细
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200/80">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                {wanIface} · 掉电持久统计
              </span>
            </div>
            <p className="mt-0.5 text-[12px] font-medium text-slate-500">
              实时 2.5s 双工速率采样 · 24 小时与 30 天历史趋势曲线 · 运营商账期与多通道分流统计
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 3-Horizon Chart Switcher */}
          <div className="inline-flex rounded-xl border border-slate-200/90 bg-slate-100/80 p-1">
            {(
              [
                { id: "realtime", label: "实时速率" },
                { id: "hourly", label: "24 小时趋势" },
                { id: "daily", label: "30 天日账单" },
              ] as const
            ).map((tab) => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMode(tab.id);
                    setHoverIdx(null);
                  }}
                  className={`cursor-pointer rounded-lg px-3 py-1.5 text-[12px] font-extrabold transition-all ${
                    active
                      ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/70"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={openPlanEditor}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12px] font-bold transition ${
              showPlanDrawer
                ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>套餐与校准</span>
          </button>

          <button
            type="button"
            onClick={openResetEditor}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12px] font-bold transition ${
              showResetDrawer
                ? "border-rose-300 bg-rose-50 text-rose-700"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>清零</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`mt-3.5 flex items-center justify-between rounded-xl border px-4 py-2.5 text-[12.5px] font-bold ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50/80 text-emerald-800"
              : "border-rose-200 bg-rose-50/80 text-rose-700"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="cursor-pointer text-[11.5px] font-semibold opacity-75 hover:opacity-100"
          >
            关闭
          </button>
        </div>
      )}

      {/* Inline Drawer 1: Monthly Plan, Billing Day & Carrier Usage Calibration */}
      {showPlanDrawer && (
        <div className="mt-4 rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/55 via-slate-50/70 to-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[13.5px] font-extrabold text-slate-900">
              月度流量套餐、结算日与运营商已用校准
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11.5px] font-semibold text-slate-500">
                快捷额度:
              </span>
              {[
                { label: "不限量", val: "0" },
                { label: "100G", val: "100" },
                { label: "300G", val: "300" },
                { label: "500G", val: "500" },
                { label: "1000G", val: "1000" },
                { label: "2000G", val: "2000" },
              ].map((preset) => (
                <button
                  key={preset.val}
                  type="button"
                  onClick={() => setQuotaInput(preset.val)}
                  className={`cursor-pointer rounded-lg border px-2 py-0.5 font-mono text-[11px] font-bold transition ${
                    quotaInput === preset.val
                      ? "border-indigo-600 bg-indigo-600 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-bold text-slate-600">
                月度套餐总额度 (GB，0=不限量)
              </span>
              <input
                type="number"
                min={0}
                max={100000}
                step="0.5"
                value={quotaInput}
                onChange={(e) => setQuotaInput(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-[13px] font-bold text-slate-900 outline-none focus:border-indigo-500"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-bold text-slate-600">
                每月账单结算日 (自动归档清零)
              </span>
              <select
                value={billingDayInput}
                onChange={(e) => setBillingDayInput(Number(e.target.value) || 1)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-[13px] font-bold text-slate-900 outline-none focus:border-indigo-500"
              >
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    每月 {d} 日 00:00 结算
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-bold text-slate-600">
                流量预警阈值 (%)
              </span>
              <select
                value={warnPctInput}
                onChange={(e) => setWarnPctInput(Number(e.target.value) || 80)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-[13px] font-bold text-slate-900 outline-none focus:border-indigo-500"
              >
                {[70, 80, 85, 90, 95].map((pct) => (
                  <option key={pct} value={pct}>
                    达到 {pct}% 高亮预警
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-bold text-slate-600">
                校准本月已用流量 (GB，选填)
              </span>
              <input
                type="number"
                min={0}
                max={100000}
                step="0.01"
                value={calibrateInput}
                onChange={(e) => setCalibrateInput(e.target.value)}
                placeholder={`当前 ${(traffic.monthTotalBytes / 1073741824).toFixed(2)} GB`}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-[13px] font-bold text-slate-900 outline-none focus:border-indigo-500"
              />
            </label>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11.5px] font-medium text-slate-500">
              提示：若中途插卡，可填入掌厅 App 查询到的本月已用 GB，后续新增流量将在此基础上精准累加。
            </span>
            <div className="flex items-center gap-2">
              {traffic.plan.calibrated && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => handleSavePlan(true)}
                  className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-[12px] font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                >
                  恢复设备原始实测
                </button>
              )}
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => handleSavePlan(false)}
                className="cursor-pointer rounded-xl bg-slate-900 px-4 py-2 text-[12.5px] font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                {actionBusy ? "正在保存..." : "保存套餐与校准"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Drawer 2: Scoped Traffic Reset */}
      {showResetDrawer && (
        <div className="mt-4 flex flex-col gap-2.5 rounded-2xl border border-rose-200/80 bg-rose-50/45 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-[13.5px] font-extrabold text-slate-900">
              分项流量统计清零
            </div>
            <p className="text-[12px] font-medium text-slate-600">
              支持仅清零本次在线会话，或独立重置今日、本月账期及全部跨重启历史账单。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => handleResetStats("session")}
              className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-bold text-slate-800 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60"
            >
              清零本次在线
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => handleResetStats("today")}
              className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-bold text-slate-800 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60"
            >
              清零今日流量
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => handleResetStats("month")}
              className={`cursor-pointer rounded-xl border px-3 py-1.5 text-[12px] font-bold transition disabled:opacity-60 ${
                confirmResetScope === "month"
                  ? "border-amber-600 bg-amber-600 text-white"
                  : "border-amber-200 bg-white text-amber-800 hover:bg-amber-50"
              }`}
            >
              {confirmResetScope === "month" ? "再次点击确认清零本月" : "清零本月账期"}
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => handleResetStats("all")}
              className={`cursor-pointer rounded-xl border px-3 py-1.5 text-[12px] font-bold transition disabled:opacity-60 ${
                confirmResetScope === "all"
                  ? "border-rose-600 bg-rose-600 text-white"
                  : "border-rose-200 bg-white text-rose-700 hover:bg-rose-50"
              }`}
            >
              {confirmResetScope === "all" ? "确认清空全部历史" : "全部历史清零"}
            </button>
          </div>
        </div>
      )}

      {/* Main 12-Column Analytics Body */}
      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT 8 COLS: Live Speed Header + Multi-Horizon Interactive Curve + 4-Period Ledger */}
        <div className="flex flex-col justify-between gap-4 lg:col-span-8">
          {/* Speed & Horizon Summary Strip */}
          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-100 bg-slate-50/75 p-3.5 sm:grid-cols-3">
            <div className="border-r border-slate-200/75 pr-2">
              <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-slate-500">
                <span className="h-2 w-2 rounded-full bg-blue-600" />
                <ArrowDownLeft className="h-3.5 w-3.5 text-blue-600" />
                <span>实时下行速率</span>
              </div>
              <div className="mt-0.5 flex items-baseline gap-1 tabular-nums">
                <span className="font-mono text-[24px] font-black tracking-tight text-slate-900 sm:text-[26px]">
                  {traffic.dlMbps.toFixed(1)}
                </span>
                <span className="text-[12px] font-bold text-slate-500">
                  Mbps
                </span>
              </div>
              <div className="mt-0.5 font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
                会话峰值 ↓{traffic.peakDlMbps.toFixed(1)} Mbps
              </div>
            </div>

            <div className="pl-1 sm:border-r sm:border-slate-200/75 sm:pr-2">
              <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-slate-500">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <ArrowUpRight className="h-3.5 w-3.5 text-emerald-600" />
                <span>实时上行速率</span>
              </div>
              <div className="mt-0.5 flex items-baseline gap-1 tabular-nums">
                <span className="font-mono text-[24px] font-black tracking-tight text-slate-900 sm:text-[26px]">
                  {traffic.ulMbps.toFixed(1)}
                </span>
                <span className="text-[12px] font-bold text-slate-500">
                  Mbps
                </span>
              </div>
              <div className="mt-0.5 font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
                会话峰值 ↑{traffic.peakUlMbps.toFixed(1)} Mbps
              </div>
            </div>

            <div className="col-span-2 flex flex-col justify-between border-t border-slate-200/70 pt-2.5 sm:col-span-1 sm:border-t-0 sm:pt-0 sm:pl-1">
              <div className="flex items-center justify-between text-[11.5px] font-bold text-slate-500">
                <span>
                  {mode === "realtime"
                    ? "实时采样窗口"
                    : mode === "hourly"
                      ? "24 小时趋势汇总"
                      : "30 天账单汇总"}
                </span>
                <span className="font-mono text-[10.5px] font-bold text-indigo-600">
                  {series.length} 采样点
                </span>
              </div>
              <div className="mt-1 font-mono text-[13px] font-extrabold text-slate-900 tabular-nums">
                {windowSummaryText}
              </div>
              <div className="mt-0.5 flex items-center gap-3 text-[11px] font-semibold text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-2 w-3 rounded-xs bg-blue-600" />
                  下行曲线
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-2 w-3 rounded-xs bg-emerald-500" />
                  上行曲线
                </span>
              </div>
            </div>
          </div>

          {/* High-DPI Interactive Dual-Curve SVG Canvas */}
          <div className="rounded-2xl border border-slate-200/75 bg-gradient-to-b from-slate-50/50 to-white px-3 pt-3 pb-2.5 sm:px-4">
            <div className="grid grid-cols-[44px_1fr] gap-2">
              {/* Crisp HTML Y-Axis Labels */}
              <div className="flex h-[204px] flex-col justify-between py-1 text-right font-mono text-[10.5px] font-bold text-slate-400 tabular-nums select-none sm:h-[220px]">
                {[1, 0.66, 0.33, 0].map((ratio) => {
                  const val = yCeiling * ratio;
                  return (
                    <span key={ratio}>
                      {mode === "realtime"
                        ? formatAxisRate(val)
                        : formatAxisVolume(val)}
                    </span>
                  );
                })}
              </div>

              {/* Interactive Plot Area */}
              <div
                ref={chartBoxRef}
                onMouseMove={(e) => updatePointerIndex(e.clientX)}
                onMouseLeave={() => setHoverIdx(null)}
                onTouchStart={(e) => {
                  if (e.touches[0]) updatePointerIndex(e.touches[0].clientX);
                }}
                onTouchMove={(e) => {
                  if (e.touches[0]) updatePointerIndex(e.touches[0].clientX);
                }}
                onTouchEnd={() => setHoverIdx(null)}
                className="relative h-[204px] w-full cursor-crosshair select-none sm:h-[220px]"
              >
                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  preserveAspectRatio="none"
                  className="h-full w-full overflow-visible"
                >
                  <defs>
                    <linearGradient
                      id="air6DlCurveFill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#2563EB" stopOpacity="0.28" />
                      <stop
                        offset="75%"
                        stopColor="#3B82F6"
                        stopOpacity="0.06"
                      />
                      <stop
                        offset="100%"
                        stopColor="#3B82F6"
                        stopOpacity="0.0"
                      />
                    </linearGradient>
                    <linearGradient
                      id="air6UlCurveFill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#10B981" stopOpacity="0.22" />
                      <stop
                        offset="80%"
                        stopColor="#10B981"
                        stopOpacity="0.04"
                      />
                      <stop
                        offset="100%"
                        stopColor="#10B981"
                        stopOpacity="0.0"
                      />
                    </linearGradient>
                  </defs>

                  {/* Horizontal Reference Gridlines */}
                  {[0, 0.3333, 0.6667, 1].map((r) => {
                    const gy = padTop + plotH - r * plotH;
                    return (
                      <line
                        key={r}
                        x1={0}
                        y1={gy}
                        x2={svgW}
                        y2={gy}
                        stroke={r === 0 ? "#CBD5E1" : "#E2E8F0"}
                        strokeDasharray={r === 0 ? undefined : "4 4"}
                        strokeWidth="1"
                        vectorEffect="non-scaling-stroke"
                      />
                    );
                  })}

                  {/* Smooth Area Fills */}
                  <path d={ulArea} fill="url(#air6UlCurveFill)" />
                  <path d={dlArea} fill="url(#air6DlCurveFill)" />

                  {/* Smooth Monotone Cubic Strokes */}
                  <path
                    d={ulLine}
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="2"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                  <path
                    d={dlLine}
                    fill="none"
                    stroke="#2563EB"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>

                {/* Hover Crosshair, Glowing Point Markers & Floating Glass Tooltip */}
                {activeHoverIdx !== null &&
                  hoveredPoint &&
                  dlCoords[activeHoverIdx] &&
                  ulCoords[activeHoverIdx] && (() => {
                    const xPct = (dlCoords[activeHoverIdx].x / svgW) * 100;
                    const dlYPct = (dlCoords[activeHoverIdx].y / svgH) * 100;
                    const ulYPct = (ulCoords[activeHoverIdx].y / svgH) * 100;
                    const alignRight = xPct > 64;
                    return (
                      <>
                        <div
                          style={{ left: `${xPct}%` }}
                          className="pointer-events-none absolute top-0 bottom-0 w-px bg-indigo-400/80"
                        />
                        <div
                          style={{ left: `${xPct}%`, top: `${ulYPct}%` }}
                          className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-emerald-500 shadow-sm"
                        />
                        <div
                          style={{ left: `${xPct}%`, top: `${dlYPct}%` }}
                          className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-blue-600 shadow-sm"
                        />
                        <div
                          style={{
                            left: alignRight ? undefined : `${Math.max(2, xPct + 2)}%`,
                            right: alignRight
                              ? `${Math.max(2, 100 - xPct + 2)}%`
                              : undefined,
                          }}
                          className="pointer-events-none absolute top-2 z-10 min-w-[168px] rounded-xl border border-slate-200/95 bg-white/95 px-3 py-2 shadow-lg backdrop-blur-xs"
                        >
                          <div className="border-b border-slate-100 pb-1 font-mono text-[11px] font-extrabold text-slate-800">
                            {hoveredPoint.fullLabel}
                          </div>
                          <div className="mt-1.5 flex flex-col gap-1 font-mono text-[11.5px] tabular-nums">
                            <div className="flex items-center justify-between gap-3">
                              <span className="inline-flex items-center gap-1 font-sans text-[11px] font-bold text-slate-600">
                                <span className="h-2 w-2 rounded-full bg-blue-600" />
                                下行
                              </span>
                              <span className="font-extrabold text-blue-700">
                                {mode === "realtime"
                                  ? `${hoveredPoint.dl.toFixed(1)} Mbps`
                                  : formatBytesSmart(hoveredPoint.dl)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                              <span className="inline-flex items-center gap-1 font-sans text-[11px] font-bold text-slate-600">
                                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                                上行
                              </span>
                              <span className="font-extrabold text-emerald-700">
                                {mode === "realtime"
                                  ? `${hoveredPoint.ul.toFixed(1)} Mbps`
                                  : formatBytesSmart(hoveredPoint.ul)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-1 text-[11px]">
                              <span className="font-sans font-bold text-slate-500">
                                {mode === "realtime" ? "并发总速率" : "时段合计"}
                              </span>
                              <span className="font-extrabold text-slate-900">
                                {mode === "realtime"
                                  ? `${hoveredPoint.total.toFixed(1)} Mbps`
                                  : formatBytesSmart(hoveredPoint.total)}
                              </span>
                            </div>
                            {mode !== "realtime" &&
                              (hoveredPoint.peakDlMbps || 0) > 0 && (
                                <div className="flex items-center justify-between gap-3 text-[10.5px] text-slate-500">
                                  <span className="font-sans">峰值速率</span>
                                  <span>
                                    ↓{(hoveredPoint.peakDlMbps || 0).toFixed(1)}{" "}
                                    Mbps
                                  </span>
                                </div>
                              )}
                          </div>
                        </div>
                      </>
                    );
                  })()}
              </div>
            </div>

            {/* Crisp HTML X-Axis Labels */}
            <div className="mt-1.5 grid grid-cols-[44px_1fr] gap-2">
              <div />
              <div className="relative h-4 font-mono text-[10.5px] font-semibold text-slate-400 tabular-nums select-none">
                {xTicks.map((t, i) => (
                  <span
                    key={t.idx}
                    style={{
                      left: `${t.pct}%`,
                      transform:
                        i === 0
                          ? "translateX(0%)"
                          : i === xTicks.length - 1
                            ? "translateX(-100%)"
                            : "translateX(-50%)",
                    }}
                    className={`absolute top-0 whitespace-nowrap ${
                      i === xTicks.length - 1 && mode === "realtime"
                        ? "font-bold text-emerald-600"
                        : ""
                    }`}
                  >
                    {t.text}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* 4-Period Traffic Ledger Strip */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {/* 1. Current Session */}
            <div className="rounded-xl border border-slate-200/75 bg-slate-50/70 p-3">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11.5px] font-bold text-slate-500">
                  本次在线
                </span>
                <span className="truncate font-mono text-[10px] font-bold text-slate-400">
                  {uptimeStr}
                </span>
              </div>
              <div className="mt-1 font-mono text-[18px] font-black tracking-tight text-slate-900 tabular-nums">
                {formatBytesSmart(traffic.sessionTotalBytes)}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10.5px] font-semibold text-slate-500 tabular-nums">
                <span className="text-blue-600">
                  ↓{formatBytesSmart(traffic.sessionRxBytes)}
                </span>
                <span className="text-emerald-600">
                  ↑{formatBytesSmart(traffic.sessionTxBytes)}
                </span>
              </div>
            </div>

            {/* 2. Today */}
            <div className="rounded-xl border border-slate-200/75 bg-slate-50/70 p-3">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11.5px] font-bold text-slate-500">
                  今日已用
                </span>
                <span className="font-mono text-[10px] font-bold text-blue-600 tabular-nums">
                  {traffic.yesterdayTotalBytes > 0
                    ? `昨日 ${formatBytesSmart(traffic.yesterdayTotalBytes)}`
                    : `峰值 ↓${traffic.todayPeakDlMbps.toFixed(0)}M`}
                </span>
              </div>
              <div className="mt-1 font-mono text-[18px] font-black tracking-tight text-slate-900 tabular-nums">
                {formatBytesSmart(traffic.todayTotalBytes)}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10.5px] font-semibold text-slate-500 tabular-nums">
                <span className="text-blue-600">
                  ↓{formatBytesSmart(traffic.todayRxBytes)}
                </span>
                <span className="text-emerald-600">
                  ↑{formatBytesSmart(traffic.todayTxBytes)}
                </span>
              </div>
            </div>

            {/* 3. Current Billing Cycle / Month */}
            <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/35 p-3">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11.5px] font-bold text-indigo-900">
                  本月账期
                </span>
                <span className="font-mono text-[10px] font-bold text-indigo-600">
                  {traffic.plan.calibrated
                    ? "含校准"
                    : `${traffic.plan.billingDay}日结算`}
                </span>
              </div>
              <div className="mt-1 font-mono text-[18px] font-black tracking-tight text-slate-900 tabular-nums">
                {formatBytesSmart(traffic.monthTotalBytes)}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10.5px] font-semibold text-slate-500 tabular-nums">
                <span className="text-blue-600">
                  ↓{formatBytesSmart(traffic.monthRxBytes)}
                </span>
                <span className="text-emerald-600">
                  ↑{formatBytesSmart(traffic.monthTxBytes)}
                </span>
              </div>
            </div>

            {/* 4. Lifetime Cumulative */}
            <div className="rounded-xl border border-slate-200/75 bg-slate-50/70 p-3">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11.5px] font-bold text-slate-500">
                  历史累计
                </span>
                <span className="font-mono text-[10px] font-bold text-slate-400 tabular-nums">
                  {traffic.sinceDate !== "--"
                    ? traffic.sinceDate.slice(5) + "起"
                    : "持久记录"}
                </span>
              </div>
              <div className="mt-1 font-mono text-[18px] font-black tracking-tight text-slate-900 tabular-nums">
                {formatBytesSmart(traffic.grandTotalBytes)}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10.5px] font-semibold text-slate-500 tabular-nums">
                <span className="text-blue-600">
                  ↓{formatBytesSmart(traffic.totalRxBytes)}
                </span>
                <span className="text-emerald-600">
                  ↑{formatBytesSmart(traffic.totalTxBytes)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT 4 COLS: Monthly Plan Progress + Multi-Interface Breakdown + NAT Conntrack & Top Clients */}
        <div className="flex flex-col justify-between gap-3.5 lg:col-span-4">
          {/* Sub-Card A: Monthly Quota & Billing Cycle */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/65 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[13.5px] font-extrabold text-slate-900">
                <BarChart3 className="h-4 w-4 text-indigo-600" />
                <span>月度套餐与账期看板</span>
              </div>
              <button
                type="button"
                onClick={openPlanEditor}
                className="cursor-pointer font-mono text-[11px] font-bold text-indigo-600 hover:text-indigo-700"
              >
                {traffic.plan.quotaGb > 0
                  ? `总额 ${traffic.plan.quotaGb} GB`
                  : "设置套餐 →"}
              </button>
            </div>

            {traffic.plan.quotaGb > 0 ? (
              <div className="mt-2.5">
                <div className="flex items-baseline justify-between font-mono text-[12px] tabular-nums">
                  <span className="font-extrabold text-slate-900">
                    已用 {formatBytesSmart(traffic.plan.usedBytes)}
                  </span>
                  <span
                    className={`font-extrabold ${
                      traffic.plan.overLimit
                        ? "text-rose-600"
                        : traffic.plan.nearLimit
                          ? "text-amber-600"
                          : "text-indigo-600"
                    }`}
                  >
                    {traffic.plan.usedPct.toFixed(1)}%
                  </span>
                </div>
                <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                  <div
                    style={{
                      width: `${Math.max(2, Math.min(100, traffic.plan.usedPct))}%`,
                    }}
                    className={`h-full rounded-full transition-all duration-300 ${planBarColor}`}
                  />
                </div>
                <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center font-mono text-[11px] tabular-nums">
                  <div className="rounded-lg border border-slate-200/75 bg-white px-2 py-1.5">
                    <div className="font-sans text-[10px] font-semibold text-slate-400">
                      剩余可用
                    </div>
                    <div className="mt-0.5 font-extrabold text-emerald-600">
                      {formatBytesSmart(traffic.plan.remainBytes)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200/75 bg-white px-2 py-1.5">
                    <div className="font-sans text-[10px] font-semibold text-slate-400">
                      距结算日
                    </div>
                    <div className="mt-0.5 font-extrabold text-slate-800">
                      {traffic.plan.daysLeft} 天
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200/75 bg-white px-2 py-1.5">
                    <div className="font-sans text-[10px] font-semibold text-slate-400">
                      日均可用
                    </div>
                    <div className="mt-0.5 font-extrabold text-indigo-600">
                      {formatBytesSmart(traffic.plan.dailyAvailBytes)}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-2.5 rounded-xl border border-slate-200/75 bg-white px-3 py-2.5">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-bold text-slate-700">
                    当前为不限流量统计模式
                  </span>
                  <span className="font-mono text-[11px] font-bold text-emerald-600">
                    距下期 {traffic.plan.daysLeft} 天
                  </span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                  账期范围:{" "}
                  {traffic.plan.cycleStart !== "--"
                    ? `${traffic.plan.cycleStart.slice(5)} ~ ${traffic.plan.cycleEnd.slice(5)}`
                    : `每月 ${traffic.plan.billingDay} 日自动归档`}
                </div>
              </div>
            )}
          </div>

          {/* Sub-Card B: Multi-Channel Interface Traffic Breakdown */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/65 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[13.5px] font-extrabold text-slate-900">
                <Layers className="h-4 w-4 text-blue-600" />
                <span>多通道收发分流明细</span>
              </div>
              <span className="font-mono text-[10.5px] font-bold text-slate-500 tabular-nums">
                无线 {wifiSharePct}% / 有线 {lanSharePct}%
              </span>
            </div>

            <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
              <div
                style={{ width: `${wifiSharePct}%` }}
                className="h-full bg-indigo-500"
              />
              <div
                style={{ width: `${lanSharePct}%` }}
                className="h-full bg-emerald-500"
              />
            </div>

            <div className="mt-2.5 flex flex-col gap-2 font-mono text-[11.5px] tabular-nums">
              <div className="flex items-center justify-between rounded-xl border border-slate-200/70 bg-white px-3 py-2">
                <div>
                  <div className="font-sans text-[12px] font-bold text-slate-800">
                    5G 蜂窝广域网 ({traffic.interfaces.wan.iface})
                  </div>
                  <div className="text-[10.5px] text-slate-400">
                    {(
                      traffic.interfaces.wan.rxPkts +
                      traffic.interfaces.wan.txPkts
                    ).toLocaleString()}{" "}
                    数据包
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-extrabold text-blue-600">
                    ↓{formatBytesSmart(traffic.interfaces.wan.rxBytes)}
                  </div>
                  <div className="text-[10.5px] font-bold text-emerald-600">
                    ↑{formatBytesSmart(traffic.interfaces.wan.txBytes)}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200/70 bg-white px-3 py-2">
                <div>
                  <div className="font-sans text-[12px] font-bold text-slate-800">
                    Wi-Fi 7 无线局域网
                  </div>
                  <div className="text-[10.5px] text-slate-400">
                    MT7990 无线下发与上传
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-extrabold text-indigo-600">
                    ↓{formatBytesSmart(traffic.interfaces.wifi.rxBytes)}
                  </div>
                  <div className="text-[10.5px] font-bold text-slate-600">
                    ↑{formatBytesSmart(traffic.interfaces.wifi.txBytes)}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200/70 bg-white px-3 py-2">
                <div>
                  <div className="font-sans text-[12px] font-bold text-slate-800">
                    双千兆有线交换机
                  </div>
                  <div className="text-[10.5px] text-slate-400">
                    MT7531AE 有线下发与上传
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-extrabold text-slate-800">
                    ↓{formatBytesSmart(traffic.interfaces.lan.rxBytes)}
                  </div>
                  <div className="text-[10.5px] font-bold text-slate-500">
                    ↑{formatBytesSmart(traffic.interfaces.lan.txBytes)}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Sub-Card C: NAT Conntrack & Top Active Terminals */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/65 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[13.5px] font-extrabold text-slate-900">
                <Gauge className="h-4 w-4 text-emerald-600" />
                <span>NAT 并发会话与活跃终端</span>
              </div>
              <span className="font-mono text-[11px] font-extrabold text-slate-700 tabular-nums">
                {traffic.connections.total} / {traffic.connections.max}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] font-bold tabular-nums">
              <span className="rounded-md bg-blue-100/80 px-2 py-0.5 text-blue-800">
                TCP {traffic.connections.tcp}
              </span>
              <span className="rounded-md bg-emerald-100/80 px-2 py-0.5 text-emerald-800">
                UDP {traffic.connections.udp}
              </span>
              {traffic.connections.other > 0 && (
                <span className="rounded-md bg-slate-200/80 px-2 py-0.5 text-slate-700">
                  其他 {traffic.connections.other}
                </span>
              )}
            </div>

            <div className="mt-2.5 flex flex-col gap-1.5">
              {traffic.topClients.length > 0 ? (
                traffic.topClients.slice(0, 3).map((client) => (
                  <button
                    key={client.ip}
                    type="button"
                    onClick={onJumpClients}
                    className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-slate-200/70 bg-white px-2.5 py-1.5 text-left transition hover:border-indigo-300"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-1.5">
                        <Wifi
                          className={`h-3 w-3 shrink-0 ${
                            client.isWireless
                              ? "text-indigo-600"
                              : "text-emerald-600"
                          }`}
                        />
                        <span className="truncate text-[12px] font-bold text-slate-800">
                          {client.name}
                        </span>
                      </div>
                      <div className="font-mono text-[10.5px] text-slate-400 tabular-nums">
                        {client.ip} · {client.conns} 会话
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono text-[10.5px] font-bold tabular-nums">
                      <div className="text-blue-600">
                        ↓{formatBytesSmart(client.rxBytes)}
                      </div>
                      <div className="text-emerald-600">
                        ↑{formatBytesSmart(client.txBytes)}
                      </div>
                    </div>
                  </button>
                ))
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 bg-white/70 px-3 py-2.5 text-center text-[11.5px] font-medium text-slate-400">
                  当前暂无活跃局域网并发数据流
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function OverviewView({ telemetry }: { telemetry: RouterTelemetry }) {
  const { setActiveTab, setRfSubTab, setAdvSubMenu } = useConsoleStore();
  const queryClient = useQueryClient();
  const { modem, wifi, clientCounts, mihomo, lan, system, traffic } =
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

  const sccCarriers = modem.carriers.slice(1);
  const weakScc = sccCarriers.find(
    (c) =>
      c.rsrp < 0 &&
      c.rsrp <= -100 &&
      (modem.rsrp <= 0 || modem.rsrp - c.rsrp >= 6 || c.rsrp <= -103)
  );
  const sccDisplay =
    sccCarriers.length >= 2
      ? sccCarriers
          .map((c) =>
            c.rsrp < 0
              ? `${c.band}(${c.bwMhz}M·${c.rsrp})`
              : `${c.band}(${c.bwMhz}M)`
          )
          .join(" + ")
      : sccCarriers.length === 1
        ? sccCarriers[0].rsrp < 0
          ? `${sccCarriers[0].band} (${sccCarriers[0].bwMhz}M · ${sccCarriers[0].rsrp}dBm)`
          : `${sccCarriers[0].band} (${sccCarriers[0].bwMhz}M)`
        : `PCI ${modem.pci}`;

  const sccLabel =
    sccCarriers.length >= 2
      ? `辅载波 SCC1~${sccCarriers.length}`
      : sccCarriers.length === 1
        ? "辅载波 SCC1"
        : "物理小区 PCI";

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
          ROW 2: FULL-WIDTH TRAFFIC CURVE CHART & DETAILED STATISTICS CENTER
         ===================================================================== */}
      <TrafficAnalyticsCenter
        traffic={traffic}
        wanIface={modem.wanIface || "ccmni2"}
        uptimeStr={system.uptimeStr}
        onJumpClients={() => setActiveTab("mihomo")}
      />

      {/* =====================================================================
          ROW 3: 3-COLUMN CORE HARDWARE, RF & WI-FI 7 BENTO CARDS
         ===================================================================== */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* CARD 1: WAN Bearer, System Load, Thermal & Dual Gigabit LAN Health */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-extrabold tracking-tight text-slate-900">
                广域网承载与整机运行状态
              </h2>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("bandlock");
                  setAdvSubMenu("system");
                }}
                className="cursor-pointer text-[12px] font-bold text-indigo-600 transition hover:text-indigo-700"
              >
                系统管理 →
              </button>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/90 px-3.5 py-2.5 text-[12.5px]">
              <div className="flex items-center gap-2 min-w-0">
                <Cpu className="h-4 w-4 shrink-0 text-indigo-600" />
                <span className="truncate font-mono font-extrabold text-slate-900 tabular-nums">
                  {ipv4Clean}
                </span>
              </div>
              <span className="shrink-0 font-mono text-[11px] font-bold text-indigo-600">
                APN {modem.apn || "自动"} · MTU {modem.wanMtu || 1500}
              </span>
            </div>

            <div className="mt-3.5 flex flex-col gap-2.5">
              {/* CPU & Memory Progress */}
              <div className="rounded-xl border border-slate-100 bg-slate-50/75 px-3.5 py-2.5">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-bold text-slate-700">
                    T830 四核 CPU 负载
                  </span>
                  <span className="font-mono font-extrabold text-slate-900 tabular-nums">
                    {system.cpuPct.toFixed(1)}% · 负载{" "}
                    {system.loadAvg.split("/")[0]?.trim() || "0.10"}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                  <div
                    style={{
                      width: `${Math.max(3, Math.min(100, system.cpuPct))}%`,
                    }}
                    className="h-full rounded-full bg-blue-600 transition-all duration-300"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-100 bg-slate-50/75 px-3.5 py-2.5">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-bold text-slate-700">
                    运行内存占用 (RAM)
                  </span>
                  <span className="font-mono font-extrabold text-slate-900 tabular-nums">
                    {system.ramUsedMb} / {system.ramTotalMb} MB (
                    {system.ramPct.toFixed(0)}%)
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                  <div
                    style={{
                      width: `${Math.max(4, Math.min(100, system.ramPct))}%`,
                    }}
                    className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                  />
                </div>
              </div>

              {/* 4-Zone Thermal Strip */}
              <div className="grid grid-cols-4 gap-1.5 text-center font-mono text-[11px] tabular-nums">
                {[
                  { label: "SoC", val: system.temps.socC },
                  { label: "基带", val: system.temps.modemC },
                  { label: "功放", val: system.temps.paC },
                  { label: "Wi-Fi", val: system.temps.wifiC },
                ].map((z) => (
                  <div
                    key={z.label}
                    className="rounded-lg border border-slate-100 bg-slate-50/75 px-1.5 py-1.5"
                  >
                    <div className="font-sans text-[10px] font-semibold text-slate-400">
                      {z.label}
                    </div>
                    <div className="mt-0.5 font-extrabold text-slate-800">
                      {z.val.toFixed(0)}°C
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-3 text-[13px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-slate-500">连续运行时间</span>
              <span className="font-mono font-bold text-slate-800 tabular-nums">
                {system.uptimeStr}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-slate-500">双千兆有线网口</span>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("bandlock");
                  setAdvSubMenu("lan");
                }}
                className="cursor-pointer font-mono font-bold text-indigo-600 tabular-nums hover:text-indigo-700"
              >
                {lan.ports
                  .map((p, idx) =>
                    p.linkUp
                      ? `LAN${idx + 1} ${p.speedMbps >= 1000 ? "1Gbps" : `${p.speedMbps}M`}`
                      : !p.enabled
                        ? `LAN${idx + 1} 已关`
                        : `LAN${idx + 1} 空闲`
                  )
                  .join(" · ")}
              </button>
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

            {weakScc && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab("rf");
                  setRfSubTab("scanner");
                }}
                className="mt-2.5 flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/85 px-3 py-2 text-left text-[11.5px] font-bold text-amber-900 transition hover:bg-amber-100/80"
              >
                <span className="leading-snug">
                  弱场辅载波 {weakScc.band} ({weakScc.rsrp} dBm) 穿墙衰减较大，重传易拖慢主载波响应，建议室内剔除该弱频
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-amber-700" />
              </button>
            )}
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
