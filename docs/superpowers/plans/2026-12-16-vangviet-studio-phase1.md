# VangViet Studio (Phase 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build VangViet Studio Phase 1 — an integrated Vietnamese home karaoke web/desktop-ready application with real-time digital vocal DSP (Echo, Reverb, EQ, Compressor, Anti-Feedback), Bluetooth Amply & Vang simulator (Jarguar PA-203N, Vang số X5/X12, Loa kéo DSP, Studio Direct), Tone Preset manager (`.ktone.json`), local/demo/YouTube karaoke player with key shift, mixed/vocal-only recorder, and a commercial roadmap viewer — architected around an IPC-clean `IAudioEngine` ready for Phase 2 Tauri v2 (Windows + Android) + Rust DSP.

**Architecture:** React 19 + TypeScript + Vite + Tailwind CSS + Zustand on the UI/state layer, talking exclusively through an IPC-clean `IAudioEngine` contract to `WebAudioEngine` (split Vocal / Music / Live-Monitor / Delay-Compensated Record buses). Tone Presets (`.ktone.json` v1) are strictly separated from local Device/Bluetooth Calibration profiles.

**Tech Stack:** Vite, React, TypeScript, Tailwind CSS, Zustand, Lucide React, Vitest.

**Spec:** `e:\TEmp\karaoke-studio\docs\superpowers\specs\2026-12-16-karaoke-dsp-studio-design.md`

## Global Constraints

- Project root: `e:\TEmp\karaoke-studio` (Windows environment with Node.js/npm and Rust available; no Flutter).
- `IAudioEngine` MUST NOT expose raw Web Audio types (`AudioContext`, `AudioNode`, `AnalyserNode`) to React components; meters and FFT data flow as plain numeric `MeterFrame` snapshots.
- `.ktone.json` schema (`schemaVersion: 1`) MUST only contain portable tone/DSP/amp-character fields and MUST NEVER overwrite device/Bluetooth calibration (`syncOffsetMs`, `safetyLimiterEnabled`, `outputDeviceId`, `roomAntiFeedback`).
- Signal chain MUST split Vocal Bus (with Amply saturation/contour) from Music Bus (no nonlinear amp saturation on backing tracks) and provide a `DelayNode`-compensated Record Bus supporting both `mix` and `vocal-only` recording modes.
- Live mic monitor is ON by default with a dedicated Mute/Volume slider, 400ms soft-ramp on enable, runaway feedback auto-attenuation, `echoCancellation: false` default (with user toggle), and 2-band Anti-Feedback (manual + FFT Scan & Lock).
- UI labels and user-facing copy are in clear, approachable Vietnamese, responsive for both PC desktop (3-column console) and Android/mobile screens (4-tab bottom bar).

## Review Focus

- **Malformed or malicious `.ktone.json` import** (missing fields, out-of-range gain/feedback values like `feedback: 5.0` that would cause infinite oscillation, or injected Bluetooth device fields) -> validator clamps all DSP parameters to safe ranges, strips unknown/device fields, and rejects invalid JSON with a clear Vietnamese error message (tested in Task 2).
- **Bluetooth HFP conflict** (user selects the same Bluetooth headset/speaker for both Mic Input and Audio Output) -> `detectBluetoothHfpConflict()` flags a warning advising a wired/USB/laptop mic so OS does not degrade audio to 8kHz mono HFP (tested in Task 2).
- **Zero-duration or negative-offset `.lrc` timestamps and Bluetooth sync offset** -> `getActiveLrcIndex()` handles unsorted timestamps, missing tags, and large `syncOffsetMs` (0–350ms) without crashing or returning out-of-bounds indices (tested in Task 2).
- **DSP safety limits on Echo feedback & WaveShaper curves** -> Echo feedback strictly clamped `<= 0.88`, WaveShaper transfer curves finite and bounded in `[-1, 1]` with no `NaN`/`Infinity` even at extreme warmth/gain (tested in Task 3).
- **Switching or importing a preset while Bluetooth calibration is active** -> Zustand store updates `activePreset` without mutating `deviceProfile.bluetoothMode` or `deviceProfile.roomAntiFeedback` (tested in Task 5).

