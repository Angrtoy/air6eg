"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CloudDownload,
  Copy,
  Cpu,
  Download,
  FileText,
  FileUp,
  Fingerprint,
  Globe,
  KeyRound,
  Lock,
  Network,
  Plus,
  Power,
  Radio,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  Sparkles,
  Terminal,
  Trash2,
} from "lucide-react";
import { Switch } from "@/components/ui/Switch";
import { type RouterTelemetry } from "@/hooks/useRouterTelemetry";
import {
  calcImeiLuhnDigit,
  fetchAir6OtaStatus,
  postAir6Api,
  uploadAir6OtaPackage,
  type Air6LanPort,
  type Air6OtaStatus,
} from "@/lib/air6Api";
import { useConsoleStore, type AdvSubMenu } from "@/store/useConsoleStore";

function formatPortBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1073741824) return `${(bytes / 1048576).toFixed(2)} MB`;
  return `${(bytes / 1073741824).toFixed(2)} GB`;
}

function Rj45SocketVisual({
  enabled,
  linkUp,
  speedMbps,
  healthLevel,
}: {
  enabled: boolean;
  linkUp: boolean;
  speedMbps: number;
  healthLevel: string;
}) {
  const leftLedColor = !enabled
    ? "#CBD5E1"
    : healthLevel === "fault"
      ? "#F43F5E"
      : linkUp
        ? speedMbps >= 1000
          ? "#10B981"
          : "#F59E0B"
        : "#CBD5E1";
  const rightLedColor = !enabled
    ? "#CBD5E1"
    : linkUp
      ? "#38BDF8"
      : healthLevel === "warn"
        ? "#F59E0B"
        : "#CBD5E1";

  return (
    <svg
      width="56"
      height="48"
      viewBox="0 0 56 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
    >
      <rect
        x="2"
        y="2"
        width="52"
        height="44"
        rx="8"
        fill={enabled ? "#F8FAFC" : "#F1F5F9"}
        stroke={
          healthLevel === "fault"
            ? "#FDA4AF"
            : linkUp
              ? speedMbps >= 1000
                ? "#6EE7B7"
                : "#FCD34D"
              : "#CBD5E1"
        }
        strokeWidth="1.8"
      />
      {/* Left Link/Speed LED */}
      <rect
        x="8"
        y="7"
        width="10"
        height="4.5"
        rx="1.5"
        fill={leftLedColor}
      />
      {/* Right Activity LED */}
      <rect
        x="38"
        y="7"
        width="10"
        height="4.5"
        rx="1.5"
        fill={rightLedColor}
      />
      {/* Shielded RJ45 Cavity */}
      <path
        d="M11 16H45V34H37V39H19V34H11V16Z"
        fill={enabled ? "#1E293B" : "#64748B"}
        stroke="#0F172A"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* 8 Gold Contact Pins */}
      {[15, 18.5, 22, 25.5, 29, 32.5, 36, 39.5].map((px, idx) => (
        <rect
          key={idx}
          x={px}
          y="17.5"
          width="1.8"
          height="7.5"
          rx="0.6"
          fill={enabled ? (linkUp ? "#FBBF24" : "#D97706") : "#94A3B8"}
        />
      ))}
    </svg>
  );
}

const AT_PRESETS = [
  { label: "周边小区扫描", cmd: "AT+ECELL" },
  { label: "载波聚合状态", cmd: "AT+EDMFAPP=6,4" },
  { label: "四天线接收分支", cmd: "AT+EDMFAPP=6,9" },
  { label: "信号质量 CESQ", cmd: "AT+CESQ" },
  { label: "5G 注册与小区", cmd: "AT+C5GREG=2;+C5GREG?;+C5GREG=0" },
  { label: "APN 上下文", cmd: "AT+CGDCONT?" },
  { label: "物理小区锁查询", cmd: "AT+EMMCHLCK?" },
  { label: "基带固件版本", cmd: "AT+CGMR" },
];

