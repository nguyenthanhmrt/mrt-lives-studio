import { invoke } from '@tauri-apps/api/core';
import { isNativeTauriApp } from './nativeBridge';

export const APP_VERSION = '1.0.1';
const GITHUB_REPO_STORAGE_KEY = 'mrt_github_repo_v1';
export const DEFAULT_GITHUB_REPO = 'nguyenthanhmrt/mrt-lives-studio';

export interface ReleaseAssetInfo {
  name: string;
  downloadUrl: string;
  sizeBytes: number;
}

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  publishedAt: string;
  notes: string;
  recommendedAsset: ReleaseAssetInfo | null;
  allAssets: ReleaseAssetInfo[];
}

export function getSavedGithubRepo(): string {
  try {
    return localStorage.getItem(GITHUB_REPO_STORAGE_KEY) || DEFAULT_GITHUB_REPO;
  } catch {
    return DEFAULT_GITHUB_REPO;
  }
}

export function saveGithubRepo(repo: string): string {
  const clean = repo
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  try {
    if (clean) localStorage.setItem(GITHUB_REPO_STORAGE_KEY, clean);
  } catch {
    // ignore
  }
  return clean || DEFAULT_GITHUB_REPO;
}

/**
 * Compares two semver strings (e.g. "1.0.0" vs "v1.2.3").
 * Returns 1 if a > b, -1 if a < b, 0 if equal.
 */
export function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => Number.parseInt(n, 10) || 0);

  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const na = pa[i] ?? 0;
    const nb = pb[i] ?? 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

export function pickPlatformAsset(
  assets: ReleaseAssetInfo[],
  platform: 'windows' | 'android' | 'other'
): ReleaseAssetInfo | null {
  if (assets.length === 0) return null;
  if (platform === 'android') {
    return assets.find((a) => a.name.toLowerCase().endsWith('.apk')) ?? null;
  }
  if (platform === 'windows') {
    return (
      assets.find((a) => a.name.toLowerCase().endsWith('-setup.exe')) ??
      assets.find((a) => a.name.toLowerCase().endsWith('.exe')) ??
      assets.find((a) => a.name.toLowerCase().endsWith('.msi')) ??
      null
    );
  }
  return assets[0] ?? null;
}

export function detectClientPlatform(): 'windows' | 'android' | 'other' {
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('android')) return 'android';
  if (ua.includes('windows')) return 'windows';
  return 'other';
}

interface RawGithubRelease {
  tag_name?: string;
  html_url?: string;
  published_at?: string;
  body?: string;
  assets?: {
    name?: string;
    browser_download_url?: string;
    size?: number;
  }[];
}

export async function checkGithubUpdate(repoSlug: string): Promise<UpdateCheckResult> {
  const cleanRepo = saveGithubRepo(repoSlug);
  if (!/^[^/\s]+\/[^/\s]+$/.test(cleanRepo)) {
    throw new Error('Định dạng GitHub Repo phải là "ten-tai-khoan/ten-repo" (VD: mrt-lives/mrt-lives-studio).');
  }

  let raw: RawGithubRelease;
  if (isNativeTauriApp()) {
    const jsonStr = await invoke<string>('fetch_github_latest_release', { repo: cleanRepo });
    raw = JSON.parse(jsonStr) as RawGithubRelease;
  } else {
    const resp = await fetch(`https://api.github.com/repos/${cleanRepo}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (resp.status === 404) {
      throw new Error(
        `Chưa tìm thấy bản Release nào trên github.com/${cleanRepo}. Hãy đẩy tag (vd: git tag v1.0.0 && git push --tags) để GitHub tự tạo bản phát hành.`
      );
    }
    if (!resp.ok) {
      throw new Error(`GitHub API trả về lỗi HTTP ${resp.status}.`);
    }
    raw = (await resp.json()) as RawGithubRelease;
  }

  const latestVersion = (raw.tag_name ?? APP_VERSION).replace(/^v/i, '');
  const allAssets: ReleaseAssetInfo[] = (raw.assets ?? [])
    .filter((a) => Boolean(a.name && a.browser_download_url))
    .map((a) => ({
      name: a.name!,
      downloadUrl: a.browser_download_url!,
      sizeBytes: a.size ?? 0,
    }));

  const platform = detectClientPlatform();
  return {
    currentVersion: APP_VERSION,
    latestVersion,
    hasUpdate: compareSemver(latestVersion, APP_VERSION) > 0,
    releaseUrl: raw.html_url || `https://github.com/${cleanRepo}/releases`,
    publishedAt: raw.published_at || '',
    notes: raw.body || 'Bản cập nhật mới cho MRT LIVES STUDIO.',
    recommendedAsset: pickPlatformAsset(allAssets, platform),
    allAssets,
  };
}