---

## File Structure

- `package.json`, `vite.config.ts`, `vitest.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src/index.css` — Project scaffold & styling.
- `src/types/audio.ts` — All shared TypeScript interfaces (`TonePreset`, `DeviceProfile`, `AmpModelId`, `MeterFrame`, `RecordingItem`, `LrcLine`, `IAudioEngine`).
- `src/data/defaultPresets.ts` — 8 Vietnamese karaoke presets, 4 Amp/Vang hardware models, default `DeviceProfile`.
- `src/utils/ktoneSchema.ts` — `.ktone.json` v1 export, validation, clamping, and safe import.
- `src/utils/lrcParser.ts` — `.lrc` lyric parser and Bluetooth-offset-aware active line lookup.
- `src/utils/bluetoothGuard.ts` — HFP same-device detector and YouTube URL ID extractor.
- `src/utils/dspMath.ts` — Amply soft-clip WaveShaper curves, algorithmic stereo Reverb IR generator, semitone pitch ratio, WAV encoder.
- `src/audio/DemoBeatSynthesizer.ts` — Built-in Bolero & Pop demo backing track AudioBuffer synthesizer.
- `src/audio/WebAudioEngine.ts` — Full `IAudioEngine` Web Audio implementation with split buses, Bluetooth sync delay, soft-ramp monitor, runaway feedback guard, FFT feedback scanner, and `setSinkId` output routing.
- `src/store/useStudioStore.ts` — Zustand store with `localStorage` persistence separating `presets` (CRUD, A/B compare) from `deviceProfile` and `recordings`.
- `src/components/TopBar.tsx` — Header, Mic enable/monitor controls, Input/Output device selector, HFP warning banner, Quick Record, Master VU.
- `src/components/PresetSidebar.tsx` — Preset browser, search/filter, A/B compare, CRUD, `.ktone.json` import/export.
- `src/components/VangConsole.tsx` — Real-time Vang Điện Tử controls (EQ, Echo, Reverb, Compressor, 2-band Anti-Feedback + FFT Scan) & Spectrum/VU canvas.
- `src/components/AmplyBluetoothPanel.tsx` — 4 Amp/Vang hardware cards, Warmth/Bass Boost, Bluetooth Mode, Sync Offset (0–350ms), Safety Limiter, AEC toggle.
- `src/components/KaraokePlayerPanel.tsx` — Local audio/video loader, Demo Beat selector, YouTube embed tab, Key Shift (-6..+6), Tempo, Vocal Cut, `.lrc` display.
- `src/components/RecordingsPanel.tsx` — Recording mode (`mix` / `vocal-only`), start/stop timer, playback, rename, delete, download.
- `src/components/CommercialModal.tsx` — Commercial roadmap & monetization deck modal (PC + Android Tauri v2 + Rust DSP).
- `src/App.tsx` — Responsive 3-column PC console + 4-tab Android/mobile layout.

---

### Task 1: Project Scaffolding, Core Types & Default Vietnamese Presets

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `src/main.tsx`, `src/index.css`
- Create: `src/types/audio.ts`
- Create: `src/data/defaultPresets.ts`
- Test: `src/data/defaultPresets.test.ts`

**Interfaces:**
- Produces:
  - `AmpModelId = 'jarguar203n' | 'vangsoX5' | 'loakeoDsp' | 'studioDirect'`
  - `PresetCategory = 'bolero' | 'pop' | 'remix' | 'studio' | 'mc' | 'custom'`
  - `VoiceType = 'male' | 'female' | 'universal'`
  - `RecordingMode = 'mix' | 'vocal-only'`
  - `TonePreset`, `DeviceProfile`, `MeterFrame`, `AudioDeviceItem`, `FeedbackScanResult`, `RecordingItem`, `LrcLine`, `IAudioEngine` in `src/types/audio.ts`
  - `AMP_MODELS`, `DEFAULT_PRESETS`, `DEFAULT_DEVICE_PROFILE` in `src/data/defaultPresets.ts`

