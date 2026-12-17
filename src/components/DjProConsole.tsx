import React, { useRef, useState } from 'react';
import {
  Crosshair,
  Disc3,
  Flame,
  Layers,
  Mic,
  Music,
  RotateCcw,
  Sparkles,
  Volume2,
  Zap,
} from 'lucide-react';
import { audioEngine } from '../audio/WebAudioEngine';
import { AMP_MODELS } from '../data/defaultPresets';
import { DJ_MODELS_2026, getDjModel2026, type DjModel2026Id } from '../data/djModels2026';
import { useStudioStore } from '../store/useStudioStore';
import type { DjFxType, MeterFrame } from '../types/audio';
import { ElectronicDrumPad } from './ElectronicDrumPad';

interface DjProConsoleProps {
  meterFrame: MeterFrame;
  mobileTab: 'stage' | 'tone' | 'dj';
  stageNode: React.ReactNode;
  toneNode: React.ReactNode;
}

interface RotaryKnobProps {
  label: string;
  value: number;
  defaultValue?: number;
  min: number;
  max: number;
  step: number;
  display: string;
  color: string;
  size?: 'md' | 'lg';
  onChange: (v: number) => void;
}

const RotaryKnob: React.FC<RotaryKnobProps> = ({
  label,
  value,
  defaultValue,
  min,
  max,
  step,
  display,
  color,
  size = 'md',
  onChange,
}) => {
  const [dragging, setDragging] = useState(false);
  const startYRef = useRef(0);
  const startValRef = useRef(value);

  const pct = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const angle = -135 + pct * 270;
  const radius = 18;
  const circumference = 2 * Math.PI * radius;
  const arcLen = circumference * 0.75 * pct;
  const boxCls = size === 'lg' ? 'h-12 w-12' : 'h-10 w-10';
  const capCls = size === 'lg' ? 'h-8 w-8' : 'h-6 w-6';

  const quantize = (raw: number) => {
    const clamped = Math.max(min, Math.min(max, raw));
    const snapped = Math.round(clamped / step) * step;
    return Number(snapped.toFixed(4));
  };

  return (
    <div className="flex flex-col items-center gap-0.5 select-none">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        title={`${label}: Kéo lên/xuống hoặc cuộn chuột để xoay • Nháy đúp để reset`}
        onPointerDown={(e) => {
          setDragging(true);
          startYRef.current = e.clientY;
          startValRef.current = value;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dragging) return;
          const dy = startYRef.current - e.clientY; // Drag UP increases, DOWN decreases
          const range = max - min;
          const next = quantize(startValRef.current + (dy / 110) * range);
          onChange(next);
        }}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        onWheel={(e) => {
          e.preventDefault();
          const dir = e.deltaY < 0 ? 1 : -1;
          onChange(quantize(value + dir * step * 2));
        }}
        onDoubleClick={() => {
          if (defaultValue !== undefined) onChange(defaultValue);
        }}
        className={`relative flex items-center justify-center touch-none cursor-ns-resize transition-transform ${boxCls} ${
          dragging ? 'scale-110' : 'hover:scale-105'
        }`}
      >
        <svg className={`${boxCls} -rotate-[225deg]`} viewBox="0 0 44 44">
          <circle
            cx="22"
            cy="22"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.1)"
            strokeWidth="3.5"
            strokeDasharray={`${circumference * 0.75} ${circumference}`}
            strokeLinecap="round"
          />
          <circle
            cx="22"
            cy="22"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={dragging ? '4.2' : '3.5'}
            strokeDasharray={`${arcLen} ${circumference}`}
            strokeLinecap="round"
          />
        </svg>
        <div
          className={`absolute flex ${capCls} items-start justify-center rounded-full border bg-gradient-to-b from-zinc-600 via-zinc-800 to-zinc-950 shadow-lg`}
          style={{
            transform: `rotate(${angle}deg)`,
            borderColor: dragging ? color : 'rgba(255,255,255,0.22)',
            boxShadow: dragging ? `0 0 14px ${color}88` : undefined,
          }}
        >
          <span className="mt-1 h-2.5 w-0.5 rounded-full" style={{ backgroundColor: color }} />
        </div>
      </div>
      <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">{label}</span>
      <span className="font-mono text-[9px] font-bold" style={{ color }}>
        {display}
      </span>
    </div>
  );
};

