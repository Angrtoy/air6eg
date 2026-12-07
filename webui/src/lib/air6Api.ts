import { useConsoleStore } from "@/store/useConsoleStore";

export interface Air6Carrier {
  role: string;
  roleLabel: string;
  band: string;
  bandNum: number;
  freqDesc: string;
  bwMhz: number;
  arfcn: number;
  pci: number;
  mimo: string;
  rsrp: number;
  sinr: number;
  status: string;
  active: boolean;
}

export interface Air6Modem {
  operator: string;
  operatorShort: string;
  mccmnc: string;
  badge: string;
  signalBars: number;
  simReady: boolean;
  simPinLocked?: boolean;
  simPukLocked?: boolean;
  simStatus: string;
  radioOn: boolean;
  ratCode: number;
  ratCur: string;
  registered: boolean;
  roaming: boolean;
  dataRoaming: boolean;
  regStateText: string;
  imsOn: boolean;
  imsReg: boolean;
  imei: string;
  origImei?: string;
  iccid: string;
  imsi: string;
  apn: string;
  pdpType: string;
  sbpId: number;
  drdiSet: number;
  nl06Ok: boolean;
  nlcaOk: boolean;
  rsrp: number;
  sinr: number;
  rsrq: number;
  band: string;
  bandNum: number;
  bwMhz: number;
  arfcn: number;
  pci: number;
  tacHex: string;
  tacDec: number;
  cellHex: string;
  gnbId: number;
  caCount: number;
  caTotalBwMhz: number;
  carriers: Air6Carrier[];
  nrBandsLocked: string[];
  epbsehRaw: string;
  cellLocked: boolean;
  cellLockArfcn: string;
  cellLockPci: string;
  cellLockFreqOnly?: boolean;
  cellLockType?: number;
  cellLockBandNum?: number;
  cellLockPersist?: boolean;
  wanIface: string;
  wanIpv4: string;
  wanIpv6: string;
  wanMtu: number;
  dlMbps: number;
  ulMbps: number;
  peakDlMbps: number;
  peakUlMbps: number;
  rxGb: number;
  txGb: number;
  totalGb: number;
}

export interface Air6WifiBand {
  device: string;
  iface: string;
  enabled: boolean;
  ssid: string;
  key: string;
  encryption: string;
  channel: string;
  htmode: string;
  txpower: number;
  phyMbps: number;
  assocCount: number;
}

export interface Air6Wifi {
  mloEnabled: boolean;
  mloSsid: string;
  efuseMounted: boolean;
  maxPhyMbps: number;
  driver: {
    emlTransTo: string;
    t2lmNego: string;
    rekeyMeth: string;
    airtimeFairness: string;
  };
  bands: {
    b5g: Air6WifiBand;
    b24g: Air6WifiBand;
    b6g: Air6WifiBand;
  };
}

export interface Air6Client {
  id: string;
  kind: "iphone" | "ipad" | "macbook" | "nas";
  name: string;
  ip: string;
  mac: string;
  isWireless: boolean;
  iface: string;
  badge: string;
  badgeColor: string;
  phyTxMbps: number;
  phyRxMbps: number;
  rssi: string;
  isStatic: boolean;
  leaseMin: number;
}

export interface Air6MihomoCandidate {
  name: string;
  delay: number;
}

export interface Air6MihomoGroup {
  name: string;
  type: string;
  now: string;
  candidates: Air6MihomoCandidate[];
}

export interface Air6Mihomo {
  enabled: boolean;
  running: boolean;
  starting: boolean;
  mode: "rule" | "global" | "direct" | string;
  cnPort: number;
  secret: string;
  subName: string;
  subUrl: string;
  nodeCount: number;
  subUpdatedAt: string;
  subUsedGb: number;
  subTotalGb: number;
  subExpireStr: string;
  groups: Air6MihomoGroup[];
}

export interface Air6StaticLease {
  id: string;
  name: string;
  mac: string;
  ip: string;
}

export type Air6LanSpeedMode =
  | "auto"
  | "1000full"
  | "100full"
  | "100half"
  | "10full";

export interface Air6LanPortClient {
  name: string;
  ip: string;
  mac: string;
}

export interface Air6LanPort {
  id: number;
  name: string;
  swPort: number;
  enabled: boolean;
  linkUp: boolean;
  speedMbps: number;
  speedText: string;
  duplex: "full" | "half" | "none" | string;
  duplexText: string;
  cfgSpeed: Air6LanSpeedMode | string;
  flowCtrl: boolean;
  eee: boolean;
  txBytes: number;
  rxBytes: number;
  txPkts: number;
  rxPkts: number;
  rxCrcErr: number;
  dropPkts: number;
  bmcr: string;
  bmsr: string;
  adv: string;
  lpAdv: string;
  st1k?: string;
  peerDetected: boolean;
  healthLevel: "good" | "idle" | "warn" | "disabled" | "fault" | string;
  healthBadge: string;
  healthDetail: string;
  devices: Air6LanPortClient[];
}

export interface Air6SwitchInfo {
  present: boolean;
  chipModel: string;
  chipHealthy: boolean;
  afeCalibrated: boolean;
  afeReg: string;
  mfcReg: string;
  cpuPort: number;
  cpuLinkUp: boolean;
  sgmiiDuplexOk: boolean;
  sgmiiReg: string;
  vlan1Ports: string;
  ledEnabled: boolean;
}

