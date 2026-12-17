import { describe, it, expect } from 'vitest';
import { compareSemver, pickPlatformAsset, saveGithubRepo } from './updater';

describe('updater', () => {
  it('compares semantic versions accurately with or without leading v', () => {
    expect(compareSemver('v1.0.1', '1.0.0')).toBe(1);
    expect(compareSemver('2.0.0', 'v1.9.9')).toBe(1);
    expect(compareSemver('1.0.0', 'v1.0.0')).toBe(0);
    expect(compareSemver('1.0.0', '1.2.0')).toBe(-1);
  });

  it('picks the right platform asset for Android (.apk) and Windows (.exe/.msi)', () => {
    const assets = [
      { name: 'MRT-LIVES-STUDIO-Android.apk', downloadUrl: 'https://x/app.apk', sizeBytes: 14_000_000 },
      { name: 'MRT-LIVES-STUDIO_1.0.1_x64-setup.exe', downloadUrl: 'https://x/setup.exe', sizeBytes: 3_000_000 },
      { name: 'MRT-LIVES-STUDIO_1.0.1_x64.msi', downloadUrl: 'https://x/app.msi', sizeBytes: 4_000_000 },
    ];

    expect(pickPlatformAsset(assets, 'android')?.name).toBe('MRT-LIVES-STUDIO-Android.apk');
    expect(pickPlatformAsset(assets, 'windows')?.name).toBe('MRT-LIVES-STUDIO_1.0.1_x64-setup.exe');
  });

  it('normalizes full GitHub URLs into owner/repo slugs', () => {
    expect(saveGithubRepo('https://github.com/myuser/mrt-studio.git')).toBe('myuser/mrt-studio');
    expect(saveGithubRepo('myuser/mrt-studio/')).toBe('myuser/mrt-studio');
  });
});
