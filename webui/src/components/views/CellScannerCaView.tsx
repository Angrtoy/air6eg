"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Antenna,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Edit3,
  Info,
  Layers,
  Lock,
  Radar,
  Radio,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
  Unlock,
  Zap,
} from "lucide-react";
import { ColorfulIcon } from "@/components/svg/ColorfulIcons";
import { Switch } from "@/components/ui/Switch";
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
  { code: "N41", title: "n41", freq: "2.6GHz", desc: "移动/广电主力 · 支持 2CC/3CC" },
  { code: "N28", title: "n28", freq: "700MHz", desc: "黄金低频 · 可与 n41/n78 聚合" },
  { code: "N79", title: "n79", freq: "4.9GHz", desc: "高密百兆热点 · 可聚合 n41/n28" },
  { code: "N78", title: "n78", freq: "3.5GHz", desc: "联通/电信主力 · 支持 2CC~4CC" },
  { code: "N1", title: "n1", freq: "2.1GHz", desc: "联通/电信主力 FDD · 双向聚合 n78" },
  { code: "N3", title: "n3", freq: "1.8GHz", desc: "FDD 重耕频段 · 跨频 2CC/3CC" },
  { code: "N8", title: "n8", freq: "900MHz", desc: "深度穿墙低频 · 可与 n41/n78 聚合" },
  { code: "N77", title: "n77", freq: "3.7GHz", desc: "国际漫游频段 (大陆卡勿混开)" },
];

