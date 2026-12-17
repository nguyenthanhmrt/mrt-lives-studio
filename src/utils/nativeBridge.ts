import { invoke, isTauri } from '@tauri-apps/api/core';

export interface YouTubeSearchItem {
  videoId: string;
  title: string;
  channel: string;
  duration: string;
  thumbnail: string;
}

export interface NativeRuntimeInfo {
  platform: string;
  arch: string;
  engine: string;
  appName: string;
  lanIp: string;
  signalingPort: number;
}

export function isNativeTauriApp(): boolean {
  try {
    return isTauri();
  } catch {
    return false;
  }
}

export async function getNativeRuntimeInfo(): Promise<NativeRuntimeInfo | null> {
  if (!isNativeTauriApp()) return null;
  try {
    return await invoke<NativeRuntimeInfo>('get_native_runtime_info');
  } catch {
    return null;
  }
}

/**
 * Searches YouTube Karaoke using native Rust (reqwest) inside Tauri Windows/Android apps,
 * or falls back to the Vite dev server proxy when running in a standard browser.
 */
export async function searchYouTubeKaraokeUnified(query: string): Promise<YouTubeSearchItem[]> {
  if (isNativeTauriApp()) {
    return invoke<YouTubeSearchItem[]>('search_youtube_karaoke', { query });
  }
  const resp = await fetch(`/api/yt-search?q=${encodeURIComponent(query)}`);
  const data = (await resp.json()) as { results?: YouTubeSearchItem[] };
  return data.results ?? [];
}
