"use client";

import React from "react";
import { useConsoleStore } from "@/store/useConsoleStore";

export function MiniRingGauge({
  pct,
  color,
  gradId,
  label,
}: {
  pct: number;
  color: string;
  gradId: string;
  label: string;
}) {
  const r = 16;
  const c = 2 * Math.PI * r;
  const dash = c * pct;
  return (
    <svg width="42" height="42" viewBox="0 0 42 42" className="shrink-0">
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={color} />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
      </defs>
      <circle
        cx="21"
        cy="21"
        r={r}
        fill="none"
        stroke="rgba(148,163,184,0.16)"
        strokeWidth="3.8"
      />
      <circle
        cx="21"
        cy="21"
        r={r}
        fill="none"
        stroke={`url(#${gradId})`}
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeDasharray={`${dash.toFixed(1)} ${c.toFixed(1)}`}
        transform="rotate(-90 21 21)"
      />
      <text
        x="21"
        y="24.5"
        textAnchor="middle"
        fill="currentColor"
        className="font-mono text-[9.5px] font-extrabold"
      >
        {label}
      </text>
    </svg>
  );
}

export function TurbineFanSvg({
  color = "#10B981",
  size = 15,
}: {
  color?: string;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className="shrink-0"
    >
      <circle
        cx="12"
        cy="12"
        r="9.5"
        stroke={color}
        strokeOpacity="0.38"
        strokeWidth="1.5"
        strokeDasharray="3 2"
      />
      <g className="origin-center animate-[spin_3s_linear_infinite]">
        <path
          d="M12 12C12 7.5 15.5 5 17.5 6.5C19 7.8 16.5 11 12 12Z"
          fill={color}
          fillOpacity="0.85"
        />
        <path
          d="M12 12C16.5 12 19 15.5 17.5 17.5C16.2 19 13 16.5 12 12Z"
          fill={color}
          fillOpacity="0.85"
        />
        <path
          d="M12 12C12 16.5 8.5 19 6.5 17.5C5 16.2 7.5 13 12 12Z"
          fill={color}
          fillOpacity="0.85"
        />
        <path
          d="M12 12C7.5 12 5 8.5 6.5 6.5C7.8 5 11 7.5 12 12Z"
          fill={color}
          fillOpacity="0.85"
        />
      </g>
      <circle
        cx="12"
        cy="12"
        r="2.3"
        fill="#F8FAFC"
        stroke={color}
        strokeWidth="1.2"
      />
    </svg>
  );
}

