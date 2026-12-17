import { describe, it, expect } from 'vitest';
import {
  createAmpSaturationCurve,
  generateReverbImpulseData,
  semitonesToPlaybackRate,
  findFeedbackPeak,
  encodeWavBlob,
} from './dspMath';
import type { AmpModelId } from '../types/audio';

describe('dspMath', () => {
  it('generates finite [-1, 1] WaveShaper curves for all 4 amp models even at extreme warmth', () => {
    const models: AmpModelId[] = ['jarguar203n', 'vangsoX5', 'loakeoDsp', 'studioDirect'];
    for (const m of models) {
      for (const warmth of [0, 0.5, 1.5]) {
        const curve = createAmpSaturationCurve(m, warmth, 256);
        expect(curve.length).toBe(256);
        for (let i = 0; i < curve.length; i++) {
          expect(Number.isFinite(curve[i])).toBe(true);
          expect(curve[i]).toBeGreaterThanOrEqual(-1);
          expect(curve[i]).toBeLessThanOrEqual(1);
        }
      }
    }

    const studio = createAmpSaturationCurve('studioDirect', 1.0, 101);
    expect(studio[0]).toBeCloseTo(-1, 5);
    expect(studio[50]).toBeCloseTo(0, 5);
    expect(studio[100]).toBeCloseTo(1, 5);
  });

  it('generates stereo reverb impulse data decaying toward zero at the tail', () => {
    const ir = generateReverbImpulseData(44100, 1.5, 0.7);
    expect(ir.left.length).toBe(Math.floor(44100 * 1.5));
    expect(ir.right.length).toBe(ir.left.length);
    const tailAmp = Math.abs(ir.left[ir.left.length - 1]);
    expect(tailAmp).toBeLessThan(0.01);
  });

  it('computes semitone playback ratios accurately', () => {
    expect(semitonesToPlaybackRate(0)).toBeCloseTo(1, 5);
    expect(semitonesToPlaybackRate(12)).toBeCloseTo(2, 5);
    expect(semitonesToPlaybackRate(-12)).toBeCloseTo(0.5, 5);
  });

  it('identifies a synthetic feedback resonance peak and ignores flat noise', () => {
    const sampleRate = 48000;
    const fftSize = 2048;
    const bins = new Float32Array(fftSize / 2).fill(-72);
    expect(findFeedbackPeak(bins, sampleRate, fftSize)).toBeNull();

    const targetBin = Math.round(2400 / (sampleRate / fftSize));
    bins[targetBin] = -18;
    const peak = findFeedbackPeak(bins, sampleRate, fftSize);
    expect(peak).not.toBeNull();
    expect(Math.abs((peak?.frequency ?? 0) - 2400)).toBeLessThanOrEqual(30);
  });

  it('encodes a valid 16-bit stereo WAV Blob with correct byte length', () => {
    const left = new Float32Array(1000).fill(0.25);
    const right = new Float32Array(1000).fill(-0.25);
    const blob = encodeWavBlob([left, right], 44100);
    expect(blob.type).toBe('audio/wav');
    expect(blob.size).toBe(44 + 1000 * 2 * 2);
  });
});
