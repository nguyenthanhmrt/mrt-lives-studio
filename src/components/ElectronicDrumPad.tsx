import React, { useEffect, useState } from 'react';
import { Drum, Pause, Play } from 'lucide-react';
import { audioEngine } from '../audio/WebAudioEngine';
import type { DrumPadId } from '../types/audio';

interface DrumPadMeta {
  id: DrumPadId;
  label: string;
  sub: string;
  keyHint: string;
  color: string;
}

const DRUM_PADS: DrumPadMeta[] = [
  { id: 'kick', label: 'KICK 808', sub: 'Trống Bass', keyHint: 'Q', color: '#ef4444' },
  { id: 'snare', label: 'SNARE', sub: 'Trống Đập', keyHint: 'W', color: '#f97316' },
  { id: 'hihat-closed', label: 'HI-HAT', sub: 'Chát Ngắn', keyHint: 'E', color: '#eab308' },
  { id: 'hihat-open', label: 'OPEN HAT', sub: 'Chát Ngân', keyHint: 'R', color: '#10b981' },
  { id: 'clap', label: 'CLAP 808', sub: 'Vỗ Tay', keyHint: 'A', color: '#06b6d4' },
  { id: 'tom', label: 'LOW TOM', sub: 'Trống Tum', keyHint: 'S', color: '#3b82f6' },
  { id: 'bolero-rim', label: 'BOLERO RIM', sub: 'Phách Gỗ', keyHint: 'D', color: '#a855f7' },
  { id: 'crash', label: 'CRASH', sub: 'Chũm Chọe', keyHint: 'F', color: '#ec4899' },
];

type GrooveId = 'bolero' | 'chachacha' | 'vinahouse' | 'pop';

interface GroovePattern {
  id: GrooveId;
  name: string;
  defaultBpm: number;
  // 8 eighth-note steps per bar
  steps: DrumPadId[][];
}

const GROOVES: GroovePattern[] = [
  {
    id: 'bolero',
    name: 'Điệu Bolero',
    defaultBpm: 78,
    steps: [
      ['kick', 'hihat-closed'],
      ['bolero-rim'],
      ['hihat-closed', 'bolero-rim'],
      ['snare'],
      ['bolero-rim', 'hihat-closed'],
      ['kick'],
      ['bolero-rim', 'hihat-open'],
      ['tom'],
    ],
  },
  {
    id: 'chachacha',
    name: 'ChaChaCha',
    defaultBpm: 116,
    steps: [
      ['kick', 'hihat-closed'],
      ['bolero-rim'],
      ['snare', 'hihat-closed'],
      ['bolero-rim'],
      ['kick', 'clap'],
      ['hihat-closed'],
      ['snare', 'bolero-rim'],
      ['hihat-open'],
    ],
  },
  {
    id: 'vinahouse',
    name: 'Vinahouse / EDM',
    defaultBpm: 134,
    steps: [
      ['kick'],
      ['hihat-open'],
      ['kick', 'clap'],
      ['hihat-open'],
      ['kick'],
      ['hihat-open'],
      ['kick', 'clap', 'snare'],
      ['hihat-open'],
    ],
  },
  {
    id: 'pop',
    name: 'Pop / Ballad',
    defaultBpm: 96,
    steps: [
      ['kick', 'hihat-closed'],
      ['hihat-closed'],
      ['snare', 'hihat-closed'],
      ['hihat-closed'],
      ['kick', 'hihat-closed'],
      ['kick', 'hihat-closed'],
      ['snare', 'clap'],
      ['hihat-open'],
    ],
  },
];

interface ElectronicDrumPadProps {
  accentHex?: string;
}

