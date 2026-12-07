import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import {
  getNotificationPermissionGranted,
  isNativeNotifeeAvailable,
  registerNotificationHandlers,
  requestNotificationPermission,
  showOrUpdateOngoingNotification,
  showThresholdAlertNotification,
  stopOngoingNotification,
} from '../services/androidNotification';
import { checkHealth, fetchUsage, updateBridgeConfig } from '../services/bridgeClient';
import {
  configureGoogleSignIn,
  fetchCloudUsage,
  pushCloudCalibration,
  signInWithGoogle,
  signOutGoogleAccount,
} from '../services/cloudClient';
import { endIosLiveActivity, isIosLiveActivityModuleLinked, updateIosLiveActivity } from '../services/iosLiveActivity';
import {
  clearCloudSession,
  DEFAULT_MOBILE_SETTINGS,
  loadCloudSession,
  loadMobileSettings,
  saveMobileSettings,
} from '../services/storage';
import type { CloudAccountSession, ConnectionMode, MobileSettings, PlanTier, UsageSnapshot } from '../types/usage';
import {
  createInitialMultiAgentAlertState,
  evaluateMultiAgentThresholdAlerts,
} from '../utils/notificationFormatter';

export interface UsageMonitorState {
  settings: MobileSettings;
  cloudSession: CloudAccountSession | null;
  signingIn: boolean;
  syncedHostName: string | null;
  snapshot: UsageSnapshot | null;
  loading: boolean;
  connected: boolean;
  error: string | null;
  lastUpdatedAt: string | null;
  nativeNotificationAvailable: boolean;
  notificationPermissionGranted: boolean;
  iosLiveActivityAvailable: boolean;
  refreshNow: () => Promise<void>;
  updateSettings: (patch: Partial<MobileSettings>) => Promise<void>;
  setConnectionMode: (mode: ConnectionMode) => Promise<void>;
  signInGoogle: () => Promise<void>;
  signOutGoogle: () => Promise<void>;
  toggleOngoingBar: (enabled: boolean) => Promise<void>;
  requestNotificationAccess: () => Promise<boolean>;
  testBridgeConnection: (url: string, token: string) => Promise<{ ok: boolean; message: string }>;
  applyCalibration: (planTier: PlanTier, remainingPercent: number | null) => Promise<void>;
}