export interface Air6Lan {
  ipaddr: string;
  netmask: string;
  dhcpIgnore: boolean;
  dhcpStart: number;
  dhcpLimit: number;
  dhcpLeasetime: string;
  ipv6Ra: boolean;
  dns1: string;
  dns2: string;
  staticLeases: Air6StaticLease[];
  switchInfo: Air6SwitchInfo;
  ports: Air6LanPort[];
}

export interface Air6PortForward {
  id: string;
  name: string;
  proto: string;
  srcDport: string;
  destIp: string;
  destPort: string;
  enabled: boolean;
}

export interface Air6Firewall {
  synFlood: boolean;
  dropInvalid: boolean;
  wanPing: boolean;
  flowOffloading: boolean;
  dmzIp: string;
  portForwards: Air6PortForward[];
}

export interface Air6System {
  distro: string;
  kernel: string;
  soc: string;
  activeSlot: string;
  uptimeStr: string;
  loadAvg: string;
  cpuPct: number;
  ramUsedMb: number;
  ramTotalMb: number;
  ramPct: number;
  overlayFreeText: string;
  watchdogRunning: boolean;
  engMaintOpen?: boolean;
  ownerMode?: boolean;
  hasAdminPassword?: boolean;
  unreadSms: number;
  temps: {
    socC: number;
    cpuC: number;
    modemC: number;
    paC: number;
    wifiC: number;
  };
}

export interface Air6SpeedPoint {
  time: string;
  dl: number;
  ul: number;
}

export interface Air6TrafficBucket {
  label: string;
  fullLabel: string;
  rxBytes: number;
  txBytes: number;
  totalBytes: number;
  peakDlMbps: number;
  peakUlMbps: number;
}

export interface Air6TrafficClientItem {
  name: string;
  ip: string;
  mac: string;
  isWireless: boolean;
  iface: string;
  conns: number;
  rxBytes: number;
  txBytes: number;
  totalBytes: number;
}

export interface Air6TrafficPlan {
  quotaGb: number;
  billingDay: number;
  warnPct: number;
  calibrated: boolean;
  cycleStart: string;
  cycleEnd: string;
  daysLeft: number;
  usedBytes: number;
  quotaBytes: number;
  remainBytes: number;
  usedPct: number;
  dailyAvailBytes: number;
  overLimit: boolean;
  nearLimit: boolean;
}

export interface Air6TrafficStats {
  dlMbps: number;
  ulMbps: number;
  peakDlMbps: number;
  peakUlMbps: number;
  peakAt: string;
  avgDlMbps: number;
  avgUlMbps: number;

  sessionRxBytes: number;
  sessionTxBytes: number;
  sessionTotalBytes: number;
  sessionDurationSec: number;

  todayRxBytes: number;
  todayTxBytes: number;
  todayTotalBytes: number;
  todayPeakDlMbps: number;
  yesterdayTotalBytes: number;

  monthRxBytes: number;
  monthTxBytes: number;
  monthTotalBytes: number;

  totalRxBytes: number;
  totalTxBytes: number;
  grandTotalBytes: number;
  sinceDate: string;

  interfaces: {
    wan: {
      iface: string;
      rxBytes: number;
      txBytes: number;
      rxPkts: number;
      txPkts: number;
    };
    wifi: {
      rxBytes: number;
      txBytes: number;
      rxPkts: number;
      txPkts: number;
    };
    lan: {
      rxBytes: number;
      txBytes: number;
      rxPkts: number;
      txPkts: number;
    };
  };

  connections: {
    total: number;
    max: number;
    tcp: number;
    udp: number;
    other: number;
  };
  topClients: Air6TrafficClientItem[];
  plan: Air6TrafficPlan;

  realtimeSeries: Air6SpeedPoint[];
  hourlySeries: Air6TrafficBucket[];
  dailySeries: Air6TrafficBucket[];
}

export interface Air6TelephonySummary {
  activeCallCount: number;
  hasIncoming: boolean;
  primaryStateLabel: string;
}

export interface Air6ActiveCall {
  id: number;
  direction: "MO" | "MT" | string;
  stateCode: number;
  stateLabel: string;
  number: string;
  multiparty: boolean;
}

export interface Air6CallHistoryItem {
  id: string;
  phone: string;
  direction: "MO" | "MT" | string;
  status: "dialed" | "answered" | "missed" | "failed" | string;
  note: string;
  timestamp: number;
  timeStr: string;
}

export interface Air6TelephonyStatus {
  imsEnabled: boolean;
  imsModeText: string;
  imsRegistered: boolean;
  imsStatusText: string;
  activeCallCount: number;
  hasIncoming: boolean;
  callResultCode: number;
  callStatusRaw: string;
  activeCalls: Air6ActiveCall[];
  speechDaemonRunning: boolean;
  speechOn: boolean;
  ulMuted: boolean;
  dlMuted: boolean;
  volumeLevel: number;
  imsApn: string;
  lastDtmf: string;
  lastDetect: string;
  history: Air6CallHistoryItem[];
}

export interface Air6Telemetry {
  ok: boolean;
  isLive: boolean;
  modem: Air6Modem;
  wifi: Air6Wifi;
  clients: Air6Client[];
  clientCounts: {
    total: number;
    wireless: number;
    wired: number;
  };
  mihomo: Air6Mihomo;
  lan: Air6Lan;
  firewall: Air6Firewall;
  system: Air6System;
  telephonySummary: Air6TelephonySummary;
  throughputHistory: Air6SpeedPoint[];
  traffic: Air6TrafficStats;
}

