"use client";

import React from "react";

export type ColorfulIconName =
  | "dashboard"
  | "rf-tower"
  | "wifi7"
  | "wifi-5g"
  | "wifi-24g"
  | "mihomo-shield"
  | "topology"
  | "throughput"
  | "spectrum"
  | "devices"
  | "sms-esim"
  | "settings-chip"
  | "cell-lock"
  | "band-matrix"
  | "polar-radar"
  | "at-terminal"
  | "ipv4-globe"
  | "ipv6-shield"
  | "carrier-pcc"
  | "carrier-scc"
  | "drdi-chip"
  | "clock-uptime"
  | "sun-theme"
  | "moon-theme"
  | "mode-sa"
  | "mode-nsa"
  | "mode-auto"
  | "mode-lte"
  | "dl-speed"
  | "ul-speed"
  | "dns-shield"
  | "node-bolt";

/**
 * Unified Multi-Color Gradient & Glassmorphic Vector Icon System
 * Designed with rich multi-stop gradients, layered translucent depth, and crisp specular highlights.
 */
export function ColorfulIcon({
  name,
  size = 28,
  className = "",
}: {
  name: ColorfulIconName;
  size?: number;
  className?: string;
}) {
  const uid = React.useId().replace(/:/g, "");

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 select-none ${className}`}
    >
      <defs>
        {/* Shared Unified Multi-Stop Gradients */}
        <linearGradient id={`bgBlue_${uid}`} x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="55%" stopColor="#0284C7" />
          <stop offset="100%" stopColor="#06B6D4" />
        </linearGradient>
        <linearGradient id={`bgEmerald_${uid}`} x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#059669" />
          <stop offset="55%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#14B8A6" />
        </linearGradient>
        <linearGradient id={`bgPurple_${uid}`} x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6D28D9" />
          <stop offset="55%" stopColor="#8B5CF6" />
          <stop offset="100%" stopColor="#EC4899" />
        </linearGradient>
        <linearGradient id={`bgCyan_${uid}`} x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0891B2" />
          <stop offset="50%" stopColor="#06B6D4" />
          <stop offset="100%" stopColor="#3B82F6" />
        </linearGradient>
        <linearGradient id={`bgAmber_${uid}`} x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#D97706" />
          <stop offset="55%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#EF4444" />
        </linearGradient>
        <linearGradient id={`wifiRainbow_${uid}`} x1="4" y1="6" x2="28" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="50%" stopColor="#818CF8" />
          <stop offset="100%" stopColor="#F472B6" />
        </linearGradient>
        <linearGradient id={`goldBadge_${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
        <linearGradient id={`glassWhite_${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
          <stop offset="100%" stopColor="#BAE6FD" stopOpacity="0.82" />
        </linearGradient>
      </defs>

      {name === "dashboard" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="9" fill={`url(#bgBlue_${uid})`} />
          <rect x="2.75" y="2.75" width="26.5" height="26.5" rx="8.25" stroke="white" strokeOpacity="0.28" strokeWidth="1" />
          <rect x="6.5" y="6.5" width="8.5" height="10" rx="2.5" fill={`url(#glassWhite_${uid})`} />
          <rect x="17" y="6.5" width="8.5" height="5.5" rx="2.2" fill="#34D399" />
          <rect x="17" y="14" width="8.5" height="11.5" rx="2.5" fill="white" fillOpacity="0.88" />
          <rect x="6.5" y="18.5" width="8.5" height="7" rx="2.2" fill="#FBBF24" />
          <path d="M19 22L21 19.5L23.5 20.5" stroke="#2563EB" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}

      {name === "rf-tower" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="9" fill={`url(#bgEmerald_${uid})`} />
          <rect x="2.75" y="2.75" width="26.5" height="26.5" rx="8.25" stroke="white" strokeOpacity="0.28" strokeWidth="1" />
          {/* Outer & Inner Colorful Signal Waves */}
          <path d="M8.5 10.5C6.2 13.2 6.2 17.3 8.5 20" stroke="#A7F3D0" strokeWidth="2" strokeLinecap="round" />
          <path d="M23.5 10.5C25.8 13.2 25.8 17.3 23.5 20" stroke="#A7F3D0" strokeWidth="2" strokeLinecap="round" />
          <path d="M11.3 12.6C10 14.3 10 16.4 11.3 18" stroke="#FDE047" strokeWidth="2" strokeLinecap="round" />
          <path d="M20.7 12.6C22 14.3 22 16.4 20.7 18" stroke="#FDE047" strokeWidth="2" strokeLinecap="round" />
          {/* Tower Mast */}
          <path d="M16 15.5L12.5 25H19.5L16 15.5Z" fill="white" fillOpacity="0.95" />
          <circle cx="16" cy="14" r="2.6" fill={`url(#goldBadge_${uid})`} stroke="white" strokeWidth="1.2" />
        </g>
      )}

      {name === "wifi7" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="9" fill={`url(#bgPurple_${uid})`} />
          <rect x="2.75" y="2.75" width="26.5" height="26.5" rx="8.25" stroke="white" strokeOpacity="0.3" strokeWidth="1" />
          {/* Tri-Band Colorful Wi-Fi 7 Arcs (6GHz Pink/Gold, 5GHz Cyan, 2.4GHz Emerald) */}
          <path d="M6.2 13.2C11.6 8.3 20.4 8.3 25.8 13.2" stroke="#38BDF8" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M9.4 16.8C13.1 13.5 18.9 13.5 22.6 16.8" stroke="#FDE047" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M12.6 20.3C14.5 18.7 17.5 18.7 19.4 20.3" stroke="#34D399" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="16" cy="23.6" r="2.3" fill="white" />
          {/* Glowing "7" Badge in Top-Right Corner */}
          <rect x="19.5" y="4.5" width="8" height="8" rx="2.5" fill={`url(#goldBadge_${uid})`} stroke="white" strokeWidth="0.9" />
          <path d="M22 6.8H25.2L23 10.8" stroke="#0F172A" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}

      {name === "wifi-5g" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="9" fill={`url(#bgBlue_${uid})`} />
          <rect x="2.75" y="2.75" width="26.5" height="26.5" rx="8.25" stroke="white" strokeOpacity="0.28" strokeWidth="1" />
          {/* High-Frequency Dual Wi-Fi Arcs */}
          <path d="M6.8 12.8C11.9 8.2 20.1 8.2 25.2 12.8" stroke="#7DD3FC" strokeWidth="2.3" strokeLinecap="round" />
          <path d="M10.2 16.2C13.4 13.3 18.6 13.3 21.8 16.2" stroke="#34D399" strokeWidth="2.3" strokeLinecap="round" />
          {/* Crisp 5GHz Pill Tag */}
          <rect x="7.5" y="18.5" width="17" height="7.5" rx="3.2" fill="white" fillOpacity="0.95" />
          <text x="16" y="24" textAnchor="middle" fill="#0284C7" fontSize="6.8" fontWeight="900" fontFamily="monospace">
            5GHz
          </text>
        </g>
      )}

      {name === "wifi-24g" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="9" fill={`url(#bgCyan_${uid})`} />
          <rect x="2.75" y="2.75" width="26.5" height="26.5" rx="8.25" stroke="white" strokeOpacity="0.28" strokeWidth="1" />
          {/* Wide Coverage Wave Rings */}
          <path d="M7.2 12.8C12.1 8.4 19.9 8.4 24.8 12.8" stroke="#A7F3D0" strokeWidth="2.3" strokeLinecap="round" />
          <path d="M10.6 16.2C13.6 13.5 18.4 13.5 21.4 16.2" stroke="#FDE047" strokeWidth="2.3" strokeLinecap="round" />
          {/* Crisp 2.4G Pill Tag */}
          <rect x="7.5" y="18.5" width="17" height="7.5" rx="3.2" fill="white" fillOpacity="0.95" />
          <text x="16" y="24" textAnchor="middle" fill="#0D9488" fontSize="6.6" fontWeight="900" fontFamily="monospace">
            2.4G
          </text>
        </g>
      )}

      {name === "mihomo-shield" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="9" fill={`url(#bgPurple_${uid})`} />
          <rect x="2.75" y="2.75" width="26.5" height="26.5" rx="8.25" stroke="white" strokeOpacity="0.28" strokeWidth="1" />
          {/* Faceted Prism Shield */}
          <path
            d="M16 6L24.5 9.6V15.8C24.5 21.1 20.8 25.1 16 26.8C11.2 25.1 7.5 21.1 7.5 15.8V9.6L16 6Z"
            fill="white"
            fillOpacity="0.94"
          />
          <path
            d="M16 7.8L22.8 10.7V15.6C22.8 19.9 19.9 23.2 16 24.7V7.8Z"
            fill="#C084FC"
            fillOpacity="0.35"
          />
          {/* Split Routing Arrows inside Shield */}
          <path d="M12.5 16.5H16.5L19.5 13.5" stroke="#7C3AED" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M16.5 16.5L19.5 19.5" stroke="#10B981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="12.2" cy="16.5" r="1.5" fill="#06B6D4" />
        </g>
      )}

      {name === "topology" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="9" fill={`url(#bgBlue_${uid})`} />
          <rect x="2.75" y="2.75" width="26.5" height="26.5" rx="8.25" stroke="white" strokeOpacity="0.28" strokeWidth="1" />
          <path d="M10 21L16 10L22 21" stroke="#BAE6FD" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M10 21H22" stroke="#BAE6FD" strokeWidth="1.8" strokeDasharray="2 2" />
          <circle cx="16" cy="9.5" r="3.4" fill={`url(#goldBadge_${uid})`} stroke="white" strokeWidth="1.2" />
          <circle cx="9.5" cy="21.5" r="3.2" fill="#34D399" stroke="white" strokeWidth="1.2" />
          <circle cx="22.5" cy="21.5" r="3.2" fill="#F472B6" stroke="white" strokeWidth="1.2" />
        </g>
      )}

      {name === "throughput" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="9" fill={`url(#bgEmerald_${uid})`} />
          <rect x="2.75" y="2.75" width="26.5" height="26.5" rx="8.25" stroke="white" strokeOpacity="0.28" strokeWidth="1" />
          <path d="M6 21.5L11.2 15.5L15.8 18.2L21 10.5L26 13.5" stroke="white" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M6 24.5L12 21L17.5 22.8L26 17.5" stroke="#FDE047" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="21" cy="10.5" r="2.6" fill={`url(#goldBadge_${uid})`} stroke="white" strokeWidth="1.2" />
        </g>
      )}

      {name === "spectrum" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="9" fill={`url(#bgCyan_${uid})`} />
          <rect x="2.75" y="2.75" width="26.5" height="26.5" rx="8.25" stroke="white" strokeOpacity="0.28" strokeWidth="1" />
          <rect x="6.5" y="16" width="3.5" height="9" rx="1.5" fill="#34D399" />
          <rect x="11.5" y="10.5" width="3.5" height="14.5" rx="1.5" fill="#FDE047" />
          <rect x="16.5" y="7.5" width="3.5" height="17.5" rx="1.5" fill="white" />
          <rect x="21.5" y="13" width="3.5" height="12" rx="1.5" fill="#F472B6" />
          <path d="M7.5 12C12 6.5 20 6.5 24.5 10" stroke="#BAE6FD" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="2 2" />
        </g>
      )}

      {name === "devices" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="9" fill={`url(#bgCyan_${uid})`} />
          <rect x="2.75" y="2.75" width="26.5" height="26.5" rx="8.25" stroke="white" strokeOpacity="0.28" strokeWidth="1" />
          {/* Laptop */}
          <rect x="5.5" y="8.5" width="15" height="10.5" rx="2" fill="white" fillOpacity="0.95" />
          <rect x="7" y="10" width="12" height="7.5" rx="1" fill="#0284C7" />
          <path d="M4 20.5H19" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
          {/* Phone Overlay */}
          <rect x="18.5" y="12" width="8" height="13.5" rx="2" fill={`url(#goldBadge_${uid})`} stroke="white" strokeWidth="1.2" />
          <rect x="20" y="14" width="5" height="8.5" rx="0.8" fill="#0F172A" />
        </g>
      )}

      {name === "sms-esim" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="9" fill={`url(#bgBlue_${uid})`} />
          <rect x="2.75" y="2.75" width="26.5" height="26.5" rx="8.25" stroke="white" strokeOpacity="0.28" strokeWidth="1" />
          {/* Gold eSIM Card */}
          <path d="M8 7.5H17.5L22 12V23.5C22 24.3 21.3 25 20.5 25H8C7.2 25 6.5 24.3 6.5 23.5V9C6.5 8.2 7.2 7.5 8 7.5Z" fill={`url(#goldBadge_${uid})`} stroke="white" strokeWidth="1.2" />
          <rect x="9.5" y="13.5" width="9" height="7.5" rx="1.5" fill="#0F172A" fillOpacity="0.82" />
          <path d="M12.5 13.5V21M15.5 13.5V21M9.5 17.2H18.5" stroke="#FDE047" strokeWidth="1" />
          {/* Notification Dot */}
          <circle cx="22.5" cy="9.5" r="3.5" fill="#34D399" stroke="white" strokeWidth="1.2" />
        </g>
      )}

      {name === "settings-chip" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="9" fill={`url(#bgAmber_${uid})`} />
          <rect x="2.75" y="2.75" width="26.5" height="26.5" rx="8.25" stroke="white" strokeOpacity="0.28" strokeWidth="1" />
          <rect x="9" y="9" width="14" height="14" rx="3.5" fill="white" fillOpacity="0.95" />
          <rect x="12.2" y="12.2" width="7.6" height="7.6" rx="1.8" fill="#0F172A" />
          <circle cx="16" cy="16" r="2" fill="#38BDF8" />
          {/* Pins */}
          <path d="M12.5 6V9M16 6V9M19.5 6V9M12.5 23V26M16 23V26M19.5 23V26M6 12.5H9M6 16H9M6 19.5H9M23 12.5H26M23 16H26M23 19.5H26" stroke="white" strokeWidth="1.7" strokeLinecap="round" />
        </g>
      )}

      {name === "cell-lock" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="9" fill={`url(#bgEmerald_${uid})`} />
          <rect x="2.75" y="2.75" width="26.5" height="26.5" rx="8.25" stroke="white" strokeOpacity="0.28" strokeWidth="1" />
          <circle cx="16" cy="16" r="8" stroke="white" strokeWidth="2" strokeDasharray="3 2" />
          <circle cx="16" cy="16" r="3.5" fill={`url(#goldBadge_${uid})`} stroke="white" strokeWidth="1.2" />
          <path d="M16 5.5V9M16 23V26.5M5.5 16H9M23 16H26.5" stroke="white" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}

      {name === "band-matrix" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="9" fill={`url(#bgPurple_${uid})`} />
          <rect x="2.75" y="2.75" width="26.5" height="26.5" rx="8.25" stroke="white" strokeOpacity="0.28" strokeWidth="1" />
          <rect x="6.5" y="6.5" width="5.2" height="5.2" rx="1.5" fill="#34D399" />
          <rect x="13.4" y="6.5" width="5.2" height="5.2" rx="1.5" fill="white" />
          <rect x="20.3" y="6.5" width="5.2" height="5.2" rx="1.5" fill="#38BDF8" />
          <rect x="6.5" y="13.4" width="5.2" height="5.2" rx="1.5" fill={`url(#goldBadge_${uid})`} />
          <rect x="13.4" y="13.4" width="5.2" height="5.2" rx="1.5" fill="#34D399" />
          <rect x="20.3" y="13.4" width="5.2" height="5.2" rx="1.5" fill="white" fillOpacity="0.45" />
          <rect x="6.5" y="20.3" width="5.2" height="5.2" rx="1.5" fill="white" />
          <rect x="13.4" y="20.3" width="5.2" height="5.2" rx="1.5" fill="#38BDF8" />
          <rect x="20.3" y="20.3" width="5.2" height="5.2" rx="1.5" fill="#34D399" />
        </g>
      )}

      {name === "polar-radar" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="9" fill={`url(#bgCyan_${uid})`} />
          <rect x="2.75" y="2.75" width="26.5" height="26.5" rx="8.25" stroke="white" strokeOpacity="0.28" strokeWidth="1" />
          <circle cx="16" cy="16" r="9.5" stroke="white" strokeOpacity="0.85" strokeWidth="1.6" />
          <circle cx="16" cy="16" r="5" stroke="#A7F3D0" strokeWidth="1.3" strokeDasharray="2 2" />
          <path d="M16 16L22.5 9.5" stroke="#FDE047" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="20.5" cy="11.5" r="2.3" fill="#34D399" stroke="white" strokeWidth="1" />
          <circle cx="16" cy="16" r="2" fill="white" />
        </g>
      )}

      {name === "at-terminal" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="9" fill={`url(#bgAmber_${uid})`} />
          <rect x="2.75" y="2.75" width="26.5" height="26.5" rx="8.25" stroke="white" strokeOpacity="0.28" strokeWidth="1" />
          <rect x="5.5" y="7" width="21" height="18" rx="3.5" fill="#0F172A" stroke="white" strokeOpacity="0.4" strokeWidth="1" />
          <path d="M9.5 13L13.5 16L9.5 19" stroke="#34D399" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M15.5 19H21.5" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}

      {name === "ipv4-globe" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="8" fill={`url(#bgBlue_${uid})`} />
          <circle cx="16" cy="16" r="9" stroke="white" strokeWidth="1.7" />
          <ellipse cx="16" cy="16" rx="4.5" ry="9" stroke="#BAE6FD" strokeWidth="1.4" />
          <path d="M7.5 13.5H24.5M7.5 18.5H24.5" stroke="#BAE6FD" strokeWidth="1.3" />
          <circle cx="22.5" cy="9.5" r="2.8" fill="#34D399" stroke="white" strokeWidth="1" />
        </g>
      )}

      {name === "ipv6-shield" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="8" fill={`url(#bgPurple_${uid})`} />
          <path d="M16 6.5L24 11V21L16 25.5L8 21V11L16 6.5Z" fill="white" fillOpacity="0.92" />
          <text x="16" y="18.5" textAnchor="middle" fill="#6D28D9" fontSize="7.8" fontWeight="900" fontFamily="monospace">
            v6
          </text>
        </g>
      )}

      {name === "carrier-pcc" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="8" fill={`url(#bgEmerald_${uid})`} />
          <path d="M6 18C8.5 10 11.5 22 14.5 12C17.5 4 20.5 22 23.5 13L26 16" stroke="white" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="14.5" cy="11.5" r="2.4" fill={`url(#goldBadge_${uid})`} stroke="white" strokeWidth="1" />
        </g>
      )}

      {name === "carrier-scc" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="8" fill={`url(#bgCyan_${uid})`} />
          <path d="M6 17C9 9 12.5 22 16 11C19.5 4 22.5 21 26 13" stroke="white" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="16" cy="11" r="2.4" fill="#38BDF8" stroke="white" strokeWidth="1.2" />
        </g>
      )}

      {name === "drdi-chip" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="8" fill={`url(#bgBlue_${uid})`} />
          <rect x="8.5" y="8.5" width="15" height="15" rx="3" fill="white" fillOpacity="0.95" />
          <text x="16" y="18.5" textAnchor="middle" fill="#0284C7" fontSize="7.5" fontWeight="900" fontFamily="monospace">
            S8
          </text>
          <path d="M12 5.5V8.5M20 5.5V8.5M12 23.5V26.5M20 23.5V26.5M5.5 12H8.5M5.5 20H8.5M23.5 12H26.5M23.5 20H26.5" stroke="#FDE047" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      )}

      {name === "clock-uptime" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="8" fill={`url(#bgEmerald_${uid})`} />
          <circle cx="16" cy="16" r="8.5" fill="white" fillOpacity="0.95" />
          <path d="M16 11.5V16L19.5 18" stroke="#059669" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="16" cy="16" r="1.6" fill="#F59E0B" />
        </g>
      )}

      {name === "sun-theme" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="8" fill={`url(#bgAmber_${uid})`} />
          <circle cx="16" cy="16" r="5.5" fill="#FEF08A" stroke="white" strokeWidth="1.2" />
          <path d="M16 6.5V8.5M16 23.5V25.5M6.5 16H8.5M23.5 16H25.5M9.3 9.3L10.8 10.8M21.2 21.2L22.7 22.7M22.7 9.3L21.2 10.8M10.8 21.2L9.3 22.7" stroke="white" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}

      {name === "moon-theme" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="8" fill={`url(#bgPurple_${uid})`} />
          <path d="M20.5 18.8C16.6 18.8 13.5 15.7 13.5 11.8C13.5 10.1 14.1 8.5 15.1 7.3C11.1 7.9 8 11.3 8 15.5C8 20.1 11.7 23.8 16.3 23.8C19.8 23.8 22.8 21.6 24 18.5C22.9 18.7 21.7 18.8 20.5 18.8Z" fill="#FEF08A" stroke="white" strokeWidth="1.1" />
          <circle cx="22" cy="10" r="1.4" fill="#38BDF8" />
        </g>
      )}

      {name === "mode-sa" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="8" fill={`url(#bgBlue_${uid})`} />
          <text x="16" y="16" textAnchor="middle" fill="white" fontSize="8.5" fontWeight="900" fontFamily="monospace">
            5G
          </text>
          <rect x="7" y="18.5" width="18" height="6.5" rx="2.5" fill={`url(#goldBadge_${uid})`} />
          <text x="16" y="23.3" textAnchor="middle" fill="#0F172A" fontSize="5.8" fontWeight="900" fontFamily="monospace">
            SA 2CC
          </text>
        </g>
      )}

      {name === "mode-nsa" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="8" fill={`url(#bgPurple_${uid})`} />
          <text x="16" y="16" textAnchor="middle" fill="white" fontSize="8" fontWeight="900" fontFamily="monospace">
            NSA
          </text>
          <rect x="7" y="18.5" width="18" height="6.5" rx="2.5" fill="white" fillOpacity="0.9" />
          <text x="16" y="23.3" textAnchor="middle" fill="#6D28D9" fontSize="5.5" fontWeight="900" fontFamily="monospace">
            5G+4G
          </text>
        </g>
      )}

      {name === "mode-auto" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="8" fill={`url(#bgEmerald_${uid})`} />
          <path d="M9 14H23L19.5 10.5M23 18H9L12.5 21.5" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}

      {name === "mode-lte" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="8" fill={`url(#bgCyan_${uid})`} />
          <text x="16" y="19" textAnchor="middle" fill="white" fontSize="8.5" fontWeight="900" fontFamily="monospace">
            LTE
          </text>
        </g>
      )}

      {name === "dl-speed" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="8" fill={`url(#bgBlue_${uid})`} />
          <rect x="2.75" y="2.75" width="26.5" height="26.5" rx="7.25" stroke="white" strokeOpacity="0.28" />
          <path d="M16 7.5V21.5M16 21.5L10.5 16M16 21.5L21.5 16" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M9.5 24.5H22.5" stroke="#FDE047" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}

      {name === "ul-speed" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="8" fill={`url(#bgEmerald_${uid})`} />
          <rect x="2.75" y="2.75" width="26.5" height="26.5" rx="7.25" stroke="white" strokeOpacity="0.28" />
          <path d="M16 22.5V8.5M16 8.5L10.5 14M16 8.5L21.5 14" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M9.5 24.5H22.5" stroke="#FDE047" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}

      {name === "dns-shield" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="9" fill={`url(#bgEmerald_${uid})`} />
          <rect x="2.75" y="2.75" width="26.5" height="26.5" rx="8.25" stroke="white" strokeOpacity="0.28" />
          <circle cx="16" cy="14.5" r="6.5" fill="white" fillOpacity="0.95" />
          <path d="M13.5 14.5L15.3 16.3L18.8 12.8" stroke="#059669" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="7.5" y="19.5" width="17" height="6.5" rx="2.5" fill={`url(#goldBadge_${uid})`} />
          <text x="16" y="24.3" textAnchor="middle" fill="#0F172A" fontSize="5.8" fontWeight="900" fontFamily="monospace">
            DoH
          </text>
        </g>
      )}

      {name === "node-bolt" && (
        <g>
          <rect x="2" y="2" width="28" height="28" rx="8" fill={`url(#bgCyan_${uid})`} />
          <path d="M17.5 6.5L9.5 17H15.5L14.5 25.5L22.5 15H16.5L17.5 6.5Z" fill={`url(#goldBadge_${uid})`} stroke="white" strokeWidth="1" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}

/**
 * Colorful Frequency Band Badge SVG for Band Lock Matrix
 */
export function ColorfulBandBadgeSvg({
  isStar,
  isOn,
}: {
  isStar?: boolean;
  isOn: boolean;
}) {
  const uid = React.useId().replace(/:/g, "");
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" className="shrink-0">
      <defs>
        <linearGradient id={`bStar_${uid}`} x1="0" y1="0" x2="24" y2="24">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#06B6D4" />
        </linearGradient>
        <linearGradient id={`bOn_${uid}`} x1="0" y1="0" x2="24" y2="24">
          <stop offset="0%" stopColor="#059669" />
          <stop offset="100%" stopColor="#14B8A6" />
        </linearGradient>
      </defs>
      <rect
        x="1"
        y="1"
        width="22"
        height="22"
        rx="7"
        fill={isStar ? `url(#bStar_${uid})` : isOn ? `url(#bOn_${uid})` : "rgba(100,116,139,0.2)"}
      />
      <path
        d="M4.5 14.5C6.5 8 9 17 12 10.5C15 5 17 16.5 19.5 9.5"
        stroke={isStar ? "#FDE047" : isOn ? "#FFFFFF" : "#64748B"}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {isStar && <circle cx="19" cy="6" r="2.2" fill="#FDE047" />}
    </svg>
  );
}
