import React, { useState } from 'react';
import {
  Bluetooth,
  Circle,
  CloudDownload,
  Disc3,
  Headphones,
  Mic,
  MicOff,
  Palette,
  Radio,
  Rocket,
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Square,
  X,
} from 'lucide-react';
import type { SkinConfig } from '../data/skins';
import { useStudioStore } from '../store/useStudioStore';

interface TopBarProps {
  skin: SkinConfig;
  micActive: boolean;
  phoneMicConnected: boolean;
  hasUpdate: boolean;
  micError: string | null;
  recording: boolean;
  recordElapsedSec: number;
  feedbackGuardActive: boolean;
  hasHfpConflict: boolean;
  hfpMessage: string | null;
  onToggleMic: () => void;
  onToggleRecord: () => void;
  onOpenPhoneMic: () => void;
  onOpenDevices: () => void;
  onOpenSkins: () => void;
  onOpenUpdate: () => void;
  onOpenCommercial: () => void;
}

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m.toString().padStart(2, '0')}:${rem.toString().padStart(2, '0')}`;
}

export const TopBar: React.FC<TopBarProps> = ({
  skin,
  micActive,
  phoneMicConnected,
  hasUpdate,
  micError,
  recording,
  recordElapsedSec,
  feedbackGuardActive,
  hasHfpConflict,
  hfpMessage,
  onToggleMic,
  onToggleRecord,
  onOpenPhoneMic,
  onOpenDevices,
  onOpenSkins,
  onOpenUpdate,
  onOpenCommercial,
}) => {
  const { deviceProfile, activeSkinId, setSkin } = useStudioStore();
  const isDjMode = activeSkinId === 'dj-pro-deck';
  const [hideHeadphoneTip, setHideHeadphoneTip] = useState(false);

  return (
    <header className={`sticky top-0 z-30 shrink-0 border-b backdrop-blur-xl transition-colors safe-top ${skin.headerClass}`}>
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-2 px-3 py-1.5 sm:px-5">
        {/* Brand */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            className={`flex h-7 w-7 items-center justify-center rounded-lg shadow ${skin.accentBgClass}`}
          >
            <Radio className="h-4 w-4" />
          </div>
          <div className="leading-none">
            <h1 className={`text-xs font-extrabold tracking-wide sm:text-sm ${skin.textPrimaryClass}`}>
              MRT LIVES
            </h1>
            <p className={`hidden text-[10px] sm:block ${skin.textMutedClass}`}>
              {skin.name}
            </p>
          </div>
        </div>

        {/* Center Primary Action: Big Touch Mic Button */}
        <button
          type="button"
          onClick={onToggleMic}
          className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 lg:py-1.5 text-xs font-bold tracking-wide transition cursor-pointer shrink-0 ${
            micActive
              ? `${skin.accentBgClass} shadow-md`
              : `${skin.subCardClass} ${skin.textPrimaryClass} border`
          }`}
        >
          {micActive ? (
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-current" />
            </span>
          ) : (
            <MicOff className={`h-3.5 w-3.5 ${skin.textMutedClass}`} />
          )}
          {micActive ? 'Micro LIVE' : 'Bật Micro'}
          {micActive && <Mic className="h-3.5 w-3.5" />}
        </button>

        {/* Right Utility Actions: Desktop full row; Mobile quick Record + Sources */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleRecord}
            className={`flex items-center gap-1.5 rounded-full px-3 py-2 lg:py-1.5 text-xs font-semibold transition cursor-pointer border shrink-0 ${
              recording
                ? 'border-rose-500 bg-rose-500 text-white shadow-lg shadow-rose-500/30 animate-pulse'
                : `${skin.subCardClass} ${skin.textPrimaryClass}`
            }`}
          >
            {recording ? (
              <>
                <Square className="h-3.5 w-3.5 fill-current" />
                <span className="font-mono">{formatTimer(recordElapsedSec)}</span>
              </>
            ) : (
              <>
                <Circle className="h-3.5 w-3.5 fill-rose-500 text-rose-500" />
                <span className="hidden sm:inline">Thu Âm</span>
              </>
            )}
          </button>

          {/* Desktop-only inline pills (on Mobile these appear cleanly in Row 2 below) */}
          <div className="hidden lg:flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenPhoneMic}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                phoneMicConnected
                  ? 'border-emerald-400 bg-emerald-500 text-zinc-950 shadow-md shadow-emerald-500/30'
                  : `${skin.subCardClass} ${skin.textPrimaryClass}`
              }`}
              title="Biến điện thoại thành Micro không dây qua Wi-Fi"
            >
              <Smartphone className={`h-3.5 w-3.5 ${phoneMicConnected ? 'animate-pulse' : skin.accentTextClass}`} />
              <span>{phoneMicConnected ? 'Mic ĐT: LIVE' : 'Mic ĐT'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSkin(isDjMode ? 'modern-stage' : 'dj-pro-deck')}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                isDjMode
                  ? 'border-cyan-400 bg-cyan-400 text-slate-950 shadow-md shadow-cyan-500/30'
                  : `${skin.subCardClass} ${skin.textPrimaryClass}`
              }`}
            >
              <Disc3 className={`h-3.5 w-3.5 ${isDjMode ? 'animate-vinyl-slow' : skin.accentTextClass}`} />
              <span>DJ Deck</span>
            </button>

            <button
              type="button"
              onClick={onOpenSkins}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${skin.subCardClass} ${skin.textPrimaryClass}`}
            >
              <Palette className={`h-3.5 w-3.5 ${skin.accentTextClass}`} />
              <span>Skins</span>
            </button>

            <button
              type="button"
              onClick={onOpenDevices}
              className={`relative flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer border ${
                hasHfpConflict
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                  : `${skin.subCardClass} ${skin.textPrimaryClass}`
              }`}
            >
              {deviceProfile.bluetoothMode.enabled ? (
                <Bluetooth className={`h-3.5 w-3.5 ${skin.accentTextClass}`} />
              ) : (
                <SlidersHorizontal className="h-3.5 w-3.5" />
              )}
              <span>Nguồn & BT</span>
            </button>

            <button
              type="button"
              onClick={onOpenUpdate}
              className={`relative flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${skin.subCardClass} ${skin.textPrimaryClass}`}
              title="Kiểm tra cập nhật từ GitHub"
            >
              <CloudDownload className="h-3.5 w-3.5 text-emerald-400" />
              {hasUpdate && (
                <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-zinc-950" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenCommercial}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${skin.accentBorderClass} ${skin.accentTextClass}`}
            >
              <Rocket className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Thương Mại</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile-Only Scrollable Quick Tool Strip (Every button 100% reachable on 360px+ phones) */}
      <div className="flex lg:hidden items-center gap-1.5 overflow-x-auto no-scrollbar border-t border-white/[0.06] px-3 py-1.5">
        <button
          type="button"
          onClick={onOpenDevices}
          className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold ${
            hasHfpConflict
              ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
              : `${skin.subCardClass} ${skin.textPrimaryClass}`
          }`}
        >
          <Bluetooth className={`h-3.5 w-3.5 ${skin.accentTextClass}`} />
          Nguồn & BT
        </button>

        <button
          type="button"
          onClick={onOpenSkins}
          className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold ${skin.subCardClass} ${skin.textPrimaryClass}`}
        >
          <Palette className={`h-3.5 w-3.5 ${skin.accentTextClass}`} />
          11 Skins
        </button>

        <button
          type="button"
          onClick={onOpenUpdate}
          className={`relative flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold ${skin.subCardClass} ${skin.textPrimaryClass}`}
        >
          <CloudDownload className="h-3.5 w-3.5 text-emerald-400" />
          Cập nhật
          {hasUpdate && (
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenCommercial}
          className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold ${skin.accentBorderClass} ${skin.accentTextClass}`}
        >
          <Rocket className="h-3.5 w-3.5" />
          Thương Mại
        </button>
      </div>

      {/* Headphone Advice Banner when Mic or Recording is active */}
      {(micActive || recording) && !hideHeadphoneTip && (
        <div className="border-t border-cyan-500/20 bg-cyan-950/50 px-4 py-2 text-xs text-cyan-100">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Headphones className="h-4 w-4 shrink-0 text-cyan-400" />
              <span>
                <strong>Khuyên dùng Tai Nghe Kiểm Âm</strong> để hát Live & Thu Âm đạt chất lượng sạch nhất (tránh hú rít & vọng nhạc).{' '}
                <span className="opacity-75">
                  Mẹo Windows: Nếu loa bị giảm âm khi bật Mic/Thu âm, vào Sound → Communications → chọn "Do nothing".
                </span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setHideHeadphoneTip(true)}
              className="rounded-lg p-1 text-cyan-300/70 hover:bg-white/10 hover:text-white cursor-pointer"
              title="Ẩn nhắc nhở"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Slim contextual alert banner only when needed */}
      {(micError || hasHfpConflict || feedbackGuardActive) && (
        <div className="border-t border-white/[0.06] bg-zinc-900/90 px-4 py-2 text-xs">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-3">
            {micError && (
              <span className="flex items-center gap-1.5 text-rose-300">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                {micError}
              </span>
            )}
            {hasHfpConflict && hfpMessage && (
              <span className="flex items-center gap-1.5 text-amber-300">
                <Bluetooth className="h-4 w-4 shrink-0" />
                {hfpMessage}
              </span>
            )}
            {feedbackGuardActive && (
              <span className="flex items-center gap-1.5 text-orange-300">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                Đã tự động giảm loa kiểm âm để chống hú. Hãy đưa micro ra xa loa hơn.
              </span>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