- [ ] **Step 1: Initialize Vite + React + TypeScript project and install dependencies**

Run in `e:\TEmp\karaoke-studio`:
```powershell
npm init -y
npm install react react-dom zustand lucide-react
npm install -D vite @vitejs/plugin-react typescript @types/react @types/react-dom tailwindcss @tailwindcss/vite vitest jsdom
```
Configure `package.json` scripts (`dev`, `build`, `preview`, `test`), `vite.config.ts`, `vitest.config.ts`, `tsconfig.json`, `index.html`, `src/index.css`.

- [ ] **Step 2: Create `src/types/audio.ts` with the IPC-clean `IAudioEngine` contract and data types**

Define all types from the spec (Section 5.1 & 5.3) with zero Web Audio API types exported.

- [ ] **Step 3: Write the failing test `src/data/defaultPresets.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { DEFAULT_PRESETS, AMP_MODELS, DEFAULT_DEVICE_PROFILE } from './defaultPresets';

describe('defaultPresets & AMP_MODELS', () => {
  it('provides 8 built-in Vietnamese karaoke presets with schemaVersion 1 and safe DSP bounds', () => {
    expect(DEFAULT_PRESETS).toHaveLength(8);
    const ids = new Set(DEFAULT_PRESETS.map((p) => p.id));
    expect(ids.size).toBe(8);
    for (const p of DEFAULT_PRESETS) {
      expect(p.schemaVersion).toBe(1);
      expect(p.echo.feedback).toBeLessThanOrEqual(0.85);
      expect(p.reverb.mix).toBeGreaterThanOrEqual(0);
      expect(p.reverb.mix).toBeLessThanOrEqual(1);
      expect(Object.keys(AMP_MODELS)).toContain(p.ampModel);
    }
  });

  it('defines all 4 karaoke amp/vang hardware models', () => {
    expect(Object.keys(AMP_MODELS)).toEqual([
      'jarguar203n',
      'vangsoX5',
      'loakeoDsp',
      'studioDirect',
    ]);
  });

  it('sets safe defaults on DeviceProfile (AEC off, monitor on, safety limiter on)', () => {
    expect(DEFAULT_DEVICE_PROFILE.aecEnabled).toBe(false);
    expect(DEFAULT_DEVICE_PROFILE.micMonitorMuted).toBe(false);
    expect(DEFAULT_DEVICE_PROFILE.bluetoothMode.safetyLimiterEnabled).toBe(true);
    expect(DEFAULT_DEVICE_PROFILE.roomAntiFeedback.notches).toHaveLength(2);
  });
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npx vitest run src/data/defaultPresets.test.ts`
Expected: FAIL because `defaultPresets.ts` does not exist yet.

- [ ] **Step 5: Implement `src/data/defaultPresets.ts`**

Define the 4 `AMP_MODELS` (`jarguar203n`, `vangsoX5`, `loakeoDsp`, `studioDirect`), 8 `DEFAULT_PRESETS` (Bolero Trữ Tình, Nhạc Trẻ Sáng Giọng, Remix Sôi Động, Giọng Nam Trầm, Giọng Nữ Cao, Hát Loa Bluetooth Ấm, Thu Âm Studio Mộc, MC / Phát Biểu), and `DEFAULT_DEVICE_PROFILE`.

- [ ] **Step 6: Run test to verify it passes**

Run: `npx vitest run src/data/defaultPresets.test.ts`
Expected: PASS (3 tests).

---

### Task 2: `.ktone.json` Schema Validator, `.lrc` Parser & Bluetooth HFP Guard

**Files:**
- Create: `src/utils/ktoneSchema.ts`
- Create: `src/utils/lrcParser.ts`
- Create: `src/utils/bluetoothGuard.ts`
- Test: `src/utils/domainUtils.test.ts`

