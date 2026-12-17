import React, { useState } from 'react';
import {
  Bluetooth,
  Cable,
  Headphones,
  Laptop,
  Mic,
  Shield,
  Speaker,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { audioEngine } from '../audio/WebAudioEngine';
import { useStudioStore } from '../store/useStudioStore';
import type { AudioDeviceItem, SpeakerProfile } from '../types/audio';

interface DeviceBluetoothModalProps {
  open: boolean;
  devices: AudioDeviceItem[];
  supportsOutputSelection: boolean;
  onRefreshDevices: () => void;
  onClose: () => void;
}

const SPEAKER_PROFILES: { id: SpeakerProfile; label: string }[] = [
  { id: 'bluetooth-portable', label: 'Loa Bluetooth di động (JBL / Marshall / Bose)' },
  { id: 'loakeo', label: 'Loa Kéo Karaoke' },
  { id: 'home-hifi', label: 'Dàn Karaoke / Loa PC / Line-Out' },
  { id: 'headphones', label: 'Tai Nghe Kiểm Âm' },
];

export const DeviceBluetoothModal: React.FC<DeviceBluetoothModalProps> = ({
  open,
  devices,
  supportsOutputSelection,
  onRefreshDevices,
  onClose,
}) => {
  const { deviceProfile, updateDeviceProfile } = useStudioStore();

  // Multi-source Aux / Line-In / Mic 2 state
  const [auxDeviceId, setAuxDeviceId] = useState('default');
  const [auxActive, setAuxActive] = useState(audioEngine.isAuxActive());
  const [auxVolume, setAuxVolume] = useState(0.85);
  const [auxThroughVang, setAuxThroughVang] = useState(false);

  // PC / Laptop System & Tab Audio Capture state
  const [sysActive, setSysActive] = useState(audioEngine.isSystemAudioActive());
  const [sysVolume, setSysVolume] = useState(0.85);

  const [sourceError, setSourceError] = useState<string | null>(null);

  if (!open) return null;

  const inputs = devices.filter((d) => d.kind === 'audioinput');
  const outputs = devices.filter((d) => d.kind === 'audiooutput');

  const handleToggleAux = async () => {
    setSourceError(null);
    if (auxActive) {
      audioEngine.stopAuxInput();
      setAuxActive(false);
      return;
    }
    try {
      await audioEngine.startAuxInput(auxDeviceId, auxThroughVang);
      audioEngine.setAuxVolume(auxVolume);
      setAuxActive(true);
      onRefreshDevices();
    } catch (err: unknown) {
      setSourceError(err instanceof Error ? err.message : 'Không thể bật nguồn Line-In / Mic 2.');
    }
  };

  const handleToggleSystemAudio = async () => {
    setSourceError(null);
    if (sysActive) {
      audioEngine.stopSystemAudioCapture();
      setSysActive(false);
      return;
    }
    try {
      await audioEngine.startSystemAudioCapture();
      audioEngine.setSystemAudioVolume(sysVolume);
      setSysActive(true);
    } catch (err: unknown) {
      setSourceError(
        err instanceof Error ? err.message : 'Không thể bắt âm thanh PC / Tab trình duyệt.'
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-white/10 bg-zinc-900 p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-white">
              Nguồn Âm Thanh Đa Kênh & Loa Bluetooth
            </h2>
            <p className="text-xs text-zinc-400">
              Trộn đồng thời Micro 1 + Micro 2 / Line-In + Âm thanh PC/Laptop và xuất ra Loa Bluetooth / Soundcard.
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

        {sourceError && (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300">
            {sourceError}
          </div>
        )}

        {/* 1. Multi-Source Audio Inputs */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {/* Source A: Micro 1 (Chính) */}
          <div className="rounded-2xl border border-white/[0.08] bg-zinc-950/75 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <Mic className="h-4 w-4 text-amber-400" />
              Nguồn 1: Micro Chính (Qua Vang & Âm Ly)
            </div>
            <select
              value={deviceProfile.inputDeviceId}
              onFocus={onRefreshDevices}
              onChange={(e) =>
                updateDeviceProfile((d) => ({ ...d, inputDeviceId: e.target.value }))
              }
              className="w-full rounded-xl border border-white/10 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500"
            >
              <option value="default">Micro mặc định PC / Laptop</option>
              {inputs.map((dev) => (
                <option key={dev.deviceId} value={dev.deviceId}>
                  {dev.label}
                </option>
              ))}
            </select>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-zinc-400">Loa kiểm âm giọng</span>
              <button
                type="button"
                onClick={() =>
                  updateDeviceProfile((d) => ({ ...d, micMonitorMuted: !d.micMonitorMuted }))
                }
                className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold cursor-pointer ${
                  deviceProfile.micMonitorMuted
                    ? 'bg-rose-500/20 text-rose-300'
                    : 'bg-zinc-800 text-amber-400'
                }`}
              >
                {deviceProfile.micMonitorMuted ? (
                  <>
                    <VolumeX className="h-3 w-3" /> Tắt tiếng
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3 w-3" /> {Math.round(deviceProfile.micMonitorVolume * 100)}%
                  </>
                )}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={1.5}
              step={0.05}
              value={deviceProfile.micMonitorVolume}
              onChange={(e) =>
                updateDeviceProfile((d) => ({
                  ...d,
                  micMonitorVolume: Number(e.target.value),
                  micMonitorMuted: false,
                }))
              }
              className="studio-slider w-full"
            />
          </div>

          {/* Source B: Micro 2 / Line-In / Nhạc cụ */}
          <div className="rounded-2xl border border-white/[0.08] bg-zinc-950/75 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-bold text-white">
                <Cable className="h-4 w-4 text-emerald-400" />
                Nguồn 2: Line-In / Mic 2
              </span>
              <button
                type="button"
                onClick={() => void handleToggleAux()}
                className={`rounded-full px-3 py-1 text-[10px] font-bold cursor-pointer ${
                  auxActive ? 'bg-emerald-500 text-zinc-950' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                }`}
              >
                {auxActive ? 'ĐANG BẬT' : 'BẬT KÊNH 2'}
              </button>
            </div>

            <select
              value={auxDeviceId}
              onFocus={onRefreshDevices}
              onChange={(e) => setAuxDeviceId(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 outline-none"
            >
              <option value="default">Chọn cổng Line-In / USB / Mic 2...</option>
              {inputs.map((dev) => (
                <option key={dev.deviceId} value={dev.deviceId}>
                  {dev.label}
                </option>
              ))}
            </select>

            <label className="flex cursor-pointer items-center justify-between text-[11px] text-zinc-300">
              <span>Cho đi qua Vang (Hát song ca 2 Mic)</span>
              <input
                type="checkbox"
                checked={auxThroughVang}
                onChange={(e) => {
                  setAuxThroughVang(e.target.checked);
                  audioEngine.setAuxRouteThroughVang(e.target.checked);
                }}
                className="h-3.5 w-3.5 accent-emerald-500"
              />
            </label>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-zinc-400">
                <span>Âm lượng Line-In / Mic 2</span>
                <span className="font-mono text-emerald-400">{Math.round(auxVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={auxVolume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setAuxVolume(v);
                  audioEngine.setAuxVolume(v);
                }}
                className="studio-slider w-full"
              />
            </div>
          </div>
        </div>

        {/* Source C: PC / Laptop System & Tab Audio Capture */}
        <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Laptop className="h-5 w-5 text-amber-400" />
              <div>
                <div className="text-xs font-bold text-white">
                  Nguồn 3: Bắt Âm Thanh PC / Laptop / Tab YouTube (Loopback)
                </div>
                <p className="text-[11px] text-zinc-400">
                  Lấy trực tiếp nhạc đang phát trên Chrome/YouTube/Spotify đưa vào bộ trộn MRT LIVES STUDIO để thu âm chung & phát ra loa Bluetooth.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleToggleSystemAudio()}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                sysActive
                  ? 'bg-amber-500 text-zinc-950'
                  : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
              }`}
            >
              {sysActive ? 'Đang Bắt Nhạc PC' : 'Bắt Âm Thanh PC / Tab'}
            </button>
          </div>

          {sysActive && (
            <div className="space-y-1 pt-1">
              <div className="flex justify-between text-[11px] text-zinc-300">
                <span>Âm lượng nguồn PC / Tab</span>
                <span className="font-mono text-amber-400">{Math.round(sysVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={sysVolume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setSysVolume(v);
                  audioEngine.setSystemAudioVolume(v);
                }}
                className="studio-slider w-full"
              />
            </div>
          )}
        </div>

        {/* 2. Output Routing (PC / Laptop / Bluetooth / Line-Out) & BT Calibration */}
        <div className="rounded-2xl border border-white/[0.08] bg-zinc-950/75 p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Headphones className="h-4 w-4 text-amber-400" />
              <span className="text-xs font-bold text-white">
                Đầu Ra Âm Thanh (Loa PC / Bluetooth / Line-Out / Soundcard)
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                updateDeviceProfile((d) => {
                  d.bluetoothMode.enabled = !d.bluetoothMode.enabled;
                  return d;
                })
              }
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold transition cursor-pointer ${
                deviceProfile.bluetoothMode.enabled
                  ? 'bg-amber-500 text-zinc-950'
                  : 'bg-zinc-800 text-zinc-400'
              }`}
            >
              <Bluetooth className="h-3.5 w-3.5" />
              {deviceProfile.bluetoothMode.enabled ? 'BT Mode: BẬT' : 'BT Mode: TẮT'}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {supportsOutputSelection && (
              <div className="space-y-1.5">
                <label className="text-[11px] text-zinc-400">Chọn thiết bị phát ra</label>
                <select
                  value={deviceProfile.outputDeviceId}
                  onFocus={onRefreshDevices}
                  onChange={(e) =>
                    updateDeviceProfile((d) => ({ ...d, outputDeviceId: e.target.value }))
                  }
                  className="w-full rounded-xl border border-white/10 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500"
                >
                  <option value="default">Loa mặc định hệ thống</option>
                  {outputs.map((dev) => (
                    <option key={dev.deviceId} value={dev.deviceId}>
                      {dev.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="flex items-center gap-1 text-[11px] text-zinc-400">
                <Speaker className="h-3 w-3" /> Hồ sơ loa đầu ra
              </label>
              <select
                value={deviceProfile.bluetoothMode.speakerProfile}
                onChange={(e) =>
                  updateDeviceProfile((d) => {
                    d.bluetoothMode.speakerProfile = e.target.value as SpeakerProfile;
                    return d;
                  })
                }
                className="w-full rounded-xl border border-white/10 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 outline-none"
              >
                {SPEAKER_PROFILES.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-zinc-400">Bù trễ Loa Bluetooth (Sync Offset)</span>
              <span className="font-mono font-bold text-amber-400">
                {deviceProfile.bluetoothMode.syncOffsetMs} ms
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={350}
              step={10}
              value={deviceProfile.bluetoothMode.syncOffsetMs}
              onChange={(e) =>
                updateDeviceProfile((d) => {
                  d.bluetoothMode.syncOffsetMs = Number(e.target.value);
                  return d;
                })
              }
              className="studio-slider w-full"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 pt-1">
            <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/5 bg-zinc-900/80 px-3 py-2 text-[11px] text-zinc-300">
              <span className="flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5 text-emerald-400" />
                Chống rè loa (Limiter)
              </span>
              <input
                type="checkbox"
                checked={deviceProfile.bluetoothMode.safetyLimiterEnabled}
                onChange={(e) =>
                  updateDeviceProfile((d) => {
                    d.bluetoothMode.safetyLimiterEnabled = e.target.checked;
                    return d;
                  })
                }
                className="h-4 w-4 accent-amber-500"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/5 bg-zinc-900/80 px-3 py-2 text-[11px] text-zinc-300">
              <span>Lọc vọng AEC (Mic laptop)</span>
              <input
                type="checkbox"
                checked={deviceProfile.aecEnabled}
                onChange={(e) =>
                  updateDeviceProfile((d) => ({ ...d, aecEnabled: e.target.checked }))
                }
                className="h-4 w-4 accent-amber-500"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
};