export function AdvancedSettingsView({
  telemetry,
  onRefresh,
}: {
  telemetry: RouterTelemetry;
  onRefresh: (forceModem?: boolean) => Promise<unknown>;
}) {
  const {
    advSubMenu,
    setAdvSubMenu,
    atLogs,
    appendAtLog,
    clearAtLogs,
    showToast,
  } = useConsoleStore();
  const { modem, lan, firewall, system } = telemetry;

  // 1) Mobile & APN State
  const [apnInput, setApnInput] = useState(modem.apn || "");
  const [pdpType, setPdpType] = useState(modem.pdpType || "IPV4V6");
  const [apnDirty, setApnDirty] = useState(false);
  const [simPin, setSimPin] = useState("");
  const [disableSimPinLock, setDisableSimPinLock] = useState(true);
  const [imeiInput, setImeiInput] = useState("");
  const [confirmImeiWrite, setConfirmImeiWrite] = useState(false);
  const [busyMobile, setBusyMobile] = useState(false);

  // 3) LAN & DHCP State
  const [lanForm, setLanForm] = useState({
    ipaddr: lan.ipaddr,
    netmask: lan.netmask,
    dhcpIgnore: lan.dhcpIgnore,
    dhcpStart: String(lan.dhcpStart),
    dhcpLimit: String(lan.dhcpLimit),
    dhcpLeasetime: lan.dhcpLeasetime,
    ipv6Ra: lan.ipv6Ra,
    dns1: lan.dns1,
    dns2: lan.dns2,
  });
  const [lanDirty, setLanDirty] = useState(false);
  const [newStatic, setNewStatic] = useState({ name: "", mac: "", ip: "" });
  const [busyLan, setBusyLan] = useState(false);
  const [busyPortKey, setBusyPortKey] = useState<string | null>(null);
  const [confirmDisablePort, setConfirmDisablePort] = useState<number | null>(
    null
  );

  // 4) Firewall & Port Forward State
  const [fwForm, setFwForm] = useState({
    synFlood: firewall.synFlood,
    dropInvalid: firewall.dropInvalid,
    wanPing: firewall.wanPing,
    dmzIp: firewall.dmzIp,
  });
  const [fwDirty, setFwDirty] = useState(false);
  const [newFwd, setNewFwd] = useState({
    name: "",
    proto: "tcp udp",
    srcDport: "",
    destIp: "",
    destPort: "",
  });
  const [busyFw, setBusyFw] = useState(false);

  // 5) AT Terminal State
  const [atInput, setAtInput] = useState("AT+EDMFAPP=6,4");
  const [runningAt, setRunningAt] = useState(false);

  // 6) System Maintenance & OTA State
  const [oldPwd, setOldPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [confirmReboot, setConfirmReboot] = useState(false);
  const [confirmResetDefaults, setConfirmResetDefaults] = useState(false);
  const [pendingSlot, setPendingSlot] = useState<null | "a" | "b">(null);
  const [slotAuthInput, setSlotAuthInput] = useState("");
  const [showEngAuth, setShowEngAuth] = useState(false);
  const [engAuthInput, setEngAuthInput] = useState("");
  const [busySys, setBusySys] = useState(false);
  const [busySysSub, setBusySysSub] = useState<string | null>(null);
  const [diagExport, setDiagExport] = useState<{
    filename: string;
    size: number;
    content: string;
    exportedAt: string;
    summary: {
      lan: string;
      sim: string;
      wan: string;
      ceer: string;
      bootSnapshots: number;
    };
  } | null>(null);

  const [otaStatus, setOtaStatus] = useState<Air6OtaStatus | null>(null);
  const [busyOta, setBusyOta] = useState<
    null | "check" | "upgrade" | "upload"
  >(null);
  const otaFileRef = useRef<HTMLInputElement | null>(null);

  const loadOtaStatus = useCallback(async () => {
    try {
      const st = await fetchAir6OtaStatus();
      setOtaStatus(st);
    } catch {
      // Non-fatal in mock/offline preview
    }
  }, []);

  useEffect(() => {
    void loadOtaStatus();
  }, [loadOtaStatus]);

  useEffect(() => {
    if (advSubMenu === "system") {
      void loadOtaStatus();
    }
  }, [advSubMenu, loadOtaStatus]);

  // Keep clean fields synced with live telemetry
  useEffect(() => {
    if (!apnDirty && modem.apn) {
      setApnInput(modem.apn);
      setPdpType(modem.pdpType || "IPV4V6");
    }
  }, [modem.apn, modem.pdpType, apnDirty]);

  useEffect(() => {
    if (!lanDirty && telemetry.isLive) {
      setLanForm({
        ipaddr: lan.ipaddr,
        netmask: lan.netmask,
        dhcpIgnore: lan.dhcpIgnore,
        dhcpStart: String(lan.dhcpStart),
        dhcpLimit: String(lan.dhcpLimit),
        dhcpLeasetime: lan.dhcpLeasetime,
        ipv6Ra: lan.ipv6Ra,
        dns1: lan.dns1,
        dns2: lan.dns2,
      });
    }
  }, [telemetry.isLive, lan, lanDirty]);

  useEffect(() => {
    if (!fwDirty && telemetry.isLive) {
      setFwForm({
        synFlood: firewall.synFlood,
        dropInvalid: firewall.dropInvalid,
        wanPing: firewall.wanPing,
        dmzIp: firewall.dmzIp,
      });
    }
  }, [telemetry.isLive, firewall, fwDirty]);

  const sideItems: {
    id: AdvSubMenu;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: "mobile", label: "移动网络与 APN", icon: Globe },
    { id: "lan", label: "LAN 口与局域网", icon: Network },
    { id: "firewall", label: "防火墙与端口转发", icon: Shield },
    { id: "at", label: "AT 实时调试终端", icon: Terminal },
    { id: "system", label: "系统维护与双槽位", icon: Cpu },
  ];

  // Action Handlers
  const execMobile = async (payload: Record<string, unknown>) => {
    setBusyMobile(true);
    try {
      const res = await postAir6Api({ action: "set_mobile", ...payload });
      showToast(res.message || "移动网络设置已更新");
      setApnDirty(false);
      await onRefresh(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "设置失败", "err");
    } finally {
      setBusyMobile(false);
    }
  };

  const handleSaveLan = async () => {
    setBusyLan(true);
    try {
      const res = await postAir6Api({
        action: "save_lan",
        subAction: "save_base",
        ...lanForm,
        dhcpStart: Number(lanForm.dhcpStart),
        dhcpLimit: Number(lanForm.dhcpLimit),
      });
      setLanDirty(false);
      showToast(res.message || "局域网与 DHCP 配置已生效");
      await onRefresh(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "保存失败", "err");
    } finally {
      setBusyLan(false);
    }
  };

  const handleAddStaticLease = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyLan(true);
    try {
      const res = await postAir6Api({
        action: "save_lan",
        subAction: "add_static",
        ...newStatic,
      });
      setNewStatic({ name: "", mac: "", ip: "" });
      showToast(res.message || "静态绑定已添加");
      await onRefresh(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "添加失败", "err");
    } finally {
      setBusyLan(false);
    }
  };

  const handleDelStaticLease = async (id: string) => {
    try {
      const res = await postAir6Api({
        action: "save_lan",
        subAction: "del_static",
        id,
      });
      showToast(res.message || "已删除静态绑定");
      await onRefresh(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "删除失败", "err");
    }
  };

  const handleUpdateLanPort = async (
    port: Air6LanPort,
    patch: Partial<{
      enabled: boolean;
      cfgSpeed: string;
      flowCtrl: boolean;
      eee: boolean;
    }>
  ) => {
    const key = `p${port.id}-cfg`;
    setBusyPortKey(key);
    try {
      const res = await postAir6Api({
        action: "save_lan",
        subAction: "set_port",
        portId: port.id,
        enabled: patch.enabled ?? port.enabled,
        cfgSpeed: patch.cfgSpeed ?? port.cfgSpeed,
        flowCtrl: patch.flowCtrl ?? port.flowCtrl,
        eee: patch.eee ?? port.eee,
      });
      setConfirmDisablePort(null);
      showToast(res.message || `${port.name} 配置已生效`);
      await onRefresh(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "网口设置失败", "err");
    } finally {
      setBusyPortKey(null);
    }
  };

  const handleRenegotiatePort = async (portId: number) => {
    const key = `p${portId}-reneg`;
    setBusyPortKey(key);
    try {
      const res = await postAir6Api({
        action: "save_lan",
        subAction: "renegotiate_port",
        portId,
      });
      showToast(res.message || `LAN ${portId} 已重新发起物理层握手`);
      await onRefresh(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "重新握手失败", "err");
    } finally {
      setBusyPortKey(null);
    }
  };

  const handleResetPortStats = async (portId: number) => {
    const key = `p${portId}-rst`;
    setBusyPortKey(key);
    try {
      const res = await postAir6Api({
        action: "save_lan",
        subAction: "reset_port_stats",
        portId,
      });
      showToast(res.message || "流量与错包计数已清零");
      await onRefresh(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "清零失败", "err");
    } finally {
      setBusyPortKey(null);
    }
  };

  const handleRecalibrateSwitch = async () => {
    setBusyPortKey("recal");
    try {
      const res = await postAir6Api({
        action: "save_lan",
        subAction: "recalibrate_switch",
      });
      showToast(res.message || "交换芯片已重新校准");
      await onRefresh(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "校准失败", "err");
    } finally {
      setBusyPortKey(null);
    }
  };

  const handleToggleLanLed = async (ledEnabled: boolean) => {
    setBusyPortKey("led");
    try {
      const res = await postAir6Api({
        action: "save_lan",
        subAction: "set_lan_led",
        ledEnabled,
      });
      showToast(res.message || "网口指示灯状态已更新");
      await onRefresh(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "指示灯设置失败", "err");
    } finally {
      setBusyPortKey(null);
    }
  };

  const handleSaveFirewall = async () => {
    setBusyFw(true);
    try {
      const res = await postAir6Api({
        action: "save_firewall",
        subAction: "save_base",
        ...fwForm,
      });
      setFwDirty(false);
      showToast(res.message || "防火墙安全策略已生效");
      await onRefresh(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "保存失败", "err");
    } finally {
      setBusyFw(false);
    }
  };

  const handleAddPortForward = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyFw(true);
    try {
      const res = await postAir6Api({
        action: "save_firewall",
        subAction: "add_forward",
        ...newFwd,
      });
      setNewFwd({
        name: "",
        proto: "tcp udp",
        srcDport: "",
        destIp: "",
        destPort: "",
      });
      showToast(res.message || "端口转发规则已添加");
      await onRefresh(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "添加转发失败", "err");
    } finally {
      setBusyFw(false);
    }
  };

  const handleDelPortForward = async (id: string) => {
    try {
      const res = await postAir6Api({
        action: "save_firewall",
        subAction: "del_forward",
        id,
      });
      showToast(res.message || "端口转发规则已移除");
      await onRefresh(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "删除失败", "err");
    }
  };

  const handleSendAt = async (cmdOverride?: string) => {
    const cmd = (cmdOverride ?? atInput).trim();
    if (!cmd) return;
    setRunningAt(true);
    try {
      const res = await postAir6Api<{
        cmd: string;
        output: string[];
        timestamp: string;
      }>({
        action: "run_at",
        cmd,
      });
      appendAtLog({
        cmd: res.cmd || cmd,
        output: Array.isArray(res.output) ? res.output : ["OK"],
        timestamp: res.timestamp || new Date().toTimeString().slice(0, 8),
      });
    } catch (err) {
      appendAtLog({
        cmd,
        output: [
          `ERROR: ${err instanceof Error ? err.message : "AT 执行失败"}`,
        ],
        timestamp: new Date().toTimeString().slice(0, 8),
      });
      showToast(err instanceof Error ? err.message : "AT 指令被拦截", "err");
    } finally {
      setRunningAt(false);
    }
  };

  const execSystemAction = async (payload: Record<string, unknown>) => {
    const subAct = String(payload.subAction || "");
    setBusySys(true);
    setBusySysSub(subAct);
    try {
      const res = await postAir6Api({ action: "system_action", ...payload });
      showToast(res.message || "系统维护操作执行成功");
      if (subAct !== "reboot_router" && subAct !== "reset_defaults") {
        await onRefresh(true);
      }
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : "操作失败", "err");
      return false;
    } finally {
      setBusySys(false);
      setBusySysSub(null);
    }
  };

  const triggerTextFileDownload = (filename: string, content: string) => {
    const blob = new Blob([content], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const copyTextCompat = async (text: string): Promise<boolean> => {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fallback for non-HTTPS http://192.168.1.100 context
      }
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "true");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  };

  const handleExportDiag = async () => {
    setBusySys(true);
    setBusySysSub("export_diag");
    try {
      const res = await postAir6Api<{
        filename: string;
        size: number;
        content: string;
        exportedAt: string;
        summary: {
          lan: string;
          sim: string;
          wan: string;
          ceer: string;
          bootSnapshots: number;
        };
        message?: string;
      }>({
        action: "system_action",
        subAction: "export_diag",
      });
      if (res.content && res.filename) {
        setDiagExport({
          filename: res.filename,
          size: res.size || res.content.length,
          content: res.content,
          exportedAt: res.exportedAt || "",
          summary: res.summary || {
            lan: "--",
            sim: "--",
            wan: "--",
            ceer: "--",
            bootSnapshots: 0,
          },
        });
        triggerTextFileDownload(res.filename, res.content);
        showToast(res.message || "加密诊断包已生成并开始下载");
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "生成诊断包失败",
        "err"
      );
    } finally {
      setBusySys(false);
      setBusySysSub(null);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (system.hasAdminPassword && !oldPwd) {
      showToast("请输入当前管理员密码以验证身份", "err");
      return;
    }
    if (newPwd.length < 4) {
      showToast("新密码长度至少为 4 位", "err");
      return;
    }
    if (newPwd !== confirmPwd) {
      showToast("两次输入的管理员密码不一致", "err");
      return;
    }
    const ok = await execSystemAction({
      subAction: "set_password",
      oldPassword: oldPwd,
      password: newPwd,
    });
    if (ok) {
      setOldPwd("");
      setNewPwd("");
      setConfirmPwd("");
    }
  };

  const handleClearPassword = async () => {
    if (!oldPwd) {
      showToast("请先在上方填写当前管理员密码，再点击关闭密码保护", "err");
      return;
    }
    const ok = await execSystemAction({
      subAction: "clear_password",
      oldPassword: oldPwd,
    });
    if (ok) {
      setOldPwd("");
      setNewPwd("");
      setConfirmPwd("");
    }
  };

  const cleanImeiDigits = imeiInput.replace(/[\s-]/g, "");
  const imeiDigitsValid = /^\d+$/.test(cleanImeiDigits);
  const imeiD14 =
    imeiDigitsValid && cleanImeiDigits.length >= 14
      ? cleanImeiDigits.slice(0, 14)
      : "";
  const imeiExpectedD15 = imeiD14 ? calcImeiLuhnDigit(imeiD14) : "";
  const imeiFullPreview = imeiD14 ? `${imeiD14}${imeiExpectedD15}` : "";
  const imeiLuhnMismatch =
    imeiDigitsValid &&
    cleanImeiDigits.length === 15 &&
    cleanImeiDigits[14] !== imeiExpectedD15;

  const formatBytes = (bytes?: number) => {
    const n = Number(bytes) || 0;
    if (n <= 0) return "—";
    if (n >= 1048576) return `${(n / 1048576).toFixed(2)} MB`;
    return `${(n / 1024).toFixed(1)} KB`;
  };

  const handleConfirmSlotSwitch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingSlot) return;
    if (!slotAuthInput.trim()) {
      showToast("请输入槽位切换授权密码", "err");
      return;
    }
    setBusySys(true);
    setBusySysSub("switch_slot");
    try {
      const res = await postAir6Api({
        action: "system_action",
        subAction: "switch_slot",
        slot: pendingSlot,
        slotAuthCode: slotAuthInput.trim(),
      });
      showToast(res.message || "启动槽位已切换");
      setPendingSlot(null);
      setSlotAuthInput("");
      await onRefresh(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "授权校验失败", "err");
    } finally {
      setBusySys(false);
      setBusySysSub(null);
    }
  };

  const handleEngMaintUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!engAuthInput.trim()) {
      showToast("请输入工程维护授权密码", "err");
      return;
    }
    setBusySys(true);
    setBusySysSub("eng_maint");
    try {
      const res = await postAir6Api({
        action: "system_action",
        subAction: "eng_maint",
        mode: "unlock",
        slotAuthCode: engAuthInput.trim(),
      });
      showToast(res.message || "工程维护通道已临时开启");
      setShowEngAuth(false);
      setEngAuthInput("");
      await onRefresh(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "授权校验失败", "err");
    } finally {
      setBusySys(false);
      setBusySysSub(null);
    }
  };

  const handleEngMaintLock = async () => {
    setBusySys(true);
    setBusySysSub("eng_maint");
    try {
      const res = await postAir6Api({
        action: "system_action",
        subAction: "eng_maint",
        mode: "lock",
      });
      showToast(res.message || "工程维护通道已封闭");
      setShowEngAuth(false);
      setEngAuthInput("");
      await onRefresh(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "封闭操作失败", "err");
    } finally {
      setBusySys(false);
      setBusySysSub(null);
    }
  };

  const handleOtaCheck = async () => {
    setBusyOta("check");
    try {
      const res = await postAir6Api<Air6OtaStatus>({
        action: "ota_action",
        subAction: "check",
      });
      setOtaStatus(res);
      if (res.lastCheck?.hasUpdate) {
        showToast(
          `发现新版本 v${res.lastCheck.latestVersion}，可一键在线升级`
        );
      } else {
        showToast(res.lastCheck?.notice || "当前已是最新版本");
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "检测更新失败", "err");
    } finally {
      setBusyOta(null);
    }
  };

  const handleOtaOnlineUpgrade = async () => {
    setBusyOta("upgrade");
    try {
      const res = await postAir6Api<Air6OtaStatus>({
        action: "ota_action",
        subAction: "upgrade",
      });
      setOtaStatus(res);
      showToast(res.message || "系统更新完成，正在刷新控制台...");
      await onRefresh(true);
      window.setTimeout(() => {
        window.location.reload();
      }, 1200);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "在线升级失败", "err");
    } finally {
      setBusyOta(null);
    }
  };

  const handleOtaFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusyOta("upload");
    try {
      const res = await uploadAir6OtaPackage(file);
      setOtaStatus(res);
      showToast(res.message || "本地升级包安装完成，正在刷新控制台...");
      await onRefresh(true);
      window.setTimeout(() => {
        window.location.reload();
      }, 1200);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "升级包校验或安装未通过",
        "err"
      );
    } finally {
      setBusyOta(null);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[248px_1fr]">
      {/* =====================================================================
          LEFT CATEGORY SIDEBAR
         ===================================================================== */}
      <aside className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)]">
        <div>
          <div className="px-3 py-1.5 text-[11.5px] font-extrabold tracking-wider text-slate-400 uppercase">
            系统与射频高级控制台
          </div>
          <div className="mt-1 flex flex-col gap-1">
            {sideItems.map((item) => {
              const Icon = item.icon;
              const active = advSubMenu === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setAdvSubMenu(item.id)}
                  className={
                    active
                      ? "flex w-full cursor-pointer items-center gap-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-3.5 py-2.5 text-left text-[13.5px] font-extrabold text-white shadow-[0_4px_12px_rgba(37,99,235,0.24)] transition"
                      : "flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-[13.5px] font-bold text-slate-600 transition hover:bg-slate-100/85 hover:text-slate-900"
                  }
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? "text-white" : "text-slate-400"
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* System Status Summary Badge */}
        <div className="rounded-xl border border-indigo-100 bg-gradient-to-b from-indigo-50/70 to-slate-50/90 p-3.5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[12.5px] font-extrabold whitespace-nowrap text-slate-900">
              AirOS Pro {otaStatus?.current.version || "2.4"}
            </span>
            {otaStatus?.lastCheck?.hasUpdate ? (
              <button
                type="button"
                onClick={() => setAdvSubMenu("system")}
                className="shrink-0 cursor-pointer rounded-md bg-indigo-600 px-2 py-0.5 font-mono text-[10.5px] font-extrabold whitespace-nowrap text-white shadow-2xs"
              >
                有新版本 v{otaStatus.lastCheck.latestVersion}
              </button>
            ) : (
              <span className="shrink-0 rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-[10.5px] font-extrabold whitespace-nowrap text-emerald-700">
                运行正常
              </span>
            )}
          </div>
          <p className="mt-1.5 text-[11.5px] leading-relaxed font-medium text-slate-500">
            系统网络与蜂窝服务运行稳定，各项配置变更均实时写入并同步生效。
          </p>
        </div>
      </aside>

      {/* =====================================================================
          RIGHT DYNAMIC CONFIGURATION WORKSPACE
         ===================================================================== */}
      <div className="min-w-0">
        {/* -----------------------------------------------------------------
            PANEL 1: MOBILE NETWORK, RAT, IMS & APN SETTINGS
           ----------------------------------------------------------------- */}
        {advSubMenu === "mobile" && (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* Left Card: Radio, IMS & RAT Mode */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
              <div>
                <h3 className="text-[16.5px] font-extrabold text-slate-900">
                  蜂窝射频与网络制式 (RAT)
                </h3>
                <p className="mt-0.5 text-[12.5px] font-medium text-slate-500">
                  当前状态: {modem.operator} · 制式代码 {modem.ratCode} ({modem.ratCur})
                </p>

                <div className="mt-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/80 px-4 py-3">
                    <div>
                      <div className="text-[14px] font-bold text-slate-900">
                        蜂窝调制解调器射频总开关
                      </div>
                      <div className="text-[12px] text-slate-500">
                        关闭后等同于飞行模式 (CFUN=0)
                      </div>
                    </div>
                    <Switch
                      checked={modem.radioOn}
                      onCheckedChange={(v) =>
                        execMobile({ subAction: "radio", radioOn: v })
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/80 px-4 py-3">
                    <div>
                      <div className="text-[14px] font-bold text-slate-900">
                        IMS (VoNR / VoLTE) 增强承载
                      </div>
                      <div className="text-[12px] text-slate-500">
                        支持 5G 高清短信与 IMS 专用切片注册
                      </div>
                    </div>
                    <Switch
                      checked={modem.imsOn}
                      variant="emerald"
                      onCheckedChange={(v) =>
                        execMobile({ subAction: "ims", imsOn: v })
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/80 px-4 py-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[14px] font-bold text-slate-900">
                          数据漫游 (Data Roaming)
                        </span>
                        {modem.roaming && (
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10.5px] font-extrabold ${
                              modem.dataRoaming
                                ? "bg-emerald-500/15 text-emerald-700"
                                : "bg-amber-500/15 text-amber-700"
                            }`}
                          >
                            {modem.dataRoaming ? "当前漫游在线" : "漫游流量已阻断"}
                          </span>
                        )}
                      </div>
                      <div className="text-[12px] text-slate-500">
                        广电跨网共享及港澳台/国际卡需开启；关闭后漫游时自动断开数据
                      </div>
                    </div>
                    <Switch
                      checked={modem.dataRoaming}
                      variant="emerald"
                      onCheckedChange={(v) =>
                        execMobile({ subAction: "roaming", dataRoaming: v })
                      }
                    />
                  </div>
                </div>

                <div className="mt-5">
                  <div className="mb-2 text-[12.5px] font-bold text-slate-600">
                    切换驻网优先级策略
                  </div>
                  <div className="flex flex-col gap-2">
                    {[
                      {
                        code: 21,
                        title: "5G SA/NSA + 4G 全自动优选 (推荐)",
                        sub: "默认黄金模式，冷启动秒连 5G SA 且无信号时平滑回落",
                      },
                      {
                        code: 16,
                        title: "纯 5G NR 独立组网锁定 (Only 5G SA)",
                        sub: "强制只驻留 5G SA 基站，禁止回落 4G LTE",
                      },
                      {
                        code: 19,
                        title: "4G LTE + 5G 双模协同",
                        sub: "禁用 3G WCDMA，仅在 4G/5G 频谱间切换",
                      },
                      {
                        code: 3,
                        title: "仅 4G LTE 模式",
                        sub: "临时关闭 5G NR 模块以降低待机功耗",
                      },
                    ].map((opt) => {
                      const active = modem.ratCode === opt.code;
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          disabled={busyMobile}
                          onClick={() =>
                            execMobile({ subAction: "rat", ratCode: opt.code })
                          }
                          className={`flex cursor-pointer items-center justify-between rounded-xl border px-4 py-2.5 text-left transition ${
                            active
                              ? "border-indigo-300 bg-indigo-50/75"
                              : "border-slate-100 bg-slate-50/60 hover:border-slate-200"
                          }`}
                        >
                          <div>
                            <div className="text-[13.5px] font-extrabold text-slate-900">
                              {opt.title}
                            </div>
                            <div className="text-[11.5px] font-medium text-slate-500">
                              {opt.sub}
                            </div>
                          </div>
                          <span
                            className={`h-4 w-4 shrink-0 rounded-full border-2 ${
                              active
                                ? "border-indigo-600 bg-indigo-600"
                                : "border-slate-300 bg-white"
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Card: APN & SIM PIN */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
              <div>
                <h3 className="text-[16.5px] font-extrabold text-slate-900">
                  APN 专网接入点与双栈协议
                </h3>
                <p className="mt-0.5 text-[12.5px] font-medium text-slate-500">
                  同步写入路由 WAN 承载与 5G 基带初始附着 APN (IA-APN)
                </p>

                <div className="mt-4">
                  <div className="mb-1.5 text-[12px] font-bold text-slate-500">
                    全网自动匹配与常用运营商快捷填入
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { lbl: "全网自动匹配", val: "auto" },
                      { lbl: "中国移动", val: "cmnet" },
                      { lbl: "中国联通", val: "3gnet" },
                      { lbl: "中国电信", val: "ctnet" },
                      { lbl: "中国广电", val: "cbnet" },
                      { lbl: "SoftBank", val: "plus.4g" },
                    ].map((p) => (
                      <button
                        key={p.val}
                        type="button"
                        onClick={() => {
                          setApnDirty(true);
                          setApnInput(p.val);
                        }}
                        className="cursor-pointer rounded-xl border border-slate-200 bg-slate-50 py-1.5 text-[12px] font-bold text-slate-700 hover:border-indigo-200 hover:bg-indigo-50/50"
                      >
                        {p.lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-4 flex flex-col gap-3.5">
                  <div>
                    <label className="mb-1 block text-[12.5px] font-bold text-slate-600">
                      APN 接入点名称
                    </label>
                    <input
                      type="text"
                      value={apnInput}
                      onChange={(e) => {
                        setApnDirty(true);
                        setApnInput(e.target.value);
                      }}
                      placeholder="留空或填 auto 全网自动（cmnet / 3gnet / ctnet / cbnet）"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2 font-mono text-[14px] font-bold text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[12.5px] font-bold text-slate-600">
                      PDP 承载协议栈
                    </label>
                    <select
                      value={pdpType}
                      onChange={(e) => {
                        setApnDirty(true);
                        setPdpType(e.target.value);
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 font-mono text-[13.5px] font-bold text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
                    >
                      <option value="IPV4V6">IPV4V6 原生双栈 (推荐)</option>
                      <option value="IP">仅 IPv4</option>
                      <option value="IPV6">仅 IPv6</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    disabled={busyMobile}
                    onClick={() =>
                      execMobile({
                        subAction: "apn",
                        apn: apnInput,
                        pdpType,
                      })
                    }
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 py-2.5 text-[13.5px] font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-60"
                  >
                    <Save className="h-4 w-4" />
                    <span>保存并同步 APN 接入点</span>
                  </button>

                  {/* Live Bearer Summary */}
                  <div className="rounded-xl border border-slate-100 bg-slate-50/85 px-3.5 py-2.5 text-[12px]">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-500">
                        当前数据承载接口
                      </span>
                      <span className="font-mono font-extrabold text-emerald-700">
                        {modem.wanIface || "ccmni2"} · MTU {modem.wanMtu}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-500">
                        分配地址
                      </span>
                      <span className="truncate font-mono font-bold text-slate-800 tabular-nums">
                        {modem.wanIpv4 || "等待蜂窝拨号"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* SIM PIN Unlock */}
              <div className="mt-5 border-t border-slate-100 pt-4">
                <div className="text-[13px] font-extrabold text-slate-800">
                  SIM 卡状态: {modem.simStatus}
                </div>
                <div className="mt-2 flex gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    value={simPin}
                    onChange={(e) => setSimPin(e.target.value)}
                    placeholder="如 SIM 卡启用了 PIN 锁，输入 PIN 解锁"
                    className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[12.5px] outline-none focus:border-indigo-500 focus:bg-white"
                  />
                  <button
                    type="button"
                    disabled={busyMobile}
                    onClick={() => {
                      execMobile({
                        subAction: "pin",
                        pin: simPin,
                        disablePinLock: disableSimPinLock,
                      });
                      setSimPin("");
                    }}
                    className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[12.5px] font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    解锁 PIN
                  </button>
                </div>
                <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 text-[11.5px] font-semibold text-slate-600 select-none">
                  <input
                    type="checkbox"
                    checked={disableSimPinLock}
                    onChange={(e) => setDisableSimPinLock(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 accent-indigo-600"
                  />
                  <span>解锁后顺便永久关闭该卡开机 PIN 锁（断电重启免重复输入）</span>
                </label>
              </div>
            </div>

            {/* Bottom Full-Width Card: Device IMEI Management & Luhn-Validated Modification */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6 md:col-span-2">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Fingerprint className="h-4.5 w-4.5 text-indigo-600" />
                    <h3 className="text-[16.5px] font-extrabold text-slate-900">
                      设备串号 (IMEI) 管理与修改
                    </h3>
                    <span
                      className={`rounded-lg px-2.5 py-0.5 font-mono text-[11.5px] font-extrabold ${
                        modem.origImei &&
                        modem.imei &&
                        modem.origImei !== modem.imei
                          ? "bg-indigo-50 text-indigo-700"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {modem.origImei &&
                      modem.imei &&
                      modem.origImei !== modem.imei
                        ? "已自定义伪装串号"
                        : "本机出厂原装串号"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[12.5px] font-medium text-slate-500">
                    支持输入 14 位（自动计算第 15 位 Luhn 校验码）或完整 15 位合规串号，首次修改前自动归档原机串号支持一键还原。
                  </p>
                </div>

                {modem.origImei &&
                  modem.imei &&
                  modem.origImei !== modem.imei && (
                    <button
                      type="button"
                      disabled={busyMobile}
                      onClick={() => {
                        setConfirmImeiWrite(false);
                        execMobile({ subAction: "imei", mode: "restore" });
                      }}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-[12.5px] font-extrabold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-60"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>恢复本机出厂 IMEI</span>
                    </button>
                  )}
              </div>

              <div className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-amber-200/90 bg-amber-50/75 px-3.5 py-2.5 text-[12px] font-semibold text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  机卡绑定防锁卡提醒：部分物联网卡或广电/政企宽带套餐启用了机卡串号绑定，修改 IMEI 前请务必确认当前插入的 SIM 卡未开启串号锁定（或先拔卡修改），以免触发运营商锁卡。
                </span>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-100 bg-slate-50/85 px-3.5 py-2.5">
                  <div className="text-[11.5px] font-bold text-slate-500">
                    当前基带生效 IMEI
                  </div>
                  <div className="mt-0.5 font-mono text-[15px] font-extrabold tracking-wide text-slate-900 tabular-nums">
                    {modem.imei || "正在读取..."}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50/85 px-3.5 py-2.5">
                  <div className="text-[11.5px] font-bold text-slate-500">
                    本机出厂备份 IMEI
                  </div>
                  <div className="mt-0.5 font-mono text-[15px] font-extrabold tracking-wide text-slate-700 tabular-nums">
                    {modem.origImei || modem.imei || "自动归档就绪"}
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-2.5">
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={17}
                    value={imeiInput}
                    onChange={(e) => {
                      setConfirmImeiWrite(false);
                      setImeiInput(e.target.value);
                    }}
                    placeholder="输入 14 位（自动算校验位）或 15 位目标 IMEI 数字"
                    className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 font-mono text-[14px] font-bold text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                  />

                  {!confirmImeiWrite ? (
                    <button
                      type="button"
                      disabled={
                        busyMobile ||
                        !imeiDigitsValid ||
                        (cleanImeiDigits.length !== 14 &&
                          cleanImeiDigits.length !== 15)
                      }
                      onClick={() => setConfirmImeiWrite(true)}
                      className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 text-[13px] font-extrabold text-white shadow-xs transition hover:opacity-95 disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>写入新 IMEI</span>
                    </button>
                  ) : (
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        disabled={busyMobile}
                        onClick={async () => {
                          setConfirmImeiWrite(false);
                          await execMobile({
                            subAction: "imei",
                            mode: "set",
                            imei: imeiFullPreview || cleanImeiDigits,
                            autoFixLuhn: true,
                          });
                          setImeiInput("");
                        }}
                        className="cursor-pointer rounded-xl bg-amber-600 px-4 py-2.5 text-[13px] font-extrabold text-white hover:bg-amber-700 disabled:opacity-60"
                      >
                        确认写入 {imeiFullPreview || cleanImeiDigits}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmImeiWrite(false)}
                        className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[13px] font-bold text-slate-600 hover:bg-slate-50"
                      >
                        取消
                      </button>
                    </div>
                  )}
                </div>

                {cleanImeiDigits.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold">
                    {!imeiDigitsValid ? (
                      <span className="text-rose-600">
                        仅允许输入纯数字串号
                      </span>
                    ) : cleanImeiDigits.length === 14 ? (
                      <span className="text-indigo-700">
                        已自动计算第 15 位 Luhn 校验位：完整合规串号为{" "}
                        <code className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono font-extrabold">
                          {imeiFullPreview}
                        </code>
                      </span>
                    ) : cleanImeiDigits.length === 15 && !imeiLuhnMismatch ? (
                      <span className="text-emerald-700">
                        15 位标准 3GPP Luhn 校验通过 ✓
                      </span>
                    ) : cleanImeiDigits.length === 15 && imeiLuhnMismatch ? (
                      <>
                        <span className="text-amber-700">
                          第 15 位校验码不匹配，合规校验串号应为{" "}
                          <code className="rounded bg-amber-100/80 px-1.5 py-0.5 font-mono font-extrabold">
                            {imeiFullPreview}
                          </code>
                        </span>
                        <button
                          type="button"
                          onClick={() => setImeiInput(imeiFullPreview)}
                          className="cursor-pointer rounded-lg border border-amber-300 bg-white px-2 py-0.5 text-[11.5px] font-extrabold text-amber-800 hover:bg-amber-50"
                        >
                          一键修正校验位
                        </button>
                      </>
                    ) : (
                      <span className="text-slate-500">
                        当前已输入 {cleanImeiDigits.length} 位（需满 14 或 15 位）
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* -----------------------------------------------------------------
            PANEL 2: DUAL LAN PORT HARDWARE MANAGEMENT, GATEWAY & DHCP
           ----------------------------------------------------------------- */}
        {advSubMenu === "lan" && (
          <div className="flex flex-col gap-5">
            {/* Top Hero Section: Dual Gigabit LAN Port Management & Hardware Diagnostics */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
              {/* Switch Chip Health & Global Controls Header */}
              <div className="flex flex-col gap-3.5 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[17px] font-extrabold text-slate-900">
                      双千兆 LAN 网口状态与硬件管理
                    </h3>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[11.5px] font-extrabold ${
                        lan.switchInfo.chipHealthy
                          ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border border-rose-200 bg-rose-50 text-rose-700"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          lan.switchInfo.chipHealthy
                            ? "bg-emerald-500"
                            : "bg-rose-500"
                        }`}
                      />
                      <span>
                        {lan.switchInfo.chipHealthy
                          ? "交换芯片硬件正常"
                          : "交换芯片待校准"}
                      </span>
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[12px] font-medium text-slate-500">
                    芯片: {lan.switchInfo.chipModel} · 模拟前端 AFE{" "}
                    {lan.switchInfo.afeReg} · 上联 Port {lan.switchInfo.cpuPort}{" "}
                    (
                    {lan.switchInfo.cpuLinkUp
                      ? lan.switchInfo.sgmiiDuplexOk !== false
                        ? `2500Base-X 全双工${
                            lan.switchInfo.sgmiiReg &&
                            lan.switchInfo.sgmiiReg !== "--"
                              ? ` ${lan.switchInfo.sgmiiReg}`
                              : ""
                          }`
                        : `2500Base-X 双工异常 ${lan.switchInfo.sgmiiReg || ""}`
                      : "未就绪"}
                    )
                    {lan.switchInfo.vlan1Ports
                      ? ` · VLAN1 [${lan.switchInfo.vlan1Ports}]`
                      : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="inline-flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-1.5">
                    <span className="text-[12.5px] font-bold text-slate-700">
                      面板 LAN 灯
                    </span>
                    <Switch
                      checked={lan.switchInfo.ledEnabled}
                      disabled={busyPortKey === "led"}
                      variant="emerald"
                      onCheckedChange={(v) => void handleToggleLanLed(v)}
                    />
                  </div>

                  <button
                    type="button"
                    disabled={busyPortKey === "recal"}
                    onClick={() => void handleRecalibrateSwitch()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/80 px-3.5 py-2 text-[12.5px] font-extrabold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-60"
                    title="无需重启整机，1 秒内重新校准 MT7531AE 锁相环与模拟前端并唤醒电口"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        busyPortKey === "recal" ? "animate-spin" : ""
                      }`}
                    />
                    <span>
                      {busyPortKey === "recal"
                        ? "正在校准芯片..."
                        : "重新校准交换芯片"}
                    </span>
                  </button>
                </div>
              </div>

              {/* 2 Physical LAN Port Cards (LAN 1 & LAN 2) */}
              <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                {lan.ports.slice(0, 2).map((port) => {
                  const isBusyCfg = busyPortKey === `p${port.id}-cfg`;
                  const isBusyReneg = busyPortKey === `p${port.id}-reneg`;
                  const isBusyRst = busyPortKey === `p${port.id}-rst`;
                  const badgeStyle =
                    port.healthLevel === "good"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : port.healthLevel === "warn"
                        ? "border-amber-200 bg-amber-50 text-amber-800"
                        : port.healthLevel === "fault"
                          ? "border-rose-200 bg-rose-50 text-rose-700"
                          : port.healthLevel === "disabled"
                            ? "border-slate-200 bg-slate-100 text-slate-600"
                            : "border-sky-200/90 bg-sky-50/80 text-sky-800";

                  const diagBoxStyle =
                    port.healthLevel === "good"
                      ? "border-emerald-100 bg-emerald-50/50 text-emerald-900"
                      : port.healthLevel === "warn"
                        ? "border-amber-200/80 bg-amber-50/70 text-amber-900"
                        : port.healthLevel === "fault"
                          ? "border-rose-200 bg-rose-50/80 text-rose-900"
                          : "border-slate-200/70 bg-slate-50/80 text-slate-700";

                  return (
                    <div
                      key={port.id}
                      className={`flex flex-col justify-between rounded-2xl border p-4 transition sm:p-5 ${
                        port.linkUp
                          ? "border-emerald-200/90 bg-gradient-to-b from-emerald-50/25 via-white to-white"
                          : "border-slate-200/80 bg-slate-50/25"
                      }`}
                    >
                      <div>
                        {/* Card Top Row: RJ45 Visual + Port Title + Health Badge + Enable Switch */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3.5">
                            <Rj45SocketVisual
                              enabled={port.enabled}
                              linkUp={port.linkUp}
                              speedMbps={port.speedMbps}
                              healthLevel={port.healthLevel}
                            />
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[16.5px] font-black tracking-tight text-slate-900">
                                  {port.name}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11.5px] font-extrabold ${badgeStyle}`}
                                >
                                  {port.healthLevel === "good" ? (
                                    <CheckCircle2 className="h-3 w-3" />
                                  ) : port.healthLevel === "warn" ||
                                    port.healthLevel === "fault" ? (
                                    <AlertTriangle className="h-3 w-3" />
                                  ) : null}
                                  <span>{port.healthBadge}</span>
                                </span>
                              </div>
                              <div className="mt-1 font-mono text-[12.5px] font-bold text-slate-600 tabular-nums">
                                {port.linkUp
                                  ? `${port.speedText} · ${port.duplexText}`
                                  : !port.enabled
                                    ? "物理层已断电关闭"
                                    : "等待网线接入 (10/100/1000M)"}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <Switch
                              checked={port.enabled}
                              disabled={isBusyCfg}
                              variant="emerald"
                              onCheckedChange={(nextOn) => {
                                if (!nextOn && port.linkUp) {
                                  setConfirmDisablePort(port.id);
                                  return;
                                }
                                setConfirmDisablePort(null);
                                void handleUpdateLanPort(port, {
                                  enabled: nextOn,
                                });
                              }}
                            />
                            <span className="text-[11px] font-bold text-slate-400">
                              {port.enabled ? "端口已启用" : "已关闭"}
                            </span>
                          </div>
                        </div>

                        {/* Safety Confirmation when turning off an active linked LAN port */}
                        {confirmDisablePort === port.id && (
                          <div className="mt-3 flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-[12px] sm:flex-row sm:items-center sm:justify-between">
                            <span className="font-bold text-amber-900">
                              该网口当前有设备在线，关闭后有线连接将中断（可通过 Wi-Fi 重新开启），确认关闭？
                            </span>
                            <div className="flex shrink-0 items-center gap-2">
                              <button
                                type="button"
                                disabled={isBusyCfg}
                                onClick={() =>
                                  void handleUpdateLanPort(port, {
                                    enabled: false,
                                  })
                                }
                                className="cursor-pointer rounded-lg bg-rose-600 px-2.5 py-1 text-[11.5px] font-extrabold text-white hover:bg-rose-700"
                              >
                                确认关闭
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDisablePort(null)}
                                className="cursor-pointer rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11.5px] font-bold text-slate-700 hover:bg-slate-50"
                              >
                                取消
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Explicit Hardware Good/Bad Diagnostic Box */}
                        <div
                          className={`mt-3 rounded-xl border px-3.5 py-2.5 text-[12px] leading-relaxed font-semibold ${diagBoxStyle}`}
                        >
                          <span className="font-extrabold">硬件诊断：</span>
                          {port.healthDetail}
                        </div>

                        {/* 4-Cell Live Metrics & Error Counters */}
                        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                          <div className="rounded-xl border border-slate-200/70 bg-white px-3 py-2">
                            <div className="text-[11px] font-semibold text-slate-400">
                              网口下发 (Tx)
                            </div>
                            <div className="mt-0.5 font-mono text-[13.5px] font-extrabold text-slate-900 tabular-nums">
                              {formatPortBytes(port.txBytes)}
                            </div>
                            <div className="font-mono text-[10.5px] text-slate-400 tabular-nums">
                              {port.txPkts.toLocaleString()} 包
                            </div>
                          </div>

                          <div className="rounded-xl border border-slate-200/70 bg-white px-3 py-2">
                            <div className="text-[11px] font-semibold text-slate-400">
                              网口上收 (Rx)
                            </div>
                            <div className="mt-0.5 font-mono text-[13.5px] font-extrabold text-slate-900 tabular-nums">
                              {formatPortBytes(port.rxBytes)}
                            </div>
                            <div className="font-mono text-[10.5px] text-slate-400 tabular-nums">
                              {port.rxPkts.toLocaleString()} 包
                            </div>
                          </div>

                          <div className="rounded-xl border border-slate-200/70 bg-white px-3 py-2">
                            <div className="text-[11px] font-semibold text-slate-400">
                              CRC 物理错包
                            </div>
                            <div
                              className={`mt-0.5 font-mono text-[13.5px] font-extrabold tabular-nums ${
                                port.rxCrcErr > 0
                                  ? "text-rose-600"
                                  : "text-emerald-600"
                              }`}
                            >
                              {port.rxCrcErr}
                            </div>
                            <div className="font-mono text-[10.5px] text-slate-400">
                              {port.rxCrcErr === 0 ? "线缆无误码" : "建议查网线"}
                            </div>
                          </div>

                          <div className="rounded-xl border border-slate-200/70 bg-white px-3 py-2">
                            <div className="text-[11px] font-semibold text-slate-400">
                              拥塞丢包计数
                            </div>
                            <div
                              className={`mt-0.5 font-mono text-[13.5px] font-extrabold tabular-nums ${
                                port.dropPkts > 0
                                  ? "text-amber-600"
                                  : "text-slate-800"
                              }`}
                            >
                              {port.dropPkts}
                            </div>
                            <div className="font-mono text-[10.5px] text-slate-400">
                              对端脉冲 {port.peerDetected ? "有" : "无"}
                            </div>
                          </div>
                        </div>

                        {/* Connected Wired Terminals on this Physical Port */}
                        <div className="mt-3 rounded-xl border border-slate-200/70 bg-white px-3.5 py-2.5">
                          <div className="flex items-center justify-between text-[11.5px] font-bold text-slate-500">
                            <span>本口挂载有线终端 ({port.devices.length})</span>
                            <span className="font-mono text-[11px] text-slate-400">
                              交换口 P{port.swPort}
                            </span>
                          </div>
                          {port.devices.length === 0 ? (
                            <div className="mt-1 text-[12px] font-medium text-slate-400">
                              {port.linkUp
                                ? "物理链路已通，等待终端发送数据帧学习 MAC..."
                                : "当前端口暂无接入有线设备"}
                            </div>
                          ) : (
                            <div className="mt-1.5 flex flex-col gap-1.5">
                              {port.devices.slice(0, 4).map((dev) => (
                                <div
                                  key={dev.mac}
                                  className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[12px]"
                                >
                                  <span className="truncate font-bold text-slate-800">
                                    {dev.name}
                                  </span>
                                  <span className="shrink-0 font-mono text-[11.5px] font-semibold text-indigo-600 tabular-nums">
                                    {dev.ip ? (
                                      `${dev.ip} · `
                                    ) : (
                                      <span className="mr-1.5 rounded bg-amber-100 px-1.5 py-0.5 font-sans text-[10.5px] font-bold text-amber-800">
                                        未获取 IP
                                      </span>
                                    )}
                                    {dev.mac}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Per-Port Rate/Duplex, Flow Control & EEE Settings */}
                        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_auto_auto] sm:items-center">
                          <div>
                            <label className="mb-1 block text-[11.5px] font-bold text-slate-600">
                              协商速率与双工模式
                            </label>
                            <select
                              value={port.cfgSpeed}
                              disabled={isBusyCfg || !port.enabled}
                              onChange={(e) =>
                                void handleUpdateLanPort(port, {
                                  cfgSpeed: e.target.value,
                                })
                              }
                              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[12.5px] font-bold text-slate-900 outline-none transition focus:border-indigo-500 disabled:opacity-55"
                            >
                              <option value="auto">
                                自动协商 (10/100/1000M 自适应 · 推荐)
                              </option>
                              <option value="1000full">仅限 1000M 全双工</option>
                              <option value="100full">
                                锁定 100M 全双工 (兼容四芯/弱网线)
                              </option>
                              <option value="100half">锁定 100M 半双工</option>
                              <option value="10full">
                                锁定 10M 全双工 (超长线缆稳联)
                              </option>
                            </select>
                          </div>

                          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-1.5 sm:mt-5">
                            <span
                              className="text-[12px] font-bold text-slate-700"
                              title="IEEE 802.3x 全双工暂停帧流控"
                            >
                              流控
                            </span>
                            <Switch
                              checked={port.flowCtrl}
                              disabled={isBusyCfg || !port.enabled}
                              onCheckedChange={(v) =>
                                void handleUpdateLanPort(port, { flowCtrl: v })
                              }
                            />
                          </div>

                          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-1.5 sm:mt-5">
                            <span
                              className="text-[12px] font-bold text-slate-700"
                              title="IEEE 802.3az 节能以太网（默认关闭以避免部分网卡休眠断流）"
                            >
                              EEE 节能
                            </span>
                            <Switch
                              checked={port.eee}
                              disabled={isBusyCfg || !port.enabled}
                              onCheckedChange={(v) =>
                                void handleUpdateLanPort(port, { eee: v })
                              }
                            />
                          </div>
                        </div>
                      </div>

                      {/* Card Footer: PHY Register Snapshot + Quick Port Actions */}
                      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3">
                        <span className="font-mono text-[10.5px] font-semibold text-slate-400 tabular-nums">
                          BMCR {port.bmcr} · BMSR {port.bmsr} · ADV {port.adv} ·
                          LP {port.lpAdv}
                          {port.st1k && port.st1k !== "--"
                            ? ` · 1G ${port.st1k}`
                            : ""}
                        </span>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusyReneg || !port.enabled}
                            onClick={() => void handleRenegotiatePort(port.id)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11.5px] font-bold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50"
                          >
                            <RefreshCw
                              className={`h-3 w-3 ${
                                isBusyReneg ? "animate-spin" : ""
                              }`}
                            />
                            <span>重新握手</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusyRst}
                            onClick={() => void handleResetPortStats(port.id)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11.5px] font-bold text-slate-600 transition hover:border-slate-300 hover:bg-slate-100 disabled:opacity-50"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>清零统计</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* Left: LAN & DHCP Settings */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
              <div>
                <h3 className="text-[16.5px] font-extrabold text-slate-900">
                  内网网关与 DHCP 地址池 (br-lan)
                </h3>
                <p className="mt-0.5 text-[12.5px] font-medium text-slate-500">
                  管理控制台登录地址、内网 IP 段及 IPv6 无状态广播
                </p>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-[12px] font-bold text-slate-600">
                      路由器内网 IPv4
                    </label>
                    <input
                      type="text"
                      value={lanForm.ipaddr}
                      onChange={(e) => {
                        setLanDirty(true);
                        setLanForm((s) => ({ ...s, ipaddr: e.target.value }));
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[13.5px] font-bold text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-bold text-slate-600">
                      子网掩码
                    </label>
                    <input
                      type="text"
                      value={lanForm.netmask}
                      onChange={(e) => {
                        setLanDirty(true);
                        setLanForm((s) => ({ ...s, netmask: e.target.value }));
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[13.5px] font-bold text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                    />
                  </div>
                </div>

                {lanForm.ipaddr.trim().startsWith("192.168.1.") && (
                  <div className="mt-3 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2.5 text-[11.5px] leading-relaxed text-amber-900">
                    <div className="font-extrabold">
                      接二级路由器防冲突提示 (OpenWrt / ImmortalWrt / TP-Link / 华硕)
                    </div>
                    <p className="mt-0.5 font-medium text-amber-800/95">
                      多数路由器默认 LAN 为 <code className="font-mono font-bold">192.168.1.1</code>，与本机同网段会导致连上无法上网。请务必插二级路由器的{" "}
                      <span className="font-extrabold">WAN 口</span>，并可将本机切换至防冲突网段后点击下方保存：
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {["192.168.8.1", "192.168.10.1"].map((presetIp) => (
                        <button
                          key={presetIp}
                          type="button"
                          onClick={() => {
                            setLanDirty(true);
                            setLanForm((s) => ({ ...s, ipaddr: presetIp }));
                          }}
                          className="cursor-pointer rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-mono text-[11px] font-extrabold text-amber-900 transition hover:bg-amber-100"
                        >
                          填入 {presetIp}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mt-3 grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[12px] font-bold text-slate-600">
                      起始分配号
                    </label>
                    <input
                      type="number"
                      value={lanForm.dhcpStart}
                      onChange={(e) => {
                        setLanDirty(true);
                        setLanForm((s) => ({ ...s, dhcpStart: e.target.value }));
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[13px] font-bold text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-bold text-slate-600">
                      最大地址数
                    </label>
                    <input
                      type="number"
                      value={lanForm.dhcpLimit}
                      onChange={(e) => {
                        setLanDirty(true);
                        setLanForm((s) => ({ ...s, dhcpLimit: e.target.value }));
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[13px] font-bold text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-bold text-slate-600">
                      租期时间
                    </label>
                    <select
                      value={lanForm.dhcpLeasetime}
                      onChange={(e) => {
                        setLanDirty(true);
                        setLanForm((s) => ({
                          ...s,
                          dhcpLeasetime: e.target.value,
                        }));
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-[13px] font-bold text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                    >
                      <option value="2h">2 小时</option>
                      <option value="12h">12 小时</option>
                      <option value="24h">24 小时</option>
                      <option value="7d">7 天</option>
                    </select>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-[12px] font-bold text-slate-600">
                      首选上游 DNS (选填)
                    </label>
                    <input
                      type="text"
                      value={lanForm.dns1}
                      placeholder="默认跟随运营商/Clash"
                      onChange={(e) => {
                        setLanDirty(true);
                        setLanForm((s) => ({ ...s, dns1: e.target.value }));
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[12.5px] font-semibold text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-bold text-slate-600">
                      备用上游 DNS (选填)
                    </label>
                    <input
                      type="text"
                      value={lanForm.dns2}
                      placeholder="例如 223.5.5.5"
                      onChange={(e) => {
                        setLanDirty(true);
                        setLanForm((s) => ({ ...s, dns2: e.target.value }));
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[12.5px] font-semibold text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                    />
                  </div>
                </div>

                <div className="mt-3.5 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/75 px-3.5 py-2.5">
                    <span className="text-[13px] font-bold text-slate-800">
                      启用内网 DHCPv4 自动分配
                    </span>
                    <Switch
                      checked={!lanForm.dhcpIgnore}
                      onCheckedChange={(v) => {
                        setLanDirty(true);
                        setLanForm((s) => ({ ...s, dhcpIgnore: !v }));
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/75 px-3.5 py-2.5">
                    <span className="text-[13px] font-bold text-slate-800">
                      启用 IPv6 RA / DHCPv6 原生下发
                    </span>
                    <Switch
                      checked={lanForm.ipv6Ra}
                      variant="emerald"
                      onCheckedChange={(v) => {
                        setLanDirty(true);
                        setLanForm((s) => ({ ...s, ipv6Ra: v }));
                      }}
                    />
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={busyLan}
                onClick={handleSaveLan}
                className="mt-5 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 py-2.5 text-[13.5px] font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                <span>保存局域网与 DHCP 配置</span>
              </button>
            </div>

            {/* Right: Static DHCP Leases */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
              <div>
                <h3 className="text-[16.5px] font-extrabold text-slate-900">
                  静态 DHCP 地址绑定表 ({lan.staticLeases.length})
                </h3>
                <p className="mt-0.5 text-[12.5px] font-medium text-slate-500">
                  为 NAS、电脑或智能网关固定局域网 IP 地址
                </p>

                <div className="mt-4 flex max-h-[250px] flex-col gap-2 overflow-y-auto">
                  {lan.staticLeases.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-12 text-center">
                      <div className="text-[13.5px] font-bold text-slate-500">
                        暂无静态 IP 绑定记录
                      </div>
                      <div className="mt-1 text-[12px] font-medium text-slate-400">
                        可在「终端与分流」页面一键固定在线设备 IP，或在下方手动录入
                      </div>
                    </div>
                  ) : (
                    lan.staticLeases.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-[13px]"
                      >
                        <div>
                          <div className="font-bold text-slate-900">
                            {item.name}
                          </div>
                          <div className="font-mono text-[12px] text-slate-500">
                            {item.ip} · {item.mac}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDelStaticLease(item.id)}
                          className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <form
                onSubmit={handleAddStaticLease}
                className="mt-4 border-t border-slate-100 pt-4"
              >
                <div className="mb-2 text-[12.5px] font-extrabold text-slate-700">
                  新增静态 IP 绑定
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    placeholder="备注名称"
                    value={newStatic.name}
                    onChange={(e) =>
                      setNewStatic((s) => ({ ...s, name: e.target.value }))
                    }
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[12.5px] font-semibold outline-none focus:border-indigo-500 focus:bg-white"
                  />
                  <input
                    type="text"
                    placeholder="AA:BB:CC:DD:EE:FF"
                    value={newStatic.mac}
                    onChange={(e) =>
                      setNewStatic((s) => ({ ...s, mac: e.target.value }))
                    }
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[12px] font-semibold outline-none focus:border-indigo-500 focus:bg-white"
                  />
                  <input
                    type="text"
                    placeholder="192.168.1.x"
                    value={newStatic.ip}
                    onChange={(e) =>
                      setNewStatic((s) => ({ ...s, ip: e.target.value }))
                    }
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[12px] font-semibold outline-none focus:border-indigo-500 focus:bg-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyLan}
                  className="mt-2.5 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/80 py-2 text-[13px] font-extrabold text-indigo-700 hover:bg-indigo-100"
                >
                  <Plus className="h-4 w-4" />
                  <span>添加静态地址绑定</span>
                </button>
              </form>
            </div>
            </div>
          </div>
        )}

        {/* -----------------------------------------------------------------
            PANEL 4: FIREWALL SECURITY, DMZ & PORT FORWARDING (DNAT)
           ----------------------------------------------------------------- */}
        {advSubMenu === "firewall" && (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* Left: Firewall Security & DMZ */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
              <div>
                <h3 className="text-[16.5px] font-extrabold text-slate-900">
                  防火墙安全策略与 DMZ 主机
                </h3>
                <p className="mt-0.5 text-[12.5px] font-medium text-slate-500">
                  企业级状态检测防火墙 (SPI) 与公网入站安全控制
                </p>

                <div className="mt-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/80 px-4 py-3">
                    <div>
                      <div className="text-[13.5px] font-bold text-slate-900">
                        SYN-Flood 洪水攻击防御
                      </div>
                      <div className="text-[11.5px] text-slate-500">
                        限制异常半连接速率，保护连接跟踪表
                      </div>
                    </div>
                    <Switch
                      checked={fwForm.synFlood}
                      onCheckedChange={(v) => {
                        setFwDirty(true);
                        setFwForm((s) => ({ ...s, synFlood: v }));
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/80 px-4 py-3">
                    <div>
                      <div className="text-[13.5px] font-bold text-slate-900">
                        允许蜂窝 WAN 口响应 Ping (ICMP)
                      </div>
                      <div className="text-[11.5px] text-slate-500">
                        获得运营商公网 IP 时便于外部链路连通性监测
                      </div>
                    </div>
                    <Switch
                      checked={fwForm.wanPing}
                      variant="emerald"
                      onCheckedChange={(v) => {
                        setFwDirty(true);
                        setFwForm((s) => ({ ...s, wanPing: v }));
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/80 px-4 py-3">
                    <div>
                      <div className="text-[13.5px] font-bold text-slate-900">
                        主动丢弃无效连接状态数据包
                      </div>
                      <div className="text-[11.5px] text-slate-500">
                        开启后提升安全性，若有特殊游戏主机联机需求建议关闭
                      </div>
                    </div>
                    <Switch
                      checked={fwForm.dropInvalid}
                      onCheckedChange={(v) => {
                        setFwDirty(true);
                        setFwForm((s) => ({ ...s, dropInvalid: v }));
                      }}
                    />
                  </div>

                  <div className="pt-1">
                    <label className="mb-1 block text-[12.5px] font-bold text-slate-600">
                      DMZ 暴露主机内网 IP (留空则关闭 DMZ)
                    </label>
                    <input
                      type="text"
                      value={fwForm.dmzIp}
                      onChange={(e) => {
                        setFwDirty(true);
                        setFwForm((s) => ({ ...s, dmzIp: e.target.value }));
                      }}
                      placeholder="例如 192.168.1.200 (留空关闭)"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 font-mono text-[13.5px] font-bold text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                    />
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={busyFw}
                onClick={handleSaveFirewall}
                className="mt-5 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 py-2.5 text-[13.5px] font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                <span>保存防火墙与 DMZ 配置</span>
              </button>
            </div>

            {/* Right: Port Forwarding (DNAT) */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
              <div>
                <h3 className="text-[16.5px] font-extrabold text-slate-900">
                  端口映射 / 端口转发 ({firewall.portForwards.length})
                </h3>
                <p className="mt-0.5 text-[12.5px] font-medium text-slate-500">
                  将蜂窝公网端口映射至局域网内的 NAS、远程桌面或游戏主机
                </p>

                <div className="mt-4 flex max-h-[240px] flex-col gap-2 overflow-y-auto">
                  {firewall.portForwards.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-8 text-center text-[13px] font-medium text-slate-400">
                      当前未配置端口转发规则
                    </div>
                  ) : (
                    firewall.portForwards.map((pf) => (
                      <div
                        key={pf.id}
                        className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-[13px]"
                      >
                        <div>
                          <div className="font-bold text-slate-900">
                            {pf.name}{" "}
                            <span className="font-mono text-[11px] uppercase text-indigo-600">
                              [{pf.proto}]
                            </span>
                          </div>
                          <div className="font-mono text-[12px] text-slate-500">
                            WAN :{pf.srcDport} → {pf.destIp}:{pf.destPort}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDelPortForward(pf.id)}
                          className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <form
                onSubmit={handleAddPortForward}
                className="mt-4 border-t border-slate-100 pt-4"
              >
                <div className="mb-2 text-[12.5px] font-extrabold text-slate-700">
                  添加端口转发规则
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="规则名称 (如 NAS)"
                    value={newFwd.name}
                    onChange={(e) =>
                      setNewFwd((s) => ({ ...s, name: e.target.value }))
                    }
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[12.5px] font-semibold outline-none focus:border-indigo-500 focus:bg-white"
                  />
                  <select
                    value={newFwd.proto}
                    onChange={(e) =>
                      setNewFwd((s) => ({ ...s, proto: e.target.value }))
                    }
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[12.5px] font-bold outline-none focus:border-indigo-500 focus:bg-white"
                  >
                    <option value="tcp udp">TCP + UDP</option>
                    <option value="tcp">仅 TCP</option>
                    <option value="udp">仅 UDP</option>
                  </select>
                  <input
                    type="text"
                    placeholder="外部端口 (如 5000)"
                    value={newFwd.srcDport}
                    onChange={(e) =>
                      setNewFwd((s) => ({ ...s, srcDport: e.target.value }))
                    }
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[12px] font-semibold outline-none focus:border-indigo-500 focus:bg-white"
                  />
                  <input
                    type="text"
                    placeholder="内网 IP (192.168.1.x)"
                    value={newFwd.destIp}
                    onChange={(e) =>
                      setNewFwd((s) => ({ ...s, destIp: e.target.value }))
                    }
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[12px] font-semibold outline-none focus:border-indigo-500 focus:bg-white"
                  />
                </div>
                <input
                  type="text"
                  placeholder="内网端口 (留空则与外部端口一致)"
                  value={newFwd.destPort}
                  onChange={(e) =>
                    setNewFwd((s) => ({ ...s, destPort: e.target.value }))
                  }
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[12px] font-semibold outline-none focus:border-indigo-500 focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={busyFw}
                  className="mt-2.5 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/80 py-2 text-[13px] font-extrabold text-indigo-700 hover:bg-indigo-100"
                >
                  <Plus className="h-4 w-4" />
                  <span>新增端口转发</span>
                </button>
              </form>
            </div>
          </div>
        )}

        {/* -----------------------------------------------------------------
            PANEL 5: REAL-TIME AT DEBUGGING CONSOLE (NON-OVERFLOWING)
           ----------------------------------------------------------------- */}
        {advSubMenu === "at" && (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-[17px] font-extrabold text-slate-900">
                  MD800 基带 AT 实时交互终端
                </h3>
                <p className="mt-0.5 text-[12.5px] font-medium text-slate-500">
                  通过{" "}
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11.5px] text-slate-700">
                    mipc_wan_cli --at_cmd
                  </code>{" "}
                  与联发科 T830 基带通信（已内置 IMEI/NVRAM 误擦除硬件拦截保护）
                </p>
              </div>
              {atLogs.length > 0 && (
                <button
                  type="button"
                  onClick={clearAtLogs}
                  className="cursor-pointer rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[12px] font-bold text-slate-600 hover:bg-slate-100"
                >
                  清空输出日志
                </button>
              )}
            </div>

            {/* Preset Command Pills */}
            <div className="mt-4 flex flex-wrap gap-2">
              {AT_PRESETS.map((p) => (
                <button
                  key={p.cmd}
                  type="button"
                  onClick={() => {
                    setAtInput(p.cmd);
                    handleSendAt(p.cmd);
                  }}
                  className="cursor-pointer rounded-xl border border-slate-200/90 bg-slate-50 px-3 py-1.5 text-[12px] font-bold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-700"
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Command Input Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendAt();
              }}
              className="mt-4 flex gap-2.5"
            >
              <input
                type="text"
                value={atInput}
                onChange={(e) => setAtInput(e.target.value)}
                placeholder="输入 AT 指令，例如 AT+EDMFAPP=6,4"
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 font-mono text-[13.5px] font-bold text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
              />
              <button
                type="submit"
                disabled={runningAt}
                className="shrink-0 cursor-pointer rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 text-[13.5px] font-extrabold text-white shadow-xs transition hover:opacity-95 disabled:opacity-60"
              >
                {runningAt ? "执行中..." : "发送 AT 指令"}
              </button>
            </form>

            {/* Terminal Output Window (Guaranteed Zero Horizontal Overflow) */}
            <div className="mt-4 max-h-[360px] min-h-[240px] overflow-y-auto rounded-2xl border border-slate-800 bg-slate-950 p-4 font-mono text-[12.5px] leading-relaxed text-slate-200">
              {atLogs.length === 0 ? (
                <div className="text-slate-400">
                  <div># SoftBank Air6 · MediaTek MD800 AT Console Ready</div>
                  <div className="mt-1 text-emerald-400">
                    点击上方快捷按钮或输入任意 AT 查询指令开始调试...
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {atLogs.map((entry) => (
                    <div
                      key={entry.id}
                      className="border-b border-slate-800/80 pb-2.5 last:border-b-0 last:pb-0"
                    >
                      <div className="flex items-center justify-between gap-2 text-sky-400">
                        <span className="font-bold break-all">
                          &gt; {entry.cmd}
                        </span>
                        <span className="shrink-0 text-[11px] text-slate-500">
                          {entry.timestamp}
                        </span>
                      </div>
                      <pre className="mt-1 whitespace-pre-wrap break-all font-mono text-emerald-300">
                        {entry.output.join("\n")}
                      </pre>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* -----------------------------------------------------------------
            PANEL 6: SYSTEM MAINTENANCE, FIRMWARE UPDATE, DUAL A/B SLOT & PASSWORD
           ----------------------------------------------------------------- */}
        {advSubMenu === "system" && (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* Top Full-Width Card: AirOS Pro System Firmware Update */}
            <div className="rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-white via-white to-indigo-50/45 p-5 shadow-[0_4px_22px_-4px_rgba(37,99,235,0.08)] sm:p-6 md:col-span-2">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 py-1 font-mono text-[11.5px] font-extrabold text-white shadow-2xs">
                      <Sparkles className="h-3.5 w-3.5" />
                      AirOS Pro v{otaStatus?.current.version || "2.4.0"}
                    </span>
                    <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-[11.5px] font-bold text-slate-600">
                      Build {otaStatus?.current.buildCode || 2026111201}
                    </span>
                    <span className="rounded-lg bg-emerald-500/15 px-2.5 py-0.5 text-[11.5px] font-extrabold text-emerald-700">
                      {otaStatus?.channel.name || "官方稳定版"}
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-[17px] font-extrabold text-slate-900">
                    AirOS Pro 系统固件更新
                  </h3>
                  <p className="mt-0.5 text-[12.5px] font-medium text-slate-500">
                    在线检查并一键升级系统控制台与底层服务组件，升级过程不断网且完整保留 Wi-Fi、APN、短信与分流配置。
                  </p>
                  <div className="mt-2 text-[12px] font-semibold text-slate-500">
                    最近状态：{" "}
                    <span className="font-mono font-bold text-slate-700">
                      {otaStatus?.lastUpgrade
                        ? `已升级至 v${otaStatus.lastUpgrade.version} (${otaStatus.lastUpgrade.upgradedAt})`
                        : otaStatus?.lastCheck?.checkedAt
                          ? `最近检测于 ${otaStatus.lastCheck.checkedAt}`
                          : `版本发布日期 ${otaStatus?.current.releasedAt || "2026-11-12"}`}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <input
                    ref={otaFileRef}
                    type="file"
                    accept=".air6,.bin,application/octet-stream"
                    className="hidden"
                    onChange={handleOtaFileSelected}
                  />
                  <button
                    type="button"
                    disabled={busyOta !== null}
                    onClick={handleOtaCheck}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-[13px] font-extrabold text-white shadow-[0_4px_12px_rgba(37,99,235,0.24)] transition hover:opacity-95 disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        busyOta === "check" ? "animate-spin" : ""
                      }`}
                    />
                    <span>
                      {busyOta === "check" ? "正在检测..." : "检查系统更新"}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={busyOta !== null}
                    onClick={() => otaFileRef.current?.click()}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[13px] font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                  >
                    <FileUp className="h-3.5 w-3.5 text-indigo-600" />
                    <span>
                      {busyOta === "upload" ? "正在安装..." : "本地升级包安装"}
                    </span>
                  </button>
                </div>
              </div>

              {/* Available Update Card */}
              {otaStatus?.lastCheck?.hasUpdate && (
                <div className="mt-4 rounded-xl border border-indigo-300/90 bg-indigo-50/75 p-4">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-[11px] font-extrabold text-white">
                          新版本可用
                        </span>
                        <span className="text-[15px] font-extrabold text-slate-900">
                          {otaStatus.lastCheck.title ||
                            `AirOS Pro v${otaStatus.lastCheck.latestVersion}`}
                        </span>
                        <span className="font-mono text-[12px] font-bold text-slate-500">
                          ({formatBytes(otaStatus.lastCheck.packageSize)} ·{" "}
                          {otaStatus.lastCheck.releasedAt})
                        </span>
                      </div>
                      {Array.isArray(otaStatus.lastCheck.changelog) &&
                        otaStatus.lastCheck.changelog.length > 0 && (
                          <ul className="mt-2 space-y-1 text-[12.5px] font-medium text-slate-700 list-disc pl-5">
                            {otaStatus.lastCheck.changelog.map((line, idx) => (
                              <li key={idx}>{line}</li>
                            ))}
                          </ul>
                        )}
                    </div>
                    <button
                      type="button"
                      disabled={busyOta !== null}
                      onClick={handleOtaOnlineUpgrade}
                      className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-[13.5px] font-extrabold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <CloudDownload className="h-4 w-4" />
                      <span>
                        {busyOta === "upgrade"
                          ? "正在下载安装..."
                          : `立即升级至 v${otaStatus.lastCheck.latestVersion}`}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* Up-to-date or Friendly Channel Notice */}
              {otaStatus?.lastCheck && !otaStatus.lastCheck.hasUpdate && (
                <div className="mt-3.5 flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/90 px-3.5 py-2.5 text-[12.5px] font-bold text-slate-700">
                  <CheckCircle2
                    className={`h-4 w-4 shrink-0 ${
                      otaStatus.lastCheck.reachable
                        ? "text-emerald-600"
                        : "text-indigo-500"
                    }`}
                  />
                  <span>{otaStatus.lastCheck.notice}</span>
                </div>
              )}
            </div>

            {/* Left: Dual A/B Slot, Watchdog & Modem/WAN Quick Recovery */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-[16.5px] font-extrabold text-slate-900">
                    双系统槽位 (A/B) 与自愈维护
                  </h3>
                  <span className="rounded-lg bg-emerald-50 px-2.5 py-0.5 font-mono text-[12px] font-extrabold text-emerald-700">
                    当前运行: {system.activeSlot}
                  </span>
                </div>
                <p className="mt-1 text-[12.5px] font-medium text-slate-500">
                  {system.distro} · {system.kernel}
                </p>

                <div className="mt-4 flex flex-col gap-2.5 text-[13px]">
                  <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5">
                    <span className="font-medium text-slate-600">
                      5G SA 自动驻网自愈看门狗{" "}
                      <code className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-[11.5px] text-slate-700">
                        air6-netwatch
                      </code>
                    </span>
                    <span
                      className={`font-mono font-extrabold ${
                        system.watchdogRunning
                          ? "text-emerald-600"
                          : "text-amber-600"
                      }`}
                    >
                      {system.watchdogRunning ? "守护运行中" : "未运行"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5">
                    <span className="font-medium text-slate-600">
                      OverlayFS 配置分区剩余容量
                    </span>
                    <span className="font-mono font-extrabold text-slate-900">
                      {system.overlayFreeText}
                    </span>
                  </div>
                </div>

                <div className="mt-4">
                  <div className="mb-2 flex items-center gap-1.5 text-[12.5px] font-bold text-slate-600">
                    {!system.ownerMode && (
                      <Lock className="h-3.5 w-3.5 text-indigo-600" />
                    )}
                    <span>切换下次开机启动槽位 (无损双系统备份)</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={busySys}
                      onClick={() => {
                        if (system.ownerMode) {
                          execSystemAction({
                            subAction: "switch_slot",
                            slot: "a",
                          });
                        } else {
                          setPendingSlot("a");
                          setSlotAuthInput("");
                        }
                      }}
                      className={`cursor-pointer rounded-xl border py-2.5 text-[13px] font-extrabold transition ${
                        pendingSlot === "a"
                          ? "border-indigo-500 bg-indigo-600 text-white shadow-xs"
                          : system.activeSlot === "Slot A"
                            ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      设为 Slot A 启动
                    </button>
                    <button
                      type="button"
                      disabled={busySys}
                      onClick={() => {
                        if (system.ownerMode) {
                          execSystemAction({
                            subAction: "switch_slot",
                            slot: "b",
                          });
                        } else {
                          setPendingSlot("b");
                          setSlotAuthInput("");
                        }
                      }}
                      className={`cursor-pointer rounded-xl border py-2.5 text-[13px] font-extrabold transition ${
                        pendingSlot === "b"
                          ? "border-indigo-500 bg-indigo-600 text-white shadow-xs"
                          : system.activeSlot === "Slot B"
                            ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      设为 Slot B 启动
                    </button>
                  </div>

                  {!system.ownerMode && pendingSlot && (
                    <form
                      onSubmit={handleConfirmSlotSwitch}
                      className="mt-3 rounded-xl border border-indigo-200/90 bg-indigo-50/60 p-3"
                    >
                      <div className="mb-1.5 text-[12px] font-extrabold text-indigo-900">
                        请输入授权密码以确认切换至 Slot {pendingSlot.toUpperCase()}
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="password"
                          autoFocus
                          value={slotAuthInput}
                          onChange={(e) => setSlotAuthInput(e.target.value)}
                          placeholder="输入槽位切换授权密码"
                          className="min-w-0 flex-1 rounded-xl border border-indigo-200 bg-white px-3 py-2 font-mono text-[13px] font-semibold outline-none focus:border-indigo-500"
                        />
                        <button
                          type="submit"
                          disabled={busySys}
                          className="shrink-0 cursor-pointer rounded-xl bg-indigo-600 px-3.5 py-2 text-[12.5px] font-extrabold text-white hover:bg-indigo-700 disabled:opacity-60"
                        >
                          {busySysSub === "switch_slot" ? "校验中..." : "确认切换"}
                        </button>
                        <button
                          type="button"
                          disabled={busySys}
                          onClick={() => {
                            setPendingSlot(null);
                            setSlotAuthInput("");
                          }}
                          className="shrink-0 cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12.5px] font-bold text-slate-600 hover:bg-slate-50"
                        >
                          取消
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* SSH & Debug Full-Open Status Row */}
                {system.ownerMode ? (
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                      <span className="text-[12.5px] font-bold text-emerald-950">
                        SSH (:22) · USB ADB · 全指令通道
                      </span>
                    </div>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700">
                      已全开
                    </span>
                  </div>
                ) : (
                <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50/75 px-3.5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Lock className="h-3.5 w-3.5 text-slate-500" />
                      <span className="text-[12.5px] font-bold text-slate-700">
                        工程维护通道
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                          system.engMaintOpen
                            ? "bg-amber-100 text-amber-700"
                            : "bg-emerald-100 text-emerald-700"
                        }`}
                      >
                        {system.engMaintOpen ? "临时开启中" : "已封闭"}
                      </span>
                    </div>
                    {system.engMaintOpen ? (
                      <button
                        type="button"
                        disabled={busySys}
                        onClick={handleEngMaintLock}
                        className="cursor-pointer rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[12px] font-extrabold text-amber-700 hover:bg-amber-100 disabled:opacity-60"
                      >
                        {busySysSub === "eng_maint" ? "处理中..." : "立即封闭"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busySys}
                        onClick={() => {
                          setShowEngAuth((v) => !v);
                          setEngAuthInput("");
                        }}
                        className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[12px] font-bold text-slate-700 hover:border-indigo-300 hover:text-indigo-700 disabled:opacity-60"
                      >
                        授权开启
                      </button>
                    )}
                  </div>

                  {!system.engMaintOpen && showEngAuth && (
                    <form
                      onSubmit={handleEngMaintUnlock}
                      className="mt-2.5 flex items-center gap-2 border-t border-slate-200/70 pt-2.5"
                    >
                      <input
                        type="password"
                        autoFocus
                        value={engAuthInput}
                        onChange={(e) => setEngAuthInput(e.target.value)}
                        placeholder="输入工程维护授权密码"
                        className="min-w-0 flex-1 rounded-xl border border-indigo-200 bg-white px-3 py-1.5 font-mono text-[12.5px] font-semibold outline-none focus:border-indigo-500"
                      />
                      <button
                        type="submit"
                        disabled={busySys}
                        className="shrink-0 cursor-pointer rounded-xl bg-indigo-600 px-3 py-1.5 text-[12px] font-extrabold text-white hover:bg-indigo-700 disabled:opacity-60"
                      >
                        {busySysSub === "eng_maint" ? "校验中..." : "确认开启"}
                      </button>
                      <button
                        type="button"
                        disabled={busySys}
                        onClick={() => {
                          setShowEngAuth(false);
                          setEngAuthInput("");
                        }}
                        className="shrink-0 cursor-pointer rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] font-bold text-slate-600 hover:bg-slate-50"
                      >
                        取消
                      </button>
                    </form>
                  )}
                </div>
                )}
              </div>

              <div className="mt-5 flex flex-col gap-2.5 border-t border-slate-100 pt-4">
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={busySys}
                    onClick={() =>
                      execSystemAction({ subAction: "restart_wan" })
                    }
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2.5 text-[13px] font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        busySysSub === "restart_wan" ? "animate-spin" : ""
                      }`}
                    />
                    <span>
                      {busySysSub === "restart_wan"
                        ? "重拨校验中..."
                        : "重新拨号 WAN"}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={busySys}
                    onClick={() =>
                      execSystemAction({ subAction: "reboot_modem" })
                    }
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/75 py-2.5 text-[13px] font-extrabold text-indigo-700 hover:bg-indigo-100 disabled:opacity-60"
                  >
                    <Radio
                      className={`h-3.5 w-3.5 ${
                        busySysSub === "reboot_modem" ? "animate-pulse" : ""
                      }`}
                    />
                    <span>
                      {busySysSub === "reboot_modem"
                        ? "重启驻网中..."
                        : "软重启 5G 基带"}
                    </span>
                  </button>
                </div>

                {!confirmResetDefaults ? (
                  <button
                    type="button"
                    disabled={busySys}
                    onClick={() => setConfirmResetDefaults(true)}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/80 py-2.5 text-[13px] font-extrabold text-amber-800 transition hover:bg-amber-100 disabled:opacity-60"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>一键重置到默认配置</span>
                  </button>
                ) : (
                  <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-3">
                    <p className="mb-2 text-[12px] font-semibold text-amber-950">
                      确认恢复默认配置？将重置 Wi-Fi 密码为 12345678、网关为 192.168.1.100、自动 APN，并清空分流订阅、短信与后台登录密码（保留系统版本与当前 IMEI 不变）。
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busySys}
                        onClick={() => {
                          setConfirmResetDefaults(false);
                          void execSystemAction({
                            subAction: "reset_defaults",
                          });
                        }}
                        className="flex-1 cursor-pointer rounded-xl bg-amber-600 py-2 text-[12.5px] font-extrabold text-white hover:bg-amber-700 disabled:opacity-60"
                      >
                        {busySysSub === "reset_defaults"
                          ? "正在重置重启..."
                          : "确认重置并重启"}
                      </button>
                      <button
                        type="button"
                        disabled={busySys}
                        onClick={() => setConfirmResetDefaults(false)}
                        className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[12.5px] font-bold text-slate-600 hover:bg-slate-50"
                      >
                        取消
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right: Admin Password & Router Reboot */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
              <form onSubmit={handlePasswordChange}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-indigo-600" />
                    <h3 className="text-[16.5px] font-extrabold text-slate-900">
                      后台登录密码与访问保护
                    </h3>
                  </div>
                  <span
                    className={`rounded-lg px-2.5 py-0.5 text-[11.5px] font-extrabold ${
                      system.hasAdminPassword
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {system.hasAdminPassword ? "已开启密码拦截" : "出厂默认免密直进"}
                  </span>
                </div>
                <p className="mt-0.5 text-[12.5px] font-medium text-slate-500">
                  {system.hasAdminPassword
                    ? "当前访问管理后台需输入密码验证；可在此修改密码或关闭密码保护恢复免密。"
                    : "出厂默认免密直接进入；设置管理员密码后将同步开启后台登录密码拦截。"}
                </p>

                <div className="mt-4 flex flex-col gap-3">
                  {system.hasAdminPassword && (
                    <div>
                      <label className="mb-1 block text-[12px] font-bold text-slate-600">
                        当前管理员密码
                      </label>
                      <input
                        type="password"
                        value={oldPwd}
                        onChange={(e) => setOldPwd(e.target.value)}
                        placeholder="输入当前正在使用的管理员密码"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 font-mono text-[13.5px] outline-none focus:border-indigo-500 focus:bg-white"
                      />
                    </div>
                  )}
                  <div>
                    <label className="mb-1 block text-[12px] font-bold text-slate-600">
                      {system.hasAdminPassword ? "新管理员密码" : "设置后台登录密码"}
                    </label>
                    <input
                      type="password"
                      value={newPwd}
                      onChange={(e) => setNewPwd(e.target.value)}
                      placeholder="输入新密码 (至少 4 位)"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 font-mono text-[13.5px] outline-none focus:border-indigo-500 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-bold text-slate-600">
                      确认新密码
                    </label>
                    <input
                      type="password"
                      value={confirmPwd}
                      onChange={(e) => setConfirmPwd(e.target.value)}
                      placeholder="再次输入新密码"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 font-mono text-[13.5px] outline-none focus:border-indigo-500 focus:bg-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busySys}
                    className="mt-1 cursor-pointer rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 py-2.5 text-[13.5px] font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-60"
                  >
                    {system.hasAdminPassword
                      ? "更新后台管理员密码"
                      : "启用后台登录密码保护"}
                  </button>
                  {system.hasAdminPassword && (
                    <button
                      type="button"
                      disabled={busySys}
                      onClick={handleClearPassword}
                      className="cursor-pointer rounded-xl border border-slate-200 bg-slate-50 py-2 text-[12.5px] font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                    >
                      关闭密码保护（恢复出厂免密直进）
                    </button>
                  )}
                </div>
              </form>

              <div className="mt-5 border-t border-slate-100 pt-4">
                <div className="mb-2 text-[13px] font-extrabold text-slate-800">
                  设备电源管理
                </div>
                {!confirmReboot ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReboot(true)}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50/75 py-2.5 text-[13.5px] font-extrabold text-rose-700 transition hover:bg-rose-100"
                  >
                    <Power className="h-4 w-4" />
                    <span>重启 SoftBank Air6 路由器</span>
                  </button>
                ) : (
                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmReboot(false);
                        execSystemAction({ subAction: "reboot_router" });
                      }}
                      className="flex-1 cursor-pointer rounded-xl bg-rose-600 py-2.5 text-[13px] font-extrabold text-white hover:bg-rose-700"
                    >
                      确认立即重启整机
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReboot(false)}
                      className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[13px] font-bold text-slate-600 hover:bg-slate-50"
                    >
                      取消
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Full-Width Card: Encrypted Customer Diagnostic Bundle (.air6diag) */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6 md:col-span-2">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <FileText className="h-4 w-4 text-indigo-600" />
                    <h3 className="text-[16.5px] font-extrabold text-slate-900">
                      远程排障与加密诊断日志导出
                    </h3>
                    <span className="rounded-lg bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-extrabold text-indigo-700">
                      ECDH P-256 + AES-256 脱敏加密
                    </span>
                  </div>
                  <p className="mt-1 text-[12.5px] leading-relaxed font-medium text-slate-500">
                    遇到有线网口不通、SIM 卡（广电/物联网/漫游卡）拒接或断电异常时，可一键导出加密诊断包（含当前交换机/PHY 寄存器、3GPP 拒接码及最近多次开关机历史快照）并发送给技术支持分析；Wi-Fi 密码与隐私配置已自动脱敏。
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={busySys}
                    onClick={handleExportDiag}
                    className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-2.5 text-[13px] font-extrabold text-white shadow-xs transition hover:opacity-95 disabled:opacity-60"
                  >
                    <Download
                      className={`h-4 w-4 ${
                        busySysSub === "export_diag" ? "animate-bounce" : ""
                      }`}
                    />
                    <span>
                      {busySysSub === "export_diag"
                        ? "正在采集并加密打包..."
                        : "生成并下载诊断包 (.air6diag)"}
                    </span>
                  </button>
                </div>
              </div>

              {diagExport && (
                <div className="mt-4 rounded-xl border border-indigo-100 bg-slate-50/85 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/75 pb-2.5">
                    <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span className="font-mono font-extrabold text-slate-900">
                        {diagExport.filename}
                      </span>
                      <span className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-600">
                        {formatBytes(diagExport.size)} · {diagExport.exportedAt}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          triggerTextFileDownload(
                            diagExport.filename,
                            diagExport.content
                          )
                        }
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[12px] font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>重新下载文件</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyTextCompat(diagExport.content);
                          showToast(
                            ok
                              ? "已复制加密诊断文本，可直接粘贴到微信发送给技术支持"
                              : "浏览器限制复制，请直接发送已下载的 .air6diag 文件",
                            ok ? "ok" : "err"
                          );
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[12px] font-extrabold text-indigo-700 hover:bg-indigo-100"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>复制诊断密文 (微信直发)</span>
                      </button>
                    </div>
                  </div>

                  <div className="mt-2.5 grid grid-cols-1 gap-2 text-[12px] sm:grid-cols-2">
                    <div className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-1.5">
                      <span className="shrink-0 font-semibold text-slate-500">
                        有线交换机自检
                      </span>
                      <span className="truncate font-mono font-bold text-slate-800">
                        {diagExport.summary.lan}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-1.5">
                      <span className="shrink-0 font-semibold text-slate-500">
                        SIM 与驻网状态
                      </span>
                      <span className="truncate font-bold text-slate-800">
                        {diagExport.summary.sim}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-1.5">
                      <span className="shrink-0 font-semibold text-slate-500">
                        蜂窝数据承载
                      </span>
                      <span className="truncate font-mono font-bold text-slate-800">
                        {diagExport.summary.wan}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-1.5">
                      <span className="shrink-0 font-semibold text-slate-500">
                        跨重启历史快照
                      </span>
                      <span className="font-mono font-bold text-indigo-700">
                        已记录 {diagExport.summary.bootSnapshots} 次启动现场
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