**Interfaces:**
- Consumes: `TonePreset`, `LrcLine`, `AudioDeviceItem` from `src/types/audio.ts`
- Produces:
  - `serializeKtone(preset: TonePreset): string`
  - `parseAndValidateKtone(jsonText: string): { ok: true; preset: TonePreset } | { ok: false; error: string }`
  - `parseLrc(content: string): LrcLine[]`
  - `getActiveLrcIndex(lines: LrcLine[], currentTimeSec: number, syncOffsetMs?: number): number`
  - `detectBluetoothHfpConflict(input: AudioDeviceItem | undefined, output: AudioDeviceItem | undefined): { hasConflict: boolean; message: string | null }`
  - `extractYouTubeVideoId(urlOrId: string): string | null`

- [ ] **Step 1: Write the failing tests in `src/utils/domainUtils.test.ts`**

Test:
1. `parseAndValidateKtone` round-trips a valid preset, clamps extreme values (`echo.feedback: 5.0 -> 0.88`, `micGain: 99 -> 2.5`), strips injected `bluetoothMode` / `outputDeviceId` keys, and rejects invalid JSON or wrong `schemaVersion`.
2. `parseLrc` parses `[mm:ss.xx]` timestamps, sorts out-of-order lines, ignores metadata tags (`[ar:...]`), and `getActiveLrcIndex` applies `syncOffsetMs` safely without returning out-of-bounds indices.
3. `detectBluetoothHfpConflict` detects same Bluetooth device on input & output (matching `groupId` or normalized Bluetooth device name) and returns `hasConflict: false` when mic is USB/laptop and output is Bluetooth speaker.
4. `extractYouTubeVideoId` extracts 11-char ID from `youtube.com/watch?v=...`, `youtu.be/...`, `youtube.com/embed/...`, and returns `null` for invalid URLs.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/utils/domainUtils.test.ts`
Expected: FAIL (missing modules).

- [ ] **Step 3: Implement `src/utils/ktoneSchema.ts`, `src/utils/lrcParser.ts`, and `src/utils/bluetoothGuard.ts`**

Implement pure functions matching the signatures above with clear Vietnamese error/warning strings.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/utils/domainUtils.test.ts`
Expected: PASS.

---

### Task 3: Pure DSP Math, WAV Encoder & Demo Beat Synthesizer

**Files:**
- Create: `src/utils/dspMath.ts`
- Create: `src/audio/DemoBeatSynthesizer.ts`
- Test: `src/utils/dspMath.test.ts`

**Interfaces:**
- Consumes: `AmpModelId` from `src/types/audio.ts`
- Produces:
  - `createAmpSaturationCurve(model: AmpModelId, warmth: number, samples?: number): Float32Array`
  - `generateReverbImpulseData(sampleRate: number, decaySec: number, brightness: number): { left: Float32Array; right: Float32Array }`
  - `semitonesToPlaybackRate(semitones: number): number`
  - `findFeedbackPeak(fftDb: Float32Array, sampleRate: number, fftSize: number, minHz?: number, maxHz?: number): { frequency: number; peakDb: number } | null`
  - `encodeWavBlob(channels: Float32Array[], sampleRate: number): Blob`
  - `synthesizeDemoBeat(ctx: BaseAudioContext, style: 'bolero' | 'pop'): AudioBuffer` in `src/audio/DemoBeatSynthesizer.ts`

- [ ] **Step 1: Write the failing tests in `src/utils/dspMath.test.ts`**

Test:
1. `createAmpSaturationCurve` produces finite values bounded in `[-1, 1]` for all 4 `AmpModelId`s even at `warmth = 0` and `warmth = 1.5`, with `studioDirect` remaining linear.
2. `generateReverbImpulseData` returns stereo buffers of expected length (`Math.floor(sampleRate * decaySec)`), decaying smoothly toward 0 at the tail.
3. `semitonesToPlaybackRate(0) === 1`, `semitonesToPlaybackRate(12) === 2`, `semitonesToPlaybackRate(-12) === 0.5`.
4. `findFeedbackPeak` accurately identifies a synthetic resonance peak bin (e.g., 2400Hz) above surrounding noise floor and returns `null` on flat noise.
5. `encodeWavBlob` outputs a `Blob` of type `audio/wav` with valid `RIFF` / `WAVE` header size matching `44 + samples * channels * 2`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/utils/dspMath.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `src/utils/dspMath.ts` and `src/audio/DemoBeatSynthesizer.ts`**

