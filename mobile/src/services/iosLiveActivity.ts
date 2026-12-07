import { NativeModules, Platform } from 'react-native';
import type { UsageSnapshot } from '../types/usage';

interface NativeUsageLiveActivity {
  isSupported(): Promise<boolean>;
  startOrUpdate(payload: {
    planTier: string;
    usedPercent: number;
    remainingPercent: number;
    resetText: string;
    modelLabel: string;
    sourceLabel: string;
    statusLevel: string;
  }): Promise<{ supported: boolean; activityId?: string; reason?: string }>;
  end(): Promise<boolean>;
}

const nativeModule = NativeModules.UsageLiveActivityModule as NativeUsageLiveActivity | undefined;

export function isIosLiveActivityModuleLinked(): boolean {
  return Platform.OS === 'ios' && Boolean(nativeModule);
}

export async function checkIosLiveActivitySupport(): Promise<boolean> {
  if (!isIosLiveActivityModuleLinked() || !nativeModule) {
    return false;
  }
  try {
    return await nativeModule.isSupported();
  } catch {
    return false;
  }
}

export async function updateIosLiveActivity(snapshot: UsageSnapshot): Promise<boolean> {
  if (!isIosLiveActivityModuleLinked() || !nativeModule) {
    return false;
  }
  try {
    const res = await nativeModule.startOrUpdate({
      planTier: snapshot.planTier,
      usedPercent: snapshot.usedPercent,
      remainingPercent: snapshot.remainingPercent,
      resetText: snapshot.resetText,
      modelLabel: snapshot.activeModel,
      sourceLabel: snapshot.sourceLabel,
      statusLevel: snapshot.statusLevel,
    });
    return Boolean(res?.supported);
  } catch {
    return false;
  }
}

export async function endIosLiveActivity(): Promise<void> {
  if (!isIosLiveActivityModuleLinked() || !nativeModule) {
    return;
  }
  try {
    await nativeModule.end();
  } catch {
    // ignore
  }
}
