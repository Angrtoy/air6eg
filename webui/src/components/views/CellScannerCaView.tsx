"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  Antenna,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Layers,
  Lock,
  Radar,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Unlock,
  Zap,
} from "lucide-react";
import { ColorfulIcon } from "@/components/svg/ColorfulIcons";
import { type RouterTelemetry } from "@/hooks/useRouterTelemetry";
import {
  fetchAir6CellScan,
  normalizeCellScanResult,
  postAir6Api,
  type Air6CarrierCaCombo,
  type Air6CarrierCaProfile,
  type Air6CellScanResult,
  type Air6ScannedCell,
} from "@/lib/air6Api";
import { useConsoleStore } from "@/store/useConsoleStore";

const NR_BAND_ITEMS = [
  { code: "N41", title: "n41", desc: "2.6GHz 移动/广电主力" },
  { code: "N78", title: "n78", desc: "3.5GHz 联通/电信主力" },
  { code: "N28", title: "n28", desc: "700MHz 黄金低频广覆盖" },
  { code: "N79", title: "n79", desc: "4.9GHz 室内高密扩容" },
  { code: "N3", title: "n3", desc: "1800MHz FDD 跨频聚合" },
  { code: "N77", title: "n77", desc: "3.7GHz 国际漫游频段" },
];

const FALLBACK_MATRIX: Air6CarrierCaProfile[] = [
  {
    id: "CMCC",
    name: "中国移动 (含广电共建共享)",
    shortName: "中国移动 / 广电",
    badge: "2.6GHz 160MHz + 700MHz 黄金低频",
    isCurrentSim: true,
    combos: [
      {
        id: "cmcc_n41_2cc",
        title: "n41 + n41 双载波满血聚合",
        subtitle: "100MHz 主载波 + 60MHz 扩容载波",
        ccLabel: "2CC 同频段聚合",
        totalBwMhz: 160,
        peakGbps: "2.32 Gbps",
        preferredArfcn: 504990,
        requiredBands: ["N41"],
        bandsReady: true,
        recommended: true,
        segments: [
          {
            band: "n41 百兆主载波",
            detail: "2524.95 MHz · 频点 504990",
            bwMhz: 100,
            tone: "indigo",
          },
          {
            band: "n41 扩容辅载波",
            detail: "2665.35 MHz · 频点 533070",
            bwMhz: 60,
            tone: "emerald",
          },
        ],
        desc: "优先驻留 504990 (100MHz) 主载波，大流量下载时基站自动叠加 533070 (60MHz) 组成 160MHz 超宽通道。",
      },
      {
        id: "cmcc_n41_n28",
        title: "n41 + n28 高低频跨频聚合",
        subtitle: "2.6GHz 百兆高速 + 700MHz 深度穿墙",
        ccLabel: "2CC 跨频段聚合",
        totalBwMhz: 130,
        peakGbps: "1.88 Gbps",
        preferredArfcn: 504990,
        requiredBands: ["N41", "N28"],
        bandsReady: true,
        recommended: false,
        segments: [
          {
            band: "n41 高速层",
            detail: "2.6GHz TDD · 100MHz",
            bwMhz: 100,
            tone: "indigo",
          },
          {
            band: "n28 穿墙层",
            detail: "700MHz FDD · 30MHz",
            bwMhz: 30,
            tone: "amber",
          },
        ],
        desc: "利用 700MHz 黄金低频保障室内隔墙上行稳定，同时叠加 2.6GHz 下行高速带宽。",
      },
      {
        id: "cmcc_n41_n79",
        title: "n41 + n79 双百兆超密聚合",
        subtitle: "2.6GHz 广域百兆 + 4.9GHz 热点百兆",
        ccLabel: "2CC 双百兆聚合",
        totalBwMhz: 200,
        peakGbps: "2.90 Gbps",
        preferredArfcn: 504990,
        requiredBands: ["N41", "N79"],
        bandsReady: true,
        recommended: false,
        segments: [
          {
            band: "n41 主载波",
            detail: "2.6GHz TDD · 100MHz",
            bwMhz: 100,
            tone: "indigo",
          },
          {
            band: "n79 热点层",
            detail: "4.9GHz TDD · 100MHz",
            bwMhz: 100,
            tone: "sky",
          },
        ],
        desc: "面向核心商圈、高校、交通枢纽与场馆开放的双百兆超大容量组合。",
      },
    ],
  },
  {
    id: "CU",
    name: "中国联通 (共建共享 3.5GHz)",
    shortName: "中国联通",
    badge: "3.5GHz 200MHz 双百兆 + 2.1GHz",
    isCurrentSim: false,
    combos: [
      {
        id: "cu_n78_2cc",
        title: "n78 + n78 双百兆连续聚合",
        subtitle: "3.5GHz 主百兆 + 3.4GHz 共享百兆",
        ccLabel: "2CC 双百兆聚合",
        totalBwMhz: 200,
        peakGbps: "2.90 Gbps",
        preferredArfcn: 633984,
        requiredBands: ["N78"],
        bandsReady: true,
        recommended: true,
        segments: [
          {
            band: "n78 联通主载波",
            detail: "3509.76 MHz · 频点 633984",
            bwMhz: 100,
            tone: "indigo",
          },
          {
            band: "n78 共享辅载波",
            detail: "3408.96 MHz · 频点 627264",
            bwMhz: 100,
            tone: "emerald",
          },
        ],
        desc: "电联共建共享旗舰方案：单站即可叠加两段连续 100MHz C-Band 频谱达 200MHz 满血带宽。",
      },
    ],
  },
  {
    id: "CT",
    name: "中国电信 (共建共享 3.4GHz)",
    shortName: "中国电信",
    badge: "3.4GHz 200MHz 双百兆 + FDD 协同",
    isCurrentSim: false,
    combos: [
      {
        id: "ct_n78_2cc",
        title: "n78 + n78 双百兆满血聚合",
        subtitle: "3.4GHz 主百兆 + 3.5GHz 共享百兆",
        ccLabel: "2CC 双百兆聚合",
        totalBwMhz: 200,
        peakGbps: "2.90 Gbps",
        preferredArfcn: 627264,
        requiredBands: ["N78"],
        bandsReady: true,
        recommended: true,
        segments: [
          {
            band: "n78 电信主载波",
            detail: "3408.96 MHz · 频点 627264",
            bwMhz: 100,
            tone: "indigo",
          },
          {
            band: "n78 共享辅载波",
            detail: "3509.76 MHz · 频点 633984",
            bwMhz: 100,
            tone: "emerald",
          },
        ],
        desc: "电信 5G SA 主力高速组合：锚定 627264 (100MHz) 并按需聚合 633984 (100MHz) 达 200MHz。",
      },
    ],
  },
];

