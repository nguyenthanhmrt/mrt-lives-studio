import type {
  AudioDeviceItem,
  AutoTuneLiveStatus,
  DeviceProfile,
  DjFxType,
  DrumPadId,
  FeedbackScanResult,
  IAudioEngine,
  MeterFrame,
  RecordingMode,
  TonePreset,
} from '../types/audio';
import { DEFAULT_DEVICE_PROFILE, DEFAULT_PRESETS } from '../data/defaultPresets';
import {
  createAmpSaturationCurve,
  encodeWavBlob,
  findFeedbackPeak,
  generateReverbImpulseData,
  semitonesToPlaybackRate,
} from '../utils/dspMath';
import {
  isAndroidNativeMicAvailable,
  startAndroidNativeMic,
} from '../utils/androidMicBridge';
import { synthesizeDemoBeat } from './DemoBeatSynthesizer';
import { computeSpectralBands, estimatePitchHz, type VocalSample } from '../utils/vocalAnalyzer';

type ExtendedAudioContext = AudioContext & {
  setSinkId?: (sinkId: string) => Promise<void>;
};

export class WebAudioEngine implements IAudioEngine {
  private ctx: ExtendedAudioContext | null = null;
  private initialized = false;

  // Current logical state (always valid even before AudioContext starts)
  private currentPreset: TonePreset = structuredClone(DEFAULT_PRESETS[0]);
  private currentDevice: DeviceProfile = structuredClone(DEFAULT_DEVICE_PROFILE);
  private musicVolume = 0.75;
  private pitchSemitones = 0;
  private tempoRate = 1.0;
  private vocalCutEnabled = false;

  // Mic & Vocal Bus nodes
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private remoteMicStream: MediaStream | null = null;
  private remoteMicSource: MediaStreamAudioSourceNode | null = null;
  private remoteMicKeepaliveEl: HTMLAudioElement | null = null;
  private remotePcmNode: AudioWorkletNode | null = null;
  private remotePcmFallbackProc: ScriptProcessorNode | null = null;
  private remotePcmFallbackRing: Float32Array = new Float32Array(16384);
  private remotePcmFallbackRead = 0;
  private remotePcmFallbackWrite = 0;
  private remotePcmFallbackAvail = 0;
  private remotePcmActive = false;
  private nativeAndroidMicStop: (() => void) | null = null;
  private micGainNode: GainNode | null = null;

  // Aux / Line-In / Mic 2 source
  private auxStream: MediaStream | null = null;
  private auxSource: MediaStreamAudioSourceNode | null = null;
  private auxGainNode: GainNode | null = null;
  private auxVolume = 0.85;
  private auxRouteThroughVang = false;

  // PC / Laptop System & Tab Audio Capture
  private systemStream: MediaStream | null = null;
  private systemSource: MediaStreamAudioSourceNode | null = null;
  private systemGainNode: GainNode | null = null;
  private systemVolume = 0.85;
  private hpfNode: BiquadFilterNode | null = null;
  private eqBass: BiquadFilterNode | null = null;
  private eqMid: BiquadFilterNode | null = null;
  private eqTreble: BiquadFilterNode | null = null;
  private notch1: BiquadFilterNode | null = null;
  private notch2: BiquadFilterNode | null = null;
  private vocalComp: DynamicsCompressorNode | null = null;
  private autoTuneNode: AudioWorkletNode | null = null;
  private autoTuneStatus: AutoTuneLiveStatus = {
    active: false,
    detectedNote: '--',
    targetNote: '--',
    centsOff: 0,
  };

  // Echo & Reverb parallel sends
  private dryGain: GainNode | null = null;
  private echoSendGain: GainNode | null = null;
  private echoDelay: DelayNode | null = null;
  private echoFeedback: GainNode | null = null;
  private echoHiCut: BiquadFilterNode | null = null;
  private reverbSendGain: GainNode | null = null;
  private reverbPreDelay: DelayNode | null = null;
  private reverbConvolver: ConvolverNode | null = null;
  private lastReverbKey = '';

  // Vocal Amply & Warmth Stage
  private ampShaper: WaveShaperNode | null = null;
  private ampLowShelf: BiquadFilterNode | null = null;
  private ampPresence: BiquadFilterNode | null = null;

  // Split vocal outputs: Live Monitor vs Record Tap
  private micMonitorGain: GainNode | null = null;
  private vocalRecordGain: GainNode | null = null;

  // Music Bus nodes
  private musicInputGain: GainNode | null = null;
  private stemBassCutFilter: BiquadFilterNode | null = null;
  private djColorFilter: BiquadFilterNode | null = null;
  private vocalCutSplitter: ChannelSplitterNode | null = null;
  private vocalCutInvertGain: GainNode | null = null;
  private vocalCutDryGain: GainNode | null = null;
  private vocalCutWetGain: GainNode | null = null;
  private musicVolumeGain: GainNode | null = null;
  private btSyncDelayNode: DelayNode | null = null;
  private musicRecordGain: GainNode | null = null;

  // Attached MediaElement & Demo Beat playback
  private attachedMediaEl: HTMLMediaElement | null = null;
  private attachedMediaSource: MediaElementAudioSourceNode | null = null;
  private demoBuffer: AudioBuffer | null = null;
  private demoSource: AudioBufferSourceNode | null = null;
  private demoPlaying = false;
  private demoStartCtxTime = 0;
  private demoOffsetSec = 0;

  // Live Master & Bluetooth Speaker Protection
  private btSpeakerEqLow: BiquadFilterNode | null = null;
  private btSpeakerEqHigh: BiquadFilterNode | null = null;
  private safetyLimiter: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;

  // Analysers (never exposed outside engine)
  private micAnalyser: AnalyserNode | null = null;
  private musicAnalyser: AnalyserNode | null = null;
  private masterAnalyser: AnalyserNode | null = null;
  private micTimeData: Float32Array<ArrayBuffer> = new Float32Array(512);
  private musicTimeData: Float32Array<ArrayBuffer> = new Float32Array(512);
  private masterTimeData: Float32Array<ArrayBuffer> = new Float32Array(512);
  private masterFreqData: Uint8Array<ArrayBuffer> = new Uint8Array(64);
  private micFftDb: Float32Array<ArrayBuffer> = new Float32Array(1024);

  // Runaway feedback guard state
  private highMicFrames = 0;
  private feedbackGuardActive = false;

  // Recording state
  private recordMixGain: GainNode | null = null;
  private recordDest: MediaStreamAudioDestinationNode | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordChunks: Blob[] = [];
  private wavRecordMode = false;
  private wavProcessor: ScriptProcessorNode | null = null;
  private wavSilentGain: GainNode | null = null;
  private wavLeftChunks: Float32Array[] = [];
  private wavRightChunks: Float32Array[] = [];
  private recordStartMs = 0;
  private recordingActive = false;