Implement pure DSP curves (tanh/asymmetric tube soft-clip for `jarguar203n`, crisp clean limiter curve for `vangsoX5`, punchy saturation for `loakeoDsp`, linear for `studioDirect`), stereo exponential-decay filtered noise IR, FFT peak finder, 16-bit PCM WAV encoder, and a pleasant musical chord+rhythm synthesizer for Bolero (slow 4/4 Am-Dm-E7-Am) and Pop (upbeat C-G-Am-F) demo beats.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/utils/dspMath.test.ts`
Expected: PASS.

---

### Task 4: `WebAudioEngine` Implementing `IAudioEngine`

**Files:**
- Create: `src/audio/WebAudioEngine.ts`
- Test: `src/audio/WebAudioEngine.test.ts`

**Interfaces:**
- Consumes: `IAudioEngine`, `TonePreset`, `DeviceProfile`, `MeterFrame`, `RecordingMode`, `FeedbackScanResult` from `src/types/audio.ts`; `dspMath.ts`; `DemoBeatSynthesizer.ts`
- Produces:
  - `export class WebAudioEngine implements IAudioEngine`
  - `export const audioEngine: IAudioEngine` (singleton instance)

- [ ] **Step 1: Write the failing test `src/audio/WebAudioEngine.test.ts`**

Test core engine contract with mocked/stubbed `AudioContext` (since jsdom lacks Web Audio):
- Applying a `TonePreset` updates internal state and clamps echo feedback `<= 0.88` without mutating `DeviceProfile`.
- Applying `DeviceProfile` updates Bluetooth `syncOffsetMs` delay target (0..0.35s) and monitor mute/gain.
- `getMeterFrame()` returns plain numeric snapshot (`micLevel`, `musicLevel`, `masterLevel`, `feedbackGuardActive`, `spectrum: number[]`) with zero Web Audio objects.
- `setPitchSemitones()` clamps to `[-6, 6]` and `setTempo()` clamps to `[0.75, 1.25]`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/audio/WebAudioEngine.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `src/audio/WebAudioEngine.ts`**

Implement the full split-bus graph from Spec Section 5.2:
- Mic capture (`getUserMedia` with `echoCancellation: deviceProfile.aecEnabled`, `noiseSuppression: false`, `autoGainControl: false`).
- Vocal chain: Gain -> HPF 80Hz -> 3-Band EQ -> 2 Anti-Feedback Notch Biquads -> Compressor -> Parallel Dry + Echo (DelayNode + Feedback Gain + HiCut Lowpass) + Reverb (ConvolverNode with generated IR + Pre-delay) -> Vocal Amply Stage (`WaveShaperNode` + Amp EQ Contour) -> Split to:
  1. `micMonitorGain` (400ms linear ramp on enable + runaway feedback guard checking mic RMS/peak over 1.2s) -> Live Master
  2. `vocalRecordGain` -> Record Mix Bus
- Music chain: Local audio/video (`HTMLMediaElement` via `attachMediaElement` or decoded `AudioBuffer` / Demo Beat) -> Pitch/Key Shift (`detune`/`playbackRate` preserving pitch via granular/rate control) -> Mid-Side Vocal Cut matrix -> `musicVolumeGain` -> Split to:
  1. Live Master
  2. `btSyncDelayNode` (`syncOffsetMs / 1000`) -> `musicRecordGain` -> Record Mix Bus (muted when `RecordingMode === 'vocal-only'`, active when `'mix'`).
- Live Master -> Bluetooth Speaker Profile EQ + Safety `DynamicsCompressorNode` Limiter -> `ctx.destination` (with `ctx.setSinkId?.(outputDeviceId)` when supported).
- Recording via `MediaRecorder` on `MediaStreamAudioDestinationNode` (with duration tracking & Blob output).
- `scanFeedback()` reading vocal FFT and returning top peak frequency to lock a room notch filter.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/audio/WebAudioEngine.test.ts`
Expected: PASS.

