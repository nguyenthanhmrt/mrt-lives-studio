import { describe, it, expect } from 'vitest';
import { DEFAULT_PRESETS } from '../data/defaultPresets';
import {
  analyzeVocalSamples,
  blendPresetSmoothly,
  estimatePitchHz,
  type VocalSample,
} from './vocalAnalyzer';

function generateSine(freqHz: number, sampleRate: number, length: number, amp = 0.4): Float32Array {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    buf[i] = Math.sin((2 * Math.PI * freqHz * i) / sampleRate) * amp;
  }
  return buf;
}

describe('vocalAnalyzer', () => {
  it('estimates singing pitch accurately for male (120Hz) and female (280Hz) tones and ignores silence', () => {
    const sr = 48000;
    const silence = new Float32Array(2048);
    expect(estimatePitchHz(silence, sr)).toBeNull();

    const maleHz = estimatePitchHz(generateSine(120, sr, 2048), sr);
    expect(maleHz).not.toBeNull();
    expect(Math.abs((maleHz ?? 0) - 120)).toBeLessThanOrEqual(4);

    const femaleHz = estimatePitchHz(generateSine(280, sr, 2048), sr);
    expect(femaleHz).not.toBeNull();
    expect(Math.abs((femaleHz ?? 0) - 280)).toBeLessThanOrEqual(6);
  });

  it('classifies deep male vs bright female voices and adapts EQ/Gain safely', () => {
    const deepSamples: VocalSample[] = Array.from({ length: 10 }, () => ({
      rms: 0.1, // soft singer
      pitchHz: 118,
      lowEnergy: 0.6,
      midEnergy: 0.5,
      highEnergy: 0.3,
      voiced: true,
    }));
    const deepReport = analyzeVocalSamples(deepSamples, DEFAULT_PRESETS[0]);
    expect(deepReport?.voiceClass).toBe('deep-male');
    expect(deepReport?.recommendedPatch.eq.bass).toBeLessThan(0);
    expect(deepReport?.recommendedPatch.micGain).toBeGreaterThan(1.3);

    const femaleSamples: VocalSample[] = Array.from({ length: 10 }, () => ({
      rms: 0.55, // strong belter
      pitchHz: 275,
      lowEnergy: 0.3,
      midEnergy: 0.55,
      highEnergy: 0.65,
      voiced: true,
    }));
    const femaleReport = analyzeVocalSamples(femaleSamples, DEFAULT_PRESETS[0]);
    expect(femaleReport?.voiceClass).toBe('bright-female');
    expect(femaleReport?.recommendedPatch.eq.bass).toBeGreaterThan(0);
    expect(femaleReport?.recommendedPatch.compressor.ratio).toBeGreaterThanOrEqual(5);
  });

  it('smoothly blends presets without abrupt jumps', () => {
    const base = structuredClone(DEFAULT_PRESETS[0]);
    const report = analyzeVocalSamples(
      [{ rms: 0.1, pitchHz: 120, lowEnergy: 0.5, midEnergy: 0.5, highEnergy: 0.5, voiced: true }],
      base
    )!;
    const blended = blendPresetSmoothly(base, report.recommendedPatch, 0.3);
    expect(blended.eq.bass).toBeLessThan(base.eq.bass);
    expect(blended.eq.bass).toBeGreaterThan(report.recommendedPatch.eq.bass);
  });
});
