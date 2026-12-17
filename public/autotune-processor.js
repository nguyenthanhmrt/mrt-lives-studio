/**
 * Real-Time Vocal Auto-Tune AudioWorkletProcessor for MRT LIVES STUDIO.
 * Performs live F0 pitch detection + scale quantization + smooth dual-head
 * Hann-windowed granular pitch shifting inside the audio rendering thread.
 */

const KEYS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  bolero: [0, 2, 3, 5, 7, 8, 10, 11],
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};

class AutoTuneProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.enabled = false;
    this.keyIndex = 0; // C
    this.scaleName = 'minor';
    this.retuneSpeed = 0.72; // 0..1
    this.strength = 0.85; // 0..1

    // Analysis ring buffer (1024 samples ~21ms at 48kHz)
    this.analysisSize = 1024;
    this.analysisBuf = new Float32Array(this.analysisSize);
    this.analysisWrite = 0;
    this.framesSinceAnalysis = 0;

    // Granular delay line (4096 samples)
    this.delaySize = 4096;
    this.delayBuf = new Float32Array(this.delaySize);
    this.delayWrite = 0;
    this.grainSize = 1024;
    this.phase = 0;

    this.targetRatio = 1.0;
    this.currentRatio = 1.0;
    this.lastStatusPost = 0;

    this.port.onmessage = (e) => {
      const msg = e.data;
      if (!msg || typeof msg !== 'object') return;
      if (typeof msg.enabled === 'boolean') this.enabled = msg.enabled;
      if (typeof msg.key === 'string') {
        const idx = KEYS.indexOf(msg.key);
        if (idx >= 0) this.keyIndex = idx;
      }
      if (typeof msg.scale === 'string' && SCALES[msg.scale]) {
        this.scaleName = msg.scale;
      }
      if (typeof msg.retuneSpeed === 'number') {
        this.retuneSpeed = Math.max(0.05, Math.min(1, msg.retuneSpeed));
      }
      if (typeof msg.strength === 'number') {
        this.strength = Math.max(0, Math.min(1, msg.strength));
      }
    };
  }

  detectPitchHz() {
    const N = this.analysisSize;
    const buf = this.analysisBuf;
    let rms = 0;
    for (let i = 0; i < N; i++) {
      rms += buf[i] * buf[i];
    }
    rms = Math.sqrt(rms / N);
    if (rms < 0.015) return null;

    const minLag = Math.max(24, Math.floor(sampleRate / 520));
    const maxLag = Math.min(Math.floor(N / 2), Math.floor(sampleRate / 80));
    let globalMax = 0;
    const corrs = new Float32Array(maxLag + 1);

    for (let lag = minLag; lag <= maxLag; lag += 2) {
      let dot = 0;
      let e1 = 0;
      let e2 = 0;
      const limit = N - lag;
      for (let i = 0; i < limit; i += 2) {
        const a = buf[(this.analysisWrite + i) % N];
        const b = buf[(this.analysisWrite + i + lag) % N];
        dot += a * b;
        e1 += a * a;
        e2 += b * b;
      }
      const denom = Math.sqrt(e1 * e2);
      const c = denom > 1e-6 ? dot / denom : 0;
      corrs[lag] = c;
      if (c > globalMax) globalMax = c;
    }

    if (globalMax < 0.58) return null;
    const thresh = Math.max(0.58, globalMax * 0.9);
    for (let lag = minLag + 2; lag < maxLag - 2; lag += 2) {
      if (corrs[lag] >= thresh && corrs[lag] >= corrs[lag - 2] && corrs[lag] >= corrs[lag + 2]) {
        return sampleRate / lag;
      }
    }
    return null;
  }

  quantize(freqHz) {
    const rawMidi = 69 + 12 * Math.log2(freqHz / 440);
    const intervals = SCALES[this.scaleName] || SCALES.chromatic;
    const baseOct = Math.floor(rawMidi / 12) - 1;
    let bestMidi = Math.round(rawMidi);
    let bestDist = Infinity;

    for (let oct = baseOct - 1; oct <= baseOct + 2; oct++) {
      for (let i = 0; i < intervals.length; i++) {
        const cand = (oct + 1) * 12 + this.keyIndex + intervals[i];
        const dist = Math.abs(cand - rawMidi);
        if (dist < bestDist) {
          bestDist = dist;
          bestMidi = cand;
        }
      }
    }

    const targetFreq = 440 * Math.pow(2, (bestMidi - 69) / 12);
    const rawRatio = Math.max(0.78, Math.min(1.28, targetFreq / freqHz));
    const blendedRatio = 1 + (rawRatio - 1) * this.strength;

    const noteName = (m) => {
      const r = Math.round(m);
      return `${KEYS[((r % 12) + 12) % 12]}${Math.floor(r / 12) - 1}`;
    };

    return {
      ratio: blendedRatio,
      detectedNote: noteName(rawMidi),
      targetNote: noteName(bestMidi),
      centsOff: Math.round((rawMidi - bestMidi) * 100),
    };
  }

  readDelay(delaySamples) {
    const pos = this.delayWrite - delaySamples;
    const wrapped = ((pos % this.delaySize) + this.delaySize) % this.delaySize;
    const i0 = Math.floor(wrapped);
    const i1 = (i0 + 1) % this.delaySize;
    const frac = wrapped - i0;
    return this.delayBuf[i0] * (1 - frac) + this.delayBuf[i1] * frac;
  }

  process(inputs, outputs) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || !input[0] || !output || !output[0]) return true;

    const inCh = input[0];
    const outCh = output[0];

    if (!this.enabled || this.strength <= 0.01) {
      for (let i = 0; i < inCh.length; i++) {
        outCh[i] = inCh[i];
      }
      return true;
    }

    // Write incoming audio to analysis & delay buffers
    for (let i = 0; i < inCh.length; i++) {
      const x = inCh[i];
      this.analysisBuf[this.analysisWrite] = x;
      this.analysisWrite = (this.analysisWrite + 1) % this.analysisSize;

      this.delayBuf[this.delayWrite] = x;
      this.delayWrite = (this.delayWrite + 1) % this.delaySize;

      // Smooth pitch ratio tracking controlled by retuneSpeed
      const smoothCoeff = 0.001 + this.retuneSpeed * 0.018;
      this.currentRatio += (this.targetRatio - this.currentRatio) * smoothCoeff;

      // Dual-head overlapping Hann-windowed granular pitch shifter
      const rateDelta = (1 - this.currentRatio) / this.grainSize;
      this.phase = (this.phase + rateDelta + 1) % 1;
      const phase2 = (this.phase + 0.5) % 1;

      const d1 = 64 + this.phase * this.grainSize;
      const d2 = 64 + phase2 * this.grainSize;

      const w1 = 0.5 - 0.5 * Math.cos(2 * Math.PI * this.phase);
      const w2 = 0.5 - 0.5 * Math.cos(2 * Math.PI * phase2);

      const wet = this.readDelay(d1) * w1 + this.readDelay(d2) * w2;
      outCh[i] = wet;
    }

    this.framesSinceAnalysis += inCh.length;
    if (this.framesSinceAnalysis >= 512) {
      this.framesSinceAnalysis = 0;
      const hz = this.detectPitchHz();
      if (hz) {
        const q = this.quantize(hz);
        this.targetRatio = q.ratio;
        if (currentTime - this.lastStatusPost > 0.08) {
          this.lastStatusPost = currentTime;
          this.port.postMessage({
            active: true,
            detectedNote: q.detectedNote,
            targetNote: q.targetNote,
            centsOff: q.centsOff,
          });
        }
      } else {
        // Gently return to 1.0 during unvoiced consonants/silence
        this.targetRatio = 1.0;
        if (currentTime - this.lastStatusPost > 0.25) {
          this.lastStatusPost = currentTime;
          this.port.postMessage({
            active: false,
            detectedNote: '--',
            targetNote: '--',
            centsOff: 0,
          });
        }
      }
    }

    // Mirror mono vocal to right channel if stereo output
    if (output[1]) {
      output[1].set(outCh);
    }
    return true;
  }
}

registerProcessor('autotune-processor', AutoTuneProcessor);