---

### Task 5: Zustand Studio Store (Presets, A/B Compare, Device Profile & Recordings)

**Files:**
- Create: `src/store/useStudioStore.ts`
- Test: `src/store/useStudioStore.test.ts`

**Interfaces:**
- Consumes: `TonePreset`, `DeviceProfile`, `RecordingItem`, `RecordingMode`, `LrcLine` from `src/types/audio.ts`; `DEFAULT_PRESETS`, `DEFAULT_DEVICE_PROFILE`; `ktoneSchema.ts`
- Produces:
  - `useStudioStore` hook with state & actions: `presets`, `activePresetId`, `workingPreset`, `abSlot`, `slotAPreset`, `slotBPreset`, `deviceProfile`, `recordings`, `selectPreset`, `updateWorkingPreset`, `saveWorkingAsNew`, `overwriteActivePreset`, `deletePreset`, `toggleFavorite`, `switchAbSlot`, `importKtoneJson`, `exportActiveKtoneJson`, `updateDeviceProfile`, `addRecording`, `renameRecording`, `deleteRecording`.

- [ ] **Step 1: Write the failing test `src/store/useStudioStore.test.ts`**

Test:
1. Store initializes with 8 default presets and `DEFAULT_DEVICE_PROFILE`.
2. Switching presets or importing a `.ktone.json` updates `workingPreset` and **NEVER** overwrites `deviceProfile.bluetoothMode` or `deviceProfile.roomAntiFeedback`.
3. A/B compare (`switchAbSlot('B')` -> edit echo -> `switchAbSlot('A')`) preserves both configurations cleanly.
4. CRUD: `saveWorkingAsNew`, `overwriteActivePreset`, `deletePreset` (prevents deleting the last remaining preset), `toggleFavorite`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/store/useStudioStore.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `src/store/useStudioStore.ts`**

