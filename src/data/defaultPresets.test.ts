import { describe, it, expect } from 'vitest';
import { DEFAULT_PRESETS, AMP_MODELS, DEFAULT_DEVICE_PROFILE } from './defaultPresets';

describe('defaultPresets & AMP_MODELS', () => {
  it('provides 8 built-in Vietnamese karaoke presets with schemaVersion 1 and safe DSP bounds', () => {
    expect(DEFAULT_PRESETS).toHaveLength(8);
    const ids = new Set(DEFAULT_PRESETS.map((p) => p.id));
    expect(ids.size).toBe(8);
    for (const p of DEFAULT_PRESETS) {
      expect(p.schemaVersion).toBe(1);
      expect(p.echo.feedback).toBeLessThanOrEqual(0.85);
      expect(p.reverb.mix).toBeGreaterThanOrEqual(0);
      expect(p.reverb.mix).toBeLessThanOrEqual(1);
      expect(Object.keys(AMP_MODELS)).toContain(p.ampModel);
    }
  });

  it('defines all 4 karaoke amp/vang hardware models', () => {
    expect(Object.keys(AMP_MODELS)).toEqual([
      'jarguar203n',
      'vangsoX5',
      'loakeoDsp',
      'studioDirect',
    ]);
  });

  it('sets safe defaults on DeviceProfile (AEC off, monitor on, safety limiter on)', () => {
    expect(DEFAULT_DEVICE_PROFILE.aecEnabled).toBe(false);
    expect(DEFAULT_DEVICE_PROFILE.micMonitorMuted).toBe(false);
    expect(DEFAULT_DEVICE_PROFILE.bluetoothMode.safetyLimiterEnabled).toBe(true);
    expect(DEFAULT_DEVICE_PROFILE.roomAntiFeedback.notches).toHaveLength(2);
  });
});
