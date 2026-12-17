import React from 'react';
import { Check, Palette, X } from 'lucide-react';
import { SKINS, type SkinConfig, type SkinId } from '../data/skins';
import { useStudioStore } from '../store/useStudioStore';

interface SkinPickerModalProps {
  open: boolean;
  onClose: () => void;
}

const SkinShapePreview: React.FC<{ skin: SkinConfig }> = ({ skin }) => {
  switch (skin.layout) {
    case 'dj-pro-deck':
      return (
        <div className="mb-3 flex h-24 w-full flex-col justify-between rounded-xl border border-cyan-500/40 bg-[#07090e] p-2">
          <div className="h-2.5 w-full rounded bg-gradient-to-r from-orange-500 via-cyan-400 to-fuchsia-500 opacity-80" />
          <div className="grid grid-cols-12 items-center gap-1.5">
            <div className="col-span-4 h-10 rounded bg-[#111622] border border-white/10" />
            <div className="col-span-4 flex h-10 items-center justify-around rounded bg-[#0c101a] px-1 border border-cyan-500/30">
              <div className="h-7 w-1.5 rounded bg-cyan-400/60" />
              <div className="h-7 w-1 rounded bg-emerald-400" />
              <div className="h-7 w-1.5 rounded bg-amber-400/60" />
            </div>
            <div className="col-span-4 flex items-center justify-center">
              <div className="h-10 w-10 rounded-full border-2 border-cyan-400 bg-zinc-950 flex items-center justify-center">
                <div className="h-3.5 w-3.5 rounded-full bg-cyan-400/30 border border-cyan-300" />
              </div>
            </div>
          </div>
          <div className="grid grid-cols-8 gap-1">
            {['#06b6d4', '#f59e0b', '#10b981', '#d946ef', '#ef4444', '#38bdf8', '#a855f7', '#fb923c'].map((c, i) => (
              <div key={i} className="h-2 rounded-sm" style={{ backgroundColor: c }} />
            ))}
          </div>
        </div>
      );

    case 'winamp-stack':
      return (
        <div
          className="mb-3 flex h-24 w-full flex-col justify-between border-2 border-slate-500 p-1.5 font-mono"
          style={{ backgroundColor: '#252c38' }}
        >
          <div className="flex items-center justify-between bg-[#151a24] px-1.5 py-0.5 text-[8px] text-emerald-400">
            <span>WINAMP // MRT</span>
            <span>00:45</span>
          </div>
          <div className="h-6 w-full bg-[#040d08] border border-emerald-500/40 flex items-end gap-0.5 px-1 pb-0.5">
            {[4, 8, 12, 9, 14, 7, 11, 5, 10, 6].map((h, i) => (
              <div key={i} className="flex-1 bg-emerald-400" style={{ height: `${h}px` }} />
            ))}
          </div>
          <div className="h-4 w-full bg-[#1a202c] border border-slate-600" />
        </div>
      );

    case 'amply-faceplate':
      return (
        <div
          className="relative mb-3 flex h-24 w-full flex-col justify-between rounded-lg border-2 border-yellow-600/60 p-2"
          style={{ backgroundColor: '#171411' }}
        >
          {/* 4 screws */}
          <span className="absolute left-1 top-1 h-1.5 w-1.5 rounded-full bg-yellow-500/70" />
          <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-yellow-500/70" />
          <span className="absolute bottom-1 left-1 h-1.5 w-1.5 rounded-full bg-yellow-500/70" />
          <span className="absolute bottom-1 right-1 h-1.5 w-1.5 rounded-full bg-yellow-500/70" />
          <div className="flex items-center justify-around pt-1">
            {[1, 2, 3, 4, 5].map((k) => (
              <div key={k} className="h-4 w-4 rounded-full border border-yellow-500 bg-stone-900" />
            ))}
          </div>
          <div className="h-8 w-full rounded bg-stone-950/90 border border-yellow-600/30" />
        </div>
      );

    case 'rackmount-ears':
      return (
        <div className="mb-3 flex h-24 w-full items-stretch gap-1">
          <div className="flex w-3 flex-col justify-between rounded-l bg-slate-800 py-2 items-center border border-sky-500/30">
            <span className="h-1.5 w-1.5 rounded-full bg-slate-950" />
            <span className="h-1.5 w-1.5 rounded-full bg-slate-950" />
          </div>
          <div className="grid flex-1 grid-cols-2 gap-1.5 bg-[#091426] p-2 border border-sky-500/40">
            <div className="rounded bg-[#050d1a] border border-sky-400/30" />
            <div className="rounded bg-[#050d1a] border border-sky-400/30" />
          </div>
          <div className="flex w-3 flex-col justify-between rounded-r bg-slate-800 py-2 items-center border border-sky-500/30">
            <span className="h-1.5 w-1.5 rounded-full bg-slate-950" />
            <span className="h-1.5 w-1.5 rounded-full bg-slate-950" />
          </div>
        </div>
      );

    case 'wmp-orb-capsule':
      return (
        <div
          className="mb-3 flex h-24 w-full items-center justify-between rounded-full border-2 border-blue-400/50 px-3"
          style={{ background: 'linear-gradient(135deg,#1d2e50,#0c1528)' }}
        >
          <div className="h-12 w-12 rounded-full bg-gradient-to-br from-blue-300 to-blue-700 shadow-inner border border-blue-200/50" />
          <div className="flex-1 mx-2 space-y-1.5">
            <div className="h-4 rounded-full bg-blue-950/90 border border-blue-400/30" />
            <div className="h-6 rounded-2xl bg-blue-950/70" />
          </div>
        </div>
      );

    case 'hifi-tower':
      return (
        <div className="mb-3 flex h-24 w-full items-center justify-center bg-[#090812] rounded-xl p-1.5">
          <div className="flex h-full w-28 flex-col justify-between gap-1">
            <div className="h-6 rounded bg-[#1c1830] border border-purple-400/40" />
            <div className="h-5 rounded bg-[#141124] border border-purple-400/30" />
            <div className="h-6 rounded bg-[#1c1830] border border-purple-400/40" />
          </div>
        </div>
      );

    case 'boombox-speakers':
      return (
        <div
          className="mb-3 flex h-24 w-full items-center justify-between gap-2 rounded-3xl border-2 border-orange-500/50 px-2.5"
          style={{ backgroundColor: '#1f0d09' }}
        >
          <div className="h-14 w-14 shrink-0 rounded-full border-2 border-orange-500/70 bg-black flex items-center justify-center">
            <div className="h-6 w-6 rounded-full bg-orange-500/30 border border-orange-400" />
          </div>
          <div className="h-14 flex-1 rounded-xl bg-black/60 border border-orange-500/30" />
          <div className="h-14 w-14 shrink-0 rounded-full border-2 border-orange-500/70 bg-black flex items-center justify-center">
            <div className="h-6 w-6 rounded-full bg-orange-500/30 border border-orange-400" />
          </div>
        </div>
      );

    case 'braun-turntable':
      return (
        <div className="mb-3 grid h-24 w-full grid-cols-12 gap-2 rounded-2xl border border-zinc-300 bg-[#ecebe4] p-2">
          <div className="col-span-5 flex items-center justify-center rounded-xl bg-white border border-zinc-200">
            <div className="h-12 w-12 rounded-full bg-zinc-900 flex items-center justify-center">
              <div className="h-4 w-4 rounded-full bg-orange-500" />
            </div>
          </div>
          <div className="col-span-7 rounded-xl bg-white border border-zinc-200" />
        </div>
      );

    case 'cyberpunk-chamfer':
      return (
        <div className="mb-3 flex h-24 w-full items-center justify-center bg-[#050612] p-1">
          <div className="skin-chamfer grid h-full w-full grid-cols-12 gap-1.5 border border-cyan-400/60 bg-[#0d102b] p-2.5">
            <div className="col-span-8 bg-[#07081a] border border-cyan-400/40" />
            <div className="col-span-4 bg-[#07081a] border border-pink-500/50" />
          </div>
        </div>
      );

    case 'windowshade-bar':
      return (
        <div className="mb-3 flex h-24 w-full items-center justify-center rounded-xl bg-[#0e0e11] px-2">
          <div className="w-full space-y-1.5 rounded-xl border border-violet-400/40 bg-[#191921] p-2">
            <div className="flex items-center gap-1.5">
              <div className="h-3 w-3 rounded-full bg-violet-400" />
              <div className="h-2 flex-1 rounded-full bg-violet-400/30" />
            </div>
            <div className="h-4 w-full rounded bg-[#111116]" />
          </div>
        </div>
      );

    default:
      return (
        <div
          className="mb-3 grid h-24 w-full grid-cols-12 gap-2 rounded-2xl border border-white/10 p-2"
          style={{ backgroundColor: skin.previewBg }}
        >
          <div className="col-span-7 rounded-xl" style={{ backgroundColor: skin.previewCard }} />
          <div className="col-span-5 rounded-xl" style={{ backgroundColor: skin.previewCard }} />
        </div>
      );
  }
};