export interface Air6SmsMessage {
  id: number;
  type: "received" | "sent" | string;
  phone: string;
  timestamp: number;
  timeStr: string;
  read: boolean;
  text: string;
}

export interface Air6AntennaBranch {
  id: string;
  label: string;
  rsrp: number;
  sinr: number;
  rssi: number;
}

export interface Air6ScannedCell {
  key: string;
  act: number;
  rat: string;
  band: string;
  bandNum: number;
  freqMhz: number;
  bwMhz: number;
  layerTag: string;
  carrierOwner: string;
  is100M: boolean;
  arfcn: number;
  pci: number;
  cellHex: string;
  gnbId: number;
  tacHex: string;
  tacDec: number;
  plmn: string;
  rsrp?: number;
  rsrq?: number;
  sinr?: number;
  cqi?: number;
  ta?: number;
  role: string;
  isServing: boolean;
  isScc: boolean;
  isLocked: boolean;
  source: "live" | "probed" | "cached" | "history" | string;
  caHint?: string;
  coSiteCaReady?: boolean;
  measuredMbps?: number;
  qualityScore?: number;
  seenAt?: number;
}

export interface Air6CaSegment {
  band: string;
  detail: string;
  bwMhz: number;
  tone: "indigo" | "emerald" | "amber" | "sky" | string;
}

export interface Air6CarrierCaCombo {
  id: string;
  title: string;
  subtitle: string;
  ccLabel: string;
  caSupportType?: "hw_ca" | "dual_band" | string;
  totalBwMhz: number;
  peakGbps: string;
  preferredArfcn: number;
  requiredBands: string[];
  bandsReady: boolean;
  exactActive?: boolean;
  recommended: boolean;
  segments: Air6CaSegment[];
  desc: string;
}

export interface Air6CarrierCaProfile {
  id: "CMCC" | "CU" | "CT" | string;
  name: string;
  shortName: string;
  badge: string;
  isCurrentSim: boolean;
  combos: Air6CarrierCaCombo[];
}

export interface Air6ScanDiagnosis {
  level: "good" | "info" | "warn" | string;
  title: string;
  detail: string;
  suggestedAction: string;
}

export interface Air6CellScanResult {
  scannedAt: string;
  scanMode: "fast" | "deep" | string;
  probedArfcn?: number;
  simCarrierKey: string;
  totalCount: number;
  observedCount: number;
  historyCount: number;
  referenceCount: number;
  nrMaskKnown: boolean;
  nrMaskBands: string[];
  nrSelectableBands: string[];
  autoPrefer100m?: boolean;
  intraCount: number;
  interCount: number;
  lockActive: boolean;
  lockArfcn: number;
  lockPci: number;
  lockFreqOnly: boolean;
  lockType?: number;
  lockBandNum?: number;
  lockPersist?: boolean;
  diagnosis: Air6ScanDiagnosis;
  antennas: Air6AntennaBranch[];
  antennaSpreadDb: number;
  cells: Air6ScannedCell[];
  carrierMatrix: Air6CarrierCaProfile[];
}

function asArray<T>(val: unknown): T[] {
  if (Array.isArray(val)) return val as T[];
  return [];
}

const SESSION_STORAGE_KEY = "air6_console_sid";

export function getStoredSessionToken(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(SESSION_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function setStoredSessionToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token && token.length === 64) {
      window.localStorage.setItem(SESSION_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota/privacy errors
  }
}

function getSessionHeaders(extra?: Record<string, string>): Record<string, string> {
  const hdrs: Record<string, string> = { ...(extra || {}) };
  const sid = getStoredSessionToken();
  if (sid) {
    hdrs["X-Air6-Session"] = sid;
  }
  return hdrs;
}

export function calcImeiLuhnDigit(d14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    let n = Number(d14[i]) || 0;
    if (i % 2 === 1) {
      n *= 2;
      if (n >= 10) n -= 9;
    }
    sum += n;
  }
  return String((10 - (sum % 10)) % 10);
}

function getApiEndpoint(): string {
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1") {
      return "http://192.168.1.100/cgi-bin/air6-api";
    }
  }
  return "/cgi-bin/air6-api";
}

export function getVoiceStreamEndpoint(dir: "dl" | "ul" | "stop"): string {
  let prefix = "";
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1") {
      prefix = "http://192.168.1.100";
    }
  }
  const sid = getStoredSessionToken();
  const sidParam = sid ? `&sid=${encodeURIComponent(sid)}` : "";
  const suffix = dir === "dl" ? `&_t=${Date.now()}` : "";
  return `${prefix}/cgi-bin/air6-voice-stream?dir=${dir}${sidParam}${suffix}`;
}

export const INITIAL_TELEPHONY_STATUS: Air6TelephonyStatus = {
  imsEnabled: true,
  imsModeText: "同步中...",
  imsRegistered: false,
  imsStatusText: "正在同步 IMS 状态...",
  activeCallCount: 0,
  hasIncoming: false,
  callResultCode: 0,
  callStatusRaw: "result:0,count:0",
  activeCalls: [],
  speechDaemonRunning: true,
  speechOn: false,
  ulMuted: false,
  dlMuted: false,
  volumeLevel: 5,
  imsApn: "ims",
  lastDtmf: "",
  lastDetect: "",
  history: [],
};

