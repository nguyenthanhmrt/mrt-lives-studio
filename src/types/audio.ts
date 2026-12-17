import type { AutoTuneSettings } from '../utils/autoTuneMath';

export type AmpModelId = 'jarguar203n' | 'vangsoX5' | 'loakeoDsp' | 'studioDirect';

export type PresetCategory = 'bolero' | 'pop' | 'remix' | 'studio' | 'mc' | 'custom';

export type VoiceType = 'male' | 'female' | 'universal';

export type RecordingMode = 'mix' | 'vocal-only';

export type DjFxType = 'airhorn' | 'applause' | 'riser' | 'vinyl-stop';

export type DrumPadId =
  | 'kick'
  | 'snare'
  | 'hihat-closed'
  | 'hihat-open'
  | 'clap'
  | 'tom'
  | 'bolero-rim'
  | 'crash';

export type SpeakerProfile = 'bluetooth-portable' | 'loakeo' | 'home-hifi' | 'headphones';

export interface VocalEqSettings {
  bass: number; // -12 to +12 dB (120Hz)
  mid: number; // -12 to +12 dB (1.2kHz)
  treble: number; // -12 to +12 dB (6.5kHz)
}

export interface EchoSettings {
  enabled: boolean;
  mix: number; // 0 to 1
  delayMs: number; // 80 to 500 ms
  feedback: number; // 0 to 0.88 (safety clamped)
  hiCutHz: number; // 1500 to 10000 Hz
}

export interface ReverbSettings {
  enabled: boolean;
  mix: number; // 0 to 1
  decaySec: number; // 0.4 to 4.5 s
  preDelayMs: number; // 0 to 80 ms
  brightness: number; // 0 to 1
}

export interface CompressorSettings {
  enabled: boolean;
  threshold: number; // -40 to 0 dB
  ratio: number; // 1 to 12
}

/**
 * Portable Tone Preset (.ktone.json v1).
 * Intentionally excludes per-device Bluetooth latency calibration,
 * room anti-feedback notches, and safety limiter settings so sharing/buying
 * presets never overrides local hardware safety.
 */
export interface TonePreset {
  schemaVersion: 1;
  id: string;
  name: string;
  description: string;
  category: PresetCategory;
  voiceType: VoiceType;
  tags: string[];
  favorite: boolean;
  author: string;
  createdAt: string;
  micGain: number; // 0 to 2.5
  noiseGateThreshold: number; // -70 to -20 dB
  eq: VocalEqSettings;
  compressor: CompressorSettings;
  echo: EchoSettings;
  reverb: ReverbSettings;
  ampModel: AmpModelId;
  ampWarmth: number; // 0 to 1
  bassBoost: number; // 0 to 12 dB
  autoTune?: AutoTuneSettings;
}

export interface AntiFeedbackNotch {
  enabled: boolean;
  frequency: number; // 200 to 10000 Hz
  q: number; // 2 to 20
  gain: number; // -24 to 0 dB
}

export interface BluetoothSettings {
  enabled: boolean;
  syncOffsetMs: number; // 0 to 350 ms
  safetyLimiterEnabled: boolean;
  speakerProfile: SpeakerProfile;
}

/**
 * Local per-device audio & Bluetooth calibration profile.
 */
export interface DeviceProfile {
  inputDeviceId: string;
  outputDeviceId: string;
  micMonitorVolume: number; // 0 to 1.5
  micMonitorMuted: boolean;
  aecEnabled: boolean;
  bluetoothMode: BluetoothSettings;
  roomAntiFeedback: {
    enabled: boolean;
    notches: [AntiFeedbackNotch, AntiFeedbackNotch];
  };
}

export interface AmpModelMeta {
  id: AmpModelId;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  badge: string;
  accentColor: string;
  recommendedFor: string;
}

export interface AudioDeviceItem {
  deviceId: string;
  groupId: string;
  label: string;
  kind: 'audioinput' | 'audiooutput';
}