export const SkinPickerModal: React.FC<SkinPickerModalProps> = ({ open, onClose }) => {
  const { activeSkinId, setSkin } = useStudioStore();
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="relative max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-3xl border border-white/10 bg-zinc-900 p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-white">
              <Palette className="h-5 w-5 text-amber-400" />
              11 Skin Hình Dáng & Bố Cục Độc Lập (Gồm Bàn DJ Pro) — MRT LIVES STUDIO
            </h2>
            <p className="text-xs text-zinc-400">
              Lấy cảm hứng từ các trình phát nhạc & dàn âm thanh kinh điển (Winamp, Media Player 9, JetAudio, Jarguar 203N, Boombox, Đầu Đĩa Than...).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-zinc-800 p-2 text-zinc-400 hover:bg-zinc-700 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {SKINS.map((skin) => {
            const active = skin.id === activeSkinId;
            return (
              <button
                key={skin.id}
                type="button"
                onClick={() => setSkin(skin.id as SkinId)}
                className={`group relative flex flex-col overflow-hidden rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                  active
                    ? 'border-amber-400 ring-2 ring-amber-400/30 bg-zinc-800/90'
                    : 'border-white/10 bg-zinc-950/70 hover:border-white/25'
                }`}
              >
                <SkinShapePreview skin={skin} />

                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-white">{skin.name}</span>
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                        {skin.eraTag}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] leading-snug text-zinc-400">
                      {skin.subtitle}
                    </div>
                  </div>
                  {active && (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-400 text-zinc-950">
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
