import type {
  AutoSurrenderConfig,
  ConcedeConfig,
  DelaysConfig,
  EnvStatusResponse,
  HearthPilotEndpointInfo,
  HumanLikeConfig,
  LogEntry,
  MacPermissionsState,
  RankStopConfig,
  ResidentConfig,
  SelfCheckResult,
  StatusSnapshot,
  ThemeMode,
} from './types';
import type { OverlayData } from './matchView';

declare global {
  interface Window {
    __HS_BACKEND_URL__?: string;
    hsDesktop?: {
      isElectron: boolean;
      updateOverlay?: (data: OverlayData | null) => void;
      onOverlay?: (receive: (data: OverlayData) => void) => () => void;
      overlayLayout?: (height: number, stopRect: DOMRectInit | null) => void;
      platform: string;
      backendUrl?: string;
      initialThemeMode?: ThemeMode | null;
      notifyThemeChanged?: (isDark: boolean) => void;
      saveThemeMode?: (mode: ThemeMode, isDark: boolean) => void;
      probeEnv?: () => Promise<EnvStatusResponse>;
      installEnv?: (mirror: string) => Promise<{
        ok: boolean;
        ready: boolean;
        status?: EnvStatusResponse;
        error?: string | null;
      }>;
      enterCockpit?: () => Promise<{ ok: boolean }>;
      openEnvWizard?: () => Promise<{ ok: boolean }>;
      checkMacPermissions?: () => Promise<MacPermissionsState>;
      requestMacPermission?: (kind: 'accessibility' | 'screen' | 'all') => Promise<{
        ok: boolean;
        accessibility: boolean;
        screen: boolean;
      }>;
      relaunchApp?: () => Promise<{ ok: boolean }>;
      onEnvLog?: (callback: (line: string) => void) => () => void;
    };
  }
}

export function detectHostPlatform(): 'darwin' | 'win32' | 'other' {
  if (typeof window === 'undefined') return 'darwin';
  const p = window.hsDesktop?.platform;
  if (p === 'win32') return 'win32';
  if (p === 'darwin') return 'darwin';
  const ua = navigator.userAgent || '';
  if (ua.includes('Windows')) return 'win32';
  if (ua.includes('Mac')) return 'darwin';
  return 'other';
}

function baseUrl(): string {
  if (typeof window !== 'undefined') {
    if (window.hsDesktop?.backendUrl) return window.hsDesktop.backendUrl.replace(/\/$/, '');
    if (window.__HS_BACKEND_URL__) return window.__HS_BACKEND_URL__.replace(/\/$/, '');
  }
  return '';
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const base = baseUrl();
  if (!base && typeof window !== 'undefined' && window.location.protocol === 'file:') {
    throw new Error('后端尚未启动（首次运行环境引导模式）');
  }
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const text = await res.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`接口响应解析失败 (${res.status})`);
  }
  return data as T;
}

export interface ApiResult {
  ok: boolean;
  message?: string;
  error?: string;
  [key: string]: unknown;
}

