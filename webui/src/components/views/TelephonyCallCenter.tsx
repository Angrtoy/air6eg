"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Delete,
  Ear,
  EarOff,
  ExternalLink,
  GitMerge,
  Headphones,
  History,
  Lock,
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  PhoneOff,
  PhoneOutgoing,
  Radio,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Volume2,
  VolumeX,
  Waves,
} from "lucide-react";
import {
  fetchAir6TelephonyStatus,
  getVoiceStreamEndpoint,
  INITIAL_TELEPHONY_STATUS,
  postAir6Api,
  type Air6Modem,
  type Air6TelephonyStatus,
} from "@/lib/air6Api";
import { useConsoleStore } from "@/store/useConsoleStore";

const DIAL_KEYS: { digit: string; sub: string }[] = [
  { digit: "1", sub: "VOICEMAIL" },
  { digit: "2", sub: "ABC" },
  { digit: "3", sub: "DEF" },
  { digit: "4", sub: "GHI" },
  { digit: "5", sub: "JKL" },
  { digit: "6", sub: "MNO" },
  { digit: "7", sub: "PQRS" },
  { digit: "8", sub: "TUV" },
  { digit: "9", sub: "WXYZ" },
  { digit: "*", sub: "TONE" },
  { digit: "0", sub: "+" },
  { digit: "#", sub: "SEND" },
];

const QUICK_SERVICE_NUMS = [
  { label: "移动客服", num: "10086" },
  { label: "联通客服", num: "10010" },
  { label: "电信客服", num: "10000" },
  { label: "广电客服", num: "10099" },
];

const DTMF_FREQS: Record<string, [number, number]> = {
  "1": [697, 1209],
  "2": [697, 1336],
  "3": [697, 1477],
  "4": [770, 1209],
  "5": [770, 1336],
  "6": [770, 1477],
  "7": [852, 1209],
  "8": [852, 1336],
  "9": [852, 1477],
  "*": [941, 1209],
  "0": [941, 1336],
  "#": [941, 1477],
};

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext || w.webkitAudioContext || null;
}

