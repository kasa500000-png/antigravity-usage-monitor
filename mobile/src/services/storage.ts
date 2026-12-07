import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CloudAccountSession, MobileSettings } from '../types/usage';

const SETTINGS_STORAGE_KEY = 'antigravity_usage_monitor_settings_v1';
const CLOUD_SESSION_KEY = 'antigravity_usage_monitor_cloud_session_v1';

export const DEFAULT_MOBILE_SETTINGS: MobileSettings = {
  connectionMode: 'cloud',
  bridgeUrl: 'http://192.168.0.10:47821',
  authToken: '',
  ongoingBarEnabled: true,
  liveActivityEnabled: true,
  pollingIntervalSec: 60,
  lowQuotaAlertsEnabled: true,
  alertThresholds: [20, 10],
};

export async function loadMobileSettings(): Promise<MobileSettings> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_MOBILE_SETTINGS;
    }
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_MOBILE_SETTINGS,
      ...parsed,
      connectionMode: parsed.connectionMode === 'local' ? 'local' : 'cloud',
      pollingIntervalSec:
        Number.isFinite(Number(parsed.pollingIntervalSec)) && Number(parsed.pollingIntervalSec) >= 10
          ? Number(parsed.pollingIntervalSec)
          : DEFAULT_MOBILE_SETTINGS.pollingIntervalSec,
      alertThresholds:
        Array.isArray(parsed.alertThresholds) && parsed.alertThresholds.length > 0
          ? parsed.alertThresholds.map(Number).filter((n: number) => Number.isFinite(n))
          : DEFAULT_MOBILE_SETTINGS.alertThresholds,
    };
  } catch {
    return DEFAULT_MOBILE_SETTINGS;
  }
}

export async function saveMobileSettings(settings: MobileSettings): Promise<void> {
  await AsyncStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
}

export async function loadCloudSession(): Promise<CloudAccountSession | null> {
  try {
    const raw = await AsyncStorage.getItem(CLOUD_SESSION_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.uid || !parsed.refreshToken) {
      return null;
    }
    return {
      uid: String(parsed.uid),
      email: parsed.email ? String(parsed.email) : null,
      displayName: parsed.displayName ? String(parsed.displayName) : null,
      photoUrl: parsed.photoUrl ? String(parsed.photoUrl) : null,
      idToken: parsed.idToken ? String(parsed.idToken) : '',
      refreshToken: String(parsed.refreshToken),
      expiresAt: Number(parsed.expiresAt || 0),
    };
  } catch {
    return null;
  }
}

export async function saveCloudSession(session: CloudAccountSession): Promise<void> {
  await AsyncStorage.setItem(CLOUD_SESSION_KEY, JSON.stringify(session));
}

export async function clearCloudSession(): Promise<void> {
  await AsyncStorage.removeItem(CLOUD_SESSION_KEY);
}