export const api = {
  getStatus: () => requestJson<StatusSnapshot>('/api/status'),

  getLogs: (seq = 0) =>
    requestJson<{ seq?: number; next_seq?: number; lines?: LogEntry[] }>(`/api/logs?seq=${seq}`),

  getSelfCheck: (force = false) =>
    force
      ? requestJson<{ ok: boolean; result: SelfCheckResult }>('/api/selfcheck', {
          method: 'POST',
          body: '{}',
        })
      : requestJson<{ ok: boolean; result: SelfCheckResult }>('/api/selfcheck'),

  getHearthPilot: () => requestJson<HearthPilotEndpointInfo>('/api/hearthpilot'),

  searchCards: async (query: string): Promise<Array<{ id: string; name: string; cost?: number }>> => {
    if (!query.trim()) return [];
    const resp = await requestJson<{
      ok?: boolean;
      items?: Array<{ id?: string; card_id?: string; name: string; cost?: number }>;
      cards?: Array<{ id?: string; card_id?: string; name: string; cost?: number }>;
    }>(`/api/card_search?q=${encodeURIComponent(query.trim())}`);
    const list = resp.items || resp.cards || [];
    return list.map((c) => ({
      id: String(c.id || c.card_id || c.name),
      name: c.name,
      cost: c.cost,
    }));
  },

  start: (strategy: string) =>
    requestJson<ApiResult>('/api/start', {
      method: 'POST',
      body: JSON.stringify({ strategy, deck_confirmed: true }),
    }),

  setAdvisor: (enabled: boolean, strategy: string) =>
    requestJson<ApiResult>('/api/advisor', {
      method: 'POST',
      body: JSON.stringify({ enabled, strategy }),
    }),

  stop: (mode: 'now' | 'after_game') =>
    requestJson<ApiResult>('/api/stop', {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),

  cancelAll: () =>
    requestJson<ApiResult>('/api/cancel', {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  concedeNow: () =>
    requestJson<ApiResult>('/api/concede_now', {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  enterBattle: (mode = 'standard') =>
    requestJson<ApiResult>('/api/enter_battle', {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),

  restartHearthstone: () =>
    requestJson<ApiResult>('/api/restart_hearthstone', {
      method: 'POST',
      body: JSON.stringify({ confirm: true }),
    }),

  saveStrategy: (strategy: string) =>
    requestJson<ApiResult>('/api/strategy', {
      method: 'POST',
      body: JSON.stringify({ strategy, hot: true }),
    }),

  saveConfig: (name: string, log_root: string) =>
    requestJson<ApiResult>('/api/config', {
      method: 'POST',
      body: JSON.stringify({ name, log_root }),
    }),

  checkLog: (log_root: string) =>
    requestJson<ApiResult & { exists?: boolean; files?: string[]; power_log?: boolean }>(
      `/api/check_log?path=${encodeURIComponent(log_root)}`
    ),

  saveConcede: (cfg: ConcedeConfig) =>
    requestJson<ApiResult>('/api/concede', {
      method: 'POST',
      body: JSON.stringify({ ...cfg, hot: true }),
    }),

  saveSurrenderRules: (cfg: AutoSurrenderConfig, confirm = false) =>
    requestJson<
      ApiResult & {
        needs_confirm?: boolean;
        hit?: string;
        errors?: Array<{ path?: string; message?: string }>;
      }
    >('/api/surrender_rules', {
      method: 'POST',
      body: JSON.stringify({ config: cfg, confirm, hot: true }),
    }),

  saveHumanLike: (cfg: Partial<HumanLikeConfig>) =>
    requestJson<ApiResult>('/api/human_like', {
      method: 'POST',
      body: JSON.stringify({ ...cfg, hot: true }),
    }),

  saveDelays: (cfg: Partial<DelaysConfig>) =>
    requestJson<ApiResult>('/api/delays', {
      method: 'POST',
      body: JSON.stringify({ ...cfg, hot: true }),
    }),

  saveRankStop: (cfg: Partial<RankStopConfig>) =>
    requestJson<ApiResult>('/api/rank_stop', {
      method: 'POST',
      body: JSON.stringify({ ...cfg, hot: true }),
    }),

  saveResident: (cfg: Partial<ResidentConfig>) =>
    requestJson<ApiResult>('/api/resident', {
      method: 'POST',
      body: JSON.stringify({ ...cfg, hot: true }),
    }),

  saveHearthPilot: (cfg: Record<string, unknown>) =>
    requestJson<ApiResult>('/api/hearthpilot', {
      method: 'POST',
      body: JSON.stringify({ ...cfg, hot: true }),
    }),

  setSchedule: (start: string, end: string | null, strategy: string) =>
    requestJson<ApiResult>('/api/schedule', {
      method: 'POST',
      body: JSON.stringify({ start, end: end || '', strategy }),
    }),

  cancelSchedule: () =>
    requestJson<ApiResult>('/api/schedule/cancel', {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  requestMacPermissions: (kind: 'accessibility' | 'screen' | 'all' = 'all') =>
    requestJson<ApiResult & { permissions?: MacPermissionsState }>('/api/macos/request_permissions', {
      method: 'POST',
      body: JSON.stringify({ kind }),
    }),

  getEnvStatus: () => requestJson<EnvStatusResponse>('/api/env/status'),

  installEnv: (mirror: string, forceRebuild = false) =>
    requestJson<ApiResult & { env?: EnvStatusResponse }>('/api/env/install', {
      method: 'POST',
      body: JSON.stringify({ mirror, force_sync: true, force_rebuild: forceRebuild }),
    }),

  saveThemeMode: (themeMode: ThemeMode) =>
    requestJson<ApiResult & { theme_mode?: ThemeMode }>('/api/theme', {
      method: 'POST',
      body: JSON.stringify({ theme_mode: themeMode }),
    }),
};
