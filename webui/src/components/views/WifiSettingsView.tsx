"use client";

import React, { useEffect, useState } from "react";
import { Eye, EyeOff, RotateCcw, Save } from "lucide-react";
import { ColorfulIcon } from "@/components/svg/ColorfulIcons";
import { Switch } from "@/components/ui/Switch";
import { type RouterTelemetry } from "@/hooks/useRouterTelemetry";
import { postAir6Api, type Air6WifiBand } from "@/lib/air6Api";
import { useConsoleStore } from "@/store/useConsoleStore";

type BandKey = "b5g" | "b24g" | "b6g";

interface BandFormState {
  enabled: boolean;
  ssid: string;
  key: string;
  encryption: string;
  channel: string;
  htmode: string;
  txpower: number;
}

const BAND_META: Record<
  BandKey,
  {
    badge: string;
    badgeCls: string;
    title: string;
    desc: string;
    channels: { value: string; label: string }[];
    htmodes: { value: string; label: string }[];
    encryptions: { value: string; label: string }[];
  }
> = {
  b5g: {
    badge: "5GHz 高速主频段 · rai0",
    badgeCls: "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/70",
    title: "5GHz Wi-Fi 7 (MLO 主链路)",
    desc: "主力超千兆无线频段，支持 160MHz 大频宽与 4K-QAM",
    channels: [
      { value: "auto", label: "自动 (Auto)" },
      { value: "36", label: "CH 36 (5180M)" },
      { value: "40", label: "CH 40 (5200M)" },
      { value: "44", label: "CH 44 (5220M)" },
      { value: "48", label: "CH 48 (5240M)" },
      { value: "149", label: "CH 149 (5745M)" },
      { value: "153", label: "CH 153 (5765M)" },
      { value: "157", label: "CH 157 (5785M)" },
      { value: "161", label: "CH 161 (5805M)" },
    ],
    htmodes: [
      { value: "EHT160", label: "EHT160 (2882M)" },
      { value: "EHT80", label: "EHT80 (1441M)" },
      { value: "HE160", label: "HE160 (2402M)" },
      { value: "HE80", label: "HE80 (1201M)" },
    ],
    encryptions: [
      { value: "sae-mixed", label: "WPA2-PSK / WPA3-SAE 混合 (推荐)" },
      { value: "sae", label: "纯 WPA3-SAE (MLO 标准要求)" },
      { value: "psk2", label: "WPA2-PSK (旧设备兼容)" },
    ],
  },
  b24g: {
    badge: "2.4GHz 穿墙频段 · ra0",
    badgeCls: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70",
    title: "2.4GHz 广覆盖智能家居频段",
    desc: "远距离穿墙与全屋 IoT 设备稳定连接",
    channels: [
      { value: "auto", label: "自动 (Auto)" },
      { value: "1", label: "CH 1 (2412M)" },
      { value: "6", label: "CH 6 (2437M)" },
      { value: "11", label: "CH 11 (2462M)" },
      { value: "3", label: "CH 3 (2422M)" },
      { value: "9", label: "CH 9 (2452M)" },
    ],
    htmodes: [
      { value: "EHT40", label: "EHT40 (688M)" },
      { value: "EHT20", label: "EHT20 (344M)" },
      { value: "HE40", label: "HE40 (574M)" },
      { value: "HE20", label: "HE20 (287M)" },
    ],
    encryptions: [
      { value: "sae-mixed", label: "WPA2-PSK / WPA3-SAE 混合" },
      { value: "psk2", label: "WPA2-PSK (智能家居高兼容推荐)" },
      { value: "sae", label: "纯 WPA3-SAE" },
    ],
  },
  b6g: {
    badge: "6GHz 极速频段 · rax0",
    badgeCls: "bg-sky-50 text-sky-700 ring-1 ring-sky-200/70",
    title: "6GHz 零干扰扩展频段",
    desc: "仅供支持 6GHz Wi-Fi 6E / Wi-Fi 7 的终端接入",
    channels: [
      { value: "auto", label: "自动 (Auto)" },
      { value: "37", label: "CH 37 (6135M)" },
      { value: "53", label: "CH 53 (6215M)" },
      { value: "69", label: "CH 69 (6295M)" },
      { value: "85", label: "CH 85 (6375M)" },
    ],
    htmodes: [
      { value: "EHT320", label: "EHT320 (5764M)" },
      { value: "EHT160", label: "EHT160 (2882M)" },
      { value: "EHT80", label: "EHT80 (1441M)" },
    ],
    encryptions: [{ value: "sae", label: "纯 WPA3-SAE (6GHz 强制标准)" }],
  },
};