  async init(): Promise<void> {
    if (this.initialized && this.ctx) {
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      throw new Error('Trình duyệt không hỗ trợ Web Audio API.');
    }

    const ctx = new AudioCtx({ latencyHint: 'interactive' }) as ExtendedAudioContext;
    this.ctx = ctx;

    // 1. Vocal Chain
    this.micGainNode = ctx.createGain();
    this.hpfNode = ctx.createBiquadFilter();
    this.hpfNode.type = 'highpass';
    this.hpfNode.frequency.value = 80;

    this.eqBass = ctx.createBiquadFilter();
    this.eqBass.type = 'lowshelf';
    this.eqBass.frequency.value = 120;

    this.eqMid = ctx.createBiquadFilter();
    this.eqMid.type = 'peaking';
    this.eqMid.frequency.value = 1200;
    this.eqMid.Q.value = 1.1;

    this.eqTreble = ctx.createBiquadFilter();
    this.eqTreble.type = 'highshelf';
    this.eqTreble.frequency.value = 6500;

    this.notch1 = ctx.createBiquadFilter();
    this.notch1.type = 'peaking';
    this.notch1.Q.value = 8;

    this.notch2 = ctx.createBiquadFilter();
    this.notch2.type = 'peaking';
    this.notch2.Q.value = 8;

    this.vocalComp = ctx.createDynamicsCompressor();
    this.vocalComp.knee.value = 12;
    this.vocalComp.attack.value = 0.005;
    this.vocalComp.release.value = 0.12;

    this.micAnalyser = ctx.createAnalyser();
    this.micAnalyser.fftSize = 2048;
    this.micTimeData = new Float32Array(this.micAnalyser.fftSize);
    this.micFftDb = new Float32Array(this.micAnalyser.frequencyBinCount);

    // Parallel Dry + Echo + Reverb
    this.dryGain = ctx.createGain();
    this.dryGain.gain.value = 1.0;

    this.echoSendGain = ctx.createGain();
    this.echoDelay = ctx.createDelay(1.0);
    this.echoFeedback = ctx.createGain();
    this.echoHiCut = ctx.createBiquadFilter();
    this.echoHiCut.type = 'lowpass';

    this.reverbSendGain = ctx.createGain();
    this.reverbPreDelay = ctx.createDelay(0.2);
    this.reverbConvolver = ctx.createConvolver();

    // Vocal Amply & Warmth Stage
    this.ampShaper = ctx.createWaveShaper();
    this.ampShaper.oversample = '2x';
    this.ampLowShelf = ctx.createBiquadFilter();
    this.ampLowShelf.type = 'lowshelf';
    this.ampLowShelf.frequency.value = 140;
    this.ampPresence = ctx.createBiquadFilter();
    this.ampPresence.type = 'peaking';
    this.ampPresence.frequency.value = 3200;
    this.ampPresence.Q.value = 0.9;

    // Split vocal outputs
    this.micMonitorGain = ctx.createGain();
    this.micMonitorGain.gain.value = 0;
    this.vocalRecordGain = ctx.createGain();
    this.vocalRecordGain.gain.value = 1.0;

    // Connect Vocal Chain
    this.micGainNode.connect(this.hpfNode);
    this.hpfNode.connect(this.eqBass);
    this.eqBass.connect(this.eqMid);
    this.eqMid.connect(this.eqTreble);
    this.eqTreble.connect(this.notch1);
    this.notch1.connect(this.notch2);
    this.notch2.connect(this.vocalComp);
    this.vocalComp.connect(this.micAnalyser);

    // Parallel Sends -> Amply Stage (with optional real-time Auto-Tune AudioWorklet)
    let vocalPostComp: AudioNode = this.vocalComp;
    if (ctx.audioWorklet) {
      try {
        await ctx.audioWorklet.addModule('/autotune-processor.js');
        const atNode = new AudioWorkletNode(ctx, 'autotune-processor', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [2],
        });
        atNode.port.onmessage = (ev: MessageEvent<AutoTuneLiveStatus>) => {
          if (ev.data && typeof ev.data.targetNote === 'string') {
            this.autoTuneStatus = ev.data;
          }
        };
        this.vocalComp.connect(atNode);
        this.autoTuneNode = atNode;
        vocalPostComp = atNode;
      } catch {
        this.autoTuneNode = null;
      }
    }

    vocalPostComp.connect(this.dryGain);
    this.dryGain.connect(this.ampShaper);

    vocalPostComp.connect(this.echoSendGain);
    this.echoSendGain.connect(this.echoDelay);
    this.echoDelay.connect(this.echoHiCut);
    this.echoHiCut.connect(this.echoFeedback);
    this.echoFeedback.connect(this.echoDelay);
    this.echoHiCut.connect(this.ampShaper);

    vocalPostComp.connect(this.reverbSendGain);
    this.reverbSendGain.connect(this.reverbPreDelay);
    this.reverbPreDelay.connect(this.reverbConvolver);
    this.reverbConvolver.connect(this.ampShaper);

    this.ampShaper.connect(this.ampLowShelf);
    this.ampLowShelf.connect(this.ampPresence);
    this.ampPresence.connect(this.micMonitorGain);
    this.ampPresence.connect(this.vocalRecordGain);

    // 2. Music Bus (with Mid-Side Vocal Cut & BT Sync Delay for Recording)
    this.musicInputGain = ctx.createGain();
    this.auxGainNode = ctx.createGain();
    this.auxGainNode.gain.value = this.auxVolume;
    this.systemGainNode = ctx.createGain();
    this.systemGainNode.gain.value = this.systemVolume;
    this.systemGainNode.connect(this.musicInputGain);
    this.vocalCutDryGain = ctx.createGain();
    this.vocalCutWetGain = ctx.createGain();
    this.vocalCutSplitter = ctx.createChannelSplitter(2);
    this.vocalCutInvertGain = ctx.createGain();
    this.vocalCutInvertGain.gain.value = -1;

    this.musicVolumeGain = ctx.createGain();
    this.musicVolumeGain.gain.value = this.musicVolume;

    this.stemBassCutFilter = ctx.createBiquadFilter();
    this.stemBassCutFilter.type = 'highpass';
    this.stemBassCutFilter.frequency.value = 20;

    this.djColorFilter = ctx.createBiquadFilter();
    this.djColorFilter.type = 'allpass';
    this.djColorFilter.frequency.value = 1000;
    this.djColorFilter.Q.value = 1.2;

    this.musicAnalyser = ctx.createAnalyser();
    this.musicAnalyser.fftSize = 512;
    this.musicTimeData = new Float32Array(this.musicAnalyser.fftSize);

    this.btSyncDelayNode = ctx.createDelay(0.5);
    this.musicRecordGain = ctx.createGain();
    this.musicRecordGain.gain.value = 1.0;

    // Normal path
    this.musicInputGain.connect(this.vocalCutDryGain);
    this.vocalCutDryGain.connect(this.stemBassCutFilter);

    // Vocal Cut path (L - R cancels center-panned lead vocals)
    this.musicInputGain.connect(this.vocalCutSplitter);
    this.vocalCutSplitter.connect(this.vocalCutWetGain, 0);
    this.vocalCutSplitter.connect(this.vocalCutInvertGain, 1);
    this.vocalCutInvertGain.connect(this.vocalCutWetGain);
    this.vocalCutWetGain.connect(this.stemBassCutFilter);

    this.stemBassCutFilter.connect(this.djColorFilter);
    this.djColorFilter.connect(this.musicVolumeGain);
    this.musicVolumeGain.connect(this.musicAnalyser);

    // 3. Live Master Bus (Bluetooth Speaker EQ + Safety Limiter)
    this.btSpeakerEqLow = ctx.createBiquadFilter();
    this.btSpeakerEqLow.type = 'lowshelf';
    this.btSpeakerEqLow.frequency.value = 95;
    this.btSpeakerEqHigh = ctx.createBiquadFilter();
    this.btSpeakerEqHigh.type = 'highshelf';
    this.btSpeakerEqHigh.frequency.value = 7500;

