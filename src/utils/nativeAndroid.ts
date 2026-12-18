import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface AssistantMediaSearchRequest {
  query: string;
  focus: string;
  title: string;
  artist: string;
  album: string;
  playlist: string;
}

export interface MusicKKPlaybackPlugin {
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
