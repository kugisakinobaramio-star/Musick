import { Capacitor, registerPlugin } from '@capacitor/core';

interface MusicKKBackgroundPluginInterface {
  setKeepAlive(options: { active: boolean }): Promise<{ active: boolean }>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
  isIgnoringBatteryOptimizations(): Promise<{ ignoring: boolean }>;
  requestBatteryOptimizationExemption(): Promise<{ requested: boolean; ignoring: boolean }>;
}

const MusicKKBackground = registerPlugin<MusicKKBackgroundPluginInterface>('MusicKKBackground');

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function setNativeKeepAlive(active: boolean): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await MusicKKBackground.setKeepAlive({ active });
  } catch {
    // Keep playback working even if native wake lock is unavailable on an older ROM.
  }
}

export async function requestNativeNotificationPermission(): Promise<boolean> {
  if (!isNativeAndroid()) return true;
  try {
    const res = await MusicKKBackground.requestNotificationPermission();
    return Boolean(res.granted);
  } catch {
    return false;
  }
}

export async function isBatteryOptimizationIgnored(): Promise<boolean> {
  if (!isNativeAndroid()) return true;
  try {
    const res = await MusicKKBackground.isIgnoringBatteryOptimizations();
    return Boolean(res.ignoring);
  } catch {
    return false;
  }
}

export async function requestBatteryOptimizationExemption(): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const res = await MusicKKBackground.requestBatteryOptimizationExemption();
    return Boolean(res.ignoring || res.requested);
  } catch {
    return false;
  }
}