export interface AutoTuneLiveStatus {
  active: boolean;
  detectedNote: string;
  targetNote: string;
  centsOff: number;
}

export interface MeterFrame {
  micLevel: number; // 0..1
  musicLevel: number; // 0..1
  masterLevel: number; // 0..1
  feedbackGuardActive: boolean;
  spectrum: number[]; // 32 normalized bars 0..1
  autoTuneStatus?: AutoTuneLiveStatus;
}

export interface FeedbackScanResult {
  detected: boolean;
  frequency: number | null;
  peakDb: number | null;
  message: string;
}

export interface RecordingItem {
  id: string;
  name: string;
  mode: RecordingMode;
  durationSec: number;
  createdAt: string;
  presetName: string;
  ampModel: AmpModelId;
  mimeType: string;
  url: string;
  sizeBytes: number;
}

export interface LrcLine {
  timeSec: number;
  text: string;
}

/**
 * IPC-clean Audio Engine contract.
 * Phase 1: WebAudioEngine (Browser/PWA)
 * Phase 2: RustNativeAudioEngine (Tauri v2 Windows WASAPI/ASIO + Android Oboe)
 * Never leaks AudioContext or AudioNode instances to React components.
 */
export interface IAudioEngine {
  init(): Promise<void>;
  startMic(deviceId?: string, aecEnabled?: boolean): Promise<void>;
  stopMic(): void;
  isMicActive(): boolean;

  // Wireless Phone Mic (WebRTC or Direct WebSocket PCM stream)
  connectRemoteMicStream(stream: MediaStream): Promise<void>;
  disconnectRemoteMicStream(): void;
  startRemotePcmMic(): Promise<void>;
  pushRemotePcmChunk(pcmInt16: Int16Array): void;
  stopRemotePcmMic(): void;
  isRemoteMicActive(): boolean;

  // Multi-source inputs: Mic 2 / Line-In / Instrument + PC/Laptop System Audio
  startAuxInput(deviceId?: string, routeThroughVang?: boolean): Promise<void>;
  stopAuxInput(): void;
  isAuxActive(): boolean;
  setAuxVolume(volume: number): void;
  setAuxRouteThroughVang(enabled: boolean): void;

  startSystemAudioCapture(): Promise<void>;
  stopSystemAudioCapture(): void;
  isSystemAudioActive(): boolean;
  setSystemAudioVolume(volume: number): void;

  applyPreset(preset: TonePreset): void;
  applyDeviceProfile(profile: DeviceProfile): Promise<void>;

  setMusicVolume(volume: number): void;
  setPitchSemitones(semitones: number): void;
  setTempo(rate: number): void;
  setVocalCut(enabled: boolean): void;
  setStemBassCut(enabled: boolean): void;
  setDjFilter(value: number, resonanceQ?: number): void;
  playDjFx(fx: DjFxType): Promise<void>;
  playDrumHit(pad: DrumPadId, velocity?: number): Promise<void>;

  loadDemoBeat(style: 'bolero' | 'pop'): Promise<{ durationSec: number; title: string }>;
  attachMediaElement(el: HTMLMediaElement): Promise<void>;
  playDemo(): void;
  pauseDemo(): void;
  seekDemo(timeSec: number): void;
  getDemoPlaybackState(): { playing: boolean; currentTime: number; duration: number };

  scanFeedback(): FeedbackScanResult;
  sampleVocalFrame(): {
    rms: number;
    pitchHz: number | null;
    lowEnergy: number;
    midEnergy: number;
    highEnergy: number;
    voiced: boolean;
  };
  startRecording(mode: RecordingMode): Promise<void>;
  stopRecording(): Promise<{ blob: Blob; durationSec: number; mimeType: string } | null>;
  isRecording(): boolean;

  listAudioDevices(): Promise<AudioDeviceItem[]>;
  supportsOutputSelection(): boolean;
  getMeterFrame(): MeterFrame;
  dispose(): void;
}
