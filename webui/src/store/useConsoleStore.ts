import { create } from "zustand";

export type NavTab = "dashboard" | "wifi" | "rf" | "mihomo" | "bandlock";
export type ThemeMode = "light" | "dark" | "smartisan";
export type RfSubTab = "metrics" | "scanner" | "sms" | "call";
export type AdvSubMenu = "mobile" | "lan" | "firewall" | "at" | "system";

export interface AtLogEntry {
  id: string;
  cmd: string;
  output: string[];
  timestamp: string;
}

interface ConsoleState {
  activeTab: NavTab;
  rfSubTab: RfSubTab;
  advSubMenu: AdvSubMenu;
  theme: ThemeMode;
  clientSearch: string;
  atLogs: AtLogEntry[];
  toastMessage: string | null;
  toastKind: "ok" | "err";
  authRequired: boolean;

  setActiveTab: (tab: NavTab) => void;
  setRfSubTab: (sub: RfSubTab) => void;
  setAdvSubMenu: (sub: AdvSubMenu) => void;
  setTheme: (theme: ThemeMode) => void;
  setClientSearch: (q: string) => void;
  appendAtLog: (entry: Omit<AtLogEntry, "id">) => void;
  clearAtLogs: () => void;
  showToast: (msg: string, kind?: "ok" | "err") => void;
  setAuthRequired: (v: boolean) => void;
}

export const useConsoleStore = create<ConsoleState>((set, get) => ({
  activeTab: "dashboard",
  rfSubTab: "metrics",
  advSubMenu: "mobile",
  theme: "light",
  clientSearch: "",
  atLogs: [],
  toastMessage: null,
  toastKind: "ok",
  authRequired: false,

  setActiveTab: (activeTab) => set({ activeTab }),
  setRfSubTab: (rfSubTab) => set({ rfSubTab }),
  setAdvSubMenu: (advSubMenu) => set({ advSubMenu }),
  setTheme: (theme) => set({ theme }),
  setClientSearch: (clientSearch) => set({ clientSearch }),
  setAuthRequired: (authRequired) => set({ authRequired }),
  appendAtLog: (entry) =>
    set((s) => ({
      atLogs: [
        ...s.atLogs.slice(-24),
        { ...entry, id: `at-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` },
      ],
    })),
  clearAtLogs: () => set({ atLogs: [] }),
  showToast: (msg, kind = "ok") => {
    set({ toastMessage: msg, toastKind: kind });
    setTimeout(() => {
      if (get().toastMessage === msg) {
        set({ toastMessage: null });
      }
    }, 3400);
  },
}));
