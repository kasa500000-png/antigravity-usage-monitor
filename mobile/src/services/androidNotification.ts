import { DeviceEventEmitter, NativeModules, Platform } from 'react-native';
import type { UsageSnapshot } from '../types/usage';
import { formatOngoingNotification } from '../utils/notificationFormatter';

interface DualUsageNativeModule {
  showDualUsageNotification: (
    fiveHourRemain: number,
    fiveHourReset: string,
    weeklyRemain: number,
    weeklyReset: string,
    activeModel: string,
    sourceLabel: string
  ) => Promise<boolean>;
  showMultiAgentUsageNotification?: (payloadJson: string) => Promise<boolean>;
  cancelDualUsageNotification: () => Promise<boolean>;
}

function getDualUsageNativeModule(): DualUsageNativeModule | null {
  if (Platform.OS !== 'android') {
    return null;
  }
  const mod = (NativeModules as { UsageNotificationModule?: DualUsageNativeModule })?.UsageNotificationModule;
  if (mod && typeof mod.showDualUsageNotification === 'function') {
    return mod;
  }
  return null;
}

export const ONGOING_CHANNEL_ID = 'antigravity-usage-ongoing-v2';
export const ALERTS_CHANNEL_ID = 'antigravity-usage-alerts';
export const ONGOING_NOTIFICATION_ID = 'antigravity-usage-bar';

type NotifeeModule = typeof import('@notifee/react-native');

let cachedNotifee: NotifeeModule | null | undefined;
let foregroundLoopTimer: ReturnType<typeof setInterval> | null = null;

function getNotifee(): NotifeeModule | null {
  if (Platform.OS === 'web') {
    return null;
  }
  if (cachedNotifee !== undefined) {
    return cachedNotifee;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@notifee/react-native') as NotifeeModule;
    if (mod && mod.default && typeof mod.default.displayNotification === 'function') {
      cachedNotifee = mod;
      return cachedNotifee;
    }
    cachedNotifee = null;
    return null;
  } catch {
    cachedNotifee = null;
    return null;
  }
}

export function isNativeNotifeeAvailable(): boolean {
  return getDualUsageNativeModule() !== null || getNotifee() !== null;
}

export async function ensureNotificationChannels(): Promise<void> {
  const mod = getNotifee();
  if (!mod || Platform.OS !== 'android') {
    return;
  }
  const { default: notifee, AndroidImportance, AndroidVisibility } = mod;
  await notifee.createChannel({
    id: ONGOING_CHANNEL_ID,
    name: 'Antigravity 상단 사용량 바',
    description: '현재 Antigravity 사용량 및 남은 쿼터를 상단 알림창에 고정 표시합니다.',
    importance: AndroidImportance.DEFAULT,
    visibility: AndroidVisibility.PUBLIC,
    sound: undefined,
    vibration: false,
  });

  await notifee.createChannel({
    id: ALERTS_CHANNEL_ID,
    name: 'Antigravity 임계치 및 리셋 알림',
    description: '잔여 사용량 부족(20%/10%) 또는 쿼터 리셋 시 팝업 알림을 보냅니다.',
    importance: AndroidImportance.HIGH,
    visibility: AndroidVisibility.PUBLIC,
  });
}