export const INITIAL_TELEMETRY: Air6Telemetry = {
  ok: true,
  isLive: false,
  modem: {
    operator: "正在同步基带状态...",
    operatorShort: "同步中",
    mccmnc: "",
    badge: "同步中",
    signalBars: 0,
    simReady: false,
    simPinLocked: false,
    simPukLocked: false,
    simStatus: "正在检测...",
    radioOn: true,
    ratCode: 21,
    ratCur: "3/4/5G",
    registered: false,
    roaming: false,
    dataRoaming: true,
    regStateText: "正在读取基带注册状态...",
    imsOn: true,
    imsReg: false,
    imei: "",
    origImei: "",
    iccid: "",
    imsi: "",
    apn: "",
    pdpType: "IPV4V6",
    sbpId: 0,
    drdiSet: 8,
    nl06Ok: true,
    nlcaOk: true,
    rsrp: 0,
    sinr: 0.0,
    rsrq: 0.0,
    band: "--",
    bandNum: 0,
    bwMhz: 0,
    arfcn: 0,
    pci: 0,
    tacHex: "--",
    tacDec: 0,
    cellHex: "--",
    gnbId: 0,
    caCount: 0,
    caTotalBwMhz: 0,
    carriers: [],
    nrBandsLocked: ["N1", "N3", "N8", "N28", "N41", "N77", "N78", "N79"],
    epbsehRaw: '"00000002","00000080","0800008500000300","080000850000010000007000"',
    cellLocked: false,
    cellLockArfcn: "",
    cellLockPci: "",
    wanIface: "ccmni2",
    wanIpv4: "",
    wanIpv6: "",
    wanMtu: 1500,
    dlMbps: 0.0,
    ulMbps: 0.0,
    peakDlMbps: 0.0,
    peakUlMbps: 0.0,
    rxGb: 0.0,
    txGb: 0.0,
    totalGb: 0.0,
  },
  wifi: {
    mloEnabled: true,
    mloSsid: "AP_MTK_MLO",
    efuseMounted: true,
    maxPhyMbps: 2882,
    driver: {
      emlTransTo: "8",
      t2lmNego: "0",
      rekeyMeth: "DISABLE",
      airtimeFairness: "0",
    },
    bands: {
      b5g: {
        device: "MT7990_1_2",
        iface: "rai0",
        enabled: true,
        ssid: "AP_MTK_MLO",
        key: "",
        encryption: "sae-mixed",
        channel: "auto",
        htmode: "EHT160",
        txpower: 100,
        phyMbps: 2882,
        assocCount: 0,
      },
      b24g: {
        device: "MT7990_1_1",
        iface: "ra0",
        enabled: true,
        ssid: "AP_MTK_2.4G",
        key: "",
        encryption: "sae-mixed",
        channel: "auto",
        htmode: "EHT40",
        txpower: 100,
        phyMbps: 688,
        assocCount: 0,
      },
      b6g: {
        device: "MT7990_1_3",
        iface: "rax0",
        enabled: false,
        ssid: "AP_MTK_MT7990_6G",
        key: "",
        encryption: "sae",
        channel: "auto",
        htmode: "EHT160",
        txpower: 100,
        phyMbps: 2882,
        assocCount: 0,
      },
    },
  },
  clients: [],
  clientCounts: {
    total: 0,
    wireless: 0,
    wired: 0,
  },
  mihomo: {
    enabled: true,
    running: true,
    starting: false,
    mode: "rule",
    cnPort: 9090,
    secret: "admin",
    subName: "JMS_Sub",
    subUrl: "",
    nodeCount: 0,
    subUpdatedAt: "--",
    subUsedGb: 0,
    subTotalGb: 0,
    subExpireStr: "",
    groups: [],
  },
  lan: {
    ipaddr: "192.168.1.100",
    netmask: "255.255.255.0",
    dhcpIgnore: false,
    dhcpStart: 100,
    dhcpLimit: 150,
    dhcpLeasetime: "12h",
    ipv6Ra: true,
    dns1: "",
    dns2: "",
    staticLeases: [],
    switchInfo: {
      present: true,
      chipModel: "MediaTek MT7531AE (Rev 2)",
      chipHealthy: true,
      afeCalibrated: true,
      afeReg: "0x608",
      mfcReg: "0x3e2f",
      cpuPort: 6,
      cpuLinkUp: true,
      sgmiiDuplexOk: true,
      sgmiiReg: "0x31120009",
      vlan1Ports: "0 1 2 3 4 6",
      ledEnabled: true,
    },
    ports: [
      {
        id: 1,
        name: "LAN 1",
        swPort: 1,
        enabled: true,
        linkUp: false,
        speedMbps: 0,
        speedText: "未连接",
        duplex: "none",
        duplexText: "--",
        cfgSpeed: "auto",
        flowCtrl: true,
        eee: false,
        txBytes: 0,
        rxBytes: 0,
        txPkts: 0,
        rxPkts: 0,
        rxCrcErr: 0,
        dropPkts: 0,
        bmcr: "0x1140",
        bmsr: "0x7949",
        adv: "0xde1",
        lpAdv: "0x0",
        peerDetected: false,
        healthLevel: "idle",
        healthBadge: "芯片正常 · 未插线",
        healthDetail: "正在同步网口物理层与寄存器状态...",
        devices: [],
      },
      {
        id: 2,
        name: "LAN 2",
        swPort: 2,
        enabled: true,
        linkUp: false,
        speedMbps: 0,
        speedText: "未连接",
        duplex: "none",
        duplexText: "--",
        cfgSpeed: "auto",
        flowCtrl: true,
        eee: false,
        txBytes: 0,
        rxBytes: 0,
        txPkts: 0,
        rxPkts: 0,
        rxCrcErr: 0,
        dropPkts: 0,
        bmcr: "0x1140",
        bmsr: "0x7949",
        adv: "0xde1",
        lpAdv: "0x0",
        peerDetected: false,
        healthLevel: "idle",
        healthBadge: "芯片正常 · 未插线",
        healthDetail: "正在同步网口物理层与寄存器状态...",
        devices: [],
      },
    ],
  },
  firewall: {
    synFlood: true,
    dropInvalid: false,
    wanPing: false,
    flowOffloading: false,
    dmzIp: "",
    portForwards: [],
  },
  system: {
    distro: "SoftBank AirOS Pro 2.5",
    kernel: "Linux 5.15",
    soc: "MediaTek T830 (MT6990 四核 A55)",
    activeSlot: "Slot B",
    uptimeStr: "同步中",
    loadAvg: "0.10 / 0.10 / 0.10",
    cpuPct: 6.5,
    ramUsedMb: 620,
    ramTotalMb: 1702,
    ramPct: 36.4,
    overlayFreeText: "2.28 / 2.59 GB",
    watchdogRunning: true,
    engMaintOpen: true,
    ownerMode: true,
    hasAdminPassword: false,
    unreadSms: 0,
    temps: {
      socC: 47.0,
      cpuC: 46.5,
      modemC: 43.5,
      paC: 38.0,
      wifiC: 47.5,
    },
  },
  telephonySummary: {
    activeCallCount: 0,
    hasIncoming: false,
    primaryStateLabel: "空闲待机",
  },
  throughputHistory: [],
  traffic: {
    dlMbps: 0,
    ulMbps: 0,
    peakDlMbps: 0,
    peakUlMbps: 0,
    peakAt: "",
    avgDlMbps: 0,
    avgUlMbps: 0,
    sessionRxBytes: 0,
    sessionTxBytes: 0,
    sessionTotalBytes: 0,
    sessionDurationSec: 0,
    todayRxBytes: 0,
    todayTxBytes: 0,
    todayTotalBytes: 0,
    todayPeakDlMbps: 0,
    yesterdayTotalBytes: 0,
    monthRxBytes: 0,
    monthTxBytes: 0,
    monthTotalBytes: 0,
    totalRxBytes: 0,
    totalTxBytes: 0,
    grandTotalBytes: 0,
    sinceDate: "--",
    interfaces: {
      wan: { iface: "ccmni2", rxBytes: 0, txBytes: 0, rxPkts: 0, txPkts: 0 },
      wifi: { rxBytes: 0, txBytes: 0, rxPkts: 0, txPkts: 0 },
      lan: { rxBytes: 0, txBytes: 0, rxPkts: 0, txPkts: 0 },
    },
    connections: {
      total: 0,
      max: 65536,
      tcp: 0,
      udp: 0,
      other: 0,
    },
    topClients: [],
    plan: {
      quotaGb: 0,
      billingDay: 1,
      warnPct: 80,
      calibrated: false,
      cycleStart: "--",
      cycleEnd: "--",
      daysLeft: 30,
      usedBytes: 0,
      quotaBytes: 0,
      remainBytes: 0,
      usedPct: 0,
      dailyAvailBytes: 0,
      overLimit: false,
      nearLimit: false,
    },
    realtimeSeries: [],
    hourlySeries: [],
    dailySeries: [],
  },
};