Persist `presets`, `activePresetId`, and `deviceProfile` to `localStorage` under versioned keys (`vangviet_presets_v1`, `vangviet_device_v1`).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/store/useStudioStore.test.ts`
Expected: PASS.

---

### Task 6: TopBar, PresetSidebar, VangConsole & AmplyBluetoothPanel UI

**Files:**
- Create: `src/components/TopBar.tsx`
- Create: `src/components/PresetSidebar.tsx`
- Create: `src/components/VangConsole.tsx`
- Create: `src/components/AmplyBluetoothPanel.tsx`

**Interfaces:**
- Consumes: `useStudioStore`, `audioEngine`, `AMP_MODELS`, `detectBluetoothHfpConflict`
- Produces: The 4 core console UI components with Vietnamese labels, dark pro-audio aesthetic (amber/emerald/cyan LED accents), real-time Canvas Spectrum/VU visualizer, interactive Echo/Reverb/EQ/Compressor/Anti-Feedback controls, 4 clickable Amply/Vang hardware simulator cards, and Bluetooth calibration controls.

- [ ] **Step 1: Implement `src/components/TopBar.tsx`**

Include: VangViet Studio branding, Mic On/Off button with status LED, Mic Monitor Mute + Volume slider, Input/Output device dropdowns (with `setSinkId` support check + HFP conflict warning banner), Quick Record button, Master VU bar, and "Bản Thương Mại" button.

- [ ] **Step 2: Implement `src/components/PresetSidebar.tsx`**

Include: Search input, Category/Voice filter chips, 1-click preset cards (showing amp badge & favorite star), A/B compare toggle, Save / Save As New / Duplicate / Delete buttons, and `.ktone.json` Import/Export triggers with toast feedback.

- [ ] **Step 3: Implement `src/components/VangConsole.tsx`**

Include: Live Spectrum & Mic/Music/Master VU canvas (polling `audioEngine.getMeterFrame()` via `requestAnimationFrame`), Mic Gain + Noise Gate, 3-Band EQ (Bass/Mid/Treble), Echo module (On/Off, Mix, Delay ms, Repeat/Feedback, Hi-Cut), Reverb module (On/Off, Mix, Decay, Pre-delay, Brightness), Compressor, and Room Anti-Feedback (2 manual notch controls + **"Quét & Chặn hú" FFT** button).

- [ ] **Step 4: Implement `src/components/AmplyBluetoothPanel.tsx`**

Include: 4 visual hardware cards (**Jarguar PA-203N**, **Vang Số X5/X12**, **Loa Kéo DSP**, **Studio Direct**) with description of tonal character, Warmth & Bass Boost sliders, Bluetooth Mode toggle, Bluetooth Sync Offset slider (`0–350ms`) with explanation, Safety Limiter toggle, Speaker Profile selector, Browser AEC toggle, and live HFP/Runaway-Guard status card.

---

### Task 7: KaraokePlayerPanel, RecordingsPanel, CommercialModal & Responsive App Assembly

**Files:**
- Create: `src/components/KaraokePlayerPanel.tsx`
- Create: `src/components/RecordingsPanel.tsx`
- Create: `src/components/CommercialModal.tsx`
- Modify: `src/App.tsx`, `src/main.tsx`, `src/index.css`

**Interfaces:**
- Consumes: `useStudioStore`, `audioEngine`, `parseLrc`, `getActiveLrcIndex`, `extractYouTubeVideoId`, components from Task 6.
- Produces: Complete runnable application in `e:\TEmp\karaoke-studio`.

- [ ] **Step 1: Implement `src/components/KaraokePlayerPanel.tsx`**

Include:
- Mode switcher: **Nhạc từ máy / Beat mẫu** vs. **YouTube Karaoke** (with clear Vietnamese note on browser CORS limitation for YouTube pitch-shift/mix recording).
- Built-in 1-click Demo Beat buttons (**Beat Bolero Mẫu**, **Beat Nhạc Trẻ Mẫu**) + local `.mp3`/`.wav`/`.mp4`/`.webm` file picker (renders `<video>` when video file is loaded).
- Play/Pause, seek bar, Music Volume, **Tăng/Giảm Tông (`-6` to `+6` bán cung)**, Tempo (`0.75x`–`1.25x`), and **Tách Lời (Vocal Cut)** toggle.
- `.lrc` file loader + synced karaoke lyrics display compensated by `bluetoothMode.syncOffsetMs`.

- [ ] **Step 2: Implement `src/components/RecordingsPanel.tsx`**

Include: Recording mode toggle (**Trộn Nhạc + Giọng** vs. **Chỉ Ghi Giọng**), Start/Stop button with live timer, takes list with inline `<audio>` player, rename, delete, and Download (`.webm`/`.wav`).

- [ ] **Step 3: Implement `src/components/CommercialModal.tsx`**

Present the commercial proposal from Spec Section 6 cleanly inside the app (Positioning, 4 Revenue Streams: Freemium/Pro 49k–399k–799k, Tone Marketplace 70/30, Hardware Bundle B2B2C, Pro Technician License; and 3-Phase Technical Roadmap to Tauri v2 Windows `.exe` + Android `.apk` + Rust `cpal`/Oboe DSP).

- [ ] **Step 4: Wire everything in `src/App.tsx` with responsive PC + Android layout**

- Sync `workingPreset` and `deviceProfile` changes to `audioEngine`.
- Desktop (`lg+`): 3-column studio console (PresetSidebar | VangConsole & AmplyBluetoothPanel tabs | KaraokePlayerPanel + RecordingsPanel).
- Mobile/Android (`<lg`): 4-tab bottom navigation bar (`Hát Karaoke` | `Vang & Mic` | `Âm ly BT` | `Tone & Thu âm`).

- [ ] **Step 5: Run full test suite and production build verification**

Run:
```powershell
npx vitest run
npm run build
```
Expected: All Vitest unit tests PASS and `vite build` succeeds with 0 TypeScript or bundle errors.
