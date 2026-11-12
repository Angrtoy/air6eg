"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCheck,
  CornerUpLeft,
  Eye,
  EyeOff,
  Mail,
  MessageSquarePlus,
  PhoneCall,
  Radar,
  Radio,
  RefreshCw,
  Send,
  Trash2,
} from "lucide-react";
import { ColorfulIcon } from "@/components/svg/ColorfulIcons";
import { CellScannerCaView } from "@/components/views/CellScannerCaView";
import { TelephonyCallCenter } from "@/components/views/TelephonyCallCenter";
import { type RouterTelemetry } from "@/hooks/useRouterTelemetry";
import {
  fetchAir6SmsList,
  postAir6Api,
  type Air6SmsMessage,
} from "@/lib/air6Api";
import { useConsoleStore } from "@/store/useConsoleStore";

function maskMiddle(val: string, keepStart = 4, keepEnd = 4): string {
  if (!val) return "--";
  if (val.length <= keepStart + keepEnd) return val;
  return `${val.slice(0, keepStart)} **** **** ${val.slice(-keepEnd)}`;
}

function evalRsrpQuality(rsrp: number) {
  if (!rsrp || rsrp >= 0 || rsrp < -140)
    return { label: "待同步", cls: "bg-slate-100 text-slate-500", bar: "bg-slate-300", pct: 0 };
  if (rsrp >= -80)
    return { label: "极好", cls: "bg-emerald-100 text-emerald-700", bar: "bg-emerald-500", pct: 90 };
  if (rsrp >= -92)
    return { label: "良好", cls: "bg-sky-100 text-sky-700", bar: "bg-sky-500", pct: 74 };
  if (rsrp >= -105)
    return { label: "一般", cls: "bg-amber-100 text-amber-700", bar: "bg-amber-500", pct: 52 };
  return { label: "较弱", cls: "bg-rose-100 text-rose-700", bar: "bg-rose-500", pct: 28 };
}

function evalSinrQuality(sinr: number) {
  if (sinr >= 20)
    return { label: "极佳", cls: "bg-indigo-100 text-indigo-700", bar: "bg-indigo-500", pct: 92 };
  if (sinr >= 12)
    return { label: "优秀", cls: "bg-blue-100 text-blue-700", bar: "bg-blue-500", pct: 76 };
  if (sinr >= 5)
    return { label: "一般", cls: "bg-amber-100 text-amber-700", bar: "bg-amber-500", pct: 50 };
  return { label: "干扰高", cls: "bg-rose-100 text-rose-700", bar: "bg-rose-500", pct: 25 };
}

function evalRsrqQuality(rsrq: number) {
  if (rsrq >= -10)
    return { label: "纯净", cls: "bg-emerald-100 text-emerald-700", bar: "bg-emerald-500", pct: 86 };
  if (rsrq >= -14)
    return { label: "良好", cls: "bg-cyan-100 text-cyan-700", bar: "bg-cyan-500", pct: 68 };
  return { label: "拥塞", cls: "bg-amber-100 text-amber-700", bar: "bg-amber-500", pct: 42 };
}

const SMS_PRESETS = [
  { carrier: "CMCC", label: "移动查流量", phone: "10086", text: "CXLL" },
  { carrier: "CMCC", label: "移动查话费", phone: "10086", text: "CXYE" },
  { carrier: "CU", label: "联通查话费", phone: "10010", text: "102" },
  { carrier: "CU", label: "联通查流量", phone: "10010", text: "2082" },
  { carrier: "CT", label: "电信查流量", phone: "10001", text: "108" },
  { carrier: "CT", label: "电信查话费", phone: "10001", text: "102" },
  { carrier: "CBN", label: "广电查流量", phone: "10099", text: "CXLL" },
  { carrier: "CBN", label: "广电查话费", phone: "10099", text: "YE" },
];

function detectSimCarrierCode(mccmnc: string, opText: string): string {
  const m = mccmnc || "";
  if (/^4600[02478]|^46013|^46020/.test(m) || opText.includes("移动")) return "CMCC";
  if (/^4600[169]|^46010/.test(m) || opText.includes("联通")) return "CU";
  if (/^4600[35]|^46011|^46012/.test(m) || opText.includes("电信")) return "CT";
  if (m === "46015" || opText.includes("广电")) return "CBN";
  return "";
}