export function normalizeTrafficStats(
  rawTraffic: unknown,
  modem: Air6Modem,
  fallbackHistory: Air6SpeedPoint[]
): Air6TrafficStats {
  const base = INITIAL_TELEMETRY.traffic;
  const t = (
    rawTraffic && typeof rawTraffic === "object" ? rawTraffic : {}
  ) as Record<string, unknown>;
  const hasNative = rawTraffic && typeof rawTraffic === "object" && "sessionTotalBytes" in t;

  const fallbackRx = Math.round((modem.rxGb || 0) * 1073741824);
  const fallbackTx = Math.round((modem.txGb || 0) * 1073741824);
  const fallbackTot = fallbackRx + fallbackTx;

  const rawIf = (
    t.interfaces && typeof t.interfaces === "object" ? t.interfaces : {}
  ) as Record<string, Record<string, unknown>>;
  const rawConn = (
    t.connections && typeof t.connections === "object" ? t.connections : {}
  ) as Record<string, unknown>;
  const rawPlan = (
    t.plan && typeof t.plan === "object" ? t.plan : {}
  ) as Record<string, unknown>;

  const rtSeries = asArray<Air6SpeedPoint>(t.realtimeSeries);

  return {
    ...base,
    ...(hasNative ? (t as Partial<Air6TrafficStats>) : {}),
    dlMbps: hasNative ? Number(t.dlMbps) || 0 : modem.dlMbps,
    ulMbps: hasNative ? Number(t.ulMbps) || 0 : modem.ulMbps,
    peakDlMbps: hasNative ? Number(t.peakDlMbps) || 0 : modem.peakDlMbps,
    peakUlMbps: hasNative ? Number(t.peakUlMbps) || 0 : modem.peakUlMbps,
    sessionRxBytes: hasNative ? Number(t.sessionRxBytes) || 0 : fallbackRx,
    sessionTxBytes: hasNative ? Number(t.sessionTxBytes) || 0 : fallbackTx,
    sessionTotalBytes: hasNative ? Number(t.sessionTotalBytes) || 0 : fallbackTot,
    todayRxBytes: hasNative ? Number(t.todayRxBytes) || 0 : fallbackRx,
    todayTxBytes: hasNative ? Number(t.todayTxBytes) || 0 : fallbackTx,
    todayTotalBytes: hasNative ? Number(t.todayTotalBytes) || 0 : fallbackTot,
    monthRxBytes: hasNative ? Number(t.monthRxBytes) || 0 : fallbackRx,
    monthTxBytes: hasNative ? Number(t.monthTxBytes) || 0 : fallbackTx,
    monthTotalBytes: hasNative ? Number(t.monthTotalBytes) || 0 : fallbackTot,
    totalRxBytes: hasNative ? Number(t.totalRxBytes) || 0 : fallbackRx,
    totalTxBytes: hasNative ? Number(t.totalTxBytes) || 0 : fallbackTx,
    grandTotalBytes: hasNative ? Number(t.grandTotalBytes) || 0 : fallbackTot,
    interfaces: {
      wan: {
        ...base.interfaces.wan,
        iface: modem.wanIface || "ccmni2",
        rxBytes: fallbackRx,
        txBytes: fallbackTx,
        ...(rawIf.wan || {}),
      },
      wifi: {
        ...base.interfaces.wifi,
        ...(rawIf.wifi || {}),
      },
      lan: {
        ...base.interfaces.lan,
        ...(rawIf.lan || {}),
      },
    },
    connections: {
      ...base.connections,
      ...(rawConn || {}),
    },
    topClients: asArray<Air6TrafficClientItem>(t.topClients),
    plan: {
      ...base.plan,
      usedBytes: hasNative ? Number(rawPlan.usedBytes) || 0 : fallbackTot,
      ...(rawPlan || {}),
    },
    realtimeSeries: rtSeries.length > 0 ? rtSeries : fallbackHistory,
    hourlySeries: asArray<Air6TrafficBucket>(t.hourlySeries),
    dailySeries: asArray<Air6TrafficBucket>(t.dailySeries),
  };
}

