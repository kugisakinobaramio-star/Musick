import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface MusicKKPlaybackPlugin {
  startPlaybackService(): Promise<void>;
  stopPlaybackService(): Promise<void>;
  getSharedText(): Promise<{ text: string }>;
  addListener(
    eventName: 'sharedText',
    listenerFunc: (event: { text: string }) => void
  ): Promise<PluginListenerHandle>;
}

export const MusicKKPlayback = registerPlugin<MusicKKPlaybackPlugin>('MusicKKPlayback');