function evalRsrpVisual(rsrp: number) {
  if (!rsrp || rsrp >= 0 || rsrp < -140) {
    return {
      text: "text-slate-400",
      bar: "bg-slate-300",
      badge: "bg-slate-100 text-slate-600",
      label: "待测",
      pct: 10,
    };
  }
  if (rsrp >= -80) {
    return {
      text: "text-emerald-700",
      bar: "bg-emerald-500",
      badge: "bg-emerald-100 text-emerald-800",
      label: "极好",
      pct: Math.min(98, Math.max(82, Math.round((rsrp + 125) * 1.9))),
    };
  }
  if (rsrp >= -92) {
    return {
      text: "text-sky-700",
      bar: "bg-sky-500",
      badge: "bg-sky-100 text-sky-800",
      label: "良好",
      pct: Math.min(82, Math.max(62, Math.round((rsrp + 125) * 1.85))),
    };
  }
  if (rsrp >= -104) {
    return {
      text: "text-amber-700",
      bar: "bg-amber-500",
      badge: "bg-amber-100 text-amber-800",
      label: "一般",
      pct: Math.min(60, Math.max(36, Math.round((rsrp + 128) * 1.6))),
    };
  }
  return {
    text: "text-rose-700",
    bar: "bg-rose-500",
    badge: "bg-rose-100 text-rose-800",
    label: "偏弱",
    pct: 22,
  };
}

function getSegmentColorClass(tone: string) {
  switch (tone) {
    case "emerald":
      return "bg-gradient-to-r from-emerald-500 to-teal-500 text-white";
    case "amber":
      return "bg-gradient-to-r from-amber-500 to-orange-500 text-white";
    case "sky":
      return "bg-gradient-to-r from-sky-500 to-cyan-500 text-white";
    default:
      return "bg-gradient-to-r from-indigo-600 to-blue-600 text-white";
  }
}