export async function fetchAir6Telemetry(forceModem = false): Promise<Air6Telemetry> {
  const base = getApiEndpoint();
  const qs = forceModem ? "?action=telemetry&force=1" : "?action=telemetry";
  const res = await fetch(`${base}${qs}`, {
    method: "GET",
    cache: "no-store",
    credentials: "include",
    headers: getSessionHeaders(),
  });
  if (res.status === 401) {
    useConsoleStore.getState().setAuthRequired(true);
    throw new Error("AUTH_REQUIRED");
  }
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const raw = await res.json();
  if (raw?.authRequired) {
    useConsoleStore.getState().setAuthRequired(true);
    throw new Error("AUTH_REQUIRED");
  }
  if (!raw || !raw.ok) {
    throw new Error(raw?.error || "Telemetry error");
  }
  if (useConsoleStore.getState().authRequired) {
    useConsoleStore.getState().setAuthRequired(false);
  }

  const modem: Air6Modem = {
    ...INITIAL_TELEMETRY.modem,
    ...(raw.modem || {}),
    carriers: asArray<Air6Carrier>(raw.modem?.carriers),
    nrBandsLocked: asArray<string>(raw.modem?.nrBandsLocked),
  };

  const groupsRaw = asArray<Air6MihomoGroup>(raw.mihomo?.groups).map((g) => ({
    ...g,
    candidates: asArray<Air6MihomoCandidate>(g.candidates),
  }));

  return {
    ok: true,
    isLive: true,
    modem,
    wifi: {
      ...INITIAL_TELEMETRY.wifi,
      ...(raw.wifi || {}),
      driver: {
        ...INITIAL_TELEMETRY.wifi.driver,
        ...(raw.wifi?.driver || {}),
      },
      bands: {
        b5g: { ...INITIAL_TELEMETRY.wifi.bands.b5g, ...(raw.wifi?.bands?.b5g || {}) },
        b24g: { ...INITIAL_TELEMETRY.wifi.bands.b24g, ...(raw.wifi?.bands?.b24g || {}) },
        b6g: { ...INITIAL_TELEMETRY.wifi.bands.b6g, ...(raw.wifi?.bands?.b6g || {}) },
      },
    },
    clients: asArray<Air6Client>(raw.clients),
    clientCounts: raw.clientCounts || {
      total: asArray(raw.clients).length,
      wireless: 0,
      wired: 0,
    },
    mihomo: {
      ...INITIAL_TELEMETRY.mihomo,
      ...(raw.mihomo || {}),
      groups: groupsRaw,
    },
    lan: {
      ...INITIAL_TELEMETRY.lan,
      ...(raw.lan || {}),
      staticLeases: asArray<Air6StaticLease>(raw.lan?.staticLeases),
      switchInfo: {
        ...INITIAL_TELEMETRY.lan.switchInfo,
        ...(raw.lan?.switchInfo || {}),
      },
      ports:
        asArray<Air6LanPort>(raw.lan?.ports).length > 0
          ? asArray<Air6LanPort>(raw.lan?.ports).map((p, idx) => ({
              ...(INITIAL_TELEMETRY.lan.ports[idx] || INITIAL_TELEMETRY.lan.ports[0]),
              ...p,
              devices: asArray<Air6LanPortClient>(p?.devices),
            }))
          : INITIAL_TELEMETRY.lan.ports,
    },
    firewall: {
      ...INITIAL_TELEMETRY.firewall,
      ...(raw.firewall || {}),
      portForwards: asArray<Air6PortForward>(raw.firewall?.portForwards),
    },
    system: {
      ...INITIAL_TELEMETRY.system,
      ...(raw.system || {}),
      temps: {
        ...INITIAL_TELEMETRY.system.temps,
        ...(raw.system?.temps || {}),
      },
    },
    telephonySummary: {
      ...INITIAL_TELEMETRY.telephonySummary,
      ...(raw.telephonySummary || {}),
    },
    throughputHistory: asArray<Air6SpeedPoint>(raw.throughputHistory),
    traffic: normalizeTrafficStats(
      raw.traffic,
      modem,
      asArray<Air6SpeedPoint>(raw.throughputHistory)
    ),
  };
}

