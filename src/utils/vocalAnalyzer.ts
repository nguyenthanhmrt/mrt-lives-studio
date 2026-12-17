import type { TonePreset } from '../types/audio';

export type DetectedVoiceClass = 'deep-male' | 'warm-mid' | 'bright-female';

export interface VocalSample {
  rms: number; // 0..1
  pitchHz: number | null; // 75..550 Hz when voiced
  lowEnergy: number; // 0..1 (100-350 Hz)
  midEnergy: number; // 0..1 (350-2500 Hz)
  highEnergy: number; // 0..1 (2500-8000 Hz)
  voiced: boolean;
}

export interface VocalAnalysisReport {
  voiceClass: DetectedVoiceClass;
  voiceLabel: string;
  avgPitchHz: number;
  avgRms: number;
  brightnessRatio: number;
  summary: string;
  recommendedPatch: Pick<
    TonePreset,
    'micGain' | 'eq' | 'compressor' | 'echo' | 'reverb' | 'ampWarmth'
  >;
}

/**
 * Estimates fundamental singing pitch (F0 in Hz) via normalized autocorrelation.
 * Returns null if signal is silence/unvoiced noise.
 */
export function estimatePitchHz(timeDomain: Float32Array, sampleRate: number): number | null {
  if (timeDomain.length < 512 || sampleRate <= 0) return null;

  let rms = 0;
  for (let i = 0; i < timeDomain.length; i++) {
    rms += timeDomain[i] * timeDomain[i];
  }
  rms = Math.sqrt(rms / timeDomain.length);
  if (rms < 0.015) return null; // Silence or background noise

  const minLag = Math.max(20, Math.floor(sampleRate / 520)); // ~520 Hz upper singing F0
  const maxLag = Math.min(Math.floor(timeDomain.length / 2), Math.floor(sampleRate / 75)); // ~75 Hz lower singing F0
  if (minLag >= maxLag) return null;

  const corrs = new Float32Array(maxLag + 1);
  let globalMax = 0;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let dot = 0;
    let e1 = 0;
    let e2 = 0;
    const limit = timeDomain.length - lag;
    for (let i = 0; i < limit; i++) {
      const a = timeDomain[i];
      const b = timeDomain[i + lag];
      dot += a * b;
      e1 += a * a;
      e2 += b * b;
    }
    const denom = Math.sqrt(e1 * e2);
    const corr = denom > 1e-6 ? dot / denom : 0;
    corrs[lag] = corr;
    if (corr > globalMax) globalMax = corr;
  }

  // Require clear periodicity so breath/noise isn't mistaken for pitch
  if (globalMax < 0.55) return null;

  // Pick the FIRST strong local peak (>= 90% of globalMax) to avoid octave-halving errors
  const peakThreshold = Math.max(0.55, globalMax * 0.9);
  for (let lag = minLag + 1; lag < maxLag; lag++) {
    if (corrs[lag] >= peakThreshold && corrs[lag] >= corrs[lag - 1] && corrs[lag] >= corrs[lag + 1]) {
      return Math.round(sampleRate / lag);
    }
  }

  // Fallback to global maximum lag
  let bestLag = minLag;
  for (let lag = minLag; lag <= maxLag; lag++) {
    if (corrs[lag] > corrs[bestLag]) bestLag = lag;
  }
  return Math.round(sampleRate / bestLag);
}

/**
 * Computes normalized low/mid/high band energy from dBFS FFT data.
 */
export function computeSpectralBands(
  fftDb: Float32Array,
  sampleRate: number,
  fftSize: number
): { lowEnergy: number; midEnergy: number; highEnergy: number } {
  if (fftDb.length === 0 || sampleRate <= 0 || fftSize <= 0) {
    return { lowEnergy: 0, midEnergy: 0, highEnergy: 0 };
  }
  const binHz = sampleRate / fftSize;

  const avgBand = (minHz: number, maxHz: number) => {
    const start = Math.max(1, Math.floor(minHz / binHz));
    const end = Math.min(fftDb.length - 1, Math.ceil(maxHz / binHz));
    if (start > end) return 0;
    let sum = 0;
    let count = 0;
    for (let i = start; i <= end; i++) {
      // Map [-90 dB .. -15 dB] -> [0 .. 1]
      const norm = Math.max(0, Math.min(1, (fftDb[i] + 90) / 75));
      sum += norm;
      count++;
    }
    return count > 0 ? sum / count : 0;
  };

  return {
    lowEnergy: avgBand(100, 350),
    midEnergy: avgBand(350, 2500),
    highEnergy: avgBand(2500, 8000),
  };
}

/**
 * Aggregates collected voiced samples (from a 4s voice scan or live sliding window)
 * and calculates optimal adaptive DSP adjustments while preserving user's amp model.
 */