export function CellScannerCaView({
  telemetry,
  onRefresh,
  defaultExpandManual = false,
}: {
  telemetry: RouterTelemetry;
  onRefresh: (forceModem?: boolean) => Promise<unknown>;
  defaultExpandManual?: boolean;
}) {
  const { showToast } = useConsoleStore();
  const { modem } = telemetry;

  const [scanData, setScanData] = useState<Air6CellScanResult | null>(null);
  const [scanningMode, setScanningMode] = useState<"fast" | "deep" | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Carrier tab selection (auto-syncs to inserted SIM immediately & on scan)
  const detectInitialTab = (imsiStr: string) => {
    const p = (imsiStr || "").slice(0, 5);
    if (["46001", "46006", "46009", "46010"].includes(p)) return "CU";
    if (["46003", "46005", "46011", "46012"].includes(p)) return "CT";
    return "CMCC";
  };
  const [carrierTab, setCarrierTab] = useState<string>(() =>
    detectInitialTab(modem.imsi)
  );
  const carrierTabTouchedRef = useRef(false);
  const initialScanDoneRef = useRef(false);

  useEffect(() => {
    if (!carrierTabTouchedRef.current && modem.imsi) {
      setCarrierTab(detectInitialTab(modem.imsi));
    }
  }, [modem.imsi]);

  // Collapsible expert manual controls
  const [expandManual, setExpandManual] = useState(defaultExpandManual);
  const [selectedBands, setSelectedBands] = useState<string[]>(
    modem.nrBandsLocked
  );
  const [bandsDirty, setBandsDirty] = useState(false);
  const [lockArfcn, setLockArfcn] = useState(
    modem.cellLockArfcn || String(modem.arfcn || "")
  );
  const [lockPci, setLockPci] = useState(
    modem.cellLockPci || String(modem.pci || "")
  );
  const [cellDirty, setCellDirty] = useState(false);

  useEffect(() => {
    if (!bandsDirty && modem.nrBandsLocked.length > 0) {
      setSelectedBands(modem.nrBandsLocked);
    }
  }, [modem.nrBandsLocked, bandsDirty]);

  useEffect(() => {
    if (!cellDirty) {
      setLockArfcn(modem.cellLockArfcn || String(modem.arfcn || ""));
      setLockPci(modem.cellLockPci || String(modem.pci || ""));
    }
  }, [modem.cellLockArfcn, modem.cellLockPci, modem.arfcn, modem.pci, cellDirty]);

  const syncCarrierTabFromResult = useCallback((res: Air6CellScanResult) => {
    if (carrierTabTouchedRef.current) return;
    const key = res.simCarrierKey;
    if (key === "CU") setCarrierTab("CU");
    else if (key === "CT") setCarrierTab("CT");
    else if (key === "CMCC" || key === "CBN") setCarrierTab("CMCC");
  }, []);

  const runScan = useCallback(
    async (mode: "fast" | "deep", silent = false) => {
      setScanningMode(mode);
      try {
        if (mode === "deep") {
          const res = await postAir6Api<{ scan?: unknown }>({
            action: "cell_scan",
            mode: "deep",
          });
          const parsed = normalizeCellScanResult(res.scan);
          setScanData(parsed);
          syncCarrierTabFromResult(parsed);
          if (!silent) {
            showToast(
              res.message ||
                `深度扫描完成：共发现 ${parsed.totalCount} 个小区扇区`
            );
          }
          await onRefresh(true);
        } else {
          const parsed = await fetchAir6CellScan("fast");
          setScanData(parsed);
          syncCarrierTabFromResult(parsed);
          if (!silent) {
            showToast(`已刷新周边 ${parsed.totalCount} 个基站扇区实时数据`);
          }
        }
      } catch (err) {
        if (!silent) {
          showToast(
            err instanceof Error ? err.message : "基站扫描请求失败",
            "err"
          );
        }
      } finally {
        setScanningMode(null);
      }
    },
    [onRefresh, showToast, syncCarrierTabFromResult]
  );

  useEffect(() => {
    if (initialScanDoneRef.current) return;
    initialScanDoneRef.current = true;
    runScan("fast", true);
  }, [runScan]);

  const executeOptimize = async (
    key: string,
    payload: Record<string, unknown>
  ) => {
    setBusyAction(key);
    try {
      const res = await postAir6Api<{ scan?: unknown; fallback?: boolean }>({
        action: "optimize_cellular",
        ...payload,
      });
      if (res.scan) {
        setScanData(normalizeCellScanResult(res.scan));
      }
      showToast(
        res.message || "网络寻优策略已生效",
        res.fallback ? "err" : "ok"
      );
      setBandsDirty(false);
      setCellDirty(false);
      await onRefresh(true);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "寻优策略执行失败",
        "err"
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleManualBands = async (reset = false) => {
    setBusyAction(reset ? "manual_band_reset" : "manual_band_apply");
    try {
      const res = await postAir6Api({
        action: "set_bandlock",
        reset,
        bands: selectedBands,
      });
      setBandsDirty(false);
      showToast(res.message || "频段策略已更新");
      await onRefresh(true);
      await runScan("fast", true);
    } catch (err) {
      setBandsDirty(false);
      showToast(err instanceof Error ? err.message : "频段设置失败", "err");
      await onRefresh(true);
      await runScan("fast", true);
    } finally {
      setBusyAction(null);
    }
  };

  const handleManualCellLock = async (unlock = false) => {
    setBusyAction(unlock ? "manual_cell_unlock" : "manual_cell_lock");
    try {
      const trimmedPci = lockPci.trim();
      const res = await postAir6Api({
        action: "set_celllock",
        unlock,
        arfcn: Number(lockArfcn.trim()),
        pci: trimmedPci === "" ? undefined : Number(trimmedPci),
      });
      setCellDirty(false);
      showToast(res.message || "小区设置已更新");
      await onRefresh(true);
      await runScan("fast", true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "小区锁定失败", "err");
      await onRefresh(true);
      await runScan("fast", true);
    } finally {
      setBusyAction(null);
    }
  };

  const matrix =
    scanData && scanData.carrierMatrix.length > 0
      ? scanData.carrierMatrix
      : FALLBACK_MATRIX;
  const activeProfile =
    matrix.find((p) => p.id === carrierTab) || matrix[0];

  const cells: Air6ScannedCell[] = scanData?.cells || [];
  const antennas = scanData?.antennas || [];
  const spreadDb = scanData?.antennaSpreadDb || 0;
  const diagnosis = scanData?.diagnosis;

  const isAutoMaxActive =
    !modem.cellLocked && modem.nrBandsLocked.length >= 5;
  const isPrefer100MActive =
    modem.bwMhz >= 100 && (modem.cellLocked || modem.caCount >= 2);

  const primary100MHint =
    carrierTab === "CU"
      ? "联通 633984 · 100MHz"
      : carrierTab === "CT"
        ? "电信 627264 · 100MHz"
        : "移动 504990 · 100MHz";

  return (
    <div className="flex min-w-0 flex-col gap-5">
      {/* =====================================================================
          1. SMART DIAGNOSIS & VISUAL ONE-CLICK OPTIMIZATION CARDS
             (Replaces tedious manual band bitmasks & raw ARFCN guesswork)
         ===================================================================== */}
      <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <ColorfulIcon name="spectrum" size={36} />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[17px] font-extrabold text-slate-900">
                  可视化信号与多载波一键寻优
                </h3>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-mono text-[11.5px] font-extrabold text-indigo-700">
                  免填参数 · 智能替代手动锁频锁小区
                </span>
              </div>
              <p className="mt-0.5 text-[12.5px] font-medium text-slate-500">
                根据当前 SIM 卡运营商与周边基站负载，点击卡片即可一键完成频段协同与百兆主载波优选
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-extrabold ${
                modem.cellLocked
                  ? "bg-amber-100 text-amber-800"
                  : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70"
              }`}
            >
              {modem.cellLocked ? (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  <span>
                    已优选频点 {modem.cellLockArfcn || modem.arfcn}
                    {modem.cellLockPci && modem.cellLockPci !== "0"
                      ? ` / PCI ${modem.cellLockPci}`
                      : " (自动择优扇区)"}
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    当前驻留: {modem.band} · {modem.bwMhz}MHz · PCI {modem.pci}
                  </span>
                </>
              )}
            </span>
          </div>
        </div>

        {/* Live Smart Diagnostic Banner */}
        {diagnosis && (
          <div
            className={`mt-4 flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center ${
              diagnosis.level === "info"
                ? "border-indigo-200/80 bg-gradient-to-r from-indigo-50/75 via-sky-50/60 to-white"
                : diagnosis.level === "warn"
                  ? "border-amber-200/80 bg-amber-50/60"
                  : "border-emerald-200/80 bg-emerald-50/50"
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[14px] font-extrabold text-slate-900">
                <Sparkles
                  className={`h-4 w-4 shrink-0 ${
                    diagnosis.level === "info"
                      ? "text-indigo-600"
                      : diagnosis.level === "warn"
                        ? "text-amber-600"
                        : "text-emerald-600"
                  }`}
                />
                <span>{diagnosis.title}</span>
              </div>
              <p className="mt-1 text-[12.5px] leading-relaxed font-medium text-slate-600">
                {diagnosis.detail}
              </p>
            </div>

            {diagnosis.suggestedAction === "prefer_100m" && (
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() =>
                  executeOptimize("diag_100m", { preset: "prefer_100m" })
                }
                className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-2.5 text-[13px] font-extrabold whitespace-nowrap text-white shadow-xs transition hover:opacity-95 disabled:opacity-60"
              >
                <Zap className="h-3.5 w-3.5" />
                <span>
                  {busyAction === "diag_100m"
                    ? "正在切换百兆主载波..."
                    : "一键优选 100MHz 百兆层"}
                </span>
              </button>
            )}
          </div>
        )}

        {/* 4 Clickable Visual Strategy Preset Cards */}
        <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          {/* Mode 1: Full Auto Multi-Carrier */}
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() =>
              executeOptimize("auto_max_ca", { preset: "auto_max_ca" })
            }
            className={`group flex cursor-pointer flex-col justify-between rounded-2xl border p-4 text-left transition ${
              isAutoMaxActive
                ? "border-emerald-300 bg-emerald-50/45 shadow-2xs"
                : "border-slate-200/80 bg-slate-50/60 hover:border-indigo-200 hover:bg-white"
            } disabled:opacity-60`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Layers className="h-4 w-4" />
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                    isAutoMaxActive
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-200/80 text-slate-600"
                  }`}
                >
                  {busyAction === "auto_max_ca"
                    ? "应用中..."
                    : isAutoMaxActive
                      ? "当前生效 · 推荐"
                      : "推荐日常"}
                </span>
              </div>
              <div className="mt-3 text-[14.5px] font-extrabold text-slate-900">
                智能满血多载波聚合
              </div>
              <p className="mt-1 text-[12px] leading-relaxed font-medium text-slate-500">
                开放三网全部 5G 聚合频段，不锁死单扇区，由基站根据繁忙度自动分配最优主辅载波。
              </p>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-slate-200/60 pt-2.5 text-[11.5px] font-bold text-emerald-700">
              <span>全频段 2CC/3CC 自动协同</span>
              <span>一键应用 →</span>
            </div>
          </button>

          {/* Mode 2: Prefer 100MHz Primary Carrier */}
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() =>
              executeOptimize("prefer_100m", { preset: "prefer_100m" })
            }
            className={`group flex cursor-pointer flex-col justify-between rounded-2xl border p-4 text-left transition ${
              isPrefer100MActive
                ? "border-indigo-300 bg-indigo-50/50 shadow-2xs"
                : "border-slate-200/80 bg-slate-50/60 hover:border-indigo-300 hover:bg-white"
            } disabled:opacity-60`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                  <Zap className="h-4 w-4" />
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                    isPrefer100MActive
                      ? "bg-indigo-600 text-white"
                      : "bg-indigo-100 text-indigo-700"
                  }`}
                >
                  {busyAction === "prefer_100m"
                    ? "正在寻优切换..."
                    : isPrefer100MActive
                      ? "百兆已锁定"
                      : "冲刺极速"}
                </span>
              </div>
              <div className="mt-3 text-[14.5px] font-extrabold text-slate-900">
                百兆主载波优选 (100MHz)
              </div>
              <p className="mt-1 text-[12px] leading-relaxed font-medium text-slate-500">
                优先驻留 100MHz 大带宽主频点，避免被基站分流至窄带宽载波，无信号时自动安全回退。
              </p>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-slate-200/60 pt-2.5 font-mono text-[11.5px] font-bold text-indigo-700">
              <span>{primary100MHint}</span>
              <span className="font-sans">立即优选 →</span>
            </div>
          </button>

          {/* Mode 3: Weak Signal / Indoor Coverage */}
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() =>
              executeOptimize("indoor_coverage", { preset: "indoor_coverage" })
            }
            className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 text-left transition hover:border-amber-300 hover:bg-white disabled:opacity-60"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                <span className="rounded-full bg-amber-100/80 px-2 py-0.5 text-[11px] font-extrabold text-amber-800">
                  {busyAction === "indoor_coverage" ? "优化中..." : "穿墙稳连"}
                </span>
              </div>
              <div className="mt-3 text-[14.5px] font-extrabold text-slate-900">
                弱信号穿墙与保上行
              </div>
              <p className="mt-1 text-[12px] leading-relaxed font-medium text-slate-500">
                激活 700MHz (n28) / 1.8GHz (n3) 低中频段协同，大幅改善室内深处隔墙丢包与直播卡顿。
              </p>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-slate-200/60 pt-2.5 text-[11.5px] font-bold text-amber-700">
              <span>高低频跨频保底</span>
              <span>一键开启 →</span>
            </div>
          </button>

          {/* Mode 4: Reset All Restrictions */}
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() =>
              executeOptimize("unlock_all", { preset: "unlock_all" })
            }
            className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 text-left transition hover:border-sky-300 hover:bg-white disabled:opacity-60"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
                  <Unlock className="h-4 w-4" />
                </span>
                <span className="rounded-full bg-sky-100/80 px-2 py-0.5 text-[11px] font-extrabold text-sky-800">
                  {busyAction === "unlock_all" ? "恢复中..." : "解除限制"}
                </span>
              </div>
              <div className="mt-3 text-[14.5px] font-extrabold text-slate-900">
                解除全部频点与小区锁定
              </div>
              <p className="mt-1 text-[12px] leading-relaxed font-medium text-slate-500">
                清除所有手动频段裁剪或扇区锁定状态，恢复换卡即用的三网自适应搜网模式。
              </p>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-slate-200/60 pt-2.5 text-[11.5px] font-bold text-sky-700">
              <span>恢复默认自由驻留</span>
              <span>立即解锁 →</span>
            </div>
          </button>
        </div>
      </section>

      {/* =====================================================================
          2. THREE-CARRIER (CMCC / CU / CT) 5G SA CARRIER AGGREGATION MATRIX
         ===================================================================== */}
      <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[17px] font-extrabold text-slate-900">
                三网数据卡 5G 载波聚合支持全景图
              </h3>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11.5px] font-extrabold text-emerald-700 ring-1 ring-emerald-200/70">
                2CC / 3CC 多载波硬件已完整启用
              </span>
            </div>
            <p className="mt-0.5 text-[12.5px] font-medium text-slate-500">
              直观展示中国移动（含广电）、中国联通、中国电信数据卡在本机支持的频谱聚合带宽与峰值能力
            </p>
          </div>

          {/* Carrier Switcher Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1">
            {matrix.map((prof) => {
              const selected = activeProfile.id === prof.id;
              return (
                <button
                  key={prof.id}
                  type="button"
                  onClick={() => {
                    carrierTabTouchedRef.current = true;
                    setCarrierTab(prof.id);
                  }}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-extrabold transition ${
                    selected
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span>{prof.shortName}</span>
                  {prof.isCurrentSim && (
                    <span className="rounded-full bg-emerald-600 px-1.5 py-0.2 text-[10px] font-extrabold text-white">
                      当前插卡
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Carrier Combos Grid */}
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {activeProfile.combos.map((combo: Air6CarrierCaCombo) => {
            const busyKey = `combo_${combo.id}`;
            return (
              <div
                key={combo.id}
                className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                  combo.recommended
                    ? "border-indigo-200/90 bg-gradient-to-b from-indigo-50/40 to-white"
                    : "border-slate-200/80 bg-slate-50/45"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-indigo-100 px-2 py-0.5 font-mono text-[11px] font-extrabold text-indigo-700">
                          {combo.ccLabel}
                        </span>
                        {combo.recommended && (
                          <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-extrabold text-emerald-700">
                            主力满血方案
                          </span>
                        )}
                      </div>
                      <h4 className="mt-2 text-[15px] font-extrabold text-slate-900">
                        {combo.title}
                      </h4>
                      <div className="text-[12px] font-semibold text-slate-500">
                        {combo.subtitle}
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <div className="font-mono text-[20px] font-black tracking-tight text-slate-900 tabular-nums">
                        {combo.totalBwMhz}
                        <span className="ml-0.5 text-[11.5px] font-bold text-slate-500">
                          MHz
                        </span>
                      </div>
                      <div className="font-mono text-[11.5px] font-extrabold text-indigo-600 tabular-nums">
                        ≈ {combo.peakGbps}
                      </div>
                    </div>
                  </div>

                  {/* Proportional Spectrum Visualization Bar */}
                  <div className="mt-3.5">
                    <div className="flex h-8 w-full gap-1 overflow-hidden rounded-xl bg-slate-200/70 p-0.5">
                      {combo.segments.map((seg, idx) => {
                        const widthPct = Math.max(
                          22,
                          Math.round((seg.bwMhz / combo.totalBwMhz) * 100)
                        );
                        const shortBand =
                          seg.bwMhz <= 40
                            ? seg.band.split(" ")[0]
                            : seg.band.replace("扩容辅载波", "辅载波");
                        return (
                          <div
                            key={`${combo.id}-seg-${idx}`}
                            style={{ width: `${widthPct}%` }}
                            className={`flex items-center justify-between rounded-lg px-2 text-[11px] font-extrabold shadow-2xs ${getSegmentColorClass(
                              seg.tone
                            )}`}
                            title={`${seg.band} (${seg.detail})`}
                          >
                            <span className="truncate">{shortBand}</span>
                            <span className="ml-1 shrink-0 font-mono">
                              {seg.bwMhz}M
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {combo.segments.map((seg, idx) => (
                        <span
                          key={`${combo.id}-det-${idx}`}
                          className="rounded-md border border-slate-200/80 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600"
                        >
                          {seg.detail}
                        </span>
                      ))}
                    </div>
                  </div>

                  <p className="mt-3 text-[12px] leading-relaxed font-medium text-slate-600">
                    {combo.desc}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-200/70 pt-3">
                  <span
                    className={`inline-flex items-center gap-1 text-[11.5px] font-extrabold ${
                      combo.bandsReady ? "text-emerald-700" : "text-amber-700"
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        combo.bandsReady ? "bg-emerald-500" : "bg-amber-500"
                      }`}
                    />
                    {combo.bandsReady
                      ? "本机频段已就绪"
                      : `需开启 ${combo.requiredBands.join("/")}`}
                  </span>

                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      executeOptimize(busyKey, {
                        preset: "enable_combo",
                        requiredBands: combo.requiredBands,
                        preferredArfcn: combo.preferredArfcn,
                        switchPrimary:
                          activeProfile.isCurrentSim && combo.recommended,
                      })
                    }
                    className={`cursor-pointer rounded-xl px-3 py-1.5 text-[12px] font-extrabold transition disabled:opacity-60 ${
                      activeProfile.isCurrentSim
                        ? "bg-indigo-600 text-white hover:bg-indigo-700"
                        : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {busyAction === busyKey
                      ? "正在下发..."
                      : activeProfile.isCurrentSim
                        ? combo.recommended
                          ? "启用并优选主频点"
                          : "启用此聚合频段"
                        : "预开启对应频段"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* =====================================================================
          3. LIVE SERVING & NEIGHBOR CELL DETAILED SCANNER + 4-ANTENNA MIMO RX
         ===================================================================== */}
      <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center">
          <div className="flex items-start gap-3">
            <ColorfulIcon name="polar-radar" size={36} />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[17px] font-extrabold text-slate-900">
                  周边基站与邻区详细数据扫描
                </h3>
                <span className="rounded-full bg-sky-50 px-2.5 py-0.5 font-mono text-[11.5px] font-bold text-sky-700">
                  共 {cells.length} 个扇区 · 同频邻区 {scanData?.intraCount ?? 0} · 异频层{" "}
                  {scanData?.interCount ?? 0}
                </span>
                {scanData?.scannedAt && (
                  <span className="font-mono text-[11.5px] font-semibold text-slate-400">
                    更新于 {scanData.scannedAt}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[12.5px] font-medium text-slate-500">
                实时读取周边基站物理小区号 (PCI)、中心频率、频谱带宽、信噪比与双载波共站关系，支持一键点选驻留
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={scanningMode !== null || Boolean(busyAction)}
              onClick={() => runScan("fast", false)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-[12.5px] font-extrabold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  scanningMode === "fast" ? "animate-spin text-indigo-600" : ""
                }`}
              />
              <span>
                {scanningMode === "fast" ? "扫描中..." : "快速无损扫描 (不断网)"}
              </span>
            </button>

            <button
              type="button"
              disabled={scanningMode !== null || Boolean(busyAction)}
              onClick={() => runScan("deep", false)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2 text-[12.5px] font-extrabold text-white shadow-xs transition hover:opacity-95 disabled:opacity-60"
              title="多帧无损深度采样周边同频与异频 100MHz/60MHz 载波扇区，全程不断网"
            >
              <Radar
                className={`h-3.5 w-3.5 ${
                  scanningMode === "deep" ? "animate-spin" : ""
                }`}
              />
              <span>
                {scanningMode === "deep"
                  ? "正在深度多帧扫描 (不断网)..."
                  : "深度多帧扫描 (同异频全采集)"}
              </span>
            </button>
          </div>
        </div>

        {scanningMode === "deep" && (
          <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-[12.5px] font-bold text-indigo-800">
            <RefreshCw className="h-4 w-4 shrink-0 animate-spin text-indigo-600" />
            <span>
              正在执行多帧无损射频测量，采集周边同频与异频载波扇区信号强度（全程不断网），请稍候...
            </span>
          </div>
        )}

        {/* Scanned Cells: Mobile Cards (< md) + Desktop Table (>= md) */}
        <div className="mt-4 min-w-0">
          {cells.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 py-12 text-center">
              <Compass className="h-9 w-9 text-slate-300" />
              <div className="mt-2 text-[14px] font-extrabold text-slate-600">
                {scanningMode
                  ? "正在采集周边基站详细射频数据..."
                  : "暂未读取到周边小区数据"}
              </div>
              <div className="mt-1 text-[12px] text-slate-400">
                请确认已插入有效 SIM 卡并开启蜂窝射频后点击上方扫描按钮
              </div>
            </div>
          ) : (
            <>
              {/* Mobile Stacked Cards */}
              <div className="flex flex-col gap-3 md:hidden">
                {cells.map((cell) => {
                  const sigVis = evalRsrpVisual(cell.rsrp);
                  const rowBusy = busyAction === `cell_${cell.key}`;
                  return (
                    <div
                      key={`m-${cell.key}`}
                      className={`rounded-2xl border p-3.5 ${
                        cell.isServing
                          ? "border-sky-200 bg-sky-50/75"
                          : cell.is100M
                            ? "border-indigo-200/80 bg-indigo-50/35"
                            : "border-slate-200/80 bg-slate-50/75"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold ${
                              cell.isServing
                                ? "bg-sky-600 text-white"
                                : cell.role === "INTER_FREQ"
                                  ? "bg-indigo-100 text-indigo-700"
                                  : "bg-slate-200/90 text-slate-700"
                            }`}
                          >
                            {cell.isServing
                              ? "当前主载波"
                              : cell.role === "INTER_FREQ"
                                ? "异频可聚合"
                                : "同频邻区"}
                          </span>
                          <span className="font-mono text-[14px] font-black text-slate-900">
                            {cell.band}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-extrabold ${
                              cell.bwMhz >= 100
                                ? "bg-emerald-600 text-white"
                                : "bg-sky-100 text-sky-800"
                            }`}
                          >
                            {cell.bwMhz}MHz
                          </span>
                        </div>

                        {cell.isLocked ? (
                          <button
                            type="button"
                            disabled={Boolean(busyAction)}
                            onClick={() =>
                              executeOptimize(`cell_${cell.key}`, {
                                preset: "unlock_all",
                              })
                            }
                            className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11.5px] font-extrabold text-amber-800"
                          >
                            {rowBusy ? "解锁中" : "解除锁定"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={Boolean(busyAction)}
                            onClick={() =>
                              executeOptimize(`cell_${cell.key}`, {
                                preset: "lock_cell",
                                arfcn: cell.arfcn,
                                pci: cell.pci,
                              })
                            }
                            className={`rounded-lg px-2.5 py-1 text-[11.5px] font-extrabold ${
                              cell.is100M && !cell.isServing
                                ? "bg-indigo-600 text-white"
                                : "border border-slate-200 bg-white text-slate-700"
                            }`}
                          >
                            {rowBusy
                              ? "接入中"
                              : cell.isServing
                                ? "固定扇区"
                                : "优选接入"}
                          </button>
                        )}
                      </div>

                      <div className="mt-2 flex items-center justify-between font-mono text-[12px] font-bold text-slate-700 tabular-nums">
                        <span>
                          PCI {cell.pci} · 频点 {cell.arfcn}
                        </span>
                        <span className={sigVis.text}>
                          {cell.rsrp} dBm ({sigVis.label})
                        </span>
                      </div>

                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                        <div
                          className={`h-full rounded-full ${sigVis.bar}`}
                          style={{ width: `${sigVis.pct}%` }}
                        />
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px] font-medium text-slate-500">
                        <span className="font-mono">
                          {cell.freqMhz > 0 ? `${cell.freqMhz.toFixed(2)} MHz` : ""} · SINR{" "}
                          {cell.sinr >= 0 ? `+${cell.sinr.toFixed(1)}` : cell.sinr.toFixed(1)} dB
                        </span>
                        {cell.gnbId > 0 && (
                          <span className="font-mono">gNB {cell.gnbId}</span>
                        )}
                      </div>
                      <div className="mt-1 text-[11.5px] font-semibold text-slate-600">
                        {cell.caHint}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Full Detailed Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[900px] border-separate border-spacing-y-2.5 text-left">
              <thead>
                <tr className="text-[12px] font-bold text-slate-500">
                  <th className="px-3.5 py-1">小区角色与状态</th>
                  <th className="px-3 py-1">频段 · 中心频率 · 带宽</th>
                  <th className="px-3 py-1">物理参数 (PCI / 频点 / 基站号)</th>
                  <th className="px-3 py-1">信号强度与纯净度</th>
                  <th className="px-3 py-1">载波聚合与吞吐评估</th>
                  <th className="px-3.5 py-1 text-right">可视化操作</th>
                </tr>
              </thead>
              <tbody className="text-[13px]">
                {cells.map((cell) => {
                  const sigVis = evalRsrpVisual(cell.rsrp);
                  const rowBusy = busyAction === `cell_${cell.key}`;
                  const rowBg = cell.isServing
                    ? "bg-sky-50/80 border-sky-200/90"
                    : cell.isScc
                      ? "bg-emerald-50/75 border-emerald-200/90"
                      : cell.is100M
                        ? "bg-indigo-50/35 border-indigo-200/70"
                        : "bg-slate-50/80 border-slate-200/75";

                  return (
                    <tr key={cell.key} className={`${rowBg} font-semibold text-slate-800`}>
                      {/* Col 1: Role & Source */}
                      <td className="rounded-l-2xl border-y border-l border-inherit px-3.5 py-3.5 whitespace-nowrap">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-1.5">
                            {cell.isServing ? (
                              <span className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-2 py-0.5 text-[11.5px] font-extrabold text-white">
                                <span className="h-1.5 w-1.5 rounded-full bg-white" />
                                当前主载波 PCC
                              </span>
                            ) : cell.isScc ? (
                              <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-2 py-0.5 text-[11.5px] font-extrabold text-white">
                                当前辅载波 {cell.role}
                              </span>
                            ) : cell.role === "INTER_FREQ" ? (
                              <span className="rounded-md bg-indigo-100 px-2 py-0.5 text-[11.5px] font-extrabold text-indigo-700">
                                异频可聚合层
                              </span>
                            ) : (
                              <span className="rounded-md bg-slate-200/80 px-2 py-0.5 text-[11.5px] font-bold text-slate-700">
                                同频相邻扇区
                              </span>
                            )}

                            {cell.isLocked && (
                              <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[11px] font-extrabold text-amber-800">
                                已优选锁定
                              </span>
                            )}
                          </div>

                          <span className="text-[11px] font-medium text-slate-500">
                            {cell.source === "live"
                              ? "● 实时在网测量"
                              : cell.source === "probed"
                                ? "◉ 深度跨频实测"
                                : "○ 异频探测缓存"}
                          </span>
                        </div>
                      </td>

                      {/* Col 2: Band, Exact MHz & Bandwidth */}
                      <td className="border-y border-inherit px-3 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[14.5px] font-black text-slate-900">
                            {cell.band}
                          </span>
                          <span className="font-mono text-[12.5px] font-bold text-slate-600 tabular-nums">
                            {cell.freqMhz > 0 ? `${cell.freqMhz.toFixed(2)} MHz` : cell.rat}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 font-mono text-[11.5px] font-extrabold ${
                              cell.bwMhz >= 100
                                ? "bg-emerald-600 text-white shadow-2xs"
                                : cell.bwMhz >= 60
                                  ? "bg-sky-100 text-sky-800"
                                  : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {cell.bwMhz} MHz
                          </span>
                        </div>
                        <div className="mt-1 text-[11.5px] font-medium text-slate-500">
                          {cell.layerTag}
                        </div>
                      </td>

                      {/* Col 3: PCI, ARFCN, gNB ID, TAC, TA */}
                      <td className="border-y border-inherit px-3 py-3.5 whitespace-nowrap">
                        <div className="font-mono text-[13.5px] font-extrabold text-slate-900 tabular-nums">
                          PCI {cell.pci}{" "}
                          <span className="text-slate-300">|</span> 频点{" "}
                          {cell.arfcn}
                        </div>
                        <div className="mt-1 font-mono text-[11.5px] font-medium text-slate-500 tabular-nums">
                          {cell.gnbId > 0 ? (
                            <>
                              基站 gNB {cell.gnbId}
                              {cell.tacDec > 0 ? ` · TAC ${cell.tacDec}` : ""}
                              {cell.ta !== undefined ? ` · TA ${cell.ta}` : ""}
                            </>
                          ) : (
                            <span>周边邻区广播测量 (驻留后解码基站号)</span>
                          )}
                        </div>
                      </td>

                      {/* Col 4: RSRP, SINR, RSRQ + Bar */}
                      <td className="border-y border-inherit px-3 py-3.5 whitespace-nowrap">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-mono text-[14px] font-black tabular-nums ${sigVis.text}`}
                          >
                            {cell.rsrp} dBm
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.2 text-[10.5px] font-extrabold ${sigVis.badge}`}
                          >
                            {sigVis.label} · {cell.qualityScore}分
                          </span>
                        </div>
                        <div className="my-1.5 h-1.5 w-36 overflow-hidden rounded-full bg-slate-200/80">
                          <div
                            className={`h-full rounded-full ${sigVis.bar}`}
                            style={{ width: `${sigVis.pct}%` }}
                          />
                        </div>
                        <div className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
                          SINR {cell.sinr >= 0 ? `+${cell.sinr.toFixed(1)}` : cell.sinr.toFixed(1)} dB · RSRQ{" "}
                          {cell.rsrq.toFixed(1)} dB
                        </div>
                      </td>

                      {/* Col 5: CA Co-site Hint & Measured Speed */}
                      <td className="border-y border-inherit px-3 py-3.5">
                        <div className="max-w-[230px] text-[12px] leading-snug font-bold text-slate-700">
                          {cell.caHint}
                        </div>
                        {cell.measuredMbps ? (
                          <span className="mt-1 inline-block rounded-md bg-emerald-100/90 px-2 py-0.5 font-mono text-[11px] font-extrabold text-emerald-800">
                            历史实测峰值 ~{cell.measuredMbps} Mbps
                          </span>
                        ) : cell.coSiteCaReady ? (
                          <span className="mt-1 inline-block rounded-md bg-indigo-100/80 px-2 py-0.5 text-[11px] font-extrabold text-indigo-700">
                            支持多载波叠加
                          </span>
                        ) : null}
                      </td>

                      {/* Col 6: One-Click Action */}
                      <td className="rounded-r-2xl border-y border-r border-inherit px-3.5 py-3.5 text-right whitespace-nowrap">
                        {cell.isLocked ? (
                          <button
                            type="button"
                            disabled={Boolean(busyAction)}
                            onClick={() =>
                              executeOptimize(`cell_${cell.key}`, {
                                preset: "unlock_all",
                              })
                            }
                            className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-[12px] font-extrabold text-amber-800 transition hover:bg-amber-100 disabled:opacity-60"
                          >
                            <Unlock className="h-3.5 w-3.5" />
                            <span>{rowBusy ? "解锁中..." : "解除锁定"}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={Boolean(busyAction)}
                            onClick={() =>
                              executeOptimize(`cell_${cell.key}`, {
                                preset: "lock_cell",
                                arfcn: cell.arfcn,
                                pci: cell.pci,
                              })
                            }
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[12px] font-extrabold transition disabled:opacity-60 ${
                              cell.isServing
                                ? "border border-sky-200 bg-white text-sky-700 hover:bg-sky-50"
                                : cell.is100M
                                  ? "bg-indigo-600 text-white shadow-2xs hover:bg-indigo-700"
                                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                            }`}
                          >
                            <Lock className="h-3 w-3" />
                            <span>
                              {rowBusy
                                ? "正在接入..."
                                : cell.isServing
                                  ? "固定此扇区"
                                  : "优选接入"}
                            </span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
              </div>
            </>
          )}
        </div>

        {/* 4x4 MIMO Four-Antenna Receive Balance Card */}
        {antennas.length > 0 && (
          <div className="mt-5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Antenna className="h-4 w-4 text-indigo-600" />
                <span className="text-[14px] font-extrabold text-slate-900">
                  内置四天线 4x4 MIMO 实时接收均衡度
                </span>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-extrabold ${
                  spreadDb <= 6
                    ? "bg-emerald-100 text-emerald-800"
                    : spreadDb <= 11
                      ? "bg-sky-100 text-sky-800"
                      : "bg-amber-100 text-amber-800"
                }`}
              >
                四路信号极差 {spreadDb} dB ·{" "}
                {spreadDb <= 6
                  ? "摆放朝向极佳"
                  : spreadDb <= 11
                    ? "均衡良好"
                    : "建议微调机身朝向约 30°"}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {antennas.map((ant) => {
                const v = evalRsrpVisual(ant.rsrp);
                return (
                  <div
                    key={ant.id}
                    className="rounded-xl border border-slate-200/70 bg-white p-3"
                  >
                    <div className="flex items-center justify-between text-[12px] font-bold text-slate-600">
                      <span>{ant.label}</span>
                      <span className="font-mono text-[11.5px] font-extrabold text-indigo-600 tabular-nums">
                        SINR {ant.sinr >= 0 ? `+${ant.sinr}` : ant.sinr} dB
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between">
                      <span
                        className={`font-mono text-[18px] font-black tabular-nums ${v.text}`}
                      >
                        {ant.rsrp}{" "}
                        <span className="text-[11.5px] font-bold text-slate-400">
                          dBm
                        </span>
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.2 text-[10.5px] font-extrabold ${v.badge}`}
                      >
                        {v.label}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${v.bar}`}
                        style={{ width: `${v.pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* =====================================================================
          4. COLLAPSIBLE EXPERT MANUAL OVERRIDE DRAWER
         ===================================================================== */}
      <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white shadow-[0_4px_20px_-4px_rgba(15,23,42,0.03)]">
        <button
          type="button"
          onClick={() => setExpandManual((v) => !v)}
          className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-slate-50/70 sm:px-6"
        >
          <div className="flex items-center gap-2.5">
            <Activity className="h-4 w-4 text-slate-500" />
            <div>
              <span className="text-[14.5px] font-extrabold text-slate-800">
                专家手动微调（自定义勾选 5G 频段 / 手动输入频点与 PCI）
              </span>
              <span className="ml-2 hidden text-[12px] font-medium text-slate-400 sm:inline">
                上方可视化卡片已覆盖绝大多数场景，仅在特定测试时展开使用
              </span>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-[12.5px] font-bold text-slate-500">
            <span>{expandManual ? "收起手动参数" : "展开手动参数"}</span>
            {expandManual ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </span>
        </button>

        {expandManual && (
          <div className="grid grid-cols-1 gap-5 border-t border-slate-100 p-5 md:grid-cols-2 sm:p-6">
            {/* Left: Manual 5G SA Band Checkboxes */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/70 bg-slate-50/40 p-4">
              <div>
                <div className="flex items-center justify-between">
                  <h4 className="text-[15px] font-extrabold text-slate-900">
                    手动勾选允许驻留的 5G 频段
                  </h4>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11.5px] font-extrabold text-indigo-700">
                    已选 {selectedBands.length} 个频段
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {NR_BAND_ITEMS.map((item) => {
                    const checked = selectedBands.includes(item.code);
                    return (
                      <button
                        key={item.code}
                        type="button"
                        onClick={() => {
                          setBandsDirty(true);
                          setSelectedBands((prev) =>
                            prev.includes(item.code)
                              ? prev.filter((x) => x !== item.code)
                              : [...prev, item.code]
                          );
                        }}
                        className={`flex cursor-pointer items-start gap-2 rounded-xl border p-2.5 text-left transition ${
                          checked
                            ? "border-indigo-300 bg-indigo-50/75"
                            : "border-slate-200/70 bg-white hover:border-slate-300"
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded text-[10.5px] font-bold ${
                            checked
                              ? "bg-indigo-600 text-white"
                              : "border border-slate-300 bg-white"
                          }`}
                        >
                          {checked ? "✓" : ""}
                        </span>
                        <div className="min-w-0">
                          <div className="font-mono text-[13.5px] font-extrabold text-slate-900">
                            {item.title}
                          </div>
                          <div className="truncate text-[11px] font-medium text-slate-500">
                            {item.desc}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => handleManualBands(false)}
                  className="cursor-pointer rounded-xl bg-indigo-600 py-2 text-[13px] font-extrabold text-white transition hover:bg-indigo-700 disabled:opacity-60"
                >
                  保存频段选择
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => handleManualBands(true)}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 text-[13px] font-bold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>恢复默认全频段</span>
                </button>
              </div>
            </div>

            {/* Right: Manual ARFCN + PCI Input */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/70 bg-slate-50/40 p-4">
              <div>
                <div className="flex items-center justify-between">
                  <h4 className="text-[15px] font-extrabold text-slate-900">
                    手动输入中心频点与物理小区号
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      setCellDirty(true);
                      setLockArfcn(String(modem.arfcn || ""));
                      setLockPci(String(modem.pci || ""));
                    }}
                    className="cursor-pointer text-[12px] font-bold text-indigo-600 hover:underline"
                  >
                    填入当前小区 ({modem.arfcn}/{modem.pci})
                  </button>
                </div>

                <div className="mt-3 flex flex-col gap-3">
                  <div>
                    <label className="mb-1 block text-[12px] font-bold text-slate-600">
                      下行中心频点 (NR-ARFCN)
                    </label>
                    <input
                      type="text"
                      value={lockArfcn}
                      onChange={(e) => {
                        setCellDirty(true);
                        setLockArfcn(e.target.value);
                      }}
                      placeholder="例如 504990、533070、627264"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-[13.5px] font-bold text-slate-900 outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-bold text-slate-600">
                      物理小区标识 (PCI: 0 ~ 1007)
                    </label>
                    <input
                      type="text"
                      value={lockPci}
                      onChange={(e) => {
                        setCellDirty(true);
                        setLockPci(e.target.value);
                      }}
                      placeholder="例如 198 或 454"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-[13.5px] font-bold text-slate-900 outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => handleManualCellLock(false)}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2 text-[13px] font-extrabold text-white transition hover:bg-indigo-700 disabled:opacity-60"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>锁定指定小区</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => handleManualCellLock(true)}
                  className="cursor-pointer rounded-xl border border-slate-200 bg-white py-2 text-[13px] font-bold text-slate-700 hover:bg-slate-50"
                >
                  解除小区锁定
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
