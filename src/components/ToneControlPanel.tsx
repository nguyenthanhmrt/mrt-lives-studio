import React, { useEffect, useRef, useState } from 'react';
import {
  Bluetooth,
  Circle,
  Download,
  Mic,
  Music2,
  Plus,
  Save,
  ShieldCheck,
  Sliders,
  Sparkles,
  Square,
  Star,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { audioEngine } from '../audio/WebAudioEngine';
import { AMP_MODELS } from '../data/defaultPresets';
import type { SkinConfig } from '../data/skins';
import { useStudioStore } from '../store/useStudioStore';
import type { AmpModelId, AutoTuneLiveStatus, RecordingMode } from '../types/audio';
import {
  MUSICAL_KEYS,
  SCALE_LABELS,
  type AutoTuneSettings,
  type MusicalKey,
  type MusicalScale,
} from '../utils/autoTuneMath';
import {
  analyzeVocalSamples,
  blendPresetSmoothly,
  type VocalAnalysisReport,
  type VocalSample,
} from '../utils/vocalAnalyzer';

interface ToneControlPanelProps {
  skin: SkinConfig;
  autoTuneStatus?: AutoTuneLiveStatus;
  recording: boolean;
  recordMode: RecordingMode;
  recordElapsedSec: number;
  onChangeRecordMode: (mode: RecordingMode) => void;
  onToggleRecord: () => void;
  onOpenDevices: () => void;
}

function formatDur(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m.toString().padStart(2, '0')}:${rem.toString().padStart(2, '0')}`;
}

export const ToneControlPanel: React.FC<ToneControlPanelProps> = ({
  skin,
  autoTuneStatus,
  recording,
  recordMode,
  recordElapsedSec,
  onChangeRecordMode,
  onToggleRecord,
  onOpenDevices,
}) => {
  const {
    presets,
    activePresetId,
    workingPreset,
    abSlot,
    deviceProfile,
    recordings,
    selectPreset,
    updateWorkingPreset,
    saveWorkingAsNew,
    overwriteActivePreset,
    deletePreset,
    toggleFavorite,
    switchAbSlot,
    copyAToB,
    importKtoneJson,
    exportActiveKtoneJson,
    updateDeviceProfile,
    renameRecording,
    deleteRecording,
  } = useStudioStore();

  const [modeTab, setModeTab] = useState<'easy' | 'pro' | 'recordings'>('easy');
  const [newName, setNewName] = useState('');
  const [showSaveNew, setShowSaveNew] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [scanMsg, setScanMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Auto-Vocal Calibration & Continuous Live Adapt state
  const [scanningVoice, setScanningVoice] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [liveAutoAdapt, setLiveAutoAdapt] = useState(false);
  const [vocalReport, setVocalReport] = useState<VocalAnalysisReport | null>(null);
  const liveSamplesRef = useRef<VocalSample[]>([]);

  // Continuous Live Auto-Adapt loop (samples every 160ms, gently nudges every ~2.4s when singing)
  useEffect(() => {
    if (!liveAutoAdapt) {
      liveSamplesRef.current = [];
      return;
    }
    const id = window.setInterval(() => {
      if (!audioEngine.isMicActive()) return;
      const sample = audioEngine.sampleVocalFrame();
      if (sample.voiced) {
        liveSamplesRef.current.push(sample);
        if (liveSamplesRef.current.length >= 12) {
          const current = useStudioStore.getState().workingPreset;
          const report = analyzeVocalSamples(liveSamplesRef.current, current);
          liveSamplesRef.current = [];
          if (report) {
            setVocalReport(report);
            updateWorkingPreset((p) => blendPresetSmoothly(p, report.recommendedPatch, 0.3));
          }
        }
      }
    }, 160);
    return () => window.clearInterval(id);
  }, [liveAutoAdapt, updateWorkingPreset]);

  const handleVoiceScan4s = () => {
    if (!audioEngine.isMicActive()) {
      showNotice('Hãy bấm "Bật Micro" ở thanh trên cùng trước khi quét giọng hát!');
      return;
    }
    if (scanningVoice) return;

    setScanningVoice(true);
    setScanProgress(0);
    const collected: VocalSample[] = [];
    const startMs = Date.now();
    const durationMs = 4000;

    const timer = window.setInterval(() => {
      const elapsed = Date.now() - startMs;
      setScanProgress(Math.min(100, Math.round((elapsed / durationMs) * 100)));
      collected.push(audioEngine.sampleVocalFrame());

      if (elapsed >= durationMs) {
        window.clearInterval(timer);
        setScanningVoice(false);
        setScanProgress(0);
        const current = useStudioStore.getState().workingPreset;
        const report = analyzeVocalSamples(collected, current);
        if (!report) {
          showNotice('Chưa nghe rõ giọng hát — hãy hát hoặc đọc "Alo 1 2 3 4" vào micro rồi quét lại.');
          return;
        }
        setVocalReport(report);
        updateWorkingPreset((p) => ({
          ...p,
          ...report.recommendedPatch,
        }));
        showNotice(`Đã tự chỉnh tone theo: ${report.summary}`);
      }
    }, 100);
  };

  const showNotice = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2800);
  };

  // Macro "Độ Vang" combines Echo + Reverb mix smoothly for Easy mode
  const macroVang = Math.round(((workingPreset.echo.mix + workingPreset.reverb.mix) / 2) * 100);
  const handleMacroVangChange = (pct: number) => {
    const ratio = pct / 100;
    updateWorkingPreset((p) => ({
      ...p,
      echo: { ...p.echo, enabled: ratio > 0.02, mix: Math.min(0.85, ratio * 1.05) },
      reverb: { ...p.reverb, enabled: ratio > 0.02, mix: Math.min(0.85, ratio * 0.95) },
    }));
  };

  const handleExport = () => {
    const json = exportActiveKtoneJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${workingPreset.name.toLowerCase().replace(/\s+/g, '-')}.ktone.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice(`Đã xuất "${workingPreset.name}.ktone.json"`);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = importKtoneJson(await file.text());
    showNotice(res.ok ? `Đã nhập tone "${res.preset.name}"` : res.error);
    e.target.value = '';
  };

  const handleScanFeedback = () => {
    const res = audioEngine.scanFeedback();
    setScanMsg(res.message);
    if (res.detected && res.frequency) {
      updateDeviceProfile((d) => {
        d.roomAntiFeedback.enabled = true;
        const idx = d.roomAntiFeedback.notches[0].enabled ? 1 : 0;
        d.roomAntiFeedback.notches[idx] = {
          enabled: true,
          frequency: res.frequency!,
          q: 10,
          gain: -14,
        };
        return d;
      });
    }
  };

  const activeAmp = AMP_MODELS[workingPreset.ampModel];
  const autoTune: AutoTuneSettings = workingPreset.autoTune ?? {
    enabled: false,
    key: 'A',
    scale: 'bolero',
    retuneSpeed: 0.72,
    strength: 0.85,
  };

  const updateAutoTune = (patch: Partial<AutoTuneSettings>) => {
    updateWorkingPreset((p) => ({
      ...p,
      autoTune: {
        ...(p.autoTune ?? {
          enabled: false,
          key: 'A',
          scale: 'bolero',
          retuneSpeed: 0.72,
          strength: 0.85,
        }),
        ...patch,
      },
    }));
  };

  return (
    <aside
      className={`flex h-full min-h-0 flex-col overflow-y-auto border transition-colors ${skin.panelClass} p-3.5`}
    >
      {/* Top Mode Switcher: Hát Ngay | Chỉnh Sâu | Bản Thu */}
      <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
        <div className={`grid w-full grid-cols-3 rounded-full border p-1 ${skin.subCardClass}`}>
          <button
            type="button"
            onClick={() => setModeTab('easy')}
            className={`flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-bold transition cursor-pointer ${
              modeTab === 'easy'
                ? `${skin.accentBgClass} shadow-sm`
                : skin.textMutedClass
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Hát Ngay
          </button>
          <button
            type="button"
            onClick={() => setModeTab('pro')}
            className={`flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-bold transition cursor-pointer ${
              modeTab === 'pro'
                ? `${skin.accentBgClass} shadow-sm`
                : skin.textMutedClass
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            Chỉnh Sâu
          </button>
          <button
            type="button"
            onClick={() => setModeTab('recordings')}
            className={`flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-bold transition cursor-pointer ${
              modeTab === 'recordings'
                ? 'bg-rose-500 text-white shadow-sm'
                : skin.textMutedClass
            }`}
          >
            <Circle className="h-3 w-3 fill-current" />
            Bản Thu {recordings.length > 0 ? `(${recordings.length})` : ''}
          </button>
        </div>
      </div>

      {toast && (
        <div className="mb-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
          {toast}
        </div>
      )}

      {/* ==================== TAB 1: HÁT NGAY (CLEAN & COMPACT) ==================== */}
      {modeTab === 'easy' && (
        <div className="space-y-3">
          {/* 0. Auto-Vocal AI Adaptive Card */}
          <div className={`rounded-2xl border p-3.5 space-y-2.5 ${skin.accentBorderClass}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wand2 className={`h-4 w-4 ${skin.accentTextClass}`} />
                <div>
                  <div className={`text-xs font-bold ${skin.textPrimaryClass}`}>
                    Tự Động Điều Chỉnh Theo Giọng Hát
                  </div>
                  <div className={`text-[10px] ${skin.textMutedClass}`}>
                    Phân tích cao độ (Hz), độ sáng & độ lớn micro để tự tối ưu EQ/Gain/Vang
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleVoiceScan4s}
                disabled={scanningVoice}
                className={`flex-1 rounded-xl px-3 py-2 text-xs font-bold transition cursor-pointer disabled:opacity-70 ${skin.accentBgClass}`}
              >
                {scanningVoice
                  ? `Đang nghe giọng bạn... ${scanProgress}%`
                  : 'Quét Giọng 4s & Tự Chỉnh'}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!liveAutoAdapt && !audioEngine.isMicActive()) {
                    showNotice('Bật Micro để chế độ Tự Thích Ứng Live bắt đầu theo dõi giọng hát.');
                  }
                  setLiveAutoAdapt((v) => !v);
                }}
                className={`rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                  liveAutoAdapt
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                    : `${skin.subCardClass} ${skin.textMutedClass}`
                }`}
              >
                {liveAutoAdapt ? 'Live Auto: BẬT' : 'Live Auto: TẮT'}
              </button>
            </div>

            {scanningVoice && (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/30">
                <div
                  className="h-full transition-all duration-100"
                  style={{ width: `${scanProgress}%`, backgroundColor: skin.glowColorHex }}
                />
              </div>
            )}

            {vocalReport && (
              <div className={`rounded-xl border px-2.5 py-1.5 text-[11px] ${skin.subCardClass} ${skin.textPrimaryClass}`}>
                <strong className={skin.accentTextClass}>{vocalReport.voiceLabel}</strong> ({vocalReport.avgPitchHz} Hz) —{' '}
                <span className={skin.textMutedClass}>{vocalReport.summary.split('•')[1] ?? ''}</span>
              </div>
            )}
          </div>

          {/* 0.5. Real-Time Auto-Tune (Ca Sĩ Pitch Correction) */}
          <div className={`rounded-2xl border p-3.5 space-y-3 ${skin.subCardClass}`}>
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-extrabold ${skin.textPrimaryClass}`}>
                    Auto-Tune Giọng Ca Sĩ
                  </span>
                  {autoTune.enabled && (
                    <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-400">
                      {autoTuneStatus?.active
                        ? `${autoTuneStatus.detectedNote} → ${autoTuneStatus.targetNote}`
                        : 'ĐANG CHỜ GIỌNG'}
                    </span>
                  )}
                </div>
                <div className={`text-[10px] ${skin.textMutedClass}`}>
                  Tự kéo cao độ đúng nốt nhạc real-time (không bị phô/chênh)
                </div>
              </div>
              <button
                type="button"
                onClick={() => updateAutoTune({ enabled: !autoTune.enabled })}
                className={`rounded-full px-3.5 py-1 text-xs font-bold transition cursor-pointer ${
                  autoTune.enabled ? skin.accentBgClass : 'bg-zinc-800 text-zinc-400'
                }`}
              >
                {autoTune.enabled ? 'BẬT' : 'TẮT'}
              </button>
            </div>

            {autoTune.enabled && (
              <div className="space-y-2.5 pt-1">
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={autoTune.key}
                    onChange={(e) => updateAutoTune({ key: e.target.value as MusicalKey })}
                    className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold outline-none ${skin.panelClass} ${skin.textPrimaryClass}`}
                  >
                    {MUSICAL_KEYS.map((k) => (
                      <option key={k} value={k} className="bg-zinc-900 text-white">
                        Tông bài: {k}
                      </option>
                    ))}
                  </select>
                  <select
                    value={autoTune.scale}
                    onChange={(e) => updateAutoTune({ scale: e.target.value as MusicalScale })}
                    className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold outline-none ${skin.panelClass} ${skin.textPrimaryClass}`}
                  >
                    {(Object.keys(SCALE_LABELS) as MusicalScale[]).map((sc) => (
                      <option key={sc} value={sc} className="bg-zinc-900 text-white">
                        {SCALE_LABELS[sc]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px]">
                      <span className={skin.textMutedClass}>Tốc độ bắt nốt</span>
                      <span className={`font-mono font-bold ${skin.accentTextClass}`}>
                        {Math.round(autoTune.retuneSpeed * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={autoTune.retuneSpeed}
                      onChange={(e) => updateAutoTune({ retuneSpeed: Number(e.target.value) })}
                      className="studio-slider w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px]">
                      <span className={skin.textMutedClass}>Độ kéo nốt</span>
                      <span className={`font-mono font-bold ${skin.accentTextClass}`}>
                        {Math.round(autoTune.strength * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={1}
                      step={0.05}
                      value={autoTune.strength}
                      onChange={(e) => updateAutoTune({ strength: Number(e.target.value) })}
                      className="studio-slider w-full"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 1. Amply / Vang Hardware Selector (4 Clean Pills) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Chất Âm Âm Ly / Vang
              </span>
              <span className="text-[11px] font-medium text-amber-400">{activeAmp.badge}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {Object.values(AMP_MODELS).map((amp) => {
                const selected = workingPreset.ampModel === amp.id;
                return (
                  <button
                    key={amp.id}
                    type="button"
                    onClick={() =>
                      updateWorkingPreset((p) => ({ ...p, ampModel: amp.id as AmpModelId }))
                    }
                    className={`rounded-2xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                      selected
                        ? 'border-amber-500/70 bg-amber-500/15 text-white'
                        : 'border-white/[0.06] bg-zinc-950/60 text-zinc-400 hover:border-white/15 hover:text-zinc-200'
                    }`}
                  >
                    <div className="text-xs font-bold">{amp.shortName}</div>
                    <div className="truncate text-[10px] opacity-75">{amp.tagline.split('•')[0]}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Quick 1-Tap Tone Presets */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Chọn Tone 1 Chạm
              </span>
              <span className="text-[11px] text-zinc-500">{presets.length} tone</span>
            </div>
            <div className="grid max-h-[196px] grid-cols-2 gap-2 overflow-y-auto pr-1">
              {presets.map((p) => {
                const active = p.id === activePresetId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => selectPreset(p.id)}
                    className={`group flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                      active
                        ? 'border-white/30 bg-zinc-800 text-white shadow-sm'
                        : 'border-white/[0.06] bg-zinc-950/50 text-zinc-400 hover:border-white/15 hover:text-zinc-200'
                    }`}
                  >
                    <span className="truncate text-xs font-semibold">{p.name}</span>
                    <Star
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFavorite(p.id);
                      }}
                      className={`h-3.5 w-3.5 shrink-0 ${
                        p.favorite ? 'fill-amber-400 text-amber-400' : 'text-zinc-700 group-hover:text-zinc-500'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Only 3 Big, Comfortable Sliders */}
          <div className="space-y-4 rounded-2xl border border-white/[0.06] bg-zinc-950/60 p-4">
            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-zinc-200">Âm lượng Micro</span>
                <span className="font-mono font-bold text-amber-400">
                  {Math.round(workingPreset.micGain * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={2.2}
                step={0.05}
                value={workingPreset.micGain}
                onChange={(e) =>
                  updateWorkingPreset((p) => ({ ...p, micGain: Number(e.target.value) }))
                }
                className="studio-slider studio-slider-lg w-full"
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-zinc-200">Độ Vang (Echo & Reverb)</span>
                <span className="font-mono font-bold text-amber-400">{macroVang}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={85}
                step={1}
                value={macroVang}
                onChange={(e) => handleMacroVangChange(Number(e.target.value))}
                className="studio-slider studio-slider-lg w-full"
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-zinc-200">Độ Ấm Âm Ly ({activeAmp.shortName})</span>
                <span className="font-mono font-bold text-amber-400">
                  {Math.round(workingPreset.ampWarmth * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={workingPreset.ampWarmth}
                onChange={(e) =>
                  updateWorkingPreset((p) => ({ ...p, ampWarmth: Number(e.target.value) }))
                }
                className="studio-slider studio-slider-lg w-full"
              />
            </div>
          </div>

          {/* 4. Clean Bluetooth Speaker Quick Toggle */}
          <div className="flex items-center justify-between rounded-2xl border border-white/[0.06] bg-zinc-950/60 px-4 py-3">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                  deviceProfile.bluetoothMode.enabled
                    ? 'bg-amber-500/20 text-amber-400'
                    : 'bg-zinc-900 text-zinc-500'
                }`}
              >
                <Bluetooth className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-white">Chế độ Loa Bluetooth</div>
                <button
                  type="button"
                  onClick={onOpenDevices}
                  className="text-[11px] text-zinc-400 hover:text-amber-300 underline decoration-zinc-700 cursor-pointer"
                >
                  Bù trễ {deviceProfile.bluetoothMode.syncOffsetMs}ms • Chỉnh thiết bị
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                updateDeviceProfile((d) => {
                  d.bluetoothMode.enabled = !d.bluetoothMode.enabled;
                  return d;
                })
              }
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                deviceProfile.bluetoothMode.enabled
                  ? 'bg-amber-500 text-zinc-950'
                  : 'bg-zinc-800 text-zinc-400'
              }`}
            >
              {deviceProfile.bluetoothMode.enabled ? 'BẬT' : 'TẮT'}
            </button>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: CHỈNH SÂU (PRO DSP & .KTONE) ==================== */}
      {modeTab === 'pro' && (
        <div className="space-y-4 max-h-[540px] overflow-y-auto pr-1">
          {/* Preset Management Bar: A/B, Save, Import/Export */}
          <div className="rounded-2xl border border-white/[0.06] bg-zinc-950/70 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-full bg-zinc-900 p-0.5">
                <button
                  type="button"
                  onClick={() => switchAbSlot('A')}
                  className={`rounded-full px-3 py-1 text-xs font-bold cursor-pointer ${
                    abSlot === 'A' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-400'
                  }`}
                >
                  Tone A
                </button>
                <button
                  type="button"
                  onClick={() => switchAbSlot('B')}
                  className={`rounded-full px-3 py-1 text-xs font-bold cursor-pointer ${
                    abSlot === 'B' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400'
                  }`}
                >
                  Tone B
                </button>
                <button
                  type="button"
                  onClick={() => {
                    copyAToB();
                    showNotice('Đã chép cấu hình A sang B');
                  }}
                  className="px-2 text-[10px] text-zinc-400 hover:text-white cursor-pointer"
                >
                  A→B
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    overwriteActivePreset();
                    showNotice(`Đã lưu "${workingPreset.name}"`);
                  }}
                  className="rounded-xl bg-zinc-900 p-2 text-zinc-300 hover:text-amber-400 cursor-pointer"
                  title="Lưu đè preset hiện tại"
                >
                  <Save className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowSaveNew((v) => !v)}
                  className="rounded-xl bg-zinc-900 p-2 text-zinc-300 hover:text-emerald-400 cursor-pointer"
                  title="Lưu thành preset mới"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-xl bg-zinc-900 p-2 text-zinc-300 hover:text-white cursor-pointer"
                  title="Nhập file .ktone.json"
                >
                  <Upload className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleExport}
                  className="rounded-xl bg-zinc-900 p-2 text-zinc-300 hover:text-white cursor-pointer"
                  title="Xuất file .ktone.json"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
                {presets.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      deletePreset(activePresetId);
                      showNotice('Đã xóa preset');
                    }}
                    className="rounded-xl bg-zinc-900 p-2 text-zinc-500 hover:text-rose-400 cursor-pointer"
                    title="Xóa preset hiện tại"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.ktone.json"
                  onChange={(e) => void handleImport(e)}
                  className="hidden"
                />
              </div>
            </div>

            {showSaveNew && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const p = saveWorkingAsNew(newName || `${workingPreset.name} (Mới)`);
                  setNewName('');
                  setShowSaveNew(false);
                  showNotice(`Đã tạo preset "${p.name}"`);
                }}
                className="flex gap-1.5"
              >
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Tên preset mới..."
                  className="w-full rounded-xl border border-white/10 bg-zinc-900 px-3 py-1.5 text-xs text-white outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-zinc-950 cursor-pointer"
                >
                  Lưu
                </button>
              </form>
            )}
          </div>

          {/* Echo Fine Controls */}
          <div className="rounded-2xl border border-white/[0.06] bg-zinc-950/60 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold text-white">
              <span>Echo Chi Tiết</span>
              <button
                type="button"
                onClick={() =>
                  updateWorkingPreset((p) => ({ ...p, echo: { ...p.echo, enabled: !p.echo.enabled } }))
                }
                className={`rounded-full px-2.5 py-0.5 text-[10px] cursor-pointer ${
                  workingPreset.echo.enabled ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-800 text-zinc-400'
                }`}
              >
                {workingPreset.echo.enabled ? 'BẬT' : 'TẮT'}
              </button>
            </div>
            {[
              { label: 'Mix', val: workingPreset.echo.mix, disp: `${Math.round(workingPreset.echo.mix * 100)}%`, min: 0, max: 1, step: 0.02, set: (v: number) => updateWorkingPreset((p) => ({ ...p, echo: { ...p.echo, mix: v } })) },
              { label: 'Delay', val: workingPreset.echo.delayMs, disp: `${Math.round(workingPreset.echo.delayMs)} ms`, min: 80, max: 500, step: 5, set: (v: number) => updateWorkingPreset((p) => ({ ...p, echo: { ...p.echo, delayMs: v } })) },
              { label: 'Repeat', val: workingPreset.echo.feedback, disp: `${Math.round(workingPreset.echo.feedback * 100)}%`, min: 0, max: 0.85, step: 0.02, set: (v: number) => updateWorkingPreset((p) => ({ ...p, echo: { ...p.echo, feedback: v } })) },
              { label: 'Hi-Cut', val: workingPreset.echo.hiCutHz, disp: `${(workingPreset.echo.hiCutHz / 1000).toFixed(1)} kHz`, min: 1500, max: 10000, step: 100, set: (v: number) => updateWorkingPreset((p) => ({ ...p, echo: { ...p.echo, hiCutHz: v } })) },
            ].map((s) => (
              <div key={s.label} className="space-y-1">
                <div className="flex justify-between text-[11px] text-zinc-400">
                  <span>{s.label}</span>
                  <span className="font-mono text-amber-400">{s.disp}</span>
                </div>
                <input type="range" min={s.min} max={s.max} step={s.step} value={s.val} onChange={(e) => s.set(Number(e.target.value))} className="studio-slider w-full" />
              </div>
            ))}
          </div>

          {/* Reverb Fine Controls */}
          <div className="rounded-2xl border border-white/[0.06] bg-zinc-950/60 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold text-white">
              <span>Reverb Không Gian</span>
              <button
                type="button"
                onClick={() =>
                  updateWorkingPreset((p) => ({ ...p, reverb: { ...p.reverb, enabled: !p.reverb.enabled } }))
                }
                className={`rounded-full px-2.5 py-0.5 text-[10px] cursor-pointer ${
                  workingPreset.reverb.enabled ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-800 text-zinc-400'
                }`}
              >
                {workingPreset.reverb.enabled ? 'BẬT' : 'TẮT'}
              </button>
            </div>
            {[
              { label: 'Mix', val: workingPreset.reverb.mix, disp: `${Math.round(workingPreset.reverb.mix * 100)}%`, min: 0, max: 1, step: 0.02, set: (v: number) => updateWorkingPreset((p) => ({ ...p, reverb: { ...p.reverb, mix: v } })) },
              { label: 'Độ ngân (Decay)', val: workingPreset.reverb.decaySec, disp: `${workingPreset.reverb.decaySec.toFixed(1)} s`, min: 0.4, max: 4.5, step: 0.1, set: (v: number) => updateWorkingPreset((p) => ({ ...p, reverb: { ...p.reverb, decaySec: v } })) },
              { label: 'Độ sáng', val: workingPreset.reverb.brightness, disp: `${Math.round(workingPreset.reverb.brightness * 100)}%`, min: 0, max: 1, step: 0.05, set: (v: number) => updateWorkingPreset((p) => ({ ...p, reverb: { ...p.reverb, brightness: v } })) },
            ].map((s) => (
              <div key={s.label} className="space-y-1">
                <div className="flex justify-between text-[11px] text-zinc-400">
                  <span>{s.label}</span>
                  <span className="font-mono text-amber-400">{s.disp}</span>
                </div>
                <input type="range" min={s.min} max={s.max} step={s.step} value={s.val} onChange={(e) => s.set(Number(e.target.value))} className="studio-slider w-full" />
              </div>
            ))}
          </div>

          {/* 3-Band EQ + Bass Boost */}
          <div className="rounded-2xl border border-white/[0.06] bg-zinc-950/60 p-3.5 space-y-2.5">
            <div className="text-xs font-bold text-white">EQ Giọng & Bass Boost</div>
            {[
              { label: 'Bass (120Hz)', val: workingPreset.eq.bass, min: -12, max: 12, step: 0.5, set: (v: number) => updateWorkingPreset((p) => ({ ...p, eq: { ...p.eq, bass: v } })) },
              { label: 'Mid (1.2kHz)', val: workingPreset.eq.mid, min: -12, max: 12, step: 0.5, set: (v: number) => updateWorkingPreset((p) => ({ ...p, eq: { ...p.eq, mid: v } })) },
              { label: 'Treble (6.5kHz)', val: workingPreset.eq.treble, min: -12, max: 12, step: 0.5, set: (v: number) => updateWorkingPreset((p) => ({ ...p, eq: { ...p.eq, treble: v } })) },
              { label: 'Amp Bass Boost', val: workingPreset.bassBoost, min: 0, max: 12, step: 0.5, set: (v: number) => updateWorkingPreset((p) => ({ ...p, bassBoost: v })) },
            ].map((s) => (
              <div key={s.label} className="space-y-1">
                <div className="flex justify-between text-[11px] text-zinc-400">
                  <span>{s.label}</span>
                  <span className="font-mono text-amber-400">{s.val > 0 ? `+${s.val}` : s.val} dB</span>
                </div>
                <input type="range" min={s.min} max={s.max} step={s.step} value={s.val} onChange={(e) => s.set(Number(e.target.value))} className="studio-slider w-full" />
              </div>
            ))}
          </div>

          {/* Anti-Feedback FFT Scan */}
          <div className="rounded-2xl border border-white/[0.06] bg-zinc-950/60 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-white">
                <ShieldCheck className="h-4 w-4 text-amber-400" />
                Chống Hú Phòng (FFT)
              </span>
              <button
                type="button"
                onClick={handleScanFeedback}
                className="rounded-full bg-amber-500/20 px-3 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-500/30 cursor-pointer"
              >
                Quét & Chặn hú
              </button>
            </div>
            {scanMsg && <p className="text-[11px] text-amber-200">{scanMsg}</p>}
            <div className="grid grid-cols-2 gap-2">
              {deviceProfile.roomAntiFeedback.notches.map((n, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() =>
                    updateDeviceProfile((d) => {
                      d.roomAntiFeedback.notches[idx].enabled = !d.roomAntiFeedback.notches[idx].enabled;
                      return d;
                    })
                  }
                  className={`rounded-xl border px-2.5 py-2 text-left text-[11px] cursor-pointer ${
                    n.enabled
                      ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                      : 'border-white/10 bg-zinc-900 text-zinc-500'
                  }`}
                >
                  <div className="font-bold">Cắt hú #{idx + 1}: {n.enabled ? 'BẬT' : 'TẮT'}</div>
                  <div className="font-mono text-[10px]">{n.frequency} Hz ({n.gain} dB)</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: BẢN THU ÂM ==================== */}
      {modeTab === 'recordings' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={recording}
              onClick={() => onChangeRecordMode('mix')}
              className={`flex items-center justify-center gap-1.5 rounded-2xl border py-2.5 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                recordMode === 'mix'
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                  : 'border-white/10 bg-zinc-950/60 text-zinc-400'
              }`}
            >
              <Music2 className="h-3.5 w-3.5" />
              Nhạc + Giọng
            </button>
            <button
              type="button"
              disabled={recording}
              onClick={() => onChangeRecordMode('vocal-only')}
              className={`flex items-center justify-center gap-1.5 rounded-2xl border py-2.5 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                recordMode === 'vocal-only'
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                  : 'border-white/10 bg-zinc-950/60 text-zinc-400'
              }`}
            >
              <Mic className="h-3.5 w-3.5" />
              Chỉ Ghi Giọng
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleRecord}
            className={`flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-xs font-bold transition cursor-pointer ${
              recording
                ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/25'
                : 'bg-white text-zinc-950 hover:bg-zinc-200'
            }`}
          >
            {recording ? (
              <>
                <Square className="h-4 w-4 fill-current" />
                Dừng & Lưu ({formatDur(recordElapsedSec)})
              </>
            ) : (
              <>
                <Circle className="h-4 w-4 fill-rose-500 text-rose-500" />
                Bắt Đầu Thu Âm Mới
              </>
            )}
          </button>

          <div className="max-h-[360px] space-y-2.5 overflow-y-auto pr-1">
            {recordings.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 p-6 text-center text-xs text-zinc-500">
                Chưa có bản thu nào. Bật Micro + Beat rồi bấm Thu Âm để lưu lại giọng hát của bạn.
              </div>
            ) : (
              recordings.map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-2xl border border-white/[0.06] bg-zinc-950/80 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={rec.name}
                      onChange={(e) => renameRecording(rec.id, e.target.value)}
                      className="w-full bg-transparent text-xs font-bold text-white outline-none focus:underline"
                    />
                    <div className="flex shrink-0 items-center gap-1">
                      <a
                        href={rec.url}
                        download={`${rec.name.replace(/\s+/g, '-')}.webm`}
                        className="rounded-xl bg-zinc-900 p-1.5 text-amber-400 hover:bg-zinc-800"
                        title="Tải xuống"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => deleteRecording(rec.id)}
                        className="rounded-xl bg-zinc-900 p-1.5 text-zinc-500 hover:text-rose-400 cursor-pointer"
                        title="Xóa"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-zinc-500">
                    <span className="text-amber-400">{rec.presetName}</span>
                    <span>• {AMP_MODELS[rec.ampModel].shortName}</span>
                    <span>• {formatDur(rec.durationSec)}</span>
                  </div>
                  <audio controls src={rec.url} className="h-8 w-full" />
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </aside>
  );
};