function toFormBand(b: Air6WifiBand): BandFormState {
  return {
    enabled: b.enabled,
    ssid: b.ssid,
    key: b.key,
    encryption: b.encryption || "sae-mixed",
    channel: b.channel || "auto",
    htmode: b.htmode || "EHT160",
    txpower: b.txpower || 100,
  };
}

export function WifiSettingsView({
  telemetry,
  onRefresh,
}: {
  telemetry: RouterTelemetry;
  onRefresh: (forceModem?: boolean) => Promise<unknown>;
}) {
  const { showToast } = useConsoleStore();
  const [mloEnabled, setMloEnabled] = useState(telemetry.wifi.mloEnabled);
  const [bands, setBands] = useState<Record<BandKey, BandFormState>>({
    b5g: toFormBand(telemetry.wifi.bands.b5g),
    b24g: toFormBand(telemetry.wifi.bands.b24g),
    b6g: toFormBand(telemetry.wifi.bands.b6g),
  });
  const [showPwd, setShowPwd] = useState<Record<BandKey, boolean>>({
    b5g: false,
    b24g: false,
    b6g: false,
  });
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // Sync from live router telemetry whenever user does not have unsaved local edits
  useEffect(() => {
    if (!dirty && telemetry.isLive) {
      setMloEnabled(telemetry.wifi.mloEnabled);
      setBands({
        b5g: toFormBand(telemetry.wifi.bands.b5g),
        b24g: toFormBand(telemetry.wifi.bands.b24g),
        b6g: toFormBand(telemetry.wifi.bands.b6g),
      });
    }
  }, [telemetry.isLive, telemetry.wifi, dirty]);

  const updateBand = <K extends keyof BandFormState>(
    bandKey: BandKey,
    field: K,
    value: BandFormState[K]
  ) => {
    setDirty(true);
    setBands((prev) => {
      const next = {
        ...prev,
        [bandKey]: {
          ...prev[bandKey],
          [field]: value,
        },
      };
      if (field === "enabled" && value === false) {
        const activeCount = (["b5g", "b24g", "b6g"] as BandKey[]).filter(
          (k) => next[k].enabled
        ).length;
        if (activeCount < 2 && mloEnabled) {
          setMloEnabled(false);
        }
      }
      return next;
    });
  };

  const handleReset = () => {
    setMloEnabled(telemetry.wifi.mloEnabled);
    setBands({
      b5g: toFormBand(telemetry.wifi.bands.b5g),
      b24g: toFormBand(telemetry.wifi.bands.b24g),
      b6g: toFormBand(telemetry.wifi.bands.b6g),
    });
    setDirty(false);
    showToast("已还原为当前路由器生效中的无线配置");
  };

  const handleSave = async () => {
    for (const k of ["b5g", "b24g", "b6g"] as BandKey[]) {
      const b = bands[k];
      if (b.enabled) {
        if (!b.ssid.trim()) {
          showToast(`${BAND_META[k].title} 的无线名称不能为空`, "err");
          return;
        }
        if (b.key && b.key.length > 0 && b.key.length < 8) {
          showToast(`${BAND_META[k].title} 的无线密码至少需要 8 位字符`, "err");
          return;
        }
      }
    }

    setSaving(true);
    try {
      const res = await postAir6Api({
        action: "save_wifi",
        mloEnabled,
        bands,
      });
      setDirty(false);
      showToast(res.message || "Wi-Fi 7 配置更新成功");
      window.setTimeout(() => {
        void onRefresh(false).catch(() => {});
      }, 6500);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "保存无线配置失败", "err");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* =====================================================================
          HERO BANNER: MT7990 Wi-Fi 7 Master Control & Save Action Bar
         ===================================================================== */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
            <ColorfulIcon name="wifi7" size={42} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[17.5px] font-extrabold tracking-tight text-slate-900">
                  Wi-Fi 7 三频无线网络配置中心
                </h2>
                {dirty && (
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11.5px] font-bold text-amber-700 ring-1 ring-amber-200">
                    有未保存的修改
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[13px] font-medium text-slate-500">
                BE19000 三频无线引擎 · 芯片温度{" "}
                <span className="font-mono font-bold text-slate-700">
                  {telemetry.system.temps.wifiC.toFixed(1)}°C
                </span>{" "}
                ·{" "}
                <span className="font-semibold text-emerald-600">
                  802.11be 高速无线运行正常
                </span>
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            {/* MLO Switch Pill */}
            <div className="flex items-center gap-3 rounded-xl border border-indigo-200/80 bg-indigo-50/70 px-4 py-2.5">
              <div>
                <div className="text-[13.5px] font-extrabold text-indigo-950">
                  802.11be MLO 多链路聚合
                </div>
                <div className="font-mono text-[11.5px] font-semibold text-indigo-700">
                  apmld1 · PPE 硬件加速协同 · 自动同步主频段密码
                </div>
              </div>
              <Switch
                checked={mloEnabled}
                onCheckedChange={(v) => {
                  if (v) {
                    const activeCount = (
                      ["b5g", "b24g", "b6g"] as BandKey[]
                    ).filter((k) => bands[k].enabled).length;
                    if (activeCount < 2) {
                      showToast(
                        "开启 802.11be MLO 多链路聚合需至少同时启用两个无线频段（如 2.4GHz + 5GHz）",
                        "err"
                      );
                      return;
                    }
                  }
                  setDirty(true);
                  setMloEnabled(v);
                }}
              />
            </div>

            {dirty && (
              <button
                type="button"
                onClick={handleReset}
                disabled={saving}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[13px] font-bold text-slate-700 transition hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>放弃更改</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 text-[13.5px] font-extrabold text-white shadow-[0_4px_14px_rgba(37,99,235,0.28)] transition hover:opacity-95 disabled:opacity-60"
            >
              {saving ? (
                <span>正在下发并重载无线...</span>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  <span>保存并应用无线配置</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* =====================================================================
          3 RADIO BANDS EDITABLE GRID (rai0 5GHz | ra0 2.4GHz | rax0 6GHz)
         ===================================================================== */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {(["b5g", "b24g", "b6g"] as BandKey[]).map((key) => {
          const meta = BAND_META[key];
          const form = bands[key];
          const liveBand = telemetry.wifi.bands[key];
          const pwdVisible = showPwd[key];

          return (
            <div
              key={key}
              className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] transition sm:p-6 ${
                form.enabled
                  ? "border-slate-200/80"
                  : "border-slate-200/60 bg-slate-50/40"
              }`}
            >
              <div>
                {/* Band Card Header */}
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-md px-2.5 py-0.5 font-mono text-[11.5px] font-bold ${meta.badgeCls}`}
                      >
                        {meta.badge}
                      </span>
                      {!form.enabled && (
                        <span className="rounded-md bg-slate-200/80 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                          已关闭
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 text-[16.5px] font-extrabold text-slate-900">
                      {meta.title}
                    </h3>
                    <p className="mt-0.5 text-[12.5px] font-medium text-slate-500">
                      {meta.desc}
                    </p>
                  </div>
                  <Switch
                    checked={form.enabled}
                    variant={key === "b24g" ? "emerald" : "blue"}
                    onCheckedChange={(v) => updateBand(key, "enabled", v)}
                  />
                </div>

                {/* Editable Form Fields */}
                <div
                  className={`mt-4 flex flex-col gap-3.5 border-t border-slate-100 pt-4 transition ${
                    form.enabled ? "opacity-100" : "opacity-55"
                  }`}
                >
                  {/* SSID */}
                  <div>
                    <label className="mb-1 block text-[12.5px] font-bold text-slate-600">
                      无线网络名称 (SSID)
                    </label>
                    <input
                      type="text"
                      value={form.ssid}
                      disabled={!form.enabled}
                      onChange={(e) => updateBand(key, "ssid", e.target.value)}
                      placeholder="输入 Wi-Fi 名称"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2 font-mono text-[13.5px] font-bold text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white disabled:cursor-not-allowed"
                    />
                  </div>

                  {/* Password */}
                  <div>
                    <label className="mb-1 flex items-center justify-between text-[12.5px] font-bold text-slate-600">
                      <span>无线密码 (WPA 密钥)</span>
                      <span className="font-mono text-[11px] font-medium text-slate-400">
                        8~63 位字符
                      </span>
                    </label>
                    <div className="relative">
                      <input
                        type={pwdVisible ? "text" : "password"}
                        value={form.key}
                        disabled={!form.enabled}
                        onChange={(e) => updateBand(key, "key", e.target.value)}
                        placeholder="不少于 8 位字符"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-2 pr-10 pl-3.5 font-mono text-[13.5px] font-bold text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white disabled:cursor-not-allowed"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setShowPwd((s) => ({ ...s, [key]: !s[key] }))
                        }
                        className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-slate-700"
                        title={pwdVisible ? "隐藏密码" : "显示密码"}
                      >
                        {pwdVisible ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Encryption */}
                  <div>
                    <label className="mb-1 block text-[12.5px] font-bold text-slate-600">
                      安全加密认证
                    </label>
                    <select
                      value={form.encryption}
                      disabled={!form.enabled}
                      onChange={(e) =>
                        updateBand(key, "encryption", e.target.value)
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-[13px] font-bold text-slate-800 outline-none transition focus:border-indigo-500 focus:bg-white disabled:cursor-not-allowed"
                    >
                      {meta.encryptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Bandwidth & Channel 2-Col */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="mb-1 block text-[12.5px] font-bold text-slate-600">
                        频宽模式
                      </label>
                      <select
                        value={form.htmode}
                        disabled={!form.enabled}
                        onChange={(e) =>
                          updateBand(key, "htmode", e.target.value)
                        }
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/80 px-2.5 py-2 font-mono text-[12.5px] font-bold text-slate-800 outline-none transition focus:border-indigo-500 focus:bg-white disabled:cursor-not-allowed"
                      >
                        {meta.htmodes.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[12.5px] font-bold text-slate-600">
                        工作信道
                      </label>
                      <select
                        value={form.channel}
                        disabled={!form.enabled}
                        onChange={(e) =>
                          updateBand(key, "channel", e.target.value)
                        }
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/80 px-2.5 py-2 font-mono text-[12.5px] font-bold text-slate-800 outline-none transition focus:border-indigo-500 focus:bg-white disabled:cursor-not-allowed"
                      >
                        {meta.channels.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* TX Power */}
                  <div>
                    <label className="mb-1 block text-[12.5px] font-bold text-slate-600">
                      无线发射功率
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { val: 100, lbl: "100% 穿墙" },
                        { val: 75, lbl: "75% 标准" },
                        { val: 50, lbl: "50% 节能" },
                      ].map((p) => {
                        const active =
                          (form.txpower >= 90 && p.val === 100) ||
                          (form.txpower >= 65 &&
                            form.txpower < 90 &&
                            p.val === 75) ||
                          (form.txpower < 65 && p.val === 50);
                        return (
                          <button
                            key={p.val}
                            type="button"
                            disabled={!form.enabled}
                            onClick={() => updateBand(key, "txpower", p.val)}
                            className={`cursor-pointer rounded-xl border py-1.5 text-[12px] font-bold transition disabled:cursor-not-allowed ${
                              active
                                ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                                : "border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100"
                            }`}
                          >
                            {p.lbl}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Card Bottom Live Radio Status */}
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-[12.5px]">
                <span className="font-medium text-slate-500">
                  在线终端:{" "}
                  <strong className="font-mono text-slate-800">
                    {liveBand.assocCount} 台
                  </strong>
                </span>
                <span className="font-mono font-extrabold text-indigo-600 tabular-nums">
                  峰值 {liveBand.phyMbps} Mbps
                </span>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
