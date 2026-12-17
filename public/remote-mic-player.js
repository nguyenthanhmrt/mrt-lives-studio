/**
 * Low-latency Jitter-Buffered PCM Receiver AudioWorkletProcessor.
 * Receives Int16 PCM chunks from Phone Wireless Mic over WebSocket (Wi-Fi or USB)
 * and outputs glitch-free Float32 vocal audio into MRT LIVES STUDIO's Vang & Auto-Tune chain.
 */
class RemoteMicPlayerProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    // 16384-sample ring buffer (~340ms max capacity at 48kHz)
    this.bufSize = 16384;
    this.ring = new Float32Array(this.bufSize);
    this.readIdx = 0;
    this.writeIdx = 0;
    this.available = 0;
    this.primed = false;
    // Target ~25ms jitter buffer (1200 samples @ 48kHz)
    this.targetPrime = 1024;
    this.maxBuffered = 4096;

    this.port.onmessage = (ev) => {
      const data = ev.data;
      if (!data) return;
      if (data === 'reset') {
        this.readIdx = 0;
        this.writeIdx = 0;
        this.available = 0;
        this.primed = false;
        return;
      }

      // Accept Int16Array or ArrayBuffer containing Int16 PCM
      const int16 = data instanceof Int16Array ? data : new Int16Array(data);
      for (let i = 0; i < int16.length; i++) {
        this.ring[this.writeIdx] = int16[i] / 32768.0;
        this.writeIdx = (this.writeIdx + 1) % this.bufSize;
        if (this.available < this.bufSize) {
          this.available++;
        } else {
          this.readIdx = (this.readIdx + 1) % this.bufSize;
        }
      }

      // Prevent latency drift if Wi-Fi bursts pile up
      if (this.available > this.maxBuffered) {
        const drop = this.available - this.targetPrime;
        this.readIdx = (this.readIdx + drop) % this.bufSize;
        this.available -= drop;
      }

      if (!this.primed && this.available >= this.targetPrime) {
        this.primed = true;
      }
    };
  }

  process(_inputs, outputs) {
    const out = outputs[0];
    if (!out || !out[0]) return true;
    const ch0 = out[0];

    if (!this.primed || this.available < ch0.length) {
      ch0.fill(0);
      if (this.available === 0) this.primed = false;
    } else {
      for (let i = 0; i < ch0.length; i++) {
        ch0[i] = this.ring[this.readIdx];
        this.readIdx = (this.readIdx + 1) % this.bufSize;
        this.available--;
      }
    }

    if (out[1]) out[1].set(ch0);
    return true;
  }
}

registerProcessor('remote-mic-player', RemoteMicPlayerProcessor);
