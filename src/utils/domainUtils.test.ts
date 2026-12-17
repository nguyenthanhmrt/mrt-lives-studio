import { describe, it, expect } from 'vitest';
import { DEFAULT_PRESETS } from '../data/defaultPresets';
import { parseAndValidateKtone, serializeKtone } from './ktoneSchema';
import { parseLrc, getActiveLrcIndex } from './lrcParser';
import { detectBluetoothHfpConflict, extractYouTubeVideoId } from './bluetoothGuard';

describe('ktoneSchema', () => {
  it('round-trips a valid TonePreset', () => {
    const json = serializeKtone(DEFAULT_PRESETS[0]);
    const res = parseAndValidateKtone(json);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.preset.name).toBe(DEFAULT_PRESETS[0].name);
      expect(res.preset.ampModel).toBe('jarguar203n');
    }
  });

  it('clamps dangerous DSP values and strips injected Bluetooth device fields', () => {
    const hostile = JSON.stringify({
      schemaVersion: 1,
      name: 'Hostile Tone',
      micGain: 99,
      echo: { enabled: true, mix: 5, delayMs: 2000, feedback: 5.0, hiCutHz: 50000 },
      reverb: { enabled: true, mix: -2, decaySec: 100, preDelayMs: 999, brightness: 5 },
      bluetoothMode: { enabled: false, syncOffsetMs: 0, safetyLimiterEnabled: false },
      outputDeviceId: 'hacked',
    });

    const res = parseAndValidateKtone(hostile);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.preset.micGain).toBe(2.5);
      expect(res.preset.echo.feedback).toBe(0.88);
      expect(res.preset.echo.delayMs).toBe(500);
      expect(res.preset.reverb.mix).toBe(0);
      expect('bluetoothMode' in res.preset).toBe(false);
      expect('outputDeviceId' in res.preset).toBe(false);
    }
  });

  it('rejects malformed JSON and unsupported schemaVersion', () => {
    expect(parseAndValidateKtone('{bad json').ok).toBe(false);
    expect(parseAndValidateKtone(JSON.stringify({ schemaVersion: 2, name: 'V2' })).ok).toBe(false);
  });
});

describe('lrcParser', () => {
  it('parses unsorted timestamps, ignores metadata tags, and applies Bluetooth syncOffsetMs safely', () => {
    const lrc = `
[ar:Ca Sĩ Demo]
[ti:Bài Hát Bolero]
[00:10.50]Câu hát thứ hai
[00:05.00]Câu hát thứ nhất
[00:15.200]Câu hát thứ ba
`;
    const parsed = parseLrc(lrc);
    expect(parsed).toHaveLength(3);
    expect(parsed[0].text).toBe('Câu hát thứ nhất');
    expect(parsed[1].timeSec).toBeCloseTo(10.5);

    expect(getActiveLrcIndex(parsed, 4.9, 0)).toBe(-1);
    expect(getActiveLrcIndex(parsed, 5.1, 0)).toBe(0);
    // With 200ms Bluetooth delay, at audio clock 5.1s effective ear time is 4.9s -> not active yet
    expect(getActiveLrcIndex(parsed, 5.1, 200)).toBe(-1);
    expect(getActiveLrcIndex(parsed, 5.25, 200)).toBe(0);
    expect(getActiveLrcIndex(parsed, 999, 350)).toBe(2);
  });
});

describe('bluetoothGuard & YouTube extractor', () => {
  it('detects HFP conflict when input and output are the same Bluetooth device', () => {
    const conflict = detectBluetoothHfpConflict(
      { deviceId: 'in1', groupId: 'g-jbl', label: 'Headset (JBL Flip 6 Hands-Free)', kind: 'audioinput' },
      { deviceId: 'out1', groupId: 'g-jbl', label: 'Speakers (JBL Flip 6 Stereo)', kind: 'audiooutput' }
    );
    expect(conflict.hasConflict).toBe(true);
    expect(conflict.message).toContain('HFP Bluetooth');

    const safe = detectBluetoothHfpConflict(
      { deviceId: 'in2', groupId: 'g-usb', label: 'USB Condenser Microphone', kind: 'audioinput' },
      { deviceId: 'out1', groupId: 'g-jbl', label: 'Speakers (JBL Flip 6 Stereo)', kind: 'audiooutput' }
    );
    expect(safe.hasConflict).toBe(false);
  });

  it('extracts YouTube video IDs from standard, short, and embed URLs', () => {
    expect(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=12')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://www.youtube.com/embed/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('not-a-valid-url')).toBeNull();
  });
});