export const ElectronicDrumPad: React.FC<ElectronicDrumPadProps> = ({ accentHex = '#06b6d4' }) => {
  const [litPads, setLitPads] = useState<Record<string, boolean>>({});
  const [grooveId, setGrooveId] = useState<GrooveId>('bolero');
  const [bpm, setBpm] = useState(78);
  const [playing, setPlaying] = useState(false);
  const [currentStep, setCurrentStep] = useState(-1);

  const flashPad = (id: DrumPadId) => {
    setLitPads((prev) => ({ ...prev, [id]: true }));
    window.setTimeout(() => {
      setLitPads((prev) => ({ ...prev, [id]: false }));
    }, 130);
  };

  const triggerPad = (id: DrumPadId) => {
    flashPad(id);
    void audioEngine.playDrumHit(id, 0.95);
  };

  // Keyboard play: Q W E R / A S D F (ignored when typing in inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.repeat) return;
      const key = e.key.toUpperCase();
      const found = DRUM_PADS.find((p) => p.keyHint === key);
      if (found) {
        triggerPad(found.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Auto-Groove 8-Step Sequencer
  useEffect(() => {
    if (!playing) {
      setCurrentStep(-1);
      return;
    }
    const pattern = GROOVES.find((g) => g.id === grooveId) ?? GROOVES[0];
    const stepMs = Math.max(120, Math.round((60 / bpm / 2) * 1000)); // eighth-note step
    let stepIdx = 0;

    const tick = () => {
      const idx = stepIdx % 8;
      setCurrentStep(idx);
      const hits = pattern.steps[idx] ?? [];
      for (const hit of hits) {
        flashPad(hit);
        void audioEngine.playDrumHit(hit, 0.78);
      }
      stepIdx++;
    };

    tick();
    const timer = window.setInterval(tick, stepMs);
    return () => window.clearInterval(timer);
  }, [playing, grooveId, bpm]);

  const handleSelectGroove = (g: GroovePattern) => {
    setGrooveId(g.id);
    setBpm(g.defaultBpm);
  };

  return (
    <div className="space-y-2">
      {/* Compact Top Auto-Groove Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/45 px-2.5 py-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPlaying((v) => !v)}
            className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold text-zinc-950 transition cursor-pointer"
            style={{ backgroundColor: playing ? '#ef4444' : accentHex, color: playing ? '#fff' : '#09090b' }}
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? 'Dừng Trống' : 'Chạy Điệu Trống'}
          </button>

          {GROOVES.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => handleSelectGroove(g)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                grooveId === g.id
                  ? 'border-white/40 bg-white/15 text-white'
                  : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
              }`}
            >
              {g.name}
            </button>
          ))}
        </div>

        {/* BPM Control + 8-Step LED Strip */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] text-slate-400">BPM</span>
            <input
              type="range"
              min={65}
              max={150}
              step={1}
              value={bpm}
              onChange={(e) => setBpm(Number(e.target.value))}
              className="studio-slider w-20"
            />
            <span className="w-8 font-mono text-xs font-bold text-amber-300">{bpm}</span>
          </div>

          <div className="hidden sm:flex items-center gap-1">
            {Array.from({ length: 8 }).map((_, i) => (
              <span
                key={i}
                className="h-2.5 w-2.5 rounded-full transition-all duration-75"
                style={{
                  backgroundColor: currentStep === i ? accentHex : 'rgba(255,255,255,0.12)',
                  boxShadow: currentStep === i ? `0 0 8px ${accentHex}` : 'none',
                }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* 8 Compact Backlit Electronic Drum Pads */}
      <div className="grid grid-cols-4 gap-1.5 lg:grid-cols-8">
        {DRUM_PADS.map((pad) => {
          const isLit = Boolean(litPads[pad.id]);
          return (
            <button
              key={pad.id}
              type="button"
              onPointerDown={() => triggerPad(pad.id)}
              className="relative flex flex-col items-center justify-center rounded-xl border-2 py-2 px-1.5 transition-transform duration-75 select-none cursor-pointer active:scale-95"
              style={{
                borderColor: isLit ? '#ffffff' : `${pad.color}99`,
                backgroundColor: isLit ? pad.color : `${pad.color}1c`,
                color: isLit ? '#09090b' : '#f8fafc',
                boxShadow: isLit ? `0 0 18px ${pad.color}` : 'inset 0 1px 0 rgba(255,255,255,0.08)',
              }}
            >
              <span className="absolute right-1.5 top-1 rounded bg-black/35 px-1 font-mono text-[8px] font-bold opacity-80">
                {pad.keyHint}
              </span>
              <Drum className="mb-0.5 h-3.5 w-3.5 opacity-90" />
              <span className="text-[10px] font-extrabold tracking-wide leading-tight">{pad.label}</span>
              <span className="text-[8px] opacity-75">{pad.sub}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