    this.safetyLimiter = ctx.createDynamicsCompressor();
    this.safetyLimiter.threshold.value = -3;
    this.safetyLimiter.knee.value = 2;
    this.safetyLimiter.ratio.value = 16;
    this.safetyLimiter.attack.value = 0.002;
    this.safetyLimiter.release.value = 0.08;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 1.0;

    this.masterAnalyser = ctx.createAnalyser();
    this.masterAnalyser.fftSize = 128;
    this.masterTimeData = new Float32Array(this.masterAnalyser.fftSize);
    this.masterFreqData = new Uint8Array(this.masterAnalyser.frequencyBinCount);

    // Sum Vocal Monitor + Music into Live Master
    this.micMonitorGain.connect(this.btSpeakerEqLow);
    this.musicVolumeGain.connect(this.btSpeakerEqLow);

    this.btSpeakerEqLow.connect(this.btSpeakerEqHigh);
    this.btSpeakerEqHigh.connect(this.safetyLimiter);
    this.safetyLimiter.connect(this.masterGain);
    this.masterGain.connect(this.masterAnalyser);
    this.masterGain.connect(ctx.destination);

    // 4. Record Mix Bus (Delay-compensated Music + Wet Vocal)
    this.recordMixGain = ctx.createGain();
    this.recordMixGain.gain.value = 1.0;
    this.recordDest = ctx.createMediaStreamDestination();
    this.vocalRecordGain.connect(this.recordMixGain);
    this.musicVolumeGain.connect(this.btSyncDelayNode);
    this.btSyncDelayNode.connect(this.musicRecordGain);
    this.musicRecordGain.connect(this.recordMixGain);
    this.recordMixGain.connect(this.recordDest);