const LedVuColumn: React.FC<{ level: number; label: string }> = ({ level, label }) => {
  const segments = 10;
  const lit = Math.round(Math.min(1, level) * segments);
  return (
    <div className="flex flex-col items-center gap-0.5">
      <div className="flex flex-col-reverse gap-0.5 rounded bg-black/80 p-1 border border-white/10">
        {Array.from({ length: segments }).map((_, idx) => {
          const isLit = idx < lit;
          const segColor = idx >= 8 ? '#ef4444' : idx >= 6 ? '#f59e0b' : '#10b981';
          return (
            <div
              key={idx}
              className="h-1.5 w-2.5 rounded-[1px] transition-opacity duration-75"
              style={{
                backgroundColor: isLit ? segColor : 'rgba(255,255,255,0.06)',
                boxShadow: isLit ? `0 0 6px ${segColor}` : 'none',
              }}
            />
          );
        })}
      </div>
      <span className="font-mono text-[8px] text-slate-500">{label}</span>
    </div>
  );
};

export const DjProConsole: React.FC<DjProConsoleProps> = ({
  meterFrame,
  mobileTab,
  stageNode,
  toneNode,
}) => {
  const {
    presets,
    workingPreset,
    selectPreset,
    updateWorkingPreset,
    deviceProfile,
    updateDeviceProfile,
  } = useStudioStore();

  const [djModelId, setDjModelId] = useState<DjModel2026Id>('xdj-az');
  const djModel = getDjModel2026(djModelId);

  const [beatFader, setBeatFader] = useState(0.8);
  const [crossfader, setCrossfader] = useState(0.5);
  const [colorFxVal, setColorFxVal] = useState(0); // -1..+1
  const [stemVocalCut, setStemVocalCut] = useState(false);
  const [stemBassCut, setStemBassCut] = useState(false);

  // XY Touch FX Pad state
  const [xyPos, setXyPos] = useState<{ x: number; y: number }>({ x: 0.5, y: 0.35 });
  const [xyDragging, setXyDragging] = useState(false);
  const xyRef = useRef<HTMLDivElement>(null);

  const [activePad, setActivePad] = useState<string | null>(null);
  const [bottomDeckTab, setBottomDeckTab] = useState<'drums' | 'djfx'>('drums');
  const [showFullTone, setShowFullTone] = useState(false);

  const triggerPadGlow = (id: string) => {
    setActivePad(id);
    window.setTimeout(() => setActivePad((prev) => (prev === id ? null : prev)), 320);
  };

  const handleFxPad = (fx: DjFxType, padId: string) => {
    triggerPadGlow(padId);
    void audioEngine.playDjFx(fx);
  };

  const handleColorFxChange = (val: number) => {
    setColorFxVal(val);
    audioEngine.setDjFilter(val, djModel.defaultResonanceQ);
  };

  const handleSelectModel = (id: DjModel2026Id) => {
    setDjModelId(id);
    const meta = getDjModel2026(id);
    audioEngine.setDjFilter(colorFxVal, meta.defaultResonanceQ);
    // Tailor warmth gently for OPUS-QUAD / XONE:96 analog character
    if (id === 'opus-quad' || id === 'xone-96') {
      updateWorkingPreset((p) => ({ ...p, ampWarmth: Math.max(0.55, p.ampWarmth) }));
    }
  };

  const applyXyPointer = (clientX: number, clientY: number) => {
    const rect = xyRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    setXyPos({ x, y });

    // X-axis: -1 (Low-Pass) to +1 (High-Pass)
    const filterVal = x * 2 - 1;
    setColorFxVal(filterVal);
    audioEngine.setDjFilter(filterVal, djModel.defaultResonanceQ + 0.8);

    // Y-axis: Modulate Echo + Reverb Space smoothly (0.1..0.75)
    const space = Number((0.08 + y * 0.65).toFixed(2));
    updateWorkingPreset((p) => ({
      ...p,
      echo: { ...p.echo, enabled: true, mix: space },
      reverb: { ...p.reverb, enabled: true, mix: Number((space * 0.9).toFixed(2)) },
    }));
  };

  const resetXyAndFilter = () => {
    setXyPos({ x: 0.5, y: 0.35 });
    setColorFxVal(0);
    audioEngine.setDjFilter(0, djModel.defaultResonanceQ);
  };

  const handleBeatFader = (val: number) => {
    setBeatFader(val);
    audioEngine.setMusicVolume(val);
  };

  const handleCrossfader = (val: number) => {
    setCrossfader(val);
    const beatScale = Math.min(1.2, (1 - val * 0.55) * 1.1);
    const micScale = Math.min(1.5, (0.45 + val * 0.85) * 1.1);
    audioEngine.setMusicVolume(beatScale);
    setBeatFader(beatScale);
    updateDeviceProfile((d) => ({ ...d, micMonitorVolume: micScale }));
  };

  const autoTuneOn = Boolean(workingPreset.autoTune?.enabled);
  const atStatus = meterFrame.autoTuneStatus;
  const activeAmp = AMP_MODELS[workingPreset.ampModel];
  const jogGlow = 0.25 + Math.min(0.75, meterFrame.masterLevel * 1.1);

  const stageVis = mobileTab === 'stage' ? 'block' : 'hidden lg:block';
  const djVis = mobileTab === 'dj' ? 'block' : 'hidden lg:block';
  const mobileToneOnly = mobileTab === 'tone';

  return (
    <main className="mx-auto flex w-full max-w-[1600px] flex-1 min-h-0 flex-col gap-2 px-3 py-2 sm:px-4 lg:overflow-hidden">
      {/* Mobile-Only Direct Tone Tab View (so Auto-Tune, 4s Voice Scan & Presets are 1 tap away) */}
      {mobileToneOnly && <div className="lg:hidden">{toneNode}</div>}

      {/* 0. COMPACT 2026 MODEL BAR + SLIM RGB SPECTRUM (Desktop always, Mobile on DJ tab) */}
      <div className={`shrink-0 rounded-xl border border-white/10 bg-[#0b0f18] px-3 py-2 shadow space-y-1.5 ${djVis}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {DJ_MODELS_2026.map((m) => {
              const active = m.id === djModelId;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleSelectModel(m.id)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                    active
                      ? 'bg-white/15 text-white'
                      : 'border-white/5 bg-black/40 text-slate-400 hover:border-white/15 hover:text-slate-200'
                  }`}
                  style={active ? { borderColor: m.accentHex } : undefined}
                >
                  {m.name}
                </button>
              );
            })}
          </div>

          <div className="hidden xl:flex items-center gap-3 font-mono text-[10px] text-slate-400">
            <span style={{ color: djModel.accentHex }} className="font-bold">{djModel.badge}</span>
            <span>TONE: <strong className="text-amber-300">{workingPreset.name}</strong></span>
            <span>
              AUTO-TUNE:{' '}
              <strong className={autoTuneOn ? 'text-emerald-400' : 'text-slate-500'}>
                {autoTuneOn ? `${atStatus?.targetNote ?? 'ON'}` : 'OFF'}
              </strong>
            </span>
          </div>
        </div>

        {/* Slim RGB Waveform Strip */}
        <div className="flex h-5 items-end gap-0.5 rounded-lg bg-[#05070c] px-1.5 py-0.5 border border-white/5">
          {meterFrame.spectrum.map((v, i) => {
            const barColor =
              i < 10 ? '#f97316' : i < 21 ? djModel.accentHex : '#c084fc';
            return (
              <div
                key={i}
                className="flex-1 rounded-t-sm transition-all duration-75"
                style={{
                  height: `${Math.max(10, Math.round(v * 100))}%`,
                  backgroundColor: barColor,
                  opacity: 0.45 + v * 0.55,
                }}
              />
            );
          })}
        </div>
      </div>

      {/* 2. MAIN 3-SECTION DJ CONTROLLER (FITS REMAINING VIEWPORT HEIGHT) */}
      <div className="grid flex-1 min-h-0 grid-cols-1 gap-2.5 lg:grid-cols-12">
        {/* DECK A: Karaoke / YouTube Stage */}
        <div className={`lg:col-span-5 min-h-0 flex flex-col ${stageVis}`}>{stageNode}</div>

        {/* CENTER: COMPACT 2026 HARDWARE MIXER */}
        <div
          className={`lg:col-span-3 min-h-0 flex flex-col justify-between overflow-y-auto rounded-2xl border p-3 shadow-xl gap-2 ${djModel.chassisClass} ${djVis}`}
        >
          <div
            className="text-center font-mono text-[10px] font-bold tracking-[0.15em] border-b border-white/10 pb-1"
            style={{ color: djModel.accentHex }}
          >
            {djModel.name} • MIXER
          </div>

          {/* 6 True Rotary DJ Knobs (Drag Up/Down • Scroll • Double-Click Reset) */}
          <div className="grid grid-cols-3 gap-y-2.5 gap-x-2">
            <RotaryKnob
              label="BASS"
              value={workingPreset.eq.bass}
              defaultValue={0}
              min={-12}
              max={12}
              step={0.5}
              display={`${workingPreset.eq.bass > 0 ? '+' : ''}${workingPreset.eq.bass}`}
              color="#f97316"
              onChange={(v) => updateWorkingPreset((p) => ({ ...p, eq: { ...p.eq, bass: v } }))}
            />
            <RotaryKnob
              label="MID"
              value={workingPreset.eq.mid}
              defaultValue={0}
              min={-12}
              max={12}
              step={0.5}
              display={`${workingPreset.eq.mid > 0 ? '+' : ''}${workingPreset.eq.mid}`}
              color={djModel.accentHex}
              onChange={(v) => updateWorkingPreset((p) => ({ ...p, eq: { ...p.eq, mid: v } }))}
            />
            <RotaryKnob
              label="TREBLE"
              value={workingPreset.eq.treble}
              defaultValue={0}
              min={-12}
              max={12}
              step={0.5}
              display={`${workingPreset.eq.treble > 0 ? '+' : ''}${workingPreset.eq.treble}`}
              color="#a855f7"
              onChange={(v) => updateWorkingPreset((p) => ({ ...p, eq: { ...p.eq, treble: v } }))}
            />
            <RotaryKnob
              label="ECHO"
              value={workingPreset.echo.mix}
              defaultValue={0.35}
              min={0}
              max={0.85}
              step={0.02}
              display={`${Math.round(workingPreset.echo.mix * 100)}%`}
              color="#fbbf24"
              onChange={(v) =>
                updateWorkingPreset((p) => ({ ...p, echo: { ...p.echo, enabled: v > 0.02, mix: v } }))
              }
            />
            <RotaryKnob
              label="REVERB"
              value={workingPreset.reverb.mix}
              defaultValue={0.32}
              min={0}
              max={0.85}
              step={0.02}
              display={`${Math.round(workingPreset.reverb.mix * 100)}%`}
              color="#38bdf8"
              onChange={(v) =>
                updateWorkingPreset((p) => ({
                  ...p,
                  reverb: { ...p.reverb, enabled: v > 0.02, mix: v },
                }))
              }
            />
            {/* Big Sound Color FX / Xone VCF Knob */}
            <RotaryKnob
              label={djModelId === 'xone-96' ? 'VCF FILTER' : 'COLOR FX'}
              value={colorFxVal}
              defaultValue={0}
              min={-1}
              max={1}
              step={0.02}
              display={
                Math.abs(colorFxVal) < 0.06
                  ? 'OFF'
                  : colorFxVal < 0
                    ? `LPF ${Math.round(Math.abs(colorFxVal) * 100)}%`
                    : `HPF ${Math.round(colorFxVal * 100)}%`
              }
              color={djModel.accentHex}
              onChange={handleColorFxChange}
            />
          </div>

          {/* FLX10 / RANE 2026 STEM ISOLATE STRIP */}
          <div className="rounded-xl border border-white/10 bg-black/45 p-2 space-y-1.5">
            <div className="flex items-center justify-between text-[9px] font-mono text-slate-400">
              <span className="flex items-center gap-1 font-bold text-slate-200">
                <Layers className="h-3 w-3" style={{ color: djModel.accentHex }} />
                STEM ISOLATE (FLX10 / RANE)
              </span>
              {(stemVocalCut || stemBassCut || Math.abs(colorFxVal) >= 0.06) && (
                <button
                  type="button"
                  onClick={() => {
                    setStemVocalCut(false);
                    setStemBassCut(false);
                    audioEngine.setVocalCut(false);
                    audioEngine.setStemBassCut(false);
                    resetXyAndFilter();
                  }}
                  className="text-[9px] text-amber-400 hover:underline cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const next = !stemVocalCut;
                  setStemVocalCut(next);
                  audioEngine.setVocalCut(next);
                }}
                className={`rounded-lg border py-1.5 text-[10px] font-bold transition cursor-pointer ${
                  stemVocalCut
                    ? 'border-cyan-400 bg-cyan-400/20 text-cyan-200'
                    : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
                }`}
              >
                {stemVocalCut ? '✓ Đã Tắt Lời' : 'Tắt Lời (Vocal)'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !stemBassCut;
                  setStemBassCut(next);
                  audioEngine.setStemBassCut(next);
                }}
                className={`rounded-lg border py-1.5 text-[10px] font-bold transition cursor-pointer ${
                  stemBassCut
                    ? 'border-orange-400 bg-orange-500/20 text-orange-200'
                    : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
                }`}
              >
                {stemBassCut ? '✓ Đã Cắt Bass' : 'Cắt Bass/Trống'}
              </button>
            </div>
          </div>

          {/* Vertical Channel Faders + Dual 10-Segment LED VU Meter */}
          <div className="flex items-center justify-around rounded-xl border border-white/10 bg-black/50 py-2 px-1">
            <div className="flex flex-col items-center gap-1">
              <div className="relative flex h-20 w-7 items-center justify-center">
                <input
                  type="range"
                  min={0}
                  max={2.2}
                  step={0.05}
                  value={workingPreset.micGain}
                  onChange={(e) =>
                    updateWorkingPreset((p) => ({ ...p, micGain: Number(e.target.value) }))
                  }
                  className="studio-slider w-20 -rotate-90"
                  aria-label="Mic Fader"
                />
              </div>
              <span className="flex items-center gap-0.5 font-mono text-[9px] font-bold text-emerald-400">
                <Mic className="h-2.5 w-2.5" /> MIC
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <LedVuColumn level={meterFrame.micLevel} label="L" />
              <LedVuColumn level={meterFrame.musicLevel} label="R" />
            </div>

            <div className="flex flex-col items-center gap-1">
              <div className="relative flex h-20 w-7 items-center justify-center">
                <input
                  type="range"
                  min={0}
                  max={1.3}
                  step={0.05}
                  value={beatFader}
                  onChange={(e) => handleBeatFader(Number(e.target.value))}
                  className="studio-slider w-20 -rotate-90"
                  aria-label="Beat Fader"
                />
              </div>
              <span className="flex items-center gap-0.5 font-mono text-[9px] font-bold text-cyan-400">
                <Music className="h-2.5 w-2.5" /> BEAT
              </span>
            </div>
          </div>

          {/* Horizontal Crossfader */}
          <div className="space-y-0.5 rounded-xl border border-white/10 bg-black/60 px-2.5 py-1.5">
            <div className="flex justify-between font-mono text-[8px] text-slate-400">
              <span>BEAT</span>
              <span style={{ color: djModel.accentHex }}>
                {djModelId === 'rane-system-one' ? 'MAG FOUR' : 'CROSSFADER'}
              </span>
              <span>MIC</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={crossfader}
              onChange={(e) => handleCrossfader(Number(e.target.value))}
              className="studio-slider w-full"
            />
          </div>
        </div>

        {/* DECK B: JOG WHEEL + XY PAD OR FULL TONE PANEL IN-PLACE (ZERO PAGE SCROLL) */}
        <div className={`lg:col-span-4 min-h-0 flex flex-col ${djVis}`}>
          <div className={`flex h-full min-h-0 flex-col rounded-2xl border p-3 shadow-xl ${djModel.chassisClass}`}>
            <div className="mb-2 flex shrink-0 w-full items-center justify-between text-[10px] font-mono">
              <span className="font-bold" style={{ color: djModel.accentHex }}>
                DECK B • {showFullTone ? 'AUTO-TUNE & TONE' : djModel.jogLabel}
              </span>
              <button
                type="button"
                onClick={() => setShowFullTone((v) => !v)}
                className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[10px] font-bold text-white hover:bg-white/20 cursor-pointer"
              >
                {showFullTone ? 'Về Mâm Xoay & XY' : 'Mở Auto-Tune & Tone'}
              </button>
            </div>

            {showFullTone ? (
              <div className="flex-1 min-h-0 overflow-y-auto pr-0.5">{toneNode}</div>
            ) : (
              <div className="flex flex-1 min-h-0 flex-col items-center justify-between gap-2">
                {/* Compact Spinning Hardware Jog Wheel */}
                <button
                  type="button"
                  onClick={() => handleFxPad('vinyl-stop', 'jog')}
                  title="Chạm mâm xoay để kích hiệu ứng Vinyl Brake"
                  className="group relative flex h-36 w-36 shrink-0 items-center justify-center rounded-full border-4 border-zinc-800 bg-zinc-950 shadow-2xl transition hover:scale-[1.02] active:scale-95 cursor-pointer"
                  style={{
                    boxShadow: `0 0 28px ${djModel.accentHex}${Math.round(jogGlow * 120)
                      .toString(16)
                      .padStart(2, '0')}, inset 0 0 20px rgba(0,0,0,0.9)`,
                  }}
                >
                  <div
                    className={`absolute inset-1.5 rounded-full border-2 border-dashed animate-vinyl-slow ${djModel.jogRingClass}`}
                    style={{
                      background:
                        'repeating-radial-gradient(circle at center, #090d16 0px, #090d16 3px, #161d2e 4px, #090d16 5px)',
                    }}
                  />
                  <div
                    className={`relative z-10 flex h-20 w-20 flex-col items-center justify-center rounded-full border-2 bg-[#050810] p-1.5 text-center shadow-inner ${djModel.jogRingClass}`}
                  >
                    <Disc3 className="h-3 w-3 mb-0.5" style={{ color: djModel.accentHex }} />
                    <div className="font-mono text-sm font-extrabold text-white leading-none">
                      {autoTuneOn && atStatus?.active
                        ? atStatus.targetNote
                        : activeAmp.shortName.split(' ')[0]}
                    </div>
                    <div className="mt-0.5 line-clamp-1 text-[8px] font-bold text-amber-300">
                      {workingPreset.name}
                    </div>
                  </div>
                </button>

                {/* Compact XY TOUCH FX PAD */}
                <div className="w-full flex-1 min-h-[84px] flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[9px] font-mono">
                    <span className="flex items-center gap-1 font-bold text-slate-200">
                      <Crosshair className="h-3 w-3" style={{ color: djModel.accentHex }} />
                      XY TOUCH FX PAD (Filter × Vang)
                    </span>
                    <button
                      type="button"
                      onClick={resetXyAndFilter}
                      className="flex items-center gap-1 text-[9px] text-slate-400 hover:text-white cursor-pointer"
                    >
                      <RotateCcw className="h-2.5 w-2.5" /> Reset
                    </button>
                  </div>

                  <div
                    ref={xyRef}
                    onPointerDown={(e) => {
                      setXyDragging(true);
                      e.currentTarget.setPointerCapture(e.pointerId);
                      applyXyPointer(e.clientX, e.clientY);
                    }}
                    onPointerMove={(e) => {
                      if (xyDragging) applyXyPointer(e.clientX, e.clientY);
                    }}
                    onPointerUp={() => setXyDragging(false)}
                    className="relative flex-1 min-h-[76px] w-full touch-none select-none overflow-hidden rounded-xl border border-white/15 bg-[#050811] cursor-crosshair"
                    style={{
                      backgroundImage:
                        'linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)',
                      backgroundSize: '18px 18px',
                    }}
                  >
                    <span className="pointer-events-none absolute left-2 top-1 font-mono text-[8px] text-slate-500">
                      VANG BAY ↑
                    </span>
                    <span className="pointer-events-none absolute bottom-1 left-2 font-mono text-[8px] text-slate-500">
                      ← LPF ẤM
                    </span>
                    <span className="pointer-events-none absolute bottom-1 right-2 font-mono text-[8px] text-slate-500">
                      HPF SÁNG →
                    </span>
                    <div
                      className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white shadow-lg"
                      style={{
                        left: `${xyPos.x * 100}%`,
                        bottom: `${xyPos.y * 100}%`,
                        backgroundColor: djModel.accentHex,
                        boxShadow: `0 0 14px ${djModel.accentHex}`,
                      }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. COMPACT BOTTOM PERFORMANCE DECK: ELECTRONIC DRUMS / 8 DJ FX PADS */}
      <div className={`shrink-0 rounded-xl border border-white/10 bg-[#0b0f18] px-3 py-2 shadow-xl space-y-2 ${djVis}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/50 p-1">
            <button
              type="button"
              onClick={() => setBottomDeckTab('drums')}
              className={`rounded-full px-3.5 py-1 text-xs font-extrabold transition cursor-pointer ${
                bottomDeckTab === 'drums'
                  ? 'text-zinc-950'
                  : 'text-slate-400 hover:text-white'
              }`}
              style={bottomDeckTab === 'drums' ? { backgroundColor: djModel.accentHex } : undefined}
            >
              TRỐNG ĐIỆN TỬ (Q-W-E-R / A-S-D-F)
            </button>
            <button
              type="button"
              onClick={() => setBottomDeckTab('djfx')}
              className={`rounded-full px-3.5 py-1 text-xs font-extrabold transition cursor-pointer ${
                bottomDeckTab === 'djfx'
                  ? 'bg-amber-400 text-zinc-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              8 PHÍM DJ FX & TONE
            </button>
          </div>
          <span className="font-mono text-[10px] text-slate-500">
            {bottomDeckTab === 'drums'
              ? 'Gõ phím Q W E R / A S D F hoặc bấm chuột • Chạy điệu trống tự động'
              : 'Chuyển nhanh Tone & Bắn hiệu ứng sân khấu DJ'}
          </span>
        </div>

        {bottomDeckTab === 'drums' ? (
          <ElectronicDrumPad accentHex={djModel.accentHex} />
        ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
          <button
            type="button"
            onClick={() => {
              triggerPadGlow('p1');
              const p = presets.find((x) => x.category === 'bolero') ?? presets[0];
              if (p) selectPreset(p.id);
            }}
            className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 py-3 text-xs font-extrabold transition cursor-pointer ${
              activePad === 'p1'
                ? 'border-amber-300 bg-amber-400 text-zinc-950 scale-95'
                : 'border-amber-500/60 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            BOLERO
          </button>

          <button
            type="button"
            onClick={() => {
              triggerPadGlow('p2');
              const p = presets.find((x) => x.category === 'pop') ?? presets[1];
              if (p) selectPreset(p.id);
            }}
            className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 py-3 text-xs font-extrabold transition cursor-pointer ${
              activePad === 'p2'
                ? 'border-cyan-300 bg-cyan-400 text-zinc-950 scale-95'
                : 'border-cyan-500/60 bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25'
            }`}
          >
            <Zap className="h-4 w-4" />
            NHẠC TRẺ
          </button>

          <button
            type="button"
            onClick={() => {
              triggerPadGlow('p3');
              updateWorkingPreset((p) => ({
                ...p,
                autoTune: {
                  ...(p.autoTune ?? {
                    enabled: false,
                    key: 'A',
                    scale: 'bolero',
                    retuneSpeed: 0.75,
                    strength: 0.85,
                  }),
                  enabled: !(p.autoTune?.enabled ?? false),
                },
              }));
            }}
            className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 py-3 text-xs font-extrabold transition cursor-pointer ${
              autoTuneOn
                ? 'border-emerald-300 bg-emerald-400 text-zinc-950 shadow-[0_0_16px_rgba(16,185,129,0.5)]'
                : 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
            }`}
          >
            <Mic className="h-4 w-4" />
            AUTO-TUNE
          </button>

          <button
            type="button"
            onClick={() => {
              triggerPadGlow('p4');
              updateWorkingPreset((p) => ({
                ...p,
                echo: { ...p.echo, enabled: true, mix: 0.58, feedback: 0.58 },
                reverb: { ...p.reverb, enabled: true, mix: 0.52 },
              }));
            }}
            className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 py-3 text-xs font-extrabold transition cursor-pointer ${
              activePad === 'p4'
                ? 'border-fuchsia-300 bg-fuchsia-400 text-zinc-950 scale-95'
                : 'border-fuchsia-500/60 bg-fuchsia-500/15 text-fuchsia-300 hover:bg-fuchsia-500/25'
            }`}
          >
            <Flame className="h-4 w-4" />
            ECHO BAY
          </button>

          <button
            type="button"
            onClick={() => handleFxPad('airhorn', 'p5')}
            className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 py-3 text-xs font-extrabold transition cursor-pointer ${
              activePad === 'p5'
                ? 'border-rose-300 bg-rose-500 text-white scale-95 shadow-[0_0_18px_rgba(244,63,94,0.7)]'
                : 'border-rose-500/60 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
            }`}
          >
            <Volume2 className="h-4 w-4" />
            CÒI DJ
          </button>

          <button
            type="button"
            onClick={() => handleFxPad('applause', 'p6')}
            className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 py-3 text-xs font-extrabold transition cursor-pointer ${
              activePad === 'p6'
                ? 'border-sky-300 bg-sky-400 text-zinc-950 scale-95'
                : 'border-sky-500/60 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            VỖ TAY
          </button>

          <button
            type="button"
            onClick={() => handleFxPad('riser', 'p7')}
            className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 py-3 text-xs font-extrabold transition cursor-pointer ${
              activePad === 'p7'
                ? 'border-violet-300 bg-violet-400 text-zinc-950 scale-95'
                : 'border-violet-500/60 bg-violet-500/15 text-violet-300 hover:bg-violet-500/25'
            }`}
          >
            <Zap className="h-4 w-4" />
            DROP RISER
          </button>

          <button
            type="button"
            onClick={() => handleFxPad('vinyl-stop', 'p8')}
            className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 py-3 text-xs font-extrabold transition cursor-pointer ${
              activePad === 'p8'
                ? 'border-orange-300 bg-orange-400 text-zinc-950 scale-95'
                : 'border-orange-500/60 bg-orange-500/15 text-orange-300 hover:bg-orange-500/25'
            }`}
          >
            <Disc3 className="h-4 w-4" />
            VINYL STOP
          </button>
        </div>
        )}
      </div>
    </main>
  );
};