const FALLBACK_MATRIX: Air6CarrierCaProfile[] = [
  {
    id: "CMCC",
    name: "中国移动 (含广电共建共享)",
    shortName: "中国移动 / 广电",
    badge: "2.6GHz 2CC/3CC + 700MHz 高低频聚合 + 4.9GHz",
    isCurrentSim: true,
    combos: [
      {
        id: "cmcc_n41_2cc",
        title: "仅限 n41 (2CC / 3CC 同频满血)",
        subtitle: "屏蔽 n28 防掉低频 · 100M + 60M 并发",
        ccLabel: "真 2CC/3CC 并发",
        caSupportType: "hw_ca",
        totalBwMhz: 160,
        peakGbps: "2.32 Gbps",
        preferredArfcn: 504990,
        requiredBands: ["N41"],
        bandsReady: true,
        exactActive: false,
        recommended: true,
        segments: [
          { band: "n41 百兆主载波", detail: "2524.95 MHz · 频点 504990", bwMhz: 100, tone: "indigo" },
          { band: "n41 扩容辅载波", detail: "2665.35 MHz · 频点 533070", bwMhz: 60, tone: "emerald" },
        ],
        desc: "强制仅用 2.6GHz（彻底防掉 30MHz n28）；CA-232 引擎已完整打通 n41C 双载波 (160MHz) 与 n41 三载波聚合，并发下载时自动叠加辅载波。",
      },
      {
        id: "cmcc_n41_n28",
        title: "n41 + n28 (高低频真 2CC/3CC)",
        subtitle: "2.6GHz 百兆高速 + 700MHz 黄金穿墙",
        ccLabel: "真 2CC/3CC 并发",
        caSupportType: "hw_ca",
        totalBwMhz: 190,
        peakGbps: "2.60 Gbps",
        preferredArfcn: 504990,
        requiredBands: ["N41", "N28"],
        bandsReady: true,
        exactActive: false,
        recommended: false,
        segments: [
          { band: "n41 主载波", detail: "2.6GHz TDD · 100MHz", bwMhz: 100, tone: "indigo" },
          { band: "n41 扩容层", detail: "2.6GHz TDD · 60MHz", bwMhz: 60, tone: "emerald" },
          { band: "n28 穿墙层", detail: "700MHz FDD · 30MHz", bwMhz: 30, tone: "amber" },
        ],
        desc: "CA-232 + MML1 架构新增解锁：硬件原生支持 CA_n28A-n41A (130MHz) 与 CA_n28A-n41C (190MHz 3CC) 高低频真并发，兼顾高速下行与隔墙稳上行。",
      },
      {
        id: "cmcc_n41_n79",
        title: "n41 + n79 (双百兆 / 3CC 并发)",
        subtitle: "2.6GHz 广域百兆 + 4.9GHz 热点百兆",
        ccLabel: "真 2CC/3CC 并发",
        caSupportType: "hw_ca",
        totalBwMhz: 260,
        peakGbps: "3.45 Gbps",
        preferredArfcn: 504990,
        requiredBands: ["N41", "N79"],
        bandsReady: true,
        exactActive: false,
        recommended: false,
        segments: [
          { band: "n41 广域层", detail: "2.6GHz TDD · 160MHz", bwMhz: 160, tone: "indigo" },
          { band: "n79 热点层", detail: "4.9GHz TDD · 100MHz", bwMhz: 100, tone: "sky" },
        ],
        desc: "精准锁定 n41 + n79，支持 CA_n41A-n79A (200MHz) 及 CA_n41C-n79A (260MHz 3CC) 跨频并发，适合商圈、高校与核心城区。",
      },
      {
        id: "cmcc_n41_n8",
        title: "n41 + n8 (2.6G + 900M 穿墙 2CC/3CC)",
        subtitle: "2.6GHz 百兆高速 + 900MHz 深度穿墙聚合",
        ccLabel: "真 2CC/3CC 并发",
        caSupportType: "hw_ca",
        totalBwMhz: 170,
        peakGbps: "2.45 Gbps",
        preferredArfcn: 504990,
        requiredBands: ["N41", "N8"],
        bandsReady: true,
        exactActive: false,
        recommended: false,
        segments: [
          { band: "n41 高速层", detail: "2.6GHz TDD · 160MHz", bwMhz: 160, tone: "indigo" },
          { band: "n8 穿墙层", detail: "900MHz FDD · 10MHz", bwMhz: 10, tone: "amber" },
        ],
        desc: "CA-232 满血扩频新增：原生支持 CA_n8A-n41A 及 CA_n8A-n41C 双向高低频聚合，兼顾百兆下行与 900MHz 深度穿墙保上行。",
      },
    ],
  },
  {
    id: "CU",
    name: "中国联通 (共建共享 3.5GHz)",
    shortName: "中国联通",
    badge: "3.5GHz 双百兆 2CC~4CC + FDD 并发",
    isCurrentSim: false,
    combos: [
      {
        id: "cu_n78_2cc",
        title: "仅限 n78 (双百兆 2CC~4CC)",
        subtitle: "屏蔽低频防掉速 · 3.5G + 3.4G 200MHz+ 并发",
        ccLabel: "真 2CC~4CC 并发",
        caSupportType: "hw_ca",
        totalBwMhz: 200,
        peakGbps: "2.90 Gbps",
        preferredArfcn: 633984,
        requiredBands: ["N78"],
        bandsReady: true,
        exactActive: false,
        recommended: true,
        segments: [
          { band: "n78 联通主载波", detail: "3509.76 MHz · 频点 633984", bwMhz: 100, tone: "indigo" },
          { band: "n78 共享辅载波", detail: "3408.96 MHz · 频点 627264", bwMhz: 100, tone: "emerald" },
        ],
        desc: "电联共建共享旗舰方案：精准锁定仅允许 n78，单站叠加两段连续 100MHz 达 200MHz（3CC/4CC 覆盖区最高支持 300~400MHz）。",
      },
      {
        id: "cu_n78_n1",
        title: "n78 + n1 (3.5G + 2.1G 双向 2CC/3CC)",
        subtitle: "电联主力 FDD 2.1GHz + 3.5GHz 双百兆并发",
        ccLabel: "真 2CC/3CC 并发",
        caSupportType: "hw_ca",
        totalBwMhz: 220,
        peakGbps: "3.15 Gbps",
        preferredArfcn: 633984,
        requiredBands: ["N78", "N1"],
        bandsReady: true,
        exactActive: false,
        recommended: false,
        segments: [
          { band: "n78 高速层", detail: "3.5GHz TDD · 200MHz", bwMhz: 200, tone: "indigo" },
          { band: "n1 主力 FDD", detail: "2.1GHz FDD · 20MHz", bwMhz: 20, tone: "emerald" },
        ],
        desc: "CA-232 满血扩频新增：完整解锁 n1 (2100MHz) 与 n78 双向主辅载波聚合 (CA_n1A-n78A / CA_n1A-n78C)。",
      },
      {
        id: "cu_n78_n3",
        title: "n78 + n3 (3.5G + 1.8G 2CC/3CC)",
        subtitle: "3.5GHz 双百兆 + 1.8GHz FDD 跨频聚合",
        ccLabel: "真 2CC/3CC 并发",
        caSupportType: "hw_ca",
        totalBwMhz: 240,
        peakGbps: "3.20 Gbps",
        preferredArfcn: 633984,
        requiredBands: ["N78", "N3"],
        bandsReady: true,
        exactActive: false,
        recommended: false,
        segments: [
          { band: "n78 高速层", detail: "3.5GHz TDD · 200MHz", bwMhz: 200, tone: "indigo" },
          { band: "n3 覆盖层", detail: "1.8GHz FDD · 40MHz", bwMhz: 40, tone: "amber" },
        ],
        desc: "支持 CA_n3A-n78A (140MHz) 及 CA_n3A-n78C (240MHz 3CC) 跨频并发，兼顾 3.5GHz 高速下行与 1.8GHz 低时延上行。",
      },
      {
        id: "cu_n78_n8",
        title: "n78 + n8 (3.5G + 900M 穿墙 2CC/3CC)",
        subtitle: "3.5GHz 高速百兆 + 900MHz 联通穿墙频段",
        ccLabel: "真 2CC/3CC 并发",
        caSupportType: "hw_ca",
        totalBwMhz: 210,
        peakGbps: "3.00 Gbps",
        preferredArfcn: 633984,
        requiredBands: ["N78", "N8"],
        bandsReady: true,
        exactActive: false,
        recommended: false,
        segments: [
          { band: "n78 高速层", detail: "3.5GHz TDD · 200MHz", bwMhz: 200, tone: "indigo" },
          { band: "n8 穿墙层", detail: "900MHz FDD · 10MHz", bwMhz: 10, tone: "sky" },
        ],
        desc: "CA-232 满血扩频新增：支持联通 900MHz n8 与 3.5GHz n78 双向聚合 (CA_n8A-n78A / CA_n8A-n78C)，偏远及深室内稳上行利器。",
      },
      {
        id: "cu_n78_n28",
        title: "n78 + n28 (3.5G + 700M 2CC/3CC)",
        subtitle: "3.5GHz 高速层 + 700MHz 黄金低频聚合",
        ccLabel: "真 2CC/3CC 并发",
        caSupportType: "hw_ca",
        totalBwMhz: 230,
        peakGbps: "3.05 Gbps",
        preferredArfcn: 633984,
        requiredBands: ["N78", "N28"],
        bandsReady: true,
        exactActive: false,
        recommended: false,
        segments: [
          { band: "n78 高速层", detail: "3.5GHz TDD · 200MHz", bwMhz: 200, tone: "indigo" },
          { band: "n28 穿墙层", detail: "700MHz FDD · 30MHz", bwMhz: 30, tone: "sky" },
        ],
        desc: "支持 CA_n28A-n78A (130MHz) 及 CA_n28A-n78C (230MHz 3CC) 高低频并发，兼顾 C-Band 高速下行与低频穿墙。",
      },
    ],
  },
  {
    id: "CT",
    name: "中国电信 (共建共享 3.4GHz)",
    shortName: "中国电信",
    badge: "3.4GHz 双百兆 2CC~4CC + FDD 并发",
    isCurrentSim: false,
    combos: [
      {
        id: "ct_n78_2cc",
        title: "仅限 n78 (双百兆 2CC~4CC)",
        subtitle: "屏蔽低频防掉速 · 3.4G + 3.5G 200MHz+ 并发",
        ccLabel: "真 2CC~4CC 并发",
        caSupportType: "hw_ca",
        totalBwMhz: 200,
        peakGbps: "2.90 Gbps",
        preferredArfcn: 627264,
        requiredBands: ["N78"],
        bandsReady: true,
        exactActive: false,
        recommended: true,
        segments: [
          { band: "n78 电信主载波", detail: "3408.96 MHz · 频点 627264", bwMhz: 100, tone: "indigo" },
          { band: "n78 共享辅载波", detail: "3509.76 MHz · 频点 633984", bwMhz: 100, tone: "emerald" },
        ],
        desc: "电信 5G SA 主力高速方案：精准锁定仅允许 n78，锚定 627264 (100MHz) 并叠加共享百兆达 200MHz（3CC/4CC 区最高 300~400MHz）。",
      },
      {
        id: "ct_n78_n1",
        title: "n78 + n1 (3.4G + 2.1G 双向 2CC/3CC)",
        subtitle: "电信主力 FDD 2.1GHz + 3.4GHz 双百兆并发",
        ccLabel: "真 2CC/3CC 并发",
        caSupportType: "hw_ca",
        totalBwMhz: 220,
        peakGbps: "3.15 Gbps",
        preferredArfcn: 627264,
        requiredBands: ["N78", "N1"],
        bandsReady: true,
        exactActive: false,
        recommended: false,
        segments: [
          { band: "n78 主载波", detail: "3.4GHz TDD · 200MHz", bwMhz: 200, tone: "indigo" },
          { band: "n1 主力 FDD", detail: "2.1GHz FDD · 20MHz", bwMhz: 20, tone: "emerald" },
        ],
        desc: "CA-232 满血扩频新增：完整解锁电信 2.1GHz n1 与 3.4GHz n78 双向聚合 (CA_n1A-n78A / CA_n1A-n78C)。",
      },
      {
        id: "ct_n78_n3",
        title: "n78 + n3 (3.4G + 1.8G 2CC/3CC)",
        subtitle: "3.4GHz 双百兆 + 1.8GHz FDD 跨频聚合",
        ccLabel: "真 2CC/3CC 并发",
        caSupportType: "hw_ca",
        totalBwMhz: 240,
        peakGbps: "3.20 Gbps",
        preferredArfcn: 627264,
        requiredBands: ["N78", "N3"],
        bandsReady: true,
        exactActive: false,
        recommended: false,
        segments: [
          { band: "n78 主载波", detail: "3.4GHz TDD · 200MHz", bwMhz: 200, tone: "indigo" },
          { band: "n3 辅载波", detail: "1.8GHz FDD · 40MHz", bwMhz: 40, tone: "amber" },
        ],
        desc: "支持 CA_n3A-n78A (140MHz) 及 CA_n3A-n78C (240MHz 3CC) 跨频并发，室内中弱信号下由 FDD 1.8GHz 稳固连接与上行速率。",
      },
      {
        id: "ct_n78_n28",
        title: "n78 + n28 (3.4G + 700M 2CC/3CC)",
        subtitle: "3.4GHz 高速层 + 700MHz 黄金低频聚合",
        ccLabel: "真 2CC/3CC 并发",
        caSupportType: "hw_ca",
        totalBwMhz: 230,
        peakGbps: "3.05 Gbps",
        preferredArfcn: 627264,
        requiredBands: ["N78", "N28"],
        bandsReady: true,
        exactActive: false,
        recommended: false,
        segments: [
          { band: "n78 高速层", detail: "3.4GHz TDD · 200MHz", bwMhz: 200, tone: "indigo" },
          { band: "n28 穿墙层", detail: "700MHz FDD · 30MHz", bwMhz: 30, tone: "sky" },
        ],
        desc: "支持 CA_n28A-n78A (130MHz) 及 CA_n28A-n78C (230MHz 3CC) 高低频并发，兼顾 3.4GHz 高速下行与低频穿墙。",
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

function sameBandSet(a: string[], b: string[]) {
  const sa = new Set(a.map((x) => x.toUpperCase()));
  const sb = new Set(b.map((x) => x.toUpperCase()));
  if (sa.size !== sb.size) return false;
  for (const x of sa) {
    if (!sb.has(x)) return false;
  }
  return true;
}

function describeArfcnInput(raw: string): string {
  const n = Number(raw.trim());
  if (!Number.isFinite(n) || n <= 0) return "";
  const freqMhz =
    n < 600000 ? (n * 0.005).toFixed(2) : (3000 + (n - 600000) * 0.015).toFixed(2);
  if (n >= 499200 && n <= 526999)
    return `识别为 n41 · ${freqMhz} MHz · 移动/广电 100MHz 百兆主载波`;
  if (n >= 527000 && n <= 538000)
    return `识别为 n41 · ${freqMhz} MHz · 移动/广电 60MHz 扩容载波`;
  if (n >= 151600 && n <= 160600)
    return `识别为 n28 · ${freqMhz} MHz · 700MHz 黄金低频广覆盖 (30MHz)`;
  if (n >= 620000 && n <= 626666)
    return `识别为 n78 · ${freqMhz} MHz · 3.3GHz 室分共享层`;
  if (n >= 626667 && n <= 633333)
    return `识别为 n78 · ${freqMhz} MHz · 电信/联通 3.4GHz 百兆载波`;
  if (n >= 633334 && n <= 653333)
    return `识别为 n78 · ${freqMhz} MHz · 联通/电信 3.5GHz 百兆载波`;
  if (n >= 693334 && n <= 733333)
    return `识别为 n79 · ${freqMhz} MHz · 4.9GHz 高密百兆热点`;
  if (n >= 422000 && n <= 434000)
    return `识别为 n1 · ${freqMhz} MHz · 2.1GHz 主力 FDD 频段`;
  if (n >= 361000 && n <= 376000)
    return `识别为 n3 · ${freqMhz} MHz · 1.8GHz FDD 频段`;
  if (n >= 185000 && n <= 192000)
    return `识别为 n8 · ${freqMhz} MHz · 900MHz 穿墙 FDD 频段`;
  if (n >= 653334 && n <= 680000)
    return `识别为 n77 · ${freqMhz} MHz · 3.7GHz C-Band`;
  return `中心频率约 ${freqMhz} MHz (NR-ARFCN ${n})`;
}

interface QuickSingleBandOption {
  id: string;
  title: string;
  tag: string;
  desc: string;
  bands?: string[];
  resetAll?: boolean;
}

function getQuickSingleBandOptions(carrierId: string): QuickSingleBandOption[] {
  if (carrierId === "CMCC") {
    return [
      {
        id: "quick_n28",
        title: "强制仅用 n28",
        tag: "700MHz 强穿墙",
        desc: "立刻切至 700MHz 黄金低频，室内隔墙最稳（上限 30MHz）",
        bands: ["N28"],
      },
      {
        id: "quick_n79",
        title: "强制仅用 n79",
        tag: "4.9GHz 避拥堵",
        desc: "强制走 4.9GHz 百兆热点，晚高峰避拥堵（无信号自动回退）",
        bands: ["N79"],
      },
      {
        id: "quick_auto",
        title: "全频段自动",
        tag: "默认推荐",
        desc: "解除所有频段与小区限制，由基站按实时信号自由优选",
        resetAll: true,
      },
    ];
  }
  return [
    {
      id: "quick_n3",
      title: "强制仅用 n3",
      tag: "1.8GHz 稳连",
      desc: "强制切至 1.8GHz FDD 覆盖层，改善中远距连接与上行稳态",
      bands: ["N3"],
    },
    {
      id: "quick_n28",
      title: "强制仅用 n28",
      tag: "700MHz 强穿墙",
      desc: "强制切去 700MHz 低频极限穿墙保底（单载波上限 30MHz）",
      bands: ["N28"],
    },
    {
      id: "quick_auto",
      title: "全频段自动",
      tag: "默认推荐",
      desc: "解除所有频段与小区限制，由基站按实时信号自由优选",
      resetAll: true,
    },
  ];
}

function describeActiveBandMask(bands: string[]): string {
  const s = new Set(bands.map((b) => b.toUpperCase()));
  if (s.size === 0) return "正在同步基带频段状态...";
  if (s.size >= 7) return "全频段自动调度，由基站按实时信号与负载优选";
  if (s.size === 1 && s.has("N41")) return "已单锁 n41：屏蔽 n28 防掉低速，专注 n41+n41 并发";
  if (s.size === 1 && s.has("N28")) return "已单锁 n28：强制 700MHz 强穿墙稳连（上限 30MHz）";
  if (s.size === 1 && s.has("N79")) return "已单锁 n79：强制 4.9GHz 百兆热点避拥堵";
  if (s.size === 1 && s.has("N78")) return "已单锁 n78：专注 3.4/3.5GHz 双百兆并发聚合";
  if (s.size === 1 && s.has("N1")) return "已单锁 n1：强制 2.1GHz 主力 FDD 稳定覆盖层";
  if (s.size === 1 && s.has("N3")) return "已单锁 n3：强制 1.8GHz FDD 稳定覆盖层";
  if (s.size === 1 && s.has("N8")) return "已单锁 n8：强制 900MHz 深度穿墙低频稳连";
  if (s.size === 2 && s.has("N78") && s.has("N1"))
    return "已锁 n78 + n1：支持硬件真 2CC/3CC 双向跨频聚合 (CA_n1A-n78A / n1A-n78C)";
  if (s.size === 2 && s.has("N78") && s.has("N8"))
    return "已锁 n78 + n8：支持硬件真 2CC/3CC 高低频并发聚合";
  if (s.size === 2 && s.has("N41") && s.has("N8"))
    return "已锁 n41 + n8：支持硬件真 2CC/3CC 高低频并发聚合";
  if (s.size === 2 && s.has("N41") && s.has("N79"))
    return "已锁 n41 + n79：支持硬件真 2CC 双百兆并发聚合";
  if (s.size === 2 && s.has("N28") && s.has("N79"))
    return "已锁 n28 + n79：支持硬件真 2CC 高低频并发聚合";
  if (s.size === 2 && s.has("N78") && s.has("N3"))
    return "已锁 n78 + n3：支持硬件真 2CC 跨频并发聚合";
  if (s.size === 2 && s.has("N78") && s.has("N28"))
    return "已锁 n78 + n28：支持硬件真 2CC 高低频并发聚合";
  if (s.size === 2 && s.has("N28") && s.has("N41"))
    return "已锁 n41 + n28：支持硬件真 2CC/3CC 高低频并发聚合 (CA_n28A-n41A / n28A-n41C)";
  return `自定义锁频：仅允许驻留 ${Array.from(s).map((x) => x.toLowerCase()).join(" / ")}，其余频段已屏蔽`;
}

function inferBandCodeFromArfcn(raw: string | number): string | null {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n >= 499200 && n <= 538000) return "N41";
  if (n >= 151600 && n <= 160600) return "N28";
  if (n >= 620000 && n <= 653333) return "N78";
  if (n >= 653334 && n <= 680000) return "N77";
  if (n >= 693334 && n <= 733333) return "N79";
  if (n >= 422000 && n <= 434000) return "N1";
  if (n >= 361000 && n <= 376000) return "N3";
  if (n >= 185000 && n <= 192000) return "N8";
  return null;
}

function summarizeCustomBandSelection(bands: string[]): {
  tone: "emerald" | "indigo" | "amber" | "slate";
  badge: string;
  shortSummary: string;
  text: string;
} {
  const s = new Set(bands.map((b) => b.toUpperCase()));
  if (s.size === 0) {
    return {
      tone: "amber",
      badge: "未选频段",
      shortSummary: "请至少选 1 个频段",
      text: "请至少点击勾选 1 个 5G 频段后再应用。",
    };
  }
  const hasN41 = s.has("N41");
  const hasN79 = s.has("N79");
  const hasN28 = s.has("N28");
  const hasN78 = s.has("N78");
  const hasN1 = s.has("N1");
  const hasN3 = s.has("N3");
  const hasN8 = s.has("N8");

  if (s.size === 1 && hasN41) {
    return {
      tone: "emerald",
      badge: "真 2CC/3CC · 160MHz+",
      shortSummary: "仅用 n41 (2CC/3CC 同频满血)",
      text: "单锁 n41：彻底屏蔽 n28 防掉低速，支持硬件真 2CC 聚合 n41 (100M+60M=160MHz) 及 3CC 同频聚合。",
    };
  }
  if (s.size === 1 && hasN78) {
    return {
      tone: "emerald",
      badge: "真 2CC~4CC · 200MHz+",
      shortSummary: "仅用 n78 (双百兆 2CC~4CC)",
      text: "单锁 n78：专注 3.4/3.5GHz，支持电联双百兆 n78+n78 (200MHz) 及 3CC/4CC 连续聚合。",
    };
  }
  if (s.size === 1 && hasN28) {
    return {
      tone: "indigo",
      badge: "单频穿墙 · 30MHz",
      shortSummary: "强制仅用 n28 (700MHz 强穿墙)",
      text: "单锁 n28 (700MHz)：穿墙与远距覆盖最强，带宽上限 30MHz，适合室内极弱信号保稳连。",
    };
  }
  if (s.size === 1 && hasN79) {
    return {
      tone: "indigo",
      badge: "单频热点 · 100MHz",
      shortSummary: "强制仅用 n79 (4.9GHz 避拥堵)",
      text: "单锁 n79 (4.9GHz)：强制走 100MHz 高频避晚高峰拥堵（若周边无信号自动回退不断网）。",
    };
  }
  if (s.size === 1 && hasN3) {
    return {
      tone: "indigo",
      badge: "单频稳连 · 40MHz",
      shortSummary: "强制仅用 n3 (1.8GHz FDD)",
      text: "单锁 n3 (1.8GHz FDD)：改善中远距信号与上行稳定度。",
    };
  }
  if (s.size === 2 && hasN28 && hasN41) {
    return {
      tone: "emerald",
      badge: "真 2CC/3CC · 190MHz",
      shortSummary: "n41 + n28 (高低频真 2CC/3CC)",
      text: "CA-232 + MML1 已解锁硬件真跨频聚合：原生支持 CA_n28A-n41A (130MHz) 及 CA_n28A-n41C (190MHz 3CC)，兼顾 2.6GHz 百兆高速与 700MHz 穿墙上行。",
    };
  }
  if (s.size === 2 && hasN41 && hasN79) {
    return {
      tone: "emerald",
      badge: "真 2CC/3CC · 260MHz",
      shortSummary: "n41 + n79 (双百兆/3CC 并发)",
      text: "支持硬件真跨频聚合 CA_n41A-n79A (200MHz) 及 CA_n41C-n79A (260MHz 3CC)。",
    };
  }
  if (s.size === 2 && hasN28 && hasN79) {
    return {
      tone: "emerald",
      badge: "真 2CC/3CC · 130MHz+",
      shortSummary: "n28 + n79 (高低频真 2CC)",
      text: "支持硬件真 2CC 跨频聚合 CA_n28A-n79A (700M 上行 + 4.9G 百兆下行)。",
    };
  }
  if (s.size === 1 && hasN1) {
    return { tone: "indigo", badge: "单频稳连 · 20MHz", shortSummary: "强制仅用 n1 (2.1GHz FDD)", text: "单锁 n1 (2.1GHz FDD)：电联广域主力频段，兼顾中远距覆盖与低时延上行。" };
  }
  if (s.size === 1 && hasN8) {
    return { tone: "indigo", badge: "单频穿墙 · 10MHz", shortSummary: "强制仅用 n8 (900MHz 强穿墙)", text: "单锁 n8 (900MHz FDD)：黄金穿墙低频，极弱信号区域保底不断流。" };
  }
  if (s.size === 2 && hasN78 && hasN1) {
    return { tone: "emerald", badge: "真 2CC/3CC · 220MHz", shortSummary: "n78 + n1 (双向真 2CC/3CC)", text: "CA-232 已解锁硬件双向聚合 CA_n1A-n78A (120MHz) 及 CA_n1A-n78C (220MHz 3CC)。" };
  }
  if (s.size === 2 && hasN78 && hasN8) {
    return { tone: "emerald", badge: "真 2CC/3CC · 210MHz", shortSummary: "n78 + n8 (高低频真 2CC/3CC)", text: "CA-232 已解锁硬件双向聚合 CA_n8A-n78A 及 CA_n8A-n78C。" };
  }
  if (s.size === 2 && hasN41 && hasN8) {
    return { tone: "emerald", badge: "真 2CC/3CC · 170MHz", shortSummary: "n41 + n8 (高低频真 2CC/3CC)", text: "CA-232 已解锁硬件双向聚合 CA_n8A-n41A 及 CA_n8A-n41C。" };
  }
  if (s.size === 2 && hasN78 && hasN3) {
    return {
      tone: "emerald",
      badge: "真 2CC/3CC · 240MHz",
      shortSummary: "n78 + n3 (跨频真 2CC/3CC)",
      text: "支持硬件真跨频聚合 CA_n3A-n78A (140MHz) 及 CA_n3A-n78C (240MHz 3CC)。",
    };
  }
  if (s.size === 2 && hasN78 && hasN28) {
    return {
      tone: "emerald",
      badge: "真 2CC/3CC · 230MHz",
      shortSummary: "n78 + n28 (高低频真 2CC/3CC)",
      text: "支持硬件真跨频聚合 CA_n28A-n78A (130MHz) 及 CA_n28A-n78C (230MHz 3CC)。",
    };
  }
  if (s.size >= 7) {
    return {
      tone: "slate",
      badge: "全频段 2CC~4CC",
      shortSummary: "全频段自动调度 (2CC~4CC)",
      text: "开放全部 5G 频段，由基站和 CA-232 引擎按实时信号强度与负载全自动优选 2CC/3CC/4CC 聚合。",
    };
  }
  // Multi-band (3-6 bands): detect active hardware CA capabilities inside the subset
  const hwCaps: string[] = [];
  if (hasN28 && hasN41 && hasN79) hwCaps.push("n28+n41+n79 (290M 3CC)");
  if (hasN41 && hasN79) hwCaps.push("n41+n79 (260M 3CC)");
  if (hasN28 && hasN41) hwCaps.push("n41+n28 (190M 3CC)");
  if (hasN41 && hasN8) hwCaps.push("n41+n8 (170M 3CC)");
  if (hasN41) hwCaps.push("n41+n41 (160M)");
  if (hasN78 && hasN1) hwCaps.push("n78+n1 (220M 3CC)");
  if (hasN78 && hasN3) hwCaps.push("n78+n3 (240M 3CC)");
  if (hasN78 && hasN28) hwCaps.push("n78+n28 (230M 3CC)");
  if (hasN78 && hasN8) hwCaps.push("n78+n8 (210M 3CC)");
  if (hasN78) hwCaps.push("n78 2CC~4CC");
  const labelList = Array.from(s).map((x) => x.toLowerCase()).join(" + ");
  if (hwCaps.length > 0) {
    return {
      tone: "emerald",
      badge: "支持真 2CC~4CC 聚合",
      shortSummary: `自定义 ${labelList}`,
      text: `自定义启用 ${labelList}：可用硬件真聚合包括 ${hwCaps.slice(0, 3).join(" / ")}，未勾选频段将被屏蔽。`,
    };
  }
  return {
    tone: "indigo",
    badge: "自定义锁频",
    shortSummary: `自定义 ${labelList}`,
    text: `仅允许驻留所选频段 (${labelList})，若周边无信号将自动回退不断网。`,
  };
}

interface ScannedFreqGroup {
  arfcn: number;
  band: string;
  bandCode: string;
  bwMhz: number;
  freqMhz: number;
  layerTag: string;
  bestRsrp: number;
  bestSinr: number;
  bestPci: number;
  sectorCount: number;
  hasServing: boolean;
  is100M: boolean;
  act: number;
}

export function CellScannerCaView({
  telemetry,
  onRefresh,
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
  const [bandFilter, setBandFilter] = useState<string>("ALL");

  const cellLockPanelRef = useRef<HTMLDivElement | null>(null);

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

  // Custom 5G Band Selection (Step 1 of Workbench)
  const [selectedBands, setSelectedBands] = useState<string[]>(
    modem.nrBandsLocked
  );
  const [bandsDirty, setBandsDirty] = useState(false);

  // Custom Lock Scope & Target (Step 2 & 3 of Workbench)
  const [lockScope, setLockScope] = useState<"none" | "freq" | "cell">(() =>
    modem.cellLocked ? (modem.cellLockFreqOnly ? "freq" : "cell") : "none"
  );
  const [lockArfcn, setLockArfcn] = useState(
    modem.cellLockArfcn || String(modem.arfcn || "")
  );
  const [lockPci, setLockPci] = useState(
    modem.cellLocked
      ? modem.cellLockFreqOnly
        ? ""
        : modem.cellLockPci || ""
      : String(modem.pci || "")
  );
  const [lockType, setLockType] = useState<0 | 2>(
    modem.cellLockType === 0 ? 0 : 2
  );
  const [lockPersist, setLockPersist] = useState<boolean>(
    Boolean(modem.cellLockPersist)
  );
  const [cellDirty, setCellDirty] = useState(false);
  const [showManualInput, setShowManualInput] = useState(false);
  const [cellPickerShowAll, setCellPickerShowAll] = useState(false);
  const [cellPickerMatchBandsOnly, setCellPickerMatchBandsOnly] = useState(true);

  useEffect(() => {
    if (!bandsDirty && modem.nrBandsLocked.length > 0) {
      setSelectedBands(modem.nrBandsLocked);
    }
  }, [modem.nrBandsLocked, bandsDirty]);

  useEffect(() => {
    if (!cellDirty) {
      setLockScope(
        modem.cellLocked ? (modem.cellLockFreqOnly ? "freq" : "cell") : "none"
      );
      setLockArfcn(modem.cellLockArfcn || String(modem.arfcn || ""));
      setLockPci(
        modem.cellLocked
          ? modem.cellLockFreqOnly
            ? ""
            : modem.cellLockPci || ""
          : String(modem.pci || "")
      );
      setLockType(modem.cellLockType === 0 ? 0 : 2);
      setLockPersist(Boolean(modem.cellLockPersist));
    }
  }, [
    modem.cellLocked,
    modem.cellLockArfcn,
    modem.cellLockPci,
    modem.cellLockFreqOnly,
    modem.cellLockType,
    modem.cellLockPersist,
    modem.arfcn,
    modem.pci,
    cellDirty,
  ]);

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
        res.message || "射频策略已生效",
        res.fallback ? "err" : "ok"
      );
      setBandsDirty(false);
      setCellDirty(false);
      await onRefresh(true);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "射频策略执行失败",
        "err"
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleManualBands = async (
    reset = false,
    overrideBands?: string[],
    busyKeyOverride?: string
  ) => {
    const targetBands = overrideBands ?? selectedBands;
    if (!reset && targetBands.length === 0) {
      showToast("请至少勾选 1 个 5G 频段", "err");
      return;
    }
    setBusyAction(
      busyKeyOverride || (reset ? "manual_band_reset" : "manual_band_apply")
    );
    try {
      const res = await postAir6Api({
        action: "set_bandlock",
        reset,
        bands: targetBands,
      });
      setBandsDirty(false);
      setCellDirty(false);
      showToast(res.message || "频段锁定已生效");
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

  const ensureBandForTarget = (arfcnVal: string | number, bandHint?: string) => {
    const code =
      (bandHint && /^n\d+$/i.test(bandHint) ? bandHint.toUpperCase() : null) ||
      inferBandCodeFromArfcn(arfcnVal);
    if (!code) return;
    setSelectedBands((prev) => {
      if (prev.includes(code)) return prev;
      setBandsDirty(true);
      showToast(`已自动在第一步补勾 ${code.toLowerCase()} 以匹配所选目标`);
      return [...prev, code];
    });
  };

  const handleApplyCustomProfile = async () => {
    if (selectedBands.length === 0) {
      showToast("请先在第一步至少勾选 1 个 5G 频段", "err");
      return;
    }
    const a = Number(lockArfcn.trim());
    const pStr = lockPci.trim();
    const p = pStr === "" ? null : Number(pStr);
    if (lockScope === "freq" || lockScope === "cell") {
      if (!Number.isFinite(a) || a <= 0) {
        showToast("请先在第二步点选现场频点/小区，或输入有效频点号", "err");
        return;
      }
      if (
        lockScope === "cell" &&
        (p === null || !Number.isFinite(p) || p < 0 || p > 1007)
      ) {
        showToast("精准锁小区需要选中现场扇区，或填入 0 ~ 1007 的 PCI", "err");
        return;
      }
    }
    setBusyAction("apply_rf_profile");
    try {
      const res = await postAir6Api({
        action: "apply_rf_profile",
        bands: selectedBands,
        scope: lockScope,
        arfcn: lockScope === "none" ? 0 : a,
        pci: lockScope === "cell" && p !== null ? p : "",
        lockType,
        persist: lockPersist,
        act: 11,
      });
      setBandsDirty(false);
      setCellDirty(false);
      showToast(res.message || "自定义频段与锁小区方案已生效");
      await onRefresh(true);
      await runScan("fast", true);
    } catch (err) {
      setBandsDirty(false);
      setCellDirty(false);
      showToast(err instanceof Error ? err.message : "应用自定义方案失败", "err");
      await onRefresh(true);
      await runScan("fast", true);
    } finally {
      setBusyAction(null);
    }
  };

  const handleFillCellFromScanner = (cell: Air6ScannedCell, freqOnly = false) => {
    setCellDirty(true);
    setLockScope(freqOnly ? "freq" : "cell");
    setLockArfcn(String(cell.arfcn));
    setLockPci(freqOnly ? "" : String(cell.pci));
    ensureBandForTarget(cell.arfcn, cell.band);
    cellLockPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    showToast(
      freqOnly
        ? `已将频点 ${cell.arfcn} (${cell.band}) 载入自定义工作台，可核对聚合频段后一键应用`
        : `已将小区 ${cell.band} · 频点 ${cell.arfcn} / PCI ${cell.pci} 载入工作台，可调整策略后一键应用`
    );
  };

  const matrix =
    scanData && scanData.carrierMatrix.length > 0
      ? scanData.carrierMatrix
      : FALLBACK_MATRIX;
  const activeProfile =
    matrix.find((p) => p.id === carrierTab) || matrix[0];

  const cells: Air6ScannedCell[] = useMemo(
    () => scanData?.cells || [],
    [scanData]
  );
  const antennas = scanData?.antennas || [];
  const spreadDb = scanData?.antennaSpreadDb || 0;
  const diagnosis = scanData?.diagnosis;

  const availableScanBands = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of cells) {
      const b = c.band || "5G";
      counts.set(b, (counts.get(b) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [cells]);

  const scannedBandCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of cells) {
      const code = (c.band || "").toUpperCase();
      if (code) map.set(code, (map.get(code) || 0) + 1);
    }
    return map;
  }, [cells]);

  const selectedBandSet = useMemo(
    () => new Set(selectedBands.map((b) => b.toUpperCase())),
    [selectedBands]
  );

  // Group scanned cells by ARFCN for visual Frequency Card Picker
  const scannedFreqGroups: ScannedFreqGroup[] = useMemo(() => {
    const map = new Map<number, ScannedFreqGroup>();
    for (const c of cells) {
      if (!c.arfcn || c.act === 7) continue;
      const bandCode = (c.band || "").toUpperCase() || inferBandCodeFromArfcn(c.arfcn) || "";
      const prev = map.get(c.arfcn);
      if (!prev) {
        map.set(c.arfcn, {
          arfcn: c.arfcn,
          band: c.band || "5G",
          bandCode,
          bwMhz: c.bwMhz,
          freqMhz: c.freqMhz,
          layerTag: c.layerTag,
          bestRsrp: c.rsrp,
          bestSinr: c.sinr,
          bestPci: c.pci,
          sectorCount: 1,
          hasServing: c.isServing,
          is100M: c.is100M,
          act: c.act,
        });
      } else {
        prev.sectorCount += 1;
        if (c.isServing) prev.hasServing = true;
        if (c.bwMhz > prev.bwMhz) prev.bwMhz = c.bwMhz;
        if (c.is100M) prev.is100M = true;
        if (c.rsrp > prev.bestRsrp) {
          prev.bestRsrp = c.rsrp;
          prev.bestSinr = c.sinr;
          prev.bestPci = c.pci;
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      const aMatch = selectedBandSet.has(a.bandCode) ? 1 : 0;
      const bMatch = selectedBandSet.has(b.bandCode) ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      if (a.is100M !== b.is100M) return a.is100M ? -1 : 1;
      return b.bestRsrp - a.bestRsrp;
    });
  }, [cells, selectedBandSet]);

  // Cells sorted for visual Cell Card Picker in Step 2
  const pickerCells: Air6ScannedCell[] = useMemo(() => {
    const nrOnly = cells.filter((c) => c.act !== 7 && c.arfcn > 0);
    const base = cellPickerMatchBandsOnly
      ? nrOnly.filter((c) => {
          const code = (c.band || "").toUpperCase() || inferBandCodeFromArfcn(c.arfcn) || "";
          return selectedBandSet.size === 0 || selectedBandSet.has(code);
        })
      : nrOnly;
    const list = base.length > 0 ? base : nrOnly;
    return [...list].sort((a, b) => {
      if (a.isServing !== b.isServing) return a.isServing ? -1 : 1;
      if (a.is100M !== b.is100M) return a.is100M ? -1 : 1;
      return b.rsrp - a.rsrp;
    });
  }, [cells, cellPickerMatchBandsOnly, selectedBandSet]);

  const filteredCells = useMemo(() => {
    if (bandFilter === "ALL") return cells;
    return cells.filter((c) => c.band === bandFilter);
  }, [cells, bandFilter]);

  const isMainlandCn = (modem.mccmnc || "").startsWith("460");
  const fullBandCount = isMainlandCn ? 7 : 8;
  const isCustomBandRestricted =
    modem.nrBandsLocked.length > 0 && modem.nrBandsLocked.length < fullBandCount;
  const customBandHint = summarizeCustomBandSelection(selectedBands);
  const arfcnPreviewText = describeArfcnInput(lockArfcn);

  const weakScc = useMemo(() => {
    const sccs = modem.carriers.slice(1);
    return (
      sccs.find(
        (c) =>
          c.rsrp < 0 &&
          c.rsrp <= -100 &&
          (modem.rsrp <= 0 || modem.rsrp - c.rsrp >= 6 || c.rsrp <= -103)
      ) ?? null
    );
  }, [modem.carriers, modem.rsrp]);

  const dropWeakTargetBands = useMemo(() => {
    if (!weakScc) return [];
    const weakCode = weakScc.band.toUpperCase();
    const base =
      modem.nrBandsLocked.length > 0
        ? modem.nrBandsLocked.map((b) => b.toUpperCase())
        : modem.carriers.map((c) => c.band.toUpperCase());
    const filtered = Array.from(new Set(base)).filter((b) => b !== weakCode);
    if (filtered.length > 0) return filtered;
    return modem.band && modem.band !== "--" ? [modem.band.toUpperCase()] : [];
  }, [weakScc, modem.nrBandsLocked, modem.carriers, modem.band]);

  const targetBandLabel = useMemo(() => {
    const code = inferBandCodeFromArfcn(lockArfcn);
    return code ? code.toLowerCase() : "5G";
  }, [lockArfcn]);

  const schemePreviewText = useMemo(() => {
    const bandPart = customBandHint.shortSummary;
    if (lockScope === "none") {
      return `${bandPart} + 自由选站（解除单小区锁定）`;
    }
    const modePart = lockType === 0 ? "绝对强锁单扇区" : "保留多载波聚合";
    const persistPart = lockPersist ? "重启保持" : "本次生效";
    if (lockScope === "freq") {
      const aStr = lockArfcn.trim() || "未选频点";
      return `${bandPart} + 锁定主频点 ${targetBandLabel} ${aStr}（自动选最强扇区 · ${modePart} · ${persistPart}）`;
    }
    const aStr = lockArfcn.trim() || "--";
    const pStr = lockPci.trim() || "--";
    return `${bandPart} + 精准锁主小区 ${targetBandLabel} ${aStr} / PCI ${pStr}（${modePart} · ${persistPart}）`;
  }, [
    customBandHint.shortSummary,
    lockScope,
    lockType,
    lockPersist,
    lockArfcn,
    lockPci,
    targetBandLabel,
  ]);

  return (
    <div className="flex min-w-0 flex-col gap-5">
      {/* =====================================================================
          0. LIVE RF LOCK STATUS SUMMARY BAR + ONE-CLICK RESET
         ===================================================================== */}
      <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex items-start gap-3">
            <ColorfulIcon name="spectrum" size={38} />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[17px] font-extrabold text-slate-900">
                  自定义 5G 锁频段、载波组合与锁小区控制台
                </h3>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-mono text-[11.5px] font-extrabold text-indigo-700">
                  防断网自动回退保护
                </span>
              </div>
              <p className="mt-0.5 text-[12.5px] font-medium text-slate-500">
                仅展示本机硬件实测支持的真 2CC/3CC 聚合方案与单频快捷锁，也可自由勾选频段或点选扫描列表精准锁小区
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(isCustomBandRestricted || modem.cellLocked) && (
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() =>
                  executeOptimize("unlock_all", { preset: "unlock_all" })
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-[12.5px] font-extrabold text-amber-800 transition hover:bg-amber-100 disabled:opacity-60"
              >
                <Unlock className="h-3.5 w-3.5" />
                <span>
                  {busyAction === "unlock_all"
                    ? "正在恢复..."
                    : "一键解锁恢复全频段"}
                </span>
              </button>
            )}
            <button
              type="button"
              disabled={scanningMode !== null || Boolean(busyAction)}
              onClick={() => runScan("fast", false)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-[12.5px] font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  scanningMode === "fast" ? "animate-spin text-indigo-600" : ""
                }`}
              />
              <span>同步实时状态</span>
            </button>
          </div>
        </div>

        {/* 3 Live Status Pills Row */}
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {/* Pill 1: Active PCC / CA */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5">
            <div className="text-[11px] font-bold text-slate-400">
              当前实时驻留主载波 (PCC)
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[13px] font-extrabold text-slate-900">
              <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[11px] text-white">
                {modem.band || "--"}
              </span>
              <span>{modem.bwMhz || 0}MHz</span>
              <span className="text-slate-300">·</span>
              <span>频点 {modem.arfcn || "--"}</span>
              <span className="text-slate-300">·</span>
              <span>PCI {modem.pci ?? "--"}</span>
            </div>
            <div className="mt-0.5 font-mono text-[11.5px] font-semibold text-slate-500">
              RSRP {modem.rsrp < 0 ? `${modem.rsrp} dBm` : "--"} · SINR{" "}
              {modem.sinr.toFixed(1)} dB ·{" "}
              {modem.caCount >= 2
                ? `${modem.caCount}CC 聚合中 (${modem.caTotalBwMhz}MHz)`
                : "辅载波大流量按需唤醒"}
            </div>
          </div>

          {/* Pill 2: Active 5G Band Mask */}
          <div
            className={`rounded-xl border px-3.5 py-2.5 ${
              isCustomBandRestricted
                ? "border-indigo-200 bg-indigo-50/55"
                : "border-slate-200/80 bg-slate-50/70"
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
              <span>当前生效 5G 频段掩码</span>
              <span
                className={
                  isCustomBandRestricted ? "text-indigo-700" : "text-emerald-600"
                }
              >
                {isCustomBandRestricted ? "已自定义锁频" : "全频段开放"}
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {(modem.nrBandsLocked.length > 0
                ? modem.nrBandsLocked
                : ["--"]
              ).map((b) => (
                <span
                  key={b}
                  className={`rounded-md px-2 py-0.5 font-mono text-[11.5px] font-extrabold ${
                    isCustomBandRestricted
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  {b.toLowerCase()}
                </span>
              ))}
            </div>
            <div className="mt-1 text-[11px] leading-snug font-medium text-slate-500">
              {describeActiveBandMask(modem.nrBandsLocked)}
            </div>
          </div>

          {/* Pill 3: Active Cell Lock State */}
          <div
            className={`rounded-xl border px-3.5 py-2.5 ${
              modem.cellLocked
                ? "border-amber-300/90 bg-amber-50/65"
                : "border-slate-200/80 bg-slate-50/70"
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
              <span>当前小区 / 频点锁定状态</span>
              {modem.cellLocked && (
                <span className="text-amber-700">
                  {modem.cellLockType === 0 ? "绝对强锁" : "保留聚合"}
                  {modem.cellLockPersist ? " · 重启保持" : ""}
                </span>
              )}
            </div>
            <div className="mt-1 flex items-center gap-1.5 font-mono text-[13px] font-extrabold text-slate-900">
              {modem.cellLocked ? (
                <>
                  <Lock className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>
                    频点 {modem.cellLockArfcn}
                    {modem.cellLockFreqOnly
                      ? " (仅锁频点 · 自动选 PCI)"
                      : ` / PCI ${modem.cellLockPci}`}
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span className="font-sans text-emerald-800">
                    自由驻留（未锁死单小区）
                  </span>
                </>
              )}
            </div>
            <div className="mt-0.5 text-[11px] font-medium text-slate-500">
              {modem.cellLocked
                ? modem.cellLockType === 0
                  ? "禁止基站切走单扇区（异频 CA 暂关闭）"
                  : "锁定主载波同时保持多载波聚合可用"
                : "可在下方直接输入或点选扫描结果锁定小区"}
            </div>
          </div>
        </div>

        {weakScc && dropWeakTargetBands.length > 0 && (
          <div className="mt-4 flex flex-col justify-between gap-3 rounded-2xl border border-amber-300/90 bg-gradient-to-r from-amber-50/90 via-orange-50/50 to-white p-3.5 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[13.5px] font-extrabold text-amber-950">
                <Zap className="h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  检测到弱场辅载波 {weakScc.band} ({weakScc.rsrp} dBm) 正在并发分流
                </span>
              </div>
              <p className="mt-0.5 text-[12px] leading-relaxed font-medium text-amber-900/85">
                当前主载波 {modem.band} ({modem.rsrp} dBm) 信号良好，但高频/边缘辅载波{" "}
                {weakScc.band} 信号弱至 {weakScc.rsrp} dBm，空口 HARQ 反复重传会导致 PDCP 乱序等待（刷视频、网页偶发卡顿）。室内建议一键剔除{" "}
                {weakScc.band}，保留高信噪比频段稳定聚合。
              </p>
            </div>
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() =>
                handleManualBands(
                  false,
                  dropWeakTargetBands,
                  "drop_weak_scc_btn"
                )
              }
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-[12.5px] font-extrabold text-white shadow-sm transition hover:bg-amber-700 disabled:opacity-60"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>
                {busyAction === "drop_weak_scc_btn"
                  ? "正在应用..."
                  : `一键剔除 ${weakScc.band}（锁定 ${dropWeakTargetBands
                      .map((b) => b.toLowerCase())
                      .join(" + ")}）`}
              </span>
            </button>
          </div>
        )}

        {/* Live Smart Diagnostic Banner (only shown when actionable) */}
        {diagnosis && diagnosis.suggestedAction === "prefer_100m" && (
          <div className="mt-4 flex flex-col justify-between gap-3 rounded-2xl border border-indigo-200/80 bg-gradient-to-r from-indigo-50/75 via-sky-50/60 to-white p-3.5 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[13.5px] font-extrabold text-slate-900">
                <Sparkles className="h-4 w-4 shrink-0 text-indigo-600" />
                <span>{diagnosis.title}</span>
              </div>
              <p className="mt-0.5 text-[12px] leading-relaxed font-medium text-slate-600">
                {diagnosis.detail}
              </p>
            </div>
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() =>
                executeOptimize("diag_100m", { preset: "prefer_100m" })
              }
              className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-2 text-[12.5px] font-extrabold whitespace-nowrap text-white shadow-xs transition hover:opacity-95 disabled:opacity-60"
            >
              <Zap className="h-3.5 w-3.5" />
              <span>
                {busyAction === "diag_100m"
                  ? "正在切至 100MHz..."
                  : "一键切至 504990 百兆层"}
              </span>
            </button>
          </div>
        )}
      </section>

      {/* =====================================================================
          1. HARDWARE 2CC/3CC CA COMBOS + QUICK SINGLE-BAND LOCK + CUSTOM BANDS
         ===================================================================== */}
      <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Layers className="h-5 w-5 text-indigo-600" />
              <h3 className="text-[17px] font-extrabold text-slate-900">
                一、5G 频段与载波聚合模式选择
              </h3>
            </div>
            <p className="mt-0.5 text-[12.5px] font-medium text-slate-500">
              追求高速直接选上方<strong>硬件真聚合方案</strong>；想强切穿墙低频或避拥堵点下方<strong>单频快捷锁</strong>；切换失败均会自动回退不断网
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

        {/* Sub-block A: True Hardware 2CC/3CC CA Combos Only */}
        <div className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Zap className="h-4 w-4 text-indigo-600" />
              <h4 className="text-[14px] font-extrabold text-slate-900">
                硬件真多载波聚合方案（2CC / 3CC / 4CC 并发提速）
              </h4>
              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10.5px] font-extrabold text-indigo-700">
                FullBand + CA-232 双基带满血引擎已启用
              </span>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3.5 md:grid-cols-3">
            {activeProfile.combos.map((combo: Air6CarrierCaCombo) => {
              const busyKey = `combo_${combo.id}`;
              const isExactActive =
                combo.exactActive ||
                sameBandSet(modem.nrBandsLocked, combo.requiredBands);
              return (
                <div
                  key={combo.id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                    isExactActive
                      ? "border-emerald-400 bg-emerald-50/40 ring-1 ring-emerald-200/80"
                      : combo.recommended
                        ? "border-indigo-200/90 bg-gradient-to-b from-indigo-50/35 to-white"
                        : "border-slate-200/80 bg-slate-50/45"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-indigo-100 px-2 py-0.5 font-mono text-[10.5px] font-extrabold text-indigo-700">
                            {combo.ccLabel}
                          </span>
                          {isExactActive ? (
                            <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-[10.5px] font-extrabold text-white">
                              ✓ 当前精准生效
                            </span>
                          ) : combo.recommended ? (
                            <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10.5px] font-extrabold text-emerald-700">
                              推荐主力
                            </span>
                          ) : null}
                        </div>
                        <h4 className="mt-2 text-[14.5px] font-extrabold text-slate-900">
                          {combo.title}
                        </h4>
                        <div className="text-[11.5px] font-semibold text-slate-500">
                          {combo.subtitle}
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <div className="font-mono text-[18px] font-black tracking-tight text-slate-900 tabular-nums">
                          {combo.totalBwMhz}
                          <span className="ml-0.5 text-[11px] font-bold text-slate-500">
                            MHz
                          </span>
                        </div>
                        <div className="font-mono text-[11px] font-extrabold text-indigo-600 tabular-nums">
                          ≈ {combo.peakGbps}
                        </div>
                      </div>
                    </div>

                    {/* Proportional Spectrum Bar */}
                    <div className="mt-3">
                      <div className="flex h-7 w-full gap-1 overflow-hidden rounded-xl bg-slate-200/70 p-0.5">
                        {combo.segments.map((seg, idx) => {
                          const widthPct = Math.max(
                            24,
                            Math.round((seg.bwMhz / combo.totalBwMhz) * 100)
                          );
                          const shortBand = seg.band.split(" ")[0];
                          return (
                            <div
                              key={`${combo.id}-seg-${idx}`}
                              style={{ width: `${widthPct}%` }}
                              className={`flex items-center justify-between rounded-lg px-2 text-[10.5px] font-extrabold shadow-2xs ${getSegmentColorClass(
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
                    </div>

                    <p className="mt-2.5 text-[11.5px] leading-relaxed font-medium text-slate-600">
                      {combo.desc}
                    </p>
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3">
                    <span className="font-mono text-[11px] font-extrabold text-slate-500">
                      仅锁频段: {combo.requiredBands.join(" + ")}
                    </span>

                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() =>
                        executeOptimize(busyKey, {
                          preset: "enable_combo",
                          requiredBands: combo.requiredBands,
                          preferredArfcn: combo.preferredArfcn,
                          restrictBands: activeProfile.isCurrentSim,
                          switchPrimary: false,
                        })
                      }
                      className={`cursor-pointer rounded-xl px-3 py-1.5 text-[12px] font-extrabold transition disabled:opacity-60 ${
                        isExactActive
                          ? "border border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-50"
                          : activeProfile.isCurrentSim
                            ? "bg-indigo-600 text-white hover:bg-indigo-700"
                            : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {busyAction === busyKey
                        ? "正在切换频段..."
                        : isExactActive
                          ? "当前已生效"
                          : activeProfile.isCurrentSim
                            ? "锁定此聚合组合"
                            : "预开启对应频段"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-2.5 flex items-center gap-1.5 text-[11.5px] font-medium text-slate-500">
            <Info className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
            <span>
              提示：5G 辅载波（2CC / 3CC / 4CC）仅在测速、下载等大流量并发时由基站按需激活，待机空闲时仅显示单主载波属正常现象。
            </span>
          </div>
        </div>

        {/* Sub-block B: Quick Single-Band & Full Auto Shortcuts (Clean 3-Card Row) */}
        <div className="mt-4 rounded-2xl border border-slate-200/80 bg-slate-50/55 p-3.5">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12.5px] font-extrabold text-slate-700">
              单频快捷直达 &amp; 恢复默认
            </span>
            <span className="text-[11px] font-medium text-slate-400">
              需要自由组合多频段或锁定指定小区请直接使用下方工作台
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {getQuickSingleBandOptions(activeProfile.id).map((opt) => {
              const isQuickActive = opt.resetAll
                ? !isCustomBandRestricted && !modem.cellLocked
                : Boolean(
                    opt.bands && sameBandSet(modem.nrBandsLocked, opt.bands)
                  );
              const isBusy = busyAction === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => {
                    if (opt.resetAll) {
                      executeOptimize(opt.id, { preset: "unlock_all" });
                    } else if (opt.bands) {
                      handleManualBands(false, opt.bands, opt.id);
                    }
                  }}
                  className={`flex cursor-pointer flex-col justify-between rounded-xl border p-3 text-left transition disabled:opacity-60 ${
                    isQuickActive
                      ? "border-emerald-400 bg-emerald-50/65 ring-1 ring-emerald-200/70"
                      : "border-slate-200/90 bg-white hover:border-indigo-300 hover:bg-indigo-50/25"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[13.5px] font-extrabold text-slate-900">
                        {isBusy ? "正在切换..." : opt.title}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                        {opt.tag}
                      </span>
                    </div>
                    {isQuickActive && (
                      <span className="shrink-0 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                        ✓ 当前生效
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] leading-snug font-medium text-slate-500">
                    {opt.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          2. INTUITIVE 3-STEP CUSTOM CA BAND & CELL LOCK WORKBENCH
         ===================================================================== */}
      <section
        ref={cellLockPanelRef}
        className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-2.5">
            <SlidersHorizontal className="mt-0.5 h-5 w-5 text-indigo-600" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[17px] font-extrabold text-slate-900">
                  二、自定义聚合频段与锁小区工作台
                </h3>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-extrabold text-indigo-700">
                  三步可视点选 · 一键同时生效
                </span>
              </div>
              <p className="mt-0.5 text-[12.5px] font-medium text-slate-500">
                先勾选你想参与聚合的 5G 频段，再直接点选现场扫描到的频点或小区扇区（无需背诵频点号），一次下发并自带防断网自动回退
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={scanningMode !== null || Boolean(busyAction)}
            onClick={() => runScan("deep", false)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-[12px] font-extrabold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-60"
          >
            <Radar
              className={`h-3.5 w-3.5 ${
                scanningMode === "deep" ? "animate-spin" : ""
              }`}
            />
            <span>
              {scanningMode === "deep" ? "正在采集周边基站..." : "刷新现场基站列表"}
            </span>
          </button>
        </div>

        {/* ---------- STEP 1: SELECT 5G BANDS / CA COMBINATION ---------- */}
        <div className="mt-4 rounded-2xl border border-slate-200/80 bg-slate-50/55 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 font-mono text-[11.5px] font-black text-white">
                1
              </span>
              <h4 className="text-[14px] font-extrabold text-slate-900">
                选择要启用或聚合的 5G 频段
              </h4>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-extrabold ${
                customBandHint.tone === "emerald"
                  ? "bg-emerald-100 text-emerald-800"
                  : customBandHint.tone === "amber"
                    ? "bg-amber-100 text-amber-800"
                    : customBandHint.tone === "indigo"
                      ? "bg-indigo-100 text-indigo-800"
                      : "bg-slate-200/80 text-slate-700"
              }`}
            >
              {customBandHint.badge}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-4">
            {NR_BAND_ITEMS.map((item) => {
              const checked = selectedBands.includes(item.code);
              const isN77CnWarn = isMainlandCn && item.code === "N77";
              const liveCount = scannedBandCounts.get(item.code) || 0;
              const bandEnabledInModem = modem.nrBandsLocked
                .map((x) => x.toUpperCase())
                .includes(item.code);
              const campedOtherBand =
                Boolean(modem.band && modem.band !== "--") &&
                modem.band.toUpperCase() !== item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => {
                    setBandsDirty(true);
                    setSelectedBands((prev) => {
                      const willRemove = prev.includes(item.code);
                      if (
                        willRemove &&
                        lockScope !== "none" &&
                        inferBandCodeFromArfcn(lockArfcn) === item.code
                      ) {
                        setCellDirty(true);
                        setLockScope("none");
                      }
                      return willRemove
                        ? prev.filter((x) => x !== item.code)
                        : [...prev, item.code];
                    });
                  }}
                  className={`flex cursor-pointer flex-col justify-between rounded-xl border p-2.5 text-left transition ${
                    checked
                      ? "border-indigo-400 bg-indigo-50/90 shadow-2xs ring-1 ring-indigo-200/70"
                      : "border-slate-200/85 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-start gap-2">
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
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-mono text-[14px] font-black text-slate-900">
                          {item.title}
                        </span>
                        <span className="font-mono text-[10.5px] font-bold text-slate-400">
                          {item.freq}
                        </span>
                      </div>
                      <div
                        className={`mt-0.5 text-[10.5px] leading-tight font-medium ${
                          isN77CnWarn ? "text-amber-700" : "text-slate-500"
                        }`}
                      >
                        {item.desc}
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-1 border-t border-slate-200/60 pt-1.5 font-mono text-[10px] font-bold">
                    {liveCount > 0 ? (
                      <>
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        <span className="text-emerald-700">
                          现场扫到 {liveCount} 个扇区
                        </span>
                      </>
                    ) : bandEnabledInModem && campedOtherBand ? (
                      <>
                        <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                        <span className="text-slate-500">
                          异频待命 (单锁可探测)
                        </span>
                      </>
                    ) : (
                      <span className="text-slate-400">周边暂未扫到</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <div
            className={`mt-3 rounded-xl border px-3 py-2 text-[12px] font-bold ${
              customBandHint.tone === "emerald"
                ? "border-emerald-200 bg-emerald-50/75 text-emerald-800"
                : customBandHint.tone === "amber"
                  ? "border-amber-200 bg-amber-50/75 text-amber-800"
                  : customBandHint.tone === "indigo"
                    ? "border-indigo-200 bg-indigo-50/75 text-indigo-800"
                    : "border-slate-200 bg-white text-slate-600"
            }`}
          >
            <div>{customBandHint.text}</div>
            {selectedBands.length === 1 &&
              selectedBands[0].toUpperCase() === "N41" &&
              cells.length > 0 &&
              (scannedBandCounts.get("N41") || 0) === 0 && (
                <div className="mt-1.5 border-t border-amber-200/70 pt-1.5 text-[11.5px] font-semibold text-amber-800">
                  现场信号提示：本轮扫描暂未在当前位置检测到周边 n41 (2.6GHz) 扇区（常见于室分仅部署 n28/n79 或 2.6GHz 穿墙衰减较大）。若强锁单频 n41 无法入网，系统将在约 20 秒后自动回退原频段以防断网；建议将设备挪至窗边再测，或保持 n28 + n79 / 自动全频段。
                </div>
              )}
            {selectedBands.length === 1 &&
              (selectedBands[0].toUpperCase() === "N1" ||
                selectedBands[0].toUpperCase() === "N8") &&
              (scannedBandCounts.get(selectedBands[0].toUpperCase()) || 0) === 0 && (
                <div className="mt-1.5 border-t border-indigo-200/70 pt-1.5 text-[11.5px] font-semibold text-indigo-800">
                  异频实测说明：驻留在高频百兆主载波 (n78/n41) 时，基站按 3GPP 省电策略默认不开启低优先级 FDD 异频测量间隙；点击下方应用单锁后，基带将直接调谐射频全频段盲扫 {selectedBands[0].toLowerCase()} 独立 SA 信标（若当地基站仅将该频段用于 4G 或仅作辅载波，约 20 秒后将无损自动回退）。
                </div>
              )}
          </div>
        </div>

        {/* ---------- STEP 2: VISUAL LOCK SCOPE + SCANNED FREQ / CELL PICKER ---------- */}
        <div className="mt-4 rounded-2xl border border-slate-200/80 bg-slate-50/55 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 font-mono text-[11.5px] font-black text-white">
                2
              </span>
              <h4 className="text-[14px] font-extrabold text-slate-900">
                选择锁定范围（点选现场基站，无需手填数字）
              </h4>
            </div>
            {lockScope !== "none" && (
              <button
                type="button"
                onClick={() => setShowManualInput((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11.5px] font-bold text-slate-600 transition hover:border-indigo-200 hover:text-indigo-700"
              >
                <Edit3 className="h-3 w-3" />
                <span>{showManualInput ? "收起手动输入" : "手动输入频点 / PCI"}</span>
                {showManualInput ? (
                  <ChevronUp className="h-3 w-3" />
                ) : (
                  <ChevronDown className="h-3 w-3" />
                )}
              </button>
            )}
          </div>

          {/* 3 Crystal-Clear Scope Selector Cards */}
          <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-3">
            <button
              type="button"
              onClick={() => {
                setCellDirty(true);
                setLockScope("none");
              }}
              className={`flex cursor-pointer flex-col rounded-xl border p-3 text-left transition ${
                lockScope === "none"
                  ? "border-indigo-400 bg-indigo-50/85 ring-1 ring-indigo-200/70"
                  : "border-slate-200/85 bg-white hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[13.5px] font-extrabold text-slate-900">
                  <Sparkles className="h-4 w-4 text-indigo-600" />
                  <span>自由选站（仅锁上方频段）</span>
                </div>
                {lockScope === "none" && (
                  <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                    已选
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11.5px] font-medium text-slate-500">
                不锁死具体基站，仅在第一步选的频段内自动挑选信号最好、带宽最大的基站并解除旧小区锁
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setCellDirty(true);
                setLockScope("freq");
                if (!lockArfcn.trim() && scannedFreqGroups.length > 0) {
                  setLockArfcn(String(scannedFreqGroups[0].arfcn));
                }
              }}
              className={`flex cursor-pointer flex-col rounded-xl border p-3 text-left transition ${
                lockScope === "freq"
                  ? "border-indigo-400 bg-indigo-50/85 ring-1 ring-indigo-200/70"
                  : "border-slate-200/85 bg-white hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[13.5px] font-extrabold text-slate-900">
                  <Radio className="h-4 w-4 text-indigo-600" />
                  <span>锁定主频点（自动选最强扇区）</span>
                </div>
                {lockScope === "freq" && (
                  <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                    已选
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11.5px] font-medium text-slate-500">
                适合强制驻留 100MHz 百兆频点（如 504990），由基带自动挑选该频点下信号最强的扇区
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setCellDirty(true);
                setLockScope("cell");
                if (!lockArfcn.trim() && pickerCells.length > 0) {
                  setLockArfcn(String(pickerCells[0].arfcn));
                  setLockPci(String(pickerCells[0].pci));
                }
              }}
              className={`flex cursor-pointer flex-col rounded-xl border p-3 text-left transition ${
                lockScope === "cell"
                  ? "border-indigo-400 bg-indigo-50/85 ring-1 ring-indigo-200/70"
                  : "border-slate-200/85 bg-white hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[13.5px] font-extrabold text-slate-900">
                  <Target className="h-4 w-4 text-indigo-600" />
                  <span>精准锁主小区（固定单个扇区）</span>
                </div>
                {lockScope === "cell" && (
                  <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                    已选
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11.5px] font-medium text-slate-500">
                固定连接某个网速更快、延迟更稳的指定基站扇区（频点 + PCI），防止晚高峰跳到拥堵小区
              </p>
            </button>
          </div>

          {/* Visual Frequency Card Picker (when lockScope === "freq") */}
          {lockScope === "freq" && (
            <div className="mt-3.5 rounded-xl border border-slate-200/80 bg-white p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12.5px] font-extrabold text-slate-800">
                  点选现场实测主频点（共 {scannedFreqGroups.length} 个可用频点）
                </span>
                <span className="text-[11px] font-medium text-slate-400">
                  点击卡片即选中，跨频段目标会自动补勾对应频段
                </span>
              </div>

              {scannedFreqGroups.length > 0 ? (
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {scannedFreqGroups.map((fg) => {
                    const selected = lockArfcn.trim() === String(fg.arfcn);
                    const sigVis = evalRsrpVisual(fg.bestRsrp);
                    const inSelectedBand = selectedBandSet.has(fg.bandCode);
                    return (
                      <button
                        key={`fg-${fg.arfcn}`}
                        type="button"
                        onClick={() => {
                          setCellDirty(true);
                          setLockArfcn(String(fg.arfcn));
                          setLockPci("");
                          ensureBandForTarget(fg.arfcn, fg.band);
                        }}
                        className={`flex cursor-pointer flex-col justify-between rounded-xl border p-3 text-left transition ${
                          selected
                            ? "border-indigo-500 bg-indigo-50/75 ring-1 ring-indigo-300/80"
                            : "border-slate-200/85 bg-slate-50/50 hover:border-indigo-300 hover:bg-white"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[14px] font-black text-slate-900">
                              {fg.band}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 font-mono text-[10.5px] font-extrabold ${
                                fg.bwMhz >= 100
                                  ? "bg-emerald-600 text-white"
                                  : "bg-sky-100 text-sky-800"
                              }`}
                            >
                              {fg.bwMhz}MHz
                            </span>
                            {fg.hasServing && (
                              <span className="rounded bg-sky-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                                当前驻留
                              </span>
                            )}
                          </div>
                          {selected && (
                            <span className="rounded-md bg-indigo-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                              ✓ 已选中
                            </span>
                          )}
                        </div>

                        <div className="mt-2 flex items-baseline justify-between font-mono text-[12.5px] font-extrabold text-slate-800 tabular-nums">
                          <span>频点 {fg.arfcn}</span>
                          <span className={sigVis.text}>
                            最强 {fg.bestRsrp} dBm ({sigVis.label})
                          </span>
                        </div>

                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                          <div
                            className={`h-full rounded-full ${sigVis.bar}`}
                            style={{ width: `${sigVis.pct}%` }}
                          />
                        </div>

                        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500">
                          <span className="truncate">{fg.layerTag}</span>
                          <span className="shrink-0 font-mono text-slate-600">
                            {fg.sectorCount} 个扇区
                            {!inSelectedBand ? " · 点选自动开频" : ""}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-2.5 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3 py-4 text-center text-[12px] font-medium text-slate-500">
                  暂未读取到现场频点列表，请点击右上角「刷新现场基站列表」或展开「手动输入频点」直接填写
                </div>
              )}
            </div>
          )}

          {/* Visual Cell Sector Card Picker (when lockScope === "cell") */}
          {lockScope === "cell" && (
            <div className="mt-3.5 rounded-xl border border-slate-200/80 bg-white p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[12.5px] font-extrabold text-slate-800">
                    点选现场实测小区扇区
                  </span>
                  <button
                    type="button"
                    onClick={() => setCellPickerMatchBandsOnly((v) => !v)}
                    className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${
                      cellPickerMatchBandsOnly
                        ? "bg-indigo-100 text-indigo-700"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {cellPickerMatchBandsOnly
                      ? "当前仅看第一步已选频段（点此看全部）"
                      : "当前显示全部频段小区（点此按第一步筛选）"}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCellDirty(true);
                    setLockArfcn(String(modem.arfcn || ""));
                    setLockPci(String(modem.pci ?? ""));
                    ensureBandForTarget(modem.arfcn, modem.band);
                  }}
                  className="cursor-pointer rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-0.5 text-[11.5px] font-extrabold text-indigo-700 hover:bg-indigo-100"
                >
                  选中当前在网小区 ({modem.arfcn || "--"}/{modem.pci ?? "--"})
                </button>
              </div>

              {pickerCells.length > 0 ? (
                <>
                  <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {(cellPickerShowAll ? pickerCells : pickerCells.slice(0, 6)).map(
                      (cell) => {
                        const selected =
                          lockArfcn.trim() === String(cell.arfcn) &&
                          lockPci.trim() === String(cell.pci);
                        const sigVis = evalRsrpVisual(cell.rsrp);
                        return (
                          <button
                            key={`pick-${cell.key}`}
                            type="button"
                            onClick={() => {
                              setCellDirty(true);
                              setLockArfcn(String(cell.arfcn));
                              setLockPci(String(cell.pci));
                              ensureBandForTarget(cell.arfcn, cell.band);
                            }}
                            className={`flex cursor-pointer flex-col justify-between rounded-xl border p-3 text-left transition ${
                              selected
                                ? "border-indigo-500 bg-indigo-50/80 ring-1 ring-indigo-300/80"
                                : cell.isServing
                                  ? "border-sky-200 bg-sky-50/45 hover:border-indigo-300"
                                  : "border-slate-200/85 bg-slate-50/45 hover:border-indigo-300 hover:bg-white"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-[13.5px] font-black text-slate-900">
                                  {cell.band}
                                </span>
                                <span
                                  className={`rounded px-1.5 py-0.5 font-mono text-[10.5px] font-extrabold ${
                                    cell.bwMhz >= 100
                                      ? "bg-emerald-600 text-white"
                                      : "bg-sky-100 text-sky-800"
                                  }`}
                                >
                                  {cell.bwMhz}MHz
                                </span>
                                {cell.isServing && (
                                  <span className="rounded bg-sky-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                                    当前
                                  </span>
                                )}
                                {cell.isLocked && (
                                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                                    已锁
                                  </span>
                                )}
                              </div>
                              {selected && (
                                <span className="shrink-0 rounded-md bg-indigo-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                                  ✓ 已选中
                                </span>
                              )}
                            </div>

                            <div className="mt-2 flex items-baseline justify-between gap-2 font-mono text-[13px] font-extrabold text-slate-900 tabular-nums">
                              <span>
                                PCI {cell.pci}{" "}
                                <span className="text-slate-300">·</span>{" "}
                                {cell.arfcn}
                              </span>
                              <span className={`text-[12px] ${sigVis.text}`}>
                                {cell.rsrp} dBm
                              </span>
                            </div>

                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                              <div
                                className={`h-full rounded-full ${sigVis.bar}`}
                                style={{ width: `${sigVis.pct}%` }}
                              />
                            </div>

                            <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500">
                              <span className="truncate">
                                {cell.coSiteCaReady
                                  ? "支持同扇区双载波叠加"
                                  : cell.layerTag}
                              </span>
                              <span className="shrink-0 font-mono text-slate-600">
                                SINR{" "}
                                {cell.sinr >= 0
                                  ? `+${cell.sinr.toFixed(0)}`
                                  : cell.sinr.toFixed(0)}{" "}
                                dB
                              </span>
                            </div>
                          </button>
                        );
                      }
                    )}
                  </div>

                  {pickerCells.length > 6 && (
                    <div className="mt-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => setCellPickerShowAll((v) => !v)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-[11.5px] font-bold text-slate-600 hover:bg-slate-100"
                      >
                        {cellPickerShowAll ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" />
                            <span>收起多余扇区</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" />
                            <span>展开查看全部 {pickerCells.length} 个实测扇区</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="mt-2.5 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3 py-4 text-center text-[12px] font-medium text-slate-500">
                  暂未读取到周边小区，请点击右上角「刷新现场基站列表」或展开「手动输入频点 / PCI」直接填写
                </div>
              )}
            </div>
          )}

          {/* Optional Collapsible Manual Input for Advanced Users / Unscanned ARFCNs */}
          {lockScope !== "none" && (showManualInput || cells.length === 0) && (
            <div className="mt-3 grid grid-cols-1 gap-3 rounded-xl border border-indigo-200/70 bg-white p-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[12px] font-extrabold text-slate-700">
                  手动指定下行中心频点 (NR-ARFCN)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={lockArfcn}
                  onChange={(e) => {
                    setCellDirty(true);
                    setLockArfcn(e.target.value.replace(/[^\d]/g, ""));
                  }}
                  placeholder="如 504990 / 533070 / 721824 / 627264"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 font-mono text-[13.5px] font-bold text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                />
                <div className="mt-1 text-[11px] font-semibold text-indigo-700">
                  {arfcnPreviewText || "输入频点后将自动识别对应 5G 频段与带宽"}
                </div>
              </div>

              {lockScope === "cell" && (
                <div>
                  <label className="mb-1 block text-[12px] font-extrabold text-slate-700">
                    手动指定物理小区号 PCI (0 ~ 1007)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={lockPci}
                    onChange={(e) => {
                      setCellDirty(true);
                      setLockPci(e.target.value.replace(/[^\d]/g, ""));
                    }}
                    placeholder="如 198 / 454"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 font-mono text-[13.5px] font-bold text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                  />
                  <div className="mt-1 text-[11px] font-medium text-slate-500">
                    想不固定单个扇区？请上方直接切换为「锁定主频点」模式
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ---------- STEP 3: STRATEGY, REBOOT PERSISTENCE & ONE-CLICK APPLY ---------- */}
        <div className="mt-4 rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/50 via-white to-slate-50/60 p-4">
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 font-mono text-[11.5px] font-black text-white">
              3
            </span>
            <h4 className="text-[14px] font-extrabold text-slate-900">
              确认聚合兼容策略并一键生效
            </h4>
          </div>

          {lockScope !== "none" && (
            <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-12">
              {/* Plain-Chinese CA Compatibility Toggle */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:col-span-7">
                <button
                  type="button"
                  onClick={() => {
                    setCellDirty(true);
                    setLockType(2);
                  }}
                  className={`cursor-pointer rounded-xl border px-3.5 py-2.5 text-left transition ${
                    lockType === 2
                      ? "border-indigo-400 bg-indigo-50/90 text-indigo-950 shadow-2xs"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[12.5px] font-extrabold">
                    <span>锁主载波 + 保留多载波聚合 (推荐)</span>
                    {lockType === 2 && (
                      <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] text-white">
                        已选
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] font-medium opacity-80">
                    锁定目标主载波的同时，测速下载仍可正常唤醒 2CC/3CC 辅载波叠加提速
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCellDirty(true);
                    setLockType(0);
                  }}
                  className={`cursor-pointer rounded-xl border px-3.5 py-2.5 text-left transition ${
                    lockType === 0
                      ? "border-amber-400 bg-amber-50/90 text-amber-950 shadow-2xs"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[12.5px] font-extrabold">
                    <span>绝对强锁单扇区 (防跳站)</span>
                    {lockType === 0 && (
                      <span className="rounded bg-amber-600 px-1.5 py-0.5 text-[10px] text-white">
                        已选
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] font-medium opacity-80">
                    彻底禁止基站切走当前扇区（会关闭异频聚合，仅在基站频繁乱切时使用）
                  </div>
                </button>
              </div>

              {/* Reboot Persistence Switch */}
              <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 lg:col-span-5">
                <Switch
                  checked={lockPersist}
                  variant="emerald"
                  onCheckedChange={(v) => {
                    setCellDirty(true);
                    setLockPersist(v);
                  }}
                />
                <div className="min-w-0">
                  <div className="text-[12.5px] font-extrabold text-slate-800">
                    重启路由器后自动保持锁小区
                  </div>
                  <div className="text-[11px] leading-snug font-medium text-slate-500">
                    换卡自动清锁；若重启后无信号 20 秒内自动解锁防失联
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Unified Scheme Preview + Primary Apply Button */}
          <div className="mt-3.5 flex flex-col justify-between gap-3 rounded-xl border border-indigo-200/80 bg-white px-4 py-3 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <div className="text-[11px] font-bold tracking-wide text-indigo-600">
                即将生效配置预览
              </div>
              <div className="mt-0.5 text-[13px] leading-snug font-extrabold text-slate-900">
                {schemePreviewText}
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={
                  Boolean(busyAction) ||
                  selectedBands.length === 0 ||
                  (lockScope !== "none" && !lockArfcn.trim()) ||
                  (lockScope === "cell" && !lockPci.trim())
                }
                onClick={handleApplyCustomProfile}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-[13px] font-extrabold text-white shadow-xs transition hover:opacity-95 disabled:opacity-55"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>
                  {busyAction === "apply_rf_profile"
                    ? "正在校验并应用..."
                    : "一键应用此定制方案"}
                </span>
              </button>

              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() =>
                  executeOptimize("workbench_unlock_all", { preset: "unlock_all" })
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[12.5px] font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-55"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>
                  {busyAction === "workbench_unlock_all"
                    ? "恢复中..."
                    : "恢复全频段自动"}
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          3. LIVE SERVING & NEIGHBOR CELL SCANNER (CLICK TO LOCK / FREQ / FILL)
         ===================================================================== */}
      <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center">
          <div className="flex items-start gap-3">
            <ColorfulIcon name="polar-radar" size={36} />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[17px] font-extrabold text-slate-900">
                  三、周边基站与邻区扫描列表（点击直接选小区或仅锁频点）
                </h3>
                <span className="rounded-full bg-sky-50 px-2.5 py-0.5 font-mono text-[11.5px] font-bold text-sky-700">
                  共 {cells.length} 个扇区 · 同频 {scanData?.intraCount ?? 0} · 异频{" "}
                  {scanData?.interCount ?? 0}
                </span>
                {scanData?.scannedAt && (
                  <span className="font-mono text-[11.5px] font-semibold text-slate-400">
                    更新于 {scanData.scannedAt}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[12.5px] font-medium text-slate-500">
                列表中点击「锁小区」或「仅锁频点」将沿用上方工作台的<strong>{lockType === 0 ? "绝对强锁单扇区" : "保留多载波聚合"}</strong>与<strong>{lockPersist ? "重启保持" : "本次生效"}</strong>设置；也可点「选入工作台」搭配自定义聚合频段一起下发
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
                {scanningMode === "fast" ? "扫描中..." : "快速无损扫描"}
              </span>
            </button>

            <button
              type="button"
              disabled={scanningMode !== null || Boolean(busyAction)}
              onClick={() => runScan("deep", false)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2 text-[12.5px] font-extrabold text-white shadow-xs transition hover:opacity-95 disabled:opacity-60"
            >
              <Radar
                className={`h-3.5 w-3.5 ${
                  scanningMode === "deep" ? "animate-spin" : ""
                }`}
              />
              <span>
                {scanningMode === "deep"
                  ? "深度多帧扫描中..."
                  : "深度多帧扫描 (不断网)"}
              </span>
            </button>
          </div>
        </div>

        {/* Band Filter Chips */}
        {availableScanBands.length > 0 && (
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <span className="text-[12px] font-bold text-slate-500">按频段筛选：</span>
            <button
              type="button"
              onClick={() => setBandFilter("ALL")}
              className={`cursor-pointer rounded-full px-3 py-1 font-mono text-[12px] font-extrabold transition ${
                bandFilter === "ALL"
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              全部 ({cells.length})
            </button>
            {availableScanBands.map(([b, cnt]) => (
              <button
                key={b}
                type="button"
                onClick={() => setBandFilter(b)}
                className={`cursor-pointer rounded-full px-3 py-1 font-mono text-[12px] font-extrabold transition ${
                  bandFilter === b
                    ? "bg-indigo-600 text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-200 hover:bg-indigo-50"
                }`}
              >
                {b} ({cnt})
              </button>
            ))}
          </div>
        )}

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
          {filteredCells.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 py-12 text-center">
              <Compass className="h-9 w-9 text-slate-300" />
              <div className="mt-2 text-[14px] font-extrabold text-slate-600">
                {scanningMode
                  ? "正在采集周边基站详细射频数据..."
                  : bandFilter !== "ALL"
                    ? `当前暂无 ${bandFilter} 频段扇区记录`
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
                {filteredCells.map((cell) => {
                  const sigVis = evalRsrpVisual(cell.rsrp);
                  const rowBusy =
                    busyAction === `cell_${cell.key}` ||
                    busyAction === `freq_${cell.key}`;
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
                                ? "异频层"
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
                          {cell.isLocked && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10.5px] font-extrabold text-amber-800">
                              已锁定
                            </span>
                          )}
                        </div>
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

                      <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-200/60 pt-2.5">
                        {cell.isLocked ? (
                          <button
                            type="button"
                            disabled={Boolean(busyAction)}
                            onClick={() =>
                              executeOptimize(`cell_${cell.key}`, {
                                preset: "unlock_all",
                              })
                            }
                            className="flex-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11.5px] font-extrabold text-amber-800"
                          >
                            {rowBusy ? "解锁中..." : "解除锁定"}
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={Boolean(busyAction)}
                              onClick={() =>
                                executeOptimize(`cell_${cell.key}`, {
                                  preset: "lock_cell",
                                  arfcn: cell.arfcn,
                                  pci: cell.pci,
                                  lockType,
                                  persist: lockPersist,
                                  act: cell.act,
                                })
                              }
                              className="flex-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11.5px] font-extrabold text-white"
                            >
                              {busyAction === `cell_${cell.key}`
                                ? "锁定中..."
                                : "锁此小区"}
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busyAction)}
                              onClick={() =>
                                executeOptimize(`freq_${cell.key}`, {
                                  preset: "lock_cell",
                                  arfcn: cell.arfcn,
                                  pci: "",
                                  lockType,
                                  persist: lockPersist,
                                  act: cell.act,
                                })
                              }
                              className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11.5px] font-extrabold text-slate-700"
                            >
                              {busyAction === `freq_${cell.key}`
                                ? "锁频中..."
                                : "仅锁频点"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleFillCellFromScanner(cell, false)}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11.5px] font-bold text-indigo-700"
                            >
                              选入工作台
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Full Detailed Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[960px] border-separate border-spacing-y-2.5 text-left">
                  <thead>
                    <tr className="text-[12px] font-bold text-slate-500">
                      <th className="px-3.5 py-1">小区角色与状态</th>
                      <th className="px-3 py-1">频段 · 中心频率 · 带宽</th>
                      <th className="px-3 py-1">物理参数 (PCI / 频点 / 基站号)</th>
                      <th className="px-3 py-1">信号强度与纯净度</th>
                      <th className="px-3 py-1">载波聚合与吞吐评估</th>
                      <th className="px-3.5 py-1 text-right">快捷选小区 / 锁频点</th>
                    </tr>
                  </thead>
                  <tbody className="text-[13px]">
                    {filteredCells.map((cell) => {
                      const sigVis = evalRsrpVisual(cell.rsrp);
                      const rowBg = cell.isServing
                        ? "bg-sky-50/80 border-sky-200/90"
                        : cell.isScc
                          ? "bg-emerald-50/75 border-emerald-200/90"
                          : cell.is100M
                            ? "bg-indigo-50/35 border-indigo-200/70"
                            : "bg-slate-50/80 border-slate-200/75";

                      return (
                        <tr
                          key={cell.key}
                          className={`${rowBg} font-semibold text-slate-800`}
                        >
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
                                    {scanData?.lockFreqOnly ? "已锁频点" : "已锁小区"}
                                  </span>
                                )}
                              </div>

                              <span className="text-[11px] font-medium text-slate-500">
                                {cell.source === "live"
                                  ? "● 实时在网测量"
                                  : cell.source === "probed"
                                    ? "◉ 深度跨频实测"
                                    : "○ 历史探测缓存"}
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
                                {cell.freqMhz > 0
                                  ? `${cell.freqMhz.toFixed(2)} MHz`
                                  : cell.rat}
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

                          {/* Col 3: PCI, ARFCN, gNB ID */}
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
                              SINR{" "}
                              {cell.sinr >= 0
                                ? `+${cell.sinr.toFixed(1)}`
                                : cell.sinr.toFixed(1)}{" "}
                              dB · RSRQ {cell.rsrq.toFixed(1)} dB
                            </div>
                          </td>

                          {/* Col 5: CA Co-site Hint */}
                          <td className="border-y border-inherit px-3 py-3.5">
                            <div className="max-w-[215px] text-[12px] leading-snug font-bold text-slate-700">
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

                          {/* Col 6: Lock Cell / Lock Freq Only / Fill */}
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
                                <span>
                                  {busyAction === `cell_${cell.key}`
                                    ? "解锁中..."
                                    : "解除锁定"}
                                </span>
                              </button>
                            ) : (
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  disabled={Boolean(busyAction)}
                                  onClick={() =>
                                    executeOptimize(`cell_${cell.key}`, {
                                      preset: "lock_cell",
                                      arfcn: cell.arfcn,
                                      pci: cell.pci,
                                      lockType,
                                      persist: lockPersist,
                                      act: cell.act,
                                    })
                                  }
                                  className={`inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-[12px] font-extrabold transition disabled:opacity-60 ${
                                    cell.is100M && !cell.isServing
                                      ? "bg-indigo-600 text-white shadow-2xs hover:bg-indigo-700"
                                      : "border border-indigo-200 bg-indigo-50/70 text-indigo-700 hover:bg-indigo-100"
                                  }`}
                                  title={`锁定频点 ${cell.arfcn} + PCI ${cell.pci}`}
                                >
                                  <Lock className="h-3 w-3" />
                                  <span>
                                    {busyAction === `cell_${cell.key}`
                                      ? "锁定中..."
                                      : "锁小区"}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  disabled={Boolean(busyAction)}
                                  onClick={() =>
                                    executeOptimize(`freq_${cell.key}`, {
                                      preset: "lock_cell",
                                      arfcn: cell.arfcn,
                                      pci: "",
                                      lockType,
                                      persist: lockPersist,
                                      act: cell.act,
                                    })
                                  }
                                  className="inline-flex cursor-pointer items-center rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] font-bold text-slate-700 transition hover:border-indigo-200 hover:bg-slate-50 disabled:opacity-60"
                                  title={`仅锁定频点 ${cell.arfcn}，自动选最强 PCI`}
                                >
                                  {busyAction === `freq_${cell.key}`
                                    ? "锁频中..."
                                    : "仅锁频点"}
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    handleFillCellFromScanner(cell, false)
                                  }
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-[11.5px] font-bold text-indigo-700 transition hover:border-indigo-200 hover:bg-indigo-50"
                                  title="载入上方三步自定义工作台，搭配聚合频段一起设置"
                                >
                                  <Edit3 className="h-3 w-3" />
                                  <span>选入</span>
                                </button>
                              </div>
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

        {/* MIMO Antenna Receive Balance Card (auto-adapts 2x2 low-band n28 vs 4x4 mid/high-band) */}
        {antennas.length > 0 && (() => {
          const antCount = antennas.length;
          const pccBandRaw = modem.band || "5G";
          const pccBandLower = pccBandRaw.toLowerCase();
          const isLowBand2R =
            antCount === 2 &&
            (pccBandLower === "n28" ||
              pccBandLower === "b28" ||
              pccBandLower === "n5" ||
              pccBandLower === "n8" ||
              pccBandLower === "n20");
          const cardTitle =
            antCount >= 4
              ? `内置四天线 4x4 MIMO 实时接收均衡度（当前主载波 ${pccBandRaw}）`
              : isLowBand2R
                ? `低频双天线 2x2 MIMO 实时接收均衡度（当前主载波 ${pccBandRaw}）`
                : antCount === 2
                  ? `内置天线 2x2 MIMO 实时接收均衡度（当前主载波 ${pccBandRaw}）`
                  : `内置天线实时接收均衡度（当前激活 ${antCount} 路 · ${pccBandRaw}）`;
          const spreadPrefix =
            antCount >= 4
              ? "四路信号极差"
              : antCount === 2
                ? "双路信号极差"
                : `${antCount}路信号极差`;
          return (
            <div className="mt-5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Antenna className="h-4 w-4 text-indigo-600" />
                  <span className="text-[14px] font-extrabold text-slate-900">
                    {cardTitle}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[10.5px] font-extrabold ${
                      antCount >= 4
                        ? "bg-indigo-100 text-indigo-700"
                        : "bg-sky-100 text-sky-800"
                    }`}
                  >
                    {antCount >= 4 ? "4R · 4×4 MIMO" : `${antCount}R · ${antCount}×${antCount} MIMO`}
                  </span>
                </div>
                {antCount >= 2 && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-extrabold ${
                      spreadDb <= 6
                        ? "bg-emerald-100 text-emerald-800"
                        : spreadDb <= 11
                          ? "bg-sky-100 text-sky-800"
                          : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {spreadPrefix} {spreadDb} dB ·{" "}
                    {spreadDb <= 6
                      ? "摆放朝向极佳"
                      : spreadDb <= 11
                        ? "均衡良好"
                        : "建议微调机身朝向约 30°"}
                  </span>
                )}
              </div>

              {antCount === 2 && (
                <div className="mt-2.5 rounded-xl border border-sky-200/80 bg-sky-50/75 px-3 py-2 text-[11.5px] leading-relaxed font-medium text-sky-900">
                  {isLowBand2R ? (
                    <>
                      <span className="font-extrabold">正常现象说明：</span>
                      当前主载波为 <span className="font-mono font-bold">{pccBandRaw} (700 MHz 低频)</span>，按 3GPP 与硬件射频规范，Sub-1GHz 低频固定工作在{" "}
                      <span className="font-bold">2 收 2 发（2×2 MIMO，仅启用 RX0 主集 + RX1 分集）</span>，并非天线故障或少接。切换至{" "}
                      <span className="font-mono font-bold">n41 / n78 / n79</span> 等中高频主载波时，将自动开启全部四路 4×4 MIMO
                      {modem.caCount >= 2
                        ? `（当前已开启 ${modem.caCount}CC 载波聚合 · 总带宽 ${modem.caTotalBwMhz} MHz，高频辅载波正在独立协同工作）`
                        : ""}
                      。
                    </>
                  ) : (
                    <>
                      <span className="font-extrabold">说明：</span>
                      当前主载波 (<span className="font-mono font-bold">{pccBandRaw}</span>) 处于 2×2 MIMO 双路接收模式（RX0 / RX1），由基站配置或频段规格决定，属正常现象。
                    </>
                  )}
                </div>
              )}

              <div
                className={`mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 ${
                  antCount >= 3 ? "lg:grid-cols-4" : ""
                }`}
              >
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
          );
        })()}
      </section>
    </div>
  );
}