    this.initialized = true;
    this.setVocalCut(this.vocalCutEnabled);
    this.applyPreset(this.currentPreset);
    await this.applyDeviceProfile(this.currentDevice);
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
  }

  async startMic(deviceId?: string, aecEnabled?: boolean): Promise<void> {
    await this.init();
    if (!this.ctx || !this.micGainNode || !this.micMonitorGain) return;

    this.stopMic();

    // Android Tauri App: use native Kotlin AudioRecord bridge (bypasses WebView getUserMedia bugs)
    if (isAndroidNativeMicAvailable()) {
      await this.startRemotePcmMic();
      try {
        const handle = startAndroidNativeMic((pcm) => {
          this.pushRemotePcmChunk(pcm);
        });
        this.nativeAndroidMicStop = handle.stop;
        return;
      } catch (err) {
        this.stopRemotePcmMic();
        throw err;
      }
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        'Trình duyệt chặn Micro vì không phải HTTPS/localhost. Hãy mở bằng http://localhost:5173/ trên máy tính.'
      );
    }

    const useAec = aecEnabled ?? this.currentDevice.aecEnabled;
    const constraints: MediaStreamConstraints = {
      audio: {
        deviceId: deviceId && deviceId !== 'default' ? { exact: deviceId } : undefined,
        echoCancellation: useAec,
        noiseSuppression: false,
        autoGainControl: false,
      },
    };

    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    this.micStream = stream;
    this.micSource = this.ctx.createMediaStreamSource(stream);
    this.micSource.connect(this.micGainNode);

    // Safe-start 400ms soft-ramp on monitor to prevent sudden feedback blast
    this.feedbackGuardActive = false;
    this.highMicFrames = 0;
    const now = this.ctx.currentTime;
    const targetMon = this.currentDevice.micMonitorMuted ? 0 : this.currentDevice.micMonitorVolume;
    this.micMonitorGain.gain.cancelScheduledValues(now);
    this.micMonitorGain.gain.setValueAtTime(0, now);
    this.micMonitorGain.gain.linearRampToValueAtTime(targetMon, now + 0.4);
  }

  stopMic(): void {
    if (this.nativeAndroidMicStop) {
      this.nativeAndroidMicStop();
      this.nativeAndroidMicStop = null;
      this.stopRemotePcmMic();
    }
    if (this.micSource) {
      this.micSource.disconnect();
      this.micSource = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    this.feedbackGuardActive = false;
    this.highMicFrames = 0;
    if (this.ctx && this.micMonitorGain && !this.isMicActive()) {
      this.micMonitorGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    }
  }

  isMicActive(): boolean {
    return Boolean(
      (this.micStream && this.micStream.active) ||
        (this.remoteMicStream && this.remoteMicStream.active) ||
        this.remotePcmActive
    );
  }

  async connectRemoteMicStream(stream: MediaStream): Promise<void> {
    await this.init();
    if (!this.ctx || !this.micGainNode || !this.micMonitorGain) return;

    this.disconnectRemoteMicStream();

    // Chromium requires a muted <audio> sink for remote WebRTC streams to pump audio into Web Audio API
    const keepalive = document.createElement('audio');
    keepalive.srcObject = stream;
    keepalive.muted = true;
    void keepalive.play().catch(() => {});
    this.remoteMicKeepaliveEl = keepalive;

    this.remoteMicStream = stream;
    this.remoteMicSource = this.ctx.createMediaStreamSource(stream);
    this.remoteMicSource.connect(this.micGainNode);

    // Smooth 400ms soft-ramp monitor gain so phone vocal is heard immediately through Vang & Amply
    this.feedbackGuardActive = false;
    this.highMicFrames = 0;
    const now = this.ctx.currentTime;
    const targetMon = this.currentDevice.micMonitorMuted ? 0 : this.currentDevice.micMonitorVolume;
    this.micMonitorGain.gain.cancelScheduledValues(now);
    this.micMonitorGain.gain.setValueAtTime(0, now);
    this.micMonitorGain.gain.linearRampToValueAtTime(targetMon, now + 0.4);
  }

  disconnectRemoteMicStream(): void {
    if (this.remoteMicSource) {
      this.remoteMicSource.disconnect();
      this.remoteMicSource = null;
    }
    if (this.remoteMicStream) {
      this.remoteMicStream.getTracks().forEach((t) => t.stop());
      this.remoteMicStream = null;
    }
    if (this.remoteMicKeepaliveEl) {
      this.remoteMicKeepaliveEl.srcObject = null;
      this.remoteMicKeepaliveEl = null;
    }
    if (!this.isMicActive() && this.ctx && this.micMonitorGain) {
      this.micMonitorGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    }
  }

  isRemoteMicActive(): boolean {
    return Boolean((this.remoteMicStream && this.remoteMicStream.active) || this.remotePcmActive);
  }

  async startRemotePcmMic(): Promise<void> {
    await this.init();
    if (!this.ctx || !this.micGainNode || !this.micMonitorGain) return;
    this.stopRemotePcmMic();

    let workletOk = false;
    if (this.ctx.audioWorklet) {
      try {
        await this.ctx.audioWorklet.addModule('/remote-mic-player.js');
        const node = new AudioWorkletNode(this.ctx, 'remote-mic-player', {
          numberOfInputs: 0,
          numberOfOutputs: 1,
          outputChannelCount: [2],
        });
        node.connect(this.micGainNode);
        this.remotePcmNode = node;
        workletOk = true;
      } catch {
        workletOk = false;
      }
    }

    if (!workletOk) {
      // Zero-fail fallback ring-buffer player for Android OEM WebViews without AudioWorklet
      this.remotePcmFallbackRead = 0;
      this.remotePcmFallbackWrite = 0;
      this.remotePcmFallbackAvail = 0;
      const proc = this.ctx.createScriptProcessor(1024, 0, 2);
      proc.onaudioprocess = (ev) => {
        const out0 = ev.outputBuffer.getChannelData(0);
        const out1 = ev.outputBuffer.getChannelData(1);
        const len = out0.length;
        const size = this.remotePcmFallbackRing.length;
        if (this.remotePcmFallbackAvail < len) {
          out0.fill(0);
          out1.fill(0);
          return;
        }
        for (let i = 0; i < len; i++) {
          const v = this.remotePcmFallbackRing[this.remotePcmFallbackRead];
          this.remotePcmFallbackRead = (this.remotePcmFallbackRead + 1) % size;
          this.remotePcmFallbackAvail--;
          out0[i] = v;
          out1[i] = v;
        }
      };
      proc.connect(this.micGainNode);
      this.remotePcmFallbackProc = proc;
    }

    this.remotePcmActive = true;
    this.feedbackGuardActive = false;
    this.highMicFrames = 0;

    const now = this.ctx.currentTime;
    const targetMon = this.currentDevice.micMonitorMuted ? 0 : this.currentDevice.micMonitorVolume;
    this.micMonitorGain.gain.cancelScheduledValues(now);
    this.micMonitorGain.gain.setValueAtTime(0, now);
    this.micMonitorGain.gain.linearRampToValueAtTime(targetMon, now + 0.35);
  }

  pushRemotePcmChunk(pcmInt16: Int16Array): void {
    if (!this.remotePcmActive) return;
    if (this.remotePcmNode) {
      this.remotePcmNode.port.postMessage(pcmInt16);
      return;
    }
    if (this.remotePcmFallbackProc) {
      const size = this.remotePcmFallbackRing.length;
      for (let i = 0; i < pcmInt16.length; i++) {
        this.remotePcmFallbackRing[this.remotePcmFallbackWrite] = pcmInt16[i] / 32768.0;
        this.remotePcmFallbackWrite = (this.remotePcmFallbackWrite + 1) % size;
        if (this.remotePcmFallbackAvail < size) {
          this.remotePcmFallbackAvail++;
        } else {
          this.remotePcmFallbackRead = (this.remotePcmFallbackRead + 1) % size;
        }
      }
      if (this.remotePcmFallbackAvail > 4096) {
        const drop = this.remotePcmFallbackAvail - 1024;
        this.remotePcmFallbackRead = (this.remotePcmFallbackRead + drop) % size;
        this.remotePcmFallbackAvail -= drop;
      }
    }
  }

  stopRemotePcmMic(): void {
    if (this.remotePcmNode) {
      this.remotePcmNode.port.postMessage('reset');
      this.remotePcmNode.disconnect();
      this.remotePcmNode = null;
    }
    if (this.remotePcmFallbackProc) {
      this.remotePcmFallbackProc.disconnect();
      this.remotePcmFallbackProc = null;
    }
    this.remotePcmFallbackRead = 0;
    this.remotePcmFallbackWrite = 0;
    this.remotePcmFallbackAvail = 0;
    this.remotePcmActive = false;
    if (!this.isMicActive() && this.ctx && this.micMonitorGain) {
      this.micMonitorGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    }
  }

  async startAuxInput(deviceId?: string, routeThroughVang = false): Promise<void> {
    await this.init();
    if (!this.ctx || !this.auxGainNode || !this.micGainNode || !this.musicInputGain) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Trình duyệt không hỗ trợ bắt nguồn Line-In / Mic 2 ở địa chỉ hiện tại.');
    }

    this.stopAuxInput();
    this.auxRouteThroughVang = routeThroughVang;

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: deviceId && deviceId !== 'default' ? { exact: deviceId } : undefined,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    this.auxStream = stream;
    this.auxSource = this.ctx.createMediaStreamSource(stream);
    this.auxSource.connect(this.auxGainNode);
    this.reconnectAuxRoute();
  }

  private reconnectAuxRoute(): void {
    if (!this.auxGainNode || !this.micGainNode || !this.musicInputGain) return;
    try {
      this.auxGainNode.disconnect();
    } catch {
      // ignore
    }
    if (this.auxRouteThroughVang) {
      this.auxGainNode.connect(this.micGainNode);
    } else {
      this.auxGainNode.connect(this.musicInputGain);
    }
  }

  stopAuxInput(): void {
    if (this.auxSource) {
      this.auxSource.disconnect();
      this.auxSource = null;
    }
    if (this.auxStream) {
      this.auxStream.getTracks().forEach((t) => t.stop());
      this.auxStream = null;
    }
  }

  isAuxActive(): boolean {
    return Boolean(this.auxStream && this.auxStream.active);
  }

  setAuxVolume(volume: number): void {
    this.auxVolume = Math.min(1.5, Math.max(0, volume));
    if (this.ctx && this.auxGainNode) {
      this.auxGainNode.gain.setTargetAtTime(this.auxVolume, this.ctx.currentTime, 0.02);
    }
  }

  setAuxRouteThroughVang(enabled: boolean): void {
    this.auxRouteThroughVang = enabled;
    this.reconnectAuxRoute();
  }

  async startSystemAudioCapture(): Promise<void> {
    await this.init();
    if (!this.ctx || !this.systemGainNode) return;
    if (!navigator.mediaDevices?.getDisplayMedia) {
      throw new Error('Trình duyệt không hỗ trợ bắt âm thanh PC/Tab (dùng Chrome/Edge trên máy tính).');
    }

    this.stopSystemAudioCapture();
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      } as MediaTrackConstraints,
    });

    // We only need the audio track; stop video immediately so there is no screen capture overhead
    stream.getVideoTracks().forEach((t) => t.stop());
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) {
      throw new Error('Bạn chưa tick ô "Chia sẻ âm thanh (Share audio)" khi chọn tab/màn hình PC.');
    }

    const audioOnlyStream = new MediaStream(audioTracks);
    this.systemStream = audioOnlyStream;
    this.systemSource = this.ctx.createMediaStreamSource(audioOnlyStream);
    this.systemSource.connect(this.systemGainNode);
  }

  stopSystemAudioCapture(): void {
    if (this.systemSource) {
      this.systemSource.disconnect();
      this.systemSource = null;
    }
    if (this.systemStream) {
      this.systemStream.getTracks().forEach((t) => t.stop());
      this.systemStream = null;
    }
  }

  isSystemAudioActive(): boolean {
    return Boolean(this.systemStream && this.systemStream.active);
  }

  setSystemAudioVolume(volume: number): void {
    this.systemVolume = Math.min(1.5, Math.max(0, volume));
    if (this.ctx && this.systemGainNode) {
      this.systemGainNode.gain.setTargetAtTime(this.systemVolume, this.ctx.currentTime, 0.02);
    }
  }

  applyPreset(preset: TonePreset): void {
    const safeFeedback = Math.min(0.88, Math.max(0, preset.echo.feedback));
    this.currentPreset = {
      ...structuredClone(preset),
      echo: { ...preset.echo, feedback: safeFeedback },
    };

    if (!this.ctx || !this.initialized) return;
    const now = this.ctx.currentTime;

    this.micGainNode?.gain.setTargetAtTime(
      Math.min(2.5, Math.max(0, preset.micGain)),
      now,
      0.02
    );

    this.eqBass?.gain.setTargetAtTime(preset.eq.bass, now, 0.02);
    this.eqMid?.gain.setTargetAtTime(preset.eq.mid, now, 0.02);
    this.eqTreble?.gain.setTargetAtTime(preset.eq.treble, now, 0.02);

    if (this.vocalComp) {
      this.vocalComp.threshold.setTargetAtTime(
        preset.compressor.enabled ? preset.compressor.threshold : 0,
        now,
        0.02
      );
      this.vocalComp.ratio.setTargetAtTime(
        preset.compressor.enabled ? preset.compressor.ratio : 1,
        now,
        0.02
      );
    }

    // Real-Time Auto-Tune Worklet parameters
    if (this.autoTuneNode) {
      const at = preset.autoTune ?? {
        enabled: false,
        key: 'C',
        scale: 'minor',
        retuneSpeed: 0.72,
        strength: 0.85,
      };
      this.autoTuneNode.port.postMessage(at);
      if (!at.enabled) {
        this.autoTuneStatus = {
          active: false,
          detectedNote: '--',
          targetNote: '--',
          centsOff: 0,
        };
      }
    }

    // Echo
    this.echoSendGain?.gain.setTargetAtTime(preset.echo.enabled ? preset.echo.mix : 0, now, 0.02);
    this.echoDelay?.delayTime.setTargetAtTime(
      Math.min(0.5, Math.max(0.08, preset.echo.delayMs / 1000)),
      now,
      0.03
    );
    this.echoFeedback?.gain.setTargetAtTime(safeFeedback, now, 0.02);
    this.echoHiCut?.frequency.setTargetAtTime(preset.echo.hiCutHz, now, 0.03);

    // Reverb
    this.reverbSendGain?.gain.setTargetAtTime(
      preset.reverb.enabled ? preset.reverb.mix : 0,
      now,
      0.02
    );
    this.reverbPreDelay?.delayTime.setTargetAtTime(
      Math.min(0.08, Math.max(0, preset.reverb.preDelayMs / 1000)),
      now,
      0.02
    );

    const reverbKey = `${preset.reverb.decaySec.toFixed(2)}_${preset.reverb.brightness.toFixed(2)}`;
    if (this.reverbConvolver && reverbKey !== this.lastReverbKey) {
      const ir = generateReverbImpulseData(
        this.ctx.sampleRate,
        preset.reverb.decaySec,
        preset.reverb.brightness
      );
      const buf = this.ctx.createBuffer(2, ir.left.length, this.ctx.sampleRate);
      buf.copyToChannel(ir.left as Float32Array<ArrayBuffer>, 0);
      buf.copyToChannel(ir.right as Float32Array<ArrayBuffer>, 1);
      this.reverbConvolver.buffer = buf;
      this.lastReverbKey = reverbKey;
    }

    // Amply & Vang Simulator Character
    if (this.ampShaper) {
      this.ampShaper.curve = createAmpSaturationCurve(
        preset.ampModel,
        preset.ampWarmth
      ) as Float32Array<ArrayBuffer>;
    }

    if (this.ampLowShelf && this.ampPresence) {
      const baseBass = preset.bassBoost;
      if (preset.ampModel === 'jarguar203n') {
        this.ampLowShelf.gain.setTargetAtTime(baseBass + 2.0, now, 0.03);
        this.ampPresence.frequency.setTargetAtTime(2600, now, 0.03);
        this.ampPresence.gain.setTargetAtTime(1.5, now, 0.03);
      } else if (preset.ampModel === 'vangsoX5') {
        this.ampLowShelf.gain.setTargetAtTime(baseBass, now, 0.03);
        this.ampPresence.frequency.setTargetAtTime(4200, now, 0.03);
        this.ampPresence.gain.setTargetAtTime(3.0, now, 0.03);
      } else if (preset.ampModel === 'loakeoDsp') {
        this.ampLowShelf.gain.setTargetAtTime(baseBass + 3.5, now, 0.03);
        this.ampPresence.frequency.setTargetAtTime(3000, now, 0.03);
        this.ampPresence.gain.setTargetAtTime(2.5, now, 0.03);
      } else {
        this.ampLowShelf.gain.setTargetAtTime(baseBass, now, 0.03);
        this.ampPresence.gain.setTargetAtTime(0, now, 0.03);
      }
    }
  }

  async applyDeviceProfile(profile: DeviceProfile): Promise<void> {
    this.currentDevice = structuredClone(profile);
    if (!this.ctx || !this.initialized) return;
    const now = this.ctx.currentTime;

    // Monitor Gain (if mic active and not currently guarded)
    if (this.micMonitorGain && this.isMicActive()) {
      const target = profile.micMonitorMuted ? 0 : Math.min(1.5, Math.max(0, profile.micMonitorVolume));
      this.micMonitorGain.gain.setTargetAtTime(
        this.feedbackGuardActive ? target * 0.25 : target,
        now,
        0.03
      );
    }

    // Room Anti-Feedback Notches
    const [n1, n2] = profile.roomAntiFeedback.notches;
    if (this.notch1) {
      this.notch1.frequency.setTargetAtTime(n1.frequency, now, 0.02);
      this.notch1.Q.setTargetAtTime(n1.q, now, 0.02);
      this.notch1.gain.setTargetAtTime(
        profile.roomAntiFeedback.enabled && n1.enabled ? n1.gain : 0,
        now,
        0.02
      );
    }
    if (this.notch2) {
      this.notch2.frequency.setTargetAtTime(n2.frequency, now, 0.02);
      this.notch2.Q.setTargetAtTime(n2.q, now, 0.02);
      this.notch2.gain.setTargetAtTime(
        profile.roomAntiFeedback.enabled && n2.enabled ? n2.gain : 0,
        now,
        0.02
      );
    }

    // Bluetooth Sync Delay on Record Bus (0..350ms)
    const syncSec = profile.bluetoothMode.enabled
      ? Math.min(0.35, Math.max(0, profile.bluetoothMode.syncOffsetMs / 1000))
      : 0;
    this.btSyncDelayNode?.delayTime.setTargetAtTime(syncSec, now, 0.03);

    // Bluetooth Speaker Acoustic Compensation EQ
    if (this.btSpeakerEqLow && this.btSpeakerEqHigh) {
      if (!profile.bluetoothMode.enabled) {
        this.btSpeakerEqLow.gain.setTargetAtTime(0, now, 0.03);
        this.btSpeakerEqHigh.gain.setTargetAtTime(0, now, 0.03);
      } else {
        switch (profile.bluetoothMode.speakerProfile) {
          case 'bluetooth-portable':
            this.btSpeakerEqLow.gain.setTargetAtTime(2.5, now, 0.03);
            this.btSpeakerEqHigh.gain.setTargetAtTime(-1.5, now, 0.03);
            break;
          case 'loakeo':
            this.btSpeakerEqLow.gain.setTargetAtTime(-1.0, now, 0.03);
            this.btSpeakerEqHigh.gain.setTargetAtTime(1.5, now, 0.03);
            break;
          case 'home-hifi':
            this.btSpeakerEqLow.gain.setTargetAtTime(1.0, now, 0.03);
            this.btSpeakerEqHigh.gain.setTargetAtTime(0.5, now, 0.03);
            break;
          default:
            this.btSpeakerEqLow.gain.setTargetAtTime(0, now, 0.03);
            this.btSpeakerEqHigh.gain.setTargetAtTime(0, now, 0.03);
        }
      }
    }

    // Safety Limiter for Bluetooth Speaker protection (gentle ceiling so live speaker stays full volume)
    if (this.safetyLimiter) {
      const limiterOn = profile.bluetoothMode.safetyLimiterEnabled;
      this.safetyLimiter.threshold.setTargetAtTime(limiterOn ? -1.5 : -0.3, now, 0.02);
      this.safetyLimiter.ratio.setTargetAtTime(limiterOn ? 12 : 2, now, 0.02);
    }

    // Output Device routing via setSinkId (Chrome / Edge / Tauri WebView2)
    if (
      this.ctx.setSinkId &&
      profile.outputDeviceId &&
      profile.outputDeviceId !== 'default'
    ) {
      try {
        await this.ctx.setSinkId(profile.outputDeviceId);
      } catch {
        // Ignore if browser/OS rejects sink change
      }
    }
  }

  setMusicVolume(volume: number): void {
    this.musicVolume = Math.min(1.5, Math.max(0, volume));
    if (this.ctx && this.musicVolumeGain) {
      this.musicVolumeGain.gain.setTargetAtTime(this.musicVolume, this.ctx.currentTime, 0.02);
    }
  }

  setPitchSemitones(semitones: number): void {
    this.pitchSemitones = Math.min(6, Math.max(-6, Math.round(semitones)));
    this.applyPlaybackPitchAndTempo();
  }

  setTempo(rate: number): void {
    this.tempoRate = Math.min(1.25, Math.max(0.75, rate));
    this.applyPlaybackPitchAndTempo();
  }

  private applyPlaybackPitchAndTempo(): void {
    const pitchRatio = semitonesToPlaybackRate(this.pitchSemitones);
    if (this.demoSource) {
      this.demoSource.detune.value = this.pitchSemitones * 100;
      this.demoSource.playbackRate.value = this.tempoRate;
    }
    if (this.attachedMediaEl) {
      const el = this.attachedMediaEl as HTMLMediaElement & { preservesPitch?: boolean };
      if (this.pitchSemitones !== 0) {
        el.preservesPitch = false;
        el.playbackRate = Math.max(0.5, Math.min(2.0, this.tempoRate * pitchRatio));
      } else {
        el.preservesPitch = true;
        el.playbackRate = this.tempoRate;
      }
    }
  }

  setVocalCut(enabled: boolean): void {
    this.vocalCutEnabled = enabled;
    if (!this.ctx || !this.vocalCutDryGain || !this.vocalCutWetGain) return;
    const now = this.ctx.currentTime;
    this.vocalCutDryGain.gain.setTargetAtTime(enabled ? 0 : 1, now, 0.03);
    this.vocalCutWetGain.gain.setTargetAtTime(enabled ? 1 : 0, now, 0.03);
  }

  setStemBassCut(enabled: boolean): void {
    if (!this.ctx || !this.stemBassCutFilter) return;
    this.stemBassCutFilter.frequency.setTargetAtTime(enabled ? 240 : 20, this.ctx.currentTime, 0.03);
  }

  /**
   * Real-time DJ Sound Color / Xone VCF Filter.
   * value in [-1, +1]:
   *  -1..<-0.06 => Low-Pass sweep (220Hz .. 14kHz)
   *  -0.06..0.06 => Transparent allpass bypass
   *  >0.06..+1 => High-Pass sweep (80Hz .. 5.5kHz)
   */
  setDjFilter(value: number, resonanceQ = 1.8): void {
    if (!this.ctx || !this.djColorFilter) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(-1, Math.min(1, value));
    const safeQ = Math.max(0.7, Math.min(10, resonanceQ));

    if (Math.abs(clamped) < 0.06) {
      this.djColorFilter.type = 'allpass';
      this.djColorFilter.Q.setTargetAtTime(0.7, now, 0.03);
    } else if (clamped < 0) {
      this.djColorFilter.type = 'lowpass';
      const amt = Math.abs(clamped);
      const freq = 14000 * Math.pow(220 / 14000, amt);
      this.djColorFilter.frequency.setTargetAtTime(freq, now, 0.025);
      this.djColorFilter.Q.setTargetAtTime(safeQ, now, 0.025);
    } else {
      this.djColorFilter.type = 'highpass';
      const freq = 80 * Math.pow(5200 / 80, clamped);
      this.djColorFilter.frequency.setTargetAtTime(freq, now, 0.025);
      this.djColorFilter.Q.setTargetAtTime(safeQ, now, 0.025);
    }
  }

  async playDjFx(fx: DjFxType): Promise<void> {
    await this.init();
    if (!this.ctx || !this.musicInputGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dest = this.musicInputGain;

    if (fx === 'airhorn') {
      // Classic 3-stab reggae/DJ airhorn
      const stabs = [
        { t: 0, dur: 0.14 },
        { t: 0.17, dur: 0.14 },
        { t: 0.34, dur: 0.48 },
      ];
      for (const s of stabs) {
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, now + s.t);
        gain.gain.linearRampToValueAtTime(0.28, now + s.t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + s.t + s.dur);
        gain.connect(dest);

        for (const freq of [392, 493.88, 587.33, 784]) {
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq * 0.96, now + s.t);
          osc.frequency.exponentialRampToValueAtTime(freq, now + s.t + 0.04);
          osc.connect(gain);
          osc.start(now + s.t);
          osc.stop(now + s.t + s.dur + 0.02);
        }
      }
      return;
    }

    if (fx === 'applause') {
      // Filtered stereo crowd applause swell (1.8s)
      const dur = 1.8;
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = buf.getChannelData(ch);
        for (let i = 0; i < len; i++) {
          const t = i / len;
          const env = Math.sin(Math.PI * t) * (0.65 + 0.35 * Math.sin(i * 0.015 + ch));
          data[i] = (Math.random() * 2 - 1) * env * 0.45;
        }
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1650;
      bp.Q.value = 0.7;
      src.connect(bp);
      bp.connect(dest);
      src.start(now);
      return;
    }

    if (fx === 'riser') {
      // EDM/Karaoke Drop Riser (1.5s pitch & filter sweep)
      const dur = 1.5;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(1480, now + dur);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(300, now);
      filter.frequency.exponentialRampToValueAtTime(7500, now + dur);
      filter.Q.value = 4;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.26, now + dur - 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + dur + 0.02);
      return;
    }

    if (fx === 'vinyl-stop') {
      // Classic DJ Turntable Brake sound (0.65s descending pitch)
      const dur = 0.65;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + dur);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }
  }

  async playDrumHit(pad: DrumPadId, velocity = 0.9): Promise<void> {
    await this.init();
    if (!this.ctx || !this.musicInputGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dest = this.musicInputGain;
    const vel = Math.max(0.15, Math.min(1.2, velocity));

    const createNoiseBuffer = (durSec: number) => {
      const len = Math.max(1, Math.floor(ctx.sampleRate * durSec));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      return buf;
    };

    if (pad === 'kick') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(155, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.85 * vel, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.36);
      return;
    }

    if (pad === 'snare') {
      // Noise snap
      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer(0.18);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1100;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.45 * vel, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(dest);
      noise.start(now);

      // Snare tonal body
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(115, now + 0.09);
      const oGain = ctx.createGain();
      oGain.gain.setValueAtTime(0.35 * vel, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(oGain);
      oGain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.14);
      return;
    }

    if (pad === 'hihat-closed' || pad === 'hihat-open') {
      const dur = pad === 'hihat-closed' ? 0.065 : 0.32;
      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer(dur);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 7200;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.3 * vel, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      noise.connect(hp);
      hp.connect(gain);
      gain.connect(dest);
      noise.start(now);
      return;
    }

    if (pad === 'clap') {
      for (const offset of [0, 0.012, 0.025]) {
        const noise = ctx.createBufferSource();
        noise.buffer = createNoiseBuffer(0.13);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1350;
        bp.Q.value = 1.4;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.36 * vel, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.12);
        noise.connect(bp);
        bp.connect(gain);
        gain.connect(dest);
        noise.start(now + offset);
      }
      return;
    }

    if (pad === 'tom') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(88, now + 0.24);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.65 * vel, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.3);
      return;
    }

    if (pad === 'bolero-rim') {
      // Crisp Vietnamese Bolero woodblock / clave rimshot
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.045);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.42 * vel, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.065);
      return;
    }

    if (pad === 'crash') {
      const dur = 1.1;
      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer(dur);
      const bp = ctx.createBiquadFilter();
      bp.type = 'highpass';
      bp.frequency.value = 4600;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.32 * vel, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      noise.connect(bp);
      bp.connect(gain);
      gain.connect(dest);
      noise.start(now);
    }
  }

  async loadDemoBeat(style: 'bolero' | 'pop'): Promise<{ durationSec: number; title: string }> {
    await this.init();
    if (!this.ctx) throw new Error('AudioContext chưa sẵn sàng');
    this.pauseDemo();
    this.demoBuffer = synthesizeDemoBeat(this.ctx, style);
    this.demoOffsetSec = 0;
    return {
      durationSec: this.demoBuffer.duration,
      title: style === 'bolero' ? 'Beat Bolero Mẫu (Am • 78 BPM)' : 'Beat Nhạc Trẻ Mẫu (C • 112 BPM)',
    };
  }

  playDemo(): void {
    if (!this.ctx || !this.demoBuffer || !this.musicInputGain) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.stopDemoSourceOnly();

    const src = this.ctx.createBufferSource();
    src.buffer = this.demoBuffer;
    src.loop = true;
    src.detune.value = this.pitchSemitones * 100;
    src.playbackRate.value = this.tempoRate;
    src.connect(this.musicInputGain);

    const offset = this.demoOffsetSec % this.demoBuffer.duration;
    src.start(0, offset);
    this.demoSource = src;
    this.demoStartCtxTime = this.ctx.currentTime;
    this.demoPlaying = true;
  }

  pauseDemo(): void {
    if (this.demoPlaying && this.ctx && this.demoBuffer) {
      const elapsed = (this.ctx.currentTime - this.demoStartCtxTime) * this.tempoRate;
      this.demoOffsetSec = (this.demoOffsetSec + elapsed) % this.demoBuffer.duration;
    }
    this.stopDemoSourceOnly();
    this.demoPlaying = false;
  }

  seekDemo(timeSec: number): void {
    if (!this.demoBuffer) return;
    this.demoOffsetSec = Math.max(0, Math.min(this.demoBuffer.duration, timeSec));
    if (this.demoPlaying) {
      this.playDemo();
    }
  }

  getDemoPlaybackState(): { playing: boolean; currentTime: number; duration: number } {
    const duration = this.demoBuffer?.duration ?? 0;
    if (!this.demoPlaying || !this.ctx || duration <= 0) {
      return { playing: false, currentTime: this.demoOffsetSec, duration };
    }
    const elapsed = (this.ctx.currentTime - this.demoStartCtxTime) * this.tempoRate;
    return {
      playing: true,
      currentTime: (this.demoOffsetSec + elapsed) % duration,
      duration,
    };
  }

  private stopDemoSourceOnly(): void {
    if (this.demoSource) {
      try {
        this.demoSource.stop();
        this.demoSource.disconnect();
      } catch {
        // Ignore already stopped
      }
      this.demoSource = null;
    }
  }

  async attachMediaElement(el: HTMLMediaElement): Promise<void> {
    await this.init();
    if (!this.ctx || !this.musicInputGain) return;
    if (this.attachedMediaEl === el && this.attachedMediaSource) return;

    this.attachedMediaEl = el;
    this.attachedMediaSource = this.ctx.createMediaElementSource(el);
    this.attachedMediaSource.connect(this.musicInputGain);
    this.applyPlaybackPitchAndTempo();
  }

  scanFeedback(): FeedbackScanResult {
    if (!this.ctx || !this.micAnalyser || !this.isMicActive()) {
      return {
        detected: false,
        frequency: null,
        peakDb: null,
        message: 'Hãy bật Micro trước khi quét tần số hú.',
      };
    }

    this.micAnalyser.getFloatFrequencyData(this.micFftDb);
    const peak = findFeedbackPeak(this.micFftDb, this.ctx.sampleRate, this.micAnalyser.fftSize);
    if (!peak) {
      return {
        detected: false,
        frequency: null,
        peakDb: null,
        message: 'Không phát hiện điểm cộng hưởng hú rõ rệt — phòng hát đang ổn định.',
      };
    }

    return {
      detected: true,
      frequency: peak.frequency,
      peakDb: peak.peakDb,
      message: `Phát hiện đỉnh hú tại ${peak.frequency} Hz (${peak.peakDb} dB). Đã tự động khóa bộ lọc cắt hú!`,
    };
  }

  sampleVocalFrame(): VocalSample {
    if (!this.ctx || !this.micAnalyser || !this.isMicActive()) {
      return {
        rms: 0,
        pitchHz: null,
        lowEnergy: 0,
        midEnergy: 0,
        highEnergy: 0,
        voiced: false,
      };
    }

    this.micAnalyser.getFloatTimeDomainData(this.micTimeData);
    this.micAnalyser.getFloatFrequencyData(this.micFftDb);

    let sum = 0;
    for (let i = 0; i < this.micTimeData.length; i++) {
      sum += this.micTimeData[i] * this.micTimeData[i];
    }
    const rms = Math.sqrt(sum / this.micTimeData.length);
    const pitchHz = estimatePitchHz(this.micTimeData, this.ctx.sampleRate);
    const bands = computeSpectralBands(
      this.micFftDb,
      this.ctx.sampleRate,
      this.micAnalyser.fftSize
    );

    return {
      rms,
      pitchHz,
      ...bands,
      voiced: rms >= 0.018 && pitchHz !== null,
    };
  }

  private startDirectWavRecorder(): void {
    if (!this.ctx || !this.recordMixGain) return;
    this.wavLeftChunks = [];
    this.wavRightChunks = [];
    const proc = this.ctx.createScriptProcessor(2048, 2, 2);
    const silent = this.ctx.createGain();
    silent.gain.value = 0;

    proc.onaudioprocess = (ev) => {
      if (!this.recordingActive) return;
      const inL = ev.inputBuffer.getChannelData(0);
      const inR = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : inL;
      this.wavLeftChunks.push(new Float32Array(inL));
      this.wavRightChunks.push(new Float32Array(inR));
    };

    this.recordMixGain.connect(proc);
    proc.connect(silent);
    silent.connect(this.ctx.destination);

    this.wavProcessor = proc;
    this.wavSilentGain = silent;
    this.wavRecordMode = true;
    this.recordStartMs = Date.now();
    this.recordingActive = true;
  }

  async startRecording(mode: RecordingMode): Promise<void> {
    await this.init();
    if (!this.ctx || !this.recordDest || !this.recordMixGain || !this.musicRecordGain) {
      throw new Error('Không thể khởi tạo bộ thu âm.');
    }
    if (this.recordingActive) return;

    // Configure whether Music Bus feeds the Record Mix Bus — never reduce live master/speaker volume
    this.musicRecordGain.gain.setValueAtTime(mode === 'mix' ? 1.0 : 0.0, this.ctx.currentTime);
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(1.15, this.ctx.currentTime, 0.03);
    }

    const isAndroid =
      isAndroidNativeMicAvailable() ||
      (typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent));

    // On Android WebView, always use direct PCM WAV capture (avoids MediaRecorder codec/0-byte bugs)
    if (isAndroid || typeof MediaRecorder === 'undefined') {
      this.startDirectWavRecorder();
      return;
    }

    const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
    const supportedMime = candidates.find((m) => {
      try {
        return MediaRecorder.isTypeSupported(m);
      } catch {
        return false;
      }
    });

    try {
      this.recordChunks = [];
      this.wavRecordMode = false;
      this.mediaRecorder = supportedMime
        ? new MediaRecorder(this.recordDest.stream, { mimeType: supportedMime })
        : new MediaRecorder(this.recordDest.stream);
      this.mediaRecorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) this.recordChunks.push(ev.data);
      };
      this.mediaRecorder.start(250);
      this.recordStartMs = Date.now();
      this.recordingActive = true;
    } catch {
      // Fallback seamlessly to lossless PCM WAV recorder
      this.mediaRecorder = null;
      this.startDirectWavRecorder();
    }
  }

  async stopRecording(): Promise<{ blob: Blob; durationSec: number; mimeType: string } | null> {
    if (!this.recordingActive) return null;
    const durationSec = Math.max(0.5, (Date.now() - this.recordStartMs) / 1000);

    if (this.wavRecordMode) {
      this.recordingActive = false;
      this.wavRecordMode = false;
      if (this.wavProcessor) {
        try {
          this.wavProcessor.disconnect();
        } catch {
          // ignore
        }
        this.wavProcessor = null;
      }
      if (this.wavSilentGain) {
        try {
          this.wavSilentGain.disconnect();
        } catch {
          // ignore
        }
        this.wavSilentGain = null;
      }

      const totalSamples = this.wavLeftChunks.reduce((acc, c) => acc + c.length, 0);
      const left = new Float32Array(totalSamples);
      const right = new Float32Array(totalSamples);
      let offset = 0;
      for (let i = 0; i < this.wavLeftChunks.length; i++) {
        left.set(this.wavLeftChunks[i], offset);
        right.set(this.wavRightChunks[i], offset);
        offset += this.wavLeftChunks[i].length;
      }
      this.wavLeftChunks = [];
      this.wavRightChunks = [];

      const sr = this.ctx?.sampleRate || 48000;
      const blob = encodeWavBlob([left, right], sr);
      return { blob, durationSec, mimeType: 'audio/wav' };
    }

    if (!this.mediaRecorder) {
      this.recordingActive = false;
      return null;
    }

    const recorder = this.mediaRecorder;
    const mimeType = recorder.mimeType || 'audio/webm';

    return new Promise((resolve) => {
      recorder.onstop = () => {
        const blob = new Blob(this.recordChunks, { type: mimeType });
        this.recordChunks = [];
        this.recordingActive = false;
        this.mediaRecorder = null;
        resolve({ blob, durationSec, mimeType });
      };
      recorder.stop();
    });
  }

  isRecording(): boolean {
    return this.recordingActive;
  }

  async listAudioDevices(): Promise<AudioDeviceItem[]> {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'audioinput' || d.kind === 'audiooutput')
      .map((d, idx) => ({
        deviceId: d.deviceId,
        groupId: d.groupId,
        kind: d.kind as 'audioinput' | 'audiooutput',
        label:
          d.label ||
          (d.kind === 'audioinput' ? `Micro #${idx + 1}` : `Loa / Tai nghe #${idx + 1}`),
      }));
  }

  supportsOutputSelection(): boolean {
    const proto = typeof AudioContext !== 'undefined' ? AudioContext.prototype : undefined;
    return Boolean(proto && 'setSinkId' in proto);
  }

  private computeRms(analyser: AnalyserNode | null, buf: Float32Array<ArrayBuffer>): number {
    if (!analyser) return 0;
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) {
      sum += buf[i] * buf[i];
    }
    const rms = Math.sqrt(sum / buf.length);
    return Math.min(1, rms * 3.2);
  }

  getMeterFrame(): MeterFrame {
    const micLevel = this.isMicActive() ? this.computeRms(this.micAnalyser, this.micTimeData) : 0;
    const musicLevel = this.computeRms(this.musicAnalyser, this.musicTimeData);
    const masterLevel = this.computeRms(this.masterAnalyser, this.masterTimeData);

    // Runaway feedback auto-attenuation guard: protect on sustained clipping, auto-recover when safe
    if (this.isMicActive() && micLevel > 0.94) {
      this.highMicFrames++;
      if (this.highMicFrames > 45 && !this.feedbackGuardActive && this.ctx && this.micMonitorGain) {
        this.feedbackGuardActive = true;
        const reduced = (this.currentDevice.micMonitorMuted ? 0 : this.currentDevice.micMonitorVolume) * 0.45;
        this.micMonitorGain.gain.setTargetAtTime(reduced, this.ctx.currentTime, 0.05);
      }
    } else if (this.highMicFrames > 0) {
      this.highMicFrames = Math.max(0, this.highMicFrames - 2);
      if (this.highMicFrames === 0 && this.feedbackGuardActive && this.ctx && this.micMonitorGain) {
        this.feedbackGuardActive = false;
        const restored = this.currentDevice.micMonitorMuted ? 0 : this.currentDevice.micMonitorVolume;
        this.micMonitorGain.gain.setTargetAtTime(restored, this.ctx.currentTime, 0.15);
      }
    }

    const spectrum = new Array<number>(32).fill(0);
    if (this.masterAnalyser) {
      this.masterAnalyser.getByteFrequencyData(this.masterFreqData);
      for (let i = 0; i < 32; i++) {
        const bin = this.masterFreqData[Math.min(this.masterFreqData.length - 1, i * 2)] ?? 0;
        spectrum[i] = bin / 255;
      }
    }

    return {
      micLevel,
      musicLevel,
      masterLevel,
      feedbackGuardActive: this.feedbackGuardActive,
      spectrum,
      autoTuneStatus: this.autoTuneStatus,
    };
  }

  // Testability getters for logical state verification
  getCurrentPresetSnapshot(): TonePreset {
    return structuredClone(this.currentPreset);
  }

  getCurrentDeviceSnapshot(): DeviceProfile {
    return structuredClone(this.currentDevice);
  }

  getPlaybackParams(): { pitchSemitones: number; tempoRate: number; musicVolume: number; vocalCut: boolean } {
    return {
      pitchSemitones: this.pitchSemitones,
      tempoRate: this.tempoRate,
      musicVolume: this.musicVolume,
      vocalCut: this.vocalCutEnabled,
    };
  }

  dispose(): void {
    this.stopMic();
    this.disconnectRemoteMicStream();
    this.stopRemotePcmMic();
    this.stopAuxInput();
    this.stopSystemAudioCapture();
    this.pauseDemo();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.initialized = false;
  }
}

export const audioEngine = new WebAudioEngine();