export async function fetchAir6TelephonyStatus(): Promise<Air6TelephonyStatus> {
  const base = getApiEndpoint();
  const res = await fetch(`${base}?action=telephony_status`, {
    method: "GET",
    cache: "no-store",
    credentials: "include",
    headers: getSessionHeaders(),
  });
  if (res.status === 401) {
    useConsoleStore.getState().setAuthRequired(true);
    throw new Error("请先输入管理员密码登录控制台");
  }
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const raw = await res.json();
  const t = raw?.telephony || {};
  return {
    ...INITIAL_TELEPHONY_STATUS,
    ...t,
    activeCalls: asArray<Air6ActiveCall>(t.activeCalls),
    history: asArray<Air6CallHistoryItem>(t.history),
  };
}

export async function fetchAir6SmsList(): Promise<Air6SmsMessage[]> {
  const base = getApiEndpoint();
  const res = await fetch(`${base}?action=sms_list`, {
    method: "GET",
    cache: "no-store",
    credentials: "include",
    headers: getSessionHeaders(),
  });
  if (res.status === 401) {
    useConsoleStore.getState().setAuthRequired(true);
    throw new Error("请先输入管理员密码登录控制台");
  }
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const raw = await res.json();
  return asArray<Air6SmsMessage>(raw?.messages);
}

export function normalizeCellScanResult(rawScan: unknown): Air6CellScanResult {
  const s = (rawScan && typeof rawScan === "object" ? rawScan : {}) as Record<
    string,
    unknown
  >;
  const rawMatrix = asArray<Record<string, unknown>>(s.carrierMatrix);
  const carrierMatrix: Air6CarrierCaProfile[] = rawMatrix.map((prof) => ({
    id: String(prof.id || "CMCC"),
    name: String(prof.name || "中国移动"),
    shortName: String(prof.shortName || "中国移动"),
    badge: String(prof.badge || ""),
    isCurrentSim: Boolean(prof.isCurrentSim),
    combos: asArray<Record<string, unknown>>(prof.combos).map((cb) => ({
      id: String(cb.id || ""),
      title: String(cb.title || ""),
      subtitle: String(cb.subtitle || ""),
      ccLabel: String(cb.ccLabel || "2CC"),
      caSupportType: String(cb.caSupportType || "hw_ca"),
      totalBwMhz: Number(cb.totalBwMhz) || 100,
      peakGbps: String(cb.peakGbps || "2.00 Gbps"),
      preferredArfcn: Number(cb.preferredArfcn) || 0,
      requiredBands: asArray<string>(cb.requiredBands),
      bandsReady: Boolean(cb.bandsReady),
      exactActive: Boolean(cb.exactActive),
      recommended: Boolean(cb.recommended),
      segments: asArray<Air6CaSegment>(cb.segments),
      desc: String(cb.desc || ""),
    })),
  }));

  const diagObj = (
    s.diagnosis && typeof s.diagnosis === "object" ? s.diagnosis : {}
  ) as Record<string, unknown>;
  const cells = asArray<Air6ScannedCell>(s.cells);
  const scanModem = (s.modem && typeof s.modem === "object" ? s.modem : {}) as Record<string, unknown>;

  return {
    scannedAt: String(s.scannedAt || "--:--:--"),
    scanMode: String(s.scanMode || "fast"),
    probedArfcn: s.probedArfcn ? Number(s.probedArfcn) : undefined,
    simCarrierKey: String(s.simCarrierKey || "UNKNOWN"),
    totalCount: Number(s.totalCount) || 0,
    observedCount: Number(s.observedCount ?? cells.filter(c => c.source === "live" || c.source === "probed").length) || 0,
    historyCount: Number(s.historyCount ?? cells.filter(c => c.source === "cached").length) || 0,
    referenceCount: Number(s.referenceCount ?? cells.filter(c => c.source === "reference" || c.source === "history").length) || 0,
    nrMaskKnown: s.nrMaskKnown === true,
    nrMaskBands: asArray<string>(s.nrMaskBands),
    nrSelectableBands: asArray<string>(s.nrSelectableBands),
    autoPrefer100m: typeof scanModem.autoPrefer100m === "boolean" ? scanModem.autoPrefer100m : undefined,
    intraCount: Number(s.intraCount) || 0,
    interCount: Number(s.interCount) || 0,
    lockActive: Boolean(s.lockActive),
    lockArfcn: Number(s.lockArfcn) || 0,
    lockPci:
      s.lockPci !== undefined && s.lockPci !== null && s.lockPci !== ""
        ? Number(s.lockPci)
        : -1,
    lockFreqOnly: Boolean(s.lockFreqOnly),
    lockType: s.lockType !== undefined ? Number(s.lockType) : 2,
    lockBandNum: s.lockBandNum !== undefined ? Number(s.lockBandNum) : 0,
    lockPersist: Boolean(s.lockPersist),
    diagnosis: {
      level: String(diagObj.level || "good"),
      title: String(diagObj.title || "正在读取周边基站与频谱状态..."),
      detail: String(diagObj.detail || ""),
      suggestedAction: String(diagObj.suggestedAction || "none"),
    },
    antennas: asArray<Air6AntennaBranch>(s.antennas),
    antennaSpreadDb: Number(s.antennaSpreadDb) || 0,
    cells,
    carrierMatrix,
  };
}

