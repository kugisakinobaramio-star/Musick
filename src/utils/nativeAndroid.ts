import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface AssistantMediaSearchRequest {
  query: string;
  focus: string;
  title: string;
  artist: string;
  album: string;
  playlist: string;
}

export interface NativePlaybackState {
  isPlaying: boolean;
  position: number;
  duration: number;
  ended: boolean;
  error: string;
}

export interface NativePlaybackRequest {
  url: string;
  title: string;
  artist: string;
  album: string;
  artwork?: string;
  position?: number;
}

export interface MusicKKPlaybackPlugin {
  playNative(options: NativePlaybackRequest): Promise<{ notificationsEnabled?: boolean }>;
  pauseNative(): Promise<void>;
  resumeNative(): Promise<void>;
  seekNative(options: { position: number }): Promise<void>;
  setNativeVolume(options: { volume: number }): Promise<void>;
  getNativeState(): Promise<NativePlaybackState>;
  getSharedText(): Promise<{ text: string }>;
  getPendingMediaSearch(): Promise<AssistantMediaSearchRequest | null>;
  addListener(
    eventName: 'sharedText',
    listenerFunc: (event: { text: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'mediaPlayFromSearch',
    listenerFunc: (event: AssistantMediaSearchRequest) => void
  ): Promise<PluginListenerHandle>;
}

export const MusicKKPlayback = registerPlugin<MusicKKPlaybackPlugin>('MusicKKPlayback');