export async function getNotificationPermissionGranted(): Promise<boolean> {
  const mod = getNotifee();
  if (!mod) {
    return false;
  }
  try {
    const settings = await mod.default.getNotificationSettings();
    return settings.authorizationStatus >= mod.AuthorizationStatus.AUTHORIZED;
  } catch {
    return false;
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  const mod = getNotifee();
  if (!mod) {
    return false;
  }
  const settings = await mod.default.requestPermission();
  return settings.authorizationStatus >= mod.AuthorizationStatus.AUTHORIZED;
}

export function registerNotificationHandlers(options: {
  onBackgroundTick: () => Promise<void>;
  onStopRequested: () => Promise<void>;
  onRefreshRequested: () => Promise<void>;
  intervalSec?: number;
}): () => void {
  const nativeActionSub =
    Platform.OS === 'android'
      ? DeviceEventEmitter.addListener('UsageNotificationAction', (payload?: { action?: string }) => {
          if (payload?.action === 'stop') {
            void options.onStopRequested();
          } else if (payload?.action === 'refresh') {
            void options.onRefreshRequested();
          }
        })
      : null;

  const mod = getNotifee();
  if (!mod) {
    return () => {
      nativeActionSub?.remove();
    };
  }
  const { default: notifee, EventType } = mod;

  notifee.onBackgroundEvent(async ({ type, detail }) => {
    if (type === EventType.ACTION_PRESS) {
      if (detail.pressAction?.id === 'stop-usage-bar') {
        await stopOngoingNotification();
      } else if (detail.pressAction?.id === 'refresh-usage-bar') {
        await options.onBackgroundTick();
      }
    }
  });

  const unsubscribeForeground = notifee.onForegroundEvent(({ type, detail }) => {
    if (type === EventType.ACTION_PRESS) {
      if (detail.pressAction?.id === 'stop-usage-bar') {
        void options.onStopRequested();
      } else if (detail.pressAction?.id === 'refresh-usage-bar') {
        void options.onRefreshRequested();
      }
    }
  });

  return () => {
    nativeActionSub?.remove();
    unsubscribeForeground();
  };
}

export async function showOrUpdateOngoingNotification(
  snapshot: UsageSnapshot,
  _useForegroundService = false
): Promise<boolean> {
  const formatted = formatOngoingNotification(snapshot);
  const nativeDual = getDualUsageNativeModule();
  if (nativeDual) {
    const mod = getNotifee();
    if (mod) {
      try {
        await mod.default.cancelDisplayedNotification(ONGOING_NOTIFICATION_ID);
        await mod.default.cancelNotification(ONGOING_NOTIFICATION_ID);
      } catch {
        // ignore cleanup of legacy ongoing bar
      }
    }
    if (typeof nativeDual.showMultiAgentUsageNotification === 'function') {
      await nativeDual.showMultiAgentUsageNotification(
        JSON.stringify({
          title: formatted.title,
          body: formatted.body,
          minRemaining: formatted.progressCurrent,
          agents: formatted.agents,
        })
      );
    } else {
      await nativeDual.showDualUsageNotification(
        formatted.fiveHourRemaining,
        formatted.fiveHourResetText,
        formatted.weeklyRemaining,
        formatted.weeklyResetText,
        formatted.activeModel,
        formatted.sourceLabel
      );
    }
    return true;
  }

  const mod = getNotifee();
  if (!mod) {
    return false;
  }

  await ensureNotificationChannels();
  const { default: notifee, AndroidImportance } = mod;

  if (Platform.OS === 'android') {
    await notifee.displayNotification({
      id: ONGOING_NOTIFICATION_ID,
      title: formatted.title,
      subtitle: formatted.subtitle,
      body: formatted.body,
      android: {
        channelId: ONGOING_CHANNEL_ID,
        importance: AndroidImportance.DEFAULT,
        ongoing: true,
        onlyAlertOnce: true,
        autoCancel: false,
        showTimestamp: true,
        color: formatted.accentColor,
        asForegroundService: false,
        progress: {
          max: formatted.progressMax,
          current: formatted.progressCurrent,
          indeterminate: false,
        },
        pressAction: {
          id: 'default',
        },
        actions: [
          {
            title: '새로고침',
            pressAction: { id: 'refresh-usage-bar' },
          },
          {
            title: '끄기',
            pressAction: { id: 'stop-usage-bar' },
          },
        ],
      },
    });
    return true;
  }

  // On iOS, standard notification center banners are not persistently pinned;
  // Live Activity handles persistent Lock Screen & Dynamic Island display.
  await notifee.displayNotification({
    id: ONGOING_NOTIFICATION_ID,
    title: formatted.title,
    subtitle: formatted.subtitle,
    body: formatted.body,
  });
  return true;
}

export async function stopOngoingNotification(): Promise<void> {
  if (foregroundLoopTimer) {
    clearInterval(foregroundLoopTimer);
    foregroundLoopTimer = null;
  }
  const nativeDual = getDualUsageNativeModule();
  if (nativeDual) {
    try {
      await nativeDual.cancelDualUsageNotification();
    } catch {
      // ignore
    }
  }
  const mod = getNotifee();
  if (!mod) {
    return;
  }
  try {
    await mod.default.cancelDisplayedNotification(ONGOING_NOTIFICATION_ID);
    await mod.default.cancelNotification(ONGOING_NOTIFICATION_ID);
  } catch {
    // ignore
  }
}

export async function showThresholdAlertNotification(title: string, body: string): Promise<void> {
  const mod = getNotifee();
  if (!mod) {
    return;
  }
  await ensureNotificationChannels();
  await mod.default.displayNotification({
    title,
    body,
    android: {
      channelId: ALERTS_CHANNEL_ID,
      importance: mod.AndroidImportance.HIGH,
      pressAction: { id: 'default' },
    },
  });
}
