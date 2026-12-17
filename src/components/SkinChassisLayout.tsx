import React from 'react';
import { Disc3 } from 'lucide-react';
import type { SkinConfig } from '../data/skins';
import type { MeterFrame } from '../types/audio';
import { DjProConsole } from './DjProConsole';

interface SkinChassisLayoutProps {
  skin: SkinConfig;
  meterFrame: MeterFrame;
  presetName: string;
  mobileTab: 'stage' | 'tone' | 'dj';
  stageNode: React.ReactNode;
  toneNode: React.ReactNode;
}

export const SkinChassisLayout: React.FC<SkinChassisLayoutProps> = ({
  skin,
  meterFrame,
  presetName,
  mobileTab,
  stageNode,
  toneNode,
}) => {
  const stageVis = mobileTab === 'stage' ? 'block' : 'hidden lg:block';
  const toneVis = mobileTab === 'tone' ? 'block' : 'hidden lg:block';
  const pulseScale = 1 + Math.min(0.14, meterFrame.masterLevel * 0.22);

  // 0. PIONEER DJ PRO DECK — Full Hardware DJ Controller (or whenever user taps "DJ & Trống" on mobile)
  if (skin.layout === 'dj-pro-deck' || mobileTab === 'dj') {
    return (
      <DjProConsole
        meterFrame={meterFrame}
        mobileTab={mobileTab}
        stageNode={stageNode}
        toneNode={toneNode}
      />
    );
  }

  // 2. WINAMP CLASSIC 2.9 — Sharp metallic bevelled vertical stack + green LCD bar
  if (skin.layout === 'winamp-stack') {
    return (
      <main className="mx-auto w-full max-w-4xl flex-1 px-3 py-5">
        <div className="skin-winamp-chassis p-1.5">
          {/* Classic Winamp Titlebar */}
          <div className="mb-1.5 flex items-center justify-between bg-gradient-to-r from-[#1a2234] via-[#2b3752] to-[#1a2234] px-3 py-1 text-[11px] font-bold tracking-widest text-emerald-300 border border-slate-600">
            <span>=== MRT LIVES STUDIO v2.9 [WINAMP CLASSIC] ===</span>
            <span className="hidden sm:inline text-emerald-400">
              48kHz • STEREO • {presetName.toUpperCase()}
            </span>
          </div>

          {/* LCD Mini Spectrum Bar */}
          <div className="skin-winamp-lcd mb-1.5 flex items-center justify-between px-3 py-1.5 text-[11px] text-emerald-400">
            <span>DSP: ACTIVE | VANG + AMPLY</span>
            <div className="flex h-4 items-end gap-0.5">
              {meterFrame.spectrum.slice(0, 16).map((v, i) => (
                <div
                  key={i}
                  className="w-1.5 bg-emerald-400"
                  style={{ height: `${Math.max(2, Math.round(v * 16))}px` }}
                />
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className={stageVis}>{stageNode}</div>
            <div className={toneVis}>{toneNode}</div>
          </div>
        </div>
      </main>
    );
  }

  // 3. JARGUAR PA-203N — Brushed gold/black amplifier chassis with 4 screws, TONE ON TOP
  if (skin.layout === 'amply-faceplate') {
    return (
      <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 py-6">
        <div className="skin-brushed-gold relative rounded-2xl p-5 sm:p-7">
          {/* 4 Physical Amplifier Corner Screws */}
          <span className="absolute left-3 top-3 h-3 w-3 rounded-full border border-yellow-500/70 bg-stone-900 shadow-inner" />
          <span className="absolute right-3 top-3 h-3 w-3 rounded-full border border-yellow-500/70 bg-stone-900 shadow-inner" />
          <span className="absolute bottom-3 left-3 h-3 w-3 rounded-full border border-yellow-500/70 bg-stone-900 shadow-inner" />
          <span className="absolute bottom-3 right-3 h-3 w-3 rounded-full border border-yellow-500/70 bg-stone-900 shadow-inner" />

          <div className="mb-4 flex flex-wrap items-center justify-between border-b border-yellow-600/30 pb-2.5 px-2">
            <div className="text-xs font-extrabold tracking-[0.25em] text-yellow-400">
              JARGUAR SUHYOUNG PA-203N • MRT LIVES FACEPLATE
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono text-amber-300/80">
              <span>ANALOG ECHO / REVERB</span>
              <span className="h-2 w-2 rounded-full bg-yellow-400 shadow-[0_0_8px_#facc15]" />
            </div>
          </div>

          {/* Amply Tone Controls ON TOP, Stage BELOW */}
          <div className="space-y-5">
            <div className={toneVis}>{toneNode}</div>
            <div className={stageVis}>{stageNode}</div>
          </div>
        </div>
      </main>
    );
  }

  // 4. VANG SỐ X5 RACK 19" — Hardware rackmount with Left & Right steel ears
  if (skin.layout === 'rackmount-ears') {
    return (
      <main className="mx-auto w-full max-w-[1480px] flex-1 px-2 py-6 sm:px-4">
        <div className="flex items-stretch">
          {/* Left Rack Ear */}
          <div className="hidden md:flex w-8 shrink-0 flex-col justify-between rounded-l-lg border border-r-0 border-sky-500/30 bg-gradient-to-b from-slate-800 via-slate-900 to-slate-800 py-8 items-center">
            <span className="h-3.5 w-5 rounded-full border border-sky-400/40 bg-slate-950" />
            <span className="h-3.5 w-5 rounded-full border border-sky-400/40 bg-slate-950" />
            <span className="h-3.5 w-5 rounded-full border border-sky-400/40 bg-slate-950" />
            <span className="h-3.5 w-5 rounded-full border border-sky-400/40 bg-slate-950" />
          </div>

          {/* Rack Center Unit */}
          <div className="flex-1 border border-sky-500/35 bg-[#081222] p-4 sm:p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border border-sky-400/30 bg-[#040a14] px-4 py-2 font-mono text-xs text-sky-300">
              <span>MRT-X12 DIGITAL KARAOKE PROCESSOR • 19" RACK</span>
              <span className="text-sky-400">PRESET: {presetName}</span>
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className={`lg:col-span-6 ${stageVis}`}>{stageNode}</div>
              <div className={`lg:col-span-6 ${toneVis}`}>{toneNode}</div>
            </div>
          </div>

          {/* Right Rack Ear */}
          <div className="hidden md:flex w-8 shrink-0 flex-col justify-between rounded-r-lg border border-l-0 border-sky-500/30 bg-gradient-to-b from-slate-800 via-slate-900 to-slate-800 py-8 items-center">
            <span className="h-3.5 w-5 rounded-full border border-sky-400/40 bg-slate-950" />
            <span className="h-3.5 w-5 rounded-full border border-sky-400/40 bg-slate-950" />
            <span className="h-3.5 w-5 rounded-full border border-sky-400/40 bg-slate-950" />
            <span className="h-3.5 w-5 rounded-full border border-sky-400/40 bg-slate-950" />
          </div>
        </div>
      </main>
    );
  }

  // 5. WMP 9/10 LIQUID CHROME CAPSULE — Rounded-[48px] shell with glowing Sapphire Orb
  if (skin.layout === 'wmp-orb-capsule') {
    return (
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6">
        <div className="skin-wmp-capsule rounded-[48px] p-5 sm:p-8">
          <div className="mb-5 flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-blue-200/60 bg-gradient-to-br from-sky-300 via-blue-600 to-indigo-900 shadow-[0_0_24px_rgba(96,165,250,0.6)]">
              <Disc3 className="h-6 w-6 text-white animate-vinyl-slow" />
            </div>
            <div>
              <div className="text-sm font-extrabold tracking-wide text-blue-100">
                MRT MEDIA PLAYER • LIQUID CHROME EDITION
              </div>
              <div className="text-xs text-blue-300/70">
                Đang nạp: {presetName} • Hiệu ứng Vang & Loa Bluetooth
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className={`lg:col-span-7 ${stageVis}`}>{stageNode}</div>
            <div className={`lg:col-span-5 ${toneVis}`}>{toneNode}</div>
          </div>
        </div>
      </main>
    );
  }

  // 6. JETAUDIO HI-FI TOWER — Centered vertical 3-tier component stereo tower
  if (skin.layout === 'hifi-tower') {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 space-y-4">
        {/* Tier 1: Karaoke Deck */}
        <div className={stageVis}>{stageNode}</div>

        {/* Tier 2: Glowing VFD Center Bridge */}
        <div className="flex items-center justify-between rounded-2xl border border-purple-400/30 bg-[#120e21] px-5 py-3 shadow-inner">
          <span className="font-mono text-xs font-bold tracking-widest text-purple-300">
            HI-FI TOWER • VFD SPECTRUM
          </span>
          <div className="flex h-6 items-end gap-1">
            {meterFrame.spectrum.slice(0, 20).map((v, i) => (
              <div
                key={i}
                className="w-1.5 rounded-t bg-gradient-to-t from-purple-600 to-fuchsia-300"
                style={{ height: `${Math.max(3, Math.round(v * 24))}px` }}
              />
            ))}
          </div>
        </div>

        {/* Tier 3: Amply & Tone Deck */}
        <div className={toneVis}>{toneNode}</div>
      </main>
    );
  }

  // 7. BOOMBOX LOA KÉO — Wide chassis with 2 pulsing physical circular speaker grilles
  if (skin.layout === 'boombox-speakers') {
    return (
      <main className="mx-auto w-full max-w-[1560px] flex-1 px-4 py-6">
        <div className="flex items-stretch gap-4 rounded-[40px] border-2 border-orange-500/40 bg-[#1b0b08] p-4 sm:p-5 shadow-2xl">
          {/* Left Pulsing Boombox Woofer */}
          <div className="hidden xl:flex w-44 shrink-0 flex-col items-center justify-center rounded-[32px] border border-orange-500/25 bg-[#120705] p-4">
            <div className="skin-speaker-grille flex h-36 w-36 items-center justify-center rounded-full bg-zinc-950">
              <div
                className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-orange-500/70 bg-gradient-to-br from-zinc-800 to-black transition-transform duration-75"
                style={{ transform: `scale(${pulseScale})` }}
              >
                <div className="h-8 w-8 rounded-full bg-orange-500/30 border border-orange-400" />
              </div>
            </div>
            <span className="mt-4 font-mono text-[10px] font-bold tracking-widest text-orange-400/80">
              BASS L • 120W
            </span>
          </div>

          {/* Center Boombox Console */}
          <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
            <div className={`lg:col-span-7 ${stageVis}`}>{stageNode}</div>
            <div className={`lg:col-span-5 ${toneVis}`}>{toneNode}</div>
          </div>

          {/* Right Pulsing Boombox Woofer */}
          <div className="hidden xl:flex w-44 shrink-0 flex-col items-center justify-center rounded-[32px] border border-orange-500/25 bg-[#120705] p-4">
            <div className="skin-speaker-grille flex h-36 w-36 items-center justify-center rounded-full bg-zinc-950">
              <div
                className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-orange-500/70 bg-gradient-to-br from-zinc-800 to-black transition-transform duration-75"
                style={{ transform: `scale(${pulseScale})` }}
              >
                <div className="h-8 w-8 rounded-full bg-orange-500/30 border border-orange-400" />
              </div>
            </div>
            <span className="mt-4 font-mono text-[10px] font-bold tracking-widest text-orange-400/80">
              BASS R • 120W
            </span>
          </div>
        </div>
      </main>
    );
  }

  // 8. BRAUN VINYL DAYLIGHT — Matte ivory deck with Tone + Spinning Vinyl on LEFT, Stage on RIGHT
  if (skin.layout === 'braun-turntable') {
    return (
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6">
        <div className="mb-4 flex items-center justify-between rounded-2xl border border-zinc-300 bg-white px-5 py-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-900 animate-vinyl-slow">
              <div className="h-3.5 w-3.5 rounded-full bg-orange-500" />
            </div>
            <div>
              <div className="text-xs font-extrabold tracking-wider text-zinc-900">
                BRAUN STUDIO • VINYL DAYLIGHT DECK
              </div>
              <div className="text-[11px] text-zinc-500">Tone bên trái • Sân khấu bên phải</div>
            </div>
          </div>
          <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-700">
            {presetName}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className={`lg:col-span-5 ${toneVis}`}>{toneNode}</div>
          <div className={`lg:col-span-7 ${stageVis}`}>{stageNode}</div>
        </div>
      </main>
    );
  }

  // 9. CYBERPUNK COCKPIT — Cut-corner chamfered HUD polygon, 65/35 asymmetric
  if (skin.layout === 'cyberpunk-chamfer') {
    return (
      <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-6">
        <div className="mb-3 flex items-center justify-between border-b border-cyan-400/30 pb-2 font-mono text-[11px] text-cyan-300">
          <span>// MRT_OS.AUDIO_COCKPIT :: CHAMFER_HUD</span>
          <span className="text-pink-400">SIGNAL_LOCK: {presetName.toUpperCase()}</span>
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className={`lg:col-span-8 ${stageVis}`}>{stageNode}</div>
          <div className={`lg:col-span-4 ${toneVis}`}>{toneNode}</div>
        </div>
      </main>
    );
  }

  // 10. AIMP WINDOWSHADE MINI-DECK — Compact floating docked player
  if (skin.layout === 'windowshade-bar') {
    return (
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-5">
        <div className="rounded-3xl border border-violet-400/25 bg-[#16161d] p-3.5 shadow-2xl">
          <div className="mb-3 flex items-center justify-between rounded-xl bg-[#101016] px-3.5 py-2 text-xs text-violet-300">
            <span className="font-bold">AIMP FLOATING DECK • CHẾ ĐỘ THU GỌN</span>
            <span className="font-mono text-[11px] text-zinc-400">{presetName}</span>
          </div>
          <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
            <div className={`lg:col-span-6 ${stageVis}`}>{stageNode}</div>
            <div className={`lg:col-span-6 ${toneVis}`}>{toneNode}</div>
          </div>
        </div>
      </main>
    );
  }

  // 1. MODERN STAGE (Default) — Clean 60/40 Single-Screen Fit
  return (
    <main className="mx-auto grid w-full max-w-[1440px] flex-1 min-h-0 grid-cols-1 gap-4 px-4 py-3 sm:px-5 lg:grid-cols-12 lg:overflow-hidden">
      <div className={`lg:col-span-7 min-h-0 flex flex-col ${stageVis}`}>{stageNode}</div>
      <div className={`lg:col-span-5 min-h-0 flex flex-col ${toneVis}`}>{toneNode}</div>
    </main>
  );
};