function countUtf16Units(str: string): number {
  return str.length;
}

export function RfSmsView({
  telemetry,
  onRefresh,
}: {
  telemetry: RouterTelemetry;
  onRefresh: (forceModem?: boolean) => Promise<unknown>;
}) {
  const { rfSubTab, setRfSubTab, showToast } = useConsoleStore();
  const { modem, system } = telemetry;

  const [revealIds, setRevealIds] = useState(false);
  const [refreshingModem, setRefreshingModem] = useState(false);

  // SMS state
  const [smsList, setSmsList] = useState<Air6SmsMessage[]>([]);
  const [loadingSms, setLoadingSms] = useState(false);
  const [syncingSms, setSyncingSms] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [smsPhone, setSmsPhone] = useState("");
  const [smsText, setSmsText] = useState("");
  const [sendingSms, setSendingSms] = useState(false);

  const loadSms = useCallback(async () => {
    setLoadingSms(true);
    try {
      const items = await fetchAir6SmsList();
      setSmsList(items);
    } catch {
      // ignore transient error
    } finally {
      setLoadingSms(false);
    }
  }, []);

  useEffect(() => {
    if (rfSubTab !== "sms") return;
    loadSms();
    const timer = setInterval(() => {
      fetchAir6SmsList()
        .then((items) => setSmsList(items))
        .catch(() => {});
    }, 6000);
    return () => clearInterval(timer);
  }, [rfSubTab, loadSms]);

  const handleSyncModemSms = async () => {
    setSyncingSms(true);
    try {
      const res = await postAir6Api<{ messages?: Air6SmsMessage[] }>({
        action: "sms_action",
        subAction: "sync",
      });
      if (Array.isArray(res.messages)) {
        setSmsList(res.messages);
      } else {
        await loadSms();
      }
      showToast(res.message || "基带短信已同步");
      onRefresh(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "同步短信失败", "err");
    } finally {
      setSyncingSms(false);
    }
  };

  const handleForceModemRefresh = async () => {
    setRefreshingModem(true);
    try {
      await onRefresh(true);
      showToast("已实时同步 MD800 基带射频与驻网状态");
    } finally {
      setRefreshingModem(false);
    }
  };

  const handleMarkRead = async (id: number) => {
    try {
      await postAir6Api({ action: "sms_action", subAction: "mark_read", id });
      setSmsList((prev) =>
        prev.map((m) => (m.id === id ? { ...m, read: true } : m))
      );
      onRefresh(false);
    } catch {
      // ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await postAir6Api({
        action: "sms_action",
        subAction: "mark_all_read",
      });
      setSmsList((prev) => prev.map((m) => ({ ...m, read: true })));
      showToast(res.message || "已全部标为已读");
      onRefresh(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "操作失败", "err");
    }
  };

  const handleDeleteSms = async (id: number) => {
    try {
      const res = await postAir6Api({
        action: "sms_action",
        subAction: "delete",
        id,
      });
      setSmsList((prev) => prev.filter((m) => m.id !== id));
      showToast(res.message || "短信已删除");
      onRefresh(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "删除失败", "err");
    }
  };

  const handleDeleteAllSms = async () => {
    if (!confirmClearAll) {
      setConfirmClearAll(true);
      setTimeout(() => setConfirmClearAll(false), 4000);
      return;
    }
    setConfirmClearAll(false);
    try {
      const res = await postAir6Api({
        action: "sms_action",
        subAction: "delete_all",
      });
      setSmsList([]);
      showToast(res.message || "全部本地短信记录已清空");
      onRefresh(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "清空短信失败", "err");
    }
  };

  const handleSendSms = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!smsPhone.trim() || !smsText.trim()) {
      showToast("请填写收件人号码与短信内容", "err");
      return;
    }
    setSendingSms(true);
    try {
      const res = await postAir6Api({
        action: "sms_action",
        subAction: "send",
        phone: smsPhone.trim(),
        text: smsText.trim(),
      });
      showToast(res.message || "短信发送成功");
      setSmsText("");
      await loadSms();
      await onRefresh(false);
      // Automatically pull carrier reply 5.5s & 10s after sending
      setTimeout(() => {
        loadSms();
        onRefresh(false);
      }, 5500);
      setTimeout(() => {
        loadSms();
        onRefresh(false);
      }, 10500);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "短信发送失败", "err");
    } finally {
      setSendingSms(false);
    }
  };

  const activeSimCarrier = detectSimCarrierCode(modem.mccmnc, modem.operator);
  const orderedSmsPresets = [...SMS_PRESETS].sort((a, b) => {
    const aMatch = a.carrier === activeSimCarrier ? 0 : 1;
    const bMatch = b.carrier === activeSimCarrier ? 0 : 1;
    return aMatch - bMatch;
  });
  const smsUnitLen = countUtf16Units(smsText);
  const smsSegCount =
    smsUnitLen === 0 ? 1 : smsUnitLen <= 70 ? 1 : Math.ceil(smsUnitLen / 67);

  const rsrpQ = evalRsrpQuality(modem.rsrp);
  const sinrQ = evalSinrQuality(modem.sinr);
  const rsrqQ = evalRsrqQuality(modem.rsrq);

  const effBw = Math.max(20, modem.caTotalBwMhz || modem.bwMhz || 60);
  const estPeakGbps = ((effBw / 100) * 1.45).toFixed(2);

  // Build clean carrier rows: real active carriers + standby CA capability slots
  const standbyRows = [
    {
      roleLabel: "[SCC1 辅载波槽]",
      freqDesc: "同频 / 异频百兆扩容载波 (n41 / n78)",
      arfcnText: "自动测量",
      pciText: "自动寻优",
      mimo: "4x4 MIMO",
      status: "2CC 聚合待命 (基站按需调度)",
    },
    {
      roleLabel: "[SCC2 辅载波槽]",
      freqDesc: "跨频段 FDD/TDD 辅载波 (n3 / n28)",
      arfcnText: "自动测量",
      pciText: "跨频协同",
      mimo: "2x2 / 4x4",
      status: "3CC/4CC 硬件就绪",
    },
  ].slice(0, Math.max(0, 3 - modem.carriers.length));

  return (
    <div className="flex min-w-0 flex-col gap-5">
      {/* =====================================================================
          SUB-NAVIGATION HEADER BAR (5G RF Metrics <-> SMS <-> VoNR Call)
         ===================================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-3.5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setRfSubTab("metrics")}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-extrabold transition sm:px-4 sm:text-[13.5px] ${
              rfSubTab === "metrics"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Radio className="h-4 w-4 text-indigo-600" />
            <span>5G 射频与载波参数</span>
          </button>

          <button
            type="button"
            onClick={() => setRfSubTab("scanner")}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-extrabold transition sm:px-4 sm:text-[13.5px] ${
              rfSubTab === "scanner"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Radar className="h-4 w-4 text-sky-600" />
            <span>基站扫描与聚合寻优</span>
          </button>

          <button
            type="button"
            onClick={() => setRfSubTab("sms")}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-extrabold transition sm:px-4 sm:text-[13.5px] ${
              rfSubTab === "sms"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Mail className="h-4 w-4 text-blue-600" />
            <span>短信收发中心 (SMS)</span>
            {system.unreadSms > 0 && (
              <span className="rounded-full bg-rose-500 px-2 py-0.5 font-mono text-[11px] font-extrabold text-white">
                {system.unreadSms}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setRfSubTab("call")}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-extrabold transition sm:px-4 sm:text-[13.5px] ${
              rfSubTab === "call"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <PhoneCall className="h-4 w-4 text-emerald-600" />
            <span>语音通话 (VoNR)</span>
            {telemetry.telephonySummary?.activeCallCount > 0 ? (
              <span className="animate-pulse rounded-full bg-emerald-600 px-2 py-0.5 font-mono text-[11px] font-extrabold text-white">
                {telemetry.telephonySummary.activeCallCount}
              </span>
            ) : modem.imsReg ? (
              <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 font-mono text-[10.5px] font-extrabold text-emerald-700">
                VoNR
              </span>
            ) : null}
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="hidden font-mono text-[12px] font-semibold text-slate-500 sm:inline">
            {modem.operator} · {modem.regStateText}
          </span>
          {rfSubTab !== "call" && rfSubTab !== "scanner" && (
            <button
              type="button"
              onClick={
                rfSubTab === "sms" ? handleSyncModemSms : handleForceModemRefresh
              }
              disabled={refreshingModem || loadingSms || syncingSms}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-[12.5px] font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  refreshingModem || loadingSms || syncingSms ? "animate-spin" : ""
                }`}
              />
              <span>
                {rfSubTab === "sms" ? "同步基带新短信" : "刷新基带参数"}
              </span>
            </button>
          )}
        </div>
      </div>

      {rfSubTab === "call" ? (
        <TelephonyCallCenter modem={modem} onModemRefresh={onRefresh} />
      ) : rfSubTab === "scanner" ? (
        <CellScannerCaView telemetry={telemetry} onRefresh={onRefresh} />
      ) : rfSubTab === "sms" ? (
        /* ===================================================================
           SUB-VIEW B: FULL CLOSED-SOURCE CPE SMS INBOX & COMPOSE CENTER
           =================================================================== */
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.4fr_1fr]">
          {/* Left: SMS Inbox List */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <ColorfulIcon name="sms-esim" size={34} />
                <div>
                  <h3 className="text-[16.5px] font-extrabold text-slate-900">
                    SIM 卡短信收发记录 ({smsList.length} 条)
                  </h3>
                  <p className="text-[12.5px] font-medium text-slate-500">
                    支持长短信自动重组与四网验证码/通知实时收取 · 点击未读即标为已读
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {system.unreadSms > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-[12px] font-bold text-indigo-700 transition hover:bg-indigo-100/80"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    <span>全部已读</span>
                  </button>
                )}
                {smsList.length > 0 && (
                  <button
                    type="button"
                    onClick={handleDeleteAllSms}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12px] font-bold transition ${
                      confirmClearAll
                        ? "border-rose-300 bg-rose-600 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{confirmClearAll ? "再次点击确认清空" : "清空全部"}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="mt-4 flex max-h-[540px] flex-col gap-3 overflow-y-auto pr-1">
              {smsList.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 py-14 text-center">
                  <Mail className="h-9 w-9 text-slate-300" />
                  <div className="mt-2.5 text-[14px] font-bold text-slate-600">
                    {loadingSms ? "正在读取短信列表..." : "收件箱暂无短信"}
                  </div>
                  <div className="mt-1 text-[12.5px] text-slate-400">
                    可使用右侧快捷指令向当前运营商发送流量或话费查询短信
                  </div>
                </div>
              ) : (
                smsList.map((msg) => {
                  const isSent = msg.type === "sent";
                  const unread = !msg.read && !isSent;
                  return (
                    <div
                      key={msg.id}
                      onClick={() => {
                        if (unread) handleMarkRead(msg.id);
                      }}
                      className={`group rounded-2xl border p-4 transition ${
                        unread
                          ? "cursor-pointer border-indigo-200 bg-indigo-50/45 hover:bg-indigo-50/70"
                          : "border-slate-100 bg-slate-50/75 hover:border-slate-200"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {unread && (
                            <span className="h-2.5 w-2.5 rounded-full bg-indigo-600 shadow-[0_0_6px_rgba(79,70,229,0.6)]" />
                          )}
                          <span className="font-mono text-[14px] font-extrabold text-slate-900">
                            {msg.phone || "未知号码"}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                              isSent
                                ? "bg-emerald-50 text-emerald-700"
                                : unread
                                  ? "bg-indigo-100 text-indigo-700"
                                  : "bg-slate-200/70 text-slate-600"
                            }`}
                          >
                            {isSent ? "已发送" : unread ? "未读新短信" : "已接收"}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[12px] font-medium text-slate-400 tabular-nums">
                            {msg.timeStr}
                          </span>
                          {msg.phone && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSmsPhone(msg.phone);
                                if (unread) handleMarkRead(msg.id);
                              }}
                              className="cursor-pointer rounded-lg p-1 text-slate-400 transition hover:bg-indigo-50 hover:text-indigo-600"
                              title="回复此号码"
                            >
                              <CornerUpLeft className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteSms(msg.id);
                            }}
                            className="cursor-pointer rounded-lg p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                            title="删除此短信"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <p className="mt-2 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed font-medium text-slate-700">
                        {msg.text}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Right: Compose SMS & Carrier Quick Query */}
          <section className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
            <div>
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
                <MessageSquarePlus className="h-5 w-5 text-indigo-600" />
                <div>
                  <h3 className="text-[16.5px] font-extrabold text-slate-900">
                    新建短信与四网快捷查询
                  </h3>
                  <p className="text-[12.5px] font-medium text-slate-500">
                    支持普通短信、长短信自动分段发送及移动/联通/电信/广电指令查询
                  </p>
                </div>
              </div>

              {/* Carrier Quick Presets */}
              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between text-[12px] font-bold text-slate-500">
                  <span>一键带入运营商查询指令</span>
                  {activeSimCarrier && (
                    <span className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-extrabold text-indigo-600">
                      已优先匹配当前 SIM 卡
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {orderedSmsPresets.map((p) => {
                    const isCurrent = p.carrier === activeSimCarrier;
                    return (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                          setSmsPhone(p.phone);
                          setSmsText(p.text);
                        }}
                        className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-left text-[12px] font-bold transition ${
                          isCurrent
                            ? "border-indigo-200 bg-indigo-50/55 text-indigo-950 hover:bg-indigo-100/60"
                            : "border-slate-200/80 bg-slate-50/80 text-slate-700 hover:border-indigo-200 hover:bg-indigo-50/50"
                        }`}
                      >
                        <span className="truncate">{p.label}</span>
                        <span className="ml-1 shrink-0 font-mono text-[11px] text-indigo-600">
                          {p.phone}·{p.text}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Form */}
              <form onSubmit={handleSendSms} className="mt-4 flex flex-col gap-3.5">
                <div>
                  <label className="mb-1 block text-[12.5px] font-bold text-slate-600">
                    收件人号码
                  </label>
                  <input
                    type="text"
                    value={smsPhone}
                    onChange={(e) => setSmsPhone(e.target.value)}
                    placeholder="例如: 10010 / 10086 / 10001 或手机号"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 font-mono text-[14px] font-bold text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-[12.5px] font-bold text-slate-600">
                    <label>短信内容</label>
                    <span className="font-mono text-[11.5px] font-semibold text-slate-400 tabular-nums">
                      {smsUnitLen} / 500 字 ·{" "}
                      {smsSegCount > 1
                        ? `长短信自动拆分为 ${smsSegCount} 段发送`
                        : "1 条标准短信"}
                    </span>
                  </div>
                  <textarea
                    rows={4}
                    maxLength={500}
                    value={smsText}
                    onChange={(e) => setSmsText(e.target.value)}
                    placeholder="输入需要发送的查询代码（如 102 / CXLL）或中英文长短信内容..."
                    className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-[13.5px] font-medium text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={sendingSms}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 py-2.5 text-[13.5px] font-extrabold text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] transition hover:opacity-95 disabled:opacity-60"
                >
                  <Send className="h-4 w-4" />
                  <span>
                    {sendingSms
                      ? "正在通过 5G 基带发送..."
                      : smsSegCount > 1
                        ? `立即发送长短信 (${smsSegCount} 段)`
                        : "立即发送短信"}
                  </span>
                </button>
              </form>
            </div>

            <div className="mt-5 rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-[12px] font-medium text-slate-500">
              当前 SIM 状态:{" "}
              <strong className="text-slate-800">{modem.simStatus}</strong> ·
              IMS 短信通道:{" "}
              <strong
                className={modem.imsReg ? "text-emerald-600" : "text-slate-600"}
              >
                {modem.imsReg ? "5G SMSoIP 已就绪" : "NAS 传统通道"}
              </strong>
            </div>
          </section>
        </div>
      ) : (
        /* ===================================================================
           SUB-VIEW A: 5G SA RF METRICS + COLLISION-FREE CA TABLE + SIM/HW
           =================================================================== */
        <>
          {/* Top 4 RF KPI Cards */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* RSRP */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)]">
              <div className="text-[12.5px] font-bold text-slate-500">
                RSRP (参考信号接收功率)
              </div>
              <div className="mt-2 flex items-center justify-between">
                <div className="font-mono text-[27px] font-black tracking-tight text-slate-900 tabular-nums">
                  {modem.rsrp < 0 ? modem.rsrp : "--"}{" "}
                  <span className="text-[14px] font-bold text-slate-500">
                    dBm
                  </span>
                </div>
                <span
                  className={`rounded-md px-2.5 py-0.5 text-[12px] font-extrabold ${rsrpQ.cls}`}
                >
                  {rsrpQ.label}
                </span>
              </div>
              <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${rsrpQ.bar}`}
                  style={{ width: `${rsrpQ.pct}%` }}
                />
              </div>
            </div>

            {/* SINR */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)]">
              <div className="text-[12.5px] font-bold text-slate-500">
                SINR (信号与干扰加噪声比)
              </div>
              <div className="mt-2 flex items-center justify-between">
                <div className="font-mono text-[27px] font-black tracking-tight text-slate-900 tabular-nums">
                  {modem.sinr.toFixed(1)}{" "}
                  <span className="text-[14px] font-bold text-slate-500">
                    dB
                  </span>
                </div>
                <span
                  className={`rounded-md px-2.5 py-0.5 text-[12px] font-extrabold ${sinrQ.cls}`}
                >
                  {sinrQ.label}
                </span>
              </div>
              <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${sinrQ.bar}`}
                  style={{ width: `${sinrQ.pct}%` }}
                />
              </div>
            </div>

            {/* RSRQ */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)]">
              <div className="text-[12.5px] font-bold text-slate-500">
                RSRQ (参考信号接收质量)
              </div>
              <div className="mt-2 flex items-center justify-between">
                <div className="font-mono text-[27px] font-black tracking-tight text-slate-900 tabular-nums">
                  {modem.rsrq}{" "}
                  <span className="text-[14px] font-bold text-slate-500">
                    dB
                  </span>
                </div>
                <span
                  className={`rounded-md px-2.5 py-0.5 text-[12px] font-extrabold ${rsrqQ.cls}`}
                >
                  {rsrqQ.label}
                </span>
              </div>
              <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${rsrqQ.bar}`}
                  style={{ width: `${rsrqQ.pct}%` }}
                />
              </div>
            </div>

            {/* Aggregated Bandwidth & Theoretical Peak */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)]">
              <div className="text-[12.5px] font-bold text-slate-500">
                当前聚合带宽与空口容量
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <div className="font-mono text-[27px] font-black tracking-tight text-slate-900 tabular-nums">
                  {effBw}{" "}
                  <span className="text-[14px] font-bold text-slate-500">
                    MHz
                  </span>
                </div>
                <span className="font-mono text-[12.5px] font-extrabold text-indigo-600 tabular-nums">
                  ≈ {estPeakGbps} Gbps
                </span>
              </div>
              <div className="mt-3 inline-flex rounded-full bg-indigo-50 px-2.5 py-0.5 font-mono text-[11px] font-bold text-indigo-700 ring-1 ring-indigo-200/60">
                4x4 MIMO · 256QAM · {modem.caCount}CC 激活
              </div>
            </div>
          </section>

          {/* Middle Card: Collision-Free Carrier Aggregation Table */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-[16.5px] font-extrabold text-slate-900">
                  PCC / SCC 多载波聚合实时状态表
                </h3>
                <p className="mt-0.5 font-mono text-[12px] font-medium text-slate-500">
                  实时同步基带主辅载波状态 · 支持下行 2CC / 3CC / 4CC 动态载波聚合
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3.5 py-1 text-[12.5px] font-extrabold text-emerald-700 ring-1 ring-emerald-200/80">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  {modem.caCount >= 2
                    ? `${modem.caCount}CC 载波聚合并发激活 (${modem.caTotalBwMhz} MHz)`
                    : `主载波 ${modem.band} (${modem.bwMhz} MHz) 激活 · 辅载波按需唤醒`}
                </span>
                <button
                  type="button"
                  onClick={() => setRfSubTab("scanner")}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-indigo-600 px-3.5 py-1 text-[12px] font-extrabold text-white shadow-2xs transition hover:bg-indigo-700"
                >
                  <Radar className="h-3.5 w-3.5" />
                  <span>扫描周边小区 / 聚合寻优</span>
                </button>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[820px] border-separate border-spacing-y-2 text-left">
                <thead>
                  <tr className="text-[12px] font-bold text-slate-500">
                    <th className="px-4 py-1.5">载波角色</th>
                    <th className="px-3 py-1.5">频段与频谱带宽</th>
                    <th className="px-3 py-1.5">中心频点 (ARFCN)</th>
                    <th className="px-3 py-1.5">小区 PCI</th>
                    <th className="px-3 py-1.5">空间流 MIMO</th>
                    <th className="px-3 py-1.5">RSRP</th>
                    <th className="px-3 py-1.5">SINR</th>
                    <th className="px-4 py-1.5">链路状态</th>
                  </tr>
                </thead>
                <tbody className="text-[13px]">
                  {modem.carriers.map((c, idx) => (
                    <tr
                      key={`${c.role}-${idx}`}
                      className={
                        idx === 0
                          ? "bg-sky-50/85 font-bold text-slate-900"
                          : "bg-emerald-50/80 font-bold text-slate-900"
                      }
                    >
                      <td className="rounded-l-xl border-y border-l border-sky-200/70 px-4 py-3 whitespace-nowrap">
                        {c.roleLabel}
                      </td>
                      <td className="border-y border-sky-200/70 px-3 py-3 whitespace-nowrap">
                        {c.freqDesc}
                      </td>
                      <td className="border-y border-sky-200/70 px-3 py-3 font-mono whitespace-nowrap tabular-nums">
                        {c.arfcn}
                      </td>
                      <td className="border-y border-sky-200/70 px-3 py-3 font-mono whitespace-nowrap tabular-nums">
                        {c.pci}
                      </td>
                      <td className="border-y border-sky-200/70 px-3 py-3 font-mono whitespace-nowrap">
                        {c.mimo}
                      </td>
                      <td className="border-y border-sky-200/70 px-3 py-3 font-mono whitespace-nowrap text-emerald-700 tabular-nums">
                        {c.rsrp} dBm
                      </td>
                      <td className="border-y border-sky-200/70 px-3 py-3 font-mono whitespace-nowrap text-blue-700 tabular-nums">
                        {Number(c.sinr).toFixed(1)} dB
                      </td>
                      <td className="rounded-r-xl border-y border-r border-sky-200/70 px-4 py-3 whitespace-nowrap text-emerald-700">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-emerald-500" />
                          {c.status}
                        </span>
                      </td>
                    </tr>
                  ))}

                  {standbyRows.map((row) => (
                    <tr
                      key={row.roleLabel}
                      className="bg-slate-50/90 font-semibold text-slate-500"
                    >
                      <td className="rounded-l-xl border-y border-l border-slate-200/70 px-4 py-2.5 whitespace-nowrap">
                        {row.roleLabel}
                      </td>
                      <td className="border-y border-slate-200/70 px-3 py-2.5 whitespace-nowrap">
                        {row.freqDesc}
                      </td>
                      <td className="border-y border-slate-200/70 px-3 py-2.5 font-mono whitespace-nowrap">
                        {row.arfcnText}
                      </td>
                      <td className="border-y border-slate-200/70 px-3 py-2.5 font-mono whitespace-nowrap">
                        {row.pciText}
                      </td>
                      <td className="border-y border-slate-200/70 px-3 py-2.5 font-mono whitespace-nowrap">
                        {row.mimo}
                      </td>
                      <td className="border-y border-slate-200/70 px-3 py-2.5 font-mono whitespace-nowrap">
                        --
                      </td>
                      <td className="border-y border-slate-200/70 px-3 py-2.5 font-mono whitespace-nowrap">
                        --
                      </td>
                      <td className="rounded-r-xl border-y border-r border-slate-200/70 px-4 py-2.5 whitespace-nowrap">
                        ○ {row.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Bottom 2-Column Info Cards */}
          <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Left: SIM, Registration & WAN Identity */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
              <div className="flex items-center justify-between">
                <h3 className="text-[16px] font-extrabold text-slate-900">
                  蜂窝网注册与 SIM 卡详情
                </h3>
                <button
                  type="button"
                  onClick={() => setRevealIds((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[12px] font-bold text-slate-600 hover:bg-slate-100"
                >
                  {revealIds ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      <span>隐藏串号</span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" />
                      <span>显示完整串号</span>
                    </>
                  )}
                </button>
              </div>

              <div className="mt-4 flex flex-col gap-2.5 text-[13.5px]">
                <div className="grid grid-cols-[135px_1fr] items-center gap-2 border-b border-slate-100 pb-2">
                  <span className="font-medium text-slate-500">运营商与网络</span>
                  <span className="font-bold text-slate-900">
                    {modem.operator} ({modem.mccmnc || "--"})
                  </span>
                </div>
                <div className="grid grid-cols-[135px_1fr] items-center gap-2 border-b border-slate-100 pb-2">
                  <span className="font-medium text-slate-500">注册与 IMS</span>
                  <span className="font-bold text-emerald-700">
                    {modem.regStateText} ·{" "}
                    {modem.imsReg ? "VoNR/IMS 已注册" : "纯数据承载"}
                  </span>
                </div>
                <div className="grid grid-cols-[135px_1fr] items-center gap-2 border-b border-slate-100 pb-2">
                  <span className="font-medium text-slate-500">
                    CELL ID / TAC
                  </span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    0x{modem.cellHex} (gNB {modem.gnbId}) · TAC{" "}
                    {modem.tacDec || modem.tacHex}
                  </span>
                </div>
                <div className="grid grid-cols-[135px_1fr] items-center gap-2 border-b border-slate-100 pb-2">
                  <span className="font-medium text-slate-500">设备 IMEI</span>
                  <span className="font-mono font-bold text-slate-800 tabular-nums">
                    {revealIds ? modem.imei || "--" : maskMiddle(modem.imei, 6, 3)}
                  </span>
                </div>
                <div className="grid grid-cols-[135px_1fr] items-center gap-2 border-b border-slate-100 pb-2">
                  <span className="font-medium text-slate-500">SIM 卡 ICCID</span>
                  <span className="font-mono font-bold text-slate-800 tabular-nums">
                    {revealIds
                      ? modem.iccid || "--"
                      : maskMiddle(modem.iccid, 6, 4)}
                  </span>
                </div>
                <div className="grid grid-cols-[135px_1fr] items-start gap-2">
                  <span className="font-medium text-slate-500">
                    WAN IPv4 / IPv6
                  </span>
                  <div className="min-w-0 font-mono text-[12.5px] font-bold break-all text-indigo-700 tabular-nums">
                    <div>{modem.wanIpv4 || "未分配 IPv4"}</div>
                    {modem.wanIpv6 && (
                      <div className="mt-0.5 text-slate-600">{modem.wanIpv6}</div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Bearer & Hardware Runtime Parameters */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
              <h3 className="text-[16px] font-extrabold text-slate-900">
                蜂窝承载与硬件运行参数
              </h3>
              <div className="mt-4 flex flex-col gap-2.5 text-[13.5px]">
                <div className="grid grid-cols-[135px_1fr] items-center gap-2 border-b border-slate-100 pb-2">
                  <span className="font-medium text-slate-500">基带芯片平台</span>
                  <span className="font-mono font-bold text-slate-900">
                    MediaTek T830 (5G Release 16)
                  </span>
                </div>
                <div className="grid grid-cols-[135px_1fr] items-center gap-2 border-b border-slate-100 pb-2">
                  <span className="font-medium text-slate-500">当前网络制式</span>
                  <span className="font-mono font-bold text-slate-900">
                    {modem.ratCur || "5G SA / LTE 自动"}
                  </span>
                </div>
                <div className="grid grid-cols-[135px_1fr] items-center gap-2 border-b border-slate-100 pb-2">
                  <span className="font-medium text-slate-500">数据承载接入点</span>
                  <span className="font-mono font-bold text-emerald-700">
                    APN {modem.apn || "自动"} · {modem.wanIface || "ccmni2"} (MTU{" "}
                    {modem.wanMtu})
                  </span>
                </div>
                <div className="grid grid-cols-[135px_1fr] items-center gap-2 border-b border-slate-100 pb-2">
                  <span className="font-medium text-slate-500">物理小区参数</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    PCI {modem.pci} · ARFCN {modem.arfcn} ({modem.bwMhz} MHz)
                  </span>
                </div>
                <div className="grid grid-cols-[135px_1fr] items-center gap-2 border-b border-slate-100 pb-2">
                  <span className="font-medium text-slate-500">模块实时温度</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    基带 {system.temps.modemC.toFixed(1)}°C / 射频{" "}
                    {system.temps.paC.toFixed(1)}°C / 主控{" "}
                    {system.temps.socC.toFixed(1)}°C
                  </span>
                </div>
                <div className="grid grid-cols-[135px_1fr] items-center gap-2">
                  <span className="font-medium text-slate-500">允许驻网频段</span>
                  <span className="font-mono text-[12.5px] font-bold text-slate-800">
                    {modem.nrBandsLocked.join(" / ") || "全频段自动"}
                  </span>
                </div>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