export async function fetchAir6CellScan(
  mode: "fast" | "deep" = "fast"
): Promise<Air6CellScanResult> {
  const base = getApiEndpoint();
  const res = await fetch(`${base}?action=cell_scan&mode=${mode}`, {
    method: "GET",
    cache: "no-store",
    credentials: "include",
    headers: getSessionHeaders(),
  });
  if (res.status === 401) {
    useConsoleStore.getState().setAuthRequired(true);
    throw new Error("请先输入管理员密码登录控制台");
  }
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const raw = await res.json();
  if (!raw || !raw.ok) {
    throw new Error(raw?.error || "基站扫描请求失败");
  }
  return normalizeCellScanResult(raw.scan);
}

export async function postAir6Api<T = Record<string, unknown>>(
  payload: Record<string, unknown>
): Promise<{ ok: boolean; message?: string; error?: string; sessionToken?: string } & T> {
  const base = getApiEndpoint();
  const res = await fetch(base, {
    method: "POST",
    credentials: "include",
    headers: getSessionHeaders({
      "Content-Type": "application/json",
    }),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (res.status === 401 || data?.authRequired) {
    if (payload.action !== "auth_login") {
      useConsoleStore.getState().setAuthRequired(true);
    }
    throw new Error(data?.error || "请先输入管理员密码登录控制台");
  }
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || `操作失败 (HTTP ${res.status})`);
  }
  if (typeof data.sessionToken === "string" && data.sessionToken.length === 64) {
    setStoredSessionToken(data.sessionToken);
  }
  if (payload.subAction === "clear_password" || payload.subAction === "reset_defaults") {
    setStoredSessionToken(null);
  }
  return data;
}

export async function loginAir6Console(password: string): Promise<{ ok: boolean; message?: string }> {
  const base = getApiEndpoint();
  const res = await fetch(base, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ action: "auth_login", password }),
  });
  const data = await res.json();
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || "管理员密码验证失败");
  }
  if (typeof data.sessionToken === "string" && data.sessionToken.length === 64) {
    setStoredSessionToken(data.sessionToken);
  }
  useConsoleStore.getState().setAuthRequired(false);
  return data;
}

export async function logoutAir6Console(): Promise<void> {
  const base = getApiEndpoint();
  try {
    const res = await fetch(base, {
      method: "POST",
      credentials: "include",
      headers: getSessionHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ action: "auth_logout" }),
    });
    const data = await res.json().catch(() => ({}));
    setStoredSessionToken(null);
    if (data?.authRequired !== false) {
      useConsoleStore.getState().setAuthRequired(true);
    }
  } catch {
    setStoredSessionToken(null);
    useConsoleStore.getState().setAuthRequired(true);
  }
}

export interface Air6OtaVersionInfo {
  version: string;
  buildCode: number;
  releasedAt: string;
  title: string;
  channel: string;
}

export interface Air6OtaCheckInfo {
  checkedAt: string;
  reachable: boolean;
  signatureVerified?: boolean;
  hasUpdate: boolean;
  latestVersion?: string;
  latestBuildCode?: number;
  releasedAt?: string;
  title?: string;
  packageSize?: number;
  cipherSha256?: string;
  changelog?: string[];
  notice?: string;
}

export interface Air6OtaStatus {
  ok: boolean;
  message?: string;
  current: Air6OtaVersionInfo;
  channel: {
    name: string;
    hasCustomFeed?: boolean;
    hasAuthToken?: boolean;
  };
  lastCheck?: Air6OtaCheckInfo | null;
  lastUpgrade?: {
    version: string;
    buildCode: number;
    upgradedAt: string;
    title: string;
  } | null;
}

function getOtaUploadEndpoint(): string {
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1") {
      return "http://192.168.1.100/cgi-bin/air6-ota-upload";
    }
  }
  return "/cgi-bin/air6-ota-upload";
}

export async function fetchAir6OtaStatus(): Promise<Air6OtaStatus> {
  const base = getApiEndpoint();
  const res = await fetch(`${base}?action=ota_status&_t=${Date.now()}`, {
    method: "GET",
    cache: "no-store",
    credentials: "include",
    headers: getSessionHeaders(),
  });
  if (res.status === 401) {
    useConsoleStore.getState().setAuthRequired(true);
    throw new Error("请先输入管理员密码登录控制台");
  }
  const raw = await res.json();
  if (!res.ok || !raw?.ok) {
    throw new Error(raw?.error || `获取版本状态失败 (HTTP ${res.status})`);
  }
  return raw as Air6OtaStatus;
}

export async function uploadAir6OtaPackage(file: File): Promise<Air6OtaStatus> {
  const res = await fetch(getOtaUploadEndpoint(), {
    method: "POST",
    credentials: "include",
    headers: getSessionHeaders({
      "Content-Type": "application/octet-stream",
    }),
    body: file,
  });
  if (res.status === 401) {
    useConsoleStore.getState().setAuthRequired(true);
    throw new Error("请先输入管理员密码登录控制台");
  }
  const raw = await res.json();
  if (!res.ok || !raw?.ok) {
    throw new Error(raw?.error || `加密包验签或安装失败 (HTTP ${res.status})`);
  }
  return raw as Air6OtaStatus;
}
