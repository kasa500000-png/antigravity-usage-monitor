import type { BridgeConfig, PlanTier, UsageSnapshot } from '../types/usage';

export interface BridgeHealth {
  ok: boolean;
  version: string;
  port: number;
  hostName: string;
  lanUrls: string[];
  uptimeSec: number;
}

function normalizeBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw new Error('Mac 브릿지 URL이 비어 있습니다.');
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    return `http://${trimmed}`;
  }
  return trimmed;
}

function buildHeaders(authToken?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (authToken && authToken.trim()) {
    headers.Authorization = `Bearer ${authToken.trim()}`;
  }
  return headers;
}

async function requestJson<T>(
  baseUrl: string,
  endpoint: string,
  options: { method?: string; authToken?: string; body?: unknown; timeoutMs?: number } = {}
): Promise<T> {
  const url = `${normalizeBaseUrl(baseUrl)}${endpoint}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 5000);

  try {
    const res = await fetch(url, {
      method: options.method ?? 'GET',
      headers: buildHeaders(options.authToken),
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    if (res.status === 401) {
      throw new Error('인증 토큰이 일치하지 않습니다.');
    }
    if (!res.ok) {
      throw new Error(`브릿지 응답 오류 (HTTP ${res.status})`);
    }
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Mac 브릿지 연결 시간이 초과되었습니다. 같은 Wi-Fi 및 서버 실행 여부를 확인하세요.');
    }
    if (err instanceof Error) {
      throw new Error(err.message);
    }
    throw new Error('Mac 브릿지에 연결할 수 없습니다.');
  } finally {
    clearTimeout(timeout);
  }
}

export function checkHealth(baseUrl: string, authToken?: string): Promise<BridgeHealth> {
  return requestJson<BridgeHealth>(baseUrl, '/api/health', { authToken, timeoutMs: 4000 });
}

export function fetchUsage(baseUrl: string, authToken?: string): Promise<UsageSnapshot> {
  return requestJson<UsageSnapshot>(baseUrl, '/api/usage', { authToken, timeoutMs: 5000 });
}

export function fetchBridgeConfig(baseUrl: string, authToken?: string): Promise<BridgeConfig> {
  return requestJson<BridgeConfig>(baseUrl, '/api/config', { authToken, timeoutMs: 4000 });
}

export function updateBridgeConfig(
  baseUrl: string,
  patch: {
    planTier?: PlanTier;
    fiveHourTokenBudget?: number;
    weeklyTokenBudget?: number;
    calibration?: { remainingPercent: number; calibratedAt: string; resetAt?: string | null } | null;
    alertThresholds?: number[];
  },
  authToken?: string
): Promise<{ ok: boolean; config: BridgeConfig; snapshot: UsageSnapshot }> {
  return requestJson(baseUrl, '/api/config', {
    method: 'PUT',
    authToken,
    body: patch,
    timeoutMs: 5000,
  });
}