export function PrecisionRadialGauge({
  valText,
  unitText,
  pct,
  gradId,
  colorStart,
  colorEnd,
  minLbl,
  maxLbl,
}: {
  valText: string;
  unitText: string;
  pct: number;
  gradId: string;
  colorStart: string;
  colorEnd: string;
  minLbl: string;
  maxLbl: string;
}) {
  const theme = useConsoleStore((s) => s.theme);
  const cx = 52;
  const cy = 48;
  const r = 35;
  const arcLen = 2 * Math.PI * r * (240.0 / 360.0);
  const dash = arcLen * pct;
  const angleRad = ((150.0 + 240.0 * pct) * Math.PI) / 180.0;
  const dotX = cx + r * Math.cos(angleRad);
  const dotY = cy + r * Math.sin(angleRad);

  if (theme === "smartisan") {
    const scx = 52;
    const scy = 44;
    const deg = 150.0 + 240.0 * pct;
    const smartisanTicks = Array.from({ length: 25 }, (_, i) => {
      const a = ((150.0 + (240.0 / 24.0) * i) * Math.PI) / 180.0;
      const isMajor = i % 4 === 0;
      const r1 = isMajor ? 28.5 : 31.0;
      const r2 = 34.5;
      const x1 = scx + r1 * Math.cos(a);
      const y1 = scy + r1 * Math.sin(a);
      const x2 = scx + r2 * Math.cos(a);
      const y2 = scy + r2 * Math.sin(a);
      const active = i / 24.0 <= pct;
      return (
        <line
          key={i}
          x1={x1.toFixed(1)}
          y1={y1.toFixed(1)}
          x2={x2.toFixed(1)}
          y2={y2.toFixed(1)}
          stroke={active ? "#D93829" : isMajor ? "#4A433B" : "#B0A89B"}
          strokeWidth={isMajor ? "1.6" : "0.95"}
          strokeLinecap="round"
        />
      );
    });

    return (
      <svg width="104" height="88" viewBox="0 0 104 88" className="block">
        <defs>
          <linearGradient id={`smBezel-${gradId}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="35%" stopColor="#E6E1D6" />
            <stop offset="70%" stopColor="#B5AD9E" />
            <stop offset="100%" stopColor="#F5F2EB" />
          </linearGradient>
          <radialGradient id={`smFace-${gradId}`} cx="50%" cy="42%" r="58%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="75%" stopColor="#F6F3EC" />
            <stop offset="100%" stopColor="#E6E0D3" />
          </radialGradient>
          <linearGradient id={`smCap-${gradId}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="55%" stopColor="#DFDAD0" />
            <stop offset="100%" stopColor="#9E9689" />
          </linearGradient>
        </defs>

        {/* Outer Soft Shadow & Brushed Silver Bezel Ring */}
        <circle cx={scx} cy={scy + 2} r="41" fill="rgba(100,90,75,0.22)" />
        <circle
          cx={scx}
          cy={scy}
          r="40.5"
          fill={`url(#smBezel-${gradId})`}
          stroke="#B5AD9E"
          strokeWidth="1"
        />
        {/* Inner Recessed Warm White Porcelain Chronometer Dial Face */}
        <circle
          cx={scx}
          cy={scy}
          r="36.8"
          fill={`url(#smFace-${gradId})`}
          stroke="#C7BFB0"
          strokeWidth="1.3"
        />
        {/* Subtle Inner Chapter Ring */}
        <circle
          cx={scx}
          cy={scy}
          r="26.5"
          fill="none"
          stroke="rgba(140,130,115,0.22)"
          strokeWidth="0.8"
          strokeDasharray="2 2"
        />

        {smartisanTicks}

        {/* Recessed Ivory/Silver Odometer Readout Box */}
        <rect
          x="25"
          y="53"
          width="54"
          height="16.5"
          rx="3.5"
          fill="#EAE4D8"
          stroke="#C2B9A8"
          strokeWidth="1"
        />
        <line x1="26" y1="54.5" x2="78" y2="54.5" stroke="rgba(255,255,255,0.85)" strokeWidth="0.8" />
        <text
          x={scx}
          y="64.5"
          textAnchor="middle"
          fill="#231F1C"
          className="font-mono text-[11px] font-extrabold"
        >
          {valText} {unitText}
        </text>

        {/* Swept Smartisan Red Mechanical Pointer Needle + Soft Shadow */}
        <g transform={`rotate(${(deg - 270).toFixed(1)} ${scx} ${scy})`}>
          {/* Needle Drop Shadow */}
          <polygon
            points={`${scx + 1.2},${scy - 31} ${scx - 1.5},${scy + 7} ${scx + 3.2},${scy + 7}`}
            fill="rgba(90,80,65,0.28)"
          />
          {/* Needle Tail Counterweight */}
          <rect
            x={scx - 1.5}
            y={scy}
            width="3"
            height="8.5"
            rx="1.2"
            fill="#8C8376"
          />
          {/* Main Tapered Smartisan Crimson Needle */}
          <polygon
            points={`${scx},${scy - 32} ${scx - 2.1},${scy + 2} ${scx + 2.1},${scy + 2}`}
            fill="#E03A2B"
          />
        </g>

        {/* 3D Spun-Silver Center Hub Cap */}
        <circle
          cx={scx}
          cy={scy + 1}
          r="5.6"
          fill="rgba(90,80,65,0.28)"
        />
        <circle
          cx={scx}
          cy={scy}
          r="5.4"
          fill={`url(#smCap-${gradId})`}
          stroke="#8C8376"
          strokeWidth="0.9"
        />
        <circle cx={scx} cy={scy} r="1.8" fill="#787065" />

        {/* Curved Glass Specular Glint */}
        <path
          d={`M ${scx - 28} ${scy - 14} A 32 32 0 0 1 ${scx + 28} ${scy - 14}`}
          fill="none"
          stroke="rgba(255,255,255,0.75)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        {/* Min / Max Engraved Markings */}
        <text
          x="16"
          y="83"
          textAnchor="middle"
          fill="#787065"
          className="font-mono text-[8.5px] font-bold"
        >
          {minLbl}
        </text>
        <text
          x="88"
          y="83"
          textAnchor="middle"
          fill="#787065"
          className="font-mono text-[8.5px] font-bold"
        >
          {maxLbl}
        </text>
      </svg>
    );
  }

  const ticks = Array.from({ length: 17 }, (_, i) => {
    const a = ((150.0 + (240.0 / 16.0) * i) * Math.PI) / 180.0;
    const r1 = 41.5;
    const r2 = i % 4 === 0 ? 44.5 : 43.2;
    const x1 = cx + r1 * Math.cos(a);
    const y1 = cy + r1 * Math.sin(a);
    const x2 = cx + r2 * Math.cos(a);
    const y2 = cy + r2 * Math.sin(a);
    const active = i / 16.0 <= pct;
    return (
      <line
        key={i}
        x1={x1.toFixed(1)}
        y1={y1.toFixed(1)}
        x2={x2.toFixed(1)}
        y2={y2.toFixed(1)}
        stroke={active ? colorEnd : "rgba(148,163,184,0.28)"}
        strokeWidth={i % 4 === 0 ? "1.6" : "1.1"}
        strokeLinecap="round"
      />
    );
  });

  return (
    <svg width="104" height="86" viewBox="0 0 104 86" className="block">
      <defs>
        <linearGradient id={gradId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={colorStart} />
          <stop offset="100%" stopColor={colorEnd} />
        </linearGradient>
      </defs>
      {ticks}
      <circle
        cx={cx}
        cy={cy}
        r="26"
        fill="rgba(148,163,184,0.04)"
        stroke="rgba(148,163,184,0.12)"
        strokeWidth="1"
        strokeDasharray="2 2"
      />
      <path
        d="M 21.7 65.5 A 35 35 0 1 1 82.3 65.5"
        fill="none"
        stroke="rgba(148,163,184,0.16)"
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      <path
        d="M 21.7 65.5 A 35 35 0 1 1 82.3 65.5"
        fill="none"
        stroke={`url(#${gradId})`}
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeDasharray={`${dash.toFixed(1)} 220`}
      />
      <circle
        cx={dotX.toFixed(1)}
        cy={dotY.toFixed(1)}
        r="4.2"
        fill={colorEnd}
        stroke="#ffffff"
        strokeWidth="1.5"
      />
      <text
        x={cx}
        y="48"
        textAnchor="middle"
        fill="currentColor"
        className="font-mono text-[16px] font-extrabold"
      >
        {valText}
      </text>
      <text
        x={cx}
        y="61"
        textAnchor="middle"
        fill="#94A3B8"
        className="text-[9.5px] font-bold"
      >
        {unitText}
      </text>
      <text
        x="16"
        y="80"
        textAnchor="middle"
        fill="#64748B"
        className="font-mono text-[8px]"
      >
        {minLbl}
      </text>
      <text
        x="88"
        y="80"
        textAnchor="middle"
        fill="#64748B"
        className="font-mono text-[8px]"
      >
        {maxLbl}
      </text>
    </svg>
  );
}

export function MimoSignalBars({
  color = "#10B981",
  level = 0,
}: {
  color?: string;
  level?: number;
}) {
  const heights = [4.5, 7.2, 10, 12.8, 15.5];
  const clamped = Math.max(0, Math.min(5, Math.round(level)));
  return (
    <svg width="22" height="16" viewBox="0 0 22 16" className="shrink-0">
      {heights.map((h, i) => (
        <rect
          key={i}
          x={(1 + i * 4.2).toFixed(1)}
          y={(16 - h).toFixed(1)}
          width="2.9"
          height={h.toFixed(1)}
          rx="1"
          fill={i < clamped ? color : "#CBD5E1"}
        />
      ))}
    </svg>
  );
}

export function FullLinkTopologySvg() {
  const isLightBody = useConsoleStore((s) => s.theme !== "dark");
  return (
    <svg
      width="100%"
      height="186"
      viewBox="0 0 710 186"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="block"
    >
      <defs>
        <linearGradient id="gnbTowerGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#06B6D4" />
        </linearGradient>
        <linearGradient id="cpeChassis" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={isLightBody ? "#FFFFFF" : "#1E293B"} />
          <stop offset="50%" stopColor={isLightBody ? "#F2EFE8" : "#0F172A"} />
          <stop offset="100%" stopColor={isLightBody ? "#E2DDD0" : "#090D16"} />
        </linearGradient>
        <linearGradient id="cpeBorder" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="50%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#8B5CF6" />
        </linearGradient>
        <linearGradient id="beamLeft" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#10B981" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#06B6D4" stopOpacity="0.02" />
        </linearGradient>
        <linearGradient id="beamRight" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0.03" />
        </linearGradient>
        <radialGradient id="nodeGlowEmerald" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#10B981" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="nodeGlowBlue" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="nodeGlowPurple" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0" />
        </radialGradient>
      </defs>

      <line
        x1="20"
        y1="90"
        x2="690"
        y2="90"
        stroke="rgba(148,163,184,0.08)"
        strokeDasharray="3 3"
      />
      <polygon points="125,58 310,36 310,124 125,96" fill="url(#beamLeft)" />
      <polygon points="400,58 565,36 565,124 400,96" fill="url(#beamRight)" />

      {/* Node 1: 5G-A Base Station (Colorful Gradient 64T64R AAU Tower) */}
      <circle cx="95" cy="78" r="56" fill="url(#nodeGlowEmerald)" />
      <ellipse
        cx="95"
        cy="126"
        rx="44"
        ry="10"
        fill="rgba(16,185,129,0.22)"
        stroke="#10B981"
        strokeWidth="1.5"
      />
      <ellipse cx="95" cy="123" rx="32" ry="6.5" fill="rgba(6,182,212,0.28)" />
      {/* Tri-color Signal Waves */}
      <path
        d="M56 34C42 48 42 70 56 84"
        stroke="#38BDF8"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M134 34C148 48 148 70 134 84"
        stroke="#38BDF8"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M66 43C56 53 56 65 66 75"
        stroke="#FDE047"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M124 43C134 53 134 65 124 75"
        stroke="#FDE047"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      {/* Filled Gradient Tower Mast */}
      <path
        d="M95 36L76 123H114L95 36Z"
        fill="url(#gnbTowerGrad)"
        fillOpacity="0.32"
        stroke="url(#gnbTowerGrad)"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <line
        x1="95"
        y1="36"
        x2="95"
        y2="123"
        stroke="#A7F3D0"
        strokeWidth="2"
      />
      <line x1="85" y1="68" x2="105" y2="68" stroke="#FDE047" strokeWidth="1.6" />
      <line x1="81" y1="90" x2="109" y2="90" stroke="#38BDF8" strokeWidth="1.6" />
      <line x1="78" y1="110" x2="112" y2="110" stroke="#34D399" strokeWidth="1.6" />
      {/* Colorful 64T64R Massive MIMO AAU Panels */}
      <rect
        x="74"
        y="41"
        width="10"
        height="22"
        rx="2.5"
        fill="#0284C7"
        stroke="#BAE6FD"
        strokeWidth="1.4"
      />
      <rect
        x="106"
        y="41"
        width="10"
        height="22"
        rx="2.5"
        fill="#7C3AED"
        stroke="#DDD6FE"
        strokeWidth="1.4"
      />
      <rect
        x="89"
        y="37"
        width="12"
        height="24"
        rx="3"
        fill="url(#gnbTowerGrad)"
        stroke="#FFFFFF"
        strokeWidth="1.5"
      />
      <circle
        cx="95"
        cy="28.5"
        r="5"
        fill="#FDE047"
        stroke="#FFFFFF"
        strokeWidth="1.5"
      />
      <rect
        x="44"
        y="8"
        width="102"
        height="18"
        rx="9"
        fill="rgba(16,185,129,0.18)"
        stroke="#10B981"
        strokeWidth="1.2"
      />
      <text
        x="95"
        y="20"
        textAnchor="middle"
        style={{ fill: "var(--accent-emerald)" }}
        className="font-mono text-[9.5px] font-extrabold"
      >
        64T64R AAU · N78
      </text>
      <text
        x="95"
        y="152"
        textAnchor="middle"
        fill="currentColor"
        className="text-[13px] font-extrabold"
      >
        中国联通 5G-A 宏站
      </text>
      <text
        x="95"
        y="168"
        textAnchor="middle"
        fill="#64748B"
        className="font-mono text-[10.5px] font-semibold"
      >
        PCI 666 · gNB 1421879
      </text>

      {/* Link 1: 5G SA 2CC 200MHz */}
      <rect
        x="166"
        y="25"
        width="118"
        height="21"
        rx="10.5"
        fill="rgba(16,185,129,0.16)"
        stroke="#10B981"
        strokeWidth="1.2"
      />
      <text
        x="225"
        y="39"
        textAnchor="middle"
        style={{ fill: "var(--accent-emerald)" }}
        className="font-mono text-[10.5px] font-extrabold"
      >
        2CC 200MHz 满血
      </text>
      <path
        d="M142 68 C 170 50, 198 86, 225 68 C 252 50, 280 86, 306 68"
        stroke="#10B981"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M142 86 C 170 104, 198 68, 225 86 C 252 104, 280 68, 306 86"
        stroke="#06B6D4"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <line
        x1="142"
        y1="77"
        x2="306"
        y2="77"
        stroke="rgba(56,189,248,0.28)"
        strokeWidth="1.2"
        strokeDasharray="4 4"
      />
      <circle cx="182" cy="64" r="4" fill="#10B981" stroke="#fff" strokeWidth="1.2" />
      <circle cx="242" cy="77" r="4.5" fill="#06B6D4" stroke="#fff" strokeWidth="1.2" />
      <circle cx="276" cy="82" r="3.8" fill="#10B981" stroke="#fff" strokeWidth="1.2" />
      <rect
        x="156"
        y="103"
        width="138"
        height="20"
        rx="7"
        fill="rgba(59,130,246,0.12)"
        stroke="rgba(59,130,246,0.35)"
      />
      <text
        x="225"
        y="116.5"
        textAnchor="middle"
        style={{ fill: "var(--accent-blue)" }}
        className="font-mono text-[9.5px] font-extrabold"
      >
        4x4 MIMO · Rank 4 · 256QAM
      </text>

      {/* Node 2: ZTE U60 Pro / Air6 Flagship CPE */}
      <circle cx="355" cy="76" r="64" fill="url(#nodeGlowBlue)" />
      <ellipse
        cx="355"
        cy="127"
        rx="48"
        ry="11"
        fill="rgba(56,189,248,0.16)"
        stroke="url(#cpeBorder)"
        strokeWidth="1.6"
      />
      <ellipse cx="355" cy="125" rx="34" ry="6.5" fill="rgba(16,185,129,0.28)" />
      <rect
        x="319"
        y="22"
        width="72"
        height="103"
        rx="16"
        fill="url(#cpeChassis)"
        stroke="url(#cpeBorder)"
        strokeWidth="2.2"
      />
      <path
        d="M326 28V118"
        stroke="rgba(255,255,255,0.12)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M384 28V118"
        stroke="rgba(56,189,248,0.18)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <line
        x1="338"
        y1="28"
        x2="372"
        y2="28"
        stroke="#38BDF8"
        strokeWidth="2"
        strokeLinecap="round"
        strokeOpacity="0.7"
      />
      <rect
        x="329"
        y="34"
        width="52"
        height="54"
        rx="9"
        fill={isLightBody ? "#EAF2FA" : "#050811"}
        stroke="rgba(56,189,248,0.45)"
        strokeWidth="1.3"
      />
      <rect
        x="335"
        y="39"
        width="40"
        height="12"
        rx="4"
        fill="rgba(59,130,246,0.22)"
      />
      <text
        x="355"
        y="48"
        textAnchor="middle"
        fill={isLightBody ? "#1D4ED8" : "#38BDF8"}
        className="font-mono text-[8.5px] font-extrabold"
      >
        5G-A PRO
      </text>
      <text
        x="355"
        y="62"
        textAnchor="middle"
        fill={isLightBody ? "#1E293B" : "#F8FAFC"}
        className="font-mono text-[10px] font-extrabold"
      >
        1.41G
      </text>
      <rect x="337" y="76" width="4" height="6" rx="1" fill="#10B981" />
      <rect x="344" y="73" width="4" height="9" rx="1" fill="#10B981" />
      <rect x="351" y="70" width="4" height="12" rx="1" fill="#34D399" />
      <rect x="358" y="67" width="4" height="15" rx="1" fill="#38BDF8" />
      <rect x="365" y="64" width="4" height="18" rx="1" fill="#38BDF8" />
      <rect x="372" y="69" width="4" height="13" rx="1" fill="#818CF8" />
      <circle cx="337" cy="99" r="2.6" fill="#10B981" />
      <circle cx="349" cy="99" r="2.6" fill="#38BDF8" />
      <circle cx="361" cy="99" r="2.6" fill="#A78BFA" />
      <circle cx="373" cy="99" r="2.6" fill="#34D399" />
      <line
        x1="336"
        y1="112"
        x2="374"
        y2="112"
        stroke="#475569"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <line
        x1="342"
        y1="117"
        x2="368"
        y2="117"
        stroke="#38BDF8"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <text
        x="355"
        y="152"
        textAnchor="middle"
        fill="currentColor"
        className="text-[13px] font-extrabold"
      >
        ZTE Air6 旗舰网关
      </text>
      <text
        x="355"
        y="168"
        textAnchor="middle"
        fill="#64748B"
        className="font-mono text-[10.5px] font-semibold"
      >
        MT6990 · RG620T · PPE
      </text>

      {/* Link 2: Wi-Fi 7 MLO + 2.5GbE */}
      <rect
        x="424"
        y="25"
        width="122"
        height="21"
        rx="10.5"
        fill="rgba(139,92,246,0.16)"
        stroke="#8B5CF6"
        strokeWidth="1.2"
      />
      <text
        x="485"
        y="39"
        textAnchor="middle"
        style={{ fill: "var(--accent-purple)" }}
        className="font-mono text-[10.5px] font-extrabold"
      >
        2.88 Gbps MLO
      </text>
      <path
        d="M402 65 C 430 50, 458 82, 485 65 C 512 50, 538 82, 562 65"
        stroke="#8B5CF6"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M402 88 C 430 102, 458 72, 485 88 C 512 102, 538 72, 562 88"
        stroke="#06B6D4"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <line
        x1="402"
        y1="76.5"
        x2="562"
        y2="76.5"
        stroke="#10B981"
        strokeWidth="1.6"
        strokeDasharray="5 4"
      />
      <circle cx="445" cy="70" r="4" fill="#8B5CF6" stroke="#fff" strokeWidth="1.2" />
      <circle cx="495" cy="76.5" r="4.2" fill="#10B981" stroke="#fff" strokeWidth="1.2" />
      <circle cx="532" cy="84" r="4" fill="#06B6D4" stroke="#fff" strokeWidth="1.2" />
      <rect
        x="416"
        y="103"
        width="138"
        height="20"
        rx="7"
        fill="rgba(139,92,246,0.12)"
        stroke="rgba(139,92,246,0.35)"
      />
      <text
        x="485"
        y="116.5"
        textAnchor="middle"
        style={{ fill: "var(--accent-purple)" }}
        className="font-mono text-[9.5px] font-extrabold"
      >
        EHT160 4K-QAM + 2.5GbE
      </text>

      {/* Node 3: Wi-Fi 7 MLO Clients (Colorful Gradient Hardware Cluster) */}
      <circle cx="615" cy="78" r="56" fill="url(#nodeGlowPurple)" />
      <ellipse
        cx="615"
        cy="126"
        rx="46"
        ry="10"
        fill="rgba(139,92,246,0.18)"
        stroke="rgba(139,92,246,0.48)"
        strokeWidth="1.4"
      />
      {/* NAS Tower in Cluster */}
      <rect
        x="626"
        y="34"
        width="28"
        height="44"
        rx="5"
        fill={isLightBody ? "#F7F4EE" : "#0F172A"}
        stroke="#10B981"
        strokeWidth="1.8"
      />
      <rect x="631" y="40" width="4" height="30" rx="1" fill="#10B981" fillOpacity="0.85" />
      <rect x="638" y="40" width="4" height="30" rx="1" fill="#06B6D4" fillOpacity="0.85" />
      <circle cx="648" cy="44" r="2.2" fill="#FDE047" />
      <circle cx="648" cy="52" r="2.2" fill="#34D399" />
      {/* MacBook Pro with Colorful Aurora Screen */}
      <rect
        x="570"
        y="44"
        width="56"
        height="38"
        rx="5"
        fill={isLightBody ? "#FAF8F3" : "#0F172A"}
        stroke="#38BDF8"
        strokeWidth="2"
      />
      <rect x="574" y="48" width="48" height="30" rx="2.5" fill="url(#cpeBorder)" fillOpacity="0.32" />
      <polyline
        points="578,70 588,61 598,64 610,52 618,55"
        fill="none"
        stroke={isLightBody ? "#D97706" : "#FDE047"}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Tri-band Wi-Fi 7 Wave inside Laptop Screen */}
      <path d="M580 56C584 52.5 590 52.5 594 56" stroke="#0284C7" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M583 59C585.5 57 588.5 57 591 59" stroke="#10B981" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M564 82H634L629 87H569L564 82Z" fill="#38BDF8" />
      {/* iPhone 17 Pro Max with Colorful OLED Screen */}
      <rect
        x="614"
        y="66"
        width="26"
        height="48"
        rx="5.5"
        fill={isLightBody ? "#FAF8F3" : "#0F172A"}
        stroke="#EC4899"
        strokeWidth="1.8"
      />
      <rect
        x="617.5"
        y="70"
        width="19"
        height="40"
        rx="3.5"
        fill="url(#cpeBorder)"
        fillOpacity="0.28"
      />
      <line
        x1="624"
        y1="73"
        x2="630"
        y2="73"
        stroke="#FDE047"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M621 86C624.5 83 629.5 83 633 86" stroke="#38BDF8" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M623.5 89.5C625.5 87.8 628.5 87.8 630.5 89.5" stroke="#F472B6" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="627" cy="93" r="1.6" fill="#FDE047" />
      <circle cx="627" cy="106" r="1.6" fill="#E2E8F0" />
      <rect
        x="564"
        y="8"
        width="102"
        height="18"
        rx="9"
        fill="rgba(139,92,246,0.16)"
        stroke="#8B5CF6"
        strokeWidth="1.2"
      />
      <text
        x="615"
        y="20"
        textAnchor="middle"
        style={{ fill: "var(--accent-purple)" }}
        className="font-mono text-[9.5px] font-extrabold"
      >
        MLO 终端矩阵
      </text>
      <text
        x="615"
        y="152"
        textAnchor="middle"
        fill="currentColor"
        className="text-[13px] font-extrabold"
      >
        8 台高速在线终端
      </text>
      <text
        x="615"
        y="168"
        textAnchor="middle"
        fill="#64748B"
        className="font-mono text-[10.5px] font-semibold"
      >
        Wi-Fi 7 (6) + 2.5G (2)
      </text>
    </svg>
  );
}

export function OfdmSpectrumAnalyzerSvg() {
  const isLightBody = useConsoleStore((s) => s.theme !== "dark");
  const pccBars = Array.from({ length: 27 }, (_, i) => {
    const x = 24 + i * 5;
    const h = 22 + ((i * 7) % 9);
    return (
      <rect
        key={`pcc-${i}`}
        x={x}
        y={48 - h}
        width="2.8"
        height={h}
        rx="1"
        fill="#10B981"
        fillOpacity="0.45"
      />
    );
  });
  const scc1Bars = Array.from({ length: 27 }, (_, i) => {
    const x = 182 + i * 5;
    const h = 20 + ((i * 5) % 8);
    return (
      <rect
        key={`scc1-${i}`}
        x={x}
        y={48 - h}
        width="2.8"
        height={h}
        rx="1"
        fill="#3B82F6"
        fillOpacity="0.45"
      />
    );
  });
  const scc2Bars = Array.from({ length: 15 }, (_, i) => {
    const x = 350 + i * 6;
    const h = 10 + ((i * 3) % 5);
    return (
      <rect
        key={`scc2-${i}`}
        x={x}
        y={48 - h}
        width="2.5"
        height={h}
        rx="1"
        fill="#64748B"
        fillOpacity="0.35"
      />
    );
  });

  return (
    <svg
      width="100%"
      height="82"
      viewBox="0 0 465 62"
      preserveAspectRatio="xMidYMid meet"
      fill="none"
      className="block"
    >
      <defs>
        <linearGradient id="pccEnv" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#10B981" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#10B981" stopOpacity="0.04" />
        </linearGradient>
        <linearGradient id="sccEnv" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.04" />
        </linearGradient>
      </defs>
      <line
        x1="0"
        y1="14"
        x2="465"
        y2="14"
        stroke="rgba(148,163,184,0.12)"
        strokeDasharray="3 3"
      />
      <line
        x1="0"
        y1="31"
        x2="465"
        y2="31"
        stroke="rgba(148,163,184,0.12)"
        strokeDasharray="3 3"
      />
      <line
        x1="0"
        y1="48"
        x2="465"
        y2="48"
        stroke="rgba(148,163,184,0.3)"
        strokeWidth="1.2"
      />
      <path
        d="M90 14 Q 169 0 248 16"
        fill="none"
        stroke="#06B6D4"
        strokeWidth="1.6"
        strokeDasharray="4 3"
      />
      <rect
        x="128"
        y="1"
        width="82"
        height="13"
        rx="6.5"
        fill="rgba(6,182,212,0.18)"
        stroke="#06B6D4"
        strokeWidth="1"
      />
      <text
        x="169"
        y="10"
        textAnchor="middle"
        style={{ fill: "var(--accent-cyan)" }}
        className="font-mono text-[8px] font-extrabold"
      >
        200MHz 帧内聚合
      </text>
      {pccBars}
      {scc1Bars}
      {scc2Bars}
      <path
        d="M14,48 L24,15 L156,15 L166,48 Z"
        fill="url(#pccEnv)"
        stroke="#10B981"
        strokeWidth="1.8"
      />
      <rect
        x="42"
        y="21"
        width="96"
        height="16"
        rx="5"
        fill={isLightBody ? "#FAF8F4" : "rgba(6,9,19,0.82)"}
        stroke="rgba(16,185,129,0.55)"
        strokeWidth="1"
      />
      <text
        x="90"
        y="32"
        textAnchor="middle"
        fill={isLightBody ? "#0F766E" : "#34D399"}
        className="font-mono text-[9.5px] font-extrabold"
      >
        PCC n78 · 273RB
      </text>
      <path
        d="M172,48 L182,17 L314,17 L324,48 Z"
        fill="url(#sccEnv)"
        stroke="#3B82F6"
        strokeWidth="1.8"
      />
      <rect
        x="200"
        y="22"
        width="96"
        height="16"
        rx="5"
        fill={isLightBody ? "#FAF8F4" : "rgba(6,9,19,0.82)"}
        stroke="rgba(59,130,246,0.55)"
        strokeWidth="1"
      />
      <text
        x="248"
        y="33"
        textAnchor="middle"
        fill={isLightBody ? "#1D4ED8" : "#38BDF8"}
        className="font-mono text-[9.5px] font-extrabold"
      >
        SCC1 n78 · 273RB
      </text>
      <path
        d="M340,48 L348,26 L442,26 L450,48 Z"
        fill="rgba(148,163,184,0.08)"
        stroke="#64748B"
        strokeWidth="1.4"
        strokeDasharray="4 3"
      />
      <rect
        x="355"
        y="30"
        width="80"
        height="14"
        rx="4"
        fill={isLightBody ? "#F2EFE8" : "rgba(15,23,42,0.78)"}
        stroke={isLightBody ? "#CBD5E1" : "none"}
      />
      <text
        x="395"
        y="40"
        textAnchor="middle"
        fill={isLightBody ? "#475569" : "#E2E8F0"}
        className="font-mono text-[8.5px] font-bold"
      >
        SCC2 n3 (40M)
      </text>
      <text
        x="90"
        y="59"
        textAnchor="middle"
        fill="#64748B"
        className="font-mono text-[8.5px]"
      >
        3500.0 MHz (ARFCN 630000)
      </text>
      <text
        x="248"
        y="59"
        textAnchor="middle"
        fill="#64748B"
        className="font-mono text-[8.5px]"
      >
        3408.6 MHz (ARFCN 627264)
      </text>
      <text
        x="395"
        y="59"
        textAnchor="middle"
        fill="#64748B"
        className="font-mono text-[8.5px]"
      >
        1842.0 MHz
      </text>
    </svg>
  );
}

export function TacticalPolarRadarSvg() {
  const isLightBody = useConsoleStore((s) => s.theme !== "dark");
  const cx = 96;
  const cy = 94;
  const ticks = Array.from({ length: 24 }, (_, i) => {
    const deg = i * 15;
    const rad = (deg * Math.PI) / 180;
    const rIn = deg % 45 === 0 ? 70 : 73;
    const rOut = 76;
    return (
      <line
        key={deg}
        x1={(cx + rIn * Math.cos(rad)).toFixed(1)}
        y1={(cy + rIn * Math.sin(rad)).toFixed(1)}
        x2={(cx + rOut * Math.cos(rad)).toFixed(1)}
        y2={(cy + rOut * Math.sin(rad)).toFixed(1)}
        stroke="rgba(56,189,248,0.38)"
        strokeWidth="1.2"
      />
    );
  });

  return (
    <svg width="192" height="188" viewBox="0 0 192 188" fill="none" className="block">
      <defs>
        <radialGradient id="radarBg" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#10B981" stopOpacity="0.16" />
          <stop offset="70%" stopColor="#06B6D4" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#06B6D4" stopOpacity="0.0" />
        </radialGradient>
        <linearGradient id="sweepCone" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#10B981" stopOpacity="0.38" />
          <stop offset="100%" stopColor="#06B6D4" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <circle
        cx={cx}
        cy={cy}
        r="76"
        fill="url(#radarBg)"
        stroke="rgba(56,189,248,0.32)"
        strokeWidth="1.4"
      />
      <circle
        cx={cx}
        cy={cy}
        r="54"
        fill="none"
        stroke="rgba(56,189,248,0.22)"
        strokeDasharray="4 3"
      />
      <circle
        cx={cx}
        cy={cy}
        r="32"
        fill="none"
        stroke="rgba(16,185,129,0.32)"
        strokeDasharray="3 3"
      />
      <circle
        cx={cx}
        cy={cy}
        r="12"
        fill="rgba(16,185,129,0.15)"
        stroke="rgba(16,185,129,0.45)"
      />
      {ticks}
      <line x1="16" y1={cy} x2="176" y2={cy} stroke="rgba(148,163,184,0.16)" />
      <line x1={cx} y1="14" x2={cx} y2="174" stroke="rgba(148,163,184,0.16)" />
      <text
        x={cx}
        y="11"
        textAnchor="middle"
        fill="#38BDF8"
        className="font-mono text-[8.5px] font-extrabold"
      >
        0° N
      </text>
      <text
        x="184"
        y="97"
        textAnchor="middle"
        fill="#64748B"
        className="font-mono text-[8px]"
      >
        90°
      </text>
      <text
        x={cx}
        y="185"
        textAnchor="middle"
        fill="#64748B"
        className="font-mono text-[8px]"
      >
        180° S
      </text>
      <text
        x="8"
        y="97"
        textAnchor="middle"
        fill="#64748B"
        className="font-mono text-[8px]"
      >
        270°
      </text>
      <path d={`M${cx},${cy} L152,42 A76,76 0 0,1 172,${cy} Z`} fill="url(#sweepCone)" />
      <line x1={cx} y1={cy} x2="152" y2="42" stroke="#10B981" strokeWidth="1.8" />
      <line
        x1={cx}
        y1={cy}
        x2="118"
        y2="68"
        stroke="#10B981"
        strokeWidth="2"
        strokeDasharray="3 2"
      />
      <circle cx="118" cy="68" r="9" fill="rgba(16,185,129,0.25)" />
      <circle cx="118" cy="68" r="5" fill="#10B981" stroke="#fff" strokeWidth="1.6" />
      <rect
        x="122"
        y="52"
        width="46"
        height="14"
        rx="4"
        fill={isLightBody ? "#FAF8F4" : "rgba(6,9,19,0.85)"}
        stroke="#10B981"
        strokeWidth="1"
      />
      <text
        x="145"
        y="61.5"
        textAnchor="middle"
        fill={isLightBody ? "#0F766E" : "#34D399"}
        className="font-mono text-[8.5px] font-extrabold"
      >
        PCI 666
      </text>
      <circle cx="62" cy="58" r="4.5" fill="#38BDF8" stroke="#fff" strokeWidth="1.2" />
      <text
        x="46"
        y="49"
        textAnchor="middle"
        fill={isLightBody ? "#1D4ED8" : "#38BDF8"}
        className="font-mono text-[8.5px] font-extrabold"
      >
        PCI 412
      </text>
      <circle cx="56" cy="132" r="4" fill="#A78BFA" stroke="#fff" strokeWidth="1.2" />
      <text
        x="48"
        y="146"
        textAnchor="middle"
        fill={isLightBody ? "#6D28D9" : "#C4B5FD"}
        className="font-mono text-[8.5px] font-bold"
      >
        PCI 508
      </text>
      <circle cx="138" cy="128" r="3.5" fill="#F59E0B" />
      <text
        x="142"
        y="141"
        textAnchor="middle"
        fill="#FBBF24"
        className="font-mono text-[8px]"
      >
        PCI 318
      </text>
      <circle cx={cx} cy={cy} r="3.5" fill="#F8FAFC" stroke="#38BDF8" strokeWidth="1.5" />
    </svg>
  );
}

export function MihomoShuntingDiagramSvg() {
  return (
    <svg width="100%" height="58" viewBox="0 0 580 58" fill="none" className="block">
      <rect
        x="4"
        y="11"
        width="122"
        height="36"
        rx="9"
        fill="rgba(59,130,246,0.14)"
        stroke="rgba(59,130,246,0.4)"
      />
      <text
        x="65"
        y="26"
        textAnchor="middle"
        fill="currentColor"
        className="text-[10.5px] font-extrabold"
      >
        Wi-Fi 7 / LAN 终端
      </text>
      <text
        x="65"
        y="39"
        textAnchor="middle"
        fill="#38BDF8"
        className="font-mono text-[9px]"
      >
        GW: 192.168.1.254
      </text>
      <line
        x1="126"
        y1="29"
        x2="168"
        y2="29"
        stroke="#38BDF8"
        strokeWidth="2"
        strokeDasharray="4 3"
      />
      <circle cx="147" cy="29" r="3" fill="#38BDF8" />
      <rect
        x="168"
        y="8"
        width="164"
        height="42"
        rx="10"
        fill="rgba(139,92,246,0.18)"
        stroke="rgba(167,139,250,0.55)"
        strokeWidth="1.5"
      />
      <text
        x="250"
        y="25"
        textAnchor="middle"
        style={{ fill: "var(--accent-purple)" }}
        className="text-[11px] font-extrabold"
      >
        veth-mihomo NetNS
      </text>
      <text
        x="250"
        y="40"
        textAnchor="middle"
        fill="#94A3B8"
        className="font-mono text-[9px]"
      >
        Fake-IP · DoH · Rule Engine
      </text>
      <path
        d="M332 22 C 358 22, 368 14, 396 14"
        stroke="#A78BFA"
        strokeWidth="2"
        strokeDasharray="4 3"
      />
      <path
        d="M332 36 C 358 36, 368 44, 396 44"
        stroke="#10B981"
        strokeWidth="2"
      />
      <rect
        x="396"
        y="3"
        width="180"
        height="23"
        rx="7"
        fill="rgba(139,92,246,0.14)"
        stroke="rgba(139,92,246,0.4)"
      />
      <text
        x="486"
        y="18"
        textAnchor="middle"
        style={{ fill: "var(--accent-purple)" }}
        className="font-mono text-[9.5px] font-bold"
      >
        海外流量 → HK-IPLC / SG-BGP
      </text>
      <rect
        x="396"
        y="32"
        width="180"
        height="23"
        rx="7"
        fill="rgba(16,185,129,0.15)"
        stroke="rgba(16,185,129,0.45)"
      />
      <text
        x="486"
        y="47"
        textAnchor="middle"
        style={{ fill: "var(--accent-emerald)" }}
        className="font-mono text-[9.5px] font-extrabold"
      >
        国内直连 → MT6990 PPE 硬件加速
      </text>
    </svg>
  );
}

export function RichDeviceIconSvg({
  kind,
}: {
  kind: "macbook" | "iphone" | "nas" | "ipad";
}) {
  const uid = React.useId().replace(/:/g, "");
  if (kind === "macbook") {
    return (
      <svg width="48" height="44" viewBox="0 0 48 44" fill="none" className="shrink-0">
        <defs>
          <linearGradient id={`mbBg_${uid}`} x1="0" y1="0" x2="48" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1D4ED8" />
            <stop offset="55%" stopColor="#0284C7" />
            <stop offset="100%" stopColor="#06B6D4" />
          </linearGradient>
          <linearGradient id={`mbScr_${uid}`} x1="10" y1="9" x2="38" y2="27" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="50%" stopColor="#818CF8" />
            <stop offset="100%" stopColor="#F472B6" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="44" height="40" rx="12" fill={`url(#mbBg_${uid})`} />
        <rect x="2.75" y="2.75" width="42.5" height="38.5" rx="11.25" stroke="white" strokeOpacity="0.28" />
        {/* Laptop Lid */}
        <rect x="9" y="8" width="30" height="20" rx="3" fill="#0F172A" stroke="white" strokeWidth="1.4" />
        <rect x="11.2" y="10.2" width="25.6" height="15.6" rx="1.6" fill={`url(#mbScr_${uid})`} />
        <path d="M14 22L19.5 16.5L24.5 19L30.5 13L34.5 15" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        {/* Aluminum Base */}
        <path d="M5.5 29.5H42.5L39.5 34H8.5L5.5 29.5Z" fill="white" fillOpacity="0.95" />
        {/* Wi-Fi 7 Gold Corner Dot */}
        <circle cx="38" cy="9" r="3.2" fill="#FDE047" stroke="#0F172A" strokeWidth="1" />
      </svg>
    );
  }
  if (kind === "iphone") {
    return (
      <svg width="48" height="44" viewBox="0 0 48 44" fill="none" className="shrink-0">
        <defs>
          <linearGradient id={`ipBg_${uid}`} x1="0" y1="0" x2="48" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#6D28D9" />
            <stop offset="55%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#EC4899" />
          </linearGradient>
          <linearGradient id={`ipScr_${uid}`} x1="16" y1="7" x2="32" y2="37" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F472B6" />
            <stop offset="50%" stopColor="#818CF8" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="44" height="40" rx="12" fill={`url(#ipBg_${uid})`} />
        <rect x="2.75" y="2.75" width="42.5" height="38.5" rx="11.25" stroke="white" strokeOpacity="0.28" />
        {/* iPhone Body */}
        <rect x="14.5" y="5.5" width="19" height="33" rx="4.5" fill="#0F172A" stroke="white" strokeWidth="1.4" />
        <rect x="16.5" y="7.5" width="15" height="29" rx="3" fill={`url(#ipScr_${uid})`} />
        {/* Dynamic Island */}
        <rect x="21" y="9" width="6" height="2" rx="1" fill="#0F172A" />
        {/* Wi-Fi Wave on Screen */}
        <path d="M19.5 20.5C22 18.2 26 18.2 28.5 20.5" stroke="white" strokeWidth="1.7" strokeLinecap="round" />
        <path d="M21.5 23C23 21.7 25 21.7 26.5 23" stroke="#FDE047" strokeWidth="1.7" strokeLinecap="round" />
        <circle cx="24" cy="25.5" r="1.4" fill="white" />
      </svg>
    );
  }
  if (kind === "nas") {
    return (
      <svg width="48" height="44" viewBox="0 0 48 44" fill="none" className="shrink-0">
        <defs>
          <linearGradient id={`nasBg_${uid}`} x1="0" y1="0" x2="48" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#047857" />
            <stop offset="55%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#06B6D4" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="44" height="40" rx="12" fill={`url(#nasBg_${uid})`} />
        <rect x="2.75" y="2.75" width="42.5" height="38.5" rx="11.25" stroke="white" strokeOpacity="0.28" />
        {/* NAS Chassis */}
        <rect x="9" y="7.5" width="30" height="29" rx="4" fill="#0F172A" stroke="white" strokeWidth="1.4" />
        {/* 3 Hot-Swap Drive Bays */}
        <rect x="12.5" y="11" width="5.5" height="22" rx="1.5" fill="#1E293B" stroke="#34D399" strokeWidth="1" />
        <rect x="20" y="11" width="5.5" height="22" rx="1.5" fill="#1E293B" stroke="#34D399" strokeWidth="1" />
        <rect x="27.5" y="11" width="5.5" height="22" rx="1.5" fill="#1E293B" stroke="#38BDF8" strokeWidth="1" />
        {/* Status LEDs */}
        <circle cx="15.2" cy="14" r="1.2" fill="#34D399" />
        <circle cx="22.7" cy="14" r="1.2" fill="#34D399" />
        <circle cx="30.2" cy="14" r="1.2" fill="#38BDF8" />
        <circle cx="36" cy="13" r="1.6" fill="#FDE047" />
        <circle cx="36" cy="18" r="1.6" fill="#34D399" />
      </svg>
    );
  }
  return (
    <svg width="48" height="44" viewBox="0 0 48 44" fill="none" className="shrink-0">
      <defs>
        <linearGradient id={`pdBg_${uid}`} x1="0" y1="0" x2="48" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0891B2" />
          <stop offset="50%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#8B5CF6" />
        </linearGradient>
        <linearGradient id={`pdScr_${uid}`} x1="11" y1="9" x2="37" y2="31" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="50%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#FDE047" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="40" rx="12" fill={`url(#pdBg_${uid})`} />
      <rect x="2.75" y="2.75" width="42.5" height="38.5" rx="11.25" stroke="white" strokeOpacity="0.28" />
      <rect x="9.5" y="7.5" width="29" height="24" rx="3.5" fill="#0F172A" stroke="white" strokeWidth="1.4" />
      <rect x="11.8" y="9.8" width="24.4" height="19.4" rx="2" fill={`url(#pdScr_${uid})`} />
      <circle cx="19" cy="19" r="3.5" fill="#0F172A" fillOpacity="0.45" stroke="white" strokeWidth="1.3" />
      <path d="M25 24L33 14" stroke="white" strokeWidth="2" strokeLinecap="round" />
      <path d="M18 35.5H30" stroke="white" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
