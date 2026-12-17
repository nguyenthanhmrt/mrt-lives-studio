import { describe, it, expect } from 'vitest';
import { WebAudioEngine } from './WebAudioEngine';
import { DEFAULT_DEVICE_PROFILE, DEFAULT_PRESETS } from '../data/defaultPresets';

describe('WebAudioEngine IPC-clean contract', () => {
  it('clamps echo feedback safely on applyPreset without mutating deviceProfile', async () => {
    const engine = new WebAudioEngine();
    const customDevice = {
      ...structuredClone(DEFAULT_DEVICE_PROFILE),
      bluetoothMode: {
        ...DEFAULT_DEVICE_PROFILE.bluetoothMode,
        syncOffsetMs: 240,
      },
    };
    await engine.applyDeviceProfile(customDevice);

    const dangerousPreset = {
      ...structuredClone(DEFAULT_PRESETS[0]),
      echo: { ...DEFAULT_PRESETS[0].echo, feedback: 2.5 },
    };
    engine.applyPreset(dangerousPreset);

    expect(engine.getCurrentPresetSnapshot().echo.feedback).toBe(0.88);
    expect(engine.getCurrentDeviceSnapshot().bluetoothMode.syncOffsetMs).toBe(240);
  });

  it('clamps pitchSemitones to [-6, 6] and tempoRate to [0.75, 1.25]', () => {
    const engine = new WebAudioEngine();
    engine.setPitchSemitones(12);
    engine.setTempo(2.5);
    expect(engine.getPlaybackParams().pitchSemitones).toBe(6);
    expect(engine.getPlaybackParams().tempoRate).toBe(1.25);

    engine.setPitchSemitones(-10);
    engine.setTempo(0.2);
    expect(engine.getPlaybackParams().pitchSemitones).toBe(-6);
    expect(engine.getPlaybackParams().tempoRate).toBe(0.75);
  });

  it('returns plain numeric MeterFrame with 32 spectrum bars and zero Web Audio objects', () => {
    const engine = new WebAudioEngine();
    const frame = engine.getMeterFrame();
    expect(typeof frame.micLevel).toBe('number');
    expect(typeof frame.musicLevel).toBe('number');
    expect(typeof frame.masterLevel).toBe('number');
    expect(typeof frame.feedbackGuardActive).toBe('boolean');
    expect(frame.spectrum).toHaveLength(32);
  });
});
