import { describe, it, expect } from 'vitest';
import { quantizeFrequencyToScale, midiToFreq, freqToMidi } from './autoTuneMath';

describe('autoTuneMath', () => {
  it('converts between MIDI and frequency accurately', () => {
    expect(midiToFreq(69)).toBeCloseTo(440, 5);
    expect(freqToMidi(440)).toBeCloseTo(69, 5);
  });

  it('snaps slightly flat A4 (430Hz) cleanly to A4 (440Hz) in C Major', () => {
    const res = quantizeFrequencyToScale(430, 'C', 'major');
    expect(res.targetNote).toBe('A4');
    expect(res.targetFreqHz).toBeCloseTo(440, 1);
    expect(res.pitchRatio).toBeGreaterThan(1.0);
    expect(res.centsOff).toBeLessThan(0);
  });

  it('snaps out-of-scale C#4 (~277.2Hz) to nearest C Major note (C4 or D4)', () => {
    const res = quantizeFrequencyToScale(278, 'C', 'major');
    expect(['C4', 'D4']).toContain(res.targetNote);
  });
});