export function useUsageMonitor(): UsageMonitorState {
  const [settings, setSettings] = useState<MobileSettings>(DEFAULT_MOBILE_SETTINGS);
  const [cloudSession, setCloudSession] = useState<CloudAccountSession | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [syncedHostName, setSyncedHostName] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<UsageSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [notificationPermissionGranted, setNotificationPermissionGranted] = useState(true);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const sessionRef = useRef(cloudSession);
  sessionRef.current = cloudSession;
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const signingInRef = useRef(false);
  const permissionPromptedRef = useRef(false);
  const authErrorRef = useRef<string | null>(null);
  const alertStateRef = useRef(createInitialMultiAgentAlertState());

  const syncDeviceNotifications = useCallback(async (nextSnapshot: UsageSnapshot, currentSettings: MobileSettings) => {
    if (currentSettings.ongoingBarEnabled && Platform.OS === 'android') {
      await showOrUpdateOngoingNotification(nextSnapshot, false);
    }

    if (currentSettings.liveActivityEnabled && Platform.OS === 'ios') {
      await updateIosLiveActivity(nextSnapshot);
    }

    if (currentSettings.lowQuotaAlertsEnabled) {
      const decision = evaluateMultiAgentThresholdAlerts(
        nextSnapshot,
        currentSettings.alertThresholds,
        alertStateRef.current
      );
      alertStateRef.current = decision.nextState;
      for (const alert of decision.alerts) {
        await showThresholdAlertNotification(alert.title, alert.body);
      }
    }
  }, []);

  const fetchLatestByMode = useCallback(
    async (activeSettings: MobileSettings, activeSession: CloudAccountSession | null) => {
      if (activeSettings.connectionMode === 'cloud') {
        if (!activeSession) {
          throw new Error('Google 계정으로 로그인하면 클라우드에서 사용량을 자동 추적합니다.');
        }
        const res = await fetchCloudUsage(activeSession);
        if (res.session !== activeSession) {
          sessionRef.current = res.session;
          setCloudSession(res.session);
        }
        setSyncedHostName(res.hostName);
        return {
          snapshot: res.snapshot,
          updatedAt: res.updatedAt || new Date().toISOString(),
        };
      }

      const next = await fetchUsage(activeSettings.bridgeUrl, activeSettings.authToken);
      setSyncedHostName(null);
      return {
        snapshot: next,
        updatedAt: new Date().toISOString(),
      };
    },
    []
  );

  const refreshNow = useCallback(async () => {
    const activeSettings = settingsRef.current;
    const activeSession = sessionRef.current;
    setLoading(true);
    try {
      const { snapshot: next, updatedAt } = await fetchLatestByMode(activeSettings, activeSession);
      authErrorRef.current = null;
      setSnapshot(next);
      setConnected(true);
      setError(null);
      setLastUpdatedAt(updatedAt);
      await syncDeviceNotifications(next, activeSettings);
    } catch (err) {
      setConnected(false);
      // Preserve an explicit Google sign-in failure instead of overwriting it on AppState/interval ticks.
      if (activeSettings.connectionMode === 'cloud' && !sessionRef.current && authErrorRef.current) {
        setError(authErrorRef.current);
      } else {
        setError(err instanceof Error ? err.message : '사용량 동기화에 실패했습니다.');
      }
    } finally {
      setLoading(false);
    }
  }, [fetchLatestByMode, syncDeviceNotifications]);

  useEffect(() => {
    configureGoogleSignIn();
    let active = true;
    Promise.all([loadMobileSettings(), loadCloudSession()]).then(([loadedSettings, loadedSession]) => {
      if (!active) {
        return;
      }
      settingsRef.current = loadedSettings;
      sessionRef.current = loadedSession;
      setSettings(loadedSettings);
      setCloudSession(loadedSession);
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) {
      return;
    }

    void refreshNow();

    if (Platform.OS === 'android') {
      void getNotificationPermissionGranted().then(async (granted) => {
        setNotificationPermissionGranted(granted);
        if (!granted && settingsRef.current.ongoingBarEnabled && !permissionPromptedRef.current) {
          permissionPromptedRef.current = true;
          const nextGranted = await requestNotificationPermission();
          setNotificationPermissionGranted(nextGranted);
          if (nextGranted && settingsRef.current.ongoingBarEnabled && snapshotRef.current) {
            await showOrUpdateOngoingNotification(snapshotRef.current, false);
          }
        }
      });
    }

    const intervalMs = Math.max(10_000, settings.pollingIntervalSec * 1000);
    const timer = setInterval(() => {
      void refreshNow();
    }, intervalMs);

    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        if (Platform.OS === 'android') {
          void getNotificationPermissionGranted().then(async (granted) => {
            setNotificationPermissionGranted(granted);
            if (granted && settingsRef.current.ongoingBarEnabled && snapshotRef.current) {
              await showOrUpdateOngoingNotification(snapshotRef.current, false);
            }
          });
        }
        if (!signingInRef.current) {
          void refreshNow();
        }
      }
    });

    const unregisterNotifee = registerNotificationHandlers({
      intervalSec: settings.pollingIntervalSec,
      onBackgroundTick: async () => {
        const s = settingsRef.current;
        if (!s.ongoingBarEnabled) {
          return;
        }
        try {
          const { snapshot: next } = await fetchLatestByMode(s, sessionRef.current);
          await syncDeviceNotifications(next, s);
        } catch {
          // ignore transient network errors in background tick
        }
      },
      onRefreshRequested: refreshNow,
      onStopRequested: async () => {
        const nextSettings = { ...settingsRef.current, ongoingBarEnabled: false };
        settingsRef.current = nextSettings;
        setSettings(nextSettings);
        await saveMobileSettings(nextSettings);
        await stopOngoingNotification();
      },
    });

    return () => {
      clearInterval(timer);
      appSub.remove();
      unregisterNotifee();
    };
  }, [
    hydrated,
    settings.connectionMode,
    settings.bridgeUrl,
    settings.authToken,
    settings.pollingIntervalSec,
    fetchLatestByMode,
    refreshNow,
    syncDeviceNotifications,
  ]);

  const updateSettings = useCallback(async (patch: Partial<MobileSettings>) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    setSettings(next);
    await saveMobileSettings(next);
  }, []);

  const setConnectionMode = useCallback(
    async (mode: ConnectionMode) => {
      authErrorRef.current = null;
      await updateSettings({ connectionMode: mode });
      await refreshNow();
    },
    [refreshNow, updateSettings]
  );

  const signInGoogle = useCallback(async () => {
    signingInRef.current = true;
    authErrorRef.current = null;
    setSigningIn(true);
    setError(null);
    try {
      const session = await signInWithGoogle();
      sessionRef.current = session;
      setCloudSession(session);
      if (settingsRef.current.connectionMode !== 'cloud') {
        await updateSettings({ connectionMode: 'cloud' });
      }
      if (Platform.OS === 'android' && settingsRef.current.ongoingBarEnabled) {
        const granted = await getNotificationPermissionGranted();
        if (!granted) {
          const nextGranted = await requestNotificationPermission();
          setNotificationPermissionGranted(nextGranted);
        } else {
          setNotificationPermissionGranted(true);
        }
      }
      await refreshNow();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google 로그인에 실패했습니다.';
      authErrorRef.current = msg;
      setError(msg);
    } finally {
      signingInRef.current = false;
      setSigningIn(false);
    }
  }, [refreshNow, updateSettings]);

  const signOutGoogle = useCallback(async () => {
    authErrorRef.current = null;
    await signOutGoogleAccount();
    await clearCloudSession();
    sessionRef.current = null;
    setCloudSession(null);
    setSyncedHostName(null);
    if (settingsRef.current.connectionMode === 'cloud') {
      setConnected(false);
      setSnapshot(null);
      setError('Google 계정에서 로그아웃했습니다.');
    }
  }, []);

  const requestNotificationAccess = useCallback(async () => {
    const granted = await requestNotificationPermission();
    setNotificationPermissionGranted(granted);
    if (granted && settingsRef.current.ongoingBarEnabled && snapshotRef.current) {
      await showOrUpdateOngoingNotification(snapshotRef.current, false);
    }
    return granted;
  }, []);

  const toggleOngoingBar = useCallback(
    async (enabled: boolean) => {
      if (enabled) {
        const granted = await requestNotificationPermission();
        setNotificationPermissionGranted(granted);
        await updateSettings({ ongoingBarEnabled: true });
        if (snapshot) {
          await showOrUpdateOngoingNotification(snapshot, false);
        } else {
          await refreshNow();
        }
      } else {
        await updateSettings({ ongoingBarEnabled: false });
        await stopOngoingNotification();
        if (Platform.OS === 'ios') {
          await endIosLiveActivity();
        }
      }
    },
    [refreshNow, snapshot, updateSettings]
  );

  const testBridgeConnection = useCallback(async (url: string, token: string) => {
    try {
      const health = await checkHealth(url, token);
      return {
        ok: true,
        message: `연결 성공 (${health.hostName}, v${health.version})`,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : '연결 실패',
      };
    }
  }, []);

  const applyCalibration = useCallback(
    async (planTier: PlanTier, remainingPercent: number | null) => {
      const activeSettings = settingsRef.current;
      if (activeSettings.connectionMode === 'cloud') {
        const activeSession = sessionRef.current;
        if (!activeSession) {
          throw new Error('먼저 Google 계정으로 로그인해 주세요.');
        }
        const nextSession = await pushCloudCalibration(activeSession, planTier, remainingPercent);
        sessionRef.current = nextSession;
        setCloudSession(nextSession);
        return;
      }

      const res = await updateBridgeConfig(
        activeSettings.bridgeUrl,
        {
          planTier,
          calibration:
            remainingPercent === null
              ? null
              : {
                  remainingPercent,
                  calibratedAt: new Date().toISOString(),
                },
        },
        activeSettings.authToken
      );
      setSnapshot(res.snapshot);
      setConnected(true);
      setError(null);
      setLastUpdatedAt(new Date().toISOString());
      await syncDeviceNotifications(res.snapshot, activeSettings);
    },
    [syncDeviceNotifications]
  );

  return {
    settings,
    cloudSession,
    signingIn,
    syncedHostName,
    snapshot,
    loading,
    connected,
    error,
    lastUpdatedAt,
    nativeNotificationAvailable: isNativeNotifeeAvailable(),
    notificationPermissionGranted,
    iosLiveActivityAvailable: isIosLiveActivityModuleLinked(),
    refreshNow,
    updateSettings,
    setConnectionMode,
    signInGoogle,
    signOutGoogle,
    toggleOngoingBar,
    requestNotificationAccess,
    testBridgeConnection,
    applyCalibration,
  };
}