export function TelephonyCallCenter({
  modem,
  onModemRefresh,
}: {
  modem: Air6Modem;
  onModemRefresh: (forceModem?: boolean) => Promise<unknown>;
}) {
  const { showToast } = useConsoleStore();

  const [tel, setTel] = useState<Air6TelephonyStatus>(INITIAL_TELEPHONY_STATUS);
  const [loaded, setLoaded] = useState(false);
  const [dialNumber, setDialNumber] = useState("");
  const [imsApnInput, setImsApnInput] = useState("ims");
  const [resetRadioWithIms, setResetRadioWithIms] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Real-time Browser <-> Router WebAudio Transceiver States
  const [isSecureCtx, setIsSecureCtx] = useState(true);
  const [speakerEnabled, setSpeakerEnabled] = useState(true);
  const [dlStreaming, setDlStreaming] = useState(false);
  const [micStreaming, setMicStreaming] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [speakerBoost, setSpeakerBoost] = useState<number>(1.5);
  const [rxLevel, setRxLevel] = useState<number>(0);
  const [txLevel, setTxLevel] = useState<number>(0);

  // WebAudio & Stream Refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const dlGainRef = useRef<GainNode | null>(null);
  const dlAbortRef = useRef<AbortController | null>(null);
  const nextPlayTimeRef = useRef<number>(0);

  const micStreamRef = useRef<MediaStream | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const micProcRef = useRef<ScriptProcessorNode | null>(null);
  const micSilentGainRef = useRef<GainNode | null>(null);
  const ulQueueRef = useRef<number[]>([]);
  const ulInFlightRef = useRef<boolean>(false);

  const telRef = useRef<Air6TelephonyStatus>(INITIAL_TELEPHONY_STATUS);
  telRef.current = tel;
  const boostRef = useRef<number>(speakerBoost);
  boostRef.current = speakerBoost;

  useEffect(() => {
    if (typeof window !== "undefined") {
      setIsSecureCtx(Boolean(window.isSecureContext));
    }
  }, []);

  const ensureAudioContext = useCallback((): AudioContext | null => {
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;
    let ctx = audioCtxRef.current;
    if (!ctx || ctx.state === "closed") {
      ctx = new Ctor();
      audioCtxRef.current = ctx;
      const gain = ctx.createGain();
      gain.connect(ctx.destination);
      dlGainRef.current = gain;
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    if (dlGainRef.current) {
      const volRatio = Math.max(0.2, (telRef.current.volumeLevel || 5) / 5);
      dlGainRef.current.gain.value = telRef.current.dlMuted
        ? 0
        : Math.min(3.5, volRatio * boostRef.current);
    }
    return ctx;
  }, []);

  // Keep WebAudio speaker gain synced with volumeLevel, dlMuted & speakerBoost
  useEffect(() => {
    const gain = dlGainRef.current;
    const ctx = audioCtxRef.current;
    if (gain && ctx && ctx.state !== "closed") {
      const volRatio = Math.max(0.2, (tel.volumeLevel || 5) / 5);
      const target =
        tel.dlMuted || !speakerEnabled
          ? 0
          : Math.min(3.5, volRatio * speakerBoost);
      gain.gain.setTargetAtTime(target, ctx.currentTime, 0.02);
    }
  }, [tel.volumeLevel, tel.dlMuted, speakerBoost, speakerEnabled]);

  const playLocalDtmfTone = useCallback(
    (digit: string) => {
      const pair = DTMF_FREQS[digit];
      if (!pair) return;
      const ctx = ensureAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g = ctx.createGain();
      osc1.type = "sine";
      osc2.type = "sine";
      osc1.frequency.setValueAtTime(pair[0], now);
      osc2.frequency.setValueAtTime(pair[1], now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(0.12, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc1.connect(g);
      osc2.connect(g);
      g.connect(ctx.destination);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.12);
      osc2.stop(now + 0.12);
    },
    [ensureAudioContext]
  );

  const playLocalTestChime = useCallback(() => {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5 -> E5 -> G5 crisp chime
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.13;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.exponentialRampToValueAtTime(0.22, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  }, [ensureAudioContext]);

  // Gentle browser ringtone when an incoming MT call is ringing
  useEffect(() => {
    if (!tel.hasIncoming || !speakerEnabled) return;
    const playRingBurst = () => {
      const ctx = audioCtxRef.current;
      if (!ctx || ctx.state !== "running") return;
      const now = ctx.currentTime;
      [0, 0.32].forEach((offset) => {
        const o1 = ctx.createOscillator();
        const o2 = ctx.createOscillator();
        const g = ctx.createGain();
        o1.frequency.setValueAtTime(440, now + offset);
        o2.frequency.setValueAtTime(480, now + offset);
        g.gain.setValueAtTime(0.001, now + offset);
        g.gain.exponentialRampToValueAtTime(0.14, now + offset + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.24);
        o1.connect(g);
        o2.connect(g);
        g.connect(ctx.destination);
        o1.start(now + offset);
        o2.start(now + offset);
        o1.stop(now + offset + 0.25);
        o2.stop(now + offset + 0.25);
      });
    };
    playRingBurst();
    const timer = setInterval(playRingBurst, 2400);
    return () => clearInterval(timer);
  }, [tel.hasIncoming, speakerEnabled]);

  const stopDownlinkStream = useCallback(() => {
    if (dlAbortRef.current) {
      dlAbortRef.current.abort();
      dlAbortRef.current = null;
    }
    setDlStreaming(false);
    setRxLevel(0);
  }, []);

  const stopMicUplink = useCallback(() => {
    if (micProcRef.current) {
      micProcRef.current.onaudioprocess = null;
      try {
        micProcRef.current.disconnect();
      } catch {
        // ignore
      }
      micProcRef.current = null;
    }
    if (micSourceRef.current) {
      try {
        micSourceRef.current.disconnect();
      } catch {
        // ignore
      }
      micSourceRef.current = null;
    }
    if (micSilentGainRef.current) {
      try {
        micSilentGainRef.current.disconnect();
      } catch {
        // ignore
      }
      micSilentGainRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    ulQueueRef.current = [];
    setMicStreaming(false);
    setTxLevel(0);
  }, []);

  const startDownlinkStream = useCallback(() => {
    if (dlAbortRef.current) return;
    const ctx = ensureAudioContext();
    if (!ctx || !dlGainRef.current) return;

    const ctrl = new AbortController();
    dlAbortRef.current = ctrl;
    setDlStreaming(true);
    nextPlayTimeRef.current = 0;

    (async () => {
      try {
        const res = await fetch(getVoiceStreamEndpoint("dl"), {
          method: "GET",
          signal: ctrl.signal,
          cache: "no-store",
        });
        if (!res.ok || !res.body) {
          throw new Error(`HTTP ${res.status}`);
        }
        const reader = res.body.getReader();
        let carryByte: number | null = null;

        while (!ctrl.signal.aborted) {
          const { done, value } = await reader.read();
          if (done || !value || value.byteLength === 0) break;

          let bytes = value;
          if (carryByte !== null) {
            const merged = new Uint8Array(1 + value.byteLength);
            merged[0] = carryByte;
            merged.set(value, 1);
            bytes = merged;
            carryByte = null;
          }
          if (bytes.byteLength % 2 === 1) {
            carryByte = bytes[bytes.byteLength - 1];
            bytes = bytes.subarray(0, bytes.byteLength - 1);
          }
          const sampleCount = bytes.byteLength >> 1;
          if (sampleCount <= 0) continue;

          if (ctx.state === "suspended") {
            ctx.resume().catch(() => {});
          }

          const audioBuf = ctx.createBuffer(1, sampleCount, 16000);
          const channel = audioBuf.getChannelData(0);
          const view = new DataView(
            bytes.buffer,
            bytes.byteOffset,
            bytes.byteLength
          );

          let sumSq = 0;
          for (let i = 0; i < sampleCount; i++) {
            const s16 = view.getInt16(i * 2, true);
            const f32 = s16 / 32768;
            channel[i] = f32;
            sumSq += f32 * f32;
          }
          const rms = Math.sqrt(sumSq / sampleCount);
          const pct = Math.min(100, Math.round(rms * 420));
          setRxLevel(pct);

          const now = ctx.currentTime;
          if (
            nextPlayTimeRef.current < now + 0.008 ||
            nextPlayTimeRef.current > now + 0.34
          ) {
            nextPlayTimeRef.current = now + 0.055;
          }

          const src = ctx.createBufferSource();
          src.buffer = audioBuf;
          src.connect(dlGainRef.current!);
          src.start(nextPlayTimeRef.current);
          nextPlayTimeRef.current += audioBuf.duration;
        }
      } catch {
        // Stream aborted or disconnected cleanly
      } finally {
        if (dlAbortRef.current === ctrl) {
          dlAbortRef.current = null;
          setDlStreaming(false);
          setRxLevel(0);
        }
      }
    })();
  }, [ensureAudioContext]);

  const startMicUplink = useCallback(async () => {
    if (micStreamRef.current) return;
    if (
      typeof window === "undefined" ||
      !window.isSecureContext ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setMicError("浏览器要求 HTTPS 安全连接才允许调用麦克风");
      return;
    }

    const ctx = ensureAudioContext();
    if (!ctx) return;

    try {
      setMicError(null);
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      if (telRef.current.activeCallCount <= 0 && !telRef.current.speechOn) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      micStreamRef.current = stream;
      const source = ctx.createMediaStreamSource(stream);
      const proc = ctx.createScriptProcessor(2048, 1, 1);
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;

      micSourceRef.current = source;
      micProcRef.current = proc;
      micSilentGainRef.current = silentGain;
      ulQueueRef.current = [];

      const inRate = ctx.sampleRate || 48000;
      const ratio = inRate / 16000;

      proc.onaudioprocess = (ev: AudioProcessingEvent) => {
        if (telRef.current.ulMuted) {
          setTxLevel(0);
          return;
        }
        const input = ev.inputBuffer.getChannelData(0);
        const outLen = Math.floor(input.length / ratio);
        if (outLen <= 0) return;

        let sumSq = 0;
        const q = ulQueueRef.current;
        for (let i = 0; i < outLen; i++) {
          const start = Math.floor(i * ratio);
          const end = Math.min(input.length, Math.floor((i + 1) * ratio));
          let acc = 0;
          let cnt = 0;
          for (let j = start; j < end; j++) {
            acc += input[j];
            cnt++;
          }
          const sample = cnt > 0 ? acc / cnt : input[start] || 0;
          const clamped = Math.max(-1, Math.min(1, sample));
          sumSq += clamped * clamped;
          const s16 =
            clamped < 0
              ? Math.round(clamped * 32768)
              : Math.round(clamped * 32767);
          q.push(s16);
        }

        const rms = Math.sqrt(sumSq / outLen);
        setTxLevel(Math.min(100, Math.round(rms * 460)));

        // Cap buffered mic samples at 200ms (3200 samples) so latency stays ultra-low
        if (q.length > 3200) {
          q.splice(0, q.length - 3200);
        }

        // Send in ~80ms+ (1280+ samples) chunks with single in-flight guard
        if (q.length >= 1280 && !ulInFlightRef.current) {
          const take = q.splice(0, q.length);
          const buf = new ArrayBuffer(take.length * 2);
          const dv = new DataView(buf);
          for (let k = 0; k < take.length; k++) {
            dv.setInt16(k * 2, take[k], true);
          }
          ulInFlightRef.current = true;
          fetch(getVoiceStreamEndpoint("ul"), {
            method: "POST",
            headers: { "Content-Type": "application/octet-stream" },
            body: buf,
            cache: "no-store",
          })
            .catch(() => {})
            .finally(() => {
              ulInFlightRef.current = false;
            });
        }
      };

      source.connect(proc);
      proc.connect(silentGain);
      silentGain.connect(ctx.destination);
      setMicStreaming(true);
    } catch (err) {
      setMicError(
        err instanceof Error
          ? `麦克风未授权或不可用 (${err.message})`
          : "浏览器麦克风未授权"
      );
      setMicStreaming(false);
    }
  }, [ensureAudioContext]);

  // Auto-bridge browser speaker & mic when call becomes active, and release when call ends
  useEffect(() => {
    const callLive = tel.activeCallCount > 0 && !tel.hasIncoming;
    if (callLive) {
      if (speakerEnabled && !dlAbortRef.current) {
        startDownlinkStream();
      }
      if (isSecureCtx && !micStreamRef.current && !micError) {
        startMicUplink();
      }
    } else if (tel.activeCallCount === 0) {
      const hadStream =
        dlAbortRef.current !== null || micStreamRef.current !== null;
      stopDownlinkStream();
      stopMicUplink();
      setMicError(null);
      if (hadStream) {
        fetch(getVoiceStreamEndpoint("stop"), {
          method: "POST",
          cache: "no-store",
        }).catch(() => {});
      }
    }
  }, [
    tel.activeCallCount,
    tel.hasIncoming,
    speakerEnabled,
    isSecureCtx,
    micError,
    startDownlinkStream,
    startMicUplink,
    stopDownlinkStream,
    stopMicUplink,
  ]);

  // Cleanup all streams & AudioContext on unmount
  useEffect(() => {
    return () => {
      stopDownlinkStream();
      stopMicUplink();
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopDownlinkStream, stopMicUplink]);

  const syncStatus = useCallback(
    async (silent = false) => {
      if (!silent) setBusyAction("refresh_status");
      try {
        const fresh = await fetchAir6TelephonyStatus();
        setTel(fresh);
        if (!loaded && fresh.imsApn) {
          setImsApnInput(fresh.imsApn);
        }
        setLoaded(true);
        if (!silent) {
          showToast(
            fresh.activeCallCount > 0
              ? `通话状态已同步：当前活跃通话 ${fresh.activeCallCount} 路`
              : `通话状态查询成功：当前空闲 (${fresh.callStatusRaw})`
          );
        }
      } catch (err) {
        if (!silent) {
          showToast(
            err instanceof Error ? err.message : "读取语音状态失败",
            "err"
          );
        }
      } finally {
        if (!silent) setBusyAction(null);
      }
    },
    [loaded, showToast]
  );

  useEffect(() => {
    syncStatus(true);
    const timer = setInterval(() => {
      syncStatus(true);
    }, 2000);
    return () => clearInterval(timer);
  }, [syncStatus]);

  const runTelephonyAction = async (
    subAction: string,
    extra: Record<string, unknown> = {},
    alsoRefreshModem = false
  ) => {
    setBusyAction(subAction);
    try {
      const res = await postAir6Api<{ telephony?: Air6TelephonyStatus }>({
        action: "telephony_action",
        subAction,
        ...extra,
      });
      if (res.telephony) {
        setTel({
          ...INITIAL_TELEPHONY_STATUS,
          ...res.telephony,
          activeCalls: Array.isArray(res.telephony.activeCalls)
            ? res.telephony.activeCalls
            : [],
          history: Array.isArray(res.telephony.history)
            ? res.telephony.history
            : [],
        });
      } else {
        await syncStatus(true);
      }
      if (alsoRefreshModem) {
        onModemRefresh(false);
      }
      showToast(res.message || "操作已生效");
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : "操作未生效", "err");
      await syncStatus(true);
      return false;
    } finally {
      setBusyAction(null);
    }
  };

  const handleDialSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = dialNumber.trim();
    if (!clean) {
      showToast("请先输入需要呼叫的电话号码", "err");
      return;
    }
    // Unlock WebAudio synchronously inside user gesture so browser speaker plays immediately
    ensureAudioContext();
    setSpeakerEnabled(true);
    const ok = await runTelephonyAction("dial", { phone: clean });
    if (ok) {
      startDownlinkStream();
      if (isSecureCtx) {
        startMicUplink();
      }
    }
  };

  const handleAnswerCall = async (
    sub: "accept_ringing" | "accept_waiting"
  ) => {
    ensureAudioContext();
    setSpeakerEnabled(true);
    const ok = await runTelephonyAction(sub);
    if (ok) {
      startDownlinkStream();
      if (isSecureCtx) {
        startMicUplink();
      }
    }
  };

  const handleKeypadPress = async (digit: string) => {
    playLocalDtmfTone(digit);
    setDialNumber((prev) => `${prev}${digit}`);
    if (tel.activeCallCount > 0) {
      await runTelephonyAction("send_dtmf", { digit });
    }
  };

  const handlePlayTestTone = async () => {
    playLocalTestChime();
    await runTelephonyAction("play_tone");
  };

  const handleSwitchHttps = () => {
    if (typeof window === "undefined") return;
    const target = `https://${window.location.hostname}${window.location.pathname}${window.location.search}${window.location.hash}`;
    window.location.href = target;
  };

  return (
    <div className="flex flex-col gap-5">
      {/* =====================================================================
          TOP 4 VOICE & IMS KPI CARDS
         ===================================================================== */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Live Call State */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4.5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[12px] font-bold text-slate-500">
              实时语音通话状态
            </span>
            <span
              className={`shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-extrabold ${
                tel.hasIncoming
                  ? "animate-pulse bg-amber-100 text-amber-800"
                  : tel.activeCallCount > 0
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-slate-100 text-slate-600"
              }`}
            >
              {tel.hasIncoming
                ? "来电振铃"
                : tel.activeCallCount > 0
                  ? `${tel.activeCallCount} 路通话中`
                  : "空闲待机"}
            </span>
          </div>
          <div className="mt-2 font-mono text-[20px] font-black tracking-tight text-slate-900">
            {tel.activeCalls[0]?.stateLabel || "0 路活跃呼叫"}
          </div>
          <div className="mt-1.5 truncate font-mono text-[11.5px] font-medium text-slate-400">
            底层状态: {tel.callStatusRaw}
          </div>
        </div>

        {/* Card 2: IMS (VoNR / VoLTE) Registration */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4.5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[12px] font-bold text-slate-500">
              IMS 语音承载 (VoNR / VoLTE)
            </span>
            <span
              className={`shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-extrabold ${
                tel.imsRegistered
                  ? "bg-emerald-100 text-emerald-700"
                  : tel.imsEnabled
                    ? "bg-amber-100 text-amber-700"
                    : "bg-slate-100 text-slate-600"
              }`}
            >
              {tel.imsRegistered
                ? "IMS 已注册"
                : tel.imsEnabled
                  ? "待注册"
                  : "已关闭"}
            </span>
          </div>
          <div className="mt-2 text-[19px] font-black tracking-tight text-slate-900">
            {tel.imsRegistered ? "5G VoNR 高清可用" : "纯数据承载模式"}
          </div>
          <div className="mt-1.5 truncate text-[11.5px] font-medium text-slate-500">
            IMS 配置: {tel.imsModeText} · APN: {tel.imsApn}
          </div>
        </div>

        {/* Card 3: Browser <-> Baseband 16kHz Live WebAudio Bridge */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4.5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[12px] font-bold text-slate-500">
              网页实时语音流桥接
            </span>
            <span
              className={`shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-extrabold ${
                dlStreaming
                  ? "bg-emerald-100 text-emerald-700"
                  : tel.speechOn
                    ? "bg-indigo-100 text-indigo-700"
                    : "bg-slate-100 text-slate-600"
              }`}
            >
              {dlStreaming
                ? "16kHz 实时收听中"
                : tel.speechOn
                  ? "硬件矩阵已开启"
                  : "呼叫自动接通"}
            </span>
          </div>
          <div className="mt-2 text-[19px] font-black tracking-tight text-slate-900">
            {dlStreaming
              ? micStreaming
                ? "双向高清对讲中"
                : "网页听筒外放中"
              : "浏览器直连听筒"}
          </div>
          <div className="mt-1.5 truncate font-mono text-[11.5px] font-medium text-slate-500">
            AFE 矩阵:{" "}
            <span
              className={
                tel.speechDaemonRunning ? "text-emerald-600" : "text-rose-600"
              }
            >
              {tel.speechDaemonRunning ? "PCM_2 DMA 就绪" : "服务未就绪"}
            </span>
          </div>
        </div>

        {/* Card 4: Volume & Microphone Mute */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4.5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[12px] font-bold text-slate-500">
              送话麦克风与通话增益
            </span>
            <span
              className={`shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-extrabold ${
                tel.ulMuted
                  ? "bg-rose-100 text-rose-700"
                  : micStreaming
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-slate-100 text-slate-600"
              }`}
            >
              {tel.ulMuted
                ? "已静音"
                : micStreaming
                  ? "麦克风送话中"
                  : isSecureCtx
                    ? "待机就绪"
                    : "仅听筒/DTMF"}
            </span>
          </div>
          <div className="mt-2 font-mono text-[20px] font-black tracking-tight text-slate-900 tabular-nums">
            音量 {tel.volumeLevel} / 7 档
          </div>
          <div className="mt-1.5 text-[11.5px] font-medium text-slate-500">
            听筒放大: {Math.round(speakerBoost * 100)}% ·{" "}
            {tel.dlMuted ? "下行静音" : "16kHz 宽带"}
          </div>
        </div>
      </section>

      {/* =====================================================================
          MAIN 2-COLUMN VOICE CONSOLE (DIALER + WEBAUDIO/IMS/CALL LOG)
         ===================================================================== */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.06fr_1fr]">
        {/* LEFT COLUMN: Interactive Dialpad + MO/MT/Multi-Party Call Controls */}
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-nowrap">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm">
                  <PhoneCall className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-[16.5px] font-extrabold text-slate-900">
                    主叫拨号盘与实时网页软电话
                  </h3>
                  <p className="truncate text-[12px] font-medium text-slate-500">
                    拨号接通自动由电脑/手机扬声器播放语音，按键实时发送 DTMF
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => syncStatus(false)}
                disabled={busyAction !== null}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[12px] font-bold whitespace-nowrap text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    busyAction === "refresh_status" ? "animate-spin" : ""
                  }`}
                />
                <span>查询通话状态</span>
              </button>
            </div>

            {/* Active Call Banner (rendered immediately when calls exist) */}
            {tel.activeCalls.length > 0 && (
              <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-extrabold text-emerald-800">
                    正在进行的通话会话 ({tel.activeCalls.length})
                  </span>
                  {!dlStreaming && speakerEnabled && (
                    <button
                      type="button"
                      onClick={() => {
                        ensureAudioContext();
                        startDownlinkStream();
                        if (isSecureCtx) startMicUplink();
                      }}
                      className="cursor-pointer rounded-lg bg-emerald-600 px-2.5 py-1 text-[11.5px] font-extrabold text-white shadow-2xs hover:bg-emerald-700"
                    >
                      点击恢复网页听筒播放
                    </button>
                  )}
                </div>
                {tel.activeCalls.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-xl bg-white px-3.5 py-2.5 shadow-2xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-500" />
                      <span className="font-mono text-[15px] font-black text-slate-900">
                        {c.number}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-600">
                        {c.direction === "MT" ? "来电 MT" : "呼出 MO"}
                      </span>
                      {c.multiparty && (
                        <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[11px] font-bold text-indigo-700">
                          多方会议
                        </span>
                      )}
                    </div>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[12px] font-extrabold text-emerald-800">
                      {c.stateLabel}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Number Input Display */}
            <form onSubmit={handleDialSubmit} className="mt-4">
              <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50/90 px-3.5 py-2.5 focus-within:border-indigo-500 focus-within:bg-white">
                <input
                  type="text"
                  value={dialNumber}
                  onChange={(e) => setDialNumber(e.target.value)}
                  placeholder="输入电话号码，例如 10010 / 10086 或手机号..."
                  className="min-w-0 flex-1 bg-transparent font-mono text-[19px] font-black tracking-wide text-slate-900 outline-none placeholder:font-sans placeholder:text-[13.5px] placeholder:font-medium placeholder:tracking-normal placeholder:text-slate-400"
                />
                {dialNumber && (
                  <button
                    type="button"
                    onClick={() => setDialNumber((p) => p.slice(0, -1))}
                    onDoubleClick={() => setDialNumber("")}
                    className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
                    title="退格（双击清空）"
                  >
                    <Delete className="h-4.5 w-4.5" />
                  </button>
                )}
              </div>

              {/* Quick Carrier Service Numbers */}
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[11.5px] font-bold text-slate-400">
                  快捷号码:
                </span>
                {QUICK_SERVICE_NUMS.map((item) => (
                  <button
                    key={item.num}
                    type="button"
                    onClick={() => {
                      ensureAudioContext();
                      setDialNumber(item.num);
                    }}
                    className="cursor-pointer rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-[12px] font-bold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50/60 hover:text-indigo-700"
                  >
                    {item.label}{" "}
                    <span className="font-mono text-indigo-600">{item.num}</span>
                  </button>
                ))}
                {dialNumber && (
                  <button
                    type="button"
                    onClick={() => setDialNumber("")}
                    className="ml-auto cursor-pointer text-[12px] font-bold text-slate-400 hover:text-rose-600"
                  >
                    清空输入
                  </button>
                )}
              </div>

              {/* 12-Key Numeric & DTMF Keypad */}
              <div className="mt-3.5 grid grid-cols-3 gap-2.5">
                {DIAL_KEYS.map((k) => (
                  <button
                    key={k.digit}
                    type="button"
                    onClick={() => handleKeypadPress(k.digit)}
                    className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-slate-200/85 bg-slate-50/75 py-2.5 transition hover:border-indigo-200 hover:bg-indigo-50/50 active:scale-[0.98]"
                  >
                    <span className="font-mono text-[19px] leading-none font-black text-slate-900">
                      {k.digit}
                    </span>
                    <span className="mt-1 font-mono text-[9.5px] font-bold tracking-widest text-slate-400">
                      {k.sub}
                    </span>
                  </button>
                ))}
              </div>

              {/* Primary Dial & Hangup Action Buttons */}
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-[1.35fr_1fr_1fr]">
                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-[14px] font-extrabold text-white shadow-[0_4px_12px_rgba(16,185,129,0.25)] transition hover:opacity-95 disabled:opacity-60"
                >
                  <Phone className="h-4 w-4" />
                  <span>
                    {busyAction === "dial" ? "正在发起呼叫..." : "立即拨号呼叫"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => runTelephonyAction("hangup_foreground")}
                  disabled={busyAction !== null}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[13px] font-extrabold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                >
                  <PhoneOff className="h-4 w-4" />
                  <span>挂断当前</span>
                </button>

                <button
                  type="button"
                  onClick={() => runTelephonyAction("hangup_all")}
                  disabled={busyAction !== null}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-rose-600 px-3 py-2.5 text-[13px] font-extrabold text-white transition hover:bg-rose-700 disabled:opacity-60"
                >
                  <PhoneOff className="h-4 w-4" />
                  <span>挂断全部</span>
                </button>
              </div>
            </form>

            {/* MT Incoming Answer + Multi-Party + Hardware Key/DTMF Detection */}
            <div className="mt-5 border-t border-slate-100 pt-4">
              <div className="mb-2.5 text-[12px] font-bold text-slate-500">
                被叫接听 (MT) · 多方通话 · 话机按键/DTMF 检测
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => handleAnswerCall("accept_ringing")}
                  disabled={busyAction !== null}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-[12.5px] font-bold text-emerald-800 transition hover:bg-emerald-100/80 disabled:opacity-60"
                >
                  <PhoneIncoming className="h-3.5 w-3.5" />
                  <span>接听振铃来电</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleAnswerCall("accept_waiting")}
                  disabled={busyAction !== null}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-2 text-[12.5px] font-bold text-sky-800 transition hover:bg-sky-100/80 disabled:opacity-60"
                >
                  <PhoneIncoming className="h-3.5 w-3.5" />
                  <span>接听等待来电</span>
                </button>

                <button
                  type="button"
                  onClick={() => runTelephonyAction("swap")}
                  disabled={busyAction !== null}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[12.5px] font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5 text-indigo-600" />
                  <span>保持/切换 (Swap)</span>
                </button>

                <button
                  type="button"
                  onClick={() => runTelephonyAction("merge")}
                  disabled={busyAction !== null}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[12.5px] font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
                >
                  <GitMerge className="h-3.5 w-3.5 text-indigo-600" />
                  <span>合并多方通话</span>
                </button>

                <button
                  type="button"
                  onClick={() => runTelephonyAction("detect_and_dial")}
                  disabled={busyAction !== null}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[12.5px] font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
                >
                  <PhoneOutgoing className="h-3.5 w-3.5 text-amber-600" />
                  <span>
                    {busyAction === "detect_and_dial"
                      ? "检测按键中..."
                      : "按键检测拨号"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => runTelephonyAction("dtmf_detect")}
                  disabled={busyAction !== null}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[12.5px] font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
                >
                  <Waves className="h-3.5 w-3.5 text-purple-600" />
                  <span>
                    {busyAction === "dtmf_detect"
                      ? "监听 DTMF 中..."
                      : "DTMF 双音检测"}
                  </span>
                </button>
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-[12px] font-medium text-slate-500">
            通话状态码定义:{" "}
            <span className="font-mono text-slate-700">
              0:通话中 · 1:保持 · 2:拨号中 · 3:对方振铃 · 4:外部来电 · 5:呼叫等待
            </span>
            {tel.lastDtmf ? ` · ${tel.lastDtmf}` : ""}
          </div>
        </section>

        {/* RIGHT COLUMN: WebAudio Softphone Transceiver + IMS Config + Call History */}
        <div className="flex flex-col gap-5">
          {/* Right Card 1: Real-Time Browser <-> Baseband Audio Transceiver & Volume */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2">
                <Headphones className="h-5 w-5 text-emerald-600" />
                <div>
                  <h3 className="text-[15.5px] font-extrabold text-slate-900">
                    浏览器实时听筒/麦克风与语音增益
                  </h3>
                  <p className="text-[12px] font-medium text-slate-500">
                    Air6 无外接电话线口，已通过 MT6990 AFE DMA 将 16kHz 语音实时串流至当前网页
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handlePlayTestTone}
                disabled={busyAction !== null}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[12px] font-extrabold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-60"
              >
                <Waves className="h-3.5 w-3.5" />
                <span>
                  {busyAction === "play_tone" ? "播放中..." : "播放测试提示音"}
                </span>
              </button>
            </div>

            {/* Live RX Speaker & TX Mic Level Meter Bars */}
            <div className="mt-3.5 grid grid-cols-1 gap-2.5 rounded-xl border border-slate-100 bg-slate-50/80 p-3 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between text-[11.5px] font-bold text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <Volume2 className="h-3.5 w-3.5 text-emerald-600" />
                    网页听筒下行 (RX)
                  </span>
                  <span className="font-mono text-[11px] text-emerald-700 tabular-nums">
                    {dlStreaming ? `实时播放 ${rxLevel}%` : "待机"}
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-100"
                    style={{ width: `${dlStreaming ? Math.max(4, rxLevel) : 0}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11.5px] font-bold text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <Mic className="h-3.5 w-3.5 text-indigo-600" />
                    网页麦克风上行 (TX)
                  </span>
                  <span className="font-mono text-[11px] text-indigo-700 tabular-nums">
                    {micStreaming
                      ? tel.ulMuted
                        ? "已静音"
                        : `拾音送话 ${txLevel}%`
                      : isSecureCtx
                        ? "呼叫时激活"
                        : "需 HTTPS"}
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-blue-500 transition-all duration-100"
                    style={{
                      width: `${
                        micStreaming && !tel.ulMuted ? Math.max(4, txLevel) : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* HTTP -> HTTPS One-Click Upgrade Prompt for Browser Microphone */}
            {!isSecureCtx && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-indigo-200/80 bg-indigo-50/65 px-3.5 py-2.5">
                <div className="flex items-start gap-2 text-[12px] font-semibold text-indigo-900">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                  <span>
                    当前 HTTP 访问已支持<strong>听筒实时收听与拨号盘按键音</strong>；如需使用电脑/手机麦克风双向说话，请切至内置 HTTPS。
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleSwitchHttps}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-[12px] font-extrabold text-white shadow-2xs transition hover:bg-indigo-700"
                >
                  <span>切换 HTTPS 开启麦克风</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {micError && isSecureCtx && (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-[12px] font-semibold text-amber-800">
                <span>{micError}</span>
                <button
                  type="button"
                  onClick={() => {
                    setMicError(null);
                    startMicUplink();
                  }}
                  className="shrink-0 cursor-pointer rounded-lg bg-amber-600 px-2.5 py-1 text-[11.5px] font-extrabold text-white"
                >
                  重新授权麦克风
                </button>
              </div>
            )}

            {/* Browser Speaker Toggle + Hardware Speech On/Off + UL/DL Mute */}
            <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <button
                type="button"
                onClick={() => {
                  ensureAudioContext();
                  const next = !speakerEnabled;
                  setSpeakerEnabled(next);
                  if (!next) {
                    stopDownlinkStream();
                  } else if (tel.activeCallCount > 0) {
                    startDownlinkStream();
                  }
                }}
                className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-[12px] font-extrabold transition ${
                  speakerEnabled
                    ? "border-emerald-200 bg-emerald-600 text-white"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {speakerEnabled ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
                <span>{speakerEnabled ? "网页听筒已开" : "开启网页听筒"}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  runTelephonyAction(tel.speechOn ? "speech_off" : "speech_on")
                }
                disabled={busyAction !== null}
                className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-[12px] font-extrabold transition ${
                  tel.speechOn
                    ? "border-indigo-200 bg-indigo-600 text-white"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <PhoneCall className="h-3.5 w-3.5" />
                <span>{tel.speechOn ? "PCM 通道已开" : "开启 PCM 通道"}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  runTelephonyAction(tel.ulMuted ? "unmute" : "mute")
                }
                disabled={busyAction !== null}
                className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-[12px] font-extrabold transition ${
                  tel.ulMuted
                    ? "border-rose-200 bg-rose-600 text-white"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {tel.ulMuted ? (
                  <MicOff className="h-3.5 w-3.5" />
                ) : (
                  <Mic className="h-3.5 w-3.5 text-emerald-600" />
                )}
                <span>{tel.ulMuted ? "取消静音" : "麦克风静音"}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  runTelephonyAction(tel.dlMuted ? "dl_unmute" : "dl_mute")
                }
                disabled={busyAction !== null}
                className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-[12px] font-extrabold transition ${
                  tel.dlMuted
                    ? "border-amber-200 bg-amber-600 text-white"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {tel.dlMuted ? (
                  <EarOff className="h-3.5 w-3.5" />
                ) : (
                  <Ear className="h-3.5 w-3.5 text-blue-600" />
                )}
                <span>{tel.dlMuted ? "恢复听筒" : "下行静音"}</span>
              </button>
            </div>

            {/* 1..7 Call Volume Level Selector + Speaker Boost */}
            <div className="mt-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[12px] font-bold text-slate-600">
                <span>通话语音音量 (SpeechVol 1 ~ 7 档)</span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11.5px] text-slate-400">网页外放增益:</span>
                  {[1.0, 1.5, 2.2].map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => {
                        ensureAudioContext();
                        setSpeakerBoost(b);
                      }}
                      className={`cursor-pointer rounded-md px-2 py-0.5 font-mono text-[11px] font-extrabold transition ${
                        speakerBoost === b
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {Math.round(b * 100)}%
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7].map((lvl) => {
                  const active = tel.volumeLevel === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => {
                        ensureAudioContext();
                        runTelephonyAction("set_volume", { volume: lvl });
                      }}
                      className={`cursor-pointer rounded-xl py-2 font-mono text-[13px] font-black transition ${
                        active
                          ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm"
                          : "border border-slate-200/80 bg-slate-50 text-slate-600 hover:border-indigo-200 hover:text-indigo-700"
                      }`}
                    >
                      {lvl}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Right Card 2: IMS (VoNR / VoLTE) Configuration */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-indigo-600" />
                <div>
                  <h3 className="text-[15.5px] font-extrabold text-slate-900">
                    IMS 高清语音承载配置 (VoNR / VoLTE)
                  </h3>
                  <p className="text-[12px] font-medium text-slate-500">
                    {tel.imsStatusText}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    runTelephonyAction("ims_toggle", { enabled: true }, true)
                  }
                  disabled={busyAction !== null}
                  className={`cursor-pointer rounded-lg px-3 py-1.5 text-[12px] font-extrabold transition ${
                    tel.imsEnabled
                      ? "bg-indigo-600 text-white shadow-2xs"
                      : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  开启 IMS
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runTelephonyAction("ims_toggle", { enabled: false }, true)
                  }
                  disabled={busyAction !== null}
                  className={`cursor-pointer rounded-lg px-3 py-1.5 text-[12px] font-extrabold transition ${
                    !tel.imsEnabled
                      ? "bg-slate-800 text-white shadow-2xs"
                      : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  关闭 IMS
                </button>
              </div>
            </div>

            <div className="mt-3.5 flex flex-col gap-2.5">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={imsApnInput}
                  onChange={(e) => setImsApnInput(e.target.value)}
                  placeholder="IMS 专用 APN（四网通用默认 ims）"
                  className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2 font-mono text-[13px] font-bold text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() =>
                    runTelephonyAction(
                      "ims_apn",
                      {
                        apn: imsApnInput.trim() || "ims",
                        resetRadio: resetRadioWithIms,
                      },
                      true
                    )
                  }
                  disabled={busyAction !== null}
                  className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-[12.5px] font-extrabold text-white transition hover:bg-slate-800 disabled:opacity-60"
                >
                  <Radio className="h-3.5 w-3.5" />
                  <span>
                    {busyAction === "ims_apn"
                      ? "正在下发配置..."
                      : "写入独立 IMS APN"}
                  </span>
                </button>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] font-semibold text-slate-600">
                <input
                  type="checkbox"
                  checked={resetRadioWithIms}
                  onChange={(e) => setResetRadioWithIms(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                />
                <span>
                  应用 IMS APN 时同步重注册基带附着（独立写入 IMS 通道，不修改数据上网 APN）
                </span>
              </label>

              {!tel.imsRegistered && (
                <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-[11.5px] font-medium text-amber-800">
                  当前 SIM 卡 ({modem.operator}) 处于纯数据附着状态；若使用的是物联网卡或未开通语音业务的纯流量卡，运营商核心网不会分配 IMS 语音会话。
                </div>
              )}
            </div>
          </section>

          {/* Right Card 3: Persistent Call History */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <History className="h-4.5 w-4.5 text-slate-600" />
                <h3 className="text-[15px] font-extrabold text-slate-900">
                  最近呼叫与来电记录 ({tel.history.length})
                </h3>
              </div>

              {tel.history.length > 0 && (
                <button
                  type="button"
                  onClick={() => runTelephonyAction("clear_history")}
                  disabled={busyAction !== null}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-bold text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>清空记录</span>
                </button>
              )}
            </div>

            <div className="mt-3 flex max-h-[190px] flex-col gap-2 overflow-y-auto pr-1">
              {tel.history.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-6 text-center text-[12.5px] font-medium text-slate-400">
                  暂无本地拨号或接听记录
                </div>
              ) : (
                tel.history.map((item) => {
                  const isFailed = item.status === "failed";
                  return (
                    <div
                      key={item.id}
                      onClick={() => setDialNumber(item.phone)}
                      className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2 transition hover:border-indigo-200 hover:bg-indigo-50/40"
                      title="点击填入拨号框"
                    >
                      <div className="flex items-center gap-2.5">
                        {isFailed ? (
                          <PhoneMissed className="h-4 w-4 text-rose-500" />
                        ) : item.direction === "MT" ? (
                          <PhoneIncoming className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <PhoneOutgoing className="h-4 w-4 text-indigo-600" />
                        )}
                        <div>
                          <div className="font-mono text-[13.5px] font-extrabold text-slate-900">
                            {item.phone}
                          </div>
                          <div className="text-[11px] font-medium text-slate-500">
                            {item.note || (isFailed ? "未接通" : "语音呼叫")}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] font-medium text-slate-400 tabular-nums">
                        {item.timeStr}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
