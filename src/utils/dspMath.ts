import type { AmpModelId } from '../types/audio';

/**
 * Creates a WaveShaper transfer curve bounded strictly in [-1, 1] with no NaN/Infinity.
 * - jarguar203n: Asymmetric warm analog transistor/tube soft-clipping (even harmonics)
 * - vangsoX5: Clean digital soft-knee saturation for crisp headroom
 * - loakeoDsp: Punchy symmetrical hyperbolic drive for outdoor/high-SPL projection
 * - studioDirect: Linear pass-through
 */
export function createAmpSaturationCurve(
  model: AmpModelId,
  warmth: number,
  samples = 1024
): Float32Array {
  const safeWarmth = Number.isFinite(warmth) ? Math.min(1, Math.max(0, warmth)) : 0;
  const curve = new Float32Array(samples);

  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1; // -1 to +1

    if (model === 'studioDirect' || safeWarmth <= 0.001) {
      curve[i] = x;
      continue;
    }

    let y = x;
    if (model === 'jarguar203n') {
      const drive = 1 + safeWarmth * 3.2;
      // Slight asymmetry introduces warm 2nd-order harmonics reminiscent of analog karaoke amps
      const shifted = x + 0.06 * safeWarmth * x * x;
      y = Math.tanh(shifted * drive) / Math.tanh(drive);
    } else if (model === 'vangsoX5') {
      const drive = 1 + safeWarmth * 1.4;
      y = Math.atan(x * drive) / Math.atan(drive);
    } else if (model === 'loakeoDsp') {
      const drive = 1 + safeWarmth * 4.2;
      y = Math.tanh(x * drive) / Math.tanh(drive);
    }

    curve[i] = Number.isFinite(y) ? Math.max(-1, Math.min(1, y)) : 0;
  }

  return curve;
}

/**
 * Generates a synthetic stereo Impulse Response (IR) for karaoke hall/room reverb
 * so the app needs zero external audio downloads.
 */
export function generateReverbImpulseData(
  sampleRate: number,
  decaySec: number,
  brightness: number
): { left: Float32Array; right: Float32Array } {
  const safeDecay = Math.min(4.5, Math.max(0.4, Number.isFinite(decaySec) ? decaySec : 2.0));
  const safeBright = Math.min(1, Math.max(0, Number.isFinite(brightness) ? brightness : 0.6));
  const length = Math.max(1, Math.floor(sampleRate * safeDecay));

  const left = new Float32Array(length);
  const right = new Float32Array(length);

  // One-pole lowpass damping coefficient controlled by brightness
  const alpha = 0.12 + safeBright * 0.78;
  let prevL = 0;
  let prevR = 0;

  // Deterministic pseudo-random (xorshift32) for clean, reproducible stereo decorrelation
  let seedL = 0x12345678;
  let seedR = 0x9e3779b9;
  const nextRand = (s: number) => {
    let x = s | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return x;
  };

  for (let i = 0; i < length; i++) {
    const t = i / length;
    // Smooth attack (first 15ms) + exponential decay tail
    const attack = Math.min(1, i / Math.max(1, sampleRate * 0.015));
    const envelope = attack * Math.pow(1 - t, 2.6);

    seedL = nextRand(seedL);
    seedR = nextRand(seedR);
    const whiteL = (seedL / 0x7fffffff) * envelope;
    const whiteR = (seedR / 0x7fffffff) * envelope;

    prevL = prevL + alpha * (whiteL - prevL);
    prevR = prevR + alpha * (whiteR - prevR);

    left[i] = prevL;
    right[i] = prevR;
  }

  return { left, right };
}

export function semitonesToPlaybackRate(semitones: number): number {
  const clamped = Math.max(-12, Math.min(12, Number.isFinite(semitones) ? semitones : 0));
  return Math.pow(2, clamped / 12);
}

/**
 * Scans an FFT magnitude array (in dBFS) for a narrow resonant feedback peak
 * significantly above the local noise floor.
 */
export function findFeedbackPeak(
  fftDb: Float32Array,
  sampleRate: number,
  fftSize: number,
  minHz = 350,
  maxHz = 8500
): { frequency: number; peakDb: number } | null {
  if (fftDb.length === 0 || sampleRate <= 0 || fftSize <= 0) return null;

  const binHz = sampleRate / fftSize;
  const startBin = Math.max(2, Math.floor(minHz / binHz));
  const endBin = Math.min(fftDb.length - 3, Math.ceil(maxHz / binHz));
  if (startBin >= endBin) return null;

  let sum = 0;
  let count = 0;
  let maxDb = -Infinity;
  let maxBin = -1;

  for (let i = startBin; i <= endBin; i++) {
    const val = fftDb[i];
    if (!Number.isFinite(val)) continue;
    sum += val;
    count++;
    if (val > maxDb) {
      maxDb = val;
      maxBin = i;
    }
  }

  if (count === 0 || maxBin < 0) return null;
  const avgDb = sum / count;

  // Require both absolute loudness (>-45 dBFS) and clear prominence (>12 dB above average floor)
  if (maxDb > -45 && maxDb - avgDb >= 12) {
    return {
      frequency: Math.round(maxBin * binHz),
      peakDb: Math.round(maxDb * 10) / 10,
    };
  }

  return null;
}

/**
 * Encodes multi-channel Float32 PCM buffers into a standard 16-bit PCM WAV Blob.
 */
export function encodeWavBlob(channels: Float32Array[], sampleRate: number): Blob {
  const numChannels = Math.max(1, channels.length);
  const numSamples = channels[0]?.length ?? 0;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataByteLength = numSamples * blockAlign;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // 16-bit
  writeStr(36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] ?? 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([buffer], { type: 'audio/wav' });
}