export function analyzeVocalSamples(
  samples: VocalSample[],
  currentPreset: TonePreset
): VocalAnalysisReport | null {
  const voiced = samples.filter((s) => s.voiced && s.rms >= 0.02);
  if (voiced.length === 0) return null;

  const pitches = voiced.map((s) => s.pitchHz).filter((p): p is number => p !== null);
  const avgPitchHz =
    pitches.length > 0
      ? Math.round(pitches.reduce((a, b) => a + b, 0) / pitches.length)
      : 175;

  const avgRms = voiced.reduce((a, b) => a + b.rms, 0) / voiced.length;
  const avgLow = voiced.reduce((a, b) => a + b.lowEnergy, 0) / voiced.length;
  const avgHigh = voiced.reduce((a, b) => a + b.highEnergy, 0) / voiced.length;
  const brightnessRatio = avgHigh / Math.max(0.08, avgLow);

  // 1. Classify voice type
  let voiceClass: DetectedVoiceClass = 'warm-mid';
  let voiceLabel = 'Giọng Trung Ấm';
  let bass = 1.0;
  let mid = 1.5;
  let treble = 2.0;
  let hiCutHz = 5000;
  let reverbMix = 0.34;
  let echoMix = 0.32;
  let ampWarmth = 0.45;

  if (avgPitchHz < 155) {
    voiceClass = 'deep-male';
    voiceLabel = 'Giọng Nam Trầm';
    bass = -1.5; // Cut muddiness
    mid = 2.5; // Boost vocal clarity
    treble = 3.0; // Add air
    hiCutHz = 5600;
    echoMix = 0.3;
    reverbMix = 0.33;
    ampWarmth = 0.35;
  } else if (avgPitchHz > 225) {
    voiceClass = 'bright-female';
    voiceLabel = 'Giọng Nữ Cao / Thanh';
    bass = 2.5; // Add warm body
    mid = 1.0;
    treble = 0.5; // Prevent harshness
    hiCutHz = 4100;
    echoMix = 0.34;
    reverbMix = 0.38;
    ampWarmth = 0.56;
  }

  // 2. Spectral brightness fine-tuning (compensate dark or overly bright mics)
  if (brightnessRatio < 0.65) {
    treble = Math.min(6, treble + 1.5);
    hiCutHz = Math.min(6800, hiCutHz + 600);
  } else if (brightnessRatio > 1.35) {
    treble = Math.max(-2, treble - 1.5);
    hiCutHz = Math.max(3400, hiCutHz - 500);
  }

  // 3. Adaptive Gain & Compressor based on singing volume / mic distance
  let micGain = 1.15;
  let compThreshold = -21;
  let compRatio = 3.8;
  let loudnessNote = 'Âm lượng mic cân bằng';

  if (avgRms < 0.14) {
    micGain = 1.55;
    compThreshold = -25;
    compRatio = 3.2;
    loudnessNote = 'Giọng nhỏ / xa mic → đã tăng Gain nhẹ';
  } else if (avgRms > 0.48) {
    micGain = 0.95;
    compThreshold = -17;
    compRatio = 5.2;
    loudnessNote = 'Giọng khỏe / sát mic → đã tăng nén chống vỡ';
  }

  const summary = `${voiceLabel} (~${avgPitchHz} Hz) • ${loudnessNote}`;

  return {
    voiceClass,
    voiceLabel,
    avgPitchHz,
    avgRms,
    brightnessRatio,
    summary,
    recommendedPatch: {
      micGain,
      eq: { bass, mid, treble },
      compressor: {
        enabled: true,
        threshold: compThreshold,
        ratio: compRatio,
      },
      echo: {
        ...currentPreset.echo,
        enabled: true,
        mix: echoMix,
        hiCutHz,
      },
      reverb: {
        ...currentPreset.reverb,
        enabled: true,
        mix: reverbMix,
      },
      ampWarmth,
    },
  };
}

/**
 * Smoothly blends current preset toward recommended adaptive targets (factor 0..1)
 * so continuous Live Auto-Adapt never causes jarring audio jumps.
 */
export function blendPresetSmoothly(
  current: TonePreset,
  target: VocalAnalysisReport['recommendedPatch'],
  alpha = 0.35
): TonePreset {
  const lerp = (a: number, b: number) => Number((a + (b - a) * alpha).toFixed(2));
  return {
    ...current,
    micGain: lerp(current.micGain, target.micGain),
    ampWarmth: lerp(current.ampWarmth, target.ampWarmth),
    eq: {
      bass: lerp(current.eq.bass, target.eq.bass),
      mid: lerp(current.eq.mid, target.eq.mid),
      treble: lerp(current.eq.treble, target.eq.treble),
    },
    compressor: {
      ...current.compressor,
      threshold: Math.round(lerp(current.compressor.threshold, target.compressor.threshold)),
      ratio: lerp(current.compressor.ratio, target.compressor.ratio),
    },
    echo: {
      ...current.echo,
      mix: lerp(current.echo.mix, target.echo.mix),
      hiCutHz: Math.round(lerp(current.echo.hiCutHz, target.echo.hiCutHz)),
    },
    reverb: {
      ...current.reverb,
      mix: lerp(current.reverb.mix, target.reverb.mix),
    },
  };
}
